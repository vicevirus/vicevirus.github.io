import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import axios from 'axios'
import * as cacache from 'cacache'
import ExifTransformer from 'exif-be-gone'
import sharp from 'sharp'
import { REQUEST_TIMEOUT_MS } from '../../server-constants'

const cacheDirectory = '.cache/notion-assets'
const downloads = new Map<string, Promise<void>>()
const signedAuthenticationParameters: Record<string, true> = {
  'X-Amz-Algorithm': true,
  'X-Amz-Credential': true,
  'X-Amz-Date': true,
  'X-Amz-Expires': true,
  'X-Amz-SignedHeaders': true,
  'X-Amz-Signature': true,
  'X-Amz-Security-Token': true,
  'X-Amz-Region-Set': true,
  'X-Amz-Content-Sha256': true,
}

const forbidsStorage = (value: unknown): boolean =>
  typeof value === 'string' &&
  value.split(',').some((directive) => directive.trim().toLowerCase() === 'no-store')

function assetCacheKey(url: URL): string {
  let identity = url.href
  if (
    url.searchParams.has('X-Amz-Algorithm') &&
    url.searchParams.has('X-Amz-Credential') &&
    url.searchParams.has('X-Amz-Signature')
  ) {
    // Filter the original query text to preserve ordinary query encodings,
    // ordering, duplicate values, and empty fields exactly.
    const query = url.search
      .slice(1)
      .split('&')
      .filter((part) => {
        const name = new URLSearchParams(part).keys().next().value
        return !name || !Object.hasOwn(signedAuthenticationParameters, name)
      })
      .join('&')
    const stableUrl = new URL(url.href)
    stableUrl.search = query ? `?${query}` : ''
    identity = stableUrl.href
  }

  return `processed-v2:${createHash('sha256').update(identity).digest('hex')}`
}

async function discardCache(key: string, integrity?: string): Promise<void> {
  await cacache.rm.entry(cacheDirectory, key).catch(() => {})
  if (integrity) {
    // Remove damaged content too, so an identical fresh download can replace it.
    await cacache.rm.content(cacheDirectory, integrity).catch(() => {})
  }
}

function requestAsset(url: string, headers: Record<string, string>) {
  return axios.get<Readable>(url, {
    timeout: REQUEST_TIMEOUT_MS,
    responseType: 'stream',
    headers,
    validateStatus: (status) => status === 200 || status === 304,
  })
}

async function fetchAsset(
  requestUrl: string,
  pathname: string,
  key: string
): Promise<void> {
  const directory = './public/notion/' + pathname.split('/').slice(-2)[0]
  const filename = decodeURIComponent(pathname.split('/').slice(-1)[0])
  const destination = `${directory}/${filename}`
  await mkdir(directory, { recursive: true })
  // Stage beside the destination for atomic publication, independently of cache
  // availability. Callers await processing and publication before build copying.
  const stagingDirectory = await mkdtemp(join(directory, '.notion-asset-'))
  const stagedFile = join(stagingDirectory, 'asset')
  let cacheWritten = false

  try {
    const cached = await cacache.get.info(cacheDirectory, key).catch(() => null)
    const headers: Record<string, string> = {}
    if (typeof cached?.metadata?.etag === 'string') {
      headers['If-None-Match'] = cached.metadata.etag
    }
    if (typeof cached?.metadata?.lastModified === 'string') {
      headers['If-Modified-Since'] = cached.metadata.lastModified
    }

    let response = await requestAsset(requestUrl, headers)
    if (response.status === 304) {
      response.data.destroy()
      if (!cached || Object.keys(headers).length === 0) {
        throw new Error('Asset source returned HTTP 304 without cache validators')
      }

      let restored = false
      try {
        // Read by the validated digest, not a possibly concurrently replaced key.
        await pipeline(
          cacache.get.stream.byDigest(cacheDirectory, cached.integrity, {
            memoize: false,
            size: cached.size,
          }),
          createWriteStream(stagedFile)
        )
        restored = true
      } catch {
        await discardCache(key, cached.integrity)
      }
      if (restored) {
        await rename(stagedFile, destination)
        if (forbidsStorage(response.headers['cache-control'])) {
          await discardCache(key, cached.integrity)
        }
        return
      }

      // A 304 is useful only with intact processed bytes. A broken/missing cache
      // gets one unconditional download, never a local-cache-only fallback.
      response = await requestAsset(requestUrl, {})
    }

    if (response.status !== 200) {
      response.data.destroy()
      throw new Error(`Asset source returned unexpected HTTP ${response.status}`)
    }

    const output = createWriteStream(stagedFile)
    const contentType = response.headers['content-type']
    if (
      typeof contentType === 'string' &&
      /^image\/jpeg(?:\s*;|\s*$)/i.test(contentType)
    ) {
      await pipeline(
        response.data,
        sharp().rotate(),
        new ExifTransformer(),
        output
      )
    } else {
      await pipeline(response.data, new ExifTransformer(), output)
    }

    // Persist validators only, never the request URL or its signed credentials.
    const metadata = {
      etag:
        typeof response.headers.etag === 'string'
          ? response.headers.etag
          : undefined,
      lastModified:
        typeof response.headers['last-modified'] === 'string'
          ? response.headers['last-modified']
          : undefined,
    }
    if ((metadata.etag || metadata.lastModified) && !forbidsStorage(response.headers['cache-control'])) {
      try {
        await pipeline(
          createReadStream(stagedFile),
          cacache.put.stream(cacheDirectory, key, { metadata })
        )
        cacheWritten = true
      } catch {
        // Cache failures must not discard an otherwise successful download.
        await discardCache(key)
      }
    } else if (cached) {
      await discardCache(key)
    }

    await rename(stagedFile, destination)
  } catch (error) {
    if (cacheWritten) {
      await discardCache(key)
    }
    throw error
  } finally {
    await rm(stagingDirectory, { recursive: true, force: true })
  }
}

export function downloadAsset(url: URL): Promise<void> {
  const key = assetCacheKey(url)
  const existing = downloads.get(key)
  if (existing) {
    return existing
  }

  const pending = fetchAsset(url.href, url.pathname, key).catch((error) => {
    downloads.delete(key)
    throw error
  })
  downloads.set(key, pending)
  return pending
}

// Only call this after the owning Notion page has been validated unchanged
// against fresh page metadata. Expired signed URLs cannot be revalidated, but
// the block's identity and previously processed bytes can be reused then.
export async function restoreCachedAsset(url: URL): Promise<boolean> {
  const key = assetCacheKey(url)
  const cached = await cacache.get.info(cacheDirectory, key).catch(() => null)
  if (
    !cached ||
    (typeof cached.metadata?.etag !== 'string' &&
      typeof cached.metadata?.lastModified !== 'string')
  ) {
    return false
  }

  const directory = './public/notion/' + url.pathname.split('/').slice(-2)[0]
  await mkdir(directory, { recursive: true })
  const stagingDirectory = await mkdtemp(join(directory, '.notion-asset-'))
  const stagedFile = join(stagingDirectory, 'asset')
  try {
    await pipeline(
      cacache.get.stream.byDigest(cacheDirectory, cached.integrity, {
        memoize: false,
        size: cached.size,
      }),
      createWriteStream(stagedFile)
    )
    const filename = decodeURIComponent(url.pathname.split('/').slice(-1)[0])
    await rename(stagedFile, `${directory}/${filename}`)
    return true
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      ['ENOENT', 'EINTEGRITY'].includes(String(error.code))
    ) {
      await discardCache(key, cached.integrity)
      return false
    }
    throw error
  } finally {
    await rm(stagingDirectory, { recursive: true, force: true })
  }
}
