// BUNKER FAMILY — bande originale (version web) : synthés analogiques années 80, composée pour le jeu.
// Tout est synthétisé en direct par Web Audio (aucun fichier) : oscillateurs désaccordés, filtres, réverbération à
// convolution, écho, saturation « bande », boîte à rythmes. Les morceaux sont écrits mesure par mesure et joués par un
// séquenceur à anticipation (calé sur l'horloge audio, ce qui permet de synchroniser la cinématique au son près).
// Morceaux : ouverture (cinématique, 90 s), titre, bunker, tension, nuit, victoire, defaite.

const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export const hz = (n) => { if (typeof n === 'number') return n; const m = /^([A-G][b#]?)(-?\d)$/.exec(n); return m ? 440 * 2 ** ((NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12) : 0; };
const up = (n, semis) => hz(n) * 2 ** (semis / 12);

// ── Bus de mixage ──
class Bus {
  constructor(a) {
    this.a = a;
    this.out = a.createGain(); this.out.gain.value = 0;
    const comp = a.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    const sat = a.createWaveShaper(); const k = 1.6, N = 2048, cur = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1; cur[i] = Math.tanh(k * x) / Math.tanh(k); } sat.curve = cur; sat.oversample = '2x';
    const warm = a.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 11000; warm.Q.value = 0.3;
    this.dry = a.createGain();
    this.dry.connect(sat).connect(warm).connect(comp).connect(this.out).connect(a.destination);
    // réverbération (réponse impulsionnelle générée : grande salle sombre)
    this.rev = a.createConvolver(); this.rev.buffer = Bus.irCache || (Bus.irCache = this.ir(2.6, 2.4));
    const revOut = a.createGain(); revOut.gain.value = 0.9;
    const revLp = a.createBiquadFilter(); revLp.type = 'lowpass'; revLp.frequency.value = 5200;
    this.revIn = a.createGain(); this.revIn.connect(this.rev).connect(revLp).connect(revOut).connect(this.dry);
    // écho stéréo (croche pointée)
    this.dlIn = a.createGain();
    const L = a.createDelay(2), Rr = a.createDelay(2), fb = a.createGain(), merger = a.createChannelMerger(2), dlLp = a.createBiquadFilter();
    dlLp.type = 'lowpass'; dlLp.frequency.value = 3200; fb.gain.value = 0.38;
    this.delayL = L; this.delayR = Rr;
    this.dlIn.connect(L); L.connect(dlLp).connect(Rr); Rr.connect(fb).connect(L);
    L.connect(merger, 0, 0); Rr.connect(merger, 0, 1);
    const dlOut = a.createGain(); dlOut.gain.value = 0.5; merger.connect(dlOut); dlOut.connect(this.dry); dlOut.connect(this.revIn);
    this.setTempo(100);
  }
  setTempo(bpm) { const q = 60 / bpm; this.delayL.delayTime.value = q * 0.75; this.delayR.delayTime.value = q * 0.75; }
  ir(sec, decay) {
    const a = this.a, n = Math.floor(a.sampleRate * sec), b = a.createBuffer(2, n, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay * (i < a.sampleRate * 0.012 ? i / (a.sampleRate * 0.012) : 1); }
    return b;
  }
  // voie d'instrument : gain + envois réverbération / écho + panoramique
  chan(vol = 1, rev = 0.3, dl = 0, pan = 0) {
    const a = this.a, g = a.createGain(); g.gain.value = vol;
    const p = a.createStereoPanner ? a.createStereoPanner() : null;
    if (p) { p.pan.value = pan; g.connect(p).connect(this.dry); } else g.connect(this.dry);
    if (rev) { const s = a.createGain(); s.gain.value = rev; g.connect(s).connect(this.revIn); }
    if (dl) { const s = a.createGain(); s.gain.value = dl; g.connect(s).connect(this.dlIn); }
    return g;
  }
}

let noiseBuf = null;
function noise(a) { if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
function env(g, t, a, d, s, r, dur, peak = 1) { // ADSR sur un gain
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(peak * s, t + a, d / 3);
  const end = t + Math.max(a, dur); g.gain.setTargetAtTime(0.0001, end, r / 4);
  return end + r;
}

// ── Instruments ──
function makeInstruments(B) {
  const a = B.a;
  const ch = {
    pad: B.chan(0.22, 0.65, 0.05, 0), padW: B.chan(0.16, 0.7, 0, 0),
    arp: B.chan(0.16, 0.3, 0.32, 0.15), bass: B.chan(0.42, 0.06, 0, 0), sub: B.chan(0.5, 0, 0, 0),
    lead: B.chan(0.15, 0.45, 0.3, -0.1), bell: B.chan(0.13, 0.55, 0.35, 0.2),
    kick: B.chan(0.75, 0.05, 0, 0), snare: B.chan(0.3, 0.75, 0, 0), hat: B.chan(0.08, 0.2, 0, 0.25), tom: B.chan(0.4, 0.5, 0, -0.2),
    fx: B.chan(0.5, 0.5, 0.1, 0), drone: B.chan(0.25, 0.6, 0, 0),
  };
  const osc = (type, f, t, det = 0) => { const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; return o; };
  const I = {
    // nappe : 3 dents de scie désaccordées, filtre qui s'ouvre lentement
    pad(t, notes, dur, o = {}) {
      const out = o.warm ? ch.padW : ch.pad;
      for (const n of notes) {
        const f = hz(n), g = a.createGain(), lp = a.createBiquadFilter();
        lp.type = 'lowpass'; lp.Q.value = 0.8;
        const c0 = o.cut0 ?? 380, c1 = o.cut1 ?? 1800;
        lp.frequency.setValueAtTime(c0, t); lp.frequency.linearRampToValueAtTime(c1, t + (o.att ?? 1.2) + dur * 0.4); lp.frequency.linearRampToValueAtTime(c0 * 1.3, t + dur + 1.5);
        const end = env(g, t, o.att ?? 1.2, 1, 0.8, o.rel ?? 2.2, dur, (o.vol ?? 1) / notes.length ** 0.5);
        for (const det of [-8, 8]) { const x = osc(o.wave || 'sawtooth', f, t, det + (Math.random() - 0.5) * 4); x.connect(lp); x.start(t); x.stop(end + 0.1); }
        lp.connect(g).connect(out);
      }
    },
    // arpège : pincement filtré (l'enveloppe de filtre fait le « pluck »), ouverture réglable
    arp(t, n, dur, cut = 1200, vol = 1, res = 6) {
      const f = hz(n), g = a.createGain(), lp = a.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = res;
      lp.frequency.setValueAtTime(cut * 2.4, t); lp.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), t + 0.18);
      const end = env(g, t, 0.004, 0.12, 0.35, 0.18, dur * 0.8, vol * 0.9);
      const x = osc('sawtooth', f, t, 0); x.connect(lp); x.start(t); x.stop(end + 0.05);
      lp.connect(g).connect(ch.arp);
    },
    bass(t, n, dur, cut = 420, vol = 1) {
      const f = hz(n), g = a.createGain(), lp = a.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 4; lp.frequency.setValueAtTime(cut * 2.2, t); lp.frequency.exponentialRampToValueAtTime(cut * 0.6, t + 0.15);
      const end = env(g, t, 0.005, 0.15, 0.6, 0.08, dur * 0.9, vol);
      const x = osc('sawtooth', f, t, 0); x.connect(lp); x.start(t); x.stop(end);
      lp.connect(g).connect(ch.bass);
      if (dur >= 0.25) { const sg = a.createGain(), s = osc('sine', f / 2, t); env(sg, t, 0.005, 0.2, 0.8, 0.08, dur * 0.9, vol * 0.7); s.connect(sg).connect(ch.sub); s.start(t); s.stop(end); }
    },
    lead(t, n, dur, o = {}) {
      const f = hz(n), g = a.createGain(), lp = a.createBiquadFilter(), vib = a.createOscillator(), vg = a.createGain();
      lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(o.cut ?? 2200, t);
      vib.frequency.value = 5.2; vg.gain.value = 0; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(dur, 0.8));
      vib.connect(vg);
      const end = env(g, t, o.att ?? 0.06, 0.3, 0.75, o.rel ?? 0.6, dur, o.vol ?? 1);
      for (const [type, det] of [[o.wave || 'sawtooth', -5], ['square', 6]]) { const x = osc(type, o.from ? hz(o.from) : f, t, det); if (o.from) x.frequency.exponentialRampToValueAtTime(f, t + 0.12); vg.connect(x.frequency); x.connect(lp); x.start(t); x.stop(end); }
      vib.start(t); vib.stop(end);
      lp.connect(g).connect(ch.lead);
    },
    // cloche / célesta (souvenir de Noël) : sinus + harmonique inharmonique
    bell(t, n, dur = 2, vol = 1) {
      const f = hz(n);
      for (const [m, v, d] of [[1, 1, dur], [2.76, 0.35, dur * 0.5], [5.4, 0.12, dur * 0.25], [2, 0.2, dur * 0.7]]) {
        const g = a.createGain(), x = osc('sine', f * m, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        x.connect(g).connect(ch.bell); x.start(t); x.stop(t + d + 0.05);
      }
    },
    kick(t, vol = 1) {
      const g = a.createGain(), x = osc('sine', 150, t); x.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); x.connect(g).connect(ch.kick); x.start(t); x.stop(t + 0.5);
      const c = noise(a), cg = a.createGain(), hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000; cg.gain.setValueAtTime(0.2 * vol, t); cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.015); c.connect(hp).connect(cg).connect(ch.kick); c.start(t); c.stop(t + 0.03);
    },
    // caisse claire années 80 : corps + bruit, fortement réverbérée (le « gated reverb »)
    snare(t, vol = 1) {
      const n = noise(a), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.6;
      g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol * 0.7, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      n.connect(bp).connect(g).connect(ch.snare); n.start(t); n.stop(t + 0.3);
      const b = osc('triangle', 210, t), bg = a.createGain(); b.frequency.exponentialRampToValueAtTime(150, t + 0.08); bg.gain.setValueAtTime(vol * 0.8, t); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); b.connect(bg).connect(ch.snare); b.start(t); b.stop(t + 0.15);
    },
    hat(t, vol = 1, open = false) { const n = noise(a), hp = a.createBiquadFilter(), g = a.createGain(); hp.type = 'highpass'; hp.frequency.value = 7500; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.3 : 0.05)); n.connect(hp).connect(g).connect(ch.hat); n.start(t); n.stop(t + 0.35); },
    tom(t, n, vol = 1) { const g = a.createGain(), x = osc('sine', hz(n) * 1.6, t); x.frequency.exponentialRampToValueAtTime(hz(n), t + 0.2); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); x.connect(g).connect(ch.tom); x.start(t); x.stop(t + 0.65); },
    // bourdon grave (tension, descente)
    drone(t, n, dur, vol = 1) {
      const f = hz(n), g = a.createGain(), lp = a.createBiquadFilter(), lfo = a.createOscillator(), lg = a.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 3; lfo.frequency.value = 0.13; lg.gain.value = 140; lfo.connect(lg).connect(lp.frequency);
      const end = env(g, t, 2.5, 1, 1, 3, dur, vol);
      for (const [m, det] of [[1, -7], [1, 6], [1.5, 0], [0.5, 0]]) { const x = osc('sawtooth', f * m, t, det); x.connect(lp); x.start(t); x.stop(end); }
      lfo.start(t); lfo.stop(end); lp.connect(g).connect(ch.drone);
    },
  };
  // ── bruitages de cinéma ──
  const F = {
    riser(t, dur = 4, vol = 1) { const n = noise(a), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(200, t); bp.frequency.exponentialRampToValueAtTime(7000, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vol, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.05); n.connect(bp).connect(g).connect(ch.fx); n.start(t); n.stop(t + dur + 0.1);
      const x = osc('sawtooth', 60, t); x.frequency.exponentialRampToValueAtTime(420, t + dur); const xg = a.createGain(); xg.gain.setValueAtTime(0.0001, t); xg.gain.exponentialRampToValueAtTime(0.18 * vol, t + dur); xg.gain.linearRampToValueAtTime(0, t + dur + 0.05); const lp = a.createBiquadFilter(); lp.frequency.value = 1500; x.connect(lp).connect(xg).connect(ch.fx); x.start(t); x.stop(t + dur + 0.1); },
    // impact « braam » + souffle de l'explosion
    impact(t, vol = 1) {
      for (const [f, det] of [[hz('D1'), 0], [hz('D2'), -8], [hz('D2'), 9], [hz('A2'), 4], [hz('F2'), -3]]) { const x = osc('sawtooth', f, t, det), g = a.createGain(), lp = a.createBiquadFilter(); lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(140, t + 3); g.gain.setValueAtTime(0.3 * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5); x.connect(lp).connect(g).connect(ch.fx); x.start(t); x.stop(t + 4.6); }
      const s = osc('sine', 90, t), sg = a.createGain(); s.frequency.exponentialRampToValueAtTime(28, t + 2.5); sg.gain.setValueAtTime(1.1 * vol, t); sg.gain.exponentialRampToValueAtTime(0.0001, t + 3.5); s.connect(sg).connect(ch.sub); s.start(t); s.stop(t + 3.6);
      const n = noise(a), lp = a.createBiquadFilter(), g = a.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(90, t + 4); g.gain.setValueAtTime(0.9 * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 5); n.connect(lp).connect(g).connect(ch.fx); n.start(t); n.stop(t + 5.1);
    },
    tinnitus(t, dur = 5, vol = 1) { const x = osc('sine', 7200, t), g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06 * vol, t + 0.2); g.gain.setValueAtTime(0.06 * vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); x.connect(g).connect(ch.fx); x.start(t); x.stop(t + dur + 0.1);
      const r = noise(a), lp = a.createBiquadFilter(), rg = a.createGain(); lp.type = 'lowpass'; lp.frequency.value = 120; rg.gain.setValueAtTime(0.0001, t); rg.gain.linearRampToValueAtTime(0.5 * vol, t + 1); rg.gain.exponentialRampToValueAtTime(0.0001, t + dur); r.connect(lp).connect(rg).connect(ch.fx); r.start(t); r.stop(t + dur + 0.1); },
    heartbeat(t, vol = 1) { for (const [dt, v] of [[0, 1], [0.24, 0.7]]) { const x = osc('sine', 62, t + dt), g = a.createGain(), lp = a.createBiquadFilter(); lp.frequency.value = 160; x.frequency.exponentialRampToValueAtTime(38, t + dt + 0.15); g.gain.setValueAtTime(0.0001, t + dt); g.gain.linearRampToValueAtTime(v * vol, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.3); x.connect(lp).connect(g).connect(ch.sub); x.start(t + dt); x.stop(t + dt + 0.35); } },
    static(t, dur = 1.5, vol = 1) { const n = noise(a), bp = a.createBiquadFilter(), g = a.createGain(), am = a.createOscillator(), ag = a.createGain(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7; am.frequency.value = 9; ag.gain.value = 0.12 * vol; am.connect(ag).connect(g.gain); g.gain.setValueAtTime(0.18 * vol, t); g.gain.setValueAtTime(0.18 * vol, t + dur - 0.05); g.gain.linearRampToValueAtTime(0, t + dur); n.connect(bp).connect(g).connect(ch.fx); n.start(t); n.stop(t + dur + 0.05); am.start(t); am.stop(t + dur + 0.05); },
    siren(t, dur = 6, vol = 1) { const x = osc('sawtooth', 520, t), lfo = osc('sine', 0.35, t), lg = a.createGain(), g = a.createGain(), lp = a.createBiquadFilter(); lg.gain.value = 160; lfo.connect(lg).connect(x.frequency); lp.frequency.value = 1400; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07 * vol, t + 1.2); g.gain.setValueAtTime(0.07 * vol, t + dur - 1.5); g.gain.linearRampToValueAtTime(0, t + dur); x.connect(lp).connect(g).connect(ch.fx); x.start(t); lfo.start(t); x.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1); },
    whoosh(t, vol = 1) { const n = noise(a), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3000, t + 0.35); bp.frequency.exponentialRampToValueAtTime(400, t + 0.8); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35 * vol, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85); n.connect(bp).connect(g).connect(ch.fx); n.start(t); n.stop(t + 0.9); },
    clang(t, vol = 1) { for (const [f, d] of [[110, 3], [287, 2.2], [463, 1.8], [741, 1.2], [1182, 0.8], [1630, 0.6]]) { const x = osc('sine', f, t), g = a.createGain(); g.gain.setValueAtTime(0.16 * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); x.connect(g).connect(ch.fx); x.start(t); x.stop(t + d + 0.05); } F.impact(t, 0.45 * vol); },
    creak(t, dur = 1.8, vol = 1) { const x = osc('sawtooth', 70, t), g = a.createGain(), bp = a.createBiquadFilter(), am = osc('square', 23, t), ag = a.createGain(); x.frequency.linearRampToValueAtTime(52, t + dur); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 5; ag.gain.value = 0.1 * vol; am.connect(ag).connect(g.gain); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.14 * vol, t + 0.4); g.gain.linearRampToValueAtTime(0, t + dur); x.connect(bp).connect(g).connect(ch.fx); x.start(t); am.start(t); x.stop(t + dur + 0.05); am.stop(t + dur + 0.05); },
    click(t, vol = 1) { const n = noise(a), hp = a.createBiquadFilter(), g = a.createGain(); hp.type = 'highpass'; hp.frequency.value = 1500; g.gain.setValueAtTime(0.5 * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); n.connect(hp).connect(g).connect(ch.fx); n.start(t); n.stop(t + 0.05); const x = osc('sine', 160, t), xg = a.createGain(); xg.gain.setValueAtTime(0.3 * vol, t); xg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); x.connect(xg).connect(ch.fx); x.start(t); x.stop(t + 0.1); },
    bark(t, vol = 1) { for (const dt of [0, 0.32]) { const x = osc('sawtooth', 380, t + dt), g = a.createGain(), bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2; x.frequency.exponentialRampToValueAtTime(240, t + dt + 0.12); g.gain.setValueAtTime(0.0001, t + dt); g.gain.linearRampToValueAtTime(0.25 * vol, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.16); x.connect(bp).connect(g).connect(ch.fx); x.start(t + dt); x.stop(t + dt + 0.2); } },
    glass(t, vol = 1) { for (let i = 0; i < 14; i++) { const tt = t + Math.random() * 0.6, x = osc('sine', 2500 + Math.random() * 4000, tt), g = a.createGain(); g.gain.setValueAtTime(0.06 * vol, tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.25 + Math.random() * 0.4); x.connect(g).connect(ch.fx); x.start(tt); x.stop(tt + 0.7); } },
    flicker(t, vol = 1) { for (let i = 0; i < 6; i++) { const tt = t + i * 0.07 + Math.random() * 0.03, n = noise(a), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.frequency.value = 120; bp.Q.value = 8; g.gain.setValueAtTime(0.4 * vol, tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.05); n.connect(bp).connect(g).connect(ch.fx); n.start(tt); n.stop(tt + 0.06); } },
  };
  return { I, F, ch };
}

// ── Écriture : aides ──
// arpège sur une mesure de 16 doubles-croches à partir d'un motif d'indices dans l'accord
function arpBar(I, t, q, chord, pattern, cut, vol = 1, res = 6) { for (let k = 0; k < 16; k++) { const n = pattern[k % pattern.length]; if (n === null) continue; I.arp(t + (k * q) / 4, chord[n], q / 4, typeof cut === 'function' ? cut(k) : cut, vol, res); } }
function pulse(I, t, q, root, cut, n = 8, vol = 1, oct = false) { for (let k = 0; k < n; k++) I.bass(t + (k * 4 * q) / n, oct && k % 2 ? up(root, 12) : root, (4 * q) / n, cut, vol); }
function beat(I, t, q, kind, vol = 1) {
  for (let k = 0; k < 16; k++) {
    const s = t + (k * q) / 4;
    if (kind === 'four' || kind === 'drive') { if (k % 4 === 0) I.kick(s, vol); if (k === 4 || k === 12) I.snare(s, vol * 0.9); if (k % 2 === 0) I.hat(s, vol * (k % 4 ? 0.6 : 0.35)); if (kind === 'drive' && k % 2) I.hat(s, vol * 0.3); }
    else if (kind === 'half') { if (k === 0 || k === 10) I.kick(s, vol); if (k === 8) I.snare(s, vol); if (k % 4 === 2) I.hat(s, vol * 0.4); }
    else if (kind === 'pulse') { if (k % 4 === 0) I.kick(s, vol * 0.8); }
  }
}

// Accords (voicings) — tonalité principale : ré mineur
const CH = {
  Dm9: ['D3', 'A3', 'E4', 'F4', 'A4', 'C5'], Bbmaj7: ['Bb2', 'F3', 'A3', 'D4', 'F4', 'A4'], Gm9: ['G2', 'D3', 'A3', 'Bb3', 'D4', 'F4'],
  Asus: ['A2', 'E3', 'A3', 'D4', 'E4', 'A4'], A: ['A2', 'E3', 'A3', 'C#4', 'E4', 'A4'], F: ['F2', 'C3', 'A3', 'C4', 'F4', 'A4'], C: ['C3', 'G3', 'C4', 'E4', 'G4', 'C5'],
  Ebmaj7: ['Eb3', 'Bb3', 'D4', 'G4', 'Bb4', 'D5'], Fmaj7: ['F2', 'C3', 'E3', 'A3', 'C4', 'E4'], Am: ['A2', 'E3', 'A3', 'C4', 'E4', 'A4'], Cadd9: ['C3', 'G3', 'D4', 'E4', 'G4', 'D5'], G: ['G2', 'D3', 'G3', 'B3', 'D4', 'G4'], Em: ['E2', 'B2', 'E3', 'G3', 'B3', 'E4'],
};
const PAD = (c) => c.slice(1, 5);
const P1 = [0, 1, 2, 3, 4, 3, 2, 1], P2 = [0, 2, 1, 3, 2, 4, 3, 5], P3 = [0, 1, 2, 4, 5, 4, 2, 1];

// ── Les morceaux ──
// Chaque morceau : bpm, nombre de mesures, mesure(i, t, q, I, F) qui programme la mesure i à l'instant t (q = noire).
export const TRACKS = {
  // Ouverture : 96 s, calée avec la cinématique (repères en secondes dans CUES).
  ouverture: {
    bpm: 100, bars: 40, loop: false,
    bar(i, t, q, I, F) {
      const prog = ['Dm9', 'Dm9', 'Bbmaj7', 'Bbmaj7', 'Gm9', 'Gm9', 'Asus', 'A'];
      const c = CH[prog[i % 8]], b = 4 * q;
      // Acte 1 — le réveillon (mesures 0-7) : nappe, célesta, arpège qui s'éveille
      if (i < 8) {
        if (i % 2 === 0) I.pad(t, PAD(c), b * 2, { cut0: 300, cut1: 1100, warm: true, vol: 0.9 });
        const bells = [['A5', 'F5'], ['E5', 'D5'], ['F5', 'D5'], ['C5', 'A4'], ['D5', 'Bb4'], ['A4', 'G4'], ['E5', 'C#5'], ['E5', 'A4']][i];
        I.bell(t, bells[0], 2.5, 0.8); I.bell(t + b / 2, bells[1], 2.5, 0.6);
        if (i >= 4) arpBar(I, t, q, c, P1, 500 + (i - 4) * 120, 0.55);
      }
      // Acte 2 — le signal (8-15) : basse pulsée, filtre qui s'ouvre, dissonance, montée
      else if (i < 16) {
        const k = i - 8;
        if (k % 2 === 0) I.pad(t, PAD(c), b * 2, { cut0: 400, cut1: 1600 + k * 150 });
        arpBar(I, t, q, c, P2, 800 + k * 260, 0.8, 7);
        pulse(I, t, q, c[0], 300 + k * 30, 8, 0.8);
        if (k >= 4) beat(I, t, q, 'pulse', 0.6);
        if (k === 6) F.riser(t, b * 2, 1);
        if (k >= 6) I.pad(t, [up(c[1], 1)], b, { cut0: 600, cut1: 2200, vol: 0.4 }); // grincement d'un demi-ton
      }
      // 16-18 : l'explosion, le ralenti, le sifflement (silence musical)
      else if (i < 19) {
        if (i === 16) { F.impact(t, 1.1); F.tinnitus(t + 0.2, 6.5, 1); I.drone(t + 1.5, 'D2', 5, 0.6); }
      }
      // Acte 3 — la fuite (19-26) : tout le groupe, batterie, sirène
      else if (i < 27) {
        const k = i - 19, cc = CH[['Dm9', 'Bbmaj7', 'Gm9', 'A', 'Dm9', 'Bbmaj7', 'Gm9', 'A'][k]];
        if (k === 0) { F.siren(t, b * 8, 1); I.tom(t - q, 'D2', 1); I.tom(t - q / 2, 'A1', 1); }
        I.pad(t, PAD(cc), b, { cut0: 900, cut1: 2600, att: 0.05, rel: 1 });
        arpBar(I, t, q, cc, P3, 2400, 0.85, 5);
        pulse(I, t, q, cc[0], 520, 16, 0.85, true);
        beat(I, t, q, k < 7 ? 'drive' : 'half', 1);
        const mel = [['D5', 3], ['F5', 1], ['E5', 2], ['D5', 2], ['C5', 3], ['A4', 1], ['E5', 4], ['D5', 3], ['F5', 1], ['G5', 2], ['A5', 2], ['Bb5', 2], ['A5', 2], ['A5', 4]];
        if (k >= 2) { const m = MEL(mel, k - 2); for (const [n, at, d] of m) I.lead(t + at * q, n, d * q, { vol: 0.9 }); }
      }
      // Acte 4 — la descente (27-33) : bourdon, battements de cœur, porte, noir, lampe torche
      else if (i < 34) {
        const k = i - 27;
        if (k === 0) I.drone(t, 'D2', b * 4, 0.9);
        if (k !== 4) { F.heartbeat(t, k >= 5 ? 0.6 : 0.9); F.heartbeat(t + 2 * q, k >= 5 ? 0.6 : 0.9); }
        if (k === 1) F.creak(t + q, 2.4);
        if (k === 3) F.clang(t, 1.2);
        if (k === 5) { F.click(t - b + 1.6, 1); I.pad(t, ['D3', 'A3', 'E4'], b * 2, { cut0: 200, cut1: 700, att: 2, rel: 2, vol: 0.5, warm: true }); }
        if (k === 6) F.riser(t + 2 * q, 2 * q, 0.6);
      }
      // Acte 5 — le titre (34-39) : accord-impact, thème complet, dédicace, fin
      else {
        const k = i - 34, cc = CH[['Dm9', 'Bbmaj7', 'Gm9', 'A', 'Dm9', 'Dm9'][k]];
        if (k === 0) { F.impact(t, 0.7); I.kick(t, 1.2); }
        I.pad(t, PAD(cc), b * (k === 5 ? 3 : 1), { cut0: 700, cut1: 2800, att: k ? 0.4 : 0.02, rel: k === 5 ? 5 : 1.5, vol: 1.1 });
        if (k < 5) { arpBar(I, t, q, cc, P2, 1900, 0.75); pulse(I, t, q, cc[0], 450, 8, 0.8); beat(I, t, q, k === 4 ? 'half' : 'four', 0.85); }
        const mel = [[['A4', 0, 3], ['D5', 3, 1]], [['F5', 0, 2], ['E5', 2, 2]], [['D5', 0, 2], ['Bb4', 2, 2]], [['C#5', 0, 4]], [['D5', 0, 4]]][k];
        if (mel) for (const [n, at, d] of mel) I.lead(t + at * q, n, d * q, { vol: 1 });
        if (k === 5) { I.bell(t, 'D5', 4, 0.8); I.bell(t + q, 'A5', 4, 0.5); I.bell(t + 2 * q, 'F5', 5, 0.5); }
      }
    },
  },
  // Thème du titre : le motif de l'ouverture, en boucle, sans batterie (16 mesures)
  titre: {
    bpm: 100, bars: 16, loop: true,
    bar(i, t, q, I, F) {
      const prog = ['Dm9', 'Dm9', 'Bbmaj7', 'Bbmaj7', 'Gm9', 'Gm9', 'Asus', 'A'];
      const c = CH[prog[i % 8]], b = 4 * q, half = i >= 8;
      if (i % 2 === 0) I.pad(t, PAD(c), b * 2, { cut0: 350, cut1: half ? 2000 : 1300, warm: true });
      arpBar(I, t, q, c, half ? P2 : P1, (k) => (half ? 1300 : 700) + 300 * Math.sin((i * 16 + k) / 20), 0.7);
      pulse(I, t, q, c[0], half ? 420 : 320, 8, 0.6);
      if (half) for (const [n, at, d] of MEL([['A4', 4], ['F5', 2], ['E5', 2], ['D5', 4], ['C5', 2], ['A4', 2], ['Bb4', 4], ['D5', 2], ['F5', 2], ['E5', 6], ['C#5', 2], ['D5', 4], ['A4', 4]], i - 8)) I.lead(t + at * q, n, d * q, { vol: 0.7, att: 0.15 });
      if (i % 4 === 0) I.bell(t, c[4], 3, 0.35);
    },
  },
  // Vie au bunker : calme, mélancolique, légèrement inquiétant (16 mesures, lent)
  bunker: {
    bpm: 72, bars: 16, loop: true,
    bar(i, t, q, I, F) {
      const prog = ['Fmaj7', 'Fmaj7', 'Am', 'Am', 'Cadd9', 'Cadd9', 'G', 'Em'];
      const c = CH[prog[i % 8]], b = 4 * q;
      if (i % 2 === 0) I.pad(t, PAD(c), b * 2, { cut0: 260, cut1: 900, warm: true, att: 2, rel: 3, vol: 0.9 });
      for (let k = 0; k < 8; k++) if ((k + i) % 3 !== 2) I.arp(t + (k * q) / 2, c[[0, 2, 3, 4, 3, 2, 4, 5][k]], q / 2, 650, 0.45, 4);
      I.bass(t, c[0], b * 0.9, 220, 0.5);
      const bell = [['E5', 'C5'], null, ['A4'], ['C5', 'B4'], ['G4'], null, ['D5', 'B4'], ['E5']][i % 8];
      if (bell && i >= 4) bell.forEach((n, j) => I.bell(t + j * 2 * q, n, 3, 0.45));
    },
  },
  // Crise : pulsation de basse, cœur qui bat, nappe dissonante (8 mesures)
  tension: {
    bpm: 112, bars: 8, loop: true,
    bar(i, t, q, I, F) {
      const roots = ['D2', 'D2', 'Eb2', 'D2', 'D2', 'D2', 'Bb1', 'A1'], b = 4 * q;
      pulse(I, t, q, roots[i], 380 + (i % 4) * 60, 16, 0.75);
      F.heartbeat(t, 0.8); F.heartbeat(t + 2 * q, 0.8);
      if (i % 2 === 0) I.pad(t, ['D4', 'Eb4', 'A4'], b * 2, { cut0: 500, cut1: 1800, vol: 0.7 });
      for (let k = 0; k < 16; k += 2) I.arp(t + (k * q) / 4, ['D5', 'A4', 'Eb5', 'A4'][(k / 2) % 4], q / 4, 1500, 0.4, 8);
      if (i % 4 === 3) F.riser(t + 2 * q, 2 * q, 0.5);
    },
  },
  // Nuit (passage d'un jour à l'autre) : courte phrase, sans boucle
  nuit: {
    bpm: 80, bars: 2, loop: false,
    bar(i, t, q, I) {
      if (i === 0) { I.pad(t, ['F3', 'A3', 'C4', 'E4'], 4 * q, { cut0: 300, cut1: 900, warm: true, att: 0.8 }); I.bell(t, 'E5', 3, 0.5); I.bell(t + q, 'C5', 3, 0.4); I.bell(t + 2 * q, 'A4', 3, 0.4); }
      else { I.pad(t, ['G3', 'B3', 'D4', 'G4'], 4 * q, { cut0: 500, cut1: 2000, warm: true, att: 0.3, rel: 3 }); I.bell(t, 'D5', 3, 0.5); I.bell(t + q / 2, 'G5', 3, 0.5); I.arp(t + q, 'B4', q, 1800, 0.4); I.arp(t + 1.5 * q, 'D5', q, 1800, 0.4); }
    },
  },
  victoire: {
    bpm: 108, bars: 8, loop: true,
    bar(i, t, q, I, F) {
      const prog = ['F', 'C', 'Dm9', 'Bbmaj7'];
      const c = CH[prog[i % 4]], b = 4 * q;
      I.pad(t, PAD(c), b, { cut0: 900, cut1: 3200, att: 0.1, rel: 1.2 });
      arpBar(I, t, q, c, P3, 2200, 0.7);
      pulse(I, t, q, c[0], 600, 8, 0.75, true);
      beat(I, t, q, 'four', 0.8);
      const mel = [[['A4', 0, 2], ['C5', 2, 2]], [['G4', 0, 3], ['E4', 3, 1]], [['F4', 0, 2], ['A4', 2, 2]], [['D5', 0, 4]], [['C5', 0, 2], ['F5', 2, 2]], [['E5', 0, 3], ['C5', 3, 1]], [['D5', 0, 2], ['F5', 2, 2]], [['F5', 0, 4]]][i];
      for (const [n, at, d] of mel) I.lead(t + at * q, n, d * q, { vol: 0.8 });
    },
  },
  defaite: {
    bpm: 64, bars: 8, loop: true,
    bar(i, t, q, I) {
      const prog = ['Dm9', 'Bbmaj7', 'Gm9', 'Asus'];
      const c = CH[prog[i % 4]], b = 4 * q;
      I.pad(t, PAD(c), b, { cut0: 250, cut1: 800, warm: true, att: 2, rel: 3.5, vol: 0.9 });
      I.bass(t, c[0], b, 180, 0.4);
      const m = [['F5', 'E5'], ['D5', 'C5'], ['Bb4', 'A4'], ['G4', 'E4'], ['F5', 'D5'], ['C5', 'A4'], ['Bb4', 'D5'], ['C#5', 'A4']][i];
      I.bell(t, m[0], 3.5, 0.45); I.bell(t + 2 * q, m[1], 3.5, 0.35);
    },
  },
};
// mélodie en continu découpée par mesures : liste [note, durée en noires] → notes de la mesure k : [note, début, durée]
function MEL(list, k) { const out = []; let pos = 0; for (const [n, d] of list) { const bar = Math.floor(pos / 4); if (bar === k) out.push([n, pos - bar * 4, d]); pos += d; } return out; }

// Repères de l'ouverture (en secondes depuis le début) — utilisés par la cinématique
const BAR = (60 / 100) * 4;
export const CUES = { act2: 8 * BAR, blast: 16 * BAR, run: 19 * BAR, stairs: 23 * BAR, descent: 27 * BAR, creak: 28 * BAR + 0.6, clang: 30 * BAR, dark: 31 * BAR, torch: 32 * BAR - 0.8, title: 34 * BAR, dedication: 36 * BAR, end: 40 * BAR, bar: BAR };

// ── Lecteur ──
// Chaque morceau a son propre bus (fondu enchaîné propre entre deux morceaux).
export class Score {
  constructor(a) { this.a = a; this.cur = null; this.vol = 0.8; this.fxBus = null; }
  setVolume(v) { this.vol = v; if (this.cur) this.cur.B.out.gain.setTargetAtTime(v, this.a.currentTime, 0.2); if (this.fxBus) this.fxBus.B.out.gain.setTargetAtTime(v, this.a.currentTime, 0.2); }
  // bruitages hors musique (cinématiques) : bus permanent
  get F() { if (!this.fxBus) { const B = new Bus(this.a); const k = makeInstruments(B); B.out.gain.value = this.vol; this.fxBus = { B, ...k }; } return this.fxBus.F; }
  get I() { this.F; return this.fxBus.I; }
  play(name, o = {}) {
    const tr = TRACKS[name]; if (!tr) return false;
    this.stop(o.fade ?? 1.2);
    const a = this.a, q = 60 / tr.bpm, b = 4 * q;
    const B = new Bus(a), K = makeInstruments(B);
    B.setTempo(tr.bpm); B.out.gain.setValueAtTime(0.0001, a.currentTime); B.out.gain.setTargetAtTime(this.vol, a.currentTime, o.fadeIn ?? 0.05);
    const t0 = a.currentTime + 0.12;
    const st = { name, tr, t0, next: 0, timer: 0, done: false, B };
    const tick = () => {
      if (st.done) return;
      const horizon = a.currentTime + 0.5;
      while (t0 + st.next * b < horizon) {
        if (st.next >= tr.bars && !tr.loop) { st.done = true; break; }
        const i = st.next % tr.bars;
        try { tr.bar(i, t0 + st.next * b, q, K.I, K.F); } catch (e) { console.error(e); }
        st.next++;
      }
    };
    st.timer = setInterval(tick, 90);
    tick();
    this.cur = st;
    return true;
  }
  stop(fade = 1) {
    const st = this.cur; if (!st) return;
    st.done = true; clearInterval(st.timer); this.cur = null;
    const g = st.B.out.gain, now = this.a.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => { try { st.B.out.disconnect(); } catch {} }, (fade + 6) * 1000);
  }
  // position dans le morceau courant (s) — pour caler l'image sur le son
  pos() { return this.cur ? this.a.currentTime - this.cur.t0 : -1; }
  get playing() { return this.cur ? this.cur.name : null; }
}

// Rendu hors temps réel (page d'essai : écoute, export WAV, mesure des niveaux)
export async function renderOffline(name, seconds, sr = 44100) {
  const tr = TRACKS[name];
  const a = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr);
  const B = new Bus(a), K = makeInstruments(B), q = 60 / tr.bpm, b = 4 * q;
  B.setTempo(tr.bpm); B.out.gain.value = 0.8;
  for (let n = 0; n * b < seconds; n++) { if (n >= tr.bars && !tr.loop) break; tr.bar(n % tr.bars, 0.05 + n * b, q, K.I, K.F); }
  return a.startRendering();
}
export function toWav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const d = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, Math.max(-1, Math.min(1, d[c][i])) * 32767, true);
  return new Blob([out], { type: 'audio/wav' });
}
