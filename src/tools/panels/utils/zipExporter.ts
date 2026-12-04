/**
 * utils/zipExporter.ts
 * Clean client-side PKZip archive builder supporting synchronous Store (method 0)
 * and async native DEFLATE (method 8 via CompressionStream('deflate-raw')).
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(data: Uint8Array): number {
  let crc = 0 ^ -1;
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ data[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

export interface ZipEntry {
  filename: string;
  data: Uint8Array;
}

interface PreparedZipRecord {
  nameBytes: Uint8Array;
  compressed: Uint8Array;
  uncompressedSize: number;
  crc: number;
  method: 0 | 8;
  offset: number;
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || data.length < 64) {
    return null;
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    void writer.write(copy).then(() => writer.close());

    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLen += value.byteLength;
      }
    }
    if (totalLen >= data.byteLength) return null;
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

function assembleZipBuffer(records: PreparedZipRecord[], centralDirSize: number, totalLocalSize: number): Uint8Array {
  const totalZipSize = totalLocalSize + centralDirSize + 22;
  const buffer = new Uint8Array(totalZipSize);
  const view = new DataView(buffer.buffer);

  let pos = 0;
  for (const rec of records) {
    // Local file header signature: 0x04034b50
    view.setUint32(pos, 0x04034b50, true);
    view.setUint16(pos + 4, 20, true); // version needed (2.0)
    view.setUint16(pos + 6, 0x0800, true); // UTF-8 filename encoding
    view.setUint16(pos + 8, rec.method, true); // 0 = Store, 8 = Deflate
    view.setUint16(pos + 10, 0, true); // last mod time
    view.setUint16(pos + 12, 0x5421, true); // last mod date (valid DOS date)
    view.setUint32(pos + 14, rec.crc, true);
    view.setUint32(pos + 18, rec.compressed.length, true);
    view.setUint32(pos + 22, rec.uncompressedSize, true);
    view.setUint16(pos + 26, rec.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true); // extra field length
    pos += 30;

    buffer.set(rec.nameBytes, pos);
    pos += rec.nameBytes.length;

    buffer.set(rec.compressed, pos);
    pos += rec.compressed.length;
  }

  const centralDirStart = pos;
  for (const rec of records) {
    // Central directory header signature: 0x02014b50
    view.setUint32(pos, 0x02014b50, true);
    view.setUint16(pos + 4, 20, true); // version made by
    view.setUint16(pos + 6, 20, true); // version needed
    view.setUint16(pos + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(pos + 10, rec.method, true);
    view.setUint16(pos + 12, 0, true);
    view.setUint16(pos + 14, 0x5421, true);
    view.setUint32(pos + 16, rec.crc, true);
    view.setUint32(pos + 20, rec.compressed.length, true);
    view.setUint32(pos + 24, rec.uncompressedSize, true);
    view.setUint16(pos + 28, rec.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true);
    view.setUint16(pos + 32, 0, true);
    view.setUint16(pos + 34, 0, true);
    view.setUint16(pos + 36, 0, true);
    view.setUint32(pos + 38, 0, true);
    view.setUint32(pos + 42, rec.offset, true);
    pos += 46;

    buffer.set(rec.nameBytes, pos);
    pos += rec.nameBytes.length;
  }

  // End of Central Directory Record: 0x06054b50
  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, records.length, true);
  view.setUint16(pos + 10, records.length, true);
  view.setUint32(pos + 12, centralDirSize, true);
  view.setUint32(pos + 16, centralDirStart, true);
  view.setUint16(pos + 20, 0, true);

  return buffer;
}

/**
 * Synchronous uncompressed PKZip builder (Store method) — ideal for fast 3MF container creation.
 */
export function buildZipArchiveSync(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const records: PreparedZipRecord[] = [];
  let currentOffset = 0;
  let totalLocalSize = 0;
  let centralDirSize = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.filename);
    const crc = computeCrc32(entry.data);
    records.push({
      nameBytes,
      compressed: entry.data,
      uncompressedSize: entry.data.length,
      crc,
      method: 0,
      offset: currentOffset,
    });
    const localHeaderSize = 30 + nameBytes.length + entry.data.length;
    currentOffset += localHeaderSize;
    totalLocalSize += localHeaderSize;
    centralDirSize += 46 + nameBytes.length;
  }

  return assembleZipBuffer(records, centralDirSize, totalLocalSize);
}

/**
 * Asynchronous DEFLATE-compressed PKZip builder with Store fallback.
 */
export async function buildZipArchiveCompressed(entries: ZipEntry[]): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const records: PreparedZipRecord[] = [];
  let currentOffset = 0;
  let totalLocalSize = 0;
  let centralDirSize = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.filename);
    const crc = computeCrc32(entry.data);
    const deflated = await deflateRaw(entry.data);
    const compressed = deflated ?? entry.data;
    const method: 0 | 8 = deflated ? 8 : 0;

    records.push({
      nameBytes,
      compressed,
      uncompressedSize: entry.data.length,
      crc,
      method,
      offset: currentOffset,
    });
    const localHeaderSize = 30 + nameBytes.length + compressed.length;
    currentOffset += localHeaderSize;
    totalLocalSize += localHeaderSize;
    centralDirSize += 46 + nameBytes.length;
  }

  return assembleZipBuffer(records, centralDirSize, totalLocalSize);
}
