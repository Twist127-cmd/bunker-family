set(srcs "main.c" "gfx.c" "portraits.c" "backgrounds.c" "lcd.c" "input.c" "audio.c" "power.c" "app.c" "save.c"
         "engine.c" "generated/bf_data.c")
if(BF_SELFTEST)
    list(APPEND srcs "selftest.c")
endif()
idf_component_register(
    SRCS ${srcs}
    INCLUDE_DIRS "."
    PRIV_REQUIRES esp_lcd esp_driver_spi esp_driver_gpio esp_driver_ledc esp_driver_i2c esp_driver_i2s esp_adc esp_timer spi_flash nvs_flash esp_hw_support
)
# Mode vérification du moteur : idf.py -DBF_SELFTEST=1 build (revenir avec -DBF_SELFTEST=0)
if(BF_SELFTEST)
    target_compile_definitions(${COMPONENT_LIB} PRIVATE BF_SELFTEST=1)
endif()
# Mode démo (la console joue seule) : idf.py -DBF_DEMO=1 build (revenir avec -DBF_DEMO=0)
if(BF_DEMO)
    target_compile_definitions(${COMPONENT_LIB} PRIVATE BF_DEMO=1)
endif()
