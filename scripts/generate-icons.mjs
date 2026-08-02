/**
 * Renders the app icon to PNG at the sizes the web manifest asks for.
 *
 * The icon is a handful of rounded capsules, so rasterising it directly is
 * simpler (and far lighter) than adding a headless browser or an SVG library
 * just to produce two files. Run with: npm run icons
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

const BG = [0x0d, 0x0f, 0x13];
const INK = [0x4c, 0x8d, 0xff];

/** Design-space (512×512) geometry, matching public/icon.svg. */
const CORNER_RADIUS = 112;
const STROKE = 30;
const BARS = [
  // [x1, y1, x2, y2]
  [154, 168, 154, 344],
  [112, 208, 112, 304],
  [358, 168, 358, 344],
  [400, 208, 400, 304],
  [154, 256, 358, 256],
];

/** Shortest distance from a point to a line segment. */
function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSq));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** Inside test for the rounded background square. */
function insideRoundedRect(px, py, size, radius) {
  const inset = Math.min(px, py, size - px, size - py);
  if (inset < 0) return false;
  const cx = Math.min(Math.max(px, radius), size - radius);
  const cy = Math.min(Math.max(py, radius), size - radius);
  const dx = px - cx;
  const dy = py - cy;
  // Only the corner regions need the circular test.
  if (dx === 0 || dy === 0) return true;
  return Math.hypot(dx, dy) <= radius;
}

const SAMPLES = 4;

function render(size) {
  const scale = size / 512;
  const radius = CORNER_RADIUS * scale;
  const half = (STROKE / 2) * scale;
  const bars = BARS.map(([x1, y1, x2, y2]) => [x1 * scale, y1 * scale, x2 * scale, y2 * scale]);

  const pixels = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let bgCoverage = 0;
      let inkCoverage = 0;

      // Supersample so the curves and caps come out smooth.
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const px = x + (sx + 0.5) / SAMPLES;
          const py = y + (sy + 0.5) / SAMPLES;

          if (!insideRoundedRect(px, py, size, radius)) continue;
          bgCoverage++;

          for (const [x1, y1, x2, y2] of bars) {
            if (distanceToSegment(px, py, x1, y1, x2, y2) <= half) {
              inkCoverage++;
              break;
            }
          }
        }
      }

      const total = SAMPLES * SAMPLES;
      const alpha = bgCoverage / total;
      const inkRatio = bgCoverage === 0 ? 0 : inkCoverage / bgCoverage;

      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        pixels[offset + channel] = Math.round(
          BG[channel] * (1 - inkRatio) + INK[channel] * inkRatio,
        );
      }
      pixels[offset + 3] = Math.round(alpha * 255);
    }
  }

  return pixels;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([length, body, crc]);
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = -1;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return c ^ -1;
}

function encodePng(pixels, size) {
  // Each scanline is prefixed with filter type 0 (none).
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type: RGBA

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  const file = join(OUT_DIR, `icon-${size}.png`);
  writeFileSync(file, encodePng(render(size), size));
  console.log(`wrote ${file}`);
}
