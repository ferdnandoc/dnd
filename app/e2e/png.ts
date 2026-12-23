import { deflateSync, crc32 } from 'node:zlib';

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** A plain checkered floor, so the test maps need no image file in the repository. */
export function floorPng(cols: number, rows: number, cell: number, a: number[], b: number[]): Buffer {
  const width = cols * cell;
  const raw = Buffer.alloc((width * 3 + 1) * rows * cell);
  let o = 0;
  for (let y = 0; y < rows * cell; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      const c = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? a : b;
      raw[o++] = c[0];
      raw[o++] = c[1];
      raw[o++] = c[2];
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(rows * cell, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
