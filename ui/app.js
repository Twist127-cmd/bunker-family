// Application BUNKER FAMILY : machine à écrans pilotée par 4 boutons, rendu 240×280.
// Portable : ne dépend que de gfx/font/backgrounds + moteur core. La plateforme fournit
// stockage, sons et horloge.
import { Game, RES, RES_LABEL, STATS, MAX_DAYS } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { actionNeedsTarget } from '../core/actions.js';
import { BTN } from './input.js';
import { W, H, COL, RES_COL, Framebuffer, PortraitBank, icon } from './gfx.js';
import { wrap, measure } from './font.js';
import { drawBackground } from './backgrounds.js';
import { normalizeExpr } from '../core/expressions.js';

export const STAT_LABEL = { bricolage: 'Bricolage', intelligence: 'Intelligence', social: 'Social', physique: 'Physique', chance: 'Chance', sang_froid: 'Sang-froid' };
export const STAT_SHORT = { bricolage: 'BRI', intelligence: 'INT', social: 'SOC', physique: 'PHY', chance: 'CHA', sang_froid: 'S-F' };
export const ITEM_LABEL = { cafe: 'Café', chocolat: 'Chocolat', piles: 'Piles', medicaments: 'Médicaments', pieces: 'Pièces détachées', bibelot: 'Bibelot chat', dictaphone: 'Dictaphone', cle_rouillee: 'Clé « P.I. »', fauteuil: 'Fauteuil', trophee: 'Trophée de pétanque', nain_jardin: 'Nain de jardin', reserve_secrete: 'Réserve secrète', buche: 'Bûche de Noël', page_carnet: 'Page du carnet', cables: 'Câbles' };
const LINK_LABEL = { partenaire: 'partenaire', enfant: 'enfant', parent: 'parent', fratrie: 'fratrie', maitre: 'maître' };
export const ST_LABEL = { present: 'Dans le bunker', invite: 'Invité', cache: '???', dehors: '???', parti: 'Reparti', chasse: 'Chassé', hostile: 'Hostile !' };
export const SPEEDS = [{ n: 'Lente', v: 30 }, { n: 'Normale', v: 60 }, { n: 'Rapide', v: 120 }, { n: 'Instantanée', v: 99999 }];
const BOX_Y = 131, BOX_H = H - BOX_Y, TXT_X = 8, TXT_W = W - 16, LINE = 11;

export function dateLabel(day) { // jour d'histoire
  const d = 24 + day; // on entre dans le bunker le 24 décembre au soir : jour 1 = 25 déc.
  return d <= 31 ? `${d} déc.` : `${d - 31} janv.`;
}

export class App {
  constructor(rawContent, portraitData, platform) {
    this.C = compileContent(rawContent);
    this.raw = rawContent;
    this.P = new PortraitBank(portraitData);
    this.pf = platform;
    this.fb = new Framebuffer();
    this.game = new Game(this.C);
    this.fam = this.game.family; // indices des survivants jouables
    this.ext = this.game.extras;
    // destinataire du cadeau : paramètre de la plateforme (web : ?pour=) sinon data/config/cadeau.json
    const gid = platform.gift || this.C.cadeau.destinataire;
    this.giftIdx = gid ? this.fam.findIndex((i) => this.C.characters[i].id === gid) : -1;
    this.t = 0;
    this.meta = this.loadMeta();
    this.stack = [];
    this.go('title');
  }

  // ───── persistance ─────
  loadMeta() {
    // recent : résumé des dernières parties terminées (intrigues, scènes), pour varier les suivantes
    const d = { introSeen: false, endings: {}, secrets: {}, speed: 1, volume: 2, music: true, voices: true, runs: 0, recent: [] };
    let m;
    try { m = { ...d, ...JSON.parse(this.pf.load('bf_meta') || '{}') }; } catch { return d; }
    // fins / secrets retirés du jeu depuis : on les oublie pour garder des compteurs justes
    const keep = (o, ok) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => ok[k]));
    m.endings = keep(m.endings, this.C.endingsById); m.secrets = keep(m.secrets, this.C.secretsById);
    return m;
  }
  saveMeta() { try { this.pf.save('bf_meta', JSON.stringify(this.meta)); } catch {} }
  hasSave() { try { return !!this.pf.load('bf_save'); } catch { return false; } }
  autosave() {
    const s = this.game.state;
    if (!s || s.phase === 'ended') return;
    try { this.pf.save('bf_save', this.game.save()); } catch {}
    for (const k in s.secrets) this.meta.secrets[k] = 1;
    this.saveMeta();
  }
  sfx(id) { if (this.pf.sfx) this.pf.sfx(id, this.meta.volume); }
  flushAudio() { for (const id of this.game.audio.splice(0)) this.sfx(id); }

  // ───── navigation ─────
  go(name, args = {}, push = false) {
    if (push) this.stack.push({ name: this.screen, sc: this.sc });
    this.screen = name;
    this.sc = { sel: 0, page: 0, shown: 0, t0: this.t, ...args };
    const enter = this['enter_' + name];
    if (enter) enter.call(this);
    this.updateMusic();
  }
  // Musique selon l'écran : titre, vie au bunker, tension (crise), victoire / défaite
  musicFor() {
    const n = this.screen, s = this.game.state;
    if (['title', 'intro', 'gallery', 'sheet', 'confirmhero', 'mission', 'secrets', 'message'].includes(n) && !(s && s.phase && s.phase !== 'ended' && this.stack.length)) return 'titre';
    if (n === 'ending') return s && s.ending && s.ending.defeat ? 'defaite' : 'victoire';
    if (!s || !s.res) return 'titre';
    const crisis = Object.keys(this.C.balance.crisis).some((r) => s.res[r] <= this.C.balance.crisis[r]);
    return crisis ? 'tension' : 'bunker';
  }
  // lieu de la scène courante → ambiance sonore
  placeFor() {
    const sc = this.sc;
    switch (this.screen) {
      case 'event': return sc.view && sc.view.bg;
      case 'result': { const v = this.C.eventsById[this.game.state.lastResult?.ev || '']; return v ? v.bg : 'commune'; }
      case 'free': case 'freeres': case 'target': return 'commune';
      case 'daystart': return 'dortoir';
      default: return null;
    }
  }
  updateMusic() {
    const place = this.meta.music && this.meta.volume ? this.placeFor() : null;
    if (place !== this.curPlace) { this.curPlace = place; if (this.pf.ambience) this.pf.ambience(place ? this.C.ambiances[place] : null, this.meta.volume); }
    const tr = this.meta.music && this.meta.volume ? this.musicFor() : null;
    if (tr === this.curMusic) return;
    this.curMusic = tr;
    if (this.pf.music) this.pf.music(tr ? this.C.music[tr] : null, tr, this.meta.volume);
  }
  back() {
    const p = this.stack.pop();
    if (p) { this.screen = p.name; this.sc = p.sc; } else this.go('title');
    this.sfx('back');
  }

  input(ev) {
    const btn = ev.btn;
    if (ev.type === 'long' && btn === BTN.BACK) {
      if (['daystart', 'event', 'result', 'free', 'freeres', 'target'].includes(this.screen)) { this.sfx('select'); this.go('pause', {}, true); }
      return;
    }
    const type = ev.type === 'repeat' ? 'press' : ev.type;
    if (type !== 'press') return;
    const h = this['in_' + this.screen];
    if (h) h.call(this, btn);
  }

  tick(dt) {
    this.t += dt;
    const sc = this.sc;
    if (sc.typing) {
      const cps = SPEEDS[this.meta.speed].v;
      sc.shown = Math.min(sc.typing, sc.shown + (cps * dt) / 1000);
      if (sc.voiceWho >= 0 && this.meta.voices && this.pf.voice && cps < 1000) {
        const v = this.voiceOf(sc.voiceWho), k = Math.floor(sc.shown);
        if (k - sc.voiceLast >= (v.every || 3)) { sc.voiceLast = k; const ch = (sc.voiceText || '')[k] || ''; if (ch.trim()) this.pf.voice(v, this.meta.volume, k); }
      }
      if (sc.shown >= sc.typing) { sc.typing = 0; }
    }
  }

  // ───── utilitaires de texte ─────
  paginate(text, maxLines, width = TXT_W) {
    const lines = wrap(text, width);
    const pages = [];
    for (let i = 0; i < lines.length; i += maxLines) pages.push(lines.slice(i, i + maxLines));
    return pages.length ? pages : [['']];
  }
  startTyping(lines, who = -1, expr = null) {
    const n = lines.reduce((a, l) => a + l.length, 0);
    this.sc.shown = 0; this.sc.typing = n;
    this.sc.voiceWho = who; this.sc.voiceText = lines.join(' '); this.sc.voiceLast = 0;
    if (who >= 0 && expr) this.signature(who, expr);
  }
  voiceOf(who) { const id = this.C.characters[who] && this.C.characters[who].id; return { ...this.C.voices.default, ...((this.C.voices.voices || {})[id] || {}) }; }
  // son de signature d'un personnage pour une expression (rire de Nathalie, aboiement d'Abou…)
  signature(who, expr) {
    if (!this.meta.voices) return;
    const e = normalizeExpr(expr) || expr, v = this.voiceOf(who);
    const id = v.expr && v.expr[e];
    if (id) this.sfx(id);
  }
  drawTyped(fb, lines, x, y, color = COL.paper, max = Infinity) {
    let left = this.sc.typing ? Math.floor(this.sc.shown) : max;
    lines.forEach((l, i) => {
      const s = left >= l.length ? l : l.slice(0, Math.max(0, left));
      left -= l.length;
      fb.text(s, x, y + i * LINE, color);
    });
  }
  hint(fb, txt) { fb.fill(0, H - 11, W, 11, COL.ink); fb.textC(txt, W >> 1, H - 11, COL.grey); }
  blinkArrow(fb, x, y) { if ((this.t >> 8) & 1) fb.text('▼', x, y, COL.amber); }

  // ───── HUD + scène ─────
  drawHUD(fb) {
    const s = this.game.state;
    fb.fill(0, 0, W, 18, COL.steel0);
    fb.fill(0, 17, W, 1, COL.ink);
    fb.text(`J${s.day}/${this.game.len()}`, 3, 1, COL.amber);
    fb.text(dateLabel(this.game.storyDay()), 3, 9 - 1 + 1, COL.grey);
    let x = 47;
    for (const r of RES) {
      const v = s.res[r];
      const warn = v <= this.C.balance.crisis[r] && (this.t >> 8) & 1;
      icon(fb, r, x, 1, warn ? COL.red : RES_COL[r]);
      fb.text(String(v), x + 10, 1, warn ? COL.red : COL.white);
      fb.bar(x, 12, 36, 3, v, 100, warn ? COL.red : RES_COL[r]);
      x += 39;
    }
  }
  portraitAnim(id, expr, talking) {
    const t = this.t;
    const blink = (t % 3300) < 130;
    const talk = talking && ((t >> 7) & 1);
    let dx = 0, dy = 0;
    const e = normalizeExpr(expr) || 'neutre';
    if (e === 'furieux') dx = ((t >> 6) & 1) ? 1 : -1;
    else if (e === 'panique') { dx = ((t >> 5) % 3) - 1; }
    else if (e === 'hilare') dy = ((t >> 7) & 1) ? -1 : 0;
    else if (e === 'surpris') dy = (t - this.sc.t0) < 200 ? -3 : 0;
    else dy = ((t >> 9) & 1) ? 0 : 1;
    return { blink, talk, dx, dy };
  }
  drawPortraitCard(fb, idx, expr, x, y, scale = 2, talking = false) {
    const S = this.P.S * scale;
    fb.card(x - 3, y - 3, S + 6, S + 6);
    if (idx < 0) { fb.fill(x, y, S, S, COL.steel1); fb.textC('?', x + S / 2, y + S / 2 - 5, COL.grey, 2); return; }
    const id = this.C.characters[idx].id;
    const a = this.portraitAnim(id, expr, talking);
    fb.setClip(x, y, S, S);
    fb.fill(x, y, S, S, COL.brick0);
    this.P.draw(fb, id, expr, x + a.dx, y + a.dy, scale, { blink: a.blink, talk: a.talk });
    fb.noClip();
  }
  drawScene(fb, bg, speaker, expr, title, talking) {
    drawBackground(fb, bg, 0, 18, W, BOX_Y - 18, this.t);
    if (speaker >= 0) {
      this.drawPortraitCard(fb, speaker, expr, 6, 22, 2, talking);
      const c = this.C.characters[speaker];
      const px = 126, pw = W - px - 4;
      fb.fill(px, 24, pw, 13, COL.paper); fb.rect(px, 24, pw, 13, COL.ink);
      fb.textC(c.prenom_affiche, px + pw / 2, 26, COL.ink);
      const sn = wrap(c.surnom_satirique, pw - 4);
      fb.fill(px, 37, pw, sn.length * LINE + 3, COL.ink);
      sn.forEach((l, i) => fb.textC(l, px + pw / 2, 39 + i * LINE, COL.amber));
    }
    if (title) {
      const tw = Math.min(W - 8, measure(title) + 10);
      const tx = speaker >= 0 ? W - tw - 4 : (W - tw) >> 1;
      fb.fill(tx, BOX_Y - 15, tw, 13, COL.ink); fb.rect(tx, BOX_Y - 15, tw, 13, COL.frame);
      fb.textC(title, tx + tw / 2, BOX_Y - 13, COL.yellow);
    }
  }
  drawBox(fb) { fb.panel(0, BOX_Y, W, BOX_H, COL.steel0, false); fb.fill(2, BOX_Y + 2, W - 4, BOX_H - 4, COL.black); }
  deltaChips(fb, deltas, x, y, maxW = TXT_W) {
    const chips = [];
    for (const r of RES) if (deltas[r]) chips.push({ ic: r, t: (deltas[r] > 0 ? '+' : '') + deltas[r], c: deltas[r] > 0 ? COL.phos : COL.red });
    if (deltas.hp) chips.push({ ic: 'hp', t: (deltas.hp > 0 ? '+' : '') + deltas.hp, c: deltas.hp > 0 ? COL.phos : COL.red });
    for (const k in deltas) if (k.startsWith('rel:') && deltas[k]) chips.push({ txt: this.C.characters[+k.slice(4)].prenom_affiche, t: (deltas[k] > 0 ? '♥+' : '♥') + deltas[k], c: deltas[k] > 0 ? COL.phos : COL.red });
    for (const k in deltas) if (k.startsWith('item:') && deltas[k] > 0) chips.push({ txt: ITEM_LABEL[k.slice(5)] || k.slice(5), t: '+' + deltas[k], c: COL.amber });
    if (deltas.secret) chips.push({ txt: 'Secret', t: '★', c: COL.yellow });
    let cx = x, cy = y;
    for (const ch of chips) {
      const w = (ch.ic ? 10 : measure(ch.txt) + 3) + measure(ch.t) + 4;
      if (cx + w > x + maxW) { cx = x; cy += 11; }
      fb.fill(cx, cy, w, 10, COL.steel1);
      let tx = cx + 2;
      if (ch.ic) { icon(fb, ch.ic, cx + 1, cy + 1, RES_COL[ch.ic] || COL.red); tx += 9; }
      else { fb.text(ch.txt, tx, cy, COL.grey); tx += measure(ch.txt) + 3; }
      fb.text(ch.t, tx, cy, ch.c);
      cx += w + 3;
    }
    return cy + (chips.length ? 11 : 0);
  }

  render() {
    if ((this.t | 0) % 500 < 20) this.updateMusic();
    const fb = this.fb;
    fb.noClip();
    const d = this['draw_' + this.screen];
    if (d) d.call(this, fb); else fb.clear(COL.black);
    this.flushAudio();
    return fb;
  }

  // ═════════════ ÉCRAN TITRE ═════════════
  titleItems() {
    const it = [{ id: 'new', l: 'Nouvelle partie' }];
    if (this.hasSave()) it.unshift({ id: 'cont', l: 'Continuer' });
    it.push({ id: 'cast', l: `Les ${this.fam.length} survivants` }, { id: 'secrets', l: 'Secrets & fins' }, { id: 'options', l: 'Options' });
    return it;
  }
  draw_title(fb) {
    drawBackground(fb, 'commune', 0, 0, W, H, this.t);
    fb.dither(0, 0, W, H, COL.black, 0);
    // logo
    fb.textOutline('BUNKER', W / 2 - measure('BUNKER', 3) / 2, 22, COL.amber, COL.ink, 3);
    fb.textOutline('FAMILY', W / 2 - measure('FAMILY', 3) / 2, 52, COL.yellow, COL.ink, 3);
    if (this.giftIdx >= 0) {
      const who = this.C.characters[this.fam[this.giftIdx]].prenom_affiche;
      fb.plate(`POUR ${who.toUpperCase()}`, W / 2, 84, Math.min(W - 20, measure(`POUR ${who.toUpperCase()}`) + 20));
    } else fb.plate('SURVIE FAMILIALE', W / 2, 84, 120);
    const lines = wrap(this.giftIdx >= 0 && this.C.cadeau.message ? `${this.C.cadeau.message} « Survivre à la fin du monde, c'est facile. Survivre à sa famille, beaucoup moins. »` : '« Survivre à la fin du monde, c\'est facile. Survivre à sa famille, beaucoup moins. »', 200).slice(0, 3);
    lines.forEach((l, i) => fb.textC(l, W / 2, 102 + i * LINE, COL.sepia, 1, COL.ink));
    // défilé de portraits
    const ids = this.fam.map((i) => this.C.characters[i]);
    const k = (Math.floor(this.t / 1600) + Math.max(0, this.giftIdx)) % ids.length;
    for (let j = -1; j <= 1; j++) {
      const idx = (k + j + ids.length) % ids.length;
      const x = W / 2 - 28 + j * 64;
      fb.card(x - 3, 134, 62, 62);
      fb.fill(x, 137, 56, 56, COL.brick0);
      this.P.draw(fb, ids[idx].id, j === 0 ? 'hilare' : 'neutre', x, 137, 1, { dim: j !== 0 });
    }
    const items = this.titleItems();
    items.forEach((it, i) => {
      const y = 204 + i * 13, sel = i === this.sc.sel;
      if (sel) { fb.fill(40, y - 1, W - 80, 12, COL.frame2); fb.rect(40, y - 1, W - 80, 12, COL.frameHi); }
      fb.textC(it.l, W / 2, y, sel ? COL.yellow : COL.paper2);
    });
    this.hint(fb, '◀ ▶ choisir · VERT valider');
  }
  in_title(b) {
    const items = this.titleItems();
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + items.length - 1) % items.length; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % items.length; this.sfx('click'); }
    if (b === BTN.OK) {
      const id = items[this.sc.sel].id;
      this.sfx('confirm');
      if (id === 'new') this.go('intro');
      if (id === 'cont') this.continueGame();
      if (id === 'cast') this.go('gallery', { pick: false }, true);
      if (id === 'secrets') this.go('secrets', {}, true);
      if (id === 'options') this.go('options', {}, true);
    }
  }
  continueGame() {
    try { this.game.load(this.pf.load('bf_save')); } catch (e) {
      try { this.pf.save('bf_save', ''); } catch {} // sauvegarde inutilisable : on l'efface
      this.go('message', { text: 'Sauvegarde illisible : ' + e.message });
      return;
    }
    this.stack = [];
    this.route();
  }
  // Choisit l'écran correspondant à la phase du moteur
  route() {
    const s = this.game.state;
    switch (s.phase) {
      case 'day_start': { const b = this.game.startDay(); this.autosave(); this.go('daystart', { bilan: b }); break; }
      case 'event': this.go('event'); break;
      case 'result': this.go('result', { res: s.lastResult }); break;
      case 'free': this.go('free'); break;
      case 'free_result': this.go('freeres', { res: s.lastResult }); break;
      case 'ended': this.go('ending'); break;
    }
  }

  // ═════════════ INTRO ═════════════
  draw_intro(fb) {
    const p = this.C.intro[this.sc.page];
    drawBackground(fb, p.bg, 0, 0, W, H, this.t);
    fb.dither(0, 0, W, H, COL.black, 1);
    fb.fill(0, 150, W, 100, COL.black);
    fb.rect(4, 154, W - 8, 92, COL.frame2);
    if (p.time) { fb.fill(0, 128, W, 14, COL.ink); fb.textC(p.time.toUpperCase(), W / 2, 130, COL.amber); }
    const lines = wrap(p.text, W - 24);
    if (!this.sc.lines || this.sc.lp !== this.sc.page) { this.sc.lines = lines; this.sc.lp = this.sc.page; this.startTyping(lines); }
    const y0 = 200 - (lines.length * LINE) / 2;
    let left = this.sc.typing ? Math.floor(this.sc.shown) : 1e9;
    lines.forEach((l, i) => { const s = left >= l.length ? l : l.slice(0, Math.max(0, left)); left -= l.length; fb.textC(s, W / 2, y0 + i * LINE, COL.paper); });
    fb.textR(`${this.sc.page + 1}/${this.C.intro.length}`, W - 6, 236, COL.grey);
    this.hint(fb, this.meta.introSeen ? 'VERT suite · ROUGE passer' : 'VERT suite');
  }
  in_intro(b) {
    if (b === BTN.OK) {
      if (this.sc.typing) { this.sc.typing = 0; return; }
      this.sfx('click');
      if (this.sc.page < this.C.intro.length - 1) this.sc.page++;
      else { this.meta.introSeen = true; this.saveMeta(); this.go('gallery', { pick: true, sel: Math.max(0, this.giftIdx) }); }
    }
    if (b === BTN.BACK) {
      if (this.meta.introSeen) { this.go('gallery', { pick: true, sel: Math.max(0, this.giftIdx) }); this.sfx('back'); }
      else if (this.sc.page > 0) this.sc.page--;
    }
  }

  // ═════════════ GALERIE + FICHES ═════════════
  draw_gallery(fb) {
    const n = this.fam.length, i = this.fam[this.sc.sel], c = this.C.characters[i];
    fb.clear(COL.brick0);
    drawBackground(fb, 'commune', 0, 0, W, 150, this.t);
    fb.dither(0, 0, W, 150, COL.black, 0);
    fb.fill(0, 0, W, 14, COL.ink);
    fb.textC(this.sc.pick ? 'CHOISIS TON SURVIVANT' : `LES ${this.fam.length} SURVIVANTS`, W / 2, 2, COL.amber);
    fb.text('◀', 6, 70, COL.amber); fb.textR('▶', W - 6, 70, COL.amber);
    this.drawPortraitCard(fb, i, (this.t - this.sc.t0) < 1500 ? 'heureux' : 'neutre', W / 2 - 56, 20, 2, false);
    fb.plate(`${c.prenom_affiche} ${c.nom}`.trim(), W / 2, 136, Math.min(W - 10, measure(`${c.prenom_affiche} ${c.nom}`) + 16));
    const sn = wrap(c.surnom_satirique, W - 16);
    sn.forEach((l, k) => fb.textC(l, W / 2, 150 + k * LINE, COL.amber));
    let y = 152 + sn.length * LINE;
    STATS.forEach((st, k) => {
      const col = k % 2, row = k >> 1;
      const x = 10 + col * 116, yy = y + row * 12;
      fb.text(STAT_SHORT[st], x, yy, COL.grey);
      fb.bar(x + 22, yy + 2, 70, 6, c.statistiques[st], 10, st === 'chance' ? COL.yellow : COL.phos);
      fb.textR(String(c.statistiques[st]), x + 108, yy, COL.white);
    });
    y += 38;
    fb.text('★ ' + c.competence_speciale.nom, 8, y, COL.yellow);
    fb.text(`${this.sc.sel + 1}/${n}`, 8, y + 12, COL.grey);
    fb.textR('« ' + c.phrase_culte + ' »', W - 6, y + 12, COL.sepia);
    this.hint(fb, this.sc.pick ? '◀ ▶ défiler · VERT fiche' : '◀ ▶ défiler · VERT fiche · ROUGE retour');
  }
  in_gallery(b) {
    const n = this.fam.length;
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + n - 1) % n; this.sc.t0 = this.t; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % n; this.sc.t0 = this.t; this.sfx('click'); }
    if (b === BTN.OK) { this.sfx('confirm'); this.go('sheet', { idx: this.fam[this.sc.sel], pick: this.sc.pick }, true); }
    if (b === BTN.BACK) { if (this.sc.pick) { this.go('title'); this.sfx('back'); } else this.back(); }
  }
  sheetPages(c, idx) {
    const s = this.game.state;
    const pages = [];
    pages.push({ h: 'PORTRAIT', t: `${c.description}\n\n« ${c.phrase_culte} »` });
    pages.push({ h: 'POINTS + / POINTS −', t: c.points_forts.map((p) => '+ ' + p).join('\n') + '\n\n' + c.points_faibles.map((p) => '− ' + p).join('\n') });
    const sk = c.competence_speciale;
    pages.push({ h: '★ ' + sk.nom, t: sk.effets ? `${sk.description}\n\nEffet : ${sk.effets}\nRisque : ${sk.risque}\nRecharge : ${sk.recharge}` : sk.description });
    pages.push({ h: 'COMPORTEMENT AUTO', t: `${c.comportement_auto.description}${c.graine_intrigue ? '\n\nINTRIGUE : ' + c.graine_intrigue.description : ''}` });
    const liens = c.liens_familiaux.map((l) => {
      const o = this.C.characters.find((x) => x.id === l.id);
      return `${o ? o.prenom_affiche : l.id} : ${LINK_LABEL[l.type] || l.type}${l.certitude !== 'certaine' ? ' (à confirmer)' : ''}`;
    });
    const al = this.C.characters.find((x) => x.id === c.allie_naturel), rv = this.C.characters.find((x) => x.id === c.rival_potentiel);
    pages.push({ h: 'LIENS & MANIES', t: (liens.length ? liens.join('\n') : 'Liens à préciser') + `\n\nObjet : ${c.objet_indispensable}\nPeur : ${c.peur}\nManie : ${c.manie}${al ? '\nAllié naturel : ' + al.prenom_affiche : ''}${rv ? '\nRival : ' + rv.prenom_affiche : ''}` });
    if (s && s.phase && s.phase !== 'ended' && !this.sc.pick) {
      const st = s.chars[idx];
      const relTo = this.game.getRel(idx, s.hero), relFrom = this.game.getRel(s.hero, idx);
      const fe = c.genre === 'f' ? 'e' : ''; const status = [st.blesse ? 'blessé' + fe : '', st.malade ? 'malade' : '', st.away ? 'absent' + fe : ''].filter(Boolean).join(', ') || 'en forme';
      pages.push({ h: 'DANS CETTE PARTIE', t: `Santé : ${st.hp}/10   Humeur : ${st.mood}/10\nÉtat : ${status}\nSa confiance envers toi : ${relTo > 0 ? '+' : ''}${relTo}\nTa confiance envers ${c.prenom_affiche} : ${relFrom > 0 ? '+' : ''}${relFrom}${s.leader === idx ? '\n★ CHEF DU BUNKER' : ''}` });
    }
    return pages;
  }
  draw_sheet(fb) {
    const idx = this.sc.idx, c = this.C.characters[idx];
    const pages = this.sheetPages(c, idx);
    const p = pages[this.sc.page];
    fb.clear(COL.black);
    fb.fill(0, 0, W, 62, COL.brick1);
    this.drawPortraitCard(fb, idx, this.sc.page === 2 ? 'hilare' : 'neutre', 6, 4, 1);
    fb.text(`${c.prenom_affiche} ${c.nom}`.trim(), 70, 6, COL.white);
    const sn = wrap(c.surnom_satirique, W - 76);
    sn.slice(0, 2).forEach((l, k) => fb.text(l, 70, 18 + k * LINE, COL.amber));
    fb.text(STATS.map((s) => STAT_SHORT[s] + c.statistiques[s]).join(' '), 70, 44, COL.grey);
    fb.panel(0, 64, W, H - 75, COL.steel0, false);
    fb.textC(p.h, W / 2, 68, COL.yellow);
    const lines = wrap(p.t, W - 14);
    lines.slice(0, 16).forEach((l, k) => fb.text(l, 7, 82 + k * LINE, l.startsWith('+') ? COL.phos : l.startsWith('−') ? COL.red : COL.paper));
    fb.textR(`${this.sc.page + 1}/${pages.length}`, W - 6, H - 22, COL.grey);
    this.hint(fb, this.sc.pick ? '◀ ▶ pages · VERT incarner · ROUGE retour' : '◀ ▶ pages · ROUGE retour');
  }
  in_sheet(b) {
    const n = this.sheetPages(this.C.characters[this.sc.idx], this.sc.idx).length;
    if (b === BTN.LEFT) { this.sc.page = (this.sc.page + n - 1) % n; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.page = (this.sc.page + 1) % n; this.sfx('click'); }
    if (b === BTN.BACK) this.back();
    if (b === BTN.OK && this.sc.pick) { this.sfx('confirm'); this.go('confirmhero', { idx: this.sc.idx, seed: (Date.now() ^ (this.t * 7919)) >>> 0 }, true); }
  }
  draw_confirmhero(fb) {
    const c = this.C.characters[this.sc.idx];
    drawBackground(fb, 'sas', 0, 0, W, H, this.t);
    fb.dither(0, 0, W, H, COL.black, 0);
    this.drawPortraitCard(fb, this.sc.idx, 'hilare', W / 2 - 56, 26, 2);
    fb.plate(c.prenom_affiche.toUpperCase(), W / 2, 146, 120);
    fb.textC('Survivre dans ce bunker', W / 2, 164, COL.paper);
    fb.textC('avec toute la famille ?', W / 2, 175, COL.paper);
    fb.textC(`Difficulté : ${this.diffLabel()} (Options)`, W / 2, 190, COL.grey);
    const opts = ['Partie complète : 30 jours', 'Partie express : 12 jours', 'Changer de survivant'];
    opts.forEach((o, i) => {
      const y = 206 + i * 18, sel = i === this.sc.sel;
      fb.fill(30, y, W - 60, 15, sel ? COL.frame2 : COL.steel1); fb.rect(30, y, W - 60, 15, sel ? COL.frameHi : COL.ink);
      fb.textC(o, W / 2, y + 3, sel ? COL.yellow : COL.paper2);
    });
    this.hint(fb, '◀ ▶ choisir · VERT valider · ROUGE retour');
  }
  in_confirmhero(b) {
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + 2) % 3; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % 3; this.sfx('click'); }
    if (b === BTN.BACK) this.back();
    if (b === BTN.OK) {
      if (this.sc.sel === 2) { this.back(); return; }
      this.sfx('fanfare');
      this.game.newGame(this.C.characters[this.sc.idx].id, this.sc.seed, { len: this.sc.sel === 1 ? 12 : MAX_DAYS, difficulty: this.diffKey(), recent: this.meta.recent });
      this.meta.runs++; this.saveMeta();
      this.stack = [];
      this.go('mission', { page: 0 });
    }
  }

  // ═════════════ TA MISSION (avant le jour 1) ═════════════
  draw_mission(fb) {
    const s = this.game.state, hero = this.C.characters[s.hero];
    drawBackground(fb, 'sas', 0, 0, W, H, this.t);
    fb.dither(0, 0, W, H, COL.black, 0);
    fb.fill(0, 0, W, 16, COL.ink);
    fb.textC(this.sc.page === 0 ? 'TA MISSION' : 'COMMENT ON PERD', W / 2, 3, COL.amber);
    if (this.sc.page === 0) {
      this.drawPortraitCard(fb, s.hero, 'heureux', 8, 24, 1);
      fb.text(hero.prenom_affiche, 72, 26, COL.white);
      wrap('Survivre ' + this.game.len() + ' jours sous terre, avec toute ta famille.' + (this.game.len() < MAX_DAYS ? ' (Partie express : le temps passe plus vite !)' : ''), W - 80).forEach((l, i) => fb.text(l, 72, 40 + i * LINE, COL.yellow));
      let y = 92;
      fb.text('Garde ces 5 jauges au-dessus de zéro :', 8, y, COL.paper); y += 14;
      const desc = { food: 'Nourriture : on mange chaque jour', water: 'Eau : on boit chaque jour', energy: 'Énergie : le générateur', morale: 'Moral : la bonne humeur', security: 'Sécurité : la porte et les murs' };
      for (const r of RES) { icon(fb, r, 10, y + 1, RES_COL[r]); fb.text(desc[r], 22, y, COL.paper2); y += 12; }
      y += 4;
      wrap('Chaque jour : un événement à trancher, puis une action libre. Tes choix changent le bunker ET ce que les autres pensent de toi.', W - 16).forEach((l) => { fb.text(l, 8, y, COL.sepia); y += LINE; });
    } else {
      let y = 26;
      const lose = [
        ['food', 'Plus de nourriture 3 jours : il faut fuir, affamés.'],
        ['water', "Plus d'eau 2 jours : exode forcé."],
        ['morale', 'Moral à zéro : la famille se révolte contre toi.'],
        ['security', 'Sécurité à zéro : le bunker est perdu.'],
      ];
      for (const [r, t] of lose) { icon(fb, r, 8, y + 1, COL.red); wrap(t, W - 30).forEach((l, i) => fb.text(l, 22, y + i * LINE, COL.paper)); y += 26; }
      y += 4;
      fb.text('Tu peux aussi gagner AVANT le jour 30 :', 8, y, COL.phos); y += 13;
      wrap('un sauvetage par radio, une fuite par un tunnel… à toi de les découvrir.', W - 16).forEach((l) => { fb.text(l, 8, y, COL.paper2); y += LINE; });
      y += 8;
      wrap('Au bout de 30 jours, ta fin dépend de tout ce que tu as fait : il y en a ' + this.C.endings.length + '.', W - 16).forEach((l) => { fb.text(l, 8, y, COL.yellow); y += LINE; });
    }
    fb.textR(`${this.sc.page + 1}/2`, W - 6, H - 22, COL.grey);
    this.hint(fb, this.sc.page === 0 ? 'VERT suite' : 'VERT : commencer le jour 1');
  }
  in_mission(b) {
    if (b === BTN.BACK && this.sc.page > 0) { this.sc.page--; this.sfx('back'); return; }
    if (b !== BTN.OK) return;
    this.sfx('confirm');
    if (this.sc.page === 0) { this.sc.page = 1; return; }
    this.route();
  }

  // ═════════════ DÉBUT DE JOURNÉE ═════════════
  enter_daystart() {
    const b = this.sc.bilan;
    const steps = [{ kind: 'sum' }];
    for (const it of b.initiatives) steps.push({ kind: 'init', who: it.who, text: it.text, expr: it.expr });
    this.sc.steps = steps;
    this.sc.step = 0;
  }
  draw_daystart(fb) {
    const s = this.game.state, b = this.sc.bilan, st = this.sc.steps[this.sc.step];
    this.drawHUD(fb);
    if (st.kind === 'sum') {
      drawBackground(fb, 'dortoir', 0, 18, W, 112, this.t);
      fb.dither(0, 18, W, 112, COL.black, 0);
      fb.textOutline(`JOUR ${s.day}`, W / 2 - measure(`JOUR ${s.day}`, 3) / 2, 40, COL.amber, COL.ink, 3);
      fb.textC(`${dateLabel(this.game.storyDay()).toUpperCase()} — ${this.game.len() - s.day} jour(s) restant(s)`, W / 2, 72, COL.sepia, 1, COL.ink);
      if (s.leader >= 0) fb.textC(`Chef : ${this.game.name(s.leader)}`, W / 2, 88, COL.paper, 1, COL.ink);
      this.drawBox(fb);
      let y = BOX_Y + 6;
      fb.text('Bilan de la nuit :', TXT_X, y, COL.yellow); y += 12;
      y = this.deltaChips(fb, b.deltas, TXT_X, y) + 2;
      for (const n of b.notes.slice(0, 4)) { for (const l of wrap(n, TXT_W)) { fb.text(l, TXT_X, y, COL.paper); y += LINE; } }
      if (b.crises.length) {
        y += 2;
        const t = 'CRISE : ' + b.crises.map((r) => RES_LABEL[r]).join(', ') + ' !';
        for (const l of wrap(t, TXT_W)) { fb.text(l, TXT_X, y, (this.t >> 8) & 1 ? COL.red : COL.orange); y += LINE; }
      }
      if (s.day === 1) { for (const l of wrap('Un événement par jour, puis une action libre. Appui long ROUGE : pause, équipe, journal, sauvegarde.', TXT_W)) { fb.text(l, TXT_X, y + 4, COL.grey); y += LINE; } }
    } else {
      const c = st.who >= 0 ? this.C.characters[st.who] : null;
      this.drawScene(fb, st.who >= 0 ? 'commune' : 'couloir', st.who, st.expr, c ? 'Initiative' : 'Dans la nuit…', false);
      this.drawBox(fb);
      fb.text(c ? `${c.prenom_affiche} agit seul${c.genre === 'f' ? 'e' : ''} :` : 'Pendant la nuit…', TXT_X, BOX_Y + 6, COL.yellow);
      wrap(st.text, TXT_W).forEach((l, i) => fb.text(l, TXT_X, BOX_Y + 20 + i * LINE, COL.paper));
    }
    this.blinkArrow(fb, W - 12, H - 22);
    this.hint(fb, 'VERT continuer · ROUGE long : pause');
  }
  in_daystart(b) {
    if (b !== BTN.OK) return;
    this.sfx('click');
    if (this.sc.step < this.sc.steps.length - 1) { this.sc.step++; return; }
    this.route();
  }

  // ═════════════ ÉVÉNEMENT ═════════════
  enter_event() {
    const v = this.game.currentEvent();
    this.sc.view = v;
    this.sc.pages = v.pages.flatMap((p) => this.paginate(p, 9));
    this.sc.mode = 'text';
    this.sc.confirm = false;
    this.startTyping(this.sc.pages[0], v.speaker, v.expr);
    this.sc.sel = Math.max(0, v.choices.findIndex((c) => c.enabled));
  }
  draw_event(fb) {
    const v = this.sc.view;
    this.drawHUD(fb);
    this.drawScene(fb, v.bg, v.speaker, v.expr, v.title, this.sc.mode === 'text' && !!this.sc.typing);
    this.drawBox(fb);
    if (this.sc.mode === 'text') {
      this.drawTyped(fb, this.sc.pages[this.sc.page], TXT_X, BOX_Y + 6);
      if (!this.sc.typing) this.blinkArrow(fb, W - 12, H - 22);
      if (this.sc.pages.length > 1) fb.textR(`${this.sc.page + 1}/${this.sc.pages.length}`, W - 16, H - 22, COL.steel3);
      this.hint(fb, 'VERT suite · ROUGE page précédente');
    } else this.drawChoices(fb, v.choices);
  }
  drawChoices(fb, choices) {
    const LETTERS = 'ABCDEF';
    const items = choices.map((c, i) => ({ c, lines: wrap(`${LETTERS[i]}. ${c.label}${c.chance !== null && c.enabled ? `  (${c.chance}%)` : ''}`, TXT_W - 10) }));
    // défilement : garder le choix sélectionné visible
    const avail = BOX_H - 30;
    let start = 0;
    const height = (k) => items[k].lines.length * LINE + 3;
    while (true) { let h = 0; for (let k = start; k <= this.sc.sel; k++) h += height(k); if (h <= avail || start >= this.sc.sel) break; start++; }
    let y = BOX_Y + 5;
    for (let k = start; k < items.length; k++) {
      const it = items[k], h = height(k);
      if (y + h > BOX_Y + 5 + avail) break;
      const sel = k === this.sc.sel;
      if (sel) { fb.fill(4, y - 1, W - 8, h, this.sc.confirm ? COL.rust1 : COL.frame2); fb.rect(4, y - 1, W - 8, h, COL.frameHi); fb.text('▶', 7, y, COL.yellow); }
      it.lines.forEach((l, j) => fb.text(l, 15, y + j * LINE, !it.c.enabled ? COL.steel3 : it.c.skill ? COL.yellow : sel ? COL.white : COL.paper2));
      y += h;
    }
    if (start > 0) fb.textR('▲', W - 6, BOX_Y + 4, COL.amber);
    const cur = items[this.sc.sel].c;
    if (this.sc.confirm) this.hint(fb, 'Confirmer ? VERT oui · ROUGE non');
    else if (!cur.enabled) this.hint(fb, cur.reason || 'Indisponible');
    else this.hint(fb, '◀ ▶ choisir · VERT décider · ROUGE relire');
  }
  in_event(b) {
    const sc = this.sc, v = sc.view;
    if (sc.mode === 'text') {
      if (b === BTN.OK) {
        if (sc.typing) { sc.typing = 0; return; }
        this.sfx('click');
        if (sc.page < sc.pages.length - 1) { sc.page++; this.startTyping(sc.pages[sc.page], v.speaker); }
        else sc.mode = 'choices';
      }
      if (b === BTN.BACK && sc.page > 0) { sc.page--; sc.typing = 0; this.sfx('back'); }
      if (b === BTN.RIGHT && !sc.typing && sc.page === sc.pages.length - 1) sc.mode = 'choices';
      return;
    }
    const n = v.choices.length;
    if (sc.confirm) {
      if (b === BTN.OK) {
        const ch = v.choices[sc.sel];
        const res = this.game.choose(ch.i);
        this.autosave();
        this.go('result', { res });
      }
      if (b === BTN.BACK || b === BTN.LEFT || b === BTN.RIGHT) { sc.confirm = false; this.sfx('back'); }
      return;
    }
    if (b === BTN.LEFT) { sc.sel = (sc.sel + n - 1) % n; this.sfx('click'); }
    if (b === BTN.RIGHT) { sc.sel = (sc.sel + 1) % n; this.sfx('click'); }
    if (b === BTN.BACK) { sc.mode = 'text'; sc.page = 0; sc.typing = 0; this.sfx('back'); }
    if (b === BTN.OK) {
      if (!v.choices[sc.sel].enabled) { this.sfx('fail'); return; }
      sc.confirm = true; this.sfx('select');
    }
  }

  // ═════════════ RÉSULTAT ═════════════
  enter_result() {
    const r = this.sc.res;
    const steps = [];
    const pages = this.paginate(r.text || '…', r.outcome ? 6 : 7);
    pages.forEach((p, i) => steps.push({ speaker: r.speaker, expr: r.expr, lines: p, deltas: i === pages.length - 1 ? r.deltas : null, outcome: i === 0 ? r.outcome : null }));
    for (const re of r.reactions || []) steps.push({ speaker: re.who, expr: re.expr, lines: wrap(re.text, TXT_W), reaction: true });
    this.sc.steps = steps; this.sc.step = 0;
    this.startTyping(steps[0].lines, steps[0].speaker, steps[0].expr);
  }
  draw_result(fb) {
    const st = this.sc.steps[this.sc.step];
    const v = this.C.eventsById[this.game.state.lastResult?.ev || ''] || {};
    this.drawHUD(fb);
    this.drawScene(fb, v.bg || 'commune', st.speaker, st.expr, st.reaction ? 'Réaction' : 'Conséquences', !!this.sc.typing);
    this.drawBox(fb);
    let y = BOX_Y + 6;
    if (st.outcome) {
      fb.text(st.outcome.ok ? `RÉUSSITE (${st.outcome.p}%)` : `ÉCHEC (${st.outcome.p}%)`, TXT_X, y, st.outcome.ok ? COL.phos : COL.red);
      y += 12;
    }
    if (st.reaction) { fb.text(this.C.characters[st.speaker].prenom_affiche + ' :', TXT_X, y, COL.yellow); y += 12; }
    this.drawTyped(fb, st.lines, TXT_X, y);
    y += st.lines.length * LINE + 4;
    if (st.deltas && !this.sc.typing) this.deltaChips(fb, st.deltas, TXT_X, y);
    const last = this.sc.step === this.sc.steps.length - 1;
    if (last && this.game.canPlanB() && !this.sc.typing) {
      const opts = ['Continuer', '★ PLAN B'];
      opts.forEach((o, i) => {
        const x = 12 + i * 112, sel = i === this.sc.sel;
        fb.fill(x, H - 30, 104, 15, sel ? COL.frame2 : COL.steel1); fb.rect(x, H - 30, 104, 15, sel ? COL.frameHi : COL.ink);
        fb.textC(o, x + 52, H - 27, sel ? COL.yellow : COL.paper2);
      });
      this.hint(fb, 'Plan B : annule ce choix (1 fois / partie)');
    } else {
      if (!this.sc.typing) this.blinkArrow(fb, W - 12, H - 22);
      this.hint(fb, 'VERT continuer');
    }
  }
  in_result(b) {
    const sc = this.sc;
    if (sc.typing) { if (b === BTN.OK) sc.typing = 0; return; }
    const last = sc.step === sc.steps.length - 1;
    if (last && this.game.canPlanB() && (b === BTN.LEFT || b === BTN.RIGHT)) { sc.sel ^= 1; this.sfx('click'); return; }
    if (b !== BTN.OK) return;
    if (!last) { sc.step++; const st = sc.steps[sc.step]; this.startTyping(st.lines, st.speaker, st.expr); this.sfx('click'); return; }
    if (this.game.canPlanB() && sc.sel === 1) { this.game.planB(); this.autosave(); this.go('event'); this.sc.mode = 'choices'; return; }
    this.game.continueAfterResult();
    this.autosave();
    this.route();
  }

  // ═════════════ ACTION LIBRE ═════════════
  enter_free() { this.sc.acts = null; }
  freeItems() {
    const acts = this.game.freeActions();
    return acts.concat([{ id: '_end', label: 'Finir la journée', enabled: true, help: 'Passer au jour suivant sans action.' }]);
  }
  draw_free(fb) {
    const s = this.game.state, items = this.freeItems();
    this.drawHUD(fb);
    this.drawScene(fb, 'commune', s.hero, 'neutre', 'Action libre', false);
    this.drawBox(fb);
    const sel = this.sc.sel;
    const per = 9, start = Math.max(0, Math.min(sel - 4, items.length - per));
    items.slice(start, start + per).forEach((a, k) => {
      const i = start + k, y = BOX_Y + 5 + k * 12, on = i === sel;
      if (on) { fb.fill(4, y - 1, W - 8, 12, COL.frame2); fb.rect(4, y - 1, W - 8, 12, COL.frameHi); fb.text('▶', 7, y, COL.yellow); }
      fb.text(a.label, 15, y, !a.enabled ? COL.steel3 : a.id === 'competence' ? COL.yellow : on ? COL.white : COL.paper2);
    });
    const cur = items[sel];
    this.hint(fb, cur.enabled ? (cur.help || '') : cur.reason);
  }
  in_free(b) {
    const items = this.freeItems(), n = items.length;
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + n - 1) % n; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % n; this.sfx('click'); }
    if (b === BTN.OK) {
      const a = items[this.sc.sel];
      if (!a.enabled) { this.sfx('fail'); return; }
      if (a.id === '_end') { this.sfx('confirm'); this.nextDay(); return; }
      if (actionNeedsTarget(this.game, a.id)) {
        const targets = this.game.freeTargets(a.id);
        if (!targets.length) { this.sfx('fail'); return; }
        this.go('target', { action: a.id, label: a.label, targets }, true);
        return;
      }
      const res = this.game.doFree(a.id, -1);
      this.autosave();
      this.go('freeres', { res });
    }
  }
  nextDay() {
    const end = this.game.endDay();
    if (end || this.game.state.phase === 'ended') { this.onEnding(); return; }
    this.route();
  }
  onEnding() {
    const e = this.game.state.ending;
    this.sc.newEnding = !this.meta.endings[e.id];
    this.meta.endings[e.id] = 1;
    for (const k in this.game.state.secrets) this.meta.secrets[k] = 1;
    this.meta.recent = [this.game.recentSummary(), ...Game.recentFrom(this.meta.recent)].slice(0, Game.RECENT_GAMES);
    this.saveMeta();
    try { this.pf.save('bf_save', ''); } catch {}
    this.go('ending', { newEnding: this.sc.newEnding });
  }
  draw_target(fb) {
    const t = this.sc.targets, idx = t[this.sc.sel], c = this.C.characters[idx], s = this.game.state;
    this.drawHUD(fb);
    drawBackground(fb, 'commune', 0, 18, W, BOX_Y - 18, this.t);
    fb.fill(0, 20, W, 12, COL.ink); fb.textC(this.sc.label, W / 2, 21, COL.yellow);
    fb.text('◀', 8, 76, COL.amber); fb.textR('▶', W - 8, 76, COL.amber);
    this.drawPortraitCard(fb, idx, s.chars[idx].mood <= 3 ? 'triste' : 'neutre', W / 2 - 28, 40, 1);
    fb.plate(c.prenom_affiche, W / 2, 104, 100);
    this.drawBox(fb);
    const st = s.chars[idx], rel = this.game.getRel(idx, s.hero);
    let y = BOX_Y + 6;
    icon(fb, 'hp', TXT_X, y + 1, COL.red); fb.bar(TXT_X + 11, y + 3, 60, 5, st.hp, 10, COL.red); fb.text(`${st.hp}/10`, TXT_X + 76, y, COL.white);
    icon(fb, 'morale', 122, y + 1, RES_COL.morale); fb.bar(133, y + 3, 60, 5, st.mood, 10, RES_COL.morale); fb.text(`${st.mood}/10`, 198, y, COL.white);
    y += 14;
    fb.text(`Confiance envers toi : ${rel > 0 ? '+' : ''}${rel}`, TXT_X, y, rel >= 0 ? COL.phos : COL.red); y += 12;
    const status = [st.blesse ? 'blessé' + (c.genre === 'f' ? 'e' : '') : '', st.malade ? 'malade' : ''].filter(Boolean).join(', ');
    if (status) { fb.text('État : ' + status, TXT_X, y, COL.orange); y += 12; }
    fb.text(`${this.sc.sel + 1}/${t.length}`, TXT_X, H - 24, COL.grey);
    this.hint(fb, '◀ ▶ qui ? · VERT valider · ROUGE annuler');
  }
  in_target(b) {
    const n = this.sc.targets.length;
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + n - 1) % n; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % n; this.sfx('click'); }
    if (b === BTN.BACK) this.back();
    if (b === BTN.OK) {
      const res = this.game.doFree(this.sc.action, this.sc.targets[this.sc.sel]);
      this.stack.pop();
      this.autosave();
      this.go('freeres', { res });
    }
  }
  enter_freeres() { this.sc.lines = this.paginate(this.sc.res.text, 8)[0]; this.startTyping(this.sc.lines, this.sc.res.speaker ?? -1, this.sc.res.expr); }
  draw_freeres(fb) {
    const r = this.sc.res;
    this.drawHUD(fb);
    this.drawScene(fb, 'commune', r.speaker ?? this.game.state.hero, r.expr, 'Action libre', !!this.sc.typing);
    this.drawBox(fb);
    this.drawTyped(fb, this.sc.lines, TXT_X, BOX_Y + 6);
    if (!this.sc.typing) this.deltaChips(fb, r.deltas, TXT_X, BOX_Y + 10 + this.sc.lines.length * LINE);
    if (!this.sc.typing) this.blinkArrow(fb, W - 12, H - 22);
    this.hint(fb, this.game.state.day >= this.game.len() ? 'VERT : dernière nuit…' : 'VERT : fin de la journée');
  }
  in_freeres(b) {
    if (b !== BTN.OK) return;
    if (this.sc.typing) { this.sc.typing = 0; return; }
    this.sfx('confirm');
    this.nextDay();
  }

  // ═════════════ PAUSE & DOSSIERS ═════════════
  pauseItems() { return ['Reprendre', 'Équipe', 'Compagnons', 'Journal', 'Intrigues', 'Inventaire & secrets', 'Sauvegarder', 'Options', 'Menu principal']; }
  draw_pause(fb) {
    fb.clear(COL.black);
    fb.panel(20, 30, W - 40, 220, COL.steel1);
    fb.textC('PAUSE', W / 2, 38, COL.amber, 2);
    const s = this.game.state;
    fb.textC(`${this.game.name(s.hero)} · Jour ${s.day}/${this.game.len()}`, W / 2, 60, COL.grey);
    this.pauseItems().forEach((l, i) => {
      const y = 74 + i * 17, sel = i === this.sc.sel;
      fb.fill(36, y - 2, W - 72, 15, sel ? COL.frame2 : COL.steel0);
      if (sel) fb.rect(36, y - 2, W - 72, 15, COL.frameHi);
      fb.textC(l, W / 2, y + 1, sel ? COL.yellow : COL.paper2);
    });
    if (this.sc.msg) fb.textC(this.sc.msg, W / 2, 236, COL.phos);
    this.hint(fb, '◀ ▶ · VERT ouvrir · ROUGE reprendre');
  }
  in_pause(b) {
    const items = this.pauseItems(), n = items.length;
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + n - 1) % n; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % n; this.sfx('click'); }
    if (b === BTN.BACK) { this.back(); return; }
    if (b !== BTN.OK) return;
    this.sfx('confirm');
    switch (this.sc.sel) {
      case 0: this.back(); break;
      case 1: this.go('team', {}, true); break;
      case 2: this.go('companions', {}, true); break;
      case 3: this.go('journal', {}, true); break;
      case 4: this.go('arcs', {}, true); break;
      case 5: this.go('inventory', {}, true); break;
      case 6: this.autosave(); this.sc.msg = 'Partie sauvegardée.'; break;
      case 7: this.go('options', {}, true); break;
      case 8: this.autosave(); this.stack = []; this.go('title'); break;
    }
  }
  draw_team(fb) {
    const s = this.game.state, idx = this.fam[this.sc.sel], c = this.C.characters[idx], st = s.chars[idx];
    fb.clear(COL.black);
    fb.fill(0, 0, W, 14, COL.ink); fb.textC(`ÉQUIPE — ${this.sc.sel + 1}/${this.fam.length}`, W / 2, 2, COL.amber);
    // grille de mini-portraits
    for (let kk = 0; kk < this.fam.length; kk++) {
      const k = this.fam[kk];
      const x = 4 + (kk % 9) * 26, y = 18 + Math.floor(kk / 9) * 30;
      const sel = k === idx;
      fb.rect(x - 1, y - 1, 26, 26, sel ? COL.frameHi : COL.steel2);
      this.P.draw(fb, this.C.characters[k].id, s.chars[k].mood <= 3 ? 'triste' : 'neutre', x, y, 0.5, { dim: s.chars[k].away > 0 });
      if (k === s.hero) fb.text('★', x + 1, y + 16, COL.yellow);
      if (k === s.leader) fb.text('♥', x + 17, y + 16, COL.amber);
      if (s.chars[k].blesse || s.chars[k].malade) fb.fill(x + 20, y + 1, 4, 4, COL.red);
    }
    fb.panel(0, 80, W, H - 91, COL.steel0, false);
    this.drawPortraitCard(fb, idx, 'neutre', 8, 88, 1);
    fb.text(`${c.prenom_affiche} ${c.nom}`.trim(), 72, 88, COL.white);
    wrap(c.surnom_satirique, W - 78).slice(0, 2).forEach((l, k) => fb.text(l, 72, 100 + k * LINE, COL.amber));
    let y = 124;
    icon(fb, 'hp', 72, y, COL.red); fb.bar(84, y + 2, 50, 5, st.hp, 10, COL.red);
    icon(fb, 'morale', 142, y, RES_COL.morale); fb.bar(154, y + 2, 50, 5, st.mood, 10, RES_COL.morale);
    y = 152;
    if (idx !== s.hero) {
      const a = this.game.getRel(idx, s.hero), b2 = this.game.getRel(s.hero, idx);
      fb.text(`Confiance envers toi : ${a > 0 ? '+' : ''}${a}`, 8, y, a >= 0 ? COL.phos : COL.red); y += 12;
      fb.text(`Ta confiance : ${b2 > 0 ? '+' : ''}${b2}`, 8, y, COL.paper2); y += 12;
      const mems = s.mem.filter((m) => m.a === idx && m.b === s.hero).map((m) => m.k);
      if (mems.length) { fb.text('Se souvient : ' + [...new Set(mems)].join(', '), 8, y, COL.orange); y += 12; }
    } else { fb.text('C\'est toi !', 8, y, COL.yellow); y += 12; }
    const status = [st.blesse ? 'blessé' + (c.genre === 'f' ? 'e' : '') : '', st.malade ? 'malade' : '', st.away ? `absent${c.genre === 'f' ? 'e' : ''} (retour J${st.away})` : ''].filter(Boolean);
    if (status.length) { fb.text('État : ' + status.join(', '), 8, y, COL.orange); y += 12; }
    if (s.leader === idx) fb.text('♥ Chef du bunker', 8, y, COL.amber);
    this.hint(fb, '◀ ▶ · VERT fiche · ROUGE retour');
  }
  in_team(b) {
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + this.fam.length - 1) % this.fam.length; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % this.fam.length; this.sfx('click'); }
    if (b === BTN.BACK) this.back();
    if (b === BTN.OK) this.go('sheet', { idx: this.fam[this.sc.sel], pick: false }, true);
  }
  // ── Compagnons & visiteurs (animaux, créature, extérieurs) ──
  companionKnown(i) { const st = this.game.state.chars[i].st; return !(st === 'cache' || st === 'dehors') || !!this.game.state.flags['connu_' + this.C.characters[i].id]; }
  draw_companions(fb) {
    const s = this.game.state, L = this.ext;
    fb.clear(COL.black);
    fb.fill(0, 0, W, 14, COL.ink); fb.textC('COMPAGNONS & VISITEURS', W / 2, 2, COL.amber);
    L.forEach((i, k) => {
      const x = 6 + (k % 6) * 38, y = 20, sel = k === this.sc.sel, known = this.companionKnown(i);
      fb.rect(x - 1, y - 1, 30, 30, sel ? COL.frameHi : COL.steel2);
      if (known) this.P.draw(fb, this.C.characters[i].id, 'neutre', x, y, 0.5, { dim: !this.game.present(i) });
      else { fb.fill(x, y, 28, 28, COL.steel0); fb.textC('?', x + 14, y + 9, COL.steel3); }
    });
    const i = L[this.sc.sel], c = this.C.characters[i], st = s.chars[i], known = this.companionKnown(i);
    fb.panel(0, 56, W, H - 67, COL.steel0, false);
    if (!known) {
      fb.textC('???', W / 2, 90, COL.steel3, 2);
      fb.textC(c.kind === 'creature' ? 'Quelque chose… quelque part ?' : "Personne de ce nom pour l'instant.", W / 2, 120, COL.grey);
    } else {
      this.drawPortraitCard(fb, i, st.st === 'hostile' ? 'furieux' : 'neutre', 8, 64, 1);
      fb.text(`${c.prenom_affiche} ${c.nom}`.trim(), 72, 64, COL.white);
      wrap(c.surnom_satirique, W - 78).slice(0, 2).forEach((l, k) => fb.text(l, 72, 76, COL.amber));
      const lab = st.st === 'cache' ? 'Caché dans les murs' : st.st === 'dehors' ? 'Dehors, quelque part' : (ST_LABEL[st.st] || st.st);
      fb.text(lab, 72, 100, st.st === 'hostile' ? COL.red : COL.phos);
      let y = 132;
      if (c.kind === 'animal') {
        for (const [lab, v, col] of [['Faim', st.faim || 0, COL.orange], ['Humeur', st.mood, RES_COL.morale], ['Confiance', st.confiance || 0, COL.phos]]) { fb.text(lab, 8, y, COL.grey); fb.bar(70, y + 2, 120, 6, v, 10, col); y += 13; }
      } else {
        const r = this.game.getRel(i, s.hero);
        fb.text(`Confiance envers toi : ${r > 0 ? '+' : ''}${r}`, 8, y, r >= 0 ? COL.phos : COL.red); y += 13;
      }
      wrap(c.description, W - 16).slice(0, 7).forEach((l) => { fb.text(l, 8, y + 4, COL.paper2); y += LINE; });
    }
    this.hint(fb, known ? '◀ ▶ · VERT fiche · ROUGE retour' : '◀ ▶ · ROUGE retour');
  }
  in_companions(b) {
    const n = this.ext.length;
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + n - 1) % n; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % n; this.sfx('click'); }
    if (b === BTN.BACK) this.back();
    if (b === BTN.OK && this.companionKnown(this.ext[this.sc.sel])) this.go('sheet', { idx: this.ext[this.sc.sel], pick: false }, true);
  }
  listScreen(fb, title, lines) {
    fb.clear(COL.black);
    fb.fill(0, 0, W, 14, COL.ink); fb.textC(title, W / 2, 2, COL.amber);
    const per = 22, pages = Math.max(1, Math.ceil(lines.length / per));
    this.sc.pages = pages;
    const p = Math.min(this.sc.page, pages - 1);
    lines.slice(p * per, p * per + per).forEach((l, i) => fb.text(l.t, 6, 18 + i * LINE, l.c || COL.paper));
    fb.textR(`${p + 1}/${pages}`, W - 4, 2, COL.grey);
    this.hint(fb, '◀ ▶ pages · ROUGE retour');
  }
  in_list(b) {
    if (b === BTN.LEFT) { this.sc.page = Math.max(0, this.sc.page - 1); this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.page = Math.min((this.sc.pages || 1) - 1, this.sc.page + 1); this.sfx('click'); }
    if (b === BTN.BACK || b === BTN.OK) this.back();
  }
  // Contenu des écrans-listes : aussi utilisé par l'interface téléphone (web/tel.js)
  journalLines() { return this.game.state.log.slice().reverse().map((e) => ({ t: e.t, c: COL.paper })); }
  draw_journal(fb) {
    const lines = [];
    for (const e of this.journalLines()) for (const [k, l] of wrap(e.t, W - 12).entries()) lines.push({ t: l, c: k ? COL.paper2 : COL.paper });
    this.listScreen(fb, 'JOURNAL', lines);
  }
  in_journal(b) { this.in_list(b); }
  draw_arcs(fb) { this.listScreen(fb, 'INTRIGUES', this.arcsLines()); }
  arcsLines() {
    const s = this.game.state, lines = [];
    for (const id of s.arcsOn) {
      const a = this.C.arcsById[id], st = s.arcs[id] || 0;
      const dom = s.dominant === id ? ' ★' : '';
      if (!st) { lines.push({ t: `??? ${dom}`, c: COL.steel3 }); continue; }
      lines.push({ t: a.titre + dom, c: COL.yellow });
      lines.push({ t: '   ' + (st >= 9 ? 'Close' : a.etapes[Math.min(st, a.etapes.length - 1)] || `Étape ${st}`), c: st >= 9 ? COL.grey : COL.phos });
    }
    const pend = s.sched.length;
    lines.push({ t: '' }, { t: `Conséquences en attente : ${pend}`, c: COL.orange });
    return lines;
  }
  in_arcs(b) { this.in_list(b); }
  draw_inventory(fb) { this.listScreen(fb, 'INVENTAIRE', this.inventoryLines(W - 20)); }
  // width = Infinity : lignes non coupées (interface téléphone)
  inventoryLines(width = Infinity) {
    const s = this.game.state, lines = [{ t: 'OBJETS', c: COL.yellow }];
    const items = Object.entries(s.items);
    if (!items.length) lines.push({ t: '  (rien… à part des poches vides)', c: COL.grey });
    for (const [k, n] of items) lines.push({ t: `  ${ITEM_LABEL[k] || k} ×${n}` });
    const h = s.hero, c = this.C.characters[h];
    lines.push({ t: '' }, { t: '★ ' + c.competence_speciale.nom, c: COL.yellow });
    lines.push({ t: this.game.skillReady(h) ? '  Prête' : `  Recharge jusqu'au jour ${s.chars[h].cd}`, c: this.game.skillReady(h) ? COL.phos : COL.orange });
    lines.push({ t: '' }, { t: 'SECRETS DÉCOUVERTS', c: COL.yellow });
    const sec = Object.keys(s.secrets);
    if (!sec.length) lines.push({ t: '  aucun pour l\'instant', c: COL.grey });
    const cut = (t) => (width === Infinity ? [t] : wrap(t, width));
    for (const k of sec) for (const l of cut('★ ' + (this.C.secretsById[k]?.titre || k))) lines.push({ t: '  ' + l, c: COL.amber });
    return lines;
  }
  in_inventory(b) { this.in_list(b); }
  draw_secrets(fb) { this.listScreen(fb, 'COLLECTION', this.secretsLines(W - 20)); }
  secretsLines(width = Infinity) {
    const cut = (t) => (width === Infinity ? [t] : wrap(t, width));
    const lines = [{ t: `FINS : ${Object.keys(this.meta.endings).length}/${this.C.endings.length}`, c: COL.yellow }];
    for (const e of this.C.endings) lines.push({ t: this.meta.endings[e.id] ? '  ✓ ' + e.title : '  ? ???', c: this.meta.endings[e.id] ? COL.phos : COL.steel3 });
    lines.push({ t: '' }, { t: `SECRETS : ${Object.keys(this.meta.secrets).length}/${this.C.secrets.length}`, c: COL.yellow });
    for (const s of this.C.secrets) {
      if (this.meta.secrets[s.id]) lines.push({ t: '  ★ ' + s.titre, c: COL.amber });
      else for (const l of cut('? ' + s.indice)) lines.push({ t: '  ' + l, c: COL.steel3 });
    }
    return lines;
  }
  in_secrets(b) { this.in_list(b); }
  diffKeys() { return Object.keys(this.C.balance.difficulty || {}).filter((k) => k[0] !== '_'); }
  diffKey() { const ks = this.diffKeys(); return ks.includes(this.meta.difficulty) ? this.meta.difficulty : this.C.balance.defaultDifficulty || ks[0]; }
  diffLabel(k = this.diffKey()) { const d = (this.C.balance.difficulty || {})[k]; return d ? d.label : '—'; }
  draw_options(fb) {
    fb.clear(COL.black);
    fb.panel(16, 44, W - 32, 184, COL.steel1);
    fb.textC('OPTIONS', W / 2, 52, COL.amber, 2);
    const items = [`Texte : ${SPEEDS[this.meta.speed].n}`, `Son : ${['Muet', 'Faible', 'Moyen', 'Fort'][this.meta.volume]}`, `Musique & ambiances : ${this.meta.music ? 'Oui' : 'Non'}`, `Voix : ${this.meta.voices ? 'Oui' : 'Non'}`, `Difficulté : ${this.diffLabel()}`, 'Retour'];
    items.forEach((l, i) => {
      const y = 82 + i * 22, sel = i === this.sc.sel;
      fb.fill(30, y - 3, W - 60, 17, sel ? COL.frame2 : COL.steel0);
      if (sel) fb.rect(30, y - 3, W - 60, 17, COL.frameHi);
      fb.textC(l, W / 2, y + 1, sel ? COL.yellow : COL.paper2);
    });
    this.hint(fb, '◀ ▶ choisir · VERT modifier · ROUGE retour');
  }
  in_options(b) {
    if (b === BTN.LEFT) { this.sc.sel = (this.sc.sel + 5) % 6; this.sfx('click'); }
    if (b === BTN.RIGHT) { this.sc.sel = (this.sc.sel + 1) % 6; this.sfx('click'); }
    if (b === BTN.BACK) { this.saveMeta(); this.back(); }
    if (b === BTN.OK) {
      if (this.sc.sel === 0) this.meta.speed = (this.meta.speed + 1) % SPEEDS.length;
      if (this.sc.sel === 1) this.meta.volume = (this.meta.volume + 1) % 4;
      if (this.sc.sel === 2) this.meta.music = !this.meta.music;
      if (this.sc.sel === 3) this.meta.voices = !this.meta.voices;
      if (this.sc.sel === 4) { const ks = this.diffKeys(); this.meta.difficulty = ks[(ks.indexOf(this.diffKey()) + 1) % ks.length]; }
      if (this.sc.sel === 5) { this.saveMeta(); this.back(); return; }
      this.saveMeta(); this.sfx('confirm'); this.curMusic = undefined; this.curPlace = undefined; this.updateMusic();
    }
  }
  draw_message(fb) {
    fb.clear(COL.black);
    wrap(this.sc.text, W - 20).forEach((l, i) => fb.textC(l, W / 2, 100 + i * LINE, COL.paper));
    this.hint(fb, 'VERT retour');
  }
  in_message(b) { if (b === BTN.OK || b === BTN.BACK) this.go('title'); }

  // ═════════════ FIN DE PARTIE ═════════════
  enter_ending() {
    const e = this.game.state.ending;
    const steps = [{ kind: 'title' }];
    e.pages.forEach((p, i) => steps.push({ kind: 'text', text: p, who: i === 1 ? e.stats.best : i === 2 && e.stats.worst >= 0 ? e.stats.worst : this.game.state.hero }));
    steps.push({ kind: 'reason' }, { kind: 'stats' });
    this.sc.steps = steps; this.sc.step = 0;
  }
  draw_ending(fb) {
    const s = this.game.state, e = s.ending, st = this.sc.steps[this.sc.step];
    fb.clear(COL.black);
    if (st.kind === 'title') {
      drawBackground(fb, e.defeat ? 'dehors' : 'commune', 0, 0, W, H, this.t);
      fb.dither(0, 0, W, H, COL.black, 0);
      fb.fill(0, 18, W, 16, e.defeat ? COL.red2 : COL.kaki1);
      fb.textC(e.defeat ? 'FIN — DÉFAITE' : 'FIN — VICTOIRE', W / 2, 21, e.defeat ? COL.white : COL.yellow);
      this.drawPortraitCard(fb, s.hero, e.defeat ? 'triste' : 'hilare', W / 2 - 56, 44, 2);
      const lines = wrap(e.title.toUpperCase(), W - 20);
      lines.forEach((l, i) => fb.textOutline(l, W / 2 - measure(l) / 2, 168 + i * 13, COL.amber, COL.ink));
      if (this.sc.newEnding) fb.textC('★ Nouvelle fin débloquée ! ★', W / 2, 200, (this.t >> 8) & 1 ? COL.yellow : COL.orange);
      const ok = !e.defeat;
      const L = this.game.len(), early = e.stats.day < L;
      fb.fill(10, 212, W - 20, 26, ok ? COL.kaki0 : COL.red2);
      fb.textC(ok ? (early ? `Objectif atteint avant l'heure (jour ${e.stats.day})` : `Objectif atteint : ${L} jours survécus`) : `Objectif raté : jour ${e.stats.day}/${L}`, W / 2, 214, ok ? COL.phos : COL.white);
      fb.textC(this.game.name(s.hero), W / 2, 226, COL.grey);
    } else if (st.kind === 'text') {
      this.drawScene(fb, e.defeat ? 'dehors' : 'commune', st.who, e.defeat ? 'triste' : 'heureux', e.title, false);
      this.drawBox(fb);
      wrap(st.text, TXT_W).forEach((l, i) => fb.text(l, TXT_X, BOX_Y + 6 + i * LINE, COL.paper));
    } else if (st.kind === 'reason') {
      fb.panel(10, 40, W - 20, 180, COL.steel1);
      fb.textC('POURQUOI CETTE FIN ?', W / 2, 50, COL.yellow);
      wrap(e.reason, W - 40).forEach((l, i) => fb.text(l, 20, 70 + i * LINE, COL.paper));
      let y = 120;
      const lastChoices = s.history.slice(-4);
      fb.text('Tes dernières décisions :', 20, y, COL.amber); y += 12;
      for (const h of lastChoices) { const ev = this.C.eventsById[h.ev]; for (const l of wrap(`J${h.d} · ${ev ? ev.title : h.ev}`, W - 44)) { fb.text(l, 24, y, COL.paper2); y += LINE; } }
    } else {
      const S = e.stats;
      fb.panel(10, 20, W - 20, 236, COL.steel1);
      fb.textC('STATISTIQUES', W / 2, 28, COL.yellow);
      const rows = [
        ['Jours survécus', `${S.day}/${this.game.len()}`], ['Décisions', S.choices], ['Compétences utilisées', S.skills], ['Événements vécus', S.events],
        ['Secrets trouvés', S.secrets], ['Chef final', S.leader >= 0 ? this.game.name(S.leader) : 'personne'],
        ['Meilleur·e allié·e', `${this.game.name(S.best)} (${S.bestV > 0 ? '+' : ''}${S.bestV})`], ['Pire relation', `${this.game.name(S.worst)} (${S.worstV})`],
      ];
      rows.forEach(([k, v], i) => { fb.text(k, 20, 46 + i * 13, COL.grey); fb.textR(String(v), W - 20, 46 + i * 13, COL.white); });
      let x = 20;
      for (const r of RES) { icon(fb, r, x, 160, RES_COL[r]); fb.text(String(S.res[r]), x + 10, 160, COL.white); x += 40; }
      fb.textC(`Graine : ${s.seed} · ${this.diffLabel(this.game.state.diff)}`, W / 2, 180, COL.steel3);
      fb.textC('VERT : rejouer avec un autre', W / 2, 206, COL.amber);
      fb.textC('survivant et une nouvelle graine', W / 2, 217, COL.amber);
    }
    fb.textR(`${this.sc.step + 1}/${this.sc.steps.length}`, W - 4, 4, COL.grey);
    this.hint(fb, 'VERT suite · ROUGE page précédente');
  }
  in_ending(b) {
    if (b === BTN.BACK && this.sc.step > 0) { this.sc.step--; this.sfx('back'); return; }
    if (b !== BTN.OK) return;
    this.sfx('click');
    if (this.sc.step < this.sc.steps.length - 1) { this.sc.step++; return; }
    this.stack = [];
    this.go('gallery', { pick: true, sel: (this.fam.indexOf(this.game.state.hero) + 1) % this.fam.length });
  }
}
