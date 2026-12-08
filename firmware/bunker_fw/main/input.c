// Boutons du jeu sur PCF8574 (P4 ◀, P5 ▶, P6 vert, P7 rouge ; appui = 0) + logique ButtonInput de ui/input.js.
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "driver/i2c_master.h"
#include "esp_timer.h"
#include "esp_log.h"
#include "board.h"
#include "input.h"

#define DEBOUNCE_MS     25
#define LONG_PRESS_MS   650
#define REPEAT_DELAY_MS 420
#define REPEAT_RATE_MS  130

static i2c_master_dev_handle_t pcf;
static QueueHandle_t q;
static volatile uint8_t last_raw = 0xFF;

typedef struct { bool raw, stable, long_fired; int64_t raw_since, down_at, next_repeat; } bstate_t;
static bstate_t b[4];

static void push(uint8_t type, uint8_t btn) { btn_event_t e = { type, btn }; xQueueSend(q, &e, 0); }

// Même automate que ButtonInput.update(now, raw) dans ui/input.js
static void update(int64_t now, const bool raw[4])
{
    for (int i = 0; i < 4; i++) {
        bstate_t *s = &b[i];
        if (raw[i] != s->raw) { s->raw = raw[i]; s->raw_since = now; }
        if (s->raw != s->stable && now - s->raw_since >= DEBOUNCE_MS) {
            s->stable = s->raw;
            if (s->stable) {
                s->down_at = now; s->long_fired = false; s->next_repeat = now + REPEAT_DELAY_MS;
                if (i != BTN_BACK) push(EV_PRESS, i);                  // ◀ ▶ VERT : réaction immédiate
            } else if (i == BTN_BACK && !s->long_fired) push(EV_PRESS, i);   // ROUGE court : au relâchement
        }
        if (s->stable) {
            if (i == BTN_BACK && !s->long_fired && now - s->down_at >= LONG_PRESS_MS) { s->long_fired = true; push(EV_LONG, i); }
            if ((i == BTN_LEFT || i == BTN_RIGHT) && now >= s->next_repeat) { s->next_repeat = now + REPEAT_RATE_MS; push(EV_REPEAT, i); }
        }
    }
}

static void task(void *arg)
{
    static const uint8_t bit[4] = { BTN_BIT_LEFT, BTN_BIT_RIGHT, BTN_BIT_OK, BTN_BIT_BACK };
    for (;;) {
        uint8_t v;
        if (i2c_master_receive(pcf, &v, 1, 20) == ESP_OK) {
            last_raw = v;
            bool raw[4];
            for (int i = 0; i < 4; i++) raw[i] = !(v & (1 << bit[i]));
            update(esp_timer_get_time() / 1000, raw);
        }
        vTaskDelay(pdMS_TO_TICKS(5));
    }
}

bool input_start(void *bus)
{
    q = xQueueCreate(16, sizeof(btn_event_t));
    i2c_device_config_t dc = { .dev_addr_length = I2C_ADDR_BIT_LEN_7, .device_address = PCF8574_ADDR, .scl_speed_hz = 100000 };
    if (i2c_master_bus_add_device((i2c_master_bus_handle_t)bus, &dc, &pcf) != ESP_OK) return false;
    uint8_t ff = 0xFF;   // broches à 1 = entrées quasi bidirectionnelles
    if (i2c_master_transmit(pcf, &ff, 1, 50) != ESP_OK) { ESP_LOGE("input", "PCF8574 @0x%02X ne répond pas", PCF8574_ADDR); return false; }
    xTaskCreate(task, "input", 3072, NULL, 6, NULL);
    return true;
}

bool input_get(btn_event_t *ev) { return xQueueReceive(q, ev, 0) == pdTRUE; }
uint8_t input_raw(void) { return last_raw; }
