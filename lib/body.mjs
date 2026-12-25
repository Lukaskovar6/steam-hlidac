// Bodovani: ciste funkce bez site, aby sly testovat.
const DAY = 864e5;
export const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
// Interpolace v logaritmu mezi body [hodnota, skore]
export function curve(x, pts) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [a, p] = pts[i - 1], [b, q] = pts[i];
    return p + (q - p) * Math.log(x / a) / Math.log(b / a);
  }
  return pts.at(-1)[1];
}
// Zmena za den z historie [[cas, hodnota], ...]; null = jeste neni dost dat
export function perDay(h, now, minH = 18) {
  if (!h || h.length < 2) return null;
  const last = h.at(-1);
  const old = h.filter(x => last[0] - x[0] >= minH * 36e5 && last[0] - x[0] <= 8 * DAY).at(-1);
  if (!old || now - last[0] > 3 * DAY) return null;
  const abs = (last[1] - old[1]) / ((last[0] - old[0]) / DAY);
  return { abs: Math.round(abs), pct: old[1] ? abs / old[1] * 100 : 0 };
}

export function strength(g, now) {
  if (g.out) {
    if (g.ccu == null) return null;
    let s = curve(Math.max(1, g.ccu), [[30, 5], [300, 28], [1000, 48], [3000, 68], [10000, 84], [50000, 100]]);
    if (g.revn >= 50) s += clamp((g.rev - 80) / 2, -12, 8);
    const d = perDay(g.ch, now);
    if (d && d.pct > 0 && d.abs > 100) s += Math.min(15, d.pct / 6);
    return Math.round(clamp(s));
  }
  if (!g.rank) return null;
  const r = curve(g.rank, [[10, 100], [50, 90], [100, 82], [300, 68], [1000, 42], [3000, 15]]);
  let s = g.foll == null ? r : r * .6 + .4 * curve(Math.max(1, g.foll), [[300, 8], [1000, 25], [5000, 58], [10000, 70], [30000, 86], [100000, 100]]);
  if (g.demoCcu >= 500) s = Math.max(s, curve(g.demoCcu, [[500, 45], [2000, 68], [10000, 88], [40000, 100]]));
  const d = perDay(g.fh, now);
  if (d && d.abs >= 100) s += clamp(d.pct, 0, 20);
  if (g.jump) s += 8;
  return Math.round(clamp(s));
}

const GROUPS = [
  [18, 'Hraje se s kamarády', [1685, 3843, 3859, 3841, 7368, 4508, 5711]],
  [12, 'Vhodné na párty', [7178, 7108, 8093, 745697]],
  [12, 'Fyzika a ničení', [3968, 5363]],
  [9, 'Vtipné, dobré do videí', [4136, 1719, 10397, 17337, 1651, 4878]],
  [9, 'Sbírání a vylepšování', [560542, 615955, 255534, 916648, 5652, 4236, 5981]],
  [8, 'Simulátor nebo práce', [599, 35079, 91114, 15564, 1644, 87918, 3920]],
  [8, 'Přežití nebo horor', [1662, 1667, 3978, 1100689, 42089]],
  [7, 'Stavění a volnost', [1643, 3810, 7332, 1732]],
  [6, 'Hráči proti sobě', [1775, 3878, 1645, 176981]],
  [4, 'Jednoduché na pochopení', [597, 1773, 5350, 4726, 4195]],
  [-20, 'Stojí na příběhu', [1742, 3799, 6426, 7702, 42152, 5900, 11014, 6971, 15277]],
  [-14, 'Složitá velká hra', [122, 4231, 4474, 4434, 29482, 1670, 4364, 10383, 9204, 1754, 128]],
  [-10, 'Tahová nebo karetní', [4325, 1741, 14139, 1677, 1666, 32322, 1091588]],
  [-9, 'Velký otevřený svět', [1695]],
  [-7, 'Realistická grafika', [4175, 4145]],
  [-40, 'Obsah nevhodný pro Roblox', [12095, 6650, 9130, 9551, 4947, 16250, 6835, 31579]],
];
export function fit(tags, cats = []) {
  let s = 42; const why = [];
  const multi = cats.some(c => /multi-?player|co-?op|pvp/i.test(c));
  for (const [w, label, ids] of GROUPS) {
    const n = tags.filter(t => ids.includes(t)).length;
    if (!n && !(multi && w === 18)) continue;
    s += w > 0 ? w * (1 + Math.min(n - 1 > 0 ? n - 1 : 0, 2) * .15) : w;
    why.push([label, w > 0 ? 1 : -1]);
  }
  if (cats.length && !multi) { s -= 10; why.push(['Jen pro jednoho hráče', -1]); }
  return { score: Math.round(clamp(s)), why, multi };
}

export const norm = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Je hra na Robloxu kopie nebo stejny nazev?
export function sameName(steam, roblox) {
  const a = norm(steam.replace(/[™®©]/g, '')), b = norm(roblox.replace(/\[[^\]]*\]|\([^)]*\)/g, ' '));
  if (!a || !b) return false;
  if (a === b) return true;
  const w = a.split(' ');
  return (w.length >= 3 || (w.length === 2 && a.length >= 10)) && ` ${b} `.includes(` ${a} `);
}
export function space(clones) {
  if (!clones) return null;
  const top = Math.max(0, ...clones.map(c => c.ccu));
  return !clones.length ? 100 : Math.round(curve(Math.max(1, top), [[1, 88], [50, 75], [500, 50], [3000, 22], [20000, 5]]));
}
export function total(s, f, c) {
  const p = [[s, .4], [f, .4], [c, .2]].filter(x => x[0] != null), w = p.reduce((a, x) => a + x[1], 0);
  return w ? Math.round(p.reduce((a, x) => a + x[0] * x[1], 0) / w * (f < 45 ? .85 : 1)) : 0; // co se na Roblox nehodi, jde dolu
}
export const isStrong = (g, cfg) => g.s != null && g.s >= cfg.sila && g.f >= cfg.vhodnost;

// Kdy poslat denni prehled: jednou denne po zadane hodine prazskeho casu
export function pragueDay(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
