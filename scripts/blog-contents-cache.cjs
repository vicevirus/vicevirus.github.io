const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client, isFullDatabase, isFullPage } = require('@notionhq/client');
const { retrievePage, isBlockId, paceRequest } = require('./retrieve-block-children.cjs');

const notion = new Client({ auth: process.env.NOTION_API_SECRET });
const cacheDirectory = 'tmp';
const manifestPath = path.join(cacheDirectory, 'notion-blocks-manifest.json');
const lockPath = path.join(cacheDirectory, '.notion-cache.lock');
const manifestVersion = 1;
const databaseId = process.env.DATABASE_ID;
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

async function getAllPages() {
  await paceRequest();
  const database = await notion.databases.retrieve({ database_id: databaseId });
  if (!isFullDatabase(database)) {
    throw new Error(`Cannot read Notion database ${databaseId}`);
  }
  // Use the same published-post filter and data source as the build.
  const dataSource = database.data_sources[0];
  if (!dataSource) {
    throw new Error(`Notion database ${databaseId} has no data sources`);
  }
  const params = {
    data_source_id: dataSource.id,
    filter: {
      and: [
        { property: 'Published', checkbox: { equals: true } },
        { property: 'Date', date: { on_or_before: new Date().toISOString() } },
      ],
    },
    page_size: 100,
  };
  const pages = new Map();
  const cursors = new Set();
  while (true) {
    await paceRequest();
    const response = await notion.dataSources.query(params);
    for (const page of response.results) {
      if (!isFullPage(page) || !isBlockId(page.id) || !page.last_edited_time) {
        throw new Error('Notion returned an incomplete published page');
      }
      if (pages.has(page.id)) {
        throw new Error(`Notion returned page ${page.id} twice`);
      }
      pages.set(page.id, page.last_edited_time);
    }
    if (!response.has_more) break;
    if (!response.next_cursor || cursors.has(response.next_cursor)) {
      throw new Error('Notion returned an invalid published-pages cursor');
    }
    cursors.add(response.next_cursor);
    params.start_cursor = response.next_cursor;
  }
  return pages;
}

function readManifest() {
  if (!fs.existsSync(manifestPath)) return null;
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
  if (
    !manifest || manifest.version !== manifestVersion ||
    manifest.databaseId !== databaseId ||
    !manifest.pages || typeof manifest.pages !== 'object' || Array.isArray(manifest.pages) ||
    !manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files)
  ) return null;
  const referenced = new Set();
  for (const [id, page] of Object.entries(manifest.pages)) {
    if (
      !isBlockId(id) || !page || typeof page.edited !== 'string' ||
      typeof page.synced !== 'boolean' || typeof page.reused !== 'boolean' ||
      !Array.isArray(page.files) || !page.files.includes(id) ||
      !page.files.every(isBlockId)
    ) return null;
    for (const fileId of page.files) referenced.add(fileId);
  }
  for (const [id, hash] of Object.entries(manifest.files)) {
    if (!isBlockId(id) || !/^[0-9a-f]{64}$/.test(hash) || !referenced.has(id)) {
      return null;
    }
  }
  if ([...referenced].some((id) => !(id in manifest.files))) return null;
  return manifest;
}

async function updateCache() {
  if (!databaseId) throw new Error('DATABASE_ID is required to fetch the Notion cache');
  fs.mkdirSync(cacheDirectory, { recursive: true });
  // An existing lock, including one left by a crashed writer, is an error: no
  // overlapping updates may publish a mixed generation of block files.
  fs.mkdirSync(lockPath);
  let staging;
  try {
    const old = readManifest();
    // Invalidate before making requests: a failed refresh must not let a later
    // standalone build trust old synced blocks or edited page content.
    fs.rmSync(manifestPath, { force: true });
    const pages = await getAllPages();
    const damaged = new Set();
    if (old) {
      for (const [id, hash] of Object.entries(old.files)) {
        const file = path.join(cacheDirectory, `${id}.json`);
        if (!fs.existsSync(file) || sha256(fs.readFileSync(file)) !== hash) {
          damaged.add(id);
        }
      }
    }

    const owners = new Map();
    if (old) {
      for (const [pageId, record] of Object.entries(old.pages)) {
        for (const id of record.files) {
          if (!owners.has(id)) owners.set(id, new Set());
          owners.get(id).add(pageId);
        }
      }
    }
    const dirty = new Set();
    for (const [pageId, edited] of pages) {
      const previous = old?.pages[pageId];
      if (
        !previous || previous.edited !== edited || previous.synced ||
        previous.files.some((id) => damaged.has(id) || owners.get(id).size > 1)
      ) dirty.add(pageId);
    }

    staging = fs.mkdtempSync(path.join(cacheDirectory, '.notion-stage-'));
    const session = new Map();
    const refreshed = new Map();
    // A newly added cross-page reference can intersect an unchanged owner's
    // files; that owner must then be refreshed too. Fetches run sequentially.
    while (true) {
      const pageId = [...dirty].find((id) => !refreshed.has(id));
      if (!pageId) break;
      const result = await retrievePage(pageId, staging, session);
      refreshed.set(pageId, { edited: pages.get(pageId), ...result });
      for (const id of result.files) {
        for (const owner of owners.get(id) || []) {
          if (pages.has(owner)) dirty.add(owner);
        }
      }
    }

    const nextPages = {};
    const nextFiles = {};
    for (const [pageId] of pages) {
      nextPages[pageId] = refreshed.has(pageId)
        ? { ...refreshed.get(pageId), reused: false }
        : { ...old.pages[pageId], reused: true };
      for (const id of nextPages[pageId].files) {
        if (id in nextFiles) continue;
        const staged = path.join(staging, `${id}.json`);
        if (fs.existsSync(staged)) {
          nextFiles[id] = sha256(fs.readFileSync(staged));
        } else if (old && old.files[id] && !damaged.has(id)) {
          nextFiles[id] = old.files[id];
        } else {
          throw new Error(`Missing Notion block ${id} for page ${pageId}`);
        }
      }
    }

    for (const id of session.keys()) {
      fs.renameSync(path.join(staging, `${id}.json`), path.join(cacheDirectory, `${id}.json`));
    }
    for (const file of fs.readdirSync(cacheDirectory)) {
      if (file.endsWith('.json') && isBlockId(file.slice(0, -5)) &&
          !(file.slice(0, -5) in nextFiles)) {
        fs.rmSync(path.join(cacheDirectory, file));
      }
    }
    const tempManifest = path.join(staging, 'manifest.json');
    fs.writeFileSync(tempManifest, JSON.stringify({
      version: manifestVersion,
      databaseId,
      pages: nextPages,
      files: nextFiles,
    }));
    fs.renameSync(tempManifest, manifestPath);
    console.log(`Notion cache: ${refreshed.size} refreshed, ${pages.size - refreshed.size} reused, ${pages.size} published pages`);
  } finally {
    if (staging) fs.rmSync(staging, { recursive: true, force: true });
    fs.rmSync(lockPath, { recursive: true, force: true });
  }
}

updateCache().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
