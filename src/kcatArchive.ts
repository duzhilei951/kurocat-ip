/**
 * Zero-dependency `.kcat` archive codec (standard ZIP container).
 *
 * Writes uncompressed (`STORE`, method 0) `.kcat` packages so any OS tool or Tauri WebView
 * can build/share them instantaneously, and reads both `STORE` (0) and `DEFLATE` (8) ZIP
 * files using the standard `DecompressionStream('deflate-raw')` Web/Node API.
 */

export interface KcatZipEntryInput {
  name: string;
  bytes: Uint8Array;
}

export interface KcatBundleFile {
  name: string;
  base64: string;
}

const MAX_ARCHIVE_ENTRIES = 32;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 16 * 1024 * 1024;
const ALLOWED_ENTRY_RE = /^(manifest\.json|(?:idle|blink|shy|happy|cross)\.(?:png|webp|jpg|jpeg))$/i;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function normalizeArchiveEntryName(raw: string): string | null {
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!cleaned || cleaned.includes('..') || cleaned.endsWith('/')) {
    return null;
  }
  const parts = cleaned.split('/').filter(Boolean);
  // Allow either flat `idle.png` or single-folder packed `my-cat/idle.png` from Finder/Explorer zip.
  if (parts.length > 2) return null;
  const leaf = parts[parts.length - 1];
  if (!ALLOWED_ENTRY_RE.test(leaf)) {
    return null;
  }
  return leaf.toLowerCase();
}

export function buildKcatArchive(entries: KcatZipEntryInput[]): Uint8Array {
  if (!entries.length) {
    throw new Error('角色包不能为空');
  }
  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new Error('角色包内文件数量过多');
  }

  let totalBytes = 0;
  const normalized: { nameBytes: Uint8Array; bytes: Uint8Array; crc: number }[] = [];
  for (const item of entries) {
    const safeName = normalizeArchiveEntryName(item.name);
    if (!safeName) {
      throw new Error(`不允许打包的文件名: ${item.name}`);
    }
    totalBytes += item.bytes.length;
    if (totalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('角色包总大小超过 16MB 上限');
    }
    normalized.push({
      nameBytes: textEncoder.encode(safeName),
      bytes: item.bytes,
      crc: crc32(item.bytes),
    });
  }

  let localTotal = 0;
  let cdTotal = 0;
  for (const e of normalized) {
    localTotal += 30 + e.nameBytes.length + e.bytes.length;
    cdTotal += 46 + e.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + cdTotal + 22);
  const view = new DataView(out.buffer);
  const offsets: number[] = [];
  let ptr = 0;

  for (const e of normalized) {
    offsets.push(ptr);
    view.setUint32(ptr, 0x04034b50, true);
    view.setUint16(ptr + 4, 20, true); // version needed: 2.0
    view.setUint16(ptr + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(ptr + 8, 0, true); // STORE
    view.setUint16(ptr + 10, 0, true);
    view.setUint16(ptr + 12, 0x5421, true);
    view.setUint32(ptr + 14, e.crc, true);
    view.setUint32(ptr + 18, e.bytes.length, true);
    view.setUint32(ptr + 22, e.bytes.length, true);
    view.setUint16(ptr + 26, e.nameBytes.length, true);
    view.setUint16(ptr + 28, 0, true);
    out.set(e.nameBytes, ptr + 30);
    out.set(e.bytes, ptr + 30 + e.nameBytes.length);
    ptr += 30 + e.nameBytes.length + e.bytes.length;
  }

  const cdOffset = ptr;
  for (let i = 0; i < normalized.length; i++) {
    const e = normalized[i];
    view.setUint32(ptr, 0x02014b50, true);
    view.setUint16(ptr + 4, 20, true);
    view.setUint16(ptr + 6, 20, true);
    view.setUint16(ptr + 8, 0x0800, true);
    view.setUint16(ptr + 10, 0, true);
    view.setUint16(ptr + 12, 0, true);
    view.setUint16(ptr + 14, 0x5421, true);
    view.setUint32(ptr + 16, e.crc, true);
    view.setUint32(ptr + 20, e.bytes.length, true);
    view.setUint32(ptr + 24, e.bytes.length, true);
    view.setUint16(ptr + 28, e.nameBytes.length, true);
    view.setUint16(ptr + 30, 0, true);
    view.setUint16(ptr + 32, 0, true);
    view.setUint16(ptr + 34, 0, true);
    view.setUint16(ptr + 36, 0, true);
    view.setUint32(ptr + 38, 0, true);
    view.setUint32(ptr + 42, offsets[i], true);
    out.set(e.nameBytes, ptr + 46);
    ptr += 46 + e.nameBytes.length;
  }

  view.setUint32(ptr, 0x06054b50, true);
  view.setUint16(ptr + 4, 0, true);
  view.setUint16(ptr + 6, 0, true);
  view.setUint16(ptr + 8, normalized.length, true);
  view.setUint16(ptr + 10, normalized.length, true);
  view.setUint32(ptr + 12, cdTotal, true);
  view.setUint32(ptr + 16, cdOffset, true);
  view.setUint16(ptr + 20, 0, true);

  return out;
}

async function inflateRawBytes(compressed: Uint8Array, expectedSize: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前运行环境不支持 deflate-raw 解压，请改用 STORE 压缩方式导出');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_TOTAL_UNCOMPRESSED_BYTES || (expectedSize > 0 && total > expectedSize + 64)) {
      throw new Error('角色包解压体积异常，已拒绝导入');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    out.set(ch, offset);
    offset += ch.byteLength;
  }
  return out;
}

export async function parseKcatArchive(archiveBytes: Uint8Array): Promise<KcatZipEntryInput[]> {
  if (archiveBytes.length < 22) {
    throw new Error('不是有效的 .kcat / ZIP 文件');
  }
  const view = new DataView(archiveBytes.buffer, archiveBytes.byteOffset, archiveBytes.byteLength);
  const minStart = Math.max(0, archiveBytes.length - 65558);
  let eocdOffset = -1;
  for (let i = archiveBytes.length - 22; i >= minStart; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('未找到 ZIP 目录尾，请确认文件是否为标准 .kcat 包');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (totalEntries === 0 || totalEntries > MAX_ARCHIVE_ENTRIES) {
    throw new Error('角色包条目数异常（应为 1~32 个文件）');
  }
  if (cdOffset >= eocdOffset) {
    throw new Error('ZIP 中央目录偏移非法');
  }

  const results: KcatZipEntryInput[] = [];
  const seenNames = new Set<string>();
  let totalUncompressed = 0;
  let ptr = cdOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > eocdOffset || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('ZIP 中央目录结构损坏');
    }
    const method = view.getUint16(ptr + 10, true);
    const expectedCrc = view.getUint32(ptr + 16, true);
    const compSize = view.getUint32(ptr + 20, true);
    const uncompSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);

    if (ptr + 46 + nameLen > eocdOffset) {
      throw new Error('ZIP 文件名越界');
    }
    const rawName = textDecoder.decode(archiveBytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    const normName = normalizeArchiveEntryName(rawName);
    if (!normName) {
      continue;
    }
    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('角色包解压总大小超过 16MB 限制');
    }

    if (localOffset + 30 > cdOffset || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error(`文件 ${normName} 的本地文件头损坏`);
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > cdOffset) {
      throw new Error(`文件 ${normName} 数据区间越界`);
    }

    const slice = archiveBytes.subarray(dataStart, dataEnd);
    let decoded: Uint8Array;
    if (method === 0) {
      decoded = new Uint8Array(slice);
    } else if (method === 8) {
      decoded = await inflateRawBytes(slice, uncompSize);
    } else {
      throw new Error(`不支持的 ZIP 压缩算法 (${method})，仅支持 STORE / DEFLATE`);
    }

    if (expectedCrc !== 0 && crc32(decoded) !== expectedCrc) {
      throw new Error(`文件 ${normName} CRC 校验失败，可能已损坏`);
    }
    if (!seenNames.has(normName)) {
      seenNames.add(normName);
      results.push({ name: normName, bytes: decoded });
    }
  }

  return results;
}
