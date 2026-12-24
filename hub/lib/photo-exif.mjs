// Read only DateTimeOriginal. The uploaded files are canvas encodes of pixels.
function tiffDate(bytes) {
  const hasPrefix =
    bytes.length >= 6 &&
    String.fromCharCode(...bytes.subarray(0, 6)) === "Exif\0\0";
  const offset = hasPrefix ? 6 : 0;
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset + offset,
    bytes.length - offset,
  );
  if (view.byteLength < 8) return null;
  const mark = view.getUint16(0);
  if (mark !== 0x4949 && mark !== 0x4d4d) return null;
  const little = mark === 0x4949;
  if (view.getUint16(2, little) !== 42) return null;
  function tag(directory, type) {
    if (directory < 8 || directory > view.byteLength - 2) return -1;
    const n = view.getUint16(directory, little);
    if (directory + 2 + n * 12 > view.byteLength) return -1;
    for (let i = directory + 2; i < directory + 2 + n * 12; i += 12)
      if (view.getUint16(i, little) === type) return i;
    return -1;
  }
  const root = view.getUint32(4, little);
  const exif = tag(root, 0x8769);
  const found = tag(
    exif >= 0 ? view.getUint32(exif + 8, little) : root,
    0x9003,
  );
  if (
    found < 0 ||
    view.getUint16(found + 2, little) !== 2 ||
    view.getUint32(found + 4, little) < 10
  )
    return null;
  const start = view.getUint32(found + 8, little);
  if (start < 8 || start > view.byteLength - 10) return null;
  const raw = String.fromCharCode(
    ...bytes.subarray(offset + start, offset + start + 10),
  );
  if (!/^[1-9]\d{3}:\d{2}:\d{2}$/.test(raw)) return null;
  const day = raw.replaceAll(":", "-");
  const value = new Date(day);
  return Number.isFinite(+value) && value.toISOString().startsWith(day)
    ? day
    : null;
}

export async function originalPhotoDate(file) {
  const read = async (offset, length) =>
    new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
  const head = await read(0, 12);
  const word = (bytes, offset) =>
    String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (head[0] === 0xff && head[1] === 0xd8) {
    const bytes = await read(0, Math.min(file.size, 2 * 1024 * 1024));
    for (let i = 2; i + 4 <= bytes.length;) {
      if (bytes[i] !== 0xff) break;
      if (bytes[i + 1] === 0xff) {
        i++;
        continue;
      }
      if (bytes[i + 1] === 0xda || bytes[i + 1] === 0xd9) break;
      const length = bytes[i + 2] * 256 + bytes[i + 3];
      if (length < 2 || i + 2 + length > bytes.length) break;
      if (bytes[i + 1] === 0xe1) {
        const found = tiffDate(bytes.subarray(i + 4, i + 2 + length));
        if (found) return found;
      }
      i += 2 + length;
    }
  } else if (
    (word(head, 0) === "RIFF" && word(head, 8) === "WEBP") ||
    (head[0] === 137 && word(head, 1).slice(0, 3) === "PNG")
  ) {
    const webp = head[0] === 82;
    for (let i = webp ? 12 : 8; i + 8 <= file.size;) {
      const chunk = await read(i, 8);
      const length = new DataView(chunk.buffer).getUint32(webp ? 4 : 0, webp);
      if (length > file.size - i - 8) break;
      if (word(chunk, webp ? 0 : 4) === (webp ? "EXIF" : "eXIf"))
        return length <= 1024 * 1024
          ? tiffDate(await read(i + 8, length))
          : null;
      i += 8 + length + (webp ? length % 2 : 4);
    }
  }
  return null;
}
