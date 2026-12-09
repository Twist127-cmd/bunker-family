// BUNKER FAMILY — mini-cinématiques de la version téléphone (ouverture, passage d'un jour à l'autre).
// Une cinématique = une suite de plans { dur, draw(ctx, t, p), cap, sound }. Image en pixel art (bandeau 480×360
// façon cinéma), sous-titres en texte normal, sons synthétisés. Toucher = plan suivant, « Passer » = fin.
import { drawRoom, ptext, ptextW, P, hash } from './hd.js';
import { getAudio } from './platform.js';
import { drawRealRoom, roomReady } from './rooms.js';

const BW = 480, BH = 360; // bandeau image
let cur = null;
export const cineActive = () => !!cur;

// ── Sons ──
function audio(o) { const a = getAudio(); if (!a || !o.vol) return null; return a; }
function out(a, o, v) { const g = a.createGain(); g.gain.value = v * 0.5 * (o.vol / 2); g.connect(a.destination); return g; }
function tone(o, f, d, { type = 'sine', v = 0.2, at = 0, to = null, att = 0.01 } = {}) {
  const a = audio(o); if (!a) return;
  const t = a.currentTime + at, os = a.createOscillator(), g = a.createGain();
  os.type = type; os.frequency.setValueAtTime(f, t); if (to) os.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  os.connect(g).connect(out(a, o, v)); os.start(t); os.stop(t + d + 0.05);
}
let nbuf = null;
function noise(o, d, { v = 0.3, at = 0, f = 800, to = null, type = 'lowpass' } = {}) {
  const a = audio(o); if (!a) return;
  if (!nbuf) { nbuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const ch = nbuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + at, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
  s.buffer = nbuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl).connect(g).connect(out(a, o, v)); s.start(t); s.stop(t + d + 0.05);
}
const SND = {
  chimes(o) { [[659, 0], [784, 0.35], [880, 0.7], [784, 1.05], [659, 1.4], [587, 1.75], [659, 2.1], [523, 2.6]].forEach(([f, at]) => { tone(o, f, 1.2, { type: 'triangle', v: 0.12, at }); tone(o, f * 2, 0.5, { v: 0.03, at }); }); },
  boom(o) { noise(o, 3, { v: 0.9, f: 900, to: 60 }); tone(o, 70, 2.5, { v: 0.7, to: 28 }); noise(o, 4, { v: 0.25, at: 0.4, f: 200, to: 80 }); },
  siren(o) { const a = audio(o); if (!a) return; const t = a.currentTime, os = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(); os.type = 'sawtooth'; os.frequency.value = 700; lfo.frequency.value = 0.6; lg.gain.value = 220; lfo.connect(lg).connect(os.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 0.4); g.gain.setValueAtTime(1, t + 3.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 4); const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; os.connect(f).connect(g).connect(out(a, o, 0.1)); os.start(t); lfo.start(t); os.stop(t + 4.1); lfo.stop(t + 4.1); },
  pop(o, i) { tone(o, 300 + (i % 7) * 55, 0.09, { type: 'square', v: 0.07 }); },
  creak(o) { tone(o, 90, 1.6, { type: 'sawtooth', v: 0.12, to: 55, att: 0.3 }); noise(o, 1.6, { v: 0.12, f: 300, type: 'bandpass' }); },
  clang(o) { for (const [f, d] of [[180, 2.2], [452, 1.6], [733, 1.2], [1210, 0.8], [1630, 0.5]]) tone(o, f, d, { type: 'sine', v: 0.18, att: 0.002 }); noise(o, 0.3, { v: 0.5, f: 3000, to: 400 }); tone(o, 60, 1.2, { v: 0.5, to: 35 }); },
  click(o) { tone(o, 1800, 0.03, { type: 'square', v: 0.08 }); tone(o, 120, 0.08, { v: 0.15 }); },
  hum(o) { tone(o, 55, 1.6, { type: 'sawtooth', v: 0.06, att: 0.4 }); tone(o, 110, 1.6, { v: 0.05, att: 0.4 }); },
  slam(o) { tone(o, 80, 0.6, { v: 0.6, to: 40, att: 0.003 }); noise(o, 0.5, { v: 0.4, f: 1200, to: 100 }); },
  fanfare(o) { [[392, 0], [523, 0.15], [659, 0.3], [784, 0.45], [659, 0.75], [784, 0.9]].forEach(([f, at], i) => tone(o, f, i === 5 ? 0.9 : 0.3, { type: 'square', v: 0.05, at })); },
  night(o) { tone(o, 392, 1.2, { type: 'triangle', v: 0.06 }); tone(o, 330, 1.4, { type: 'triangle', v: 0.06, at: 0.5 }); },
  morning(o) { SND.click(o); [[523, 0.25], [659, 0.4], [784, 0.55]].forEach(([f, at]) => tone(o, f, 0.5, { type: 'triangle', v: 0.08, at })); },
  alarm(o) { for (let k = 0; k < 3; k++) { tone(o, 880, 0.18, { type: 'sawtooth', v: 0.06, at: k * 0.36 }); tone(o, 660, 0.18, { type: 'sawtooth', v: 0.06, at: k * 0.36 + 0.18 }); } },
};

// ── Dessin ──
let c = null;
const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const A = (x, y, w, h, a, col = '#000') => { c.globalAlpha = Math.max(0, Math.min(1, a)); R(x, y, w, h, col); c.globalAlpha = 1; };
function disc(cx, cy, r, col) { for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); R(cx - w, cy + j, w * 2 + 1, 1, col); } }
function ell(cx, cy, rx, ry, col) { for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j * j) / (ry * ry))); R(cx - w, cy + j, w * 2 + 1, 1, col); } }
const lerp = (a, b, k) => a + (b - a) * k;
const mix = (c1, c2, k) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const a = p(c1), b = p(c2); return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k))).join(',')})`; };
function big(str, cx, y, col, s) { // grand texte pixel avec contour
  const x = Math.round(cx - ptextW(str, s) / 2);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) ptext(c, str, x + dx * s, y + dy * s, P.ink, s);
  ptext(c, str, x + s, y + s * 2, P.black, s); ptext(c, str, x, y, col, s);
}
function snow(t, n, y0, h, k = 1) { for (let i = 0; i < n; i++) { const sp = 20 + hash(i) * 30, x = (hash(i + 99) * BW + Math.sin(t / 900 + i) * 8) % BW, y = (hash(i + 7) * h + (t / 1000) * sp) % h; A(x, y0 + y, hash(i + 3) < 0.3 ? 2 : 1, hash(i + 3) < 0.3 ? 2 : 1, 0.85 * k, P.white); } }
function skyGrad(y0, h, top, bottom) { const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, y0, BW, h); }

// maison familiale, un soir de Noël ; red : 0 → paisible, 1 → ciel en feu ; lights : fenêtres allumées
function house(y0, t, red, lights, blast = 0) {
  skyGrad(y0, BH, mix('#070a1e', '#2a0808', red), mix('#26305a', '#e0601e', red));
  if (red < 0.6) for (let i = 0; i < 70; i++) A(hash(i) * BW, y0 + hash(i + 5) * 200, 1, 1, (0.4 + 0.6 * Math.abs(Math.sin(t / 700 + i))) * (1 - red / 0.6), P.white);
  // champignon à l'horizon
  if (blast > 0) {
    const b = Math.min(1, blast), cx = 395, base = y0 + 262;
    const g = c.createRadialGradient(cx, base - 40, 0, cx, base - 40, 60 + b * 220); g.addColorStop(0, `rgba(255,220,140,${0.9 * b})`); g.addColorStop(0.4, `rgba(255,120,40,${0.5 * b})`); g.addColorStop(1, 'rgba(255,60,20,0)');
    c.fillStyle = g; c.fillRect(0, y0, BW, BH);
    const sh = b * 150; R(cx - 8 - b * 6, base - sh, 16 + b * 12, sh, mix('#ffd080', '#8a3018', b));
    ell(cx, base - sh, 22 + b * 50, 12 + b * 26, mix('#fff0c0', '#a03a18', b)); ell(cx, base - sh - 4, 16 + b * 36, 8 + b * 16, mix('#ffffff', '#d06020', b));
    ell(cx, base - 4, 30 + b * 60, 6 + b * 6, '#80301888');
  }
  // collines et sapins
  for (let x = 0; x < BW; x += 2) { const hh = 30 + Math.sin(x / 50) * 10 + Math.sin(x / 17) * 4; R(x, y0 + 262 - hh, 2, hh + 1, mix('#141a30', '#2a0c08', red)); }
  for (let i = 0; i < 9; i++) { const x = 10 + i * 54 + hash(i) * 20; if (x > 120 && x < 360) continue; const hh = 30 + hash(i + 3) * 26; for (let j = 0; j < hh; j++) R(x - j / 3, y0 + 266 - hh + j, (j / 3) * 2 + 2, 1, mix('#0a1420', '#1a0604', red)); }
  // neige au sol
  R(0, y0 + 262, BW, BH - 262, mix('#c8d4ec', '#8a6a5a', red)); R(0, y0 + 262, BW, 3, mix('#eef4ff', '#a88070', red));
  for (let i = 0; i < 40; i++) A(hash(i + 40) * BW, y0 + 268 + hash(i + 41) * 88, 6, 1, 0.25, '#7080a0');
  // maison
  const hx = 150, hy = y0 + 160, hw = 180, hh = 104;
  A(hx - 6, hy + hh, hw + 12, 6, 0.35);
  R(hx, hy, hw, hh, mix('#6a4030', '#3a2018', red)); for (let k = 0; k < hh; k += 8) R(hx, hy + k, hw, 1, mix('#583428', '#2a160e', red));
  for (let j = 0; j < 56; j++) R(hx - 14 + j * 1.85, hy - j, hw + 28 - j * 3.7, 1, mix('#3a1e1e', '#1e0a08', red)); // toit
  for (let j = 0; j < 7; j++) R(hx - 16 + j * 1.85 + (j > 3 ? 0 : 0), hy - j, hw + 32 - j * 3.7, 1, '#e8eef8'); // neige sur le bord
  for (let j = 50; j < 56; j++) R(hx - 14 + j * 1.85, hy - j, hw + 28 - j * 3.7, 1, '#e8eef8');
  R(hx + 130, hy - 70, 16, 34, mix('#5a3020', '#2a1410', red)); R(hx + 128, hy - 72, 20, 4, '#e8eef8');
  for (let k = 0; k < 5; k++) { const p = (t / 2400 + k / 5) % 1; c.globalAlpha = 0.35 * (1 - p); disc(hx + 138 + Math.sin(t / 600 + k) * 5 + p * 20, hy - 78 - p * 50, 4 + p * 8, '#9aa0b0'); c.globalAlpha = 1; }
  // fenêtres
  const win = (x, y, w, h, tree) => {
    R(x - 2, y - 2, w + 4, h + 4, '#2a1810');
    R(x, y, w, h, lights ? '#ffc94a' : '#141018');
    if (lights) { R(x, y, w, 2, '#ffe9a0'); const g = c.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w * 1.4); g.addColorStop(0, 'rgba(255,200,90,0.35)'); g.addColorStop(1, 'rgba(255,200,90,0)'); c.fillStyle = g; c.fillRect(x - w, y - h, w * 3, h * 3); }
    if (tree && lights) { for (let j = 0; j < 20; j++) R(x + w / 2 - j / 2.4, y + 6 + j, j / 1.2 + 1, 1, '#2f8f3a'); for (let k = 0; k < 5; k++) R(x + w / 2 - 6 + hash(k) * 12, y + 10 + hash(k + 2) * 14, 2, 2, (Math.floor(t / 400) + k) % 2 ? P.red : P.yellow); }
    if (lights && !tree) { R(x + 6, y + h - 14, 8, 14, '#c8902a'); c.globalAlpha = 0.7; disc(x + 10, y + h - 18, 4, '#c8902a'); c.globalAlpha = 1; }
    R(x + w / 2 - 1, y, 2, h, '#2a1810'); R(x, y + h / 2 - 1, w, 2, '#2a1810');
  };
  win(hx + 18, hy + 22, 34, 30, true); win(hx + 128, hy + 22, 34, 30, false);
  R(hx + 76, hy + 44, 28, 60, '#3a1e10'); R(hx + 80, hy + 48, 20, 52, '#5a2e18'); R(hx + 96, hy + 74, 3, 3, P.amber);
  R(hx + 82, hy + 54, 16, 14, '#2f8f3a'); A(hx + 86, hy + 58, 8, 6, 1, '#1d5a26'); R(hx + 88, hy + 66, 4, 4, P.red); // couronne
  // guirlande sous le toit
  for (let i = 0; i < 22; i++) { const x = hx - 6 + i * 9, y = hy + 4 + Math.sin(i * 0.9) * 2; R(x, y, 3, 3, lights ? [P.red, P.yellow, P.blue, P.green][(i + Math.floor(t / 500)) % 4] : '#222'); }
}
function hatch(y0, t, open) {
  skyGrad(y0, BH, '#2a0808', '#d0501a');
  for (let x = 0; x < BW; x += 2) { const hh = 26 + Math.sin(x / 40) * 8; R(x, y0 + 250 - hh, 2, hh, '#2a0c08'); }
  R(0, y0 + 250, BW, BH - 250, '#7a5a4c'); R(0, y0 + 250, BW, 3, '#a07868');
  for (let i = 0; i < 50; i++) A(hash(i + 70) * BW, y0 + 256 + hash(i + 71) * 100, 8, 1, 0.25, '#3a2018');
  // trappe
  const cx = 240, gy = y0 + 300;
  ell(cx, gy, 110, 26, '#2c3236'); ell(cx, gy, 100, 22, '#06050a');
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; R(cx + Math.cos(a) * 105 - 3, gy + Math.sin(a) * 24 - 1, 6, 3, k % 2 ? P.amber : P.ink); }
  // couvercle qui se lève (charnière au fond)
  const ang = open * 1.45, ry = Math.max(2, Math.round(22 * Math.cos(ang))), lift = Math.round(Math.sin(ang) * 70);
  if (open > 0.05) { const g = c.createLinearGradient(0, gy - 80, 0, gy); g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(1, `rgba(255,200,120,${0.35 * open})`); c.fillStyle = g; c.fillRect(cx - 90, gy - 80, 180, 80); }
  c.save(); c.translate(0, -lift / 2 - (open > 0 ? 18 * Math.sin(ang) : 0));
  ell(cx, gy - 4, 100, ry, '#6b7479'); ell(cx, gy - 6, 94, Math.max(1, ry - 3), '#9aa3a8');
  if (ry > 6) { ell(cx, gy - 6, 30, Math.max(2, ry / 3), '#e2342b'); R(cx - 30, gy - 7, 60, 2, '#7d1712'); }
  c.restore();
}
function shaft(y0, t) {
  R(0, y0, BW, BH, '#1d2124');
  for (let y = 0; y < BH; y += 40) for (let x = (y / 40) % 2 ? -30 : 0; x < BW; x += 60) { R(x + 1, y0 + y + 1, 58, 38, '#2c3236'); R(x + 1, y0 + y + 1, 58, 1, '#454d52'); }
  for (const [lx, ly] of [[90, 40], [300, 150], [420, 240]]) { const g = c.createRadialGradient(lx, y0 + ly, 0, lx, y0 + ly, 120); g.addColorStop(0, 'rgba(255,200,110,0.35)'); g.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = g; c.fillRect(lx - 120, y0 + ly - 120, 240, 240); R(lx - 5, y0 + ly - 4, 11, 8, P.yellow); R(lx - 6, y0 + ly - 6, 13, 2, '#6b7479'); }
  for (let i = 0; i < STEPS; i++) { const [x, y] = stepPos(i); R(x, y0 + y, 66, 8, '#6b7479'); R(x, y0 + y, 66, 2, '#9aa3a8'); R(x, y0 + y + 8, 66, BH - y - 8, '#232a2c'); A(x, y0 + y + 8, 66, 6, 0.5); }
  for (let i = 0; i < STEPS; i++) { const [x, y] = stepPos(i); R(x + 2, y0 + y - 30, 2, 30, '#454d52'); } R(stepPos(0)[0] + 2, y0 + stepPos(0)[1] - 30, stepPos(STEPS - 1)[0] - stepPos(0)[0], 2, '#454d52');
  // porte du bunker en bas à droite
  R(430, y0 + 220, 50, 140, '#0b0a0a'); R(426, y0 + 216, 4, 144, P.amber);
}
const STEPS = 7;
const stepPos = (i) => [20 + i * 58, 70 + i * 36];
function vault(y0, t, close, dark) {
  // dedans : mur d'acier et l'ouverture ronde vers l'extérieur (rouge)
  R(0, y0, BW, BH, '#2c3236');
  for (let y = 0; y < BH; y += 48) for (let x = (y / 48) % 2 ? -36 : 0; x < BW; x += 72) { R(x + 1, y0 + y + 1, 70, 46, '#454d52'); R(x + 1, y0 + y + 1, 70, 1, '#6b7479'); }
  const cx = 250, cy = y0 + 170, r = 110;
  disc(cx, cy, r + 14, '#1a1210'); for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; R(cx + Math.cos(a) * (r + 7) - 3, cy + Math.sin(a) * (r + 7) - 3, 6, 6, k % 2 ? P.amber : P.ink); }
  const g = c.createRadialGradient(cx, cy, 10, cx, cy, r); g.addColorStop(0, '#ffb060'); g.addColorStop(1, '#a02a10'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  c.save(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
  for (let x = cx - r; x < cx + r; x += 4) { const hh = 20 + hash(x) * 40; R(x, cy + 40 - hh, 4, hh + r, '#3a1208'); }
  c.restore();
  // porte : charnière à gauche, s'aplatit quand elle est ouverte
  const sx = Math.max(0.06, close), w = r * sx, dx = cx - r + w;
  c.save(); c.beginPath(); c.ellipse(dx, cy, w, r, 0, 0, Math.PI * 2); c.fillStyle = '#6b7479'; c.fill();
  c.beginPath(); c.ellipse(dx, cy, w * 0.85, r * 0.85, 0, 0, Math.PI * 2); c.fillStyle = '#545c61'; c.fill();
  c.strokeStyle = '#9aa3a8'; c.lineWidth = 3; c.beginPath(); c.ellipse(dx, cy, w * 0.98, r * 0.98, 0, 0, Math.PI * 2); c.stroke();
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; R(dx + Math.cos(a) * w * 0.92 - 2, cy + Math.sin(a) * r * 0.92 - 2, 4, 4, '#c4ccd0'); }
  c.strokeStyle = '#e2342b'; c.lineWidth = 5; c.beginPath(); c.ellipse(dx, cy, w * 0.32, r * 0.32, 0, 0, Math.PI * 2); c.stroke();
  const rot = close * 3;
  for (let k = 0; k < 4; k++) { const a = rot + k * 1.5708; c.beginPath(); c.moveTo(dx, cy); c.lineTo(dx + Math.cos(a) * w * 0.32, cy + Math.sin(a) * r * 0.32); c.stroke(); }
  c.restore();
  if (dark > 0) A(0, y0, BW, BH, dark, '#000');
}

// ── Lecteur ──
function player(shots, o) {
  return new Promise((resolve) => {
    const el = document.createElement('div'); el.className = 'cine';
    el.innerHTML = '<canvas></canvas><div class="cap"><p></p></div><button class="skip" type="button">Passer ›</button>';
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), cap = el.querySelector('.cap p');
    const vw = innerWidth, vh = innerHeight;
    cv.width = BW; cv.height = vh > vw ? Math.max(640, Math.min(1100, Math.round((BW * vh) / vw))) : 640;
    const H = cv.height, y0 = Math.round((H - BH) / 2 - H * 0.08);
    el.style.setProperty('--band', `${((y0 + BH) / H) * 100}%`);
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    let i = -1, t0 = 0, done = false, capText = '', raf = 0;
    const next = () => {
      i++;
      if (i >= shots.length) return end();
      t0 = performance.now(); capText = shots[i].cap || ''; cap.textContent = ''; cap.className = shots[i].capClass || '';
      try { shots[i].sound?.(o); } catch {}
      shots[i].fired = {};
    };
    const end = () => { if (done) return; done = true; cancelAnimationFrame(raf); el.classList.add('out'); setTimeout(() => el.remove(), 350); cur = null; resolve(); };
    el.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('.skip')) end(); else if (o.tapNext !== false) next(); });
    const frame = (now) => {
      if (done) return;
      raf = requestAnimationFrame(frame);
      const s = shots[i], t = now - t0, p = Math.min(1, t / s.dur);
      c = ctx; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, BW, H);
      const sh = o.reduced ? 0 : (s.shake?.(t, p) || 0);
      if (sh) ctx.translate(Math.round((Math.random() - 0.5) * sh * 2), Math.round((Math.random() - 0.5) * sh * 2));
      ctx.save(); ctx.beginPath(); ctx.rect(0, y0, BW, BH); ctx.clip();
      try { s.draw(ctx, t, p, y0, o, (k, f) => { if (!s.fired[k]) { s.fired[k] = 1; f(); } }); } catch (e) { console.error(e); }
      ctx.restore(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      // fondu d'entrée / de sortie de plan
      const fin = Math.min(1, t / 250), fout = Math.min(1, (s.dur - t) / 250);
      if (!s.noFade) A(0, y0, BW, BH, 1 - Math.min(fin, s.last ? fout : 1));
      // sous-titre tapé
      const n = Math.min(capText.length, Math.floor((t - (s.capAt || 200)) / 28));
      const shown = n > 0 ? capText.slice(0, n) : '';
      if (cap.textContent !== shown) cap.textContent = shown;
      if (t >= s.dur) next();
    };
    cur = { end };
    next();
    raf = requestAnimationFrame(frame);
  });
}
const NB = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];

// Ouverture : la soirée de Noël, la catastrophe, la descente au bunker, la porte qui se ferme, le titre.
// o = { vol, reduced, fam: [indices], portrait(idx, expr) → canvas 56×56, env }
export function playOpening(o) {
  const n = o.fam.length, gap = 230, travel = 1500;
  const flash = (t, at) => (o.reduced ? 0 : Math.max(0, 1 - Math.abs(t - at) / 220));
  const shots = [
    { dur: 5200, cap: '23 décembre, 18 h 42. Toute la famille est réunie pour Noël.', sound: SND.chimes,
      draw(ctx, t, p, y0) { house(y0, t, 0, true); snow(t, 90, y0, BH); } },
    { dur: 5200, cap: '… et soudain, le monde part en fumée.', capAt: 1300, sound: (o2) => setTimeout(() => SND.boom(o2), 700), shake: (t) => (t > 700 && t < 2600 ? 7 * (1 - (t - 700) / 1900) : 0),
      draw(ctx, t, p, y0) {
        const k = Math.max(0, (t - 700) / 3500);
        house(y0, t, Math.min(1, k * 1.3), t < 700, Math.min(1, k * 1.2)); snow(t, 90, y0, BH, Math.max(0, 1 - k * 2));
        const f = o.reduced ? Math.max(0, 0.5 - Math.abs(t - 700) / 600) : Math.max(0, 1 - (t - 700) / 900) * (t >= 700 ? 1 : 0);
        if (f > 0) A(0, y0, BW, BH, f, '#fff6e0');
        if (!o.reduced) for (let i = 0; i < 40 * Math.min(1, k); i++) { const q = (t / 3000 + hash(i)) % 1; A(hash(i + 9) * BW, y0 + BH - q * BH, 2, 2, 0.7, hash(i) < 0.5 ? P.orange : '#7a6a60'); }
      } },
    { dur: 4200, cap: 'TOUT LE MONDE AU BUNKER !', capClass: 'shout', capAt: 300, sound: SND.siren,
      draw(ctx, t, p, y0) {
        hatch(y0, t, Math.min(1, Math.max(0, (t - 600) / 1800)));
        // gyrophare
        const a = t / 260; ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(60, y0 + 60, 0, 60, y0 + 60, 420); g.addColorStop(0, 'rgba(255,40,30,0.55)'); g.addColorStop(1, 'rgba(255,40,30,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(60, y0 + 60); ctx.arc(60, y0 + 60, 420, a, a + 0.5); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(60, y0 + 60); ctx.arc(60, y0 + 60, 420, a + Math.PI, a + Math.PI + 0.5); ctx.closePath(); ctx.fill();
        ctx.restore(); R(52, y0 + 56, 16, 10, Math.floor(t / 130) % 2 ? P.red : P.red2); R(58, y0 + 66, 4, 200, '#2a1410');
      } },
    { dur: (n - 1) * gap + travel + 900, cap: `${NB[n] ? NB[n][0].toUpperCase() + NB[n].slice(1) : n} personnes. Un escalier. Aucune patience.`, capAt: 400,
      draw(ctx, t, p, y0, o2, once) {
        shaft(y0, t);
        const S = 44;
        for (let k = n - 1; k >= 0; k--) {
          const s = (t - k * gap) / travel; if (s < 0 || s > 1.25) continue;
          const pos = Math.min(1, s) * STEPS, si = Math.min(STEPS - 1, Math.floor(pos)), fr = pos - Math.floor(pos);
          const [x1, y1] = stepPos(si), [x2, y2] = stepPos(Math.min(STEPS - 1, si + 1));
          let x = lerp(x1, x2, fr) + 10, y = lerp(y1, y2, fr) - S - Math.sin(fr * Math.PI) * 16;
          if (s >= 1) { x = 430 + (s - 1) * 140; y = stepPos(STEPS - 1)[1] - S + (s - 1) * 30; }
          if (s < 0.08) y -= (0.08 - s) * 600;
          if (Math.floor(pos) !== Math.floor(pos - 0.01)) once('p' + k + si, () => SND.pop(o, k + si));
          const pc = o.portrait(o.fam[k], hash(k) < 0.4 ? 'surpris' : hash(k) < 0.7 ? 'panique' : 'hilare');
          A(x + 4, y0 + y + S + 2, S - 8, 4, 0.4);
          ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(pc, Math.round(x), Math.round(y0 + y), S, S); ctx.strokeStyle = '#c08a3e'; ctx.lineWidth = 2; ctx.strokeRect(Math.round(x) - 1, Math.round(y0 + y) - 1, S + 2, S + 2); ctx.restore();
        }
      } },
    { dur: 5600, cap: '19 h 06. La porte se referme. Pour longtemps.', capAt: 2300, sound: SND.creak, shake: (t) => (t > 1700 && t < 2300 ? 9 * (1 - (t - 1700) / 600) : 0),
      draw(ctx, t, p, y0, o2, once) {
        const close = Math.min(1, (t / 1700) ** 2);
        let dark = 0;
        if (t > 1700) once('clang', () => SND.clang(o));
        if (t > 2900 && t < 4300) dark = 0.96 - (Math.floor(t / 90) % 5 === 0 && t > 3700 ? 0.6 : 0);
        if (t >= 4300) { dark = Math.max(0, 0.96 - (t - 4300) / 500); once('hum', () => { SND.click(o); SND.hum(o); }); }
        if (t > 2900) once('off', () => SND.click(o));
        vault(y0, t, close, dark);
        if (t > 1700 && !o.reduced) for (let i = 0; i < 60; i++) { const q = Math.min(1, (t - 1700) / 1400), a = hash(i) * Math.PI * 2, d = 112 + q * (30 + hash(i + 1) * 90); A(250 + Math.cos(a) * d, y0 + 170 + Math.sin(a) * d + q * q * 40, 2, 2, (1 - q) * 0.8, '#b8a890'); }
        if (t > 1700) A(0, y0, BW, BH, flash(t, 1750) * 0.7, '#fff');
      } },
    { dur: 5200, cap: '« Survivre à la fin du monde, c\'est facile. Survivre à sa famille, beaucoup moins. »', capAt: 1600, capClass: 'quote', last: true,
      shake: (t) => (t > 250 && t < 600 ? 8 : t > 750 && t < 1050 ? 6 : 0),
      draw(ctx, t, p, y0, o2, once) {
        ctx.save(); ctx.translate(0, y0); drawRoom(ctx, 'commune', BW, BH, t + 3000, o.env, { reduced: o.reduced }); ctx.restore();
        A(0, y0, BW, BH, 0.45);
        const s1 = t < 250 ? 14 - (t / 250) * 7 : 7, s2 = t < 750 ? 0 : t < 1000 ? 14 - ((t - 750) / 250) * 7 : 7;
        if (t > 250) once('s1', () => SND.slam(o)); if (t > 750) once('s2', () => { SND.slam(o); SND.fanfare(o); });
        if (t > 0) big('BUNKER', BW / 2, y0 + 70 - (s1 - 7) * 4, P.amber, Math.round(s1));
        if (s2) big('FAMILY', BW / 2, y0 + 170 - (s2 - 7) * 4, P.yellow, Math.round(s2));
        if (!o.reduced) for (const [at, yy] of [[250, 140], [750, 240]]) if (t > at) { const q = Math.min(1, (t - at) / 900); for (let i = 0; i < 30; i++) A(BW / 2 + (hash(i + at) - 0.5) * 360 * q, y0 + yy - hash(i + 3) * 20 * q + q * q * 30, 2, 2, 1 - q, '#d8c8a8'); }
      } },
  ];
  return player(shots, o);
}

// Passage d'un jour à l'autre : la nuit au dortoir, puis la lumière revient et « JOUR N ».
// o = { vol, reduced, env, day, date, left, crises: [libellés] }
export function playNight(o) {
  if (roomReady('dortoir')) return playNightHD(o);
  const nightEnv = { ...o.env, night: true };
  const shots = [
    { dur: o.reduced ? 900 : 1500, cap: 'La nuit tombe sur le bunker…', capAt: 100, sound: SND.night,
      draw(ctx, t, p, y0) { ctx.save(); ctx.translate(0, y0); drawRoom(ctx, 'dortoir', BW, BH, t, nightEnv, { reduced: o.reduced }); ctx.restore(); } },
    { dur: o.crises.length ? 2600 : 2000, cap: `${o.date} — ${o.left}`, capAt: 500, last: true, sound: (o2) => { SND.morning(o2); if (o.crises.length) setTimeout(() => SND.alarm(o2), 700); },
      shake: (t) => (t > 300 && t < 520 ? 5 : 0),
      draw(ctx, t, p, y0, o2, once) {
        ctx.save(); ctx.translate(0, y0); drawRoom(ctx, 'dortoir', BW, BH, t + 1500, o.env, { reduced: o.reduced }); ctx.restore();
        const on = t > 260 || (t > 120 && t < 170);
        if (!on) A(0, y0, BW, BH, 0.9);
        A(0, y0, BW, BH, 0.35);
        const s = t < 300 ? 0 : t < 480 ? 12 - ((t - 300) / 180) * 5 : 7;
        if (s) big(`JOUR ${o.day}`, BW / 2, y0 + 120 - (s - 7) * 4, P.amber, Math.round(s));
        if (o.crises.length && t > 700) {
          const k = o.reduced ? 0.25 : 0.2 + 0.25 * Math.max(0, Math.sin(t / 130));
          A(0, y0, BW, BH, k, P.red);
          const txt = 'ALERTE : ' + o.crises.join(', ').toUpperCase();
          const sc = ptextW(txt, 2) > BW - 20 ? 1 : 2;
          big(txt, BW / 2, y0 + 230, P.white, sc);
        }
      } },
  ];
  return player(shots, { ...o, tapNext: false });
}

// Même passage de nuit, en photo : le dortoir s'éteint, la lumière revient en grésillant, « JOUR N » en néon.
function playNightHD(o) {
  return new Promise((resolve) => {
    const el = document.createElement('div'); el.className = 'cine night-hd';
    el.innerHTML = '<canvas></canvas><div class="nd"><b></b><span></span><em></em></div><div class="cap"><p></p></div><button class="skip" type="button">Passer ›</button>';
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), cap = el.querySelector('.cap p'), nd = el.querySelector('.nd');
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    const d1 = o.reduced ? 900 : 1600, d2 = o.crises.length ? 2700 : 2100, total = d1 + d2;
    let done = false, raf = 0, t0 = performance.now(), phase = -1;
    const end = () => { if (done) return; done = true; cancelAnimationFrame(raf); el.classList.add('out'); setTimeout(() => el.remove(), 350); cur = null; resolve(); };
    el.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('.skip')) end(); });
    const typeCap = (txt, t) => { const n = Math.max(0, Math.floor(t / 28)); const v = txt.slice(0, n); if (cap.textContent !== v) cap.textContent = v; };
    const frame = (now) => {
      if (done) return; raf = requestAnimationFrame(frame);
      const t = now - t0;
      if (t >= total) return end();
      if (phase < 0) { phase = 0; try { SND.night(o); } catch {} }
      if (t < d1) {
        // la nuit tombe : les lampes s'éteignent une à une
        const k = Math.min(1, t / (d1 * 0.7));
        drawRealRoom(ctx, 'dortoir', W, H, t, { ...o.env, night: k > 0.5 }, { reduced: o.reduced, still: true });
        ctx.fillStyle = `rgba(2,2,8,${0.2 + 0.42 * k})`; ctx.fillRect(0, 0, W, H);
        typeCap('La nuit tombe sur le bunker…', t - 100);
      } else {
        const u = t - d1;
        if (phase < 1) { phase = 1; cap.textContent = ''; try { SND.morning(o); if (o.crises.length) setTimeout(() => SND.alarm(o), 700); } catch {} }
        // la lumière revient en grésillant
        const on = u > 380 || (u > 140 && u < 200) || (u > 260 && u < 300);
        drawRealRoom(ctx, 'dortoir', W, H, t, o.env, { reduced: o.reduced, still: o.reduced });
        ctx.fillStyle = `rgba(2,2,8,${on ? 0.28 : 0.88})`; ctx.fillRect(0, 0, W, H);
        if (on && !nd.classList.contains('on')) {
          nd.querySelector('b').textContent = 'JOUR ' + o.day; nd.querySelector('span').textContent = o.date + ' — ' + o.left;
          nd.querySelector('em').textContent = o.crises.length ? 'ALERTE : ' + o.crises.join(', ') : '';
          nd.classList.add('on');
        }
        if (o.crises.length && u > 700) { const k = o.reduced ? 0.22 : 0.16 + 0.2 * Math.max(0, Math.sin(u / 130)); ctx.fillStyle = `rgba(200,20,10,${k})`; ctx.fillRect(0, 0, W, H); }
        if (u > total - d1 - 300) el.classList.add('fadeout');
      }
    };
    cur = { end };
    raf = requestAnimationFrame(frame);
  });
}
