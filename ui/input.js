// Entrées 4 boutons — logique PORTABLE (identique web / ESP32).
//   LEFT  (◀) : élément précédent        RIGHT (▶) : élément suivant
//   OK    (🟢 vert) : valider / poursuivre BACK  (🔴 rouge) : retour / annuler ; appui long = pause
// La plateforme fournit l'état brut des boutons (true = enfoncé) et l'heure en ms.
// Ce module applique : anti-rebond, détection appui court / long, répétition automatique.
export const BTN = { LEFT: 0, RIGHT: 1, OK: 2, BACK: 3 };
export const BTN_NAMES = ['LEFT', 'RIGHT', 'OK', 'BACK'];

export const INPUT_CFG = {
  debounceMs: 25,      // un changement doit rester stable ce temps pour être pris en compte
  longPressMs: 650,    // ROUGE maintenu → PAUSE
  repeatDelayMs: 420,  // ◀/▶ maintenus : première répétition
  repeatRateMs: 130,   // puis toutes les X ms
};

export class ButtonInput {
  constructor(cfg = INPUT_CFG) {
    this.cfg = cfg;
    this.b = [0, 1, 2, 3].map(() => ({ raw: false, rawSince: 0, stable: false, downAt: 0, longFired: false, nextRepeat: 0 }));
    this.queue = [];
  }
  // À appeler à chaque tick avec l'état brut ; retourne les événements générés.
  // Événements : { type: 'press', btn } (court) ; { type: 'long', btn: BACK } ; { type: 'repeat', btn }
  update(now, raw) {
    const C = this.cfg;
    for (let i = 0; i < 4; i++) {
      const s = this.b[i], r = !!raw[i];
      if (r !== s.raw) { s.raw = r; s.rawSince = now; }
      if (s.raw !== s.stable && now - s.rawSince >= C.debounceMs) {
        s.stable = s.raw;
        if (s.stable) {
          s.downAt = now; s.longFired = false; s.nextRepeat = now + C.repeatDelayMs;
          // ◀ ▶ VERT : réaction immédiate à l'appui
          if (i !== BTN.BACK) this.queue.push({ type: 'press', btn: i });
        } else if (i === BTN.BACK && !s.longFired) {
          // ROUGE : appui court validé au relâchement (pour le distinguer de l'appui long)
          this.queue.push({ type: 'press', btn: i });
        }
      }
      if (s.stable) {
        if (i === BTN.BACK && !s.longFired && now - s.downAt >= C.longPressMs) { s.longFired = true; this.queue.push({ type: 'long', btn: i }); }
        if ((i === BTN.LEFT || i === BTN.RIGHT) && now >= s.nextRepeat) { s.nextRepeat = now + C.repeatRateMs; this.queue.push({ type: 'repeat', btn: i }); }
      }
    }
    const out = this.queue; this.queue = [];
    return out;
  }
}
