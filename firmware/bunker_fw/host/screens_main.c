// Banc d'essai PC : joue l'interface C avec des appuis scriptés et capture chaque nouvel écran (PNG via l'émulateur).
#include <stdio.h>
#include <string.h>
#include "gfx.h"
#include "app.h"
#include "save.h"
#include "engine.h"

extern int app_screen_id(void);
extern const char *app_screen_name(int s);

static void dump(const char *name)
{
    register long a0 asm("a0") = (long)fb, a1 asm("a1") = (long)name, a7 asm("a7") = 2000;
    asm volatile("ecall" : "+r"(a0) : "r"(a1), "r"(a7) : "memory");
}
static void frames(int n) { for (int i = 0; i < n; i++) { app_tick(40); app_render(); } }
static void press(int b) { btn_event_t e = { EV_PRESS, (uint8_t)b }; app_input(e); frames(3); }
static void longpress(void) { btn_event_t e = { EV_LONG, BTN_BACK }; app_input(e); frames(3); }
static bool seen[32];
static int shots;
static void shot_if_new(const char *suffix)
{
    int s = app_screen_id();
    if (s < 32 && !seen[s]) { seen[s] = true; char n[64]; snprintf(n, sizeof n, "%02d_%s%s", ++shots, app_screen_name(s), suffix); frames(60); dump(n); }
}
static void shot(const char *name) { char n[64]; snprintf(n, sizeof n, "%02d_%s", ++shots, name); frames(40); dump(n); }

int main(void)
{
    gfx_init();
    save_init();
    app_init(false);
#ifdef BF_TEXT_SIZE
    meta.text_size = BF_TEXT_SIZE; rstyle_set(BF_TEXT_SIZE);
#endif
    frames(10); shot("titre");
    press(BTN_OK);                       // Nouvelle partie → intro
    shot("intro_1");
    for (int i = 0; i < NINTRO; i++) { press(BTN_OK); press(BTN_OK); }   // passer l'intro (1er appui : fin du texte)
    shot("galerie");
    press(BTN_RIGHT); press(BTN_RIGHT);  // 3e survivant
    press(BTN_OK); shot("fiche_p1");
    press(BTN_RIGHT); shot("fiche_p2");
    press(BTN_OK); shot("confirmation");
    press(BTN_OK); shot("mission_1");
    press(BTN_OK); shot("mission_2");
    press(BTN_OK); shot("jour_1");
    // Pause et dossiers (une fois)
    longpress(); shot("pause");
    press(BTN_RIGHT); press(BTN_OK); shot("equipe"); press(BTN_BACK);
    press(BTN_RIGHT); press(BTN_OK); shot("compagnons"); press(BTN_BACK);
    press(BTN_RIGHT); press(BTN_OK); shot("journal"); press(BTN_BACK);
    press(BTN_RIGHT); press(BTN_OK); shot("intrigues"); press(BTN_BACK);
    press(BTN_RIGHT); press(BTN_OK); shot("inventaire"); press(BTN_BACK);
    press(BTN_RIGHT); press(BTN_RIGHT); press(BTN_OK); shot("options"); press(BTN_BACK);
    press(BTN_BACK);                     // reprendre
    // Partie complète en appuyant sur VERT (et parfois ▶), capture du premier passage sur chaque écran
    static gstate_t before;
    for (int k = 0; k < 6000 && G.phase != PH_ENDED; k++) {
        shot_if_new("");
        if (k == 150) {   // sauvegarde → retour au titre → « Continuer » : l'état doit être identique
            save_game(); before = G;
            memset(&G, 0, sizeof G);
            app_init(false); frames(5); shot("titre_continuer");
            press(BTN_OK);
            printf("reprise de sauvegarde : %s (jour %d, écran %s)\n", memcmp(&before, &G, sizeof G) == 0 ? "OK, état identique" : "ÉCART", G.day, app_screen_name(app_screen_id()));
            shot("reprise");
        }
        int s = app_screen_id();
        if (!strcmp(app_screen_name(s), "free") && (k % 3) == 0) press(BTN_RIGHT);
        press(BTN_OK);
    }
    for (int i = 0; i < 6; i++) { char n[16]; snprintf(n, sizeof n, "fin_%d", i + 1); shot(n); press(BTN_OK); }
    printf("fin : %s, jour %d, %d captures\n", G.phase == PH_ENDED ? bf_endings[G.ending.id].id : "?", G.day, shots);
    return 0;
}
