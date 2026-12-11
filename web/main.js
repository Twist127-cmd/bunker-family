// Plateforme WEB : canvas 240×280, 4 boutons (clavier + virtuels), WebAudio, localStorage.
// Toute la logique (moteur + UI) est partagée avec la cible ESP32 (core/ + ui/).
import { App } from '../ui/app.js';
import { ButtonInput, BTN, INPUT_CFG } from '../ui/input.js';
import { toRGBA, W, H } from '../ui/gfx.js';
import { RES } from '../core/engine.js';
import { EXPRESSIONS, EXPR_EN } from '../core/expressions.js';
import content from './generated/content.js';
import portraits from './generated/portraits.js';
import { platform, bindApp, isMuted, setMutedRaw } from './platform.js';

const errBox = document.getElementById('err');
const TOUCH = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && innerWidth < 900);
function showError(msg) { errBox.textContent = msg; if (TOUCH) showTip(msg, false); }
window.addEventListener('error', (e) => showError('Erreur : ' + e.message));

// ── Application ──
let app;
try { app = new App(content, portraits, platform); } catch (e) { showError('Impossible de démarrer : ' + e.message); throw e; }
window.app = app; // inspection en console
bindApp(app);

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
  setMutedRaw(m);
  document.getElementById('mute').textContent = 'Son : ' + (m ? 'off' : 'on');
  document.getElementById('msound').textContent = m ? '🔇 Muet' : '🔊 Son';
  app.curMusic = undefined; app.curPlace = undefined; app.updateMusic();
}
document.getElementById('mute').onclick = () => setMuted(!isMuted());
document.getElementById('msound').onclick = () => setMuted(!isMuted());
setMuted(isMuted());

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
