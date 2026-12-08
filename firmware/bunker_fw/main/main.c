// BUNKER FAMILY — console ESP32-C6-LCD-1.69.
// Boucle principale : boutons → jeu → rendu → envoi des bandes modifiées à l'écran ; veille, bouton PWR, batterie.
// Maintenir BOOT au démarrage : écran de test matériel.
#include <stdio.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/i2c_master.h"
#include "esp_timer.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_system.h"
#include "board.h"
#include "gfx.h"
#include "lcd.h"
#include "input.h"
#include "audio.h"
#include "power.h"
#include "app.h"
#include "save.h"

static const char *TAG = "bunker";
#define FRAME_MS 33              // ~30 images/s au plus
#define DIM_AFTER_MS (90 * 1000) // luminosité réduite après 90 s sans appui
#define SLEEP_AFTER_MS (5 * 60 * 1000) // écran éteint après 5 min sans appui
#define PWR_LONG_MS 2000         // appui long PWR : extinction
#define BRIGHT 80
#define BRIGHT_DIM 15
#define BAT_LOW_MV 3450
#define BAT_CRIT_MV 3320

static int64_t now_ms(void) { return esp_timer_get_time() / 1000; }

static void shutdown(void)
{
    app_message_screen("Extinction…", "Partie sauvegardée.");
    lcd_present(fb); lcd_backlight(BRIGHT);
    app_autosave();
    sfx("back");
    vTaskDelay(pdMS_TO_TICKS(600));
    lcd_backlight(0);
    power_off();                                   // sur batterie : la carte s'éteint ici
    vTaskDelay(pdMS_TO_TICKS(1500));
    // toujours là : alimentée par l'USB
    app_message_screen("Console éteinte", "Alimentée par l'USB. Appuie sur PWR pour la rallumer.");
    lcd_present(fb); lcd_backlight(30);
    while (pwr_key_down()) vTaskDelay(pdMS_TO_TICKS(50));
    while (!pwr_key_down()) vTaskDelay(pdMS_TO_TICKS(50));
    esp_restart();
}

void app_main(void)
{
    power_init();                       // rester allumé sur batterie, avant tout le reste
    bool hwtest = boot_key_down();

    gfx_init();
    if (!fb) { ESP_LOGE(TAG, "Framebuffer : mémoire insuffisante"); return; }
    lcd_init();
    clear(C_BLACK);
    text_c("BUNKER FAMILY", W / 2, H / 2 - 10, C_AMBER, 2, -1);
    lcd_present(fb);
    lcd_backlight(BRIGHT);

    i2c_master_bus_handle_t bus;
    i2c_master_bus_config_t cfg = {
        .i2c_port = 0, .sda_io_num = PIN_I2C_SDA, .scl_io_num = PIN_I2C_SCL,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7, .flags.enable_internal_pullup = true,
    };
    ESP_ERROR_CHECK(i2c_new_master_bus(&cfg, &bus));
    save_init();
    bool snd = audio_init(bus);
    bool btn = input_start(bus);
    int mv = battery_mv();
    ESP_LOGI(TAG, "Démarrage : son %s, boutons %s, batterie %d mV (%d %%), RAM libre %u Ko%s",
             snd ? "OK" : "ERREUR", btn ? "OK" : "ERREUR", mv, battery_pct(mv),
             (unsigned)(heap_caps_get_free_size(MALLOC_CAP_DEFAULT) / 1024), hwtest ? " — TEST MATÉRIEL" : "");
    blog_print();
    blog_add(0, (uint16_t)mv, true);

#ifdef BF_SELFTEST
    extern void selftest_run(void);
    clear(C_BLACK); text_c("TEST DU MOTEUR…", W / 2, H / 2 - 5, C_AMBER, 1, -1); lcd_present(fb);
    selftest_run();
#endif
    app_init(hwtest);
    app_set_battery(battery_pct(mv));

    int64_t last = now_ms(), stat_t = last, activity = last, bat_t = last, blog_t = last, low_t = 0, boot = last;
    int frames = 0, bands = 0, low_count = 0; int64_t t_render = 0, t_send = 0;
    bool pwr_armed = !pwr_key_down();    // l'appui qui a allumé la carte ne compte pas
    int64_t pwr_down_at = -1;
    enum { AWAKE, DIM, SLEEP } state = AWAKE;
    TickType_t wake = xTaskGetTickCount();
    for (;;) {
        int64_t now = now_ms();
        // ── boutons du jeu ──
        btn_event_t ev;
        bool any = false;
        while (input_get(&ev)) {
            any = true;
            if (state == SLEEP) continue;          // l'appui qui réveille ne joue pas
            app_input(ev);
        }
        // ── bouton PWR : court = écran éteint / allumé ; long = extinction ──
        bool pwr = pwr_key_down(), pwr_short = false;
        if (!pwr_armed) { if (!pwr) pwr_armed = true; }
        else if (pwr && pwr_down_at < 0) pwr_down_at = now;
        else if (pwr && now - pwr_down_at >= PWR_LONG_MS) shutdown();
        else if (!pwr && pwr_down_at >= 0) { pwr_short = now - pwr_down_at >= 30; pwr_down_at = -1; }
        // ── veille ──
        if (any || pwr_short) {
            if (state == SLEEP && (any || pwr_short)) { lcd_sleep(false); app_audio_pause(false); state = AWAKE; lcd_backlight(BRIGHT); }
            else if (pwr_short && state != SLEEP) { app_autosave(); app_audio_pause(true); lcd_sleep(true); state = SLEEP; }
            else if (state == DIM) { lcd_backlight(BRIGHT); state = AWAKE; }
            activity = now;
        }
        if (state == AWAKE && now - activity > DIM_AFTER_MS) { lcd_backlight(BRIGHT_DIM); state = DIM; }
        if (state == DIM && now - activity > SLEEP_AFTER_MS) { app_autosave(); app_audio_pause(true); lcd_sleep(true); state = SLEEP; }
        // ── batterie : mesure toutes les 10 s, journal toutes les 5 min ──
        if (now - bat_t >= 10000) {
            bat_t = now; mv = battery_mv();
            app_set_battery(battery_pct(mv));
            low_count = mv > 0 && mv < BAT_LOW_MV ? low_count + 1 : 0;
            if (low_count >= 3 && (!low_t || now - low_t > 5 * 60 * 1000)) { low_t = now; app_autosave(); if (state != SLEEP) app_toast("Batterie faible : partie sauvegardée", 5000, true); }
            if (mv > 0 && mv < BAT_CRIT_MV && low_count >= 3) { ESP_LOGW(TAG, "Batterie épuisée (%d mV) : extinction", mv); shutdown(); }
        }
        if (now - blog_t >= 5 * 60 * 1000) { blog_t = now; blog_add((uint16_t)((now - boot) / 60000), (uint16_t)mv, false); }
        // ── jeu et écran ──
        app_tick((uint32_t)(now - last));
        last = now;
        if (state != SLEEP) {
            int64_t r0 = esp_timer_get_time();
            app_render();
            int64_t r1 = esp_timer_get_time();
            lcd_present(fb);
            t_render += r1 - r0; t_send += esp_timer_get_time() - r1; bands += lcd_bands_sent(); frames++;
        }
        if (now - stat_t >= 10000) {
            if (frames) ESP_LOGI(TAG, "%.1f img/s · dessin %lld ms · envoi %lld ms (%d bandes/14 en moyenne) · batterie %d mV (%d %%) · RAM libre %u Ko",
                                 frames * 1000.0 / (now - stat_t), t_render / 1000 / frames, t_send / 1000 / frames, bands / frames, mv, battery_pct(mv),
                                 (unsigned)(heap_caps_get_free_size(MALLOC_CAP_DEFAULT) / 1024));
            else ESP_LOGI(TAG, "veille · batterie %d mV (%d %%)", mv, battery_pct(mv));
            stat_t = now; frames = 0; bands = 0; t_render = t_send = 0;
        }
#ifdef BF_DEMO
        { extern void app_demo_tick(void); app_demo_tick(); activity = now; }
#endif
        vTaskDelayUntil(&wake, pdMS_TO_TICKS(state == SLEEP ? 100 : FRAME_MS));
    }
}
