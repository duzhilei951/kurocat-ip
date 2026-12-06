import assert from 'node:assert/strict';
import test from 'node:test';
import {
  base64ToBytes,
  buildKcatArchive,
  bytesToBase64,
  parseKcatArchive,
} from '../src/kcatArchive.ts';

test('kcat archive: STORE roundtrip preserves manifest and sprites cleanly', async () => {
  const manifestBytes = new TextEncoder().encode(JSON.stringify({ id: 'cloud-fox', name: '云狐' }));
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

  const zip = buildKcatArchive([
    { name: 'manifest.json', bytes: manifestBytes },
    { name: 'idle.png', bytes: pngBytes },
  ]);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);

  const parsed = await parseKcatArchive(zip);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'manifest.json');
  assert.deepEqual(parsed[0].bytes, manifestBytes);
  assert.equal(parsed[1].name, 'idle.png');
  assert.deepEqual(parsed[1].bytes, pngBytes);

  const b64 = bytesToBase64(zip);
  assert.deepEqual(base64ToBytes(b64), zip);
});

test('kcat archive: parses DEFLATE-compressed archives from external zip tools', async () => {
  const manifestBytes = new TextEncoder().encode(JSON.stringify({ id: 'star-cat', name: '星猫' }));
  const stream = new Blob([manifestBytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const compBuf = new Uint8Array(await new Response(stream).arrayBuffer());

  // Build minimal valid DEFLATE entry wrapping a nested folder name `star-cat/manifest.json`
  const enc = new TextEncoder();
  const nameBytes = enc.encode('star-cat/manifest.json');
  const local = new Uint8Array(30 + nameBytes.length + compBuf.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true);
  lv.setUint16(4, 20, true);
  lv.setUint16(8, 8, true); // DEFLATE
  lv.setUint32(18, compBuf.length, true);
  lv.setUint32(22, manifestBytes.length, true);
  lv.setUint16(26, nameBytes.length, true);
  local.set(nameBytes, 30);
  local.set(compBuf, 30 + nameBytes.length);

  const cd = new Uint8Array(46 + nameBytes.length);
  const cv = new DataView(cd.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint16(4, 20, true);
  cv.setUint16(6, 20, true);
  cv.setUint16(10, 8, true);
  cv.setUint32(20, compBuf.length, true);
  cv.setUint32(24, manifestBytes.length, true);
  cv.setUint16(28, nameBytes.length, true);
  cd.set(nameBytes, 46);

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, 1, true);
  ev.setUint16(10, 1, true);
  ev.setUint32(12, cd.length, true);
  ev.setUint32(16, local.length, true);

  const combined = new Uint8Array(local.length + cd.length + eocd.length);
  combined.set(local, 0);
  combined.set(cd, local.length);
  combined.set(eocd, local.length + cd.length);

  const parsed = await parseKcatArchive(combined);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'manifest.json');
  assert.deepEqual(parsed[0].bytes, manifestBytes);
});

test('kcat archive: rejects path traversal or unsafe file extensions', () => {
  assert.throws(() =>
    buildKcatArchive([{ name: '../evil.png', bytes: new Uint8Array([1, 2, 3]) }]),
  );
  assert.throws(() =>
    buildKcatArchive([{ name: 'run.exe', bytes: new Uint8Array([1, 2, 3]) }]),
  );
});
