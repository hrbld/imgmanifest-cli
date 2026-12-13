import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export interface AssetRecord {
  hash: string;
  cacheKey: string;
  bytes: number;
  mime: string;
}

export interface Manifest {
  version: 1;
  algorithm: 'sha256';
  generatedAt: string;
  root: string;
  assets: Record<string, AssetRecord>;
}

export interface CollectOptions {
  extensions?: Set<string>;
  generatedAt?: string;
  includeHidden?: boolean;
}

const DEFAULT_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.svg',
  '.ico',
]);

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

export function extensionOf(filePath: string): string {
  return path.extname(filePath).toLowerCase();
}

export function isImageFile(filePath: string, extensions = DEFAULT_EXTENSIONS): boolean {
  return extensions.has(extensionOf(filePath));
}

export function mimeFor(filePath: string): string {
  return MIME_BY_EXT[extensionOf(filePath)] ?? 'application/octet-stream';
}

export function hashBuffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

export function cacheKeyFor(hash: string, length = 12): string {
  if (length < 6 || length > hash.length) {
    throw new RangeError('cache key length must be between 6 and hash length');
  }
  return hash.slice(0, length);
}

function shouldSkip(name: string, includeHidden: boolean): boolean {
  return !includeHidden && name.startsWith('.');
}

function normalizeRelative(root: string, fullPath: string): string {
  return path.relative(root, fullPath).split(path.sep).join('/');
}

interface WalkOptions {
  extensions: Set<string>;
  includeHidden: boolean;
}

async function walk(current: string, options: WalkOptions, out: string[]): Promise<void> {
  const entries = await readdir(current, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (shouldSkip(entry.name, options.includeHidden)) continue;
    const fullPath = path.join(current, entry.name);
    if (entry.isDirectory()) {
      await walk(fullPath, options, out);
      continue;
    }
    if (!entry.isFile()) continue;
    if (isImageFile(fullPath, options.extensions)) out.push(fullPath);
  }
}

export async function collectAssets(root: string, options: CollectOptions = {}): Promise<Manifest> {
  const absoluteRoot = path.resolve(root);
  const rootStat = await stat(absoluteRoot);
  if (!rootStat.isDirectory()) throw new Error(`not a directory: ${root}`);
  const extensions = options.extensions ?? DEFAULT_EXTENSIONS;
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const files: string[] = [];
  await walk(absoluteRoot, { extensions, includeHidden: options.includeHidden ?? false }, files);
  const assets: Record<string, AssetRecord> = {};
  for (const file of files) {
    const buffer = await readFile(file);
    const hash = hashBuffer(buffer);
    const relative = normalizeRelative(absoluteRoot, file);
    assets[relative] = {
      hash,
      cacheKey: cacheKeyFor(hash),
      bytes: buffer.byteLength,
      mime: mimeFor(file),
    };
  }
  return {
    version: 1,
    algorithm: 'sha256',
    generatedAt,
    root: path.basename(absoluteRoot),
    assets,
  };
}

export function parseExtensions(value: string): Set<string> | undefined {
  const parts = value.split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
  if (parts.length === 0) return undefined;
  return new Set(parts.map((part) => (part.startsWith('.') ? part : `.${part}`)));
}

export function formatManifest(manifest: Manifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
