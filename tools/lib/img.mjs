// Utilitaires image locaux (aucun service externe).
import fs from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
export function loadImage(file) {
  const buf = fs.readFileSync(file);
  if (/\.png$/i.test(file)) { const p = PNG.sync.read(buf); return { width: p.width, height: p.height, data: p.data }; }
  const j = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 });
  return { width: j.width, height: j.height, data: j.data };
}
export function savePNG(file, img) {
  const p = new PNG({ width: img.width, height: img.height });
  p.data = Buffer.from(img.data.buffer ? img.data : img.data);
  fs.writeFileSync(file, PNG.sync.write(p));
}
// Réduction par moyenne de zone (box filter) d'un rectangle source vers w×h
export function resample(img, sx, sy, sw, sh, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(sx + (x * sw) / w), x1 = Math.max(x0 + 1, Math.floor(sx + ((x + 1) * sw) / w));
    const y0 = Math.floor(sy + (y * sh) / h), y1 = Math.max(y0 + 1, Math.floor(sy + ((y + 1) * sh) / h));
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const cx = Math.min(img.width - 1, Math.max(0, xx)), cy = Math.min(img.height - 1, Math.max(0, yy));
      const i = (cy * img.width + cx) * 4; r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++;
    }
    const o = (y * w + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
  }
  return { width: w, height: h, data: out };
}
export function blit(dst, src, dx, dy) {
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
    const X = dx + x, Y = dy + y; if (X < 0 || Y < 0 || X >= dst.width || Y >= dst.height) continue;
    const s = (y * src.width + x) * 4, d = (Y * dst.width + X) * 4;
    for (let k = 0; k < 4; k++) dst.data[d + k] = src.data[s + k];
  }
}
export function blank(w, h, rgb = [0, 0, 0]) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255; }
  return { width: w, height: h, data };
}
