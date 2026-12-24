/**
 * G61-S4c-B2d-B2 — unit tests for the Full-Product modal helpers (bulk-frame.ts).
 *
 *   cd apps/admin && npx tsc \
 *     src/components/products/bulk/bulk-frame.ts \
 *     src/components/products/bulk/__tests__/bulk-frame.unit.test.ts \
 *     --outDir /tmp/g61-b2db2 --module commonjs --target ES2020 \
 *     --moduleResolution node --esModuleInterop --skipLibCheck
 *   node /tmp/g61-b2db2/__tests__/bulk-frame.unit.test.js
 */
import { strict as assert } from 'node:assert';
import {
  EMBED_TAB_MAP,
  readEmbedTab,
} from '../bulk-frame';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

test('readEmbedTab maps external keys to real form tabs', () => {
  assert.equal(readEmbedTab('?tab=images'), 'media');
  assert.equal(readEmbedTab('?tab=category'), 'categories');
  assert.equal(readEmbedTab('?tab=extra'), 'metadata');
  assert.equal(readEmbedTab('?tab=related'), 'metadata');
  assert.equal(readEmbedTab('?tab=main'), 'general');
  assert.equal(readEmbedTab('?tab=pricing'), 'pricing');
});

test('readEmbedTab: unknown key → null (default behaviour preserved)', () => {
  assert.equal(readEmbedTab('?tab=bogus'), null);
  assert.equal(readEmbedTab('?tab='), null);
  assert.equal(readEmbedTab(''), null);
});

test('readEmbedTab accepts an already-real tab id', () => {
  assert.equal(readEmbedTab('?tab=general'), 'general');
});

test('tab map covers every documented external key', () => {
  for (const k of ['main', 'images', 'category', 'extra', 'seo', 'pricing', 'related']) {
    assert.ok(EMBED_TAB_MAP[k], `missing mapping for ${k}`);
  }
});

console.log(`\npassed: ${passed}, failed: 0`);