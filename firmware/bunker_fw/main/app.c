// Port de ui/app.js : machine à écrans pilotée par 4 boutons (mêmes écrans, coordonnées, couleurs et textes).
#include <stdio.h>
#include <string.h>
#include "esp_heap_caps.h"
#include "gfx.h"
#include "portraits.h"
#include "backgrounds.h"
#include "audio.h"
#include "power.h"
#include "save.h"
#include "engine.h"
#include "app.h"
#ifdef ESP_PLATFORM
#include "esp_random.h"
#endif

#define BOX_Y 131
#define BOX_H (H - BOX_Y)
#define TXT_X 8
#define TXT_W (W - 16)

enum { SCR_TITLE, SCR_INTRO, SCR_GALLERY, SCR_SHEET, SCR_CONFIRMHERO, SCR_MISSION, SCR_DAYSTART, SCR_EVENT, SCR_RESULT, SCR_FREE, SCR_TARGET,
       SCR_FREERES, SCR_PAUSE, SCR_TEAM, SCR_COMPANIONS, SCR_JOURNAL, SCR_ARCS, SCR_INVENTORY, SCR_SECRETS, SCR_OPTIONS, SCR_MESSAGE, SCR_ENDING, SCR_HWTEST };

typedef struct {
    int screen, sel, page, idx, step, nsteps, mode, confirm, action, ntargets, pages;
    bool pick, new_ending;
    uint32_t t0, seed;
    int32_t typing, shown1000;          // typing : nb de caractères à afficher (0 = terminé) ; shown ×1000
    int voice_who, voice_last;
    const char *msg;
    int8_t targets[NCHAR];
    char label[96];
} scr_t;

static scr_t sc;
static scr_t stack[10];
static int sp;
static uint32_t t;                       // horloge de l'application (ms)
static char L[WRAP_MAX][WRAP_LEN];       // lignes temporaires (dessin)
static int fam[NCHAR], nfam, ext[NCHAR], next_;
static int cur_music = -2, cur_amb = -2;
static int bat_pct = -1;              // niveau de batterie affiché dans la pause

static const int SPEED_CPS[4] = { 30, 60, 120, 99999 };
static const char *const SPEED_N[4] = { "Lente", "Normale", "Rapide", "Instantanée" };
static const char *const STAT_SHORT[6] = { "BRI", "INT", "SOC", "PHY", "CHA", "S-F" };
static const char *const RES_LABEL[5] = { "Nourriture", "Eau", "Énergie", "Moral", "Sécurité" };
static const uint16_t RES_COL[5] = { HEXC(0xe0a040), HEXC(0x4aa8ff), HEXC(0xffe14a), HEXC(0xff6a8a), HEXC(0x8fd16a) };
static const char *const RES_ICON[5] = { "food", "water", "energy", "morale", "security" };

// ─────────────────────────── Outils ───────────────────────────
static int sym_find(const char *s) { for (int i = 0; i < NSYM; i++) if (!strcmp(bf_sym[i], s)) return i; return -1; }
static int ex(uint16_t sym) { int e = sym != NONE16 ? expr_index(bf_sym[sym]) : EX_NEUTRE; return e < 0 ? EX_NEUTRE : e; }
static int amb_of(const char *bg) { if (!bg) return -1; for (int i = 0; i < NAMB; i++) if (!strcmp(bf_ambiences[i].bg, bg)) return i; return -1; }
static void autosave(void) { if (G.phase != PH_ENDED) save_game(); for (int k = 0; k < NSECRET; k++) if (G.secrets[k]) bit_set(meta.secrets, k); meta_save(); }
static int diff_key(void) { return meta.difficulty >= 0 && meta.difficulty < bf_balance.ndiff ? meta.difficulty : bf_balance.default_diff; }
static const char *diff_label(int k) { return k >= 0 && k < bf_balance.ndiff ? bf_balance.diff_label[k] : "—"; }

static void upper(const char *s, char *o, int n)
{
    int k = 0;
    while (*s && k < n - 3) {
        unsigned char c = (unsigned char)*s;
        if (c >= 'a' && c <= 'z') { o[k++] = (char)(c - 32); s++; }
        else if (c == 0xC3 && (unsigned char)s[1] >= 0xA0 && (unsigned char)s[1] <= 0xBE && (unsigned char)s[1] != 0xB7) { o[k++] = (char)0xC3; o[k++] = (char)(s[1] - 0x20); s += 2; }
        else o[k++] = *s++;
    }
    o[k] = 0;
}
static int cp_len(const char *s) { int n = 0; for (; *s; s++) if (((unsigned char)*s & 0xC0) != 0x80) n++; return n; }
static int cp_bytes(const char *s, int n) { const char *p = s; while (*p && n > 0) { p++; while (((unsigned char)*p & 0xC0) == 0x80) p++; n--; } return (int)(p - s); }
static uint32_t cp_at(const char *s, int n) { int b = cp_bytes(s, n); const unsigned char *p = (const unsigned char *)s + b; return *p; }

// ─────────────────────────── Navigation ───────────────────────────
static void enter(void);
static void go(int screen, bool push)
{
    if (push && sp < 10) stack[sp++] = sc;
    memset(&sc, 0, sizeof sc);
    sc.screen = screen; sc.t0 = t; sc.voice_who = -1;
#ifdef BF_DEMO
    { extern const char *app_screen_name(int s); printf("DEMO écran=%s jour=%d phase=%d\n", app_screen_name(screen), G.day, G.phase); }
#endif
    enter();
}
static void back(void) { if (sp) sc = stack[--sp]; else go(SCR_TITLE, false); sfx("back"); }

// ─────────────────────────── Musique et ambiances ───────────────────────────
static int music_for(void)
{
    int n = sc.screen;
    bool in_game = G.phase != PH_ENDED && G.day > 0 && sp > 0;
    if ((n == SCR_TITLE || n == SCR_INTRO || n == SCR_GALLERY || n == SCR_SHEET || n == SCR_CONFIRMHERO || n == SCR_MISSION || n == SCR_SECRETS || n == SCR_MESSAGE) && !in_game) return TRACK_TITRE;
    if (n == SCR_ENDING) return G.ending.defeat ? TRACK_DEFAITE : TRACK_VICTOIRE;
    if (G.day == 0) return TRACK_TITRE;
    for (int r = 0; r < 5; r++) if (G.res[r] <= bf_balance.crisis[r]) return TRACK_TENSION;
    return TRACK_BUNKER;
}
static const char *place_for(void)
{
    switch (sc.screen) {
    case SCR_EVENT: return G.has_cur ? bf_events[G.cur.ev].bg : NULL;
    case SCR_RESULT: return last_result.ev >= 0 ? bf_events[last_result.ev].bg : "commune";
    case SCR_FREE: case SCR_FREERES: case SCR_TARGET: return "commune";
    case SCR_DAYSTART: return "dortoir";
    }
    return NULL;
}
static bool audio_paused;
static void update_music(void)
{
    if (audio_paused) return;
    int a = meta.music && meta.volume ? amb_of(place_for()) : -1;
    if (a != cur_amb) { cur_amb = a; audio_ambience(a); }
    int m = meta.music && meta.volume ? music_for() : -1;
    if (m != cur_music) { cur_music = m; audio_music(m); }
}

// ─────────────────────────── Texte « machine à écrire » et voix ───────────────────────────
static char (*typed_lines)[WRAP_LEN];
static int typed_n;
static void signature(int who, uint16_t expr)
{
    if (!meta.voices || who < 0) return;
    const char *id = bf_chars[who].voice.expr_sfx[ex(expr)];
    if (id) sfx(id);
}
static void start_typing(char (*lines)[WRAP_LEN], int n, int who, uint16_t expr)
{
    int c = 0; for (int i = 0; i < n; i++) c += cp_len(lines[i]);
    sc.shown1000 = 0; sc.typing = c;
    sc.voice_who = who; sc.voice_last = 0;
    typed_lines = lines; typed_n = n;
    if (who >= 0 && expr != NONE16) signature(who, expr);
}
// caractère k (rang dans le texte joint par des espaces)
static uint32_t typed_char(int k)
{
    for (int i = 0; i < typed_n; i++) { int l = cp_len(typed_lines[i]); if (k < l) return cp_at(typed_lines[i], k); k -= l + 1; if (k < 0) return ' '; }
    return 0;
}
static void draw_typed(char (*lines)[WRAP_LEN], int n, int x, int y, uint16_t col)
{
    int left = sc.typing ? sc.shown1000 / 1000 : 1 << 30;
    char buf[WRAP_LEN];
    for (int i = 0; i < n; i++) {
        int l = cp_len(lines[i]);
        if (left >= l) rtext(lines[i], x, y + i * RS.line, col);
        else if (left > 0) { int b = cp_bytes(lines[i], left); memcpy(buf, lines[i], b); buf[b] = 0; rtext(buf, x, y + i * RS.line, col); }
        left -= l;
    }
}
// nombre de lignes de lecture tenant dans une hauteur (avec un minimum)
static int rlines(int height) { int n = height / RS.line; return n < 2 ? 2 : n; }
// Texte de MENU (suit le réglage « Taille du texte ») : si trop large pour max_w, repli en gras taille normale
static int mtext_w(const char *s) { return rmeasure_n(s, (int)strlen(s)); }
static void mtext_c(const char *s, int cx, int y, uint16_t c, int max_w)
{
    if (mtext_w(s) <= max_w) { rtext(s, cx - mtext_w(s) / 2, y, c); return; }
    rstyle_t keep = RS; RS = (rstyle_t){ 2, 1, 12 };
    int w = mtext_w(s); rtext(s, cx - w / 2, y + (rglyph_h() < 15 && keep.s2 > 2 ? 2 : 0), c);
    RS = keep;
}
static void mtext(const char *s, int x, int y, uint16_t c, int max_w)
{
    if (mtext_w(s) <= max_w) { rtext(s, x, y, c); return; }
    rstyle_t keep = RS; RS = (rstyle_t){ 2, 1, 12 }; rtext(s, x, y + (keep.s2 > 2 ? 2 : 0), c); RS = keep;
}
// hauteur d'une ligne de menu : au moins base, au plus maxh
static int mrow(int base, int maxh) { int h = RS.line + 4; if (h < base) h = base; if (h > maxh) h = maxh; return h; }
static int mtext_h(void) { return rglyph_h(); }   // hauteur d'un glyphe de menu
static void hint(const char *s) { fill(0, H - 11, W, 11, C_INK); text_c(s, W >> 1, H - 11, C_GREY, 1, -1); }
static void blink_arrow(int x, int y) { if ((t >> 8) & 1) text("▼", x, y, C_AMBER, 1, -1); }

// ─────────────────────────── Icônes 8×8 (ui/gfx.js) ───────────────────────────
static void icon(const char *name, int x, int y, uint16_t c)
{
    static const struct { const char *n; const char *r[8]; } IC[] = {
        {"food", {"..####..", ".#oooo#.", "#oooooo#", "########", "#yyyyyy#", "#yyyyyy#", "#oooooo#", ".######."}},
        {"water", {"...#....", "...##...", "..#oo#..", ".#oooo#.", "#oooo#o#", "#ooooo##", ".#oooo#.", "..####.."}},
        {"energy", {"....##..", "...##...", "..##....", ".######.", "....##..", "...##...", "..##....", ".#......"}},
        {"morale", {".##..##.", "#oo##oo#", "#oooooo#", "#oooooo#", ".#oooo#.", "..#oo#..", "...##...", "........"}},
        {"security", {".######.", "#oooooo#", "#oo##oo#", "#o####o#", "#oo##oo#", ".#oooo#.", "..#oo#..", "...##..."}},
        {"hp", {"........", "..#..#..", ".##..##.", "########", "########", ".######.", "..####..", "...##..."}},
    };
    for (unsigned k = 0; k < sizeof IC / sizeof IC[0]; k++) if (!strcmp(IC[k].n, name)) {
        bool en = !strcmp(name, "energy");
        for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) {
            char ch = IC[k].r[j][i];
            if (ch == '#') pset(x + i, y + j, en ? c : C_INK);
            else if (ch == 'o') pset(x + i, y + j, c);
            else if (ch == 'y') pset(x + i, y + j, C_YELLOW);
        }
        return;
    }
}

// ─────────────────────────── HUD, scène, cadre de texte ───────────────────────────
static void draw_hud(void)
{
    char b[32];
    fill(0, 0, W, 18, C_STEEL0); fill(0, 17, W, 1, C_INK);
    snprintf(b, sizeof b, "J%d/%d", G.day, eng_len()); text(b, 3, 1, C_AMBER, 1, -1);
    eng_date_label(eng_story_day(), b, sizeof b); text(b, 3, 9, C_GREY, 1, -1);
    int x = 47;
    for (int r = 0; r < 5; r++) {
        int v = G.res[r]; bool warn = v <= bf_balance.crisis[r] && ((t >> 8) & 1);
        icon(RES_ICON[r], x, 1, warn ? C_RED : RES_COL[r]);
        snprintf(b, sizeof b, "%d", v); text(b, x + 10, 1, warn ? C_RED : C_WHITE, 1, -1);
        bar(x, 12, 36, 3, v, 100, warn ? C_RED : RES_COL[r], C_STEEL0);
        x += 39;
    }
}
static void portrait_card(int ci, int expr, int x, int y, int scale, bool talking)
{
    int S = portrait_size() * scale;
    card(x - 3, y - 3, S + 6, S + 6);
    if (ci < 0) { fill(x, y, S, S, C_STEEL1); text_c("?", x + S / 2, y + S / 2 - 5, C_GREY, 2, -1); return; }
    int dx = 0, dy = 0;
    if (expr == EX_FURIEUX) dx = ((t >> 6) & 1) ? 1 : -1;
    else if (expr == EX_PANIQUE) dx = (int)((t >> 5) % 3) - 1;
    else if (expr == EX_HILARE) dy = ((t >> 7) & 1) ? -1 : 0;
    else if (expr == EX_SURPRIS) dy = (t - sc.t0) < 200 ? -3 : 0;
    else dy = ((t >> 9) & 1) ? 0 : 1;
    bool talk = talking && ((t >> 7) & 1);
    set_clip(x, y, S, S);
    fill(x, y, S, S, C_BRICK0);
    portrait_draw(bf_chars[ci].portrait, expr, x + dx, y + dy, scale, false, talk);
    no_clip();
}
static void draw_scene(const char *bg, int speaker, int expr, const char *title, bool talking)
{
    draw_background(bg, 0, 18, W, BOX_Y - 18, t);
    if (speaker >= 0) {
        portrait_card(speaker, expr, 6, 22, 2, talking);
        const character_t *c = &bf_chars[speaker];
        int px = 126, pw = W - px - 4;
        fill(px, 24, pw, 13, C_PAPER); rect(px, 24, pw, 13, C_INK);
        text_c(c->prenom, px + pw / 2, 26, C_INK, 1, -1);
        int n = wrap(c->surnom, pw - 4, L, WRAP_MAX);
        fill(px, 37, pw, n * LINE + 3, C_INK);
        for (int i = 0; i < n; i++) text_c(L[i], px + pw / 2, 39 + i * LINE, C_AMBER, 1, -1);
    }
    if (title && *title) {
        int tw = measure(title, 1) + 10; if (tw > W - 8) tw = W - 8;
        int tx = speaker >= 0 ? W - tw - 4 : (W - tw) >> 1;
        fill(tx, BOX_Y - 15, tw, 13, C_INK); rect(tx, BOX_Y - 15, tw, 13, C_FRAME);
        text_c(title, tx + tw / 2, BOX_Y - 13, C_YELLOW, 1, -1);
    }
}
static void draw_box(void) { panel(0, BOX_Y, W, BOX_H, C_STEEL0, false); fill(2, BOX_Y + 2, W - 4, BOX_H - 4, C_BLACK); }

static const char *item_label(int sym)
{
    static const struct { const char *k, *v; } IL[] = {
        {"cafe", "Café"}, {"chocolat", "Chocolat"}, {"piles", "Piles"}, {"medicaments", "Médicaments"}, {"pieces", "Pièces détachées"}, {"bibelot", "Bibelot chat"},
        {"dictaphone", "Dictaphone"}, {"cle_rouillee", "Clé « P.I. »"}, {"fauteuil", "Fauteuil"}, {"trophee", "Trophée de pétanque"}, {"nain_jardin", "Nain de jardin"},
        {"reserve_secrete", "Réserve secrète"}, {"buche", "Bûche de Noël"}, {"page_carnet", "Page du carnet"}, {"cables", "Câbles"},
    };
    for (unsigned i = 0; i < sizeof IL / sizeof IL[0]; i++) if (!strcmp(IL[i].k, bf_sym[sym])) return IL[i].v;
    return bf_sym[sym];
}

// puces d'écarts (deltaChips)
static int delta_chips(const deltas_t *d, int x, int y, int max_w)
{
    struct { const char *ic, *txt; char t[24]; uint16_t c; } ch[24]; int n = 0;
    for (int r = 0; r < 5 && n < 24; r++) if (d->res[r]) { ch[n].ic = RES_ICON[r]; ch[n].txt = NULL; snprintf(ch[n].t, sizeof ch[n].t, "%s%d", d->res[r] > 0 ? "+" : "", d->res[r]); ch[n].c = d->res[r] > 0 ? C_PHOS : C_RED; n++; }
    if (d->hp && n < 24) { ch[n].ic = "hp"; ch[n].txt = NULL; snprintf(ch[n].t, sizeof ch[n].t, "%s%d", d->hp > 0 ? "+" : "", d->hp); ch[n].c = d->hp > 0 ? C_PHOS : C_RED; n++; }
    for (int i = 0; i < NCHAR && n < 24; i++) if (d->rel[i]) { ch[n].ic = NULL; ch[n].txt = bf_chars[i].prenom; snprintf(ch[n].t, sizeof ch[n].t, "%s%d", d->rel[i] > 0 ? "♥+" : "♥", d->rel[i]); ch[n].c = d->rel[i] > 0 ? C_PHOS : C_RED; n++; }
    for (int i = 0; i < d->nitems && n < 24; i++) if (d->item_d[i] > 0) { ch[n].ic = NULL; ch[n].txt = item_label(d->item_sym[i]); snprintf(ch[n].t, sizeof ch[n].t, "+%d", d->item_d[i]); ch[n].c = C_AMBER; n++; }
    if (d->secret && n < 24) { ch[n].ic = NULL; ch[n].txt = "Secret"; snprintf(ch[n].t, sizeof ch[n].t, "★"); ch[n].c = C_YELLOW; n++; }
    int cx = x, cy = y;
    for (int k = 0; k < n; k++) {
        int w = (ch[k].ic ? 10 : measure(ch[k].txt, 1) + 3) + measure(ch[k].t, 1) + 4;
        if (cx + w > x + max_w) { cx = x; cy += 11; }
        fill(cx, cy, w, 10, C_STEEL1);
        int tx = cx + 2;
        if (ch[k].ic) { int r = -1; for (int q = 0; q < 5; q++) if (ch[k].ic == RES_ICON[q]) r = q; icon(ch[k].ic, cx + 1, cy + 1, r >= 0 ? RES_COL[r] : C_RED); tx += 9; }
        else { text(ch[k].txt, tx, cy, C_GREY, 1, -1); tx += measure(ch[k].txt, 1) + 3; }
        text(ch[k].t, tx, cy, ch[k].c, 1, -1);
        cx += w + 3;
    }
    return cy + (n ? 11 : 0);
}

// ─────────────────────────── Tampons de texte des écrans de partie ───────────────────────────
#define PG_LINES 96
static char PL[PG_LINES][WRAP_LEN];       // lignes paginées (événement, résultat, bilan)
static int pg_start[24], pg_n[24], npg;    // pages : début et nombre de lignes dans PL
static int pl_used;
static void pg_reset(void) { npg = 0; pl_used = 0; }
// ajoute un texte découpé en pages de max_lines lignes ; renvoie le nombre de pages ajoutées
static int pg_add(const char *s, int max_lines, int width)
{
    static char tmp[WRAP_MAX][WRAP_LEN];
    int n = rwrap(s && *s ? s : "", width, tmp, WRAP_MAX), added = 0;
    if (!n) n = 1, tmp[0][0] = 0;
    for (int i = 0; i < n; i += max_lines) {
        if (npg >= 24) break;
        int k = n - i < max_lines ? n - i : max_lines;
        if (pl_used + k > PG_LINES) break;
        pg_start[npg] = pl_used; pg_n[npg] = k;
        for (int j = 0; j < k; j++) memcpy(PL[pl_used++], tmp[i + j], WRAP_LEN);
        npg++; added++;
    }
    return added;
}

// ═════════════ ÉCRAN TITRE ═════════════
enum { IT_CONT, IT_NEW, IT_CAST, IT_SECRETS, IT_OPTIONS };
static int title_items(int *out) { int n = 0; if (save_exists()) out[n++] = IT_CONT; out[n++] = IT_NEW; out[n++] = IT_CAST; out[n++] = IT_SECRETS; out[n++] = IT_OPTIONS; return n; }
static const char *const IT_LABEL[5] = { "Continuer", "Nouvelle partie", "Les 17 survivants", "Secrets & fins", "Options" };
static int gift_fam(void) { for (int k = 0; k < nfam; k++) if (fam[k] == BF_GIFT_CHAR) return k; return -1; }

static void draw_title(void)
{
    draw_background("commune", 0, 0, W, H, t);
    dither(0, 0, W, H, C_BLACK, 0);
    text_outline("BUNKER", W / 2 - measure("BUNKER", 3) / 2, 22, C_AMBER, C_INK, 3);
    text_outline("FAMILY", W / 2 - measure("FAMILY", 3) / 2, 52, C_YELLOW, C_INK, 3);
    char buf[220]; int gf = gift_fam();
    if (gf >= 0) { char up[64]; upper(bf_chars[fam[gf]].prenom, up, sizeof up); snprintf(buf, sizeof buf, "POUR %s", up); int w = measure(buf, 1) + 20; plate(buf, W / 2, 84, w < W - 20 ? w : W - 20); }
    else plate("SURVIE FAMILIALE", W / 2, 84, 120);
    const char *q = "« Survivre à la fin du monde, c'est facile. Survivre à sa famille, beaucoup moins. »";
    if (gf >= 0 && BF_GIFT_MESSAGE[0]) { snprintf(buf, sizeof buf, "%s %s", BF_GIFT_MESSAGE, q); q = buf; }
    int n = wrap(q, 200, L, WRAP_MAX);
    for (int i = 0; i < n && i < 3; i++) text_c(L[i], W / 2, 102 + i * LINE, C_SEPIA, 1, C_INK);
    int items[5], ni = title_items(items);
    int rh = mrow(13, 26), y0 = 204; if (y0 + ni * rh > H - 13) y0 = H - 13 - ni * rh;
    int k = (int)((t / 1600 + (gf > 0 ? gf : 0)) % nfam);
    if (y0 >= 200) for (int j = -1; j <= 1; j++) {      // défilé de portraits (masqué si le menu en grand caractères prend la place)
        int ci = fam[(k + j + nfam) % nfam], x = W / 2 - 28 + j * 64;
        card(x - 3, 134, 62, 62); fill(x, 137, 56, 56, C_BRICK0);
        portrait_draw(bf_chars[ci].portrait, j == 0 ? EX_HILARE : EX_NEUTRE, x, 137, 1, j != 0, false);
    }
    else if (y0 >= 182) for (int j = -2; j <= 2; j++) {   // défilé réduit (portraits 28 px) quand le menu est en grands caractères
        int ci = fam[(k + j + nfam) % nfam], x = W / 2 - 14 + j * 38;
        card(x - 3, 140, 34, 34); fill(x, 143, 28, 28, C_BRICK0);
        portrait_draw(bf_chars[ci].portrait, j == 0 ? EX_HILARE : EX_NEUTRE, x, 143, -2, j != 0, false);
    }
    for (int i = 0; i < ni; i++) {
        int y = y0 + i * rh; bool sel = i == sc.sel;
        if (sel) { fill(24, y - 1, W - 48, rh - 1, C_FRAME2); rect(24, y - 1, W - 48, rh - 1, C_FRAMEHI); }
        mtext_c(IT_LABEL[items[i]], W / 2, y + (rh - 1 - mtext_h()) / 2, sel ? C_YELLOW : C_PAPER2, W - 56);
    }
    hint("◀ ▶ choisir · VERT valider");
}
static void route(void);
static void continue_game(void)
{
    if (!load_game()) { go(SCR_MESSAGE, false); sc.msg = "Sauvegarde illisible : elle vient d'une autre version du jeu."; return; }
    sp = 0;
    route();
}
static void in_title(int b)
{
    int items[5], n = title_items(items);
    if (b == BTN_LEFT) { sc.sel = (sc.sel + n - 1) % n; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % n; sfx("click"); }
    if (b == BTN_OK) {
        int id = items[sc.sel];
        sfx("confirm");
        if (id == IT_NEW) go(SCR_INTRO, false);
        if (id == IT_CONT) continue_game();
        if (id == IT_CAST) { go(SCR_GALLERY, true); sc.pick = false; }
        if (id == IT_SECRETS) go(SCR_SECRETS, true);
        if (id == IT_OPTIONS) go(SCR_OPTIONS, true);
    }
}

// ═════════════ INTRO ═════════════
static void draw_intro(void)
{
    const intro_page_t *p = &bf_intro[sc.page];
    draw_background(p->bg, 0, 0, W, H, t);
    dither(0, 0, W, H, C_BLACK, 1);
    fill(0, 150, W, 100, C_BLACK);
    rect(4, 154, W - 8, 92, C_FRAME2);
    if (p->time) { char up[64]; upper(p->time, up, sizeof up); fill(0, 128, W, 14, C_INK); text_c(up, W / 2, 130, C_AMBER, 1, -1); }
    if (sc.idx != sc.page + 1) { pg_reset(); pg_add(p->text, rlines(88), W - 24); sc.idx = sc.page + 1; sc.step = 0; start_typing(&PL[pg_start[0]], pg_n[0], -1, NONE16); }
    int q = sc.step < npg ? sc.step : 0;
    char (*ln)[WRAP_LEN] = &PL[pg_start[q]];
    int n = pg_n[q], y0 = 200 - (n * RS.line) / 2, left = sc.typing ? sc.shown1000 / 1000 : 1 << 30;
    char buf[WRAP_LEN];
    for (int i = 0; i < n; i++) {
        int l = cp_len(ln[i]), x = W / 2 - rmeasure_n(ln[i], (int)strlen(ln[i])) / 2;
        if (left >= l) rtext(ln[i], x, y0 + i * RS.line, C_PAPER);
        else if (left > 0) { int bb = cp_bytes(ln[i], left); memcpy(buf, ln[i], bb); buf[bb] = 0; rtext(buf, x, y0 + i * RS.line, C_PAPER); }
        left -= l;
    }
    char pg[32]; snprintf(pg, sizeof pg, "%d/%d", sc.page + 1, NINTRO); text_r(pg, W - 6, 236, C_GREY, 1);
    hint(meta.intro_seen ? "VERT suite · ROUGE passer" : "VERT suite");
}
static void in_intro(int b)
{
    int gf = gift_fam();
    if (b == BTN_OK) {
        if (sc.typing) { sc.typing = 0; return; }
        sfx("click");
        if (sc.step < npg - 1) { sc.step++; start_typing(&PL[pg_start[sc.step]], pg_n[sc.step], -1, NONE16); return; }
        if (sc.page < NINTRO - 1) sc.page++;
        else { meta.intro_seen = 1; meta_save(); go(SCR_GALLERY, false); sc.pick = true; sc.sel = gf > 0 ? gf : 0; }
    }
    if (b == BTN_BACK) {
        if (meta.intro_seen) { go(SCR_GALLERY, false); sc.pick = true; sc.sel = gf > 0 ? gf : 0; sfx("back"); }
        else if (sc.page > 0) sc.page--;
    }
}

// ═════════════ GALERIE + FICHES ═════════════
static void draw_gallery(void)
{
    int ci = fam[sc.sel]; const character_t *c = &bf_chars[ci];
    char buf[200];
    clear(C_BRICK0);
    draw_background("commune", 0, 0, W, 150, t);
    dither(0, 0, W, 150, C_BLACK, 0);
    fill(0, 0, W, 14, C_INK);
    text_c(sc.pick ? "CHOISIS TON SURVIVANT" : "LES 17 SURVIVANTS", W / 2, 2, C_AMBER, 1, -1);
    text("◀", 6, 70, C_AMBER, 1, -1); text_r("▶", W - 6, 70, C_AMBER, 1);
    portrait_card(ci, (t - sc.t0) < 1500 ? EX_HEUREUX : EX_NEUTRE, W / 2 - 56, 20, 2, false);
    snprintf(buf, sizeof buf, "%s%s%s", c->prenom, c->nom[0] ? " " : "", c->nom);
    int pw = measure(buf, 1) + 16; plate(buf, W / 2, 136, pw < W - 10 ? pw : W - 10);
    int n = wrap(c->surnom, W - 16, L, WRAP_MAX);
    for (int k = 0; k < n; k++) text_c(L[k], W / 2, 150 + k * LINE, C_AMBER, 1, -1);
    int y = 152 + n * LINE;
    for (int k = 0; k < 6; k++) {
        int col = k % 2, row = k >> 1, x = 10 + col * 116, yy = y + row * 12;
        text(STAT_SHORT[k], x, yy, C_GREY, 1, -1);
        bar(x + 22, yy + 2, 70, 6, c->stats[k], 10, k == 4 ? C_YELLOW : C_PHOS, C_STEEL0);
        snprintf(buf, sizeof buf, "%d", c->stats[k]); text_r(buf, x + 108, yy, C_WHITE, 1);
    }
    y += 38;
    snprintf(buf, sizeof buf, "★ %s", c->skill_nom); text(buf, 8, y, C_YELLOW, 1, -1);
    snprintf(buf, sizeof buf, "%d/%d", sc.sel + 1, nfam); text(buf, 8, y + 12, C_GREY, 1, -1);
    snprintf(buf, sizeof buf, "« %s »", c->phrase); text_r(buf, W - 6, y + 12, C_SEPIA, 1);
    hint(sc.pick ? "◀ ▶ défiler · VERT fiche" : "◀ ▶ défiler · VERT fiche · ROUGE retour");
}
static void in_gallery(int b)
{
    if (b == BTN_LEFT) { sc.sel = (sc.sel + nfam - 1) % nfam; sc.t0 = t; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % nfam; sc.t0 = t; sfx("click"); }
    if (b == BTN_OK) { int i = fam[sc.sel]; bool pick = sc.pick; sfx("confirm"); go(SCR_SHEET, true); sc.idx = i; sc.pick = pick; }
    if (b == BTN_BACK) { if (sc.pick) { sp = 0; go(SCR_TITLE, false); sfx("back"); } else back(); }
}
static bool game_running(void) { return G.day > 0 && G.phase != PH_ENDED; }
static int sheet_npages(int ci) { return bf_chars[ci].npages + (game_running() && !sc.pick ? 1 : 0); }
static void sheet_page(int ci, int p, const char **h, char *tbuf, int tsz)
{
    const character_t *c = &bf_chars[ci];
    if (p < c->npages) { *h = c->page_h[p]; snprintf(tbuf, tsz, "%s", c->page_t[p]); return; }
    *h = "DANS CETTE PARTIE";
    const cstate_t *st = &G.ch[ci];
    char status[96] = ""; const char *fe = c->female ? "e" : "";
    if (st->a[A_blesse]) snprintf(status + strlen(status), sizeof status - strlen(status), "%sblessé%s", status[0] ? ", " : "", fe);
    if (st->a[A_malade]) snprintf(status + strlen(status), sizeof status - strlen(status), "%smalade", status[0] ? ", " : "");
    if (st->a[A_away]) snprintf(status + strlen(status), sizeof status - strlen(status), "%sabsent%s", status[0] ? ", " : "", fe);
    int rt = eng_get_rel(ci, G.hero), rf = eng_get_rel(G.hero, ci);
    snprintf(tbuf, tsz, "Santé : %d/10   Humeur : %d/10\nÉtat : %s\nSa confiance envers toi : %s%d\nTa confiance envers %s : %s%d%s",
             st->a[A_hp], st->a[A_mood], status[0] ? status : "en forme", rt > 0 ? "+" : "", rt, c->prenom, rf > 0 ? "+" : "", rf, G.leader == ci ? "\n★ CHEF DU BUNKER" : "");
}
// pages de fiche « à plat » : chaque page découpée en sous-pages selon la taille du texte ; renvoie le total
static int sheet_flat(int ci, int *lp, int *ls)
{
    char tb[900]; const char *h; int total = 0, maxl = rlines(174);
    *lp = 0; *ls = 0;
    for (int p = 0; p < sheet_npages(ci); p++) {
        sheet_page(ci, p, &h, tb, sizeof tb);
        int n = rwrap(tb, W - 14, L, WRAP_MAX), sub = n ? (n + maxl - 1) / maxl : 1;
        if (sc.page >= total && sc.page < total + sub) { *lp = p; *ls = sc.page - total; }
        total += sub;
    }
    return total;
}
static void draw_sheet(void)
{
    int ci = sc.idx; const character_t *c = &bf_chars[ci];
    char buf[160], tb[900]; const char *h;
    int lp, ls, np = sheet_flat(ci, &lp, &ls); if (sc.page >= np) { sc.page = 0; np = sheet_flat(ci, &lp, &ls); }
    sheet_page(ci, lp, &h, tb, sizeof tb);
    clear(C_BLACK);
    fill(0, 0, W, 62, C_BRICK1);
    portrait_card(ci, lp == 2 ? EX_HILARE : EX_NEUTRE, 6, 4, 1, false);
    snprintf(buf, sizeof buf, "%s%s%s", c->prenom, c->nom[0] ? " " : "", c->nom); text(buf, 70, 6, C_WHITE, 1, -1);
    int n = wrap(c->surnom, W - 76, L, WRAP_MAX);
    for (int k = 0; k < n && k < 2; k++) text(L[k], 70, 18 + k * LINE, C_AMBER, 1, -1);
    int o = 0;
    for (int k = 0; k < 6; k++) o += snprintf(buf + o, sizeof buf - o, "%s%s%d", k ? " " : "", STAT_SHORT[k], c->stats[k]);
    text(buf, 70, 44, C_GREY, 1, -1);
    panel(0, 64, W, H - 75, C_STEEL0, false);
    text_c(h, W / 2, 68, C_YELLOW, 1, -1);
    n = rwrap(tb, W - 14, L, WRAP_MAX);
    int maxl = rlines(174);
    for (int k = ls * maxl; k < n && k < (ls + 1) * maxl; k++) rtext(L[k], 7, 82 + (k - ls * maxl) * RS.line, L[k][0] == '+' ? C_PHOS : !strncmp(L[k], "−", 3) ? C_RED : C_PAPER);
    snprintf(buf, sizeof buf, "%d/%d", sc.page + 1, np); text_r(buf, W - 6, H - 22, C_GREY, 1);
    hint(sc.pick ? "◀ ▶ pages · VERT incarner · ROUGE retour" : "◀ ▶ pages · ROUGE retour");
}
static uint32_t new_seed(void)
{
#ifdef ESP_PLATFORM
    return esp_random();
#else
    return 0x5eed0000u ^ (t * 7919u);
#endif
}
static void in_sheet(int b)
{
    int lp, ls, n = sheet_flat(sc.idx, &lp, &ls);
    if (b == BTN_LEFT) { sc.page = (sc.page + n - 1) % n; sfx("click"); }
    if (b == BTN_RIGHT) { sc.page = (sc.page + 1) % n; sfx("click"); }
    if (b == BTN_BACK) back();
    if (b == BTN_OK && sc.pick) { int i = sc.idx; sfx("confirm"); go(SCR_CONFIRMHERO, true); sc.idx = i; sc.seed = new_seed(); }
}

// ═════════════ CONFIRMATION DU HÉROS ═════════════
static void draw_confirmhero(void)
{
    const character_t *c = &bf_chars[sc.idx];
    char buf[96];
    draw_background("sas", 0, 0, W, H, t);
    dither(0, 0, W, H, C_BLACK, 0);
    portrait_card(sc.idx, EX_HILARE, W / 2 - 56, 26, 2, false);
    upper(c->prenom, buf, sizeof buf); plate(buf, W / 2, 146, 120);
    bool big = mrow(18, 26) * 3 + 206 > H - 13;      // grands caractères : les options remontent, on condense le texte
    if (!big) { text_c("Survivre dans ce bunker", W / 2, 164, C_PAPER, 1, -1); text_c("avec toute la famille ?", W / 2, 175, C_PAPER, 1, -1); }
    snprintf(buf, sizeof buf, "Difficulté : %s (Options)", diff_label(diff_key())); text_c(buf, W / 2, big ? 164 : 190, C_GREY, 1, -1);
    static const char *const O[3] = { "Partie complète : 30 jours", "Partie express : 12 jours", "Changer de survivant" };
    int rh = mrow(18, 26), y0 = 206; if (y0 + 3 * rh > H - 13) y0 = H - 13 - 3 * rh;
    for (int i = 0; i < 3; i++) {
        int y = y0 + i * rh; bool sel = i == sc.sel;
        fill(12, y, W - 24, rh - 3, sel ? C_FRAME2 : C_STEEL1); rect(12, y, W - 24, rh - 3, sel ? C_FRAMEHI : C_INK);
        mtext_c(O[i], W / 2, y + (rh - 3 - mtext_h()) / 2, sel ? C_YELLOW : C_PAPER2, W - 32);
    }
    hint("◀ ▶ choisir · VERT valider · ROUGE retour");
}
static void in_confirmhero(int b)
{
    if (b == BTN_LEFT) { sc.sel = (sc.sel + 2) % 3; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % 3; sfx("click"); }
    if (b == BTN_BACK) back();
    if (b == BTN_OK) {
        if (sc.sel == 2) { back(); return; }
        sfx("fanfare");
        memset(journal, 0, sizeof journal);
        eng_new_game(sc.idx, sc.seed, sc.sel == 1 ? 12 : MAX_DAYS, diff_key(), meta.recent, meta.nrecent);
        meta.runs++; meta_save();
        sp = 0;
        go(SCR_MISSION, false);
    }
}

// ═════════════ TA MISSION ═════════════
static void draw_mission(void)
{
    char buf[200];
    draw_background("sas", 0, 0, W, H, t);
    dither(0, 0, W, H, C_BLACK, 0);
    fill(0, 0, W, 16, C_INK);
    text_c(sc.page == 0 ? "TA MISSION" : "COMMENT ON PERD", W / 2, 3, C_AMBER, 1, -1);
    if (sc.page == 0) {
        portrait_card(G.hero, EX_HEUREUX, 8, 24, 1, false);
        text(bf_chars[G.hero].prenom, 72, 26, C_WHITE, 1, -1);
        snprintf(buf, sizeof buf, "Survivre %d jours sous terre, avec toute ta famille.%s", eng_len(), eng_len() < MAX_DAYS ? " (Partie express : le temps passe plus vite !)" : "");
        int n = wrap(buf, W - 80, L, WRAP_MAX); for (int i = 0; i < n; i++) text(L[i], 72, 40 + i * LINE, C_YELLOW, 1, -1);
        int y = 92;
        text("Garde ces 5 jauges au-dessus de zéro :", 8, y, C_PAPER, 1, -1); y += 14;
        static const char *const D[5] = { "Nourriture : on mange chaque jour", "Eau : on boit chaque jour", "Énergie : le générateur", "Moral : la bonne humeur", "Sécurité : la porte et les murs" };
        for (int r = 0; r < 5; r++) { icon(RES_ICON[r], 10, y + 1, RES_COL[r]); text(D[r], 22, y, C_PAPER2, 1, -1); y += 12; }
        y += 4;
        n = wrap("Chaque jour : un événement à trancher, puis une action libre. Tes choix changent le bunker ET ce que les autres pensent de toi.", W - 16, L, WRAP_MAX);
        for (int i = 0; i < n; i++) { text(L[i], 8, y, C_SEPIA, 1, -1); y += LINE; }
    } else {
        int y = 26;
        static const struct { int r; const char *t; } LOSE[4] = { {0, "Plus de nourriture 3 jours : il faut fuir, affamés."}, {1, "Plus d'eau 2 jours : exode forcé."}, {3, "Moral à zéro : la famille se révolte contre toi."}, {4, "Sécurité à zéro : le bunker est perdu."} };
        for (int k = 0; k < 4; k++) { icon(RES_ICON[LOSE[k].r], 8, y + 1, C_RED); int n = wrap(LOSE[k].t, W - 30, L, WRAP_MAX); for (int i = 0; i < n; i++) text(L[i], 22, y + i * LINE, C_PAPER, 1, -1); y += 26; }
        y += 4;
        text("Tu peux aussi gagner AVANT le jour 30 :", 8, y, C_PHOS, 1, -1); y += 13;
        int n = wrap("un sauvetage par radio, une fuite par un tunnel… à toi de les découvrir.", W - 16, L, WRAP_MAX);
        for (int i = 0; i < n; i++) { text(L[i], 8, y, C_PAPER2, 1, -1); y += LINE; }
        y += 8;
        snprintf(buf, sizeof buf, "Au bout de 30 jours, ta fin dépend de tout ce que tu as fait : il y en a %d.", NEND);
        n = wrap(buf, W - 16, L, WRAP_MAX); for (int i = 0; i < n; i++) { text(L[i], 8, y, C_YELLOW, 1, -1); y += LINE; }
    }
    snprintf(buf, sizeof buf, "%d/2", sc.page + 1); text_r(buf, W - 6, H - 22, C_GREY, 1);
    hint(sc.page == 0 ? "VERT suite" : "VERT : commencer le jour 1");
}
static void in_mission(int b)
{
    if (b == BTN_BACK && sc.page > 0) { sc.page--; sfx("back"); return; }
    if (b != BTN_OK) return;
    sfx("confirm");
    if (sc.page == 0) { sc.page = 1; return; }
    route();
}

// ═════════════ DÉBUT DE JOURNÉE ═════════════
static struct { int8_t init; int16_t pg; } DS[16];
static void enter_daystart(void)
{
    pg_reset(); sc.nsteps = 1;
    for (int k = 0; k < day_bilan.ninit; k++) {
        int first = npg, np = pg_add(day_bilan.init[k].text, rlines(116), TXT_W);
        for (int p = 0; p < np && sc.nsteps < 16; p++) { DS[sc.nsteps].init = k; DS[sc.nsteps].pg = first + p; sc.nsteps++; }
    }
}
static void draw_daystart(void)
{
    char buf[200];
    draw_hud();
    if (sc.step == 0) {
        draw_background("dortoir", 0, 18, W, 112, t);
        dither(0, 18, W, 112, C_BLACK, 0);
        snprintf(buf, sizeof buf, "JOUR %d", G.day);
        text_outline(buf, W / 2 - measure(buf, 3) / 2, 40, C_AMBER, C_INK, 3);
        char dl[24], up[32]; eng_date_label(eng_story_day(), dl, sizeof dl); upper(dl, up, sizeof up);
        snprintf(buf, sizeof buf, "%s — %d jour(s) restant(s)", up, eng_len() - G.day); text_c(buf, W / 2, 72, C_SEPIA, 1, C_INK);
        if (G.leader >= 0) { snprintf(buf, sizeof buf, "Chef : %s", eng_name(G.leader)); text_c(buf, W / 2, 88, C_PAPER, 1, C_INK); }
        draw_box();
        int y = BOX_Y + 6;
        text("Bilan de la nuit :", TXT_X, y, C_YELLOW, 1, -1); y += 12;
        y = delta_chips(&day_bilan.deltas, TXT_X, y, TXT_W) + 2;
        for (int k = 0; k < day_bilan.nnotes && k < 4; k++) { int n = wrap(day_bilan.notes[k], TXT_W, L, WRAP_MAX); for (int i = 0; i < n; i++) { text(L[i], TXT_X, y, C_PAPER, 1, -1); y += LINE; } }
        if (day_bilan.crises) {
            y += 2; int o = snprintf(buf, sizeof buf, "CRISE : ");
            bool first = true; for (int r = 0; r < 5; r++) if (day_bilan.crises & (1 << r)) { o += snprintf(buf + o, sizeof buf - o, "%s%s", first ? "" : ", ", RES_LABEL[r]); first = false; }
            snprintf(buf + o, sizeof buf - o, " !");
            int n = wrap(buf, TXT_W, L, WRAP_MAX); for (int i = 0; i < n; i++) { text(L[i], TXT_X, y, (t >> 8) & 1 ? C_RED : C_ORANGE, 1, -1); y += LINE; }
        }
        if (G.day == 1) { int n = wrap("Un événement par jour, puis une action libre. Appui long ROUGE : pause, équipe, journal, sauvegarde.", TXT_W, L, WRAP_MAX); for (int i = 0; i < n; i++) { text(L[i], TXT_X, y + 4, C_GREY, 1, -1); y += LINE; } }
    } else {
        const initiative_out_t *it = &day_bilan.init[DS[sc.step].init];
        const character_t *c = it->who >= 0 ? &bf_chars[it->who] : NULL;
        draw_scene(it->who >= 0 ? "commune" : "couloir", it->who, ex(it->expr), c ? "Initiative" : "Dans la nuit…", false);
        draw_box();
        if (c) snprintf(buf, sizeof buf, "%s agit seul%s :", c->prenom, c->female ? "e" : ""); else snprintf(buf, sizeof buf, "Pendant la nuit…");
        text(buf, TXT_X, BOX_Y + 6, C_YELLOW, 1, -1);
        int pg = DS[sc.step].pg;
        for (int i = 0; i < pg_n[pg]; i++) rtext(PL[pg_start[pg] + i], TXT_X, BOX_Y + 20 + i * RS.line, C_PAPER);
    }
    blink_arrow(W - 12, H - 22);
    hint("VERT continuer · ROUGE long : pause");
}
static void in_daystart(int b)
{
    if (b != BTN_OK) return;
    sfx("click");
    if (sc.step < sc.nsteps - 1) { sc.step++; return; }
    route();
}

// ═════════════ ÉVÉNEMENT ═════════════
static event_view_t EV;
static char ev_title[120];
static void enter_event(void)
{
    eng_current_event(&EV);
    const event_t *ev = &bf_events[EV.ev];
    eng_fmt(ev->title, &G.cur.bind, ev_title, sizeof ev_title);
    pg_reset();
    static char pt[1024];
    for (int k = 0; k < ev->npages; k++) {
        txt_t tx = ev->pages[k];
        const char *s = tx.vslot != NONE16 ? bf_vstr[bf_vslot[tx.vslot].sbase + G.cur.vi[k]] : tx.s;
        eng_fmt(s, &G.cur.bind, pt, sizeof pt);
        pg_add(pt, rlines(108), TXT_W);
    }
    sc.mode = 0; sc.confirm = 0; sc.page = 0;
    start_typing(&PL[pg_start[0]], pg_n[0], EV.speaker, EV.expr);
    sc.sel = 0; for (int i = 0; i < EV.nchoices; i++) if (EV.choices[i].enabled) { sc.sel = i; break; }
}
static void draw_choices(void)
{
    static const char LET[] = "ABCDEFGH";
    static char cl[8][6][WRAP_LEN]; int cn[8];
    char buf[220];
    for (int i = 0; i < EV.nchoices; i++) {
        const choice_view_t *c = &EV.choices[i];
        char ch[24] = "";
        if (c->chance100 >= 0 && c->enabled) { if (c->chance100 % 100) snprintf(ch, sizeof ch, "  (%d.%d%%)", c->chance100 / 100, (c->chance100 % 100) / 10); else snprintf(ch, sizeof ch, "  (%d%%)", c->chance100 / 100); }
        snprintf(buf, sizeof buf, "%c. %s%s", LET[i], c->label, ch);
        cn[i] = rwrap(buf, TXT_W - 10, cl[i], 6);
    }
    int avail = BOX_H - 30, start = 0;
    for (;;) { int h = 0; for (int k = start; k <= sc.sel; k++) h += cn[k] * RS.line + 3; if (h <= avail || start >= sc.sel) break; start++; }
    int y = BOX_Y + 5;
    for (int k = start; k < EV.nchoices; k++) {
        int h = cn[k] * RS.line + 3;
        if (y + h > BOX_Y + 5 + avail) break;
        bool sel = k == sc.sel; const choice_view_t *c = &EV.choices[k];
        if (sel) { fill(4, y - 1, W - 8, h, sc.confirm ? C_RUST1 : C_FRAME2); rect(4, y - 1, W - 8, h, C_FRAMEHI); text("▶", 7, y, C_YELLOW, 1, -1); }
        for (int j = 0; j < cn[k]; j++) rtext(cl[k][j], 15, y + j * RS.line, !c->enabled ? C_STEEL3 : c->skill ? C_YELLOW : sel ? C_WHITE : C_PAPER2);
        y += h;
    }
    if (start > 0) text_r("▲", W - 6, BOX_Y + 4, C_AMBER, 1);
    const choice_view_t *cur = &EV.choices[sc.sel];
    if (sc.confirm) hint("Confirmer ? VERT oui · ROUGE non");
    else if (!cur->enabled) hint(cur->reason && cur->reason[0] ? cur->reason : "Indisponible");
    else hint("◀ ▶ choisir · VERT décider · ROUGE relire");
}
static void draw_event(void)
{
    draw_hud();
    draw_scene(bf_events[EV.ev].bg, EV.speaker, ex(EV.expr), ev_title, sc.mode == 0 && sc.typing);
    draw_box();
    if (sc.mode == 0) {
        draw_typed(&PL[pg_start[sc.page]], pg_n[sc.page], TXT_X, BOX_Y + 6, C_PAPER);
        if (!sc.typing) blink_arrow(W - 12, H - 22);
        if (npg > 1) { char b[32]; snprintf(b, sizeof b, "%d/%d", sc.page + 1, npg); text_r(b, W - 16, H - 22, C_STEEL3, 1); }
        hint("VERT suite · ROUGE page précédente");
    } else draw_choices();
}
static void enter_result(void);
static void in_event(int b)
{
    if (sc.mode == 0) {
        if (b == BTN_OK) {
            if (sc.typing) { sc.typing = 0; return; }
            sfx("click");
            if (sc.page < npg - 1) { sc.page++; start_typing(&PL[pg_start[sc.page]], pg_n[sc.page], EV.speaker, NONE16); }
            else sc.mode = 1;
        }
        if (b == BTN_BACK && sc.page > 0) { sc.page--; sc.typing = 0; sfx("back"); }
        if (b == BTN_RIGHT && !sc.typing && sc.page == npg - 1) sc.mode = 1;
        return;
    }
    int n = EV.nchoices;
    if (sc.confirm) {
        if (b == BTN_OK) { eng_choose(EV.choices[sc.sel].i); autosave(); go(SCR_RESULT, false); }
        if (b == BTN_BACK || b == BTN_LEFT || b == BTN_RIGHT) { sc.confirm = 0; sfx("back"); }
        return;
    }
    if (b == BTN_LEFT) { sc.sel = (sc.sel + n - 1) % n; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % n; sfx("click"); }
    if (b == BTN_BACK) { sc.mode = 0; sc.page = 0; sc.typing = 0; sfx("back"); }
    if (b == BTN_OK) { if (!EV.choices[sc.sel].enabled) { sfx("fail"); return; } sc.confirm = 1; sfx("select"); }
}

// ═════════════ RÉSULTAT ═════════════
typedef struct { int8_t speaker; uint16_t expr; int pg; bool deltas, outcome, reaction; } rstep_t;
static rstep_t RST[16];
static void enter_result(void)
{
    const result_t *r = &last_result;
    pg_reset(); sc.nsteps = 0;
    int first = npg, np = pg_add(r->text[0] ? r->text : "…", rlines(r->outcome_ok >= 0 ? 66 : 77), TXT_W);
    for (int i = 0; i < np && sc.nsteps < 16; i++) RST[sc.nsteps++] = (rstep_t){ r->speaker, r->expr, first + i, i == np - 1, i == 0 && r->outcome_ok >= 0, false };
    for (int k = 0; k < r->nreac; k++) {
        int p = npg, n = pg_add(r->reac[k].text, rlines(88), TXT_W);
        for (int q = 0; q < n && sc.nsteps < 16; q++) RST[sc.nsteps++] = (rstep_t){ r->reac[k].who, r->reac[k].expr, p + q, false, false, true };
    }
    sc.step = 0;
    start_typing(&PL[pg_start[RST[0].pg]], pg_n[RST[0].pg], RST[0].speaker, RST[0].expr);
}
static void draw_result(void)
{
    const rstep_t *st = &RST[sc.step];
    const result_t *r = &last_result;
    draw_hud();
    draw_scene(r->ev >= 0 ? bf_events[r->ev].bg : "commune", st->speaker, ex(st->expr), st->reaction ? "Réaction" : "Conséquences", sc.typing);
    draw_box();
    int y = BOX_Y + 6; char b[64];
    if (st->outcome) { snprintf(b, sizeof b, r->outcome_ok ? "RÉUSSITE (%d%%)" : "ÉCHEC (%d%%)", r->outcome_p); text(b, TXT_X, y, r->outcome_ok ? C_PHOS : C_RED, 1, -1); y += 12; }
    if (st->reaction && st->speaker >= 0) { snprintf(b, sizeof b, "%s :", bf_chars[st->speaker].prenom); text(b, TXT_X, y, C_YELLOW, 1, -1); y += 12; }
    draw_typed(&PL[pg_start[st->pg]], pg_n[st->pg], TXT_X, y, C_PAPER);
    y += pg_n[st->pg] * RS.line + 4;
    if (st->deltas && !sc.typing) delta_chips(&r->deltas, TXT_X, y, TXT_W);
    bool last = sc.step == sc.nsteps - 1;
    if (last && eng_can_planb() && !sc.typing) {
        static const char *const O[2] = { "Continuer", "★ PLAN B" };
        for (int i = 0; i < 2; i++) {
            int x = 12 + i * 112; bool sel = i == sc.sel;
            fill(x, H - 30, 104, 15, sel ? C_FRAME2 : C_STEEL1); rect(x, H - 30, 104, 15, sel ? C_FRAMEHI : C_INK);
            text_c(O[i], x + 52, H - 27, sel ? C_YELLOW : C_PAPER2, 1, -1);
        }
        hint("Plan B : annule ce choix (1 fois / partie)");
    } else { if (!sc.typing) blink_arrow(W - 12, H - 22); hint("VERT continuer"); }
}
static void in_result(int b)
{
    if (sc.typing) { if (b == BTN_OK) sc.typing = 0; return; }
    bool last = sc.step == sc.nsteps - 1;
    if (last && eng_can_planb() && (b == BTN_LEFT || b == BTN_RIGHT)) { sc.sel ^= 1; sfx("click"); return; }
    if (b != BTN_OK) return;
    if (!last) { sc.step++; const rstep_t *st = &RST[sc.step]; start_typing(&PL[pg_start[st->pg]], pg_n[st->pg], st->speaker, st->expr); sfx("click"); return; }
    if (eng_can_planb() && sc.sel == 1) { eng_planb(); autosave(); go(SCR_EVENT, false); sc.mode = 1; return; }
    eng_continue_after_result();
    autosave();
    route();
}

// ═════════════ ACTION LIBRE ═════════════
static free_view_t FA[8];
static const char *const FA_HELP[9] = { "Confiance +, humeur +, indices.", "Énergie + selon ton Bricolage.", "Objets, réserves, secrets (Chance).", "Ta santé +3, ton humeur +2.",
    "Nourriture −6 → moral + et un proche ravi.", "Sécurité + selon ton Physique.", "Utilise 1 trousse : santé +5, guérit.", "Ta compétence spéciale.", "Passer au jour suivant sans action." };
static void on_ending(void);
static void next_day(void)
{
    eng_end_day();
    if (G.phase == PH_ENDED) { on_ending(); return; }
    route();
}
static bool needs_target(int a) { if (a == 7) { uint16_t c = bf_chars[G.hero].skill_cat; return c == S_comfort || c == S_heal; } return FA[a].target != 0; }
static void draw_free(void)
{
    eng_free_actions(FA);
    draw_hud();
    draw_scene("commune", G.hero, EX_NEUTRE, "Action libre", false);
    draw_box();
    int n = 9, rh = mrow(12, 23), per = (BOX_H - 16) / rh; if (per > n) per = n;
    int start = sc.sel - per / 2; if (start > n - per) start = n - per; if (start < 0) start = 0;
    for (int k = 0; k < per && start + k < n; k++) {
        int i = start + k, y = BOX_Y + 5 + k * rh; bool on = i == sc.sel;
        bool en = i == 8 ? true : FA[i].enabled;
        int ty = y + (rh - 1 - mtext_h()) / 2;
        if (on) { fill(4, y - 1, W - 8, rh, C_FRAME2); rect(4, y - 1, W - 8, rh, C_FRAMEHI); text("▶", 7, ty + (mtext_h() - 10) / 2, C_YELLOW, 1, -1); }
        mtext(i == 8 ? "Finir la journée" : FA[i].label, 15, ty, !en ? C_STEEL3 : i == 7 ? C_YELLOW : on ? C_WHITE : C_PAPER2, W - 22);
    }
    if (start > 0) text_r("▲", W - 6, BOX_Y + 4, C_AMBER, 1);
    if (start + per < n) text_r("▼", W - 6, H - 22, C_AMBER, 1);
    hint(sc.sel == 8 ? FA_HELP[8] : FA[sc.sel].enabled ? FA_HELP[sc.sel] : FA[sc.sel].reason);
}
static void enter_freeres(void);
static void in_free(int b)
{
    int n = 9;
    eng_free_actions(FA);
    if (b == BTN_LEFT) { sc.sel = (sc.sel + n - 1) % n; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % n; sfx("click"); }
    if (b == BTN_OK) {
        int a = sc.sel;
        if (a == 8) { sfx("confirm"); next_day(); return; }
        if (!FA[a].enabled) { sfx("fail"); return; }
        if (needs_target(a)) {
            int8_t tg[NCHAR]; int nt = eng_free_targets(a, tg);
            if (!nt) { sfx("fail"); return; }
            char lab[96]; snprintf(lab, sizeof lab, "%s", FA[a].label);
            go(SCR_TARGET, true); sc.action = a; sc.ntargets = nt; memcpy(sc.targets, tg, nt); snprintf(sc.label, sizeof sc.label, "%s", lab);
            return;
        }
        eng_do_free(a, -1); autosave(); go(SCR_FREERES, false);
    }
}
static void draw_target(void)
{
    int ci = sc.targets[sc.sel]; const character_t *c = &bf_chars[ci]; const cstate_t *st = &G.ch[ci];
    char b[96];
    draw_hud();
    draw_background("commune", 0, 18, W, BOX_Y - 18, t);
    fill(0, 20, W, 12, C_INK); text_c(sc.label, W / 2, 21, C_YELLOW, 1, -1);
    text("◀", 8, 76, C_AMBER, 1, -1); text_r("▶", W - 8, 76, C_AMBER, 1);
    portrait_card(ci, st->a[A_mood] <= 3 ? EX_TRISTE : EX_NEUTRE, W / 2 - 28, 40, 1, false);
    plate(c->prenom, W / 2, 104, 100);
    draw_box();
    int rel = eng_get_rel(ci, G.hero), y = BOX_Y + 6;
    icon("hp", TXT_X, y + 1, C_RED); bar(TXT_X + 11, y + 3, 60, 5, st->a[A_hp], 10, C_RED, C_STEEL0); snprintf(b, sizeof b, "%d/10", st->a[A_hp]); text(b, TXT_X + 76, y, C_WHITE, 1, -1);
    icon("morale", 122, y + 1, RES_COL[3]); bar(133, y + 3, 60, 5, st->a[A_mood], 10, RES_COL[3], C_STEEL0); snprintf(b, sizeof b, "%d/10", st->a[A_mood]); text(b, 198, y, C_WHITE, 1, -1);
    y += 14;
    snprintf(b, sizeof b, "Confiance envers toi : %s%d", rel > 0 ? "+" : "", rel); text(b, TXT_X, y, rel >= 0 ? C_PHOS : C_RED, 1, -1); y += 12;
    if (st->a[A_blesse] || st->a[A_malade]) {
        snprintf(b, sizeof b, "État : %s%s%s", st->a[A_blesse] ? (c->female ? "blessée" : "blessé") : "", st->a[A_blesse] && st->a[A_malade] ? ", " : "", st->a[A_malade] ? "malade" : "");
        text(b, TXT_X, y, C_ORANGE, 1, -1);
    }
    snprintf(b, sizeof b, "%d/%d", sc.sel + 1, sc.ntargets); text(b, TXT_X, H - 24, C_GREY, 1, -1);
    hint("◀ ▶ qui ? · VERT valider · ROUGE annuler");
}
static void in_target(int b)
{
    int n = sc.ntargets;
    if (b == BTN_LEFT) { sc.sel = (sc.sel + n - 1) % n; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % n; sfx("click"); }
    if (b == BTN_BACK) back();
    if (b == BTN_OK) { int a = sc.action, tg = sc.targets[sc.sel]; eng_do_free(a, tg); if (sp) sp--; autosave(); go(SCR_FREERES, false); }
}
static void enter_freeres(void)
{
    pg_reset(); pg_add(last_result.text, rlines(88), TXT_W);
    start_typing(&PL[0], pg_n[0], last_result.speaker, last_result.expr);
}
static void draw_freeres(void)
{
    const result_t *r = &last_result;
    draw_hud();
    draw_scene("commune", r->speaker >= 0 ? r->speaker : G.hero, ex(r->expr), "Action libre", sc.typing);
    draw_box();
    draw_typed(&PL[0], pg_n[0], TXT_X, BOX_Y + 6, C_PAPER);
    if (!sc.typing) { delta_chips(&r->deltas, TXT_X, BOX_Y + 10 + pg_n[0] * RS.line, TXT_W); blink_arrow(W - 12, H - 22); }
    hint(G.day >= eng_len() ? "VERT : dernière nuit…" : "VERT : fin de la journée");
}
static void in_freeres(int b)
{
    if (b != BTN_OK) return;
    if (sc.typing) { sc.typing = 0; return; }
    sfx("confirm");
    next_day();
}

// ═════════════ PAUSE & DOSSIERS ═════════════
static const char *const PAUSE_IT[9] = { "Reprendre", "Équipe", "Compagnons", "Journal", "Intrigues", "Inventaire & secrets", "Sauvegarder", "Options", "Menu principal" };
static void draw_pause(void)
{
    char b[96];
    clear(C_BLACK);
    panel(20, 30, W - 40, 220, C_STEEL1, true);
    text_c("PAUSE", W / 2, 38, C_AMBER, 2, -1);
    if (bat_pct >= 0) snprintf(b, sizeof b, "%s · Jour %d/%d · Batterie %d %%", eng_name(G.hero), G.day, eng_len(), bat_pct);
    else snprintf(b, sizeof b, "%s · Jour %d/%d", eng_name(G.hero), G.day, eng_len());
    text_c(b, W / 2, 60, bat_pct >= 0 && bat_pct <= 15 ? C_ORANGE : C_GREY, 1, -1);
    int rh = mrow(17, 22);
    for (int i = 0; i < 9; i++) {
        int y = 72 + i * rh; bool sel = i == sc.sel;
        fill(28, y - 2, W - 56, rh - 2, sel ? C_FRAME2 : C_STEEL0);
        if (sel) rect(28, y - 2, W - 56, rh - 2, C_FRAMEHI);
        mtext_c(PAUSE_IT[i], W / 2, y - 2 + (rh - 2 - mtext_h()) / 2, sel ? C_YELLOW : C_PAPER2, W - 64);
    }
    if (sc.msg) text_c(sc.msg, W / 2, 236, C_PHOS, 1, -1);
    hint("◀ ▶ · VERT ouvrir · ROUGE reprendre");
}
static void in_pause(int b)
{
    if (b == BTN_LEFT) { sc.sel = (sc.sel + 8) % 9; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % 9; sfx("click"); }
    if (b == BTN_BACK) { back(); return; }
    if (b != BTN_OK) return;
    sfx("confirm");
    switch (sc.sel) {
    case 0: back(); break;
    case 1: go(SCR_TEAM, true); break;
    case 2: go(SCR_COMPANIONS, true); break;
    case 3: go(SCR_JOURNAL, true); break;
    case 4: go(SCR_ARCS, true); break;
    case 5: go(SCR_INVENTORY, true); break;
    case 6: autosave(); sc.msg = "Partie sauvegardée."; break;
    case 7: go(SCR_OPTIONS, true); break;
    case 8: autosave(); sp = 0; go(SCR_TITLE, false); break;
    }
}
static void draw_team(void)
{
    int ci = fam[sc.sel]; const character_t *c = &bf_chars[ci]; const cstate_t *st = &G.ch[ci];
    char b[200];
    clear(C_BLACK);
    fill(0, 0, W, 14, C_INK); snprintf(b, sizeof b, "ÉQUIPE — %d/%d", sc.sel + 1, nfam); text_c(b, W / 2, 2, C_AMBER, 1, -1);
    for (int kk = 0; kk < nfam; kk++) {
        int k = fam[kk], x = 4 + (kk % 9) * 26, y = 18 + (kk / 9) * 30;
        rect(x - 1, y - 1, 26, 26, k == ci ? C_FRAMEHI : C_STEEL2);
        portrait_draw(bf_chars[k].portrait, G.ch[k].a[A_mood] <= 3 ? EX_TRISTE : EX_NEUTRE, x, y, -2, G.ch[k].a[A_away] > 0, false);
        if (k == G.hero) text("★", x + 1, y + 16, C_YELLOW, 1, -1);
        if (k == G.leader) text("♥", x + 17, y + 16, C_AMBER, 1, -1);
        if (G.ch[k].a[A_blesse] || G.ch[k].a[A_malade]) fill(x + 20, y + 1, 4, 4, C_RED);
    }
    panel(0, 80, W, H - 91, C_STEEL0, false);
    portrait_card(ci, EX_NEUTRE, 8, 88, 1, false);
    snprintf(b, sizeof b, "%s%s%s", c->prenom, c->nom[0] ? " " : "", c->nom); text(b, 72, 88, C_WHITE, 1, -1);
    int n = wrap(c->surnom, W - 78, L, WRAP_MAX); for (int k = 0; k < n && k < 2; k++) text(L[k], 72, 100 + k * LINE, C_AMBER, 1, -1);
    int y = 124;
    icon("hp", 72, y, C_RED); bar(84, y + 2, 50, 5, st->a[A_hp], 10, C_RED, C_STEEL0);
    icon("morale", 142, y, RES_COL[3]); bar(154, y + 2, 50, 5, st->a[A_mood], 10, RES_COL[3], C_STEEL0);
    y = 152;
    if (ci != G.hero) {
        int a = eng_get_rel(ci, G.hero), b2 = eng_get_rel(G.hero, ci);
        snprintf(b, sizeof b, "Confiance envers toi : %s%d", a > 0 ? "+" : "", a); text(b, 8, y, a >= 0 ? C_PHOS : C_RED, 1, -1); y += 12;
        snprintf(b, sizeof b, "Ta confiance : %s%d", b2 > 0 ? "+" : "", b2); text(b, 8, y, C_PAPER2, 1, -1); y += 12;
        int o = 0; uint16_t seen[8]; int ns = 0;
        for (int m = 0; m < G.nmem; m++) if (G.mem[m].a == ci && G.mem[m].b == G.hero) {
            bool dup = false; for (int q = 0; q < ns; q++) if (seen[q] == G.mem[m].k) dup = true;
            if (!dup && ns < 8) { seen[ns++] = G.mem[m].k; o += snprintf(b + o, sizeof b - o, "%s%s", o ? ", " : "Se souvient : ", bf_sym[G.mem[m].k]); }
        }
        if (ns) { text(b, 8, y, C_ORANGE, 1, -1); y += 12; }
    } else { text("C'est toi !", 8, y, C_YELLOW, 1, -1); y += 12; }
    const char *fe = c->female ? "e" : "";
    int o = 0; b[0] = 0;
    if (st->a[A_blesse]) o += snprintf(b + o, sizeof b - o, "%sblessé%s", o ? ", " : "État : ", fe);
    if (st->a[A_malade]) o += snprintf(b + o, sizeof b - o, "%smalade", o ? ", " : "État : ");
    if (st->a[A_away]) o += snprintf(b + o, sizeof b - o, "%sabsent%s (retour J%d)", o ? ", " : "État : ", fe, st->a[A_away]);
    if (o) { text(b, 8, y, C_ORANGE, 1, -1); y += 12; }
    if (G.leader == ci) text("♥ Chef du bunker", 8, y, C_AMBER, 1, -1);
    hint("◀ ▶ · VERT fiche · ROUGE retour");
}
static void in_team(int b)
{
    if (b == BTN_LEFT) { sc.sel = (sc.sel + nfam - 1) % nfam; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % nfam; sfx("click"); }
    if (b == BTN_BACK) back();
    if (b == BTN_OK) { int i = fam[sc.sel]; go(SCR_SHEET, true); sc.idx = i; sc.pick = false; }
}
static bool companion_known(int i)
{
    uint16_t st = G.ch[i].st;
    if (!(st == S_cache || st == S_dehors)) return true;
    char k[48]; snprintf(k, sizeof k, "connu_%s", bf_chars[i].id);
    int s = sym_find(k);
    return s >= 0 && G.flags[s];
}
static void draw_companions(void)
{
    char b[160];
    clear(C_BLACK);
    fill(0, 0, W, 14, C_INK); text_c("COMPAGNONS & VISITEURS", W / 2, 2, C_AMBER, 1, -1);
    for (int k = 0; k < next_; k++) {
        int i = ext[k], x = 6 + (k % 6) * 38, y = 20; bool known = companion_known(i);
        rect(x - 1, y - 1, 30, 30, k == sc.sel ? C_FRAMEHI : C_STEEL2);
        if (known) portrait_draw(bf_chars[i].portrait, EX_NEUTRE, x, y, -2, !eng_present(i), false);
        else { fill(x, y, 28, 28, C_STEEL0); text_c("?", x + 14, y + 9, C_STEEL3, 1, -1); }
    }
    int i = ext[sc.sel]; const character_t *c = &bf_chars[i]; const cstate_t *st = &G.ch[i]; bool known = companion_known(i);
    panel(0, 56, W, H - 67, C_STEEL0, false);
    if (!known) {
        text_c("???", W / 2, 90, C_STEEL3, 2, -1);
        text_c(c->kind == KIND_CREATURE ? "Quelque chose… quelque part ?" : "Personne de ce nom pour l'instant.", W / 2, 120, C_GREY, 1, -1);
    } else {
        portrait_card(i, st->st == S_hostile ? EX_FURIEUX : EX_NEUTRE, 8, 64, 1, false);
        snprintf(b, sizeof b, "%s%s%s", c->prenom, c->nom[0] ? " " : "", c->nom); text(b, 72, 64, C_WHITE, 1, -1);
        int n = wrap(c->surnom, W - 78, L, WRAP_MAX); for (int k = 0; k < n && k < 2; k++) text(L[k], 72, 76, C_AMBER, 1, -1);
        const char *lab = st->st == S_cache ? "Caché dans les murs" : st->st == S_dehors ? "Dehors, quelque part" : st->st == S_present ? "Dans le bunker" : st->st == S_invite ? "Invité" :
                          st->st == S_parti ? "Reparti" : st->st == S_chasse ? "Chassé" : st->st == S_hostile ? "Hostile !" : bf_sym[st->st];
        text(lab, 72, 100, st->st == S_hostile ? C_RED : C_PHOS, 1, -1);
        int y = 132;
        if (c->kind == KIND_ANIMAL) {
            const char *labs[3] = { "Faim", "Humeur", "Confiance" }; int v[3] = { st->a[A_faim], st->a[A_mood], st->a[A_confiance] }; uint16_t col[3] = { C_ORANGE, RES_COL[3], C_PHOS };
            for (int k = 0; k < 3; k++) { text(labs[k], 8, y, C_GREY, 1, -1); bar(70, y + 2, 120, 6, v[k], 10, col[k], C_STEEL0); y += 13; }
        } else {
            int r = eng_get_rel(i, G.hero);
            snprintf(b, sizeof b, "Confiance envers toi : %s%d", r > 0 ? "+" : "", r); text(b, 8, y, r >= 0 ? C_PHOS : C_RED, 1, -1); y += 13;
        }
        n = wrap(c->description, W - 16, L, WRAP_MAX); for (int k = 0; k < n && k < 7; k++) { text(L[k], 8, y + 4, C_PAPER2, 1, -1); y += LINE; }
    }
    hint(known ? "◀ ▶ · VERT fiche · ROUGE retour" : "◀ ▶ · ROUGE retour");
}
static void in_companions(int b)
{
    if (b == BTN_LEFT) { sc.sel = (sc.sel + next_ - 1) % next_; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % next_; sfx("click"); }
    if (b == BTN_BACK) back();
    if (b == BTN_OK && companion_known(ext[sc.sel])) { int i = ext[sc.sel]; go(SCR_SHEET, true); sc.idx = i; sc.pick = false; }
}

// listes paginées (journal, intrigues, inventaire, collection)
#define LS_MAX 110
static char LS[LS_MAX][WRAP_LEN]; static uint16_t LSC[LS_MAX]; static int ls_n;
static void ls_add(const char *s, uint16_t c) { if (ls_n < LS_MAX) { snprintf(LS[ls_n], WRAP_LEN, "%s", s); LSC[ls_n++] = c; } }
static void ls_wrap(const char *s, int w, uint16_t c1, uint16_t c2, const char *indent)
{
    int n = wrap(s, w, L, WRAP_MAX); char b[WRAP_LEN];
    for (int i = 0; i < n; i++) { snprintf(b, sizeof b, "%s%s", indent, L[i]); ls_add(b, i ? c2 : c1); }
}
static void list_screen(const char *title)
{
    clear(C_BLACK);
    fill(0, 0, W, 14, C_INK); text_c(title, W / 2, 2, C_AMBER, 1, -1);
    int per = 22, pages = ls_n ? (ls_n + per - 1) / per : 1; sc.pages = pages;
    int p = sc.page < pages - 1 ? sc.page : pages - 1;
    for (int i = 0; i < per && p * per + i < ls_n; i++) text(LS[p * per + i], 6, 18 + i * LINE, LSC[p * per + i], 1, -1);
    char b[32]; snprintf(b, sizeof b, "%d/%d", p + 1, pages); text_r(b, W - 4, 2, C_GREY, 1);
    hint("◀ ▶ pages · ROUGE retour");
}
static void in_list(int b)
{
    if (b == BTN_LEFT) { if (sc.page > 0) sc.page--; sfx("click"); }
    if (b == BTN_RIGHT) { if (sc.page < (sc.pages ? sc.pages : 1) - 1) sc.page++; sfx("click"); }
    if (b == BTN_BACK || b == BTN_OK) back();
}
static void draw_journal(void)
{
    ls_n = 0;
    int n = G.jn < JOURNAL_N ? G.jn : JOURNAL_N;
    for (int k = 0; k < n; k++) { const journal_entry_t *e = &journal[(G.jn - 1 - k) % JOURNAL_N]; ls_wrap(e->t, W - 12, C_PAPER, C_PAPER2, ""); }
    list_screen("JOURNAL");
}
static void draw_arcs(void)
{
    char b[WRAP_LEN];
    ls_n = 0;
    for (int k = 0; k < G.narcs_on; k++) {
        int a = G.arcs_on[k], st = G.arcs[a]; const arc_t *A = &bf_arcs[a]; const char *dom = G.dominant == a ? " ★" : "";
        if (!st) { snprintf(b, sizeof b, "??? %s", dom); ls_add(b, C_STEEL3); continue; }
        snprintf(b, sizeof b, "%s%s", A->titre, dom); ls_add(b, C_YELLOW);
        if (st >= 9) ls_add("   Close", C_GREY);
        else { snprintf(b, sizeof b, "   %s", A->etapes[st < A->netapes - 1 ? st : A->netapes - 1]); ls_add(b, C_PHOS); }
    }
    ls_add("", C_PAPER);
    snprintf(b, sizeof b, "Conséquences en attente : %d", G.nsched); ls_add(b, C_ORANGE);
    list_screen("INTRIGUES");
}
static void draw_inventory(void)
{
    char b[WRAP_LEN];
    ls_n = 0;
    ls_add("OBJETS", C_YELLOW);
    int ni = 0;
    for (int s = 0; s < NSYM; s++) if (G.items[s]) { snprintf(b, sizeof b, "  %s ×%d", item_label(s), G.items[s]); ls_add(b, C_PAPER); ni++; }
    if (!ni) ls_add("  (rien… à part des poches vides)", C_GREY);
    int h = G.hero;
    ls_add("", C_PAPER);
    snprintf(b, sizeof b, "★ %s", bf_chars[h].skill_nom); ls_add(b, C_YELLOW);
    if (eng_skill_ready(h)) ls_add("  Prête", C_PHOS); else { snprintf(b, sizeof b, "  Recharge jusqu'au jour %d", G.ch[h].a[A_cd]); ls_add(b, C_ORANGE); }
    ls_add("", C_PAPER); ls_add("SECRETS DÉCOUVERTS", C_YELLOW);
    int ns = 0;
    for (int k = 0; k < NSECRET; k++) if (G.secrets[k]) { snprintf(b, sizeof b, "★ %s", bf_secrets[k].titre); ls_wrap(b, W - 20, C_AMBER, C_AMBER, "  "); ns++; }
    if (!ns) ls_add("  aucun pour l'instant", C_GREY);
    list_screen("INVENTAIRE");
}
static void draw_secrets(void)
{
    char b[WRAP_LEN];
    ls_n = 0;
    int ne = 0, nsec = 0; for (int e = 0; e < NEND; e++) ne += bit_get(meta.endings, e); for (int s = 0; s < NSECRET; s++) nsec += bit_get(meta.secrets, s);
    snprintf(b, sizeof b, "FINS : %d/%d", ne, NEND); ls_add(b, C_YELLOW);
    for (int e = 0; e < NEND; e++) { if (bit_get(meta.endings, e)) { snprintf(b, sizeof b, "  ✓ %s", bf_endings[e].title); ls_add(b, C_PHOS); } else ls_add("  ? ???", C_STEEL3); }
    ls_add("", C_PAPER);
    snprintf(b, sizeof b, "SECRETS : %d/%d", nsec, NSECRET); ls_add(b, C_YELLOW);
    for (int s = 0; s < NSECRET; s++) {
        if (bit_get(meta.secrets, s)) { snprintf(b, sizeof b, "  ★ %s", bf_secrets[s].titre); ls_add(b, C_AMBER); }
        else { snprintf(b, sizeof b, "? %s", bf_secrets[s].indice); ls_wrap(b, W - 20, C_STEEL3, C_STEEL3, "  "); }
    }
    list_screen("COLLECTION");
}

// ═════════════ OPTIONS ═════════════
static void draw_options(void)
{
    static const char *const VOL[4] = { "Muet", "Faible", "Moyen", "Fort" };
    static const char *const TS[3] = { "Normale", "Grande", "Très grande" };
    char it[7][64];
    snprintf(it[0], 64, "Texte : %s", SPEED_N[meta.speed % 4]);
    snprintf(it[1], 64, "Taille du texte : %s", TS[meta.text_size % 3]);
    snprintf(it[2], 64, "Son : %s", VOL[meta.volume % 4]);
    snprintf(it[3], 64, "Musique & ambiances : %s", meta.music ? "Oui" : "Non");
    snprintf(it[4], 64, "Voix : %s", meta.voices ? "Oui" : "Non");
    snprintf(it[5], 64, "Difficulté : %s", diff_label(diff_key()));
    snprintf(it[6], 64, "Retour");
    clear(C_BLACK);
    panel(16, 44, W - 32, 184, C_STEEL1, true);
    text_c("OPTIONS", W / 2, 52, C_AMBER, 2, -1);
    int rh = mrow(20, 21);
    for (int i = 0; i < 7; i++) {
        int y = 80 + i * rh; bool sel = i == sc.sel;
        fill(22, y - 3, W - 44, rh - 3, sel ? C_FRAME2 : C_STEEL0);
        if (sel) rect(22, y - 3, W - 44, rh - 3, C_FRAMEHI);
        mtext_c(it[i], W / 2, y - 3 + (rh - 3 - mtext_h()) / 2, sel ? C_YELLOW : C_PAPER2, W - 50);
    }
    // aperçu de la taille du texte de lecture
    if (sc.sel == 1) { const char *a = "Aperçu : le café !"; rtext(a, W / 2 - rmeasure_n(a, (int)strlen(a)) / 2, 236, C_PAPER); }
    hint("◀ ▶ choisir · VERT modifier · ROUGE retour");
}
static void in_options(int b)
{
    if (b == BTN_LEFT) { sc.sel = (sc.sel + 6) % 7; sfx("click"); }
    if (b == BTN_RIGHT) { sc.sel = (sc.sel + 1) % 7; sfx("click"); }
    if (b == BTN_BACK) { meta_save(); back(); return; }
    if (b == BTN_OK) {
        switch (sc.sel) {
        case 0: meta.speed = (meta.speed + 1) % 4; break;
        case 1: meta.text_size = (meta.text_size + 1) % 3; rstyle_set(meta.text_size); break;
        case 2: meta.volume = (meta.volume + 1) % 4; audio_volume(meta.volume); break;
        case 3: meta.music = !meta.music; break;
        case 4: meta.voices = !meta.voices; break;
        case 5: meta.difficulty = (diff_key() + 1) % bf_balance.ndiff; break;
        case 6: meta_save(); back(); return;
        }
        meta_save(); sfx("confirm"); cur_music = cur_amb = -2;
    }
}
static void draw_message(void)
{
    clear(C_BLACK);
    int n = wrap(sc.msg ? sc.msg : "", W - 20, L, WRAP_MAX);
    for (int i = 0; i < n; i++) text_c(L[i], W / 2, 100 + i * LINE, C_PAPER, 1, -1);
    hint("VERT retour");
}
static void in_message(int b) { if (b == BTN_OK || b == BTN_BACK) { sp = 0; go(SCR_TITLE, false); } }

// ═════════════ FIN DE PARTIE ═════════════
static void on_ending(void)
{
    int e = G.ending.id;
    bool fresh = !bit_get(meta.endings, e);
    bit_set(meta.endings, e);
    for (int k = 0; k < NSECRET; k++) if (G.secrets[k]) bit_set(meta.secrets, k);
    memmove(&meta.recent[1], &meta.recent[0], sizeof(recent_game_t) * (RECENT_GAMES - 1));
    eng_recent_summary(&meta.recent[0]);
    if (meta.nrecent < RECENT_GAMES) meta.nrecent++;
    meta_save();
    save_clear();
    sp = 0;
    go(SCR_ENDING, false);
    sc.new_ending = fresh;
}
static int ending_who(int i) { return i == 1 ? G.ending.best : i == 2 && G.ending.worst >= 0 ? G.ending.worst : G.hero; }
static struct { int8_t page; int16_t pg; } ES[16];
static int es_n;
static void enter_ending(void)
{
    pg_reset(); es_n = 0;
    for (int i = 0; i < ending_text.npages; i++) { int first = npg, n = pg_add(ending_text.pages[i], rlines(120), TXT_W); for (int q = 0; q < n && es_n < 16; q++) { ES[es_n].page = i; ES[es_n].pg = first + q; es_n++; } }
}
static void draw_ending(void)
{
    const ending_t *e = &bf_endings[G.ending.id];
    bool defeat = G.ending.defeat;
    int nsteps = 1 + es_n + 2; sc.nsteps = nsteps;
    char b[200];
    clear(C_BLACK);
    if (sc.step == 0) {
        draw_background(defeat ? "dehors" : "commune", 0, 0, W, H, t);
        dither(0, 0, W, H, C_BLACK, 0);
        fill(0, 18, W, 16, defeat ? C_RED2 : C_KAKI1);
        text_c(defeat ? "FIN — DÉFAITE" : "FIN — VICTOIRE", W / 2, 21, defeat ? C_WHITE : C_YELLOW, 1, -1);
        portrait_card(G.hero, defeat ? EX_TRISTE : EX_HILARE, W / 2 - 56, 44, 2, false);
        char up[200]; upper(e->title, up, sizeof up);
        int n = wrap(up, W - 20, L, WRAP_MAX);
        for (int i = 0; i < n; i++) text_outline(L[i], W / 2 - measure(L[i], 1) / 2, 168 + i * 13, C_AMBER, C_INK, 1);
        if (sc.new_ending) text_c("★ Nouvelle fin débloquée ! ★", W / 2, 200, (t >> 8) & 1 ? C_YELLOW : C_ORANGE, 1, -1);
        int Ld = eng_len(); bool early = G.day < Ld;
        fill(10, 212, W - 20, 26, !defeat ? C_KAKI0 : C_RED2);
        if (!defeat) { if (early) snprintf(b, sizeof b, "Objectif atteint avant l'heure (jour %d)", G.day); else snprintf(b, sizeof b, "Objectif atteint : %d jours survécus", Ld); }
        else snprintf(b, sizeof b, "Objectif raté : jour %d/%d", G.day, Ld);
        text_c(b, W / 2, 214, !defeat ? C_PHOS : C_WHITE, 1, -1);
        text_c(eng_name(G.hero), W / 2, 226, C_GREY, 1, -1);
    } else if (sc.step <= es_n) {
        int s = sc.step - 1, pg = ES[s].pg;
        draw_scene(defeat ? "dehors" : "commune", ending_who(ES[s].page), defeat ? EX_TRISTE : EX_HEUREUX, e->title, false);
        draw_box();
        for (int k = 0; k < pg_n[pg]; k++) rtext(PL[pg_start[pg] + k], TXT_X, BOX_Y + 6 + k * RS.line, C_PAPER);
    } else if (sc.step == es_n + 1) {
        panel(10, 40, W - 20, 180, C_STEEL1, true);
        text_c("POURQUOI CETTE FIN ?", W / 2, 50, C_YELLOW, 1, -1);
        int n = wrap(ending_text.reason, W - 40, L, WRAP_MAX);
        for (int k = 0; k < n; k++) text(L[k], 20, 70 + k * LINE, C_PAPER, 1, -1);
        int y = 120;
        text("Tes dernières décisions :", 20, y, C_AMBER, 1, -1); y += 12;
        for (int k = G.nhist > 4 ? G.nhist - 4 : 0; k < G.nhist; k++) {
            snprintf(b, sizeof b, "J%d · %s", G.hist[k].d, bf_events[G.hist[k].ev].title);
            int m = wrap(b, W - 44, L, WRAP_MAX); for (int q = 0; q < m; q++) { text(L[q], 24, y, C_PAPER2, 1, -1); y += LINE; }
        }
    } else {
        panel(10, 20, W - 20, 236, C_STEEL1, true);
        text_c("STATISTIQUES", W / 2, 28, C_YELLOW, 1, -1);
        int nsec = 0; for (int k = 0; k < NSECRET; k++) nsec += G.secrets[k] ? 1 : 0;
        char v[8][64];
        snprintf(v[0], 64, "%d/%d", G.day, eng_len()); snprintf(v[1], 64, "%d", G.stats.choices); snprintf(v[2], 64, "%d", G.stats.skills); snprintf(v[3], 64, "%d", G.stats.events);
        snprintf(v[4], 64, "%d", nsec); snprintf(v[5], 64, "%s", G.leader >= 0 ? eng_name(G.leader) : "personne");
        snprintf(v[6], 64, "%s (%s%d)", eng_name(G.ending.best), G.ending.best_v > 0 ? "+" : "", G.ending.best_v); snprintf(v[7], 64, "%s (%d)", eng_name(G.ending.worst), G.ending.worst_v);
        static const char *const K[8] = { "Jours survécus", "Décisions", "Compétences utilisées", "Événements vécus", "Secrets trouvés", "Chef final", "Meilleur·e allié·e", "Pire relation" };
        for (int i = 0; i < 8; i++) { text(K[i], 20, 46 + i * 13, C_GREY, 1, -1); text_r(v[i], W - 20, 46 + i * 13, C_WHITE, 1); }
        int x = 20;
        for (int r = 0; r < 5; r++) { icon(RES_ICON[r], x, 160, RES_COL[r]); snprintf(b, sizeof b, "%d", G.res[r]); text(b, x + 10, 160, C_WHITE, 1, -1); x += 40; }
        snprintf(b, sizeof b, "Graine : %lu · %s", (unsigned long)G.seed, diff_label(G.diff)); text_c(b, W / 2, 180, C_STEEL3, 1, -1);
        text_c("VERT : rejouer avec un autre", W / 2, 206, C_AMBER, 1, -1);
        text_c("survivant et une nouvelle graine", W / 2, 217, C_AMBER, 1, -1);
    }
    snprintf(b, sizeof b, "%d/%d", sc.step + 1, nsteps); text_r(b, W - 4, 4, C_GREY, 1);
    hint("VERT suite · ROUGE page précédente");
}
static void in_ending(int b)
{
    if (b == BTN_BACK && sc.step > 0) { sc.step--; sfx("back"); return; }
    if (b != BTN_OK) return;
    sfx("click");
    if (sc.step < sc.nsteps - 1) { sc.step++; return; }
    int h = 0; for (int k = 0; k < nfam; k++) if (fam[k] == G.hero) h = k;
    sp = 0; go(SCR_GALLERY, false); sc.pick = true; sc.sel = (h + 1) % nfam;
}

// ═════════════ TEST MATÉRIEL (BOOT maintenu au démarrage) ═════════════
static int bat_mv = -1; static uint32_t bat_t;
static void draw_hwtest(void)
{
    char buf[96];
    clear(C_STEEL0);
    fill(0, 0, W, 14, C_INK); text_c("TEST MATÉRIEL", W / 2, 2, C_AMBER, 1, -1);
    if (t - bat_t > 2000 || bat_mv < 0) { bat_mv = battery_mv(); bat_t = t; }
    uint8_t v = input_raw();
    static const char *nm[4] = { "◀ P4", "▶ P5", "VERT P6", "ROUGE P7" };
    for (int i = 0; i < 4; i++) { bool d = !(v & (1 << (4 + i))); int x = 10 + i * 56; fill(x, 30, 52, 30, d ? C_PHOS : C_STEEL1); rect(x, 30, 52, 30, C_INK); text_c(nm[i], x + 26, 40, d ? C_INK : C_PAPER, 1, -1); }
    snprintf(buf, sizeof buf, "PCF8574 : 0x%02X", v); text(buf, 10, 72, C_PAPER, 1, -1);
    snprintf(buf, sizeof buf, "BOOT : %s   PWR : %s", boot_key_down() ? "appuyé" : "relâché", pwr_key_down() ? "appuyé" : "relâché"); text(buf, 10, 86, C_PAPER, 1, -1);
    if (bat_mv >= 0) { snprintf(buf, sizeof buf, "Batterie : %d,%02d V", bat_mv / 1000, (bat_mv % 1000) / 10); text(buf, 10, 100, C_PAPER, 1, -1); }
    snprintf(buf, sizeof buf, "RAM libre : %u Ko", (unsigned)(heap_caps_get_free_size(MALLOC_CAP_DEFAULT) / 1024)); text(buf, 10, 114, C_PAPER, 1, -1);
    static const uint16_t cols[8] = { HEXC(0xffffff), HEXC(0xffff00), HEXC(0x00ffff), HEXC(0x00ff00), HEXC(0xff00ff), HEXC(0xff0000), HEXC(0x0000ff), HEXC(0x000000) };
    for (int i = 0; i < 8; i++) fill(12 + i * 27, 134, 27, 14, cols[i]);
    hint("ROUGE : écran titre");
}
static void in_hwtest(int b) { if (b == BTN_BACK) { sp = 0; go(SCR_TITLE, false); sfx("back"); } else sfx("click"); }

// ═════════════ Routage selon la phase du moteur ═════════════
static void route(void)
{
    switch (G.phase) {
    case PH_DAY_START: eng_start_day(); autosave(); go(SCR_DAYSTART, false); break;
    case PH_EVENT: go(SCR_EVENT, false); break;
    case PH_RESULT: go(SCR_RESULT, false); break;
    case PH_FREE: go(SCR_FREE, false); break;
    case PH_FREE_RESULT: go(SCR_FREERES, false); break;
    case PH_ENDED: go(SCR_ENDING, false); break;
    }
}
static void enter(void)
{
    switch (sc.screen) {
    case SCR_EVENT: enter_event(); break;
    case SCR_RESULT: enter_result(); break;
    case SCR_FREERES: enter_freeres(); break;
    case SCR_DAYSTART: enter_daystart(); break;
    case SCR_ENDING: enter_ending(); break;
    }
    update_music();
}

// ═════════════ MODE DÉMO (idf.py -DBF_DEMO=1 build) : la console joue seule, 5 s de lecture par écran ═════════════
#ifdef BF_DEMO
static uint32_t demo_next;
static uint8_t dq[16]; static int dq_n, dq_i;
static void dq_push(int b) { if (dq_n < 16) dq[dq_n++] = (uint8_t)b; }
static uint32_t demo_rand(void) { static uint32_t s = 0x1234567u; s ^= t * 2654435761u; s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
void app_demo_tick(void)
{
    if (sc.typing || t < demo_next) return;
    if (dq_i < dq_n) { btn_event_t e = { EV_PRESS, dq[dq_i++] }; app_input(e); demo_next = t + (dq_i < dq_n ? 700 : 5000); return; }
    dq_n = dq_i = 0;
    uint32_t r = demo_rand();
    switch (sc.screen) {
    case SCR_EVENT:
        if (sc.mode == 1 && !sc.confirm) { int k = (int)(r % EV.nchoices); while (k--) dq_push(BTN_RIGHT); dq_push(BTN_OK); dq_push(BTN_OK); }
        else dq_push(BTN_OK);
        break;
    case SCR_FREE: { int k = (int)(r % 9); while (k--) dq_push(BTN_RIGHT); dq_push(BTN_OK); break; }
    case SCR_GALLERY: { int k = (int)(r % 6); while (k--) dq_push(BTN_RIGHT); dq_push(BTN_OK); break; }
    case SCR_TARGET: { int k = (int)(r % 3); while (k--) dq_push(BTN_RIGHT); dq_push(BTN_OK); break; }
    default: dq_push(BTN_OK); break;
    }
    demo_next = t + 700;
}
static void demo_badge(void) { fill(W - 34, H - 22, 32, 10, C_RED2); text_c("DÉMO", W - 18, H - 22, C_WHITE, 1, -1); }
#endif

// ═════════════ Services pour la boucle principale (veille, batterie, extinction) ═════════════
static uint32_t toast_until; static char toast_msg[64]; static uint16_t toast_col;
void app_toast(const char *msg, uint32_t ms, bool alert) { snprintf(toast_msg, sizeof toast_msg, "%s", msg); toast_until = t + ms; toast_col = alert ? C_RED2 : C_KAKI1; }
void app_set_battery(int pct) { bat_pct = pct; }
void app_autosave(void) { if (game_running()) autosave(); else meta_save(); }
void app_audio_pause(bool p)
{
    audio_paused = p;
    if (p) { audio_music(-1); audio_ambience(-1); }
    else { cur_music = cur_amb = -2; update_music(); }
}
void app_message_screen(const char *line1, const char *line2)
{
    clear(C_BLACK);
    text_c(line1, W / 2, H / 2 - 16, C_AMBER, 1, -1);
    if (line2) { int n = wrap(line2, W - 30, L, WRAP_MAX); for (int i = 0; i < n; i++) text_c(L[i], W / 2, H / 2 + i * LINE, C_GREY, 1, -1); }
}
static void draw_toast(void)
{
    if (!toast_until || t >= toast_until) return;
    int w = measure(toast_msg, 1) + 16; if (w > W - 8) w = W - 8;
    fill((W - w) / 2, 22, w, 15, toast_col); rect((W - w) / 2, 22, w, 15, C_INK);
    text_c(toast_msg, W / 2, 25, C_WHITE, 1, -1);
}

// ═════════════ API ═════════════
int app_screen_id(void) { return sc.screen; }
const char *app_screen_name(int s)
{
    static const char *const N[] = { "title", "intro", "gallery", "sheet", "confirmhero", "mission", "daystart", "event", "result", "free", "target",
                                     "freeres", "pause", "team", "companions", "journal", "arcs", "inventory", "secrets", "options", "message", "ending", "hwtest" };
    return s >= 0 && s < (int)(sizeof N / sizeof N[0]) ? N[s] : "?";
}
void app_init(bool hwtest)
{
    nfam = next_ = 0;
    for (int i = 0; i < NCHAR; i++) { if (bf_chars[i].kind == KIND_FAMILY) fam[nfam++] = i; else ext[next_++] = i; }
    meta_load();
    audio_volume(meta.volume);
    rstyle_set(meta.text_size);
    sp = 0;
    go(hwtest ? SCR_HWTEST : SCR_TITLE, false);
}

void app_input(btn_event_t ev)
{
    if (ev.type == EV_LONG) {
        int s = sc.screen;
        if (s == SCR_DAYSTART || s == SCR_EVENT || s == SCR_RESULT || s == SCR_FREE || s == SCR_FREERES || s == SCR_TARGET) { sfx("select"); go(SCR_PAUSE, true); }
        return;
    }
    int b = ev.btn;
    switch (sc.screen) {
    case SCR_TITLE: in_title(b); break;
    case SCR_INTRO: in_intro(b); break;
    case SCR_GALLERY: in_gallery(b); break;
    case SCR_SHEET: in_sheet(b); break;
    case SCR_CONFIRMHERO: in_confirmhero(b); break;
    case SCR_MISSION: in_mission(b); break;
    case SCR_DAYSTART: in_daystart(b); break;
    case SCR_EVENT: in_event(b); break;
    case SCR_RESULT: in_result(b); break;
    case SCR_FREE: in_free(b); break;
    case SCR_TARGET: in_target(b); break;
    case SCR_FREERES: in_freeres(b); break;
    case SCR_PAUSE: in_pause(b); break;
    case SCR_TEAM: in_team(b); break;
    case SCR_COMPANIONS: in_companions(b); break;
    case SCR_JOURNAL: case SCR_ARCS: case SCR_INVENTORY: case SCR_SECRETS: in_list(b); break;
    case SCR_OPTIONS: in_options(b); break;
    case SCR_MESSAGE: in_message(b); break;
    case SCR_ENDING: in_ending(b); break;
    case SCR_HWTEST: in_hwtest(b); break;
    }
}

void app_tick(uint32_t dt)
{
    t += dt;
    if (sc.typing) {
        int cps = SPEED_CPS[meta.speed % 4];
        sc.shown1000 += cps * (int32_t)dt;
        if (sc.voice_who >= 0 && meta.voices && cps < 1000) {
            const voice_t *v = &bf_chars[sc.voice_who].voice;
            int k = sc.shown1000 / 1000;
            if (k - sc.voice_last >= (v->every ? v->every : 3)) { sc.voice_last = k; uint32_t ch = typed_char(k); if (ch && ch != ' ' && ch != '\n') audio_voice(v, k); }
        }
        if (sc.shown1000 / 1000 >= sc.typing) sc.typing = 0;
    }
    if ((t % 500) < dt) update_music();
}

void app_render(void)
{
    no_clip();
    switch (sc.screen) {
    case SCR_TITLE: draw_title(); break;
    case SCR_INTRO: draw_intro(); break;
    case SCR_GALLERY: draw_gallery(); break;
    case SCR_SHEET: draw_sheet(); break;
    case SCR_CONFIRMHERO: draw_confirmhero(); break;
    case SCR_MISSION: draw_mission(); break;
    case SCR_DAYSTART: draw_daystart(); break;
    case SCR_EVENT: draw_event(); break;
    case SCR_RESULT: draw_result(); break;
    case SCR_FREE: draw_free(); break;
    case SCR_TARGET: draw_target(); break;
    case SCR_FREERES: draw_freeres(); break;
    case SCR_PAUSE: draw_pause(); break;
    case SCR_TEAM: draw_team(); break;
    case SCR_COMPANIONS: draw_companions(); break;
    case SCR_JOURNAL: draw_journal(); break;
    case SCR_ARCS: draw_arcs(); break;
    case SCR_INVENTORY: draw_inventory(); break;
    case SCR_SECRETS: draw_secrets(); break;
    case SCR_OPTIONS: draw_options(); break;
    case SCR_MESSAGE: draw_message(); break;
    case SCR_ENDING: draw_ending(); break;
    case SCR_HWTEST: draw_hwtest(); break;
    }
#ifdef BF_DEMO
    demo_badge();
#endif
    draw_toast();
}
