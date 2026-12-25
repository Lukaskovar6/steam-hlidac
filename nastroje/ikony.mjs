// Vykresli ikony aplikace bez dalsich programu.
import zlib from 'node:zlib'; import fs from 'node:fs';
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), d.length + 8); return o; };
const BG = [30, 33, 41], A = [255, 122, 61], W = [245, 241, 232];
// Motiv: tri rostouci sloupce, nejvyssi sviti
function px(x, y, o) {
  const s = o.scale, u = (x - .5) / s + .5, v = (y - .5) / s + .5;
  const rr = (x0, y0, x1, y1, r) => { const dx = Math.max(x0 + r - u, u - x1 + r, 0), dy = Math.max(y0 + r - v, v - y1 + r, 0); return dx * dx + dy * dy <= r * r && u >= x0 && u <= x1 && v >= y0 && v <= y1; };
  const bars = rr(.2, .56, .36, .8, .035) || rr(.42, .4, .58, .8, .035) ? W : rr(.64, .2, .8, .8, .035) ? A : null;
  if (o.mono) return bars ? [255, 255, 255, 255] : [0, 0, 0, 0];
  if (bars) return [...bars, 255];
  if (o.full) return [...BG, 255];
  const r = .22, dx = Math.max(r - x, x - 1 + r, 0), dy = Math.max(r - y, y - 1 + r, 0);
  return dx * dx + dy * dy <= r * r ? [...BG, 255] : [0, 0, 0, 0];
}
function draw(n, o, f) {
  const raw = Buffer.alloc((n * 4 + 1) * n), Q = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = [0, 0, 0, 0];
    for (let i = 0; i < Q; i++) for (let j = 0; j < Q; j++) { const c = px((x + (i + .5) / Q) / n, (y + (j + .5) / Q) / n, o); for (let k = 0; k < 3; k++) s[k] += c[k] * c[3]; s[3] += c[3]; }
    const p = y * (n * 4 + 1) + 1 + x * 4; for (let k = 0; k < 3; k++) raw[p + k] = s[3] ? s[k] / s[3] : 0; raw[p + 3] = s[3] / (Q * Q);
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 6;
  fs.writeFileSync('web/icons/' + f, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
draw(192, { scale: 1 }, '192.png'); draw(512, { scale: 1 }, '512.png'); draw(180, { scale: 1, full: 1 }, '180.png'); draw(512, { scale: .78, full: 1 }, 'maskable.png'); draw(96, { scale: 1.3, mono: 1 }, 'badge.png');
