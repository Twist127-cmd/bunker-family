// Pilote d'écran : réglages validés sur la carte le 01/12/2026 (inversion, décalage de 20 lignes, RGB).
// Envoi par bandes de 20 lignes : seules les bandes qui ont changé depuis l'image précédente sont transmises
// (empreinte par bande) → moins de SPI, plus de fluidité, moins de consommation.
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "driver/spi_master.h"
#include "driver/ledc.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_panel_vendor.h"
#include "esp_lcd_panel_ops.h"
#include "esp_heap_caps.h"
#include "esp_err.h"
#include "board.h"
#include "lcd.h"

#define BAND 20
#define NBANDS (LCD_H / BAND)
static esp_lcd_panel_handle_t panel;
static SemaphoreHandle_t done;
static uint16_t *band[2];            // tampons DMA (octets inversés : le ST7789 attend l'octet de poids fort en premier)
static uint32_t band_hash[NBANDS];
static bool force_all = true;
static int sent_last;

static bool on_done(esp_lcd_panel_io_handle_t io, esp_lcd_panel_io_event_data_t *e, void *ctx)
{
    BaseType_t woken = pdFALSE;
    xSemaphoreGiveFromISR(done, &woken);
    return woken == pdTRUE;
}

void lcd_backlight(uint8_t percent)
{
    if (percent > 100) percent = 100;
    ledc_set_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0, (1023 * percent) / 100);
    ledc_update_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0);
}

void lcd_init(void)
{
    done = xSemaphoreCreateCounting(NBANDS + 2, 0);
    for (int i = 0; i < 2; i++) band[i] = heap_caps_malloc(LCD_W * BAND * 2, MALLOC_CAP_DMA | MALLOC_CAP_INTERNAL);

    spi_bus_config_t bus = {
        .sclk_io_num = PIN_LCD_SCLK, .mosi_io_num = PIN_LCD_MOSI, .miso_io_num = -1,
        .quadwp_io_num = -1, .quadhd_io_num = -1, .max_transfer_sz = LCD_W * BAND * 2,
    };
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO));
    esp_lcd_panel_io_spi_config_t io = {
        .cs_gpio_num = PIN_LCD_CS, .dc_gpio_num = PIN_LCD_DC, .spi_mode = 0, .pclk_hz = LCD_PCLK_HZ,
        .trans_queue_depth = 4, .on_color_trans_done = on_done, .lcd_cmd_bits = 8, .lcd_param_bits = 8,
    };
    esp_lcd_panel_io_handle_t ioh;
    ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi((esp_lcd_spi_bus_handle_t)SPI2_HOST, &io, &ioh));
    esp_lcd_panel_dev_config_t pc = { .reset_gpio_num = PIN_LCD_RST, .rgb_ele_order = LCD_RGB_ELEMENT_ORDER_RGB, .bits_per_pixel = 16 };
    ESP_ERROR_CHECK(esp_lcd_new_panel_st7789(ioh, &pc, &panel));
    ESP_ERROR_CHECK(esp_lcd_panel_reset(panel));
    ESP_ERROR_CHECK(esp_lcd_panel_init(panel));
    ESP_ERROR_CHECK(esp_lcd_panel_invert_color(panel, true));
    ESP_ERROR_CHECK(esp_lcd_panel_set_gap(panel, 0, LCD_Y_GAP));
    ESP_ERROR_CHECK(esp_lcd_panel_mirror(panel, false, false));
    ESP_ERROR_CHECK(esp_lcd_panel_disp_on_off(panel, true));

    ledc_timer_config_t t = { .speed_mode = LEDC_LOW_SPEED_MODE, .timer_num = LEDC_TIMER_0, .duty_resolution = LEDC_TIMER_10_BIT, .freq_hz = 5000, .clk_cfg = LEDC_AUTO_CLK };
    ESP_ERROR_CHECK(ledc_timer_config(&t));
    ledc_channel_config_t c = { .speed_mode = LEDC_LOW_SPEED_MODE, .channel = LEDC_CHANNEL_0, .timer_sel = LEDC_TIMER_0, .intr_type = LEDC_INTR_DISABLE, .gpio_num = PIN_LCD_BL, .duty = 0, .hpoint = 0 };
    ESP_ERROR_CHECK(ledc_channel_config(&c));
}

void lcd_sleep(bool sleep)
{
    if (sleep) { lcd_backlight(0); esp_lcd_panel_disp_on_off(panel, false); esp_lcd_panel_disp_sleep(panel, true); }
    else { esp_lcd_panel_disp_sleep(panel, false); esp_lcd_panel_disp_on_off(panel, true); force_all = true; }
}
void lcd_invalidate(void) { force_all = true; }
int lcd_bands_sent(void) { return sent_last; }

static uint32_t hash_band(const uint32_t *p, int n)
{
    uint32_t h = 2166136261u;
    for (int i = 0; i < n; i++) { h ^= p[i]; h *= 16777619u; }
    return h;
}

void lcd_present(const uint16_t *fb)
{
    int queued = 0, k = 0;
    for (int b = 0; b < NBANDS; b++) {
        const uint16_t *src = fb + b * BAND * LCD_W;
        uint32_t h = hash_band((const uint32_t *)src, LCD_W * BAND / 2);
        if (!force_all && h == band_hash[b]) continue;
        band_hash[b] = h;
        uint16_t *dst = band[k & 1];
        if (queued >= 2) { xSemaphoreTake(done, portMAX_DELAY); queued--; }   // ce tampon est-il libre ?
        // inversion des octets, deux pixels à la fois
        const uint32_t *s32 = (const uint32_t *)src; uint32_t *d32 = (uint32_t *)dst;
        for (int i = 0; i < LCD_W * BAND / 2; i++) { uint32_t v = s32[i]; d32[i] = ((v & 0x00FF00FFu) << 8) | ((v >> 8) & 0x00FF00FFu); }
        esp_lcd_panel_draw_bitmap(panel, 0, b * BAND, LCD_W, (b + 1) * BAND, dst);
        queued++; k++;
    }
    while (queued--) xSemaphoreTake(done, portMAX_DELAY);
    force_all = false;
    sent_last = k;
}
