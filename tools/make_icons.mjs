#!/usr/bin/env node
/**
 * 生成扩展图标 icons/icon16.png · icon48.png · icon128.png
 * 纯 Node 标准库（zlib + 手写 PNG 编码），不依赖任何第三方包。
 * 用法：node tools/make_icons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'icons');

/* ---------- CRC32 ---------- */
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'latin1');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
};

/* ---------- 绘制 ---------- */
const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const TOP = [58, 120, 255];
const BOTTOM = [22, 38, 68];

const roundedCoverage = (x, y, size, radius) => {
  const cx = Math.min(Math.max(x, radius), size - radius);
  const cy = Math.min(Math.max(y, radius), size - radius);
  const d = Math.hypot(x - cx, y - cy);
  return Math.max(0, Math.min(1, radius - d + 0.5));
};

const inTriangle = (px, py, a, b, c) => {
  const sign = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = sign([px, py], a, b);
  const d2 = sign([px, py], b, c);
  const d3 = sign([px, py], c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
};

const makeIcon = (size) => {
  const radius = Math.max(2, size * 0.22);
  const ss = 3;
  const tri = [
    [size * 0.4, size * 0.29],
    [size * 0.4, size * 0.71],
    [size * 0.73, size * 0.5]
  ];
  const dot = [size * 0.3, size * 0.74];
  const dotR = Math.max(1, size * 0.075);

  const raw = Buffer.alloc((size * 4 + 1) * size);
  let p = 0;

  for (let j = 0; j < size; j++) {
    raw[p++] = 0; // filter: none
    for (let i = 0; i < size; i++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = i + (sx + 0.5) / ss;
          const y = j + (sy + 0.5) / ss;
          const cov = roundedCoverage(x, y, size, radius);
          if (cov <= 0) continue;

          let col = lerp(TOP, BOTTOM, y / size);
          const hl = Math.max(0, 1 - Math.hypot(x - size * 0.3, y - size * 0.25) / (size * 0.9));
          col = col.map((v) => Math.min(255, Math.round(v + 26 * hl)));

          if (inTriangle(x, y, tri[0], tri[1], tri[2])) col = [245, 250, 255];
          if (Math.hypot(x - dot[0], y - dot[1]) <= dotR) col = [70, 209, 127];

          r += col[0] * cov;
          g += col[1] * cov;
          b += col[2] * cov;
          a += cov;
        }
      }

      const n = ss * ss;
      if (a <= 0) {
        raw[p++] = 0; raw[p++] = 0; raw[p++] = 0; raw[p++] = 0;
      } else {
        raw[p++] = Math.round(r / a);
        raw[p++] = Math.round(g / a);
        raw[p++] = Math.round(b / a);
        raw[p++] = Math.round((255 * a) / n);
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
};

fs.mkdirSync(OUT, { recursive: true });
for (const s of [16, 48, 128]) {
  const buf = makeIcon(s);
  const file = path.join(OUT, `icon${s}.png`);
  fs.writeFileSync(file, buf);
  console.log(`icon${s}.png  ${buf.length} bytes`);
}
