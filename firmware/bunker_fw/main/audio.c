// Mélangeur audio : même musique, mêmes effets et mêmes voix que web/main.js, rendus en 16 kHz mono.
// Arithmétique entière dans la boucle d'échantillons ; enveloppes recalculées toutes les 1 ms (16 échantillons).
#include <string.h>
#include <math.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "driver/i2s_std.h"
#include "driver/i2c_master.h"
#include "esp_log.h"
#include "esp_codec_dev.h"
#include "esp_codec_dev_defaults.h"
#include "board.h"
#include "audio.h"
#include "generated/bf_data.h"

static const char *TAG = "audio";
#define FS AUDIO_RATE
#define SUB 16                       // sous-bloc d'enveloppe (1 ms)
#define BLOCK (FS / 100)             // 10 ms par écriture
#define OUT_K 4.5f                   // gain global (gain WebAudio 1.0 → 4,5 × pleine échelle, avec écrêtage)

typedef struct { uint16_t f, ms; uint8_t w; } note_t;
typedef struct { const char *id; note_t n[8]; } sfx_t;
enum { SQ = WAVE_SQUARE, SI = WAVE_SINE, SA = WAVE_SAWTOOTH, TR = WAVE_TRIANGLE };
static const sfx_t SFX[] = {
    {"click", {{880,30,SQ}}}, {"select", {{660,50,SQ},{990,50,SQ}}}, {"confirm", {{523,60,SQ},{784,80,SQ}}},
    {"back", {{440,50,SQ},{330,60,SQ}}}, {"success", {{523,70,SQ},{659,70,SQ},{784,120,SQ}}}, {"fail", {{300,100,SA},{200,160,SA}}},
    {"alarm", {{880,150,SA},{660,150,SA},{880,150,SA},{660,150,SA}}}, {"radio", {{1200,40,SQ},{0,30,SQ},{1500,40,SQ},{0,30,SQ},{900,80,SQ}}},
    {"door", {{90,200,SA},{60,250,SA}}}, {"knock", {{160,50,SQ},{0,80,SQ},{160,50,SQ},{0,80,SQ},{160,50,SQ}}},
    {"secret", {{784,80,SQ},{988,80,SQ},{1175,80,SQ},{1568,200,SQ}}}, {"hurt", {{220,80,SA},{150,140,SA}}}, {"heal", {{523,80,SI},{784,140,SI}}},
    {"repair", {{300,40,SQ},{0,30,SQ},{300,40,SQ},{600,100,SQ}}}, {"weird", {{120,120,SA},{180,100,TR},{95,250,SA}}},
    {"loud", {{220,100,SA},{330,100,SA},{440,300,SA}}}, {"laugh", {{600,50,SQ},{700,50,SQ},{600,50,SQ},{750,50,SQ},{600,50,SQ},{800,100,SQ}}},
    {"cheers", {{1046,50,TR},{1318,120,TR}}}, {"cook", {{392,80,TR},{523,80,TR},{659,150,TR}}}, {"planb", {{523,50,SQ},{392,50,SQ},{523,50,SQ},{659,120,SQ}}},
    {"fanfare", {{523,100,SQ},{523,100,SQ},{784,250,SQ}}}, {"rescue", {{392,120,SQ},{523,120,SQ},{659,120,SQ},{784,300,SQ}}},
    {"victory", {{523,120,SQ},{659,120,SQ},{784,120,SQ},{1046,400,SQ}}}, {"defeat", {{392,200,TR},{330,200,TR},{262,500,TR}}},
    {"item", {{988,50,SQ},{1318,100,SQ}}}, {"talk", {{500,30,SQ},{600,30,SQ}}}, {"rest", {{330,200,SI},{262,300,SI}}},
    {"laugh_low", {{300,60,SQ},{360,60,SQ},{300,60,SQ},{380,80,SQ}}},
    {"laugh_big", {{600,50,SQ},{720,50,SQ},{600,50,SQ},{760,50,SQ},{600,50,SQ},{800,50,SQ},{640,50,SQ},{880,120,SQ}}},
    {"myboy", {{180,120,SA},{240,120,SA},{300,280,SA}}}, {"scream", {{900,100,SA},{1200,180,SA}}},
    {"whisper", {{2400,30,SA},{0,30,SQ},{2200,30,SA}}}, {"huh", {{200,80,SI},{280,140,SI}}},
    {"growl_dog", {{160,120,SA},{140,160,SA}}}, {"purr", {{60,80,TR},{0,30,SQ},{62,80,TR},{0,30,SQ},{60,80,TR}}},
    {"growl", {{70,250,SA},{55,350,SA}}}, {"scratch", {{1800,30,SA},{0,40,SQ},{1600,30,SA},{0,40,SQ},{1900,30,SA}}},
    {"bark", {{420,70,SQ},{0,50,SQ},{380,90,SQ}}}, {"whine", {{900,150,SI},{700,200,SI}}}, {"sniff", {{2000,20,SA},{0,30,SQ},{2100,20,SA}}},
    {"chirp", {{2200,40,SI},{2600,40,SI},{2300,50,SI}}}, {"cough", {{160,80,SA},{0,60,SQ},{140,100,SA}}},
    {"beep", {{1320,50,SQ},{0,40,SQ},{1760,60,SQ}}}, {"coins", {{1500,40,TR},{2000,40,TR},{2500,80,TR}}},
    {"computer", {{1500,30,SQ},{1700,30,SQ},{1300,30,SQ},{1900,50,SQ}}}, {"burst", {{100,300,SA}}}, {"angry", {{200,80,SA},{180,120,SA}}},
};

// ── Oscillateur entier ──
static int16_t SIN[256];
typedef struct { uint32_t ph, inc; uint8_t w; int32_t g; } osc_t;   // g : gain Q15 (déjà × OUT_K)
static inline uint32_t inc_of(float f) { return (uint32_t)(f * (4294967296.0f / FS)); }
static inline int32_t wave(uint8_t w, uint32_t ph)
{
    switch (w) {
    case WAVE_SINE: return SIN[ph >> 24];
    case WAVE_SAWTOOTH: return ((int32_t)(ph >> 16) - 32768) * 9 / 16;      // scie et carré tempérés (×0,55)
    case WAVE_TRIANGLE: { int32_t x = ph >> 15; return x < 65536 ? x - 32768 : 98303 - x; }
    default: return ph < 0x80000000u ? 18000 : -18000;
    }
}
static inline int32_t gq(float g) { float v = g * OUT_K * 32767.0f; return v > 32767.0f ? 32767 : v < 0 ? 0 : (int32_t)v; }

// ── Commandes ──
enum { CMD_SFX, CMD_MUSIC, CMD_AMB, CMD_VOICE, CMD_VOL };
typedef struct { uint8_t cmd; int16_t a; const void *p; note_t n[8]; } cmd_t;
static QueueHandle_t q;
static esp_codec_dev_handle_t spk;
static bool out_ok;
static volatile int volume = 2;

// ── État du mélangeur (tâche audio uniquement) ──
static struct { bool on; int k; int32_t left, total; float g, decay; osc_t o; note_t n[8]; } SF;            // effet
static struct { bool on; int32_t left, total; float g, decay; osc_t o; } VO;                                // voix
static struct {
    const music_track_t *t;
    struct { int pos; int32_t left, total, el; float g; osc_t o; bool done; } v[2];
} MU;
static struct { const ambience_t *a; osc_t h[3]; int32_t lp, lp2, bp; uint32_t rnd; int32_t drip_left, drip_total; float drip_g; osc_t drip; float lfo; int32_t next_drip; } AM;

static float mfreq(int n) { return 440.0f * powf(2.0f, (n - 69) / 12.0f); }

static void sfx_note_start(void)
{
    while (SF.k < 8 && SF.n[SF.k].ms) {
        const note_t *n = &SF.n[SF.k];
        SF.total = SF.left = FS * n->ms / 1000;
        SF.g = 0.06f * volume;
        SF.decay = powf(0.0008f / (0.06f * (volume ? volume : 1)), (float)SUB / (SF.total ? SF.total : 1));
        SF.o.w = n->w; SF.o.inc = n->f ? inc_of(n->f) : 0; SF.o.ph = 0;
        return;
    }
    SF.on = false;
}

static void music_note(int k)
{
    const music_voice_t *mv = &MU.t->voices[k];
    if (MU.v[k].pos >= mv->n) { if (!MU.t->loop) { MU.v[k].done = true; return; } MU.v[k].pos = 0; }
    int i = MU.v[k].pos++;
    float eighth = 30.0f / MU.t->bpm;
    MU.v[k].total = MU.v[k].left = (int32_t)(mv->dur[i] * eighth * FS);
    MU.v[k].el = 0; MU.v[k].g = 0;
    MU.v[k].o.w = mv->wave; MU.v[k].o.inc = mv->note[i] ? inc_of(mfreq(mv->note[i])) : 0;
}

static void handle(const cmd_t *c)
{
    switch (c->cmd) {
    case CMD_SFX: memcpy(SF.n, c->n, sizeof SF.n); SF.k = 0; SF.on = true; sfx_note_start(); break;
    case CMD_MUSIC:
        memset(&MU, 0, sizeof MU);
        if (c->a >= 0 && c->a < NTRACK) { MU.t = &bf_music[c->a]; for (int k = 0; k < MU.t->nvoices; k++) music_note(k); }
        break;
    case CMD_AMB:
        memset(&AM, 0, sizeof AM); AM.rnd = 12345;
        if (c->a >= 0 && c->a < NAMB) {
            AM.a = &bf_ambiences[c->a];
            for (int m = 0; m < 3; m++) { AM.h[m].w = WAVE_SAWTOOTH; AM.h[m].inc = inc_of(AM.a->freq * (m + 1)); }
        }
        break;
    case CMD_VOICE: {
        const voice_t *v = c->p;
        float jitter = 1.0f + (v->var100 / 100.0f) * ((((c->a * 7919) % 100) / 50.0f) - 1.0f);
        VO.o.w = v->wave; VO.o.inc = inc_of(v->pitch * jitter); VO.o.ph = 0;
        VO.total = VO.left = FS * v->ms / 1000;
        VO.g = 0.035f * volume * (v->vol100 / 100.0f);
        VO.decay = powf(0.0001f / (VO.g > 0 ? VO.g : 1), (float)SUB / (VO.total ? VO.total : 1));
        VO.on = true; break;
    }
    case CMD_VOL: volume = c->a; if (!volume) { SF.on = VO.on = false; memset(&MU, 0, sizeof MU); AM.a = NULL; } break;
    }
}

// Rend BLOCK échantillons dans out
static void render(int16_t *out)
{
    for (int s0 = 0; s0 < BLOCK; s0 += SUB) {
        // gains du sous-bloc
        int32_t gs = 0, gv = 0, gm[2] = { 0, 0 }, ga = 0;
        if (SF.on) { gs = gq(SF.g); SF.g *= SF.decay; }
        if (VO.on) { float a = (float)(VO.total - VO.left) / (FS * 0.005f); gv = gq(VO.g * (a < 1 ? a : 1)); VO.g *= VO.decay; }
        if (MU.t) for (int k = 0; k < MU.t->nvoices; k++) {
            if (MU.v[k].done || !MU.v[k].o.inc) continue;
            float vol = 0.035f * volume * (MU.t->voices[k].vol100 / 100.0f);
            float el = MU.v[k].el / (float)FS, dur = MU.v[k].total / (float)FS, e;
            if (el < 0.01f) e = el / 0.01f;
            else if (el < dur * 0.7f) e = 1;
            else e = expf(-(el - dur * 0.7f) / (dur * 0.15f));
            gm[k] = gq(vol * e);
        }
        if (AM.a) ga = gq(0.012f * volume * (AM.a->vol100 / 100.0f));
        for (int s = s0; s < s0 + SUB; s++) {
            int32_t acc = 0;
            if (SF.on && SF.o.inc) { acc += (wave(SF.o.w, SF.o.ph) * gs) >> 15; SF.o.ph += SF.o.inc; }
            if (VO.on) { acc += (wave(VO.o.w, VO.o.ph) * gv) >> 15; VO.o.ph += VO.o.inc; }
            for (int k = 0; k < 2; k++) if (gm[k]) { acc += (wave(MU.v[k].o.w, MU.v[k].o.ph) * gm[k]) >> 15; MU.v[k].o.ph += MU.v[k].o.inc; }
            if (AM.a) {
                int32_t x = 0;
                switch (AM.a->type) {
                case AMB_HUM: x = (wave(WAVE_SAWTOOTH, AM.h[0].ph) + wave(WAVE_SAWTOOTH, AM.h[1].ph) * 2 / 5 + wave(WAVE_SAWTOOTH, AM.h[2].ph) * 3 / 20) / 2;
                    for (int m = 0; m < 3; m++) { AM.h[m].ph += AM.h[m].inc; }
                    break;
                case AMB_DRIP:
                    if (AM.drip_left > 0) { x = (wave(WAVE_SINE, AM.drip.ph) * gq(AM.drip_g)) >> 15; AM.drip.ph += AM.drip.inc; AM.drip_left--; }
                    break;
                default: {
                    AM.rnd = AM.rnd * 1103515245u + 12345u;
                    int32_t n = (int32_t)(AM.rnd >> 16) - 32768;
                    int32_t a1 = AM.bp;                         // coefficient de filtre (Q15), mis à jour par sous-bloc
                    AM.lp += ((n - AM.lp) * a1) >> 15;
                    if (AM.a->type == AMB_STATIC) { AM.lp2 += ((AM.lp - AM.lp2) * (a1 / 2)) >> 15; x = (AM.lp - AM.lp2) * 2; }
                    else x = AM.lp;
                }
                }
                acc += (x * ga) >> 15;
            }
            SF.left -= SF.on ? 1 : 0; VO.left -= VO.on ? 1 : 0;
            if (SF.on && SF.left <= 0) { SF.k++; sfx_note_start(); gs = SF.on ? gq(SF.g) : 0; }
            if (VO.on && VO.left <= 0) { VO.on = false; gv = 0; }
            if (MU.t) for (int k = 0; k < MU.t->nvoices; k++) if (!MU.v[k].done) { MU.v[k].el++; if (--MU.v[k].left <= 0) { music_note(k); gm[k] = 0; } }
            out[s] = (int16_t)(acc > 32767 ? 32767 : acc < -32768 ? -32768 : acc);
        }
        // ambiance : coefficients et gouttes (par sous-bloc)
        if (AM.a) {
            float f = AM.a->freq;
            if (AM.a->type == AMB_WIND) { AM.lfo += 0.15f * SUB / FS; f += AM.a->freq * 0.5f * sinf(AM.lfo * 6.2831853f); }
            float a1 = 1.0f - expf(-6.2831853f * (f < 20 ? 20 : f) / FS);
            AM.bp = (int32_t)(a1 * 32767);
            if (AM.a->type == AMB_DRIP) {
                if (--AM.next_drip <= 0) {
                    AM.next_drip = 400;                                          // toutes les 400 ms, 35 % de chances
                    AM.rnd = AM.rnd * 1103515245u + 12345u;
                    if ((AM.rnd >> 16) % 100 < 35) { AM.drip_total = AM.drip_left = FS * 12 / 100; AM.drip_g = 3; AM.drip.inc = inc_of(AM.a->freq * (0.8f + ((AM.rnd >> 8) % 40) / 100.0f)); }
                } else if (AM.drip_left > 0) { AM.drip_g *= 0.944f; AM.drip.inc = (uint32_t)(AM.drip.inc * 0.991f); }
            }
        }
    }
}

static void task(void *arg)
{
    static int16_t buf[BLOCK];
    cmd_t c;
    for (;;) {
        bool active = SF.on || VO.on || MU.t || AM.a;
        if (xQueueReceive(q, &c, active ? 0 : portMAX_DELAY) == pdTRUE) { handle(&c); while (xQueueReceive(q, &c, 0) == pdTRUE) handle(&c); }
        if (!(SF.on || VO.on || MU.t || AM.a)) { memset(buf, 0, sizeof buf); if (out_ok) esp_codec_dev_write(spk, buf, sizeof buf); continue; }
        render(buf);
        if (out_ok) esp_codec_dev_write(spk, buf, sizeof buf);
        else vTaskDelay(pdMS_TO_TICKS(10));
    }
}

bool audio_init(void *bus)
{
    for (int i = 0; i < 256; i++) SIN[i] = (int16_t)(sinf(i * 6.2831853f / 256) * 32767);
    q = xQueueCreate(8, sizeof(cmd_t));
    if (bus) {
        i2s_chan_handle_t tx;
        i2s_chan_config_t cc = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
        cc.auto_clear = true;
        if (i2s_new_channel(&cc, &tx, NULL) == ESP_OK) {
            i2s_std_config_t sc = {
                .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(AUDIO_RATE),
                .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
                .gpio_cfg = { .mclk = PIN_I2S_MCLK, .bclk = PIN_I2S_BCLK, .ws = PIN_I2S_WS, .dout = PIN_I2S_DOUT, .din = I2S_GPIO_UNUSED },
            };
            sc.clk_cfg.mclk_multiple = I2S_MCLK_MULTIPLE_256;
            if (i2s_channel_init_std_mode(tx, &sc) == ESP_OK && i2s_channel_enable(tx) == ESP_OK) {
                audio_codec_i2s_cfg_t i2s_cfg = { .tx_handle = tx };
                const audio_codec_data_if_t *data_if = audio_codec_new_i2s_data(&i2s_cfg);
                audio_codec_i2c_cfg_t i2c_cfg = { .addr = ES8311_CODEC_DEFAULT_ADDR, .bus_handle = bus };
                const audio_codec_ctrl_if_t *ctrl_if = audio_codec_new_i2c_ctrl(&i2c_cfg);
                const audio_codec_gpio_if_t *gpio_if = audio_codec_new_gpio();
                es8311_codec_cfg_t es = { .ctrl_if = ctrl_if, .gpio_if = gpio_if, .codec_mode = ESP_CODEC_DEV_WORK_MODE_DAC, .pa_pin = -1, .use_mclk = true };
                es.hw_gain.pa_voltage = 5.0; es.hw_gain.codec_dac_voltage = 3.3;
                const audio_codec_if_t *codec_if = es8311_codec_new(&es);
                if (data_if && ctrl_if && codec_if) {
                    esp_codec_dev_cfg_t dev = { .dev_type = ESP_CODEC_DEV_TYPE_OUT, .codec_if = codec_if, .data_if = data_if };
                    spk = esp_codec_dev_new(&dev);
                    esp_codec_dev_sample_info_t fs = { .sample_rate = AUDIO_RATE, .channel = 1, .bits_per_sample = 16 };
                    out_ok = spk && esp_codec_dev_open(spk, &fs) == ESP_CODEC_DEV_OK;
                    if (out_ok) esp_codec_dev_set_out_vol(spk, 70);
                }
            }
        }
        if (!out_ok) ESP_LOGE(TAG, "ES8311 : initialisation impossible");
    }
    xTaskCreate(task, "audio", 4096, NULL, 5, NULL);
    return out_ok;
}

static void send(cmd_t *c) { if (q) xQueueSend(q, c, 0); }
void audio_volume(int v) { cmd_t c = { .cmd = CMD_VOL, .a = (int16_t)(v < 0 ? 0 : v > 3 ? 3 : v) }; volume = c.a; send(&c); }
void audio_music(int t) { cmd_t c = { .cmd = CMD_MUSIC, .a = (int16_t)(volume ? t : -1) }; send(&c); }
void audio_ambience(int a) { cmd_t c = { .cmd = CMD_AMB, .a = (int16_t)(volume ? a : -1) }; send(&c); }
void audio_voice(const voice_t *v, int k) { if (!volume || !v) return; cmd_t c = { .cmd = CMD_VOICE, .a = (int16_t)k, .p = v }; send(&c); }
void sfx(const char *id)
{
    if (!volume || !id) return;
    for (unsigned i = 0; i < sizeof SFX / sizeof SFX[0]; i++) if (!strcmp(SFX[i].id, id)) { cmd_t c = { .cmd = CMD_SFX }; memcpy(c.n, SFX[i].n, sizeof c.n); send(&c); return; }
}
void tone(uint16_t f, uint16_t ms) { if (!volume) return; cmd_t c = { .cmd = CMD_SFX }; c.n[0] = (note_t){ f, ms, SI }; send(&c); }
