#pragma once
#include <stddef.h>
#define MALLOC_CAP_DEFAULT 0
#define MALLOC_CAP_INTERNAL 0
#define MALLOC_CAP_8BIT 0
#define MALLOC_CAP_DMA 0
static inline size_t heap_caps_get_free_size(int caps) { (void)caps; return 0; }
static inline size_t heap_caps_get_minimum_free_size(int caps) { (void)caps; return 0; }
void *heap_caps_malloc(size_t n, int caps);
