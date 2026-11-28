/**
 * Genera los iconos PNG de la PWA sin dependencias externas.
 *
 * Dibuja un triángulo de advertencia sobre fondo oscuro y codifica PNG a mano
 * (zlib + CRC32). Uso: npm run icons
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = resolve(ROOT, 'assets', 'icons');
const SAMPLES = 3;

const hex = (value) => [
  parseInt(value.slice(1, 3), 16),
  parseInt(value.slice(3, 5), 16),
  parseInt(value.slice(5, 7), 16),
];

const BG_TOP = hex('#1b3049');
const BG_BOTTOM = hex('#0b1220');
const ORANGE_TOP = hex('#fb923c');
const ORANGE_BOTTOM = hex('#ea580c');
const INK = hex('#0b1220');

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function insideRoundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  if (x < 0 || y < 0 || x > width || y > height) return false;
  const cx = Math.min(Math.max(x, r), width - r);
  const cy = Math.min(Math.max(y, r), height - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function triangleContains(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function roundedBarContains(x, y, left, top, width, height, radius) {
  return insideRoundedRect(x - left, y - top, width, height, radius);
}

/** Color RGBA (0-255) de un punto normalizado 0..1. */
function sample(nx, ny, { maskable }) {
  const bgRadius = maskable ? 0 : 0.215;
  if (!insideRoundedRect(nx, ny, 1, 1, bgRadius)) return [0, 0, 0, 0];

  // Zona segura para iconos maskable: el contenido se reduce al 74 %.
  const scale = maskable ? 0.74 : 1;
  const x = 0.5 + (nx - 0.5) / scale;
  const y = 0.5 + (ny - 0.5) / scale;

  const background = mix(BG_TOP, BG_BOTTOM, Math.min(1, (nx + ny) / 1.4));

  const inTriangle = triangleContains(x, y, 0.5, 0.18, 0.15, 0.79, 0.85, 0.79);
  if (!inTriangle) return [...background, 255];

  const orange = mix(ORANGE_TOP, ORANGE_BOTTOM, Math.min(1, Math.max(0, (y - 0.18) / 0.61)));

  const bar = roundedBarContains(x, y, 0.466, 0.375, 0.068, 0.205, 0.034);
  const dot = (x - 0.5) ** 2 + (y - 0.675) ** 2 <= 0.042 ** 2;
  if (bar || dot) return [...INK, 255];

  return [...orange, 255];
}

function render(size, options) {
  const pixels = Buffer.alloc(size * size * 4);
  const step = 1 / (size * SAMPLES);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const nx = px / size + (sx + 0.5) * step;
          const ny = py / size + (sy + 0.5) * step;
          const [sr, sg, sb, sa] = sample(nx, ny, options);
          const alpha = sa / 255;
          r += sr * alpha;
          g += sg * alpha;
          b += sb * alpha;
          a += alpha;
        }
      }
      const offset = (py * size + px) * 4;
      if (a === 0) {
        pixels[offset] = 0;
        pixels[offset + 1] = 0;
        pixels[offset + 2] = 0;
        pixels[offset + 3] = 0;
      } else {
        pixels[offset] = Math.round(r / a);
        pixels[offset + 1] = Math.round(g / a);
        pixels[offset + 2] = Math.round(b / a);
        pixels[offset + 3] = Math.round((a / (SAMPLES * SAMPLES)) * 255);
      }
    }
  }
  return pixels;
}

// ------------------------------- Codificador PNG ---------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, pixels) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filtro "None"
    pixels.copy(raw, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function writeIcon(name, size, options = { maskable: false }) {
  const file = resolve(OUT_DIR, name);
  writeFileSync(file, encodePng(size, render(size, options)));
  console.log(`Icono generado: ${file} (${size}x${size})`);
}

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Prueba Funcional">
  <rect width="64" height="64" rx="14" fill="#0b1220"/>
  <path d="M32 10 5 56h54L32 10Z" fill="#f97316"/>
  <rect x="29.6" y="25" width="4.8" height="13" rx="2.4" fill="#0b1220"/>
  <circle cx="32" cy="45" r="3" fill="#0b1220"/>
</svg>
`;

mkdirSync(OUT_DIR, { recursive: true });
writeIcon('icon-192.png', 192);
writeIcon('icon-512.png', 512);
writeIcon('icon-maskable-512.png', 512, { maskable: true });
writeIcon('apple-touch-icon.png', 180);
writeIcon('favicon-32.png', 32);
writeFileSync(resolve(OUT_DIR, 'favicon.svg'), FAVICON_SVG, 'utf8');
console.log(`Icono generado: ${resolve(OUT_DIR, 'favicon.svg')}`);
