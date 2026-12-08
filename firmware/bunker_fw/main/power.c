#include "driver/gpio.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "board.h"
#include "power.h"

static adc_oneshot_unit_handle_t adc;
static adc_cali_handle_t cali;
static bool cal_ok;

void power_init(void)
{
    gpio_config_t out = { .pin_bit_mask = 1ULL << PIN_BAT_EN, .mode = GPIO_MODE_OUTPUT };
    gpio_config(&out);
    gpio_set_level(PIN_BAT_EN, 1);
    gpio_config_t in = { .pin_bit_mask = (1ULL << PIN_BOOT_KEY) | (1ULL << PIN_PWR_KEY), .mode = GPIO_MODE_INPUT, .pull_up_en = GPIO_PULLUP_ENABLE };
    gpio_config(&in);

    adc_oneshot_unit_init_cfg_t ic = { .unit_id = ADC_UNIT_1 };
    if (adc_oneshot_new_unit(&ic, &adc) != ESP_OK) return;
    adc_oneshot_chan_cfg_t ch = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
    adc_oneshot_config_channel(adc, BAT_ADC_CHAN, &ch);
    adc_cali_curve_fitting_config_t cc = { .unit_id = ADC_UNIT_1, .chan = BAT_ADC_CHAN, .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
    cal_ok = adc_cali_create_scheme_curve_fitting(&cc, &cali) == ESP_OK;
}

int battery_mv(void)
{
    if (!cal_ok) return -1;
    int sum = 0;
    for (int i = 0; i < 8; i++) { int raw = 0, mv = 0; adc_oneshot_read(adc, BAT_ADC_CHAN, &raw); adc_cali_raw_to_voltage(cali, raw, &mv); sum += mv; }
    return sum / 8 * 3;   // pont diviseur ÷3 sur la carte
}

void power_off(void) { gpio_set_level(PIN_BAT_EN, 0); }
int battery_pct(int mv)
{
    static const int16_t P[][2] = { {4150, 100}, {4000, 85}, {3900, 72}, {3800, 55}, {3700, 35}, {3600, 18}, {3500, 8}, {3400, 2}, {3300, 0} };
    if (mv >= P[0][0]) return 100;
    for (int i = 1; i < 9; i++) if (mv >= P[i][0]) return P[i][1] + (mv - P[i][0]) * (P[i - 1][1] - P[i][1]) / (P[i - 1][0] - P[i][0]);
    return 0;
}
bool boot_key_down(void) { return !gpio_get_level(PIN_BOOT_KEY); }
bool pwr_key_down(void) { return !gpio_get_level(PIN_PWR_KEY); }
