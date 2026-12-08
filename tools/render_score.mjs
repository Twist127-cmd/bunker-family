// Fabrique web/audio/ouverture.m4a : la musique de la cinématique d'ouverture (web/score.js) rendue hors temps réel
// dans Edge, encodée en AAC par le navigateur (WebCodecs) puis rangée dans un fichier MP4 audio classique (.m4a),
// lisible partout (iPhone compris). Un fichier évite au téléphone de synthétiser 90 s de musique chargée en direct
// et garantit la synchronisation image / son.   Usage : node tools/render_score.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { openPage } from './lib/edge.mjs';

const PORT = 5600 + Math.floor(Math.random() * 300);
const srv = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const OUT = path.join(ROOT, 'web', 'audio');
fs.mkdirSync(OUT, { recursive: true });

const page = await openPage(`http://127.0.0.1:${PORT}/web/dev/musique.html`);
try {
  for (const [name, seconds] of [['ouverture', 99]]) {
    const t0 = Date.now();
    const res = JSON.parse(await page.evaluate(`(async () => {
      const m = await import('../score.js');
      const SR = 48000, buf = await m.renderOffline(${JSON.stringify(name)}, ${seconds}, SR);
      const chunks = []; let asc = null;
      const enc = new AudioEncoder({ output: (c, meta) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); chunks.push(b); if (meta && meta.decoderConfig && meta.decoderConfig.description) asc = new Uint8Array(meta.decoderConfig.description); }, error: (e) => { throw e; } });
      enc.configure({ codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 160000 });
      const L = buf.getChannelData(0), R = buf.getChannelData(1), N = 1024;
      for (let i = 0; i < buf.length; i += N) {
        const n = Math.min(N, buf.length - i), data = new Float32Array(n * 2);
        data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
        enc.encode(new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / SR) * 1e6), data }));
      }
      await enc.flush();
      const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
      const all = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      return JSON.stringify({ sr: SR, sizes: chunks.map((c) => c.length), data: b64(all), asc: asc ? b64(asc) : null, frames: buf.length });
    })()`));
    if (!res.asc) throw new Error('configuration AAC absente');
    const m4a = muxM4A(Buffer.from(res.data, 'base64'), res.sizes, Buffer.from(res.asc, 'base64'), res.sr, res.frames);
    fs.writeFileSync(path.join(OUT, name + '.m4a'), m4a);
    console.log(`${name}.m4a : ${(m4a.length / 1024).toFixed(0)} Ko, ${res.sizes.length} trames AAC, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
} finally { await page.close(); srv.kill(); }

// ── Conteneur MP4 audio minimal (ftyp, moov, mdat) ──
function box(type, ...parts) { const body = Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p)))); const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, 'ascii'); return Buffer.concat([h, body]); }
function u8(v) { return Buffer.from([v & 255]); }
function u16(v) { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b; }
function u32(v) { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b; }
function full(type, version, flags, ...parts) { return box(type, u8(version), Buffer.from([(flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts); }
function zeros(n) { return Buffer.alloc(n); }
function desc(tag, body) { const len = body.length; return Buffer.concat([u8(tag), Buffer.from([0x80 | ((len >> 21) & 127), 0x80 | ((len >> 14) & 127), 0x80 | ((len >> 7) & 127), len & 127]), body]); }
function muxM4A(data, sizes, asc, sr, frames) {
  const n = sizes.length, dur = n * 1024;
  const matrix = Buffer.concat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);
  const esds = full('esds', 0, 0, desc(3, Buffer.concat([u16(1), u8(0),
    desc(4, Buffer.concat([u8(0x40), u8(0x15), Buffer.from([0, 0x18, 0]), u32(192000), u32(160000), desc(5, asc)])),
    desc(6, u8(2))])));
  const mp4a = box('mp4a', zeros(6), u16(1), zeros(8), u16(2), u16(16), u16(0), u16(0), u32(sr * 65536), esds);
  const stbl = (co) => box('stbl', full('stsd', 0, 0, u32(1), mp4a), full('stts', 0, 0, u32(1), u32(n), u32(1024)),
    full('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)), full('stsz', 0, 0, u32(0), u32(n), ...sizes.map(u32)), full('stco', 0, 0, u32(1), u32(co)));
  const moov = (co) => box('moov',
    full('mvhd', 0, 0, u32(0), u32(0), u32(sr), u32(dur), u32(0x10000), u16(0x100), zeros(10), matrix, zeros(24), u32(2)),
    box('trak',
      full('tkhd', 0, 7, u32(0), u32(0), u32(1), u32(0), u32(dur), zeros(8), u16(0), u16(0), u16(0x100), u16(0), matrix, u32(0), u32(0)),
      box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(sr), u32(dur), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), Buffer.from('soun'), zeros(12), Buffer.from('BunkerFamily\0')),
        box('minf', full('smhd', 0, 0, u16(0), u16(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl(co)))));
  const ftyp = box('ftyp', Buffer.from('M4A '), u32(0), Buffer.from('M4A mp42isom'));
  const size0 = moov(0).length;
  return Buffer.concat([ftyp, moov(ftyp.length + size0 + 8), box('mdat', data)]);
}
