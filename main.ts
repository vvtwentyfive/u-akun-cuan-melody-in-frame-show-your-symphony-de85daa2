// Melody in Frame: Show Your SYMPHONY Prelude Notes
// Original eight-note prelude rendered as a framed "Your Melody" section.
// Pure Node stdlib: raster drawing + PNG encoder (zlib). No network, deterministic.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---------- palette ----------
type RGB = [number, number, number];
const NAVY: RGB = [27, 42, 74];
const NAVY2: RGB = [36, 54, 94];
const NAVY_DEEP: RGB = [18, 28, 52];
const GOLD: RGB = [201, 162, 39];
const GOLD_DARK: RGB = [138, 108, 20];
const GOLD_PALE: RGB = [243, 229, 188];
const IVORY: RGB = [255, 248, 231];
const IVORY2: RGB = [250, 240, 210];
const PAPER: RGB = [255, 255, 255];
const INK: RGB = [22, 22, 28];
const SLATE: RGB = [74, 85, 104];
const TEAL: RGB = [14, 124, 107];
const TEAL_DARK: RGB = [10, 94, 81];
const LINE_SOFT: RGB = [217, 200, 154];
const CARD_LINE: RGB = [201, 185, 140];

// ---------- framebuffer ----------
const px = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function blendPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = Math.round(px[i] * (1 - a) + c[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + c[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + c[2] * a);
}

function fillRect(x0: number, y0: number, w: number, h: number, c: RGB): void {
  const x1 = Math.min(W, x0 + w);
  const y1 = Math.min(H, y0 + h);
  for (let y = Math.max(0, y0); y < y1; y++) {
    for (let x = Math.max(0, x0); x < x1; x++) setPx(x, y, c);
  }
}

function strokeRect(x0: number, y0: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x0, y0, w, t, c);
  fillRect(x0, y0 + h - t, w, t, c);
  fillRect(x0, y0, t, h, c);
  fillRect(x0 + w - t, y0, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, tilt: number, c: RGB): void {
  const R = Math.max(rx, ry) + 2;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * cosT + dy * sinT;
      const v = -dx * sinT + dy * cosT;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) setPx(x, y, c);
    }
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  const r = Math.max(0.6, t / 2);
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const y = y0 + ((y1 - y0) * i) / steps;
    fillCircle(x, y, r, c);
  }
}

function drawPolyline(pts: [number, number][], t: number, c: RGB): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    drawLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], t, c);
  }
}

function bezier(p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], t: number, c: RGB): void {
  const pts: [number, number][] = [];
  const N = 60;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const v = 1 - u;
    const x = v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0];
    const y = v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1];
    pts.push([x, y]);
  }
  drawPolyline(pts, t, c);
}

// ---------- 5x7 bitmap font ----------
// Each glyph: 7 rows of 5 bits (MSB = leftmost).
const FONT: Record<string, number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "A": [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  "B": [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  "C": [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  "D": [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  "E": [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  "F": [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  "G": [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  "H": [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  "I": [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "J": [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  "K": [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  "L": [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  "M": [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  "N": [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  "O": [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  "P": [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  "Q": [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  "R": [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  "S": [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  "T": [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  "U": [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  "V": [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  "W": [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  "X": [0x11, 0x0a, 0x04, 0x04, 0x04, 0x0a, 0x11],
  "Y": [0x11, 0x0a, 0x04, 0x04, 0x04, 0x04, 0x04],
  "Z": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "a": [0x00, 0x00, 0x0e, 0x01, 0x0f, 0x11, 0x0f],
  "b": [0x10, 0x10, 0x16, 0x19, 0x11, 0x11, 0x1e],
  "c": [0x00, 0x00, 0x0e, 0x10, 0x10, 0x11, 0x0e],
  "d": [0x01, 0x01, 0x0d, 0x13, 0x11, 0x11, 0x0f],
  "e": [0x00, 0x00, 0x0e, 0x11, 0x1f, 0x10, 0x0e],
  "f": [0x06, 0x08, 0x1e, 0x08, 0x08, 0x08, 0x08],
  "g": [0x00, 0x0f, 0x11, 0x11, 0x0f, 0x01, 0x0e],
  "h": [0x10, 0x10, 0x16, 0x19, 0x11, 0x11, 0x11],
  "i": [0x04, 0x00, 0x0c, 0x04, 0x04, 0x04, 0x0e],
  "j": [0x02, 0x00, 0x06, 0x02, 0x02, 0x12, 0x0c],
  "k": [0x10, 0x10, 0x12, 0x14, 0x18, 0x14, 0x12],
  "l": [0x0c, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "m": [0x00, 0x00, 0x1a, 0x15, 0x15, 0x11, 0x11],
  "n": [0x00, 0x00, 0x16, 0x19, 0x11, 0x11, 0x11],
  "o": [0x00, 0x00, 0x0e, 0x11, 0x11, 0x11, 0x0e],
  "p": [0x00, 0x00, 0x1e, 0x11, 0x1e, 0x10, 0x10],
  "q": [0x00, 0x00, 0x0d, 0x13, 0x0f, 0x01, 0x01],
  "r": [0x00, 0x00, 0x16, 0x19, 0x10, 0x10, 0x10],
  "s": [0x00, 0x00, 0x0f, 0x10, 0x0e, 0x01, 0x1e],
  "t": [0x08, 0x08, 0x1e, 0x08, 0x08, 0x09, 0x06],
  "u": [0x00, 0x00, 0x11, 0x11, 0x11, 0x13, 0x0d],
  "v": [0x00, 0x00, 0x11, 0x11, 0x11, 0x0a, 0x04],
  "w": [0x00, 0x00, 0x11, 0x15, 0x15, 0x15, 0x0a],
  "x": [0x00, 0x00, 0x11, 0x0a, 0x04, 0x0a, 0x11],
  "y": [0x00, 0x00, 0x11, 0x11, 0x0f, 0x01, 0x0e],
  "z": [0x00, 0x00, 0x1f, 0x02, 0x04, 0x08, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x0e, 0x11, 0x01, 0x06, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  ".": [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  ",": [0x00, 0x00, 0x00, 0x00, 0x0c, 0x04, 0x08],
  ":": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  ";": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x04, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x06, 0x04, 0x00, 0x04],
  "'": [0x04, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00],
  "-": [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
  "+": [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "=": [0x00, 0x00, 0x1f, 0x00, 0x1f, 0x00, 0x00],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "*": [0x00, 0x15, 0x0e, 0x1f, 0x0e, 0x15, 0x00],
  "|": [0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  "<": [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02],
  ">": [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08],
};

function glyph(ch: string): number[] {
  return FONT[ch] ?? FONT["?"];
}

function textWidth(s: string, scale: number, tracking = 1): number {
  if (s.length === 0) return 0;
  return s.length * (5 + tracking) * scale - tracking * scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB, bold = false, tracking = 1): void {
  let cx = x;
  for (const ch of s) {
    const g = glyph(ch);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if ((g[row] >> (4 - col)) & 1) {
          fillRect(cx + col * scale, y + row * scale, scale, scale, c);
          if (bold) fillRect(cx + col * scale + Math.max(1, Math.floor(scale / 2)), y + row * scale, scale, scale, c);
        }
      }
    }
    cx += (5 + tracking) * scale;
  }
}

function drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB, bold = false, tracking = 1): void {
  const w = textWidth(s, scale, tracking) + (bold ? Math.max(1, Math.floor(scale / 2)) : 0);
  drawText(Math.round(cx - w / 2), y, s, scale, c, bold, tracking);
}

function drawTextRight(rx: number, y: number, s: string, scale: number, c: RGB, bold = false, tracking = 1): void {
  const w = textWidth(s, scale, tracking) + (bold ? Math.max(1, Math.floor(scale / 2)) : 0);
  drawText(Math.round(rx - w), y, s, scale, c, bold, tracking);
}

// ---------- melody data (original) ----------
// Key G major (F#), 4/4, Andante quarter = 72. Two bars, eight notes.
// Staff position: E4=0, F4=1, G4=2, A4=3, B4=4, C5=5, D5=6, E5=7, F5=8.
interface Note {
  name: string;
  letter: string;
  pos: number;
  durLabel: string;
  beats: number;
  stemUp: boolean;
  filled: boolean;
}
const NOTES: Note[] = [
  { name: "D5", letter: "D", pos: 6, durLabel: "quarter", beats: 1, stemUp: false, filled: true },
  { name: "B4", letter: "B", pos: 4, durLabel: "eighth", beats: 0.5, stemUp: true, filled: true },
  { name: "A4", letter: "A", pos: 3, durLabel: "eighth", beats: 0.5, stemUp: true, filled: true },
  { name: "G4", letter: "G", pos: 2, durLabel: "quarter", beats: 1, stemUp: true, filled: true },
  { name: "A4", letter: "A", pos: 3, durLabel: "quarter", beats: 1, stemUp: true, filled: true },
  { name: "B4", letter: "B", pos: 4, durLabel: "quarter", beats: 1, stemUp: false, filled: true },
  { name: "D5", letter: "D", pos: 6, durLabel: "quarter", beats: 1, stemUp: false, filled: true },
  { name: "E5", letter: "E", pos: 7, durLabel: "half", beats: 2, stemUp: false, filled: false },
];
const MELODY_NO = "7142";

// ---------- music symbols ----------
function drawSharp(cx: number, cy: number, s: number, c: RGB): void {
  // two slanted verticals + two horizontal bars
  const h = 34 * s;
  const w = 20 * s;
  drawLine(cx - w * 0.28, cy - h / 2, cx - w * 0.42, cy + h / 2, 3.2 * s, c);
  drawLine(cx + w * 0.28, cy - h / 2, cx + w * 0.14, cy + h / 2, 3.2 * s, c);
  drawLine(cx - w / 2, cy - h * 0.16, cx + w / 2, cy - h * 0.28, 5 * s, c);
  drawLine(cx - w / 2, cy + h * 0.18, cx + w / 2, cy + h * 0.06, 5 * s, c);
}

function drawTrebleClef(cx: number, topY: number, bottomY: number, c: RGB): void {
  // Stylised G-clef: sweeping stroke + spiral around the G line (2nd line from bottom).
  const h = bottomY - topY;
  const gY = bottomY - h * 0.25;
  bezier([cx + 6, topY - 14], [cx - 26, topY + h * 0.18], [cx + 30, topY + h * 0.38], [cx - 4, gY + 6], 5, c);
  bezier([cx - 4, gY + 6], [cx - 30, gY - 8], [cx - 28, gY + 22], [cx + 2, gY + 24], 5, c);
  bezier([cx + 2, gY + 24], [cx + 26, gY + 26], [cx + 26, gY + 2], [cx + 4, gY - 2], 5, c);
  bezier([cx + 4, gY - 2], [cx - 8, topY + h * 0.55], [cx - 10, bottomY + 6], [cx - 2, bottomY + 26], 5, c);
  bezier([cx - 2, bottomY + 26], [cx + 14, bottomY + 34], [cx + 18, bottomY + 12], [cx + 8, bottomY + 8], 5, c);
  fillCircle(cx + 6, topY - 14, 5, c);
}

function drawNotehead(cx: number, cy: number, filled: boolean, c: RGB): void {
  if (filled) {
    fillEllipse(cx, cy, 17, 12, -0.35, c);
  } else {
    fillEllipse(cx, cy, 17, 12, -0.35, c);
    fillEllipse(cx, cy, 10, 6, -0.35, PAPER);
  }
}

// ---------- PNG encoder ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    t[n] = v >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowOff = y * (1 + W * 3);
    raw[rowOff] = 0;
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, rowOff + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

// ---------- layout ----------
function roundedCard(x: number, y: number, w: number, h: number, fill: RGB, border: RGB): void {
  fillRect(x, y, w, h, fill);
  strokeRect(x, y, w, h, 2, border);
  // corner ticks
  const t = 14;
  fillRect(x, y, t, 4, border);
  fillRect(x, y, 4, t, border);
  fillRect(x + w - t, y, t, 4, border);
  fillRect(x + w - 4, y, 4, t, border);
  fillRect(x, y + h - 4, t, 4, border);
  fillRect(x, y + h - t, 4, t, border);
  fillRect(x + w - t, y + h - 4, t, 4, border);
  fillRect(x + w - 4, y + h - t, 4, t, border);
}

function draw(): void {
  // background ivory with subtle vertical gradient bands
  for (let y = 0; y < H; y++) {
    const t = y / H;
    const c: RGB = [
      Math.round(IVORY[0] * (1 - t * 0.04)),
      Math.round(IVORY[1] * (1 - t * 0.05)),
      Math.round(IVORY[2] * (1 - t * 0.08)),
    ];
    fillRect(0, y, W, 1, c);
  }
  // outer frame
  strokeRect(0, 0, W, H, 20, NAVY_DEEP);
  strokeRect(26, 26, W - 52, H - 52, 3, GOLD);
  strokeRect(36, 36, W - 72, H - 72, 1, LINE_SOFT);

  const CX = W / 2;

  // ----- header -----
  drawTextCentered(CX, 58, "SYMPHONY PRELUDE", 3, GOLD_DARK, true, 3);
  // rule with diamond
  fillRect(CX - 210, 92, 150, 2, GOLD);
  fillRect(CX + 60, 92, 150, 2, GOLD);
  fillRect(CX - 5, 87, 10, 10, GOLD);
  drawTextCentered(CX, 108, "Your Melody", 10, NAVY, true, 1);
  drawTextCentered(CX, 192, "Eight-note prelude  -  original melody in G major", 3, SLATE, false, 1);

  // ----- meta band: 4 boxes -----
  const bandY = 228;
  const bandH = 112;
  const bandX = 64;
  const bandW = W - 128;
  const boxW = bandW / 4;
  const labels = ["KEY", "TEMPO", "TIME", "MELODY NO"];
  const values = ["G major", "72", "4/4", MELODY_NO];
  const subs = ["one sharp F#", "Andante", "2 bars - 8 notes", "Prelude Pass"];
  for (let i = 0; i < 4; i++) {
    const bx = Math.round(bandX + i * boxW);
    const bw = Math.round(boxW) - 10;
    if (i === 3) {
      fillRect(bx, bandY, bw, bandH, NAVY);
      strokeRect(bx, bandY, bw, bandH, 3, GOLD);
      drawTextCentered(bx + bw / 2, bandY + 10, labels[i], 3, GOLD_PALE, true, 2);
      drawTextCentered(bx + bw / 2, bandY + 34, values[i], 7, PAPER, true, 1);
      drawTextCentered(bx + bw / 2, bandY + 88, subs[i], 2, GOLD_PALE, false, 1);
    } else {
      fillRect(bx, bandY, bw, bandH, PAPER);
      strokeRect(bx, bandY, bw, bandH, 2, CARD_LINE);
      drawTextCentered(bx + bw / 2, bandY + 10, labels[i], 3, GOLD_DARK, true, 2);
      if (i === 1) {
        drawTextCentered(bx + bw / 2, bandY + 34, values[i], 6, NAVY, true, 1);
        drawTextCentered(bx + bw / 2, bandY + 80, "quarter = 72", 2, SLATE, false, 1);
      } else {
        drawTextCentered(bx + bw / 2, bandY + 40, values[i], 4, NAVY, true, 1);
        drawTextCentered(bx + bw / 2, bandY + 80, subs[i], 2, SLATE, false, 1);
      }
    }
  }

  // ----- staff card -----
  const cardX = 64;
  const cardY = 356;
  const cardW = W - 128;
  const cardH = 268;
  roundedCard(cardX, cardY, cardW, cardH, PAPER, CARD_LINE);
  drawText(cardX + 24, cardY + 16, "YOUR MELODY - TREBLE STAFF", 2, GOLD_DARK, true, 1);
  drawTextRight(cardX + cardW - 24, cardY + 16, "mf  legato", 2, SLATE, false, 1);

  const staffLeft = cardX + 36;
  const staffRight = cardX + cardW - 36;
  const lineGap = 25;
  const staffTop = cardY + 78;
  const staffBottom = staffTop + lineGap * 4;
  // staff lines
  for (let i = 0; i < 5; i++) {
    fillRect(staffLeft, staffTop + i * lineGap, staffRight - staffLeft, 2, INK);
  }
  // clef, key signature, time signature
  drawTrebleClef(staffLeft + 34, staffTop, staffBottom, INK);
  drawSharp(staffLeft + 86, staffTop + 2, 0.9, INK);
  drawText(staffLeft + 108, staffTop + 2, "4", 5, INK, true, 0);
  drawText(staffLeft + 108, staffTop + lineGap * 2 + 4, "4", 5, INK, true, 0);

  // note x positions (proportional to beats, with padding)
  const notesStartX = staffLeft + 170;
  const notesEndX = staffRight - 30;
  const totalBeats = 8;
  const noteX: number[] = [];
  {
    let beat = 0;
    for (const n of NOTES) {
      const centerBeat = beat + n.beats / 2;
      noteX.push(Math.round(notesStartX + (centerBeat / totalBeats) * (notesEndX - notesStartX)));
      beat += n.beats;
    }
  }
  const noteY = (pos: number) => staffBottom - pos * (lineGap / 2);
  const stemLen = 74;

  // bar line after note 5 (beat 4) + final barline
  const barX = Math.round(notesStartX + (4 / totalBeats) * (notesEndX - notesStartX));
  fillRect(barX, staffTop, 2, lineGap * 4 + 2, INK);
  fillRect(staffRight - 10, staffTop, 3, lineGap * 4 + 2, INK);
  fillRect(staffRight - 4, staffTop, 6, lineGap * 4 + 2, INK);

  // phrase slur over all 8 notes (above staff, below number badges)
  bezier(
    [noteX[0] - 6, noteY(NOTES[0].pos) - 48],
    [noteX[2], staffTop - 30],
    [noteX[5], staffTop - 30],
    [noteX[7] + 6, noteY(NOTES[7].pos) - 46],
    3,
    TEAL_DARK
  );

  // stems first (behind heads where needed), then heads, beams
  const stemTop: number[] = [];
  const stemBot: number[] = [];
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    const x = noteX[i];
    const y = noteY(n.pos);
    if (n.stemUp) {
      const sx = x + 15;
      const ty = y - stemLen;
      fillRect(sx, ty, 3, stemLen, INK);
      stemTop.push(ty);
      stemBot.push(y);
    } else {
      const sx = x - 18;
      const by = y + stemLen;
      fillRect(sx, y, 3, stemLen, INK);
      stemTop.push(y);
      stemBot.push(by);
    }
  }
  // beam for eighth pair (notes 2-3, indices 1-2): both stems up, beam joins stem tops.
  {
    const x1 = noteX[1] + 15;
    const x2 = noteX[2] + 18;
    const beamY = Math.min(stemTop[1], stemTop[2]);
    // extend both stems to the beam, then draw the beam bar
    fillRect(x1, beamY, 3, stemTop[1] - beamY, INK);
    fillRect(noteX[2] + 15, beamY, 3, stemTop[2] - beamY, INK);
    fillRect(x1, beamY, x2 - x1, 9, INK);
  }
  for (let i = 0; i < NOTES.length; i++) {
    drawNotehead(noteX[i], noteY(NOTES[i].pos), NOTES[i].filled, INK);
  }
  // number badges above each note + name labels below staff
  const shortDur = (d: string) => (d === "quarter" ? "qtr" : d === "eighth" ? "8th" : "half");
  for (let i = 0; i < NOTES.length; i++) {
    const x = noteX[i];
    // number circle
    fillCircle(x, cardY + 46, 13, NAVY);
    drawTextCentered(x, cardY + 39, String(i + 1), 2, PAPER, true, 0);
    // name label below staff
    drawTextCentered(x, staffBottom + 20, NOTES[i].name, 3, NAVY, true, 0);
    drawTextCentered(x, staffBottom + 44, shortDur(NOTES[i].durLabel), 2, SLATE, false, 0);
  }
  // bar captions
  drawTextCentered((notesStartX + barX) / 2, staffBottom + 66, "BAR 1", 2, GOLD_DARK, true, 2);
  drawTextCentered((barX + notesEndX) / 2, staffBottom + 66, "BAR 2", 2, GOLD_DARK, true, 2);

  // ----- note table -----
  const tabY = 648;
  const tabH = 168;
  roundedCard(cardX, tabY, cardW, tabH, PAPER, CARD_LINE);
  drawText(cardX + 24, tabY + 16, "NOTE BY NOTE", 2, GOLD_DARK, true, 1);
  drawTextRight(cardX + cardW - 24, tabY + 16, "READ LEFT TO RIGHT", 2, SLATE, false, 1);
  const colW = cardW / 8;
  const beatStarts = [1, 2, 2.5, 3, 4, 5, 6, 7];
  for (let i = 0; i < 8; i++) {
    const cx0 = cardX + i * colW;
    if (i > 0) fillRect(Math.round(cx0), tabY + 44, 1, tabH - 60, LINE_SOFT);
    const ccx = cx0 + colW / 2;
    // mini note glyph
    const gy = tabY + 66;
    drawNotehead(ccx, gy, NOTES[i].filled, INK);
    if (NOTES[i].stemUp) fillRect(ccx + 15, gy - 34, 3, 34, INK);
    else fillRect(ccx - 18, gy, 3, 34, INK);
    if (NOTES[i].durLabel === "eighth") {
      // flag curve at the stem end (both eighths are stem-up)
      bezier([ccx + 18, gy - 34], [ccx + 32, gy - 30], [ccx + 32, gy - 18], [ccx + 20, gy - 12], 4, INK);
    }
    drawTextCentered(ccx, tabY + 92, NOTES[i].name, 4, NAVY, true, 0);
    drawTextCentered(ccx, tabY + 122, NOTES[i].durLabel, 2, SLATE, false, 0);
    const beatTxt = Number.isInteger(beatStarts[i]) ? "beat " + beatStarts[i] : "beat " + beatStarts[i].toFixed(1);
    drawTextCentered(ccx, tabY + 140, beatTxt, 2, TEAL_DARK, false, 0);
  }

  // ----- contour + reading guide -----
  const gY = 840;
  const gH = 100;
  roundedCard(cardX, gY, cardW, gH, PAPER, CARD_LINE);
  drawText(cardX + 24, gY + 14, "MELODIC CONTOUR - PITCH OVER TIME", 2, GOLD_DARK, true, 1);
  drawTextRight(cardX + cardW - 24, gY + 14, "HIGH TO LOW", 2, SLATE, false, 1);
  const gx0 = cardX + 70;
  const gx1 = cardX + cardW - 70;
  const gyTop = gY + 44;
  const gyBot = gY + gH - 30;
  // faint guide lines
  for (let i = 0; i < 3; i++) {
    const ly = gyTop + ((gyBot - gyTop) * i) / 2;
    fillRect(gx0 - 20, Math.round(ly), gx1 - gx0 + 40, 1, LINE_SOFT);
  }
  const contourPts: [number, number][] = NOTES.map((n, i) => {
    const x = gx0 + (i / 7) * (gx1 - gx0);
    const y = gyBot - ((n.pos - 2) / 5) * (gyBot - gyTop);
    return [x, y] as [number, number];
  });
  drawPolyline(contourPts, 4, TEAL);
  for (let i = 0; i < contourPts.length; i++) {
    const [x, y] = contourPts[i];
    fillCircle(x, y, 7, TEAL_DARK);
    fillCircle(x, y, 3, PAPER);
    drawTextCentered(x, gY + gH - 22, NOTES[i].letter, 2, NAVY, true, 0);
  }

  // ----- footer -----
  drawTextCentered(CX, 950, "Prelude Pass  -  Melody No " + MELODY_NO + "  -  Key of G major  -  8 notes  -  2 bars", 2, NAVY, true, 1);
  drawTextCentered(CX, 968, "Original prelude melody. Play legato, mf. Bar 1 asks, bar 2 answers and opens on E.", 2, SLATE, false, 0);
}

function main(): void {
  draw();
  const png = encodePng();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR && process.env.MAKEFUN_OUTPUT_DIR.length > 0
    ? process.env.MAKEFUN_OUTPUT_DIR
    : "/output";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();
