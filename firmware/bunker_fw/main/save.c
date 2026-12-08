// NVS : sauvegarde de partie en 4 clés (en-tête « sh », état « sg », journal « sj », dernier résultat « sr ») écrites
// directement depuis la mémoire (pas de tampon intermédiaire) ; clé « meta » = collection et réglages.
// L'en-tête contient l'empreinte du contenu : une sauvegarde d'une autre version du contenu est refusée.
#include <string.h>
#include <stdio.h>
#include "esp_log.h"
#include "save.h"
#ifdef ESP_PLATFORM
#include "nvs_flash.h"
#include "nvs.h"
#endif

static const char *TAG = "save";
#define META_MAGIC 0x42464d32u   // « BFM2 » (ajout de la taille du texte)
#define SAVE_MAGIC 0x42465332u   // « BFS2 »
meta_t meta;
typedef struct { uint32_t magic, content, gsize, jsize, rsize; } save_hdr_t;

#ifdef ESP_PLATFORM
static nvs_handle_t h;
static bool ok;
void save_init(void)
{
    esp_err_t e = nvs_flash_init();
    if (e == ESP_ERR_NVS_NO_FREE_PAGES || e == ESP_ERR_NVS_NEW_VERSION_FOUND) { nvs_flash_erase(); e = nvs_flash_init(); }
    ok = e == ESP_OK && nvs_open("bunker", NVS_READWRITE, &h) == ESP_OK;
    if (!ok) ESP_LOGE(TAG, "NVS indisponible");
}
static bool put(const char *k, const void *p, size_t n) { if (!ok) return false; bool r = nvs_set_blob(h, k, p, n) == ESP_OK; if (!r) ESP_LOGE(TAG, "écriture %s impossible", k); return r; }
static bool commit(void) { return ok && nvs_commit(h) == ESP_OK; }
static bool get(const char *k, void *p, size_t n) { if (!ok) return false; size_t l = n; return nvs_get_blob(h, k, p, &l) == ESP_OK && l == n; }
static bool has(const char *k) { size_t l = 0; return ok && nvs_get_blob(h, k, NULL, &l) == ESP_OK && l > 0; }
static void del(const char *k) { if (ok) nvs_erase_key(h, k); }
#else
// banc d'essai PC : petit magasin clé → copie en mémoire vive
static struct { char k[8]; uint8_t *p; size_t n; } kv[8]; static int nkv;
static uint8_t pool[64 * 1024]; static size_t pool_used;
void save_init(void) {}
static int find(const char *k) { for (int i = 0; i < nkv; i++) if (!strcmp(kv[i].k, k)) return i; return -1; }
static bool put(const char *k, const void *p, size_t n)
{
    int i = find(k);
    if (i < 0) { if (nkv >= 8 || pool_used + n > sizeof pool) return false; i = nkv++; strncpy(kv[i].k, k, 7); kv[i].p = pool + pool_used; pool_used += n; kv[i].n = n; }
    if (kv[i].n != n) return false;
    memcpy(kv[i].p, p, n); return true;
}
static bool commit(void) { return true; }
static bool get(const char *k, void *p, size_t n) { int i = find(k); if (i < 0 || kv[i].n != n || !kv[i].p) return false; memcpy(p, kv[i].p, n); return true; }
static bool has(const char *k) { int i = find(k); return i >= 0 && kv[i].p; }
static void del(const char *k) { int i = find(k); if (i >= 0) kv[i].p = NULL; }
#endif

void meta_load(void)
{
    if (get("meta", &meta, sizeof meta) && meta.magic == META_MAGIC) return;
    memset(&meta, 0, sizeof meta);
    meta.magic = META_MAGIC; meta.speed = 1; meta.volume = 2; meta.music = 1; meta.voices = 1; meta.difficulty = -1; meta.text_size = 1;
}
void meta_save(void) { meta.magic = META_MAGIC; put("meta", &meta, sizeof meta); commit(); }

static const save_hdr_t HDR = { SAVE_MAGIC, CONTENT_HASH, sizeof(gstate_t), sizeof(journal), sizeof(result_t) };
bool save_exists(void) { return has("sh"); }
bool save_game(void)
{
    bool r = put("sg", &G, sizeof G) && put("sj", journal, sizeof journal) && put("sr", &last_result, sizeof last_result) && put("sh", &HDR, sizeof HDR);
    return commit() && r;
}
bool load_game(void)
{
    save_hdr_t hd;
    if (!get("sh", &hd, sizeof hd) || memcmp(&hd, &HDR, sizeof hd)) { ESP_LOGE(TAG, "sauvegarde absente ou incompatible"); return false; }
    if (!get("sg", &G, sizeof G) || !get("sj", journal, sizeof journal) || !get("sr", &last_result, sizeof last_result)) { ESP_LOGE(TAG, "sauvegarde illisible"); return false; }
    G.planb = 0;
    return true;
}
void save_clear(void) { del("sh"); del("sg"); del("sj"); del("sr"); commit(); }

// ── Journal de batterie ──
static struct { uint16_t n, head; uint8_t session; blog_entry_t e[BLOG_N]; } blog;
static bool blog_loaded;
static void blog_load(void) { if (blog_loaded) return; blog_loaded = true; if (!get("blog", &blog, sizeof blog)) memset(&blog, 0, sizeof blog); }
void blog_add(uint16_t minute, uint16_t mv, bool start)
{
    blog_load();
    if (start) blog.session++;
    blog.e[blog.head] = (blog_entry_t){ blog.session, start ? 1 : 0, minute, mv };
    blog.head = (blog.head + 1) % BLOG_N; if (blog.n < BLOG_N) blog.n++;
    put("blog", &blog, sizeof blog); commit();
}
void blog_print(void)
{
    blog_load();
    printf("=== JOURNAL BATTERIE (%d mesures, session courante %d) ===\n", blog.n, blog.session);
    for (int i = 0; i < blog.n; i++) { const blog_entry_t *e = &blog.e[(blog.head + BLOG_N - blog.n + i) % BLOG_N]; printf("BLOG s%d %s%u min %u mV\n", e->session, e->flags ? "début " : "", e->minute, e->mv); }
}
