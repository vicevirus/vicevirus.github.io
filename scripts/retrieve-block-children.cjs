const fs = require('node:fs');
const path = require('node:path');
const { setTimeout } = require('node:timers/promises');
const { Client } = require('@notionhq/client');

const notion = new Client({ auth: process.env.NOTION_API_SECRET });
const requestDuration = 350;
let previousRequest = 0;

async function paceRequest() {
  const delay = previousRequest + requestDuration - Date.now();
  if (delay > 0) await setTimeout(delay);
  previousRequest = Date.now();
}
const isBlockId = (id) =>
  typeof id === 'string' &&
  /^(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(id);

// A session shares responses between pages, but every page records its own
// complete dependency set (including origins of synced blocks).
async function retrievePage(pageId, outputDirectory, session = new Map()) {
  if (!isBlockId(pageId)) {
    throw new Error(`Invalid Notion page ID: ${pageId}`);
  }

  const files = new Set();
  const visited = new Set();
  let synced = false;

  async function visit(blockId) {
    if (!isBlockId(blockId)) {
      throw new Error(`Invalid Notion block ID: ${blockId}`);
    }
    if (visited.has(blockId)) return;
    visited.add(blockId);
    files.add(blockId);

    let children = session.get(blockId);
    if (!children) {
      const params = { block_id: blockId };
      children = [];
      while (true) {
        // SDK retries rate limits according to Retry-After; pace new calls too.
        await paceRequest();
        const response = await notion.blocks.children.list(params);
        if (!Array.isArray(response.results) ||
            response.results.some((block) =>
              !isBlockId(block?.id) || typeof block.type !== 'string' ||
              typeof block.has_children !== 'boolean' ||
              (block.type === 'synced_block' && !block.synced_block)
            )) {
          throw new Error(`Invalid Notion block children for ${blockId}`);
        }
        children.push(...response.results);
        if (!response.has_more) break;
        if (!response.next_cursor) {
          throw new Error(`Missing Notion cursor for block ${blockId}`);
        }
        params.start_cursor = response.next_cursor;
      }
      fs.writeFileSync(path.join(outputDirectory, `${blockId}.json`), JSON.stringify(children));
      session.set(blockId, children);
    }

    for (const block of children) {
      if (block.type === 'synced_block') {
        synced = true;
        const origin = block.synced_block?.synced_from?.block_id;
        if (origin) {
          await visit(origin);
          continue;
        }
      }
      if (block.has_children) await visit(block.id);
    }
  }

  await visit(pageId);
  return { files: [...files], synced };
}

module.exports = { retrievePage, isBlockId, paceRequest };

if (require.main === module) {
  const pageId = process.argv[2];
  const outputDirectory = process.argv[3] || 'tmp';
  fs.mkdirSync(outputDirectory, { recursive: true });
  retrievePage(pageId, outputDirectory).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
