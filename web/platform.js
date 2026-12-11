// Plateforme navigateur commune aux deux interfaces (console 240×280 : main.js ; téléphone : tel.js) :
// destinataire du cadeau, stockage local, audio synthétisé (effets, voix, musique, ambiances), déblocage du son.
import { Score, TRACKS } from './score.js';
let app = null;
let actx = null, muted = false;
export function bindApp(a) { app = a; }
export const isMuted = () => muted;
export function setMutedRaw(m) { muted = m; try { localStorage.setItem('bf_muted', m ? '1' : '0'); } catch {} if (!m) unlockAudio(); }
try { muted = localStorage.getItem('bf_muted') === '1'; } catch {}

// Destinataire du cadeau (?pour=marie, lien du porte-clé NFC) : mémorisé pour les ouvertures suivantes sans le paramètre
const params = new URLSearchParams(location.search);
let gift = (params.get('pour') || '').toLowerCase().trim();
try { if (gift) localStorage.setItem('bf_pour', gift); else gift = localStorage.getItem('bf_pour') || ''; } catch {}

// ── Stockage local versionné ──
export const platform = {
  load: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  save: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  sfx: (id, vol) => playSfx(id, vol),
  music: (track, name, vol) => playMusic(track, vol, name),
  voice: (v, vol, k) => playVoice(v, vol, k),
  gift: gift || null,
  ambience: (a, vol) => playAmbience(a, vol),
};

// ── Audio : effets originaux synthétisés (aucun échantillon externe) ──

const SFX = {
  click: [[880, 0.03, 'square']], select: [[660, 0.05, 'square'], [990, 0.05, 'square']], confirm: [[523, 0.06, 'square'], [784, 0.08, 'square']],
  back: [[440, 0.05, 'square'], [330, 0.06, 'square']], success: [[523, 0.07], [659, 0.07], [784, 0.12]], fail: [[300, 0.1, 'sawtooth'], [200, 0.16, 'sawtooth']],
  alarm: [[880, 0.15, 'sawtooth'], [660, 0.15, 'sawtooth'], [880, 0.15, 'sawtooth'], [660, 0.15, 'sawtooth']], radio: [[1200, 0.04, 'square'], [0, 0.03], [1500, 0.04, 'square'], [0, 0.03], [900, 0.08, 'square']],
  door: [[90, 0.2, 'sawtooth'], [60, 0.25, 'sawtooth']], knock: [[160, 0.05, 'square'], [0, 0.08], [160, 0.05, 'square'], [0, 0.08], [160, 0.05, 'square']],
  secret: [[784, 0.08], [988, 0.08], [1175, 0.08], [1568, 0.2]], hurt: [[220, 0.08, 'sawtooth'], [150, 0.14, 'sawtooth']], heal: [[523, 0.08, 'sine'], [784, 0.14, 'sine']],
  repair: [[300, 0.04, 'square'], [0, 0.03], [300, 0.04, 'square'], [600, 0.1, 'square']], weird: [[120, 0.12, 'sawtooth'], [180, 0.1, 'triangle'], [95, 0.25, 'sawtooth']],
  loud: [[220, 0.1, 'sawtooth'], [330, 0.1, 'sawtooth'], [440, 0.3, 'sawtooth']], laugh: [[600, 0.05], [700, 0.05], [600, 0.05], [750, 0.05], [600, 0.05], [800, 0.1]],
  cheers: [[1046, 0.05, 'triangle'], [1318, 0.12, 'triangle']], cook: [[392, 0.08, 'triangle'], [523, 0.08, 'triangle'], [659, 0.15, 'triangle']], planb: [[523, 0.05], [392, 0.05], [523, 0.05], [659, 0.12]],
  fanfare: [[523, 0.1], [523, 0.1], [784, 0.25]], rescue: [[392, 0.12], [523, 0.12], [659, 0.12], [784, 0.3]], victory: [[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.4]],
  defeat: [[392, 0.2, 'triangle'], [330, 0.2, 'triangle'], [262, 0.5, 'triangle']], item: [[988, 0.05], [1318, 0.1]], talk: [[500, 0.03, 'square'], [600, 0.03, 'square']],
  rest: [[330, 0.2, 'sine'], [262, 0.3, 'sine']],
  laugh_low: [[300, 0.06], [360, 0.06], [300, 0.06], [380, 0.08]], laugh_big: [[600, 0.05], [720, 0.05], [600, 0.05], [760, 0.05], [600, 0.05], [800, 0.05], [640, 0.05], [880, 0.12]],
  scream: [[900, 0.1, 'sawtooth'], [1200, 0.18, 'sawtooth']],
  whisper: [[2400, 0.03, 'sawtooth'], [0, 0.03], [2200, 0.03, 'sawtooth']], huh: [[200, 0.08, 'sine'], [280, 0.14, 'sine']],
  growl_dog: [[160, 0.12, 'sawtooth'], [140, 0.16, 'sawtooth']], purr: [[60, 0.08, 'triangle'], [0, 0.03], [62, 0.08, 'triangle'], [0, 0.03], [60, 0.08, 'triangle']],
  growl: [[70, 0.25, 'sawtooth'], [55, 0.35, 'sawtooth']], scratch: [[1800, 0.03, 'sawtooth'], [0, 0.04], [1600, 0.03, 'sawtooth'], [0, 0.04], [1900, 0.03, 'sawtooth']],
  bark: [[420, 0.07, 'square'], [0, 0.05], [380, 0.09, 'square']], whine: [[900, 0.15, 'sine'], [700, 0.2, 'sine']], sniff: [[2000, 0.02, 'sawtooth'], [0, 0.03], [2100, 0.02, 'sawtooth']],
  chirp: [[2200, 0.04, 'sine'], [2600, 0.04, 'sine'], [2300, 0.05, 'sine']], cough: [[160, 0.08, 'sawtooth'], [0, 0.06], [140, 0.1, 'sawtooth']],
  beep: [[1320, 0.05, 'square'], [0, 0.04], [1760, 0.06, 'square']], coins: [[1500, 0.04, 'triangle'], [2000, 0.04, 'triangle'], [2500, 0.08, 'triangle']], computer: [[1500, 0.03, 'square'], [1700, 0.03, 'square'], [1300, 0.03, 'square'], [1900, 0.05, 'square']], burst: [[100, 0.3, 'sawtooth']], angry: [[200, 0.08, 'sawtooth'], [180, 0.12, 'sawtooth']],
};
// Voix : un petit bip par syllabe, timbre et hauteur propres au personnage (data/audio/voices.json)
// Murmures : une syllabe chuchotée (souffle filtré sur deux formants de voyelle) + un voisement très doux à la
// hauteur du personnage. Plus feutré que les bips d'arcade ; le timbre reste propre à chacun.
const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [440, 1020], [390, 1990]];
let voiceBus = null;
function playVoice(v, vol = 2, k = 0) {
  if (muted || !vol) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (!voiceBus) { voiceBus = actx.createGain(); const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800; voiceBus.connect(lp).connect(actx.destination); }
    const t = actx.currentTime, h = ((k * 7919) % 100) / 100;
    const pitch = (v.pitch || 330) * (1 + (v.var || 0.1) * (h * 2 - 1));
    const shift = Math.min(1.35, Math.max(0.8, pitch / 260)); // voix aiguë → formants plus hauts
    const [f1, f2] = VOWELS[(k * 3 + Math.floor(h * 7)) % VOWELS.length];
    const d = Math.max(0.07, (v.ms || 50) / 1000 * 1.6), lvl = 0.05 * vol * Math.min(1, (v.vol || 0.5) + 0.3);
    const src = actx.createBufferSource(); src.buffer = noise();
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(lvl, t + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    for (const [f, q, a] of [[f1 * shift, 7, 1], [f2 * shift, 9, 0.6]]) { const bp = actx.createBiquadFilter(), ga = actx.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; ga.gain.value = a * 3; src.connect(bp).connect(ga).connect(g); }
    const o = actx.createOscillator(), og = actx.createGain(), olp = actx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.setValueAtTime(pitch * 0.5, t); o.frequency.linearRampToValueAtTime(pitch * 0.5 * (0.94 + h * 0.1), t + d);
    olp.type = 'lowpass'; olp.frequency.value = 700; og.gain.value = 0.35;
    o.connect(olp).connect(og).connect(g);
    g.connect(voiceBus);
    src.start(t, Math.random()); src.stop(t + d + 0.02); o.start(t); o.stop(t + d + 0.02);
  } catch {}
}
function playSfx(id, vol = 2) {
  if (muted || !vol) return;
  const seq = SFX[id]; if (!seq) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    let t = actx.currentTime;
    for (const [f, d, type = 'square'] of seq) {
      if (f > 0) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.06 * vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
      }
      t += d;
    }
  } catch {}
}

// ── Musique : séquenceur simple (mêmes données que l'ESP32) ──
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freqOf = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); if (!m) return 0; return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
let mus = null;
function parseVoice(v) { return v.notes.trim().split(/\s+/).map((t) => { const [n, d] = t.split('/'); return { f: n === '-' ? 0 : freqOf(n), d: +d || 1 }; }); }
let score = null;
export function getScore() { const a = getAudio(); if (!a) return null; if (!score) score = new Score(a); return score; }
const scoreVol = (v) => [0, 0.5, 0.75, 1][v] ?? 0.75;
function playMusic(track, vol = 2, name = null) {
  if (score && (!name || !TRACKS[name] || muted || !vol)) score.stop(1.5);
  if (name && TRACKS[name] && !muted && vol) {
    if (mus) { clearInterval(mus.timer); mus.gain.disconnect(); mus = null; }
    const sc = getScore(); if (!sc) return;
    sc.setVolume(scoreVol(vol));
    if (sc.playing !== name) sc.play(name, { fade: 2, fadeIn: 1.2 });
    return;
  }
  if (mus) { clearInterval(mus.timer); mus.gain.gain.setTargetAtTime(0, actx.currentTime, 0.15); const old = mus.gain; setTimeout(() => old.disconnect(), 600); mus = null; }
  if (!track || muted || !vol) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const gain = actx.createGain(); gain.gain.value = 0.035 * vol; gain.connect(actx.destination);
  const eighth = 30 / track.bpm;
  const voices = track.voices.map((v) => ({ v, seq: parseVoice(v), i: 0, t: actx.currentTime + 0.1 }));
  const tick = () => {
    const horizon = actx.currentTime + 0.4;
    for (const vo of voices) {
      while (vo.t < horizon) {
        if (vo.i >= vo.seq.length) { if (!track.loop) break; vo.i = 0; }
        const n = vo.seq[vo.i++], dur = n.d * eighth;
        if (n.f) {
          const o = actx.createOscillator(), g = actx.createGain();
          o.type = vo.v.wave || 'square'; o.frequency.value = n.f;
          g.gain.setValueAtTime(0.0001, vo.t); g.gain.linearRampToValueAtTime(vo.v.vol || 0.5, vo.t + 0.01);
          g.gain.setTargetAtTime(0.0001, vo.t + dur * 0.7, dur * 0.15);
          o.connect(g).connect(gain); o.start(vo.t); o.stop(vo.t + dur + 0.05);
        }
        vo.t += dur;
      }
    }
  };
  mus = { gain, timer: setInterval(tick, 100) };
  tick();
}
// ── Ambiances par lieu (data/audio/ambiances.json) : sources continues très discrètes ──
let amb = null, noiseBuf = null;
function noise() {
  if (noiseBuf) return noiseBuf;
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
  const d = noiseBuf.getChannelData(0); let seed = 12345;
  for (let i = 0; i < d.length; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 4294967295) * 2 - 1; }
  return noiseBuf;
}
function playAmbience(a, vol = 2) {
  if (amb) { const old = amb; old.gain.gain.setTargetAtTime(0, actx.currentTime, 0.3); setTimeout(() => { old.stop(); old.gain.disconnect(); }, 1500); amb = null; }
  if (!a || muted || !vol) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const gain = actx.createGain(); gain.gain.value = 0; gain.connect(actx.destination);
  gain.gain.setTargetAtTime(0.012 * vol * (a.vol || 0.3), actx.currentTime, 0.5);
  const nodes = [], timers = [];
  const src = () => { const s = actx.createBufferSource(); s.buffer = noise(); s.loop = true; return s; };
  if (a.type === 'hum') {
    for (const [m, v] of [[1, 1], [2, 0.4], [3, 0.15]]) { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sawtooth'; o.frequency.value = a.freq * m; g.gain.value = v * 0.5; o.connect(g).connect(gain); o.start(); nodes.push(o); }
  } else if (a.type === 'drip') {
    timers.push(setInterval(() => { if (Math.random() < 0.35) { const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(a.freq * (0.8 + Math.random() * 0.4), t); o.frequency.exponentialRampToValueAtTime(a.freq * 0.5, t + 0.08); g.gain.setValueAtTime(3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(gain); o.start(t); o.stop(t + 0.15); } }, 400));
  } else {
    const s = src(), f = actx.createBiquadFilter();
    f.type = a.type === 'static' ? 'bandpass' : 'lowpass'; f.frequency.value = a.freq; f.Q.value = a.type === 'static' ? 2 : 0.7;
    s.connect(f).connect(gain); s.start(); nodes.push(s);
    if (a.type === 'wind') { const lfo = actx.createOscillator(), lg = actx.createGain(); lfo.frequency.value = 0.15; lg.gain.value = a.freq * 0.5; lfo.connect(lg).connect(f.frequency); lfo.start(); nodes.push(lfo); }
  }
  amb = { gain, stop: () => { nodes.forEach((n) => { try { n.stop(); } catch {} }); timers.forEach(clearInterval); } };
}
// iPhone : sans ce réglage, le son est coupé quand le téléphone est en mode silencieux (Safari 16.4+).
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
// Les navigateurs exigent un geste de l'utilisateur avant de jouer du son : on relance la musique au premier appui.
// (iPhone : seuls certains événements « débloquent » l'audio, d'où plusieurs écouteurs.)
export function unlockAudio() {
  if (muted) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  if (actx.state !== 'running') actx.resume().catch(() => {});
  if (app && !mus && !(score && score.playing) && app.curMusic) { app.curMusic = undefined; app.curPlace = undefined; app.updateMusic(); }
}
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlockAudio, { passive: true });
// Téléphone verrouillé ou autre appli : on coupe le son, il reprend au retour.
document.addEventListener('visibilitychange', () => {
  if (!actx) return;
  if (document.hidden) actx.suspend().catch(() => {}); else if (!muted) actx.resume().catch(() => {});
});

// Contexte audio partagé (cinématiques de la version téléphone) : null si le son est coupé
export function getAudio() {
  if (muted) return null;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  if (actx.state !== 'running') actx.resume().catch(() => {});
  return actx;
}
