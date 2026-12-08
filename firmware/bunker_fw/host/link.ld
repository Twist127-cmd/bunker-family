/* Banc d'essai : programme nu chargé à 0x10000, pile en haut des 32 Mo émulés */
ENTRY(_start)
SECTIONS
{
  . = 0x10000;
  .text : { *(.text.start) *(.text .text.*) }
  .rodata : { *(.rodata .rodata.* .srodata .srodata.*) }
  .data : { *(.data .data.* .sdata .sdata.*) }
  __bss_start = .;
  .bss : { *(.bss .bss.* .sbss .sbss.* COMMON) }
  __bss_end = .;
  __global_pointer$ = .;
  __stack_top = 0x1FFFFF0;
  /DISCARD/ : { *(.comment) *(.riscv.attributes) }
}
