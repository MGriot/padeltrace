import zlib from 'node:zlib';
import fs from 'node:fs';

function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Padel/tennis ball on a transparent background: a shaded yellow-green
// sphere with a curved white seam, anti-aliased edge. Icon safe-zone
// convention keeps the ball inset from the canvas edge (most launchers/UI
// chrome crop or mask the outer edge of a square icon).
const SIZE = 288;
const cx = SIZE / 2;
const cy = SIZE / 2;
const R = SIZE * 0.4;

const DARK = [0xa8, 0xc8, 0x2a];
const LIGHT = [0xe9, 0xf7, 0x8f];
const SEAM = [0xff, 0xff, 0xff];
const LIGHT_DIR = { x: -0.6, y: -0.6 };

const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (1 + SIZE * 4);
  raw[rowStart] = 0; // filter type none
  for (let x = 0; x < SIZE; x++) {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const px = rowStart + 1 + x * 4;

    if (dist > R + 1.5) {
      raw[px] = 0; raw[px + 1] = 0; raw[px + 2] = 0; raw[px + 3] = 0;
      continue;
    }

    const shade = Math.min(1, Math.max(0, 0.55 + 0.55 * (-(dx / R) * LIGHT_DIR.x - (dy / R) * LIGHT_DIR.y)));
    let r = lerp(DARK[0], LIGHT[0], shade);
    let g = lerp(DARK[1], LIGHT[1], shade);
    let b = lerp(DARK[2], LIGHT[2], shade);

    const v = dy / R;
    const seamOffset = R * 0.55 * Math.sin(v * Math.PI);
    const seamDist = Math.min(Math.abs(dx - seamOffset), Math.abs(dx + seamOffset));
    const seamThickness = R * 0.1;
    if (seamDist < seamThickness) {
      const t = (1 - seamDist / seamThickness) * 0.85;
      r = lerp(r, SEAM[0], t);
      g = lerp(g, SEAM[1], t);
      b = lerp(b, SEAM[2], t);
    }

    let alpha = 255;
    if (dist > R - 1) alpha = Math.round(255 * Math.max(0, (R + 1 - dist) / 2));

    raw[px] = Math.round(r);
    raw[px + 1] = Math.round(g);
    raw[px + 2] = Math.round(b);
    raw[px + 3] = alpha;
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type: RGBA
ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

const idat = zlib.deflateSync(raw);

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', idat),
  chunk('IEND', Buffer.alloc(0)),
]);

// One copy per app.json target *key* (confirmed against a real zeus build,
// not the nested platforms[].name) -- Zepp OS resolves app.json's "icon" (a
// bare filename) against assets/<targetKey>/, not a single shared assets/ file.
for (const targetKey of ['active-max']) {
  const dir = `assets/${targetKey}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/icon.png`, png);
  console.log(`Wrote ${dir}/icon.png`, png.length, 'bytes');
}
