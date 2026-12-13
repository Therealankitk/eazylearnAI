import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import env from '../config/env.js';
import { AppError } from './appError.js';

/**
 * Uploaded documents live in a private Cloudflare R2 bucket (S3-compatible).
 * MongoDB keeps the metadata; an object's key is derived from the owner and the
 * document's `storedName`, so existing records need no changes.
 *
 * The extractors work on local files, so the server keeps short-lived local
 * copies in the OS temp folder. Copies are shared between requests, reused for
 * a few minutes (previews, slide images, processing right after upload) and
 * then removed automatically.
 */

let client = null;

export const isStorageConfigured = () =>
  Boolean(env.r2AccountId && env.r2AccessKeyId && env.r2SecretAccessKey && env.r2Bucket);

export const getStorageClient = () => {
  if (!isStorageConfigured()) {
    throw new AppError('File storage is not configured yet. Add the R2_* values to backend/.env and restart the server.', 503);
  }
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${env.r2AccountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: env.r2AccessKeyId, secretAccessKey: env.r2SecretAccessKey },
      // Only send/verify checksums when an operation requires them (most portable with R2).
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return client;
};

export const keyFor = (userId, storedName) => `documents/${userId}/${storedName}`;

const statusOf = (err) => err?.$metadata?.httpStatusCode;
const isNotFound = (err) => ['NoSuchKey', 'NotFound'].includes(err?.name) || statusOf(err) === 404;
export const isInvalidRange = (err) => err?.name === 'InvalidRange' || statusOf(err) === 416;

const storageError = (err, action) => {
  if (err instanceof AppError) return err;
  console.error(`[storage] ${action} failed:`, err?.name || '', err?.message || err);
  return new AppError('File storage is unavailable right now. Please try again in a moment.', 502);
};

export const putFile = async (key, filePath, contentType) => {
  try {
    const { size } = await fsp.stat(filePath);
    await getStorageClient().send(
      new PutObjectCommand({
        Bucket: env.r2Bucket,
        Key: key,
        Body: fs.createReadStream(filePath),
        ContentLength: size,
        ContentType: contentType,
      })
    );
  } catch (err) {
    throw storageError(err, `upload of ${key}`);
  }
};

/** Returns the GetObject response (Body is a readable stream) or null if the object doesn't exist. */
export const getObject = async (key, { range } = {}) => {
  try {
    return await getStorageClient().send(
      new GetObjectCommand({ Bucket: env.r2Bucket, Key: key, ...(range && { Range: range }) })
    );
  } catch (err) {
    if (isNotFound(err)) return null;
    if (isInvalidRange(err)) throw err;
    throw storageError(err, `read of ${key}`);
  }
};

export const objectExists = async (key) => {
  try {
    await getStorageClient().send(new HeadObjectCommand({ Bucket: env.r2Bucket, Key: key }));
    return true;
  } catch (err) {
    if (isNotFound(err)) return false;
    throw storageError(err, `lookup of ${key}`);
  }
};

export const deleteObject = async (key) => {
  try {
    await getStorageClient().send(new DeleteObjectCommand({ Bucket: env.r2Bucket, Key: key }));
  } catch (err) {
    throw storageError(err, `delete of ${key}`);
  }
};

// ------------------------------------------------------------ local copies
const CACHE_ROOT = path.join(env.tempDir, 'cache');
const CACHE_DIR = path.join(CACHE_ROOT, String(process.pid));
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 20;

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
};

// Each process keeps its own folder; folders of processes that have exited are removed.
let cacheReady = null;
const ensureCacheDir = () =>
  (cacheReady ??= (async () => {
    for (const name of await fsp.readdir(CACHE_ROOT).catch(() => [])) {
      const pid = Number(name);
      if (pid === process.pid || (Number.isInteger(pid) && pid > 0 && isAlive(pid))) continue;
      await fsp.rm(path.join(CACHE_ROOT, name), { recursive: true, force: true }).catch(() => {});
    }
    await fsp.mkdir(CACHE_DIR, { recursive: true });
  })());

const entries = new Map(); // key -> { path, refs, lastUsed, ready, stale }

// Every copy gets its own file name, so removing an expired copy can never touch a newer one.
const cachePathFor = (key) =>
  path.join(
    CACHE_DIR,
    `${crypto.createHash('sha256').update(key).digest('hex').slice(0, 24)}-${crypto.randomBytes(6).toString('hex')}${path.extname(key).toLowerCase()}`
  );

const removeFile = (file) => fsp.unlink(file).catch(() => {});

const download = async (key, file) => {
  await ensureCacheDir();
  const object = await getObject(key);
  if (!object) throw new AppError('The original file is missing from storage', 404);
  const partial = `${file}.${crypto.randomBytes(4).toString('hex')}.part`;
  try {
    await pipeline(object.Body, fs.createWriteStream(partial));
    await fsp.rename(partial, file);
  } catch (err) {
    await removeFile(partial);
    throw storageError(err, `download of ${key}`);
  }
};

const sweep = () => {
  const now = Date.now();
  const idle = [...entries.entries()].filter(([, e]) => e.refs === 0).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  let excess = entries.size - CACHE_MAX_ENTRIES;
  for (const [key, e] of idle) {
    if (now - e.lastUsed > CACHE_TTL_MS || excess > 0) {
      entries.delete(key);
      excess--;
      e.ready.then(() => removeFile(e.path), () => {});
    }
  }
};
setInterval(sweep, 60 * 1000).unref();

/**
 * Makes sure a local copy of the object exists and pins it until `release()`
 * is called. Concurrent callers share a single download.
 */
export const acquireLocalCopy = async (key) => {
  let e = entries.get(key);
  if (!e) {
    const file = cachePathFor(key);
    e = { path: file, refs: 0, lastUsed: Date.now(), stale: false };
    e.ready = download(key, file).catch((err) => {
      if (entries.get(key) === e) entries.delete(key);
      throw err;
    });
    entries.set(key, e);
  }
  e.refs++;
  e.lastUsed = Date.now();
  try {
    await e.ready;
  } catch (err) {
    e.refs--;
    throw err;
  }
  let released = false;
  return {
    path: e.path,
    release: () => {
      if (released) return;
      released = true;
      e.refs--;
      e.lastUsed = Date.now();
      if (e.stale && e.refs === 0) removeFile(e.path);
      else sweep();
    },
  };
};

export const withLocalCopy = async (key, fn) => {
  const copy = await acquireLocalCopy(key);
  try {
    return await fn(copy.path);
  } finally {
    copy.release();
  }
};

/** Keeps a file that is already on this server (e.g. a fresh upload) as the local copy of `key`. */
export const seedLocalCopy = async (key, sourcePath) => {
  if (entries.has(key)) return removeFile(sourcePath);
  await ensureCacheDir();
  const file = cachePathFor(key);
  try {
    await fsp.rename(sourcePath, file);
  } catch {
    try {
      await fsp.copyFile(sourcePath, file);
    } catch {
      return removeFile(sourcePath);
    }
    await removeFile(sourcePath);
  }
  entries.set(key, { path: file, refs: 0, lastUsed: Date.now(), ready: Promise.resolve(), stale: false });
  sweep();
};

/** Drops the local copy (used when a document is deleted). */
export const evictLocalCopy = (key) => {
  const e = entries.get(key);
  if (!e) return;
  entries.delete(key);
  e.stale = true;
  if (e.refs === 0) e.ready.then(() => removeFile(e.path), () => {});
};
