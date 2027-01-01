import assert from "node:assert/strict";

export function tarEntries(archive: Buffer) {
  const entries: Array<{ name: string; mode: number; content: Buffer }> = [];
  for (let offset = 0; offset + 512 <= archive.length;) {
    const header = archive.subarray(offset, offset + 512);
    const text = (start: number, length: number) => header.subarray(start, start + length).toString("utf8").replace(/\0.*$/su, "");
    const name = text(0, 100);
    if (!name) break;
    const prefix = text(345, 155);
    const size = parseInt(text(124, 12).trim(), 8);
    assert.ok(Number.isSafeInteger(size) && size >= 0);
    assert.ok(offset + 512 + size <= archive.length);
    entries.push({ name: prefix ? `${prefix}/${name}` : name, mode: parseInt(text(100, 8).trim(), 8) & 0o777, content: archive.subarray(offset + 512, offset + 512 + size) });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

export function zipEntries(archive: Buffer) {
  let end = archive.length - 22;
  while (end >= Math.max(0, archive.length - 65_557) && archive.readUInt32LE(end) !== 0x06054b50) end--;
  assert.ok(end >= 0, "ZIP must have a central directory");
  const count = archive.readUInt16LE(end + 10);
  let offset = archive.readUInt32LE(end + 16);
  const entries: Array<{ name: string; mode: number; system: number }> = [];
  for (let index = 0; index < count; index++) {
    assert.equal(archive.readUInt32LE(offset), 0x02014b50);
    const nameLength = archive.readUInt16LE(offset + 28);
    entries.push({
      name: archive.subarray(offset + 46, offset + 46 + nameLength).toString("utf8"),
      mode: (archive.readUInt32LE(offset + 38) >>> 16) & 0o777,
      system: archive[offset + 5]!,
    });
    offset += 46 + nameLength + archive.readUInt16LE(offset + 30) + archive.readUInt16LE(offset + 32);
  }
  return entries;
}
