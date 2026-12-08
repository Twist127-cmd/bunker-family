// Vérification du moteur C : rejoue les parties de référence du moteur JS (tools/export_engine_tests.mjs)
// avec le même bot que tools/simulate.mjs (playGame) et compare l'empreinte de la trace des décisions.
// Compilé seulement avec -DBF_SELFTEST=1 (idf.py -DBF_SELFTEST=1 build).
#include <stdio.h>
#include <string.h>
#include "esp_timer.h"
#ifdef ESP_PLATFORM
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#endif
#include "esp_heap_caps.h"
#include "engine.h"
#include "generated/bf_tests.h"

static char tr[12000];
static int tl;
static void T(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
#include <stdarg.h>
static void T(const char *fmt, ...) { va_list ap; va_start(ap, fmt); int n = vsnprintf(tr + tl, sizeof tr - tl, fmt, ap); va_end(ap); if (n > 0) tl += n; if (tl > (int)sizeof tr - 1) tl = sizeof tr - 1; }

static uint32_t pick_idx(uint32_t seed, uint32_t n, const char *key) { return keyed_roll(seed ^ 0xabcdefu, G.day, key, n); }

// Port de playGame (tools/simulate.mjs)
static bool play(const bf_test_t *t)
{
    const int strategy = t->strategy;   // 0 random, 1 prudent, 2 mix
    const bool smart = strategy == 1 || (strategy == 2 && (t->seed % 2));
    int guard = 0;
    while (G.phase != PH_ENDED && guard++ < 2000) {
        switch (G.phase) {
        case PH_DAY_START: eng_start_day(); break;
        case PH_EVENT: {
            static event_view_t v;
            if (!eng_current_event(&v)) return false;
            int en[8], ne = 0;
            for (int k = 0; k < v.nchoices; k++) if (v.choices[k].enabled) en[ne++] = k;
            if (!ne) { printf("Aucun choix possible : %s (J%d)\n", bf_events[v.ev].id, G.day); return false; }
            int c = -1;
            if (smart) {
                for (int k = 0; k < ne && c < 0; k++) if (v.choices[en[k]].skill) c = en[k];
                if (c < 0) { int best = -1; for (int k = 0; k < ne; k++) if (v.choices[en[k]].chance100 >= 0 && (best < 0 || v.choices[en[k]].chance100 > v.choices[best].chance100)) best = en[k]; c = best; }
                if (c < 0) c = en[pick_idx(t->seed, ne, bf_events[v.ev].id)];
            } else c = en[pick_idx(t->seed, ne, bf_events[v.ev].id)];
            T("C%s#%d@%d;", bf_events[G.cur.ev].id, v.choices[c].i, G.day);
            eng_choose(v.choices[c].i);
            break;
        }
        case PH_RESULT:
            if (eng_can_planb() && pick_idx(t->seed, 4, "pb") == 0) { T("P@%d;", G.day); eng_planb(); }
            else eng_continue_after_result();
            break;
        case PH_FREE: {
            static free_view_t fa[8];
            eng_free_actions(fa);
            int acts[8], na = 0; for (int k = 0; k < 8; k++) if (fa[k].enabled) acts[na++] = k;
            int low = R_FOOD; const int order[4] = { R_FOOD, R_WATER, R_ENERGY, R_SECURITY };
            for (int k = 0; k < 4; k++) if (G.res[order[k]] < G.res[low]) low = order[k];
            int a = -1;
            #define HAS(id) ({ int _f = -1; for (int _k = 0; _k < na; _k++) if (acts[_k] == (id)) _f = (id); _f; })
            if (strategy != 0) {
                if (a < 0) a = HAS(7);
                if (a < 0 && G.res[R_ENERGY] < 35) a = HAS(1);
                if (a < 0 && G.res[R_SECURITY] < 35) a = HAS(5);
                if (a < 0 && G.res[R_MORALE] < 35) a = HAS(4);
                if (a < 0 && G.res[low] > 35 && pick_idx(t->seed, 3, "talk") > 0) a = HAS(0);
                if (a < 0) a = HAS(low == R_ENERGY ? 1 : low == R_SECURITY ? 5 : 2);
                if (a < 0 && na) a = acts[0];
            } else if (na) a = acts[pick_idx(t->seed, na, "free")];
            #undef HAS
            if (a >= 0) {
                int8_t tg[NCHAR]; int nt = eng_free_targets(a, tg);
                bool needs = fa[a].target || (a == 7 && nt);
                int target = needs && nt ? tg[pick_idx(t->seed, nt, "tgt")] : -1;
                T("F%s:%d@%d;", eng_free_id(a), target, G.day);
                eng_do_free(a, target);
            } else G.phase = PH_FREE_RESULT;
            break;
        }
        case PH_FREE_RESULT: eng_end_day(); break;
        }
    }
    return guard < 2000;
}

void selftest_run(void)
{
    static recent_game_t hist[RECENT_GAMES];
    int nh = 0, ok = 0;
    int64_t t0 = esp_timer_get_time();
    printf("\n=== SELFTEST moteur C : %d parties de référence (moteur JS) ===\n", BF_NTESTS);
    for (int k = 0; k < BF_NTESTS; k++) {
        const bf_test_t *t = &bf_tests[k];
        int64_t g0 = esp_timer_get_time();
        eng_new_game(t->hero, t->seed, t->len, t->diff, t->chain ? hist : NULL, t->chain ? nh : 0);
        tl = 0; tr[0] = 0;
        bool fin = play(t);
        int nsec = 0; for (int s = 0; s < NSECRET; s++) if (G.secrets[s]) nsec++;
        T("E:%s:%d:%d,%d,%d,%d,%d:%d:%d:%d:%d:%d:%d:%d", G.phase == PH_ENDED ? bf_endings[G.ending.id].id : "?", G.day,
          G.res[0], G.res[1], G.res[2], G.res[3], G.res[4], G.leader, nsec, G.stats.choices, G.stats.events, G.stats.skills, G.stats.actions, G.stats.lines);
        uint32_t h = fnv1a(tr, 0x811c9dc5u);
        bool pass = fin && h == t->hash && tl == t->tlen;
        if (pass) ok++;
        printf("TEST %2d %s  héros=%s seed=%lu %s %dj diff=%d  fin=%s (attendu %s)  %lld ms\n", k, pass ? "OK  " : "ÉCHEC", bf_chars[t->hero].id, (unsigned long)t->seed,
               t->strategy == 0 ? "random" : t->strategy == 1 ? "prudent" : "mix", t->len, t->diff, G.phase == PH_ENDED ? bf_endings[G.ending.id].id : "?", t->ending, (esp_timer_get_time() - g0) / 1000);
#ifdef BF_DUMP_TRACES
        if (1) {
#else
        if (!pass) {
#endif
            printf("TRACE %d (%d car., attendu %d) :\n", k, tl, t->tlen);
            for (int i = 0; i < tl; i += 200) { printf("%.*s\n", tl - i < 200 ? tl - i : 200, tr + i); }
            printf("FIN TRACE %d\n", k);
        }
#ifdef ESP_PLATFORM
        vTaskDelay(1);   // rend la main au système entre deux parties (chien de garde)
#endif
        memmove(&hist[1], &hist[0], sizeof(recent_game_t) * (RECENT_GAMES - 1));
        eng_recent_summary(&hist[0]);
        if (nh < RECENT_GAMES) nh++;
    }
    printf("=== SELFTEST : %d/%d parties identiques au moteur JS, %lld ms, RAM libre %u Ko ===\n", ok, BF_NTESTS,
           (esp_timer_get_time() - t0) / 1000, (unsigned)(heap_caps_get_free_size(MALLOC_CAP_DEFAULT) / 1024));
}
