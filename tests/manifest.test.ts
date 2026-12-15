import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  cacheKeyFor,
  collectAssets,
  formatManifest,
  hashBuffer,
  isImageFile,
  parseExtensions,
} from '../src/manifest.ts';

const PNG_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
const JPG_BYTES = Buffer.from('ffd8ffdb', 'hex');

async function withTempTree(run: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'imgmanifest-'));
  try {
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('hashBuffer returns the sha256 digest for empty input', () => {
  const expected = createHash('sha256').update(Buffer.alloc(0)).digest('hex');
  assert.equal(hashBuffer(Buffer.alloc(0)), expected);
});

test('cacheKeyFor slices a digest and validates length', () => {
  assert.equal(cacheKeyFor('abcdef1234567890', 8), 'abcdef12');
  assert.throws(() => cacheKeyFor('abc', 2), RangeError);
});

test('isImageFile matches default extensions case-insensitively', () => {
  assert.equal(isImageFile('logo.PNG'), true);
  assert.equal(isImageFile('notes.txt'), false);
});

test('collectAssets hashes nested images and ignores hidden files', async () => {
  await withTempTree(async (root) => {
    await mkdir(path.join(root, 'icons'), { recursive: true });
    await mkdir(path.join(root, '.cache'), { recursive: true });
    await writeFile(path.join(root, 'logo.png'), PNG_BYTES);
    await writeFile(path.join(root, 'icons', 'arrow.svg'), '<svg></svg>');
    await writeFile(path.join(root, '.cache', 'hidden.png'), PNG_BYTES);
    await writeFile(path.join(root, 'notes.txt'), 'not an image');

    const manifest = await collectAssets(root, { generatedAt: '2024-01-01T00:00:00.000Z' });

    assert.equal(manifest.version, 1);
    assert.equal(manifest.algorithm, 'sha256');
    assert.equal(manifest.generatedAt, '2024-01-01T00:00:00.000Z');
    assert.deepEqual(Object.keys(manifest.assets).sort(), ['icons/arrow.svg', 'logo.png']);
    assert.equal(manifest.assets['logo.png']?.bytes, PNG_BYTES.byteLength);
    assert.equal(manifest.assets['logo.png']?.mime, 'image/png');
    assert.equal(manifest.assets['icons/arrow.svg']?.mime, 'image/svg+xml');
    assert.equal(manifest.assets['logo.png']?.cacheKey.length, 12);
  });
});

test('collectAssets honors custom extension filters', async () => {
  await withTempTree(async (root) => {
    await writeFile(path.join(root, 'photo.jpg'), JPG_BYTES);
    await writeFile(path.join(root, 'photo.png'), PNG_BYTES);

    const manifest = await collectAssets(root, { extensions: new Set(['.jpg']) });

    assert.deepEqual(Object.keys(manifest.assets), ['photo.jpg']);
  });
});

test('parseExtensions normalizes values and handles empty input', () => {
  const parsed = parseExtensions('PNG, .jpg ,svg');
  assert.ok(parsed);
  assert.deepEqual([...parsed], ['.png', '.jpg', '.svg']);
  assert.equal(parseExtensions(' , '), undefined);
});

test('formatManifest returns parseable JSON with a trailing newline', () => {
  const text = formatManifest({
    version: 1,
    algorithm: 'sha256',
    generatedAt: '2024-01-01T00:00:00.000Z',
    root: 'img',
    assets: {},
  });
  assert.ok(text.endsWith('\n'));
  assert.deepEqual(JSON.parse(text).assets, {});
});
