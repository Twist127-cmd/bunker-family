// Point d'entrée du banc d'essai (RV32IM nu) : initialise la pile puis appelle _cstart → main.
__attribute__((naked, section(".text.start"))) void _start(void)
{
    asm volatile("la sp, __stack_top\n call _cstart\n");
}
