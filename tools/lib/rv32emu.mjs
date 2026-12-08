// Émulateur RISC-V RV32IM minimal (utilisateur, petit-boutiste) pour exécuter le moteur C du firmware sur PC.
// Appels système (ecall, a7) : 64 write(fd, buf, len), 93 exit(code), 1000 compteur d'instructions (a0 bas, a1 haut).
import fs from 'node:fs';

const MEM = 32 * 1024 * 1024;

export function runElf(file, { onWrite = (s) => process.stdout.write(s), onEcall = null, maxSteps = 5e10 } = {}) {
  const elf = fs.readFileSync(file);
  const dv0 = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
  if (elf.readUInt32BE(0) !== 0x7f454c46) throw new Error('pas un ELF');
  const mem = new Uint8Array(MEM), dv = new DataView(mem.buffer);
  const entry = dv0.getUint32(24, true), phoff = dv0.getUint32(28, true), phsz = dv0.getUint16(42, true), phn = dv0.getUint16(44, true);
  for (let i = 0; i < phn; i++) {
    const o = phoff + i * phsz;
    if (dv0.getUint32(o, true) !== 1) continue;   // PT_LOAD
    const off = dv0.getUint32(o + 4, true), va = dv0.getUint32(o + 8, true), fsz = dv0.getUint32(o + 16, true);
    mem.set(elf.subarray(off, off + fsz), va);
  }
  const x = new Int32Array(32);
  let pc = entry, steps = 0, exitCode = null;
  const dec = new TextDecoder();
  const mulhu = (a, b) => {
    const a0 = a & 0xffff, a1 = a >>> 16, b0 = b & 0xffff, b1 = b >>> 16;
    const p00 = a0 * b0, p01 = a0 * b1, p10 = a1 * b0, p11 = a1 * b1;
    const mid = (p00 >>> 16) + (p01 & 0xffff) + (p10 & 0xffff);
    return (p11 + Math.floor(p01 / 65536) + Math.floor(p10 / 65536) + Math.floor(mid / 65536)) >>> 0;
  };
  while (exitCode === null) {
    if (++steps > maxSteps) throw new Error('trop d\'instructions');
    const ins = dv.getInt32(pc, true);
    const op = ins & 0x7f, rd = (ins >> 7) & 31, f3 = (ins >> 12) & 7, rs1 = (ins >> 15) & 31, rs2 = (ins >> 20) & 31, f7 = (ins >>> 25);
    let next = pc + 4;
    switch (op) {
      case 0x37: if (rd) x[rd] = ins & 0xfffff000; break;                         // LUI
      case 0x17: if (rd) x[rd] = (pc + (ins & 0xfffff000)) | 0; break;            // AUIPC
      case 0x6f: {                                                                   // JAL
        const imm = ((ins >> 31) << 20) | (((ins >> 12) & 0xff) << 12) | (((ins >> 20) & 1) << 11) | (((ins >> 21) & 0x3ff) << 1);
        if (rd) x[rd] = pc + 4; next = (pc + imm) >>> 0; break;
      }
      case 0x67: { const t = (x[rs1] + (ins >> 20)) & ~1; if (rd) x[rd] = pc + 4; next = t >>> 0; break; }   // JALR
      case 0x63: {                                                                   // branches
        const imm = ((ins >> 31) << 12) | (((ins >> 7) & 1) << 11) | (((ins >> 25) & 0x3f) << 5) | (((ins >> 8) & 0xf) << 1);
        const a = x[rs1], b = x[rs2]; let t;
        switch (f3) { case 0: t = a === b; break; case 1: t = a !== b; break; case 4: t = a < b; break; case 5: t = a >= b; break; case 6: t = (a >>> 0) < (b >>> 0); break; case 7: t = (a >>> 0) >= (b >>> 0); break; default: throw new Error('branche ' + f3); }
        if (t) next = (pc + imm) >>> 0; break;
      }
      case 0x03: {                                                                   // loads
        const a = (x[rs1] + (ins >> 20)) >>> 0; let v;
        switch (f3) { case 0: v = dv.getInt8(a); break; case 1: v = dv.getInt16(a, true); break; case 2: v = dv.getInt32(a, true); break; case 4: v = dv.getUint8(a); break; case 5: v = dv.getUint16(a, true); break; default: throw new Error('load ' + f3); }
        if (rd) x[rd] = v; break;
      }
      case 0x23: {                                                                   // stores
        const a = (x[rs1] + (((ins >> 25) << 5) | ((ins >> 7) & 31))) >>> 0, v = x[rs2];
        switch (f3) { case 0: dv.setInt8(a, v); break; case 1: dv.setInt16(a, v, true); break; case 2: dv.setInt32(a, v, true); break; default: throw new Error('store ' + f3); }
        break;
      }
      case 0x13: {                                                                   // OP-IMM
        const imm = ins >> 20, a = x[rs1]; let v;
        switch (f3) {
          case 0: v = a + imm; break; case 2: v = a < imm ? 1 : 0; break; case 3: v = (a >>> 0) < (imm >>> 0) ? 1 : 0; break;
          case 4: v = a ^ imm; break; case 6: v = a | imm; break; case 7: v = a & imm; break;
          case 1: v = a << (imm & 31); break; case 5: v = (imm & 0x400) ? a >> (imm & 31) : a >>> (imm & 31); break;
        }
        if (rd) x[rd] = v; break;
      }
      case 0x33: {                                                                   // OP / M
        const a = x[rs1], b = x[rs2]; let v;
        if (f7 === 1) {
          switch (f3) {
            case 0: v = Math.imul(a, b); break;
            case 1: v = (mulhu(a >>> 0, b >>> 0) - (a < 0 ? b >>> 0 : 0) - (b < 0 ? a >>> 0 : 0)) | 0; break;   // MULH
            case 2: v = (mulhu(a >>> 0, b >>> 0) - (a < 0 ? b >>> 0 : 0)) | 0; break;                           // MULHSU
            case 3: v = mulhu(a >>> 0, b >>> 0) | 0; break;                                                    // MULHU
            case 4: v = b === 0 ? -1 : (a === -2147483648 && b === -1) ? a : (a / b) | 0; break;              // DIV
            case 5: v = b === 0 ? -1 : ((a >>> 0) / (b >>> 0)) | 0; break;                                     // DIVU
            case 6: v = b === 0 ? a : (a === -2147483648 && b === -1) ? 0 : (a % b) | 0; break;               // REM
            case 7: v = b === 0 ? a : ((a >>> 0) % (b >>> 0)) | 0; break;                                      // REMU
          }
        } else {
          switch (f3) {
            case 0: v = f7 ? a - b : a + b; break; case 1: v = a << (b & 31); break;
            case 2: v = a < b ? 1 : 0; break; case 3: v = (a >>> 0) < (b >>> 0) ? 1 : 0; break;
            case 4: v = a ^ b; break; case 5: v = f7 ? a >> (b & 31) : a >>> (b & 31); break;
            case 6: v = a | b; break; case 7: v = a & b; break;
          }
        }
        if (rd) x[rd] = v; break;
      }
      case 0x0f: break;                                                              // FENCE
      case 0x73: {                                                                   // ECALL
        const n = x[17];
        if (n === 64) { onWrite(dec.decode(mem.subarray(x[11] >>> 0, (x[11] >>> 0) + (x[12] >>> 0)), { stream: true })); x[10] = x[12]; }
        else if (n === 93) exitCode = x[10];
        else if (n === 1000) { x[10] = steps % 4294967296 | 0; x[11] = Math.floor(steps / 4294967296) | 0; }
        else if (onEcall && onEcall(n, x, mem)) { /* traité par l'appelant */ }
        else throw new Error('ecall ' + n);
        break;
      }
      default: throw new Error(`instruction inconnue 0x${(ins >>> 0).toString(16)} à 0x${pc.toString(16)}`);
    }
    pc = next;
  }
  return { exitCode, steps };
}
