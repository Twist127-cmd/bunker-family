// Mini bibliothèque C pour le banc d'essai (RV32IM nu, sans newlib) : juste ce qu'utilisent engine.c et selftest.c.
#include <stdarg.h>
#include <stddef.h>
#include <stdint.h>

static long sys3(long n, long a, long b, long c)
{
    register long a0 asm("a0") = a, a1 asm("a1") = b, a2 asm("a2") = c, a7 asm("a7") = n;
    asm volatile("ecall" : "+r"(a0) : "r"(a1), "r"(a2), "r"(a7) : "memory");
    return a0;
}
void _exit(int code) { sys3(93, code, 0, 0); for (;;) {} }
int64_t esp_timer_get_time(void)
{
    register long a0 asm("a0"), a1 asm("a1"), a7 asm("a7") = 1000;
    asm volatile("ecall" : "=r"(a0), "=r"(a1) : "r"(a7) : "memory");
    uint64_t n = ((uint64_t)(uint32_t)a1 << 32) | (uint32_t)a0;
    return (int64_t)(n / 160);
}

void *memcpy(void *d, const void *s, size_t n) { uint8_t *o = d; const uint8_t *i = s; while (n--) *o++ = *i++; return d; }
void *memmove(void *d, const void *s, size_t n) { uint8_t *o = d; const uint8_t *i = s; if (o < i) while (n--) *o++ = *i++; else { o += n; i += n; while (n--) *--o = *--i; } return d; }
void *memset(void *d, int c, size_t n) { uint8_t *o = d; while (n--) *o++ = (uint8_t)c; return d; }
int memcmp(const void *a, const void *b, size_t n) { const uint8_t *x = a, *y = b; for (; n; n--, x++, y++) if (*x != *y) return *x - *y; return 0; }
size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }
int strcmp(const char *a, const char *b) { while (*a && *a == *b) a++, b++; return (uint8_t)*a - (uint8_t)*b; }
int strncmp(const char *a, const char *b, size_t n) { for (; n; n--, a++, b++) { if (*a != *b) return (uint8_t)*a - (uint8_t)*b; if (!*a) return 0; } return 0; }
char *strncpy(char *d, const char *s, size_t n) { size_t i = 0; for (; i < n && s[i]; i++) d[i] = s[i]; for (; i < n; i++) d[i] = 0; return d; }
char *strchr(const char *s, int c) { for (; *s; s++) if (*s == (char)c) return (char *)s; return c ? 0 : (char *)s; }
char *strstr(const char *h, const char *n) { size_t l = strlen(n); if (!l) return (char *)h; for (; *h; h++) if (!strncmp(h, n, l)) return (char *)h; return 0; }
double floor(double x) { long long i = (long long)x; double d = (double)i; return d > x ? d - 1 : d; }

// vsnprintf : %d %i %u %x %X %s %c %% ; drapeaux - 0 ; largeur ; précision (.N .*) ; longueurs l ll
static void put(char *o, size_t sz, size_t *k, char c) { if (*k + 1 < sz) o[*k] = c; (*k)++; }
int vsnprintf(char *o, size_t sz, const char *f, va_list ap)
{
    size_t k = 0;
    for (; *f; f++) {
        if (*f != '%') { put(o, sz, &k, *f); continue; }
        f++;
        int left = 0, zero = 0, width = 0, prec = -1, lng = 0;
        for (;; f++) { if (*f == '-') left = 1; else if (*f == '0') zero = 1; else break; }
        if (*f == '*') { width = va_arg(ap, int); f++; } else while (*f >= '0' && *f <= '9') width = width * 10 + (*f++ - '0');
        if (*f == '.') { f++; prec = 0; if (*f == '*') { prec = va_arg(ap, int); f++; } else while (*f >= '0' && *f <= '9') prec = prec * 10 + (*f++ - '0'); }
        while (*f == 'l') { lng++; f++; }
        char buf[32]; int n = 0; const char *s = buf; int sl;
        switch (*f) {
        case 'd': case 'i': case 'u': case 'x': case 'X': {
            unsigned long long v; int neg = 0;
            if (*f == 'd' || *f == 'i') { long long x = lng >= 2 ? va_arg(ap, long long) : lng ? va_arg(ap, long) : va_arg(ap, int); if (x < 0) { neg = 1; v = (unsigned long long)(-x); } else v = x; }
            else v = lng >= 2 ? va_arg(ap, unsigned long long) : lng ? va_arg(ap, unsigned long) : va_arg(ap, unsigned int);
            unsigned base = (*f == 'x' || *f == 'X') ? 16 : 10;
            char t[24]; int m = 0; do { unsigned d = (unsigned)(v % base); t[m++] = d < 10 ? '0' + d : (*f == 'X' ? 'A' : 'a') + d - 10; v /= base; } while (v);
            if (neg) buf[n++] = '-';
            int pad = width - m - neg;
            if (zero && !left) while (pad-- > 0) buf[n++] = '0';
            while (m) buf[n++] = t[--m];
            sl = n; break;
        }
        case 's': s = va_arg(ap, const char *); if (!s) s = "(null)"; sl = (int)strlen(s); if (prec >= 0 && prec < sl) sl = prec; break;
        case 'c': buf[0] = (char)va_arg(ap, int); sl = 1; break;
        case '%': buf[0] = '%'; sl = 1; break;
        default: buf[0] = '?'; sl = 1; break;
        }
        int pad = width - sl;
        if (!left) while (pad-- > 0) put(o, sz, &k, ' ');
        for (int i = 0; i < sl; i++) put(o, sz, &k, s[i]);
        if (left) while (pad-- > 0) put(o, sz, &k, ' ');
    }
    if (sz) o[k < sz ? k : sz - 1] = 0;
    return (int)k;
}
int snprintf(char *o, size_t sz, const char *f, ...) { va_list ap; va_start(ap, f); int n = vsnprintf(o, sz, f, ap); va_end(ap); return n; }
int printf(const char *f, ...)
{
    static char b[2048];
    va_list ap; va_start(ap, f); int n = vsnprintf(b, sizeof b, f, ap); va_end(ap);
    sys3(64, 1, (long)b, n < (int)sizeof b ? n : (int)sizeof b - 1);
    return n;
}
int puts(const char *s) { sys3(64, 1, (long)s, (long)strlen(s)); sys3(64, 1, (long)"\n", 1); return 0; }
int putchar(int c) { char ch = (char)c; sys3(64, 1, (long)&ch, 1); return c; }

extern int main(void);
extern char __bss_start[], __bss_end[];
void _cstart(void) { memset(__bss_start, 0, __bss_end - __bss_start); _exit(main()); }
