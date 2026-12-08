// Inclus dans engine.c — port de core/skills.js et core/actions.js (mêmes clés de tirage, même ordre).
// Actions libres : 0 parler, 1 reparer, 2 fouiller, 3 repos, 4 distribuer, 5 garde, 6 soigner, 7 competence
static const char *const FA_ID[8] = { "parler", "reparer", "fouiller", "repos", "distribuer", "garde", "soigner", "competence" };
const char *eng_free_id(int a) { return a >= 0 && a < 8 ? FA_ID[a] : "?"; }

static ctx_t sctx(deltas_t *d, const char *origin) { ctx_t x = { NULL, d, origin }; return x; }
static uint32_t sroll(const char *key, uint32_t n) { char k[96]; snprintf(k, sizeof k, "skill:%s:%d", key, G.stats.skills); return kroll(k, n); }
static uint32_t froll(const char *key, uint32_t n) { char k[64]; snprintf(k, sizeof k, "free:%s", key); return kroll(k, n); }
static void sres(deltas_t *d, int r, int v, const char *o) { ctx_t x = sctx(d, o); assign_res(&x, r, 1, v); }
static void srel(deltas_t *d, int a, int b, int v, const char *o) { ctx_t x = sctx(d, o); val_t args[2] = { NUMV(a), NUMV(b) }; assign_call(&x, F_rel, args, 1, v); }
static void sdo(deltas_t *d, int fn, val_t a0, val_t a1, val_t a2, int n, const char *o) { ctx_t x = sctx(d, o); val_t args[3] = { a0, a1, a2 }; do_call(&x, fn, args, n); }
static int lowest_res(const int *keys, int n) { int a = keys[0]; for (int k = 1; k < n; k++) if (G.res[keys[k]] < G.res[a]) a = keys[k]; return a; }
static bool worst_pair(int *p0, int *p1)
{
    int8_t L[NCHAR]; int nl = eng_present_list(L), bv = 99; bool found = false;
    for (int i = 0; i < nl; i++) for (int j = 0; j < nl; j++) if (L[i] < L[j]) { int v = eng_get_rel(L[i], L[j]) + eng_get_rel(L[j], L[i]); if (v < bv) { bv = v; *p0 = L[i]; *p1 = L[j]; found = true; } }
    return found;
}
// presentList sans « exclude », triée par humeur croissante puis index ; renvoie au plus n
static int lowest_mood(int n, int exclude, int8_t *out)
{
    int8_t L[NCHAR]; int nl = eng_present_list(L), m = 0;
    for (int k = 0; k < nl; k++) if (L[k] != exclude) out[m++] = L[k];
    for (int a = 1; a < m; a++) { int8_t v = out[a]; int b = a - 1; while (b >= 0 && (G.ch[out[b]].a[A_mood] > G.ch[v].a[A_mood] || (G.ch[out[b]].a[A_mood] == G.ch[v].a[A_mood] && out[b] > v))) { out[b + 1] = out[b]; b--; } out[b + 1] = v; }
    return m < n ? m : n;
}

static void use_skill(int t, deltas_t *d, result_t *R)
{
    const char *O = "skill";
    int h = G.hero; uint16_t cat = hero_cat();
    R->expr = S_heureux; R->speaker = h;
    switch (cat) {
    case S_repair:
        sres(d, R_ENERGY, 22, O); sdo(d, F_unset, STRV(S_panne_active), NUMV(0), NUMV(0), 1, O);
        if (sroll("repair", 100) < 25) { sdo(d, F_schedule, STRV(bf_events[bf_sym2ev[S_bruit_inquietant]].sym), NUMV(2), NUMV(0), 2, O); snprintf(R->text, sizeof R->text, "Ça marche ! Énergie +22… mais la machine fait maintenant « blonk… blonk… fiiiiii ». Très inquiétant."); R->expr = S_surpris; sfx("weird"); }
        else { snprintf(R->text, sizeof R->text, "« Ça doit marcher. » Et ça marche. Énergie +22, sans une seule pièce détachée."); sfx("repair"); }
        break;
    case S_comfort: {
        if (t < 0) { int8_t L[NCHAR]; if (lowest_mood(1, h, L)) t = L[0]; }
        if (t < 0) break;
        cstate_t *c = &G.ch[t];
        bool ok = (int)sroll("comfort", 100) < 45 + bf_chars[h].stats[4] * 3;
        R->speaker = t;
        if (ok) { c->a[A_mood] = clampi(c->a[A_mood] + 3, 0, 10); if (!c->a[A_blesse]) c->a[A_hp] = clampi(c->a[A_hp] + 1, 0, 10); srel(d, t, h, 2, O); snprintf(R->text, sizeof R->text, "Valérie pose ses mains sur %s. Miracle ou effet placebo : %s se sent mieux (humeur +3).", eng_name(t), eng_name(t)); }
        else { c->a[A_mood] = clampi(c->a[A_mood] + 1, 0, 10); snprintf(R->text, sizeof R->text, "%s sourit poliment… puis demande « un vrai médecin, s'il te plaît ». Humeur +1 quand même.", eng_name(t)); R->expr = S_mefiant; }
        break;
    }
    case S_plan: sres(d, R_MORALE, 3, O); snprintf(R->text, sizeof R->text, "Clément dessine un plan sur le mur. Puis un autre par-dessus. Personne n'a compris, mais ça motive (moral +3)."); break;
    case S_heal: {
        if (t < 0) { int8_t L[NCHAR]; int nl = eng_present_list(L); if (nl) { t = L[0]; for (int k = 1; k < nl; k++) if (G.ch[L[k]].a[A_hp] < G.ch[t].a[A_hp]) t = L[k]; } }
        if (t < 0) break;
        sdo(d, F_heal, NUMV(t), NUMV(4), NUMV(0), 2, O); srel(d, t, h, 2, O);
        R->speaker = t; snprintf(R->text, sizeof R->text, "Marie examine %s : « Bobo, pas zombie. » Pansement, conseils, et santé +4. Sans médicament.", eng_name(t));
        break;
    }
    case S_repair_small:
        sres(d, R_ENERGY, 14, O);
        if (sroll("small", 100) < 30) { int k = sroll("small2", 2) ? R_WATER : R_SECURITY; sres(d, k, k == R_WATER ? -10 : -8, O); snprintf(R->text, sizeof R->text, "Un coup de clé : énergie +14 ! Un coup de malchance : %s.", k == R_WATER ? "un tuyau voisin fuit (eau −10)" : "la serrure du sas se décroche (sécurité −8)"); R->expr = S_surpris; sfx("fail"); }
        else { snprintf(R->text, sizeof R->text, "« Ça passe, tranquille ! » Un coup de clé bien placé, énergie +14."); R->expr = S_hilare; sfx("repair"); }
        break;
    case S_morale_loud: {
        int8_t L[NCHAR]; int n = lowest_mood(2, h, L);
        for (int k = 0; k < n; k++) { G.ch[L[k]].a[A_mood] = clampi(G.ch[L[k]].a[A_mood] + 3, 0, 10); srel(d, L[k], h, 1, O); }
        sres(d, R_MORALE, 8, O); sres(d, R_SECURITY, -8, O); sdo(d, F_set, STRV(S_bruit), NUMV(0), NUMV(0), 1, O);
        snprintf(R->text, sizeof R->text, "« MY BOOOOY ! » %s%s%s retrouvent le sourire (moral +8). Les murs aussi ont entendu (sécurité −8).", n > 0 ? eng_name(L[0]) : "", n > 1 ? " et " : "", n > 1 ? eng_name(L[1]) : "");
        R->expr = S_hilare; sfx("loud");
        break;
    }
    case S_rumor: {
        int8_t P[NCHAR]; int8_t L[NCHAR]; int nl = eng_present_list(P), m = 0;
        for (int k = 0; k < nl; k++) if (P[k] != h) L[m++] = P[k];
        for (int a = 1; a < m; a++) { int8_t v = L[a]; int b = a - 1; while (b >= 0) { int c = eng_get_rel(L[b], h) - eng_get_rel(v, h); if (!c) c = L[b] - v; if (c > 0) { L[b + 1] = L[b]; b--; } else break; } L[b + 1] = v; }
        int n = m < 2 ? m : 2;
        bool sharp = false; for (int k = 0; k < n; k++) if (bf_chars[L[k]].stats[1] >= 8) sharp = true;
        bool caught = sharp ? sroll("rumor", 100) < 50 : sroll("rumor", 100) < 25;
        if (caught) {
            sres(d, R_MORALE, -10, O);
            for (int k = 0; k < n; k++) { srel(d, L[k], h, -5, O); sdo(d, F_memory, NUMV(L[k]), NUMV(h), STRV(S_rumeur), 3, O); }
            snprintf(R->text, sizeof R->text, "La rumeur est démasquée ! %s%s%s sont furieux (confiance −5, moral −10).", n > 0 ? eng_name(L[0]) : "", n > 1 ? " et " : "", n > 1 ? eng_name(L[1]) : "");
            R->expr = S_surpris; R->speaker = n ? L[0] : h; sfx("fail");
        } else {
            for (int k = 0; k < n; k++) srel(d, L[k], h, 3, O);
            snprintf(R->text, sizeof R->text, "« Je dis ça, je dis rien… » %s%s%s se rangent de ton côté (confiance +3).", n > 0 ? eng_name(L[0]) : "", n > 1 ? " et " : "", n > 1 ? eng_name(L[1]) : "");
            R->expr = S_mefiant;
        }
        break;
    }
    case S_rescue: {
        int8_t L[NCHAR]; int nl = eng_present_list(L), hurt = -1;
        for (int k = 0; k < nl; k++) if (G.ch[L[k]].a[A_blesse] && L[k] != h) { hurt = L[k]; break; }
        if (hurt >= 0) { sdo(d, F_heal, NUMV(hurt), NUMV(2), NUMV(0), 2, O); srel(d, hurt, h, 3, O); }
        else { int keys[2] = { R_FOOD, R_WATER }; sres(d, lowest_res(keys, 2), 15, O); }
        if (sroll("rescue", 100) < 35) { sdo(d, F_injure, NUMV(h), NUMV(3), NUMV(0), 2, O); snprintf(R->text, sizeof R->text, "« Je m'en occupe ! » %s… mais Xavier revient avec une belle entaille (santé −3).", hurt >= 0 ? "Le blessé est mis à l'abri" : "Sortie éclair : +15 de provisions"); R->expr = S_triste; sfx("hurt"); }
        else snprintf(R->text, sizeof R->text, "« Je m'en occupe ! » %s. Sans une égratignure.", hurt >= 0 ? "Le blessé est soigné et mis à l'abri" : "Sortie éclair réussie : +15 de provisions");
        break;
    }
    case S_audit: {
        sdo(d, F_set, STRV(S_stocks_audites), NUMV(0), NUMV(0), 1, O);
        sres(d, R_FOOD, 6, O);
        int cr = bf_sym2secret[S_cache_raviolis];
        bool extra = G.flags[S_raviolis_secret] && cr >= 0 && !G.secrets[cr];
        if (extra) sdo(d, F_secret, STRV(S_cache_raviolis), NUMV(0), NUMV(0), 1, O);
        snprintf(R->text, sizeof R->text, "Caroline recompte tout. « Il manque exactement… rien. Ah si : six boîtes oubliées derrière les chaussettes. » Nourriture +6.%s", extra ? " Et elle sait exactement qui cache des raviolis." : "");
        R->expr = S_mefiant;
        break;
    }
    case S_scavenge: {
        int keys[2] = { R_FOOD, R_WATER }; int k = lowest_res(keys, 2);
        if (sroll("scav", 100) < 40) {
            sres(d, k, 8, O);
            static const uint16_t junk[3] = { S_fauteuil, S_trophee, S_nain_jardin };
            uint16_t j = junk[sroll("junk", 3)];
            ctx_t x = sctx(d, O); val_t a[1] = { STRV(j) }; assign_call(&x, F_item, a, 1, 1);
            snprintf(R->text, sizeof R->text, "« Deux minutes, je reviens ! » Louis revient avec la moitié de la liste (%s +8)… et un %s.", k == R_FOOD ? "nourriture" : "eau", j == S_fauteuil ? "fauteuil" : j == S_trophee ? "trophée de pétanque" : "nain de jardin");
            R->expr = S_hilare;
        } else { sres(d, k, 16, O); snprintf(R->text, sizeof R->text, "Louis part en courant et revient avant que tu aies fini ta phrase : %s +16.", k == R_FOOD ? "nourriture" : "eau"); }
        break;
    }
    case S_trade: {
        int keys[3] = { R_FOOD, R_WATER, R_ENERGY }; int k = lowest_res(keys, 3);
        static const uint16_t junks[5] = { S_fauteuil, S_trophee, S_nain_jardin, S_cables, S_bibelot };
        int j = -1; for (int q = 0; q < 5; q++) if (G.items[junks[q]]) { j = junks[q]; break; }
        if (j >= 0) { ctx_t x = sctx(d, O); val_t a[1] = { STRV(j) }; assign_call(&x, F_item, a, 2, 1); }
        else G.ch[h].a[A_mood] = clampi(G.ch[h].a[A_mood] - 2, 0, 10);
        sres(d, k, 12, O);
        const char *kn = k == R_FOOD ? "nourriture" : k == R_WATER ? "eau" : "énergie";
        if (j >= 0) snprintf(R->text, sizeof R->text, "« C'est vintage, ça vaut cher. » Sacha échange un objet inutile contre +12 en %s.", kn);
        else { snprintf(R->text, sizeof R->text, "Rien à vendre… Sacha sacrifie sa plus belle écharpe (humeur −2) contre +12 en %s.", kn); R->expr = S_triste; }
        break;
    }
    case S_protect: {
        bool insist = G.ch[h].a[A_lastSkill] == G.day - 1;
        G.ch[h].a[A_lastSkill] = G.day;
        int p0 = -1, p1 = -1; bool hasp = worst_pair(&p0, &p1);
        if (insist) {
            int8_t L[NCHAR]; int nl = eng_present_list(L);
            for (int k = 0; k < nl; k++) if (L[k] != h) srel(d, L[k], h, -2, O);
            snprintf(R->text, sizeof R->text, "Deux jours de suite, c'est trop. Salomé perd patience : « Je suis gentille, pas idiote. » Tout le monde baisse les yeux (confiance −2).");
            R->expr = S_furieux; sfx("angry");
            break;
        }
        if (hasp) {
            ctx_t x = sctx(d, O); val_t a[2] = { NUMV(p0), NUMV(p1) }; assign_call(&x, F_relm, a, 1, 3);
            sdo(d, F_forget, NUMV(p0), NUMV(p1), STRV(S_accusation), 3, O);
            sdo(d, F_forget, NUMV(p1), NUMV(p0), STRV(S_accusation), 3, O);
            snprintf(R->text, sizeof R->text, "Salomé s'assoit entre %s et %s. Un sourire, deux phrases bien placées : la dispute retombe (+3 des deux côtés).", eng_name(p0), eng_name(p1));
        } else snprintf(R->text, sizeof R->text, "Salomé fait le tour du bunker. Personne ne se dispute. Pour l'instant.");
        break;
    }
    case S_repair_big: {
        sres(d, R_ENERGY, 18, O); sres(d, R_WATER, 12, O);
        sdo(d, F_unset, STRV(S_panne_active), NUMV(0), NUMV(0), 1, O);
        int8_t L[NCHAR], O2[NCHAR]; int nl = eng_present_list(L), m = 0;
        for (int k = 0; k < nl; k++) if (L[k] != h) O2[m++] = L[k];
        int ix = (int)(kroll("blague", 17) % (uint32_t)(nl - 1 > 1 ? nl - 1 : 1));
        int victim = ix < m ? O2[ix] : -1;
        if (victim >= 0) G.ch[victim].a[A_mood] = clampi(G.ch[victim].a[A_mood] - 1, 0, 10);
        snprintf(R->text, sizeof R->text, "Scotch, clé de 13, et c'est réglé : énergie +18, eau +12. Puis Didier raconte sa blague. %s%s", victim >= 0 ? eng_name(victim) : "", victim >= 0 ? " soupire." : "");
        R->expr = S_hilare; sfx("repair");
        break;
    }
    case S_morale_laugh:
        sres(d, R_MORALE, 14, O); sres(d, R_SECURITY, -10, O);
        sdo(d, F_allMood, NUMV(1), NUMV(0), NUMV(0), 1, O); sdo(d, F_set, STRV(S_bruit), NUMV(0), NUMV(0), 1, O);
        snprintf(R->text, sizeof R->text, "« Ah non, mais attends ! HAHAHAHA ! » Le fou rire est contagieux (moral +14). Dehors, on croit entendre une sirène (sécurité −10).");
        R->expr = S_hilare; sfx("laugh");
        break;
    case S_fortify: {
        sres(d, R_SECURITY, 18, O);
        int p = 30 + (G.res[R_ENERGY] < 30 ? 20 : 0);
        if ((int)sroll("fortify", 100) < p) { sdo(d, F_sicken, NUMV(h), NUMV(0), NUMV(0), 1, O); snprintf(R->text, sizeof R->text, "Soudure express : sécurité +18 ! Mais l'odeur du métal chaud… Antonin court vers les toilettes (malade)."); R->expr = S_triste; }
        else { snprintf(R->text, sizeof R->text, "« Vas-y, j'suis chaud ! » Trois étincelles plus tard, la porte est renforcée : sécurité +18."); sfx("repair"); }
        break;
    }
    case S_defy: {
        int keys[4] = { R_FOOD, R_WATER, R_ENERGY, R_SECURITY }; int k = lowest_res(keys, 4);
        sres(d, k, 10, O);
        bool chief = G.leader >= 0 && G.leader != h;
        if (chief) srel(d, G.leader, h, -2, O);
        static const char *const KN[5] = { "nourriture", "eau", "énergie", "moral", "sécurité" };
        snprintf(R->text, sizeof R->text, "« Mais laissez-moi vivre ! » Lise ignore la consigne et trouve plus simple : +10 en %s.%s", KN[k], chief ? " Le chef grince des dents." : "");
        R->expr = S_mefiant;
        break;
    }
    case S_reconcile: {
        int p0 = -1, p1 = -1; bool hasp = worst_pair(&p0, &p1);
        sres(d, R_FOOD, -5, O); sres(d, R_MORALE, 5, O);
        if (hasp) { ctx_t x = sctx(d, O); val_t a[2] = { NUMV(p0), NUMV(p1) }; assign_call(&x, F_relm, a, 1, 4); snprintf(R->text, sizeof R->text, "« On trinque et on oublie ! » %s et %s finissent par rire ensemble (+4). Moral +5, nourriture −5.", eng_name(p0), eng_name(p1)); }
        else snprintf(R->text, sizeof R->text, "Petit apéro improvisé : moral +5, nourriture −5.");
        R->expr = S_hilare; sfx("cheers");
        break;
    }
    case S_cook:
        sres(d, R_FOOD, -5, O); sres(d, R_MORALE, 14, O);
        sdo(d, F_allMood, NUMV(1), NUMV(0), NUMV(0), 1, O);
        snprintf(R->text, sizeof R->text, "« Mange d'abord, discute après ! » Avec deux patates et un cube, Martine nourrit tout le bunker. Moral +14.");
        sfx("cook");
        break;
    default: ESP_LOGE(TAG, "Compétence inconnue %s", bf_sym[cat]); break;
    }
    ctx_t x = sctx(d, O); do_call(&x, F_skillUsed, NULL, 0);
}

static const char *skill_available(void)
{
    int h = G.hero; uint16_t cat = hero_cat();
    if (cat == S_plan) return bf_chars[h].skill_uses_max && G.ch[h].a[A_uses] >= bf_chars[h].skill_uses_max ? "Déjà utilisé" : "S'utilise après une décision";
    if (!skill_ready(h)) { static char b[32]; snprintf(b, sizeof b, "Recharge : jour %d", G.ch[h].a[A_cd]); return b; }
    if (cat == S_cook && G.res[R_FOOD] < 5) return "Pas assez de nourriture";
    if (cat == S_reconcile && G.res[R_FOOD] < 5) return "Pas assez pour un apéro";
    return NULL;   // disponible
}
static bool skill_target_any(void) { uint16_t c = hero_cat(); return c == S_comfort || c == S_heal; }

static int others(int8_t *out) { int8_t L[NCHAR]; int nl = eng_present_list(L), m = 0; for (int k = 0; k < nl; k++) if (L[k] != G.hero) out[m++] = L[k]; return m; }
static bool needs_care(int i) { const cstate_t *c = &G.ch[i]; return c->a[A_blesse] || c->a[A_malade] || c->a[A_hp] < 7; }

// disponibilité : NULL = disponible, sinon raison
static const char *free_available(int a)
{
    int8_t T[NCHAR];
    switch (a) {
    case 0: return others(T) ? NULL : "Personne ici";
    case 1: return G.res[R_ENERGY] >= 100 ? "Déjà au maximum" : NULL;
    case 2: case 3: return NULL;
    case 4: return G.res[R_FOOD] >= 10 ? NULL : "Stocks trop bas";
    case 5: return G.res[R_SECURITY] >= 100 ? "Déjà au maximum" : NULL;
    case 6: { if (!G.items[S_medicaments]) return "Pas de médicaments"; int8_t L[NCHAR]; int nl = eng_present_list(L); for (int k = 0; k < nl; k++) if (needs_care(L[k])) return NULL; return "Personne à soigner"; }
    case 7: return skill_available();
    }
    return "?";
}

int eng_free_actions(free_view_t out[8])
{
    static const char *const LABEL[7] = { "Parler à quelqu'un", "Réparer le générateur", "Fouiller le bunker", "Se reposer", "Distribuer des rations", "Monter la garde", "Soigner (médicaments)" };
    for (int a = 0; a < 8; a++) {
        out[a].i = a;
        if (a < 7) snprintf(out[a].label, sizeof out[a].label, "%s", LABEL[a]);
        else snprintf(out[a].label, sizeof out[a].label, "★ %s", bf_chars[G.hero].skill_nom);
        out[a].reason = free_available(a);
        out[a].enabled = out[a].reason == NULL;
        if (!out[a].reason) out[a].reason = "";
        out[a].target = a == 0 ? 1 : a == 6 ? 2 : 0;
    }
    return 8;
}

int eng_free_targets(int a, int8_t out[NCHAR])
{
    int n = 0;
    if (a == 0) { n = others(out); int8_t X[NCHAR]; int nx = extras_present(X); for (int k = 0; k < nx; k++) out[n++] = X[k]; }
    else if (a == 6) { int8_t L[NCHAR]; int nl = eng_present_list(L); for (int k = 0; k < nl; k++) if (needs_care(L[k])) out[n++] = L[k]; }
    else if (a == 7 && skill_target_any()) n = others(out);
    return n;
}

// Réplique quand on parle à quelqu'un (talkLine)
static void talk_line(int t, result_t *R)
{
    bind_t b = { 0 }; bind_set(&b, S_x, t);
    int best = -1; int32_t bw = INT32_MIN;
    for (int k = 0; k < NTALK; k++) {
        const talk_t *r = &bf_talk[k];
        if (r->who >= 0 && r->who != t) continue;
        char o[80]; snprintf(o, sizeof o, "talk:%s", r->key);
        if (!test(r->cond, &b, o)) continue;
        if (r->once && G.talk_once[k]) continue;
        int wn = worn(r->text.vslot), size = r->text.vslot != NONE16 ? bf_vslot[r->text.vslot].n : 1;
        char kk[100]; snprintf(kk, sizeof kk, "talk%s%d", r->key, t);
        int32_t w = r->prio * 1000 + (r->who >= 0 ? 500 : 0) - (wn * 900) / size + (int32_t)kroll(kk, 500);
        if (w > bw) { bw = w; best = k; }
    }
    R->speaker = t;
    if (best < 0) { snprintf(R->text, sizeof R->text, "%s hausse les épaules.", eng_name(t)); R->expr = S_neutre; return; }
    const talk_t *r = &bf_talk[best];
    if (r->once) G.talk_once[best] = 1;
    char o[80]; snprintf(o, sizeof o, "talk:%s", r->key);
    run(r->effects, &b, NULL, o);
    variant(r->text, &b, R->text, sizeof R->text);
    R->expr = r->expr != NONE16 ? r->expr : S_neutre;
}

void eng_do_free(int a, int t)
{
    if (G.phase != PH_FREE || G.free_done) { ESP_LOGE(TAG, "Action libre indisponible"); return; }
    if (free_available(a)) { ESP_LOGE(TAG, "Action indisponible : %s", FA_ID[a]); return; }
    result_t *R = &last_result; memset(R, 0, sizeof *R);
    R->ev = -1; R->choice = -1; R->free_action = a; R->outcome_ok = -1; R->speaker = G.hero; R->expr = S_neutre;
    deltas_t *d = &R->deltas;
    const char *O = "action";
    int h = G.hero;
    const char *snd = "confirm";
    switch (a) {
    case 0: {
        bool recent = G.ch[t].a[A_talked] >= G.day - 2;
        if (bf_chars[t].kind == KIND_ANIMAL) G.ch[t].a[A_confiance] = clampi(G.ch[t].a[A_confiance] + 1, 0, 10);
        srel(d, t, h, recent ? 1 : 2, O); srel(d, h, t, 1, O);
        G.ch[t].a[A_mood] = clampi(G.ch[t].a[A_mood] + 1, 0, 10);
        G.ch[t].a[A_talked] = G.day;
        for (int k = 0; k < G.nmem; k++) {
            mem_t m = G.mem[k];
            if (m.a == t && m.b == h && (m.k == S_accusation || m.k == S_confiscation || m.k == S_insulte || m.k == S_rumeur)) {
                if (eng_get_rel(t, h) >= 2) sdo(d, F_forget, NUMV(t), NUMV(h), STRV(m.k), 3, O);
                break;
            }
        }
        talk_line(t, R); snd = "talk";
        break;
    }
    case 1: {
        int b = bf_chars[h].stats[0];
        if (b <= 3 && froll("rep", 100) < 40) { sres(d, R_ENERGY, 2, O); snprintf(R->text, sizeof R->text, "Tu tournes une vis. Puis une autre. Puis tu remets la première. Énergie +2 (par politesse)."); R->expr = S_triste; snd = "fail"; break; }
        int v = 4 + b * 2; sres(d, R_ENERGY, v, O);
        if (b >= 6) sdo(d, F_unset, STRV(S_panne_active), NUMV(0), NUMV(0), 1, O);
        snprintf(R->text, sizeof R->text, "Clé, graisse, patience : le générateur ronronne mieux. Énergie +%d.", v); R->expr = S_heureux; snd = "repair";
        break;
    }
    case 2: {
        int c = bf_chars[h].stats[4];
        if ((int)froll("f0", 100) < 35 + c * 5) {
            struct { uint16_t item; int w; bool ok; const char *text; } tab[8];
            int pa = bf_sym2arc[S_piece], cr = bf_sym2secret[S_derniere_tablette], cd = bf_sym2secret[S_dictaphone], n = 0;
            #define FT(it, ww, cond, tx) do { if (cond) { tab[n].item = it; tab[n].w = ww; tab[n].text = tx; n++; } } while (0)
            FT(S_cle_rouillee, 30, pa >= 0 && G.arcs[pa] >= 1 && !G.items[S_cle_rouillee] && !G.flags[S_piece_ouverte], "Sous une latte du dortoir : une clé rouillée, gravée « P.I. ».");
            FT(S_cafe, 14, G.flags[S_cafe_disparu] && !G.flags[S_cafe_retrouve], "Derrière le chauffe-eau : un paquet de café ! Quelqu'un l'avait planqué.");
            FT(S_chocolat, 10, cr < 0 || !G.secrets[cr], "Dans une boîte à chaussures : LA dernière tablette de chocolat.");
            FT(S_piles, 18, true, "Un sachet de piles. Certaines marchent peut-être.");
            FT(S_medicaments, 14, true, "Une trousse de secours encore scellée. Précieux.");
            FT(S_pieces, 16, true, "Un carton de pièces détachées. Éric et Didier vont se battre pour.");
            FT(S_bibelot, 12, true, "Un bibelot en forme de chat qui salue. Inutile. Donc vendable.");
            FT(S_dictaphone, 6, cd < 0 || !G.secrets[cd], "Un vieux dictaphone. Dessus, une voix enregistre un discours de chef… daté de 1987.");
            #undef FT
            int tot = 0; for (int k = 0; k < n; k++) tot += tab[k].w;
            int r = froll("f1", tot), pk = 0;
            for (int k = 0; k < n; k++) { if (r < tab[k].w) { pk = k; break; } r -= tab[k].w; }
            ctx_t x = sctx(d, O); val_t ia[1] = { STRV(tab[pk].item) }; assign_call(&x, F_item, ia, 1, 1);
            if (tab[pk].item == S_cafe) sdo(d, F_set, STRV(S_cafe_retrouve), NUMV(0), NUMV(0), 1, O);
            if (tab[pk].item == S_chocolat) sdo(d, F_secret, STRV(S_derniere_tablette), NUMV(0), NUMV(0), 1, O);
            if (tab[pk].item == S_dictaphone) sdo(d, F_secret, STRV(S_dictaphone), NUMV(0), NUMV(0), 1, O);
            snprintf(R->text, sizeof R->text, "%s", tab[pk].text); R->expr = S_surpris; snd = "item";
            break;
        }
        int k = froll("f2", 2) ? R_FOOD : R_WATER;
        sres(d, k, 5, O);
        snprintf(R->text, sizeof R->text, "%s", k == R_FOOD ? "Pas de trésor, mais trois conserves sans étiquette. Nourriture +5. Surprise au dîner." : "Pas de trésor, mais un bidon d'eau oublié. Eau +5.");
        snd = "item";
        break;
    }
    case 3: {
        ctx_t x = sctx(d, O); val_t ha[1] = { NUMV(h) }; assign_call(&x, F_hp, ha, 1, 3);
        G.ch[h].a[A_mood] = clampi(G.ch[h].a[A_mood] + 2, 0, 10);
        if (G.ch[h].a[A_malade] && froll("rest", 100) < 60) G.ch[h].a[A_malade] = 0;
        snprintf(R->text, sizeof R->text, "Tu t'allonges sur un lit de camp qui grince. Le plafond est fascinant. Santé +3."); R->expr = S_triste; snd = "rest";
        break;
    }
    case 4: {
        sres(d, R_FOOD, -6, O); sres(d, R_MORALE, 6, O);
        int8_t L[NCHAR]; int m = lowest_mood(NCHAR, h, L);
        if (m) { G.ch[L[0]].a[A_mood] = clampi(G.ch[L[0]].a[A_mood] + 2, 0, 10); srel(d, L[0], h, 2, O); R->speaker = L[0]; snprintf(R->text, sizeof R->text, "Double ration pour tout le monde ! %s, qui broyait du noir, te serre dans ses bras. Moral +6.", eng_name(L[0])); }
        else snprintf(R->text, sizeof R->text, "Double ration ! Moral +6.");
        R->expr = S_heureux; snd = "cheers";
        break;
    }
    case 5: {
        int v = 3 + bf_chars[h].stats[3] + (bf_chars[h].stats[5] >> 1);
        sres(d, R_SECURITY, v, O);
        snprintf(R->text, sizeof R->text, "Tu vérifies les verrous, la porte, les grilles. Deux fois. Sécurité +%d.", v); R->expr = S_mefiant; snd = "door";
        break;
    }
    case 6: {
        ctx_t x = sctx(d, O); val_t ia[1] = { STRV(S_medicaments) }; assign_call(&x, F_item, ia, 2, 1);
        sdo(d, F_heal, NUMV(t), NUMV(5), NUMV(0), 2, O);
        if (t != G.hero) srel(d, t, G.hero, 2, O);
        R->speaker = t; snprintf(R->text, sizeof R->text, "Vrais médicaments, vrai pansement : %s va beaucoup mieux (santé +5).", eng_name(t)); R->expr = S_heureux; snd = "heal";
        break;
    }
    case 7: use_skill(t, d, R); snd = NULL; break;
    }
    G.free_done = 1;
    G.stats.actions++;
    G.phase = PH_FREE_RESULT;
    if (snd) sfx(snd);
}
