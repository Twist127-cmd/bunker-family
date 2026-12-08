// Plateforme WEB : canvas 240×280, 4 boutons (clavier + virtuels), WebAudio, localStorage.
// Toute la logique (moteur + UI) est partagée avec la cible ESP32 (core/ + ui/).
import { App } from '../ui/app.js';
import { ButtonInput, BTN, INPUT_CFG } from '../ui/input.js';
import { toRGBA, W, H } from '../ui/gfx.js';
import { RES } from '../core/engine.js';
import { EXPRESSIONS, EXPR_EN } from '../core/expressions.js';
import content from './generated/content.js';
import portraits from './generated/portraits.js';

const errBox = document.getElementById('err');
const TOUCH = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && innerWidth < 900);
function showError(msg) { errBox.textContent = msg; if (TOUCH) showTip(msg, false); }
window.addEventListener('error', (e) => showError('Erreur : ' + e.message));

// Destinataire du cadeau (?pour=marie, lien du porte-clé NFC) : mémorisé pour les ouvertures suivantes sans le paramètre
const params = new URLSearchParams(location.search);
let gift = (params.get('pour') || '').toLowerCase().trim();
try { if (gift) localStorage.setItem('bf_pour', gift); else gift = localStorage.getItem('bf_pour') || ''; } catch {}

// ── Stockage local versionné ──
const platform = {
  load: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  save: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  sfx: (id, vol) => playSfx(id, vol),
  music: (track, name, vol) => playMusic(track, vol),
  voice: (v, vol, k) => playVoice(v, vol, k),
  gift: gift || null,
  ambience: (a, vol) => playAmbience(a, vol),
};

// ── Audio : effets originaux synthétisés (aucun échantillon externe) ──
let actx = null, muted = false;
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
  myboy: [[180, 0.12, 'sawtooth'], [240, 0.12, 'sawtooth'], [300, 0.28, 'sawtooth']], scream: [[900, 0.1, 'sawtooth'], [1200, 0.18, 'sawtooth']],
  whisper: [[2400, 0.03, 'sawtooth'], [0, 0.03], [2200, 0.03, 'sawtooth']], huh: [[200, 0.08, 'sine'], [280, 0.14, 'sine']],
  growl_dog: [[160, 0.12, 'sawtooth'], [140, 0.16, 'sawtooth']], purr: [[60, 0.08, 'triangle'], [0, 0.03], [62, 0.08, 'triangle'], [0, 0.03], [60, 0.08, 'triangle']],
  growl: [[70, 0.25, 'sawtooth'], [55, 0.35, 'sawtooth']], scratch: [[1800, 0.03, 'sawtooth'], [0, 0.04], [1600, 0.03, 'sawtooth'], [0, 0.04], [1900, 0.03, 'sawtooth']],
  bark: [[420, 0.07, 'square'], [0, 0.05], [380, 0.09, 'square']], whine: [[900, 0.15, 'sine'], [700, 0.2, 'sine']], sniff: [[2000, 0.02, 'sawtooth'], [0, 0.03], [2100, 0.02, 'sawtooth']],
  chirp: [[2200, 0.04, 'sine'], [2600, 0.04, 'sine'], [2300, 0.05, 'sine']], cough: [[160, 0.08, 'sawtooth'], [0, 0.06], [140, 0.1, 'sawtooth']],
  beep: [[1320, 0.05, 'square'], [0, 0.04], [1760, 0.06, 'square']], coins: [[1500, 0.04, 'triangle'], [2000, 0.04, 'triangle'], [2500, 0.08, 'triangle']], computer: [[1500, 0.03, 'square'], [1700, 0.03, 'square'], [1300, 0.03, 'square'], [1900, 0.05, 'square']], burst: [[100, 0.3, 'sawtooth']], angry: [[200, 0.08, 'sawtooth'], [180, 0.12, 'sawtooth']],
};
// Voix : un petit bip par syllabe, timbre et hauteur propres au personnage (data/audio/voices.json)
function playVoice(v, vol = 2, k = 0) {
  if (muted || !vol) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    const jitter = 1 + (v.var || 0) * (((k * 7919) % 100) / 50 - 1); // variation reproductible
    o.type = v.wave || 'square'; o.frequency.value = (v.pitch || 330) * jitter;
    const d = (v.ms || 45) / 1000;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035 * vol * (v.vol || 0.5), t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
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
function playMusic(track, vol = 2) {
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
function unlockAudio() {
  if (muted) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  if (actx.state !== 'running') actx.resume().catch(() => {});
  if (app && !mus && app.curMusic) { app.curMusic = undefined; app.curPlace = undefined; app.updateMusic(); }
}
for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, unlockAudio, { passive: true });
// Téléphone verrouillé ou autre appli : on coupe le son, il reprend au retour.
document.addEventListener('visibilitychange', () => {
  if (!actx) return;
  if (document.hidden) actx.suspend().catch(() => {}); else if (!muted) actx.resume().catch(() => {});
});

// ── Application ──
let app;
try { muted = localStorage.getItem('bf_muted') === '1'; } catch {}
try { app = new App(content, portraits, platform); } catch (e) { showError('Impossible de démarrer : ' + e.message); throw e; }
window.app = app; // inspection en console

// ── Entrées : clavier + boutons virtuels → état brut → anti-rebond / appui long ──
const raw = [false, false, false, false];
const KEYMAP = { ArrowLeft: BTN.LEFT, ArrowUp: BTN.LEFT, ArrowRight: BTN.RIGHT, ArrowDown: BTN.RIGHT, Enter: BTN.OK, ' ': BTN.OK, Escape: BTN.BACK, Backspace: BTN.BACK };
// Clavier et boutons à l'écran ne rebondissent pas : pas d'anti-rebond côté web (il reste actif sur l'ESP32).
// Les appuis sont traités dès l'événement : sur téléphone, le navigateur suspend les minuteries pendant qu'un doigt
// touche l'écran, une simple scrutation périodique raterait les appuis courts.
const input = new ButtonInput({ ...INPUT_CFG, debounceMs: 0 });
window.__bf = { raw, input }; // inspection en console
function pump() { try { for (const ev of input.update(performance.now(), raw)) app.input(ev); } catch (e) { showError('Erreur : ' + e.message); } }
function setRaw(i, v) { if (raw[i] === v) return; raw[i] = v; pump(); }
window.addEventListener('keydown', (e) => { if (e.key in KEYMAP && !(e.target && e.target.closest && e.target.closest('.dev'))) { if (!e.repeat) setRaw(KEYMAP[e.key], true); e.preventDefault(); } });
window.addEventListener('keyup', (e) => { if (e.key in KEYMAP) { setRaw(KEYMAP[e.key], false); e.preventDefault(); } });
window.addEventListener('blur', () => { for (let i = 0; i < 4; i++) setRaw(i, false); });
for (const b of document.querySelectorAll('button.b')) {
  const i = +b.dataset.btn;
  const down = (e) => { e.preventDefault(); b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch {} if (TOUCH) navigator.vibrate?.(8); setRaw(i, true); };
  const up = (e) => { e.preventDefault(); b.classList.remove('on'); setRaw(i, false); };
  b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', (e) => e.preventDefault()); // appui long sur ✕ = pause, pas le menu du téléphone
}
// Appui long (pause) et répétition de ◀ ▶ maintenus : scrutation à 200 Hz, comme la tâche d'entrée sur ESP32
setInterval(pump, 5);

// ── Rendu : framebuffer RGB565 → canvas 240×280, agrandi sans flou (nearest) ──
const canvas = document.getElementById('screen');
const ctx2d = canvas.getContext('2d');
const img = ctx2d.createImageData(W, H);
let zoom = 3;
// zoom choisi par le joueur, sinon le plus grand qui tient dans la fenêtre
try { zoom = +localStorage.getItem('bf_zoom') || Math.max(1, Math.min(4, Math.floor((innerHeight - 190) / H))); } catch {}
// PC : zoom entier ×1–×4 (bouton). Téléphone : l'écran occupe toute la place libre entre le haut et les boutons.
const wrapEl = document.getElementById('screenwrap');
function applyZoom() {
  let s = zoom;
  if (TOUCH) {
    document.documentElement.classList.toggle('land', innerWidth > innerHeight);
    const r = wrapEl.getBoundingClientRect(), pad = 6 + 2; // cadre noir autour de l'écran
    s = Math.min((r.width - pad) / W, (r.height - pad) / H);
    const dpr = window.devicePixelRatio || 1;
    // écran peu dense : pixels entiers pour rester net ; écran dense (≥ 2) : on remplit, l'irrégularité est invisible
    s = dpr >= 2 ? Math.max(1, s) : Math.max(1, Math.floor(s * dpr) / dpr);
  }
  canvas.style.width = Math.floor(W * s) + 'px'; canvas.style.height = Math.floor(H * s) + 'px';
  document.getElementById('z').textContent = zoom;
}
if (TOUCH) {
  document.documentElement.classList.add('touch');
  const refit = () => { canvas.style.width = canvas.style.height = '0px'; requestAnimationFrame(applyZoom); };
  addEventListener('resize', refit); addEventListener('orientationchange', refit); window.visualViewport?.addEventListener('resize', refit);
  // empêche le zoom par pincement / double-tap sur iPhone (Safari ignore user-scalable=no)
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.style.width = canvas.style.height = '0px';
  requestAnimationFrame(applyZoom);
} else applyZoom();
document.getElementById('zoom').onclick = () => { zoom = zoom >= 4 ? 1 : zoom + 1; applyZoom(); try { localStorage.setItem('bf_zoom', zoom); } catch {} };
document.getElementById('cap').onclick = () => {
  const a = document.createElement('a');
  a.download = `bunker_${app.screen}_${Date.now()}.png`; a.href = canvas.toDataURL('image/png'); a.click();
};
function setMuted(m) {
  muted = m;
  try { localStorage.setItem('bf_muted', m ? '1' : '0'); } catch {}
  document.getElementById('mute').textContent = 'Son : ' + (muted ? 'off' : 'on');
  document.getElementById('msound').textContent = muted ? '🔇 Muet' : '🔊 Son';
  if (!muted) unlockAudio();
  app.curMusic = undefined; app.curPlace = undefined; app.updateMusic();
}
document.getElementById('mute').onclick = () => setMuted(!muted);
document.getElementById('msound').onclick = () => setMuted(!muted);
setMuted(muted);

let last = performance.now();
let devTimer = 0;
function frame(now) {
  requestAnimationFrame(frame); // la boucle continue même si une frame échoue
  const dt = Math.min(100, now - last); last = now;
  pump(); // filet de sécurité si les minuteries sont ralenties
  try {
    app.tick(dt);
    const fb = app.render();
    toRGBA(fb, img.data);
    ctx2d.putImageData(img, 0, 0);
    if (devOn && (devTimer += dt) > 400) { devTimer = 0; refreshDev(); }
  } catch (e) { showError('Erreur : ' + e.message); console.error(e); }
}
requestAnimationFrame(frame);

// ── Mode développeur (séparé, hors surface de jeu) ──
let devOn = new URLSearchParams(location.search).has('dev');
const $ = (id) => document.getElementById(id);
const dev = $('dev');
function opt(sel, list) { sel.innerHTML = list.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); }
function setupDev() {
  const C = app.C;
  const chars = C.characters.map((c, i) => [i, c.prenom_affiche]);
  opt($('ra'), chars); opt($('rb'), chars); $('rb').value = 1;
  opt($('evsel'), C.events.map((e) => [e.id, `${e.id}${e.arc ? ' [' + e.arc + ']' : ''}`]));
  opt($('arcsel'), C.arcs.map((a) => [a.id, a.titre]));
  opt($('endsel'), C.endings.map((e) => [e.id, e.title]));
  opt($('exchar'), C.characters.map((c) => [c.id, c.prenom_affiche]));
  opt($('exexpr'), EXPRESSIONS.map((e) => [e, `${e} (${EXPR_EN[e]})`]));
  $('resrow').innerHTML = RES.map((r) => `${r} <input type="number" min="0" max="100" id="r_${r}">`).join(' ');
  const inGame = () => app.game.state && app.game.state.phase !== 'ended';
  $('setday').onclick = () => { if (inGame()) { app.game.state.day = Math.max(1, Math.min(30, +$('dday').value)); } };
  $('applyres').onclick = () => { if (inGame()) for (const r of RES) app.game.state.res[r] = Math.max(0, Math.min(100, +$('r_' + r).value)); };
  $('setrel').onclick = () => { if (inGame()) app.game.setRel(+$('ra').value, +$('rb').value, +$('rv').value); };
  $('savesim').onclick = () => {
    if (!inGame()) return;
    const before = JSON.stringify(app.game.state);
    const str = app.game.save(); app.game.load(str);
    const after = JSON.stringify(app.game.state);
    alertDev(before === after ? 'Sauvegarde/rechargement : état identique ✔' : 'ÉCART après rechargement ✘');
  };
  $('forceev').onclick = () => { if (inGame()) { app.game.devForceEvent($('evsel').value); app.stack = []; app.route(); } };
  $('forcearc').onclick = () => { if (inGame()) { const s = app.game.state, a = $('arcsel').value; if (!s.arcsOn.includes(a)) s.arcsOn.push(a); s.dominant = a; } };
  $('forceend').onclick = () => { if (inGame()) { app.game.state.forcedEnding = $('endsel').value; app.game.finish(); app.onEnding(); } };
  $('secret').onclick = () => { for (const s of C.secrets) app.meta.secrets[s.id] = 1; app.saveMeta(); };
  const exc = $('excanvas'), exctx = exc.getContext('2d');
  const drawEx = () => {
    const tmp = new (app.fb.constructor)(); // buffer temporaire
    app.P.draw(tmp, $('exchar').value, $('exexpr').value, 0, 0, 2);
    const im = exctx.createImageData(112, 112);
    const full = new Uint8ClampedArray(W * H * 4); toRGBA(tmp, full);
    for (let y = 0; y < 112; y++) for (let x = 0; x < 112; x++) for (let k = 0; k < 4; k++) im.data[(y * 112 + x) * 4 + k] = full[(y * W + x) * 4 + k];
    exctx.putImageData(im, 0, 0);
  };
  $('exchar').onchange = drawEx; $('exexpr').onchange = drawEx; drawEx();
}
function alertDev(msg) { $('causal').textContent = msg + '\n\n' + $('causal').textContent; }
function refreshDev() {
  const s = app.game.state;
  if (!s) return;
  $('seed').textContent = s.seed;
  if (document.activeElement?.tagName !== 'INPUT') {
    $('dday').value = s.day;
    for (const r of RES) $('r_' + r).value = s.res[r];
  }
  $('causal').textContent = s.causal.slice(-60).reverse().join('\n');
}
$('devbtn').onclick = () => { devOn = !devOn; dev.classList.toggle('show', devOn); if (devOn) refreshDev(); };
setupDev();
if (devOn) dev.classList.add('show');
if (devOn) document.documentElement.classList.add('devmode');

// ── Téléphone : plein écran, installation sur l'écran d'accueil, conseils ──
function showTip(text, dismissKey) {
  document.getElementById('tiptext').textContent = text;
  document.getElementById('tip').classList.add('show');
  document.getElementById('tipok').onclick = () => { document.getElementById('tip').classList.remove('show'); if (dismissKey) try { localStorage.setItem(dismissKey, '1'); } catch {} };
}
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fsBtn = $('mfull');
if (STANDALONE || !document.documentElement.requestFullscreen) fsBtn.hidden = true; // iPhone : pas de plein écran hors écran d'accueil
fsBtn.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
// Android / Chrome : proposition d'installation de l'appli
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('minstall').hidden = false; fsBtn.hidden = true; });
$('minstall').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $('minstall').hidden = true; };
addEventListener('appinstalled', () => { $('minstall').hidden = true; });
// iPhone dans Safari : la sauvegarde peut être effacée après quelques semaines sans jouer, et l'appli installée
// a sa propre mémoire → on conseille de l'installer AVANT de commencer.
let seenTip = false;
try { seenTip = localStorage.getItem('bf_tip_ios') === '1'; } catch {}
if (IOS && !STANDALONE && !seenTip) {
  showTip("Astuce : pour garder ta partie, installe le jeu avant de commencer. Appuie sur Partager (le carré avec la flèche ↑), puis « Sur l'écran d'accueil ». Ensuite, lance le jeu depuis la nouvelle icône. Et monte le son !", 'bf_tip_ios');
}
// demande au navigateur de ne pas effacer la sauvegarde
try { navigator.storage?.persist?.(); } catch {}
// Hors ligne + mises à jour : service worker (uniquement en ligne, pas sur le serveur de développement)
if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
