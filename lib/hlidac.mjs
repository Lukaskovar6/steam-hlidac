// Jadro: stahne data ze Steamu a Robloxu, spocita body a vrati nova upozorneni.
import { randomUUID } from 'node:crypto';
import { strength, fit, space, total, isStrong, sameName, perDay, pragueDay } from './body.mjs';

const H = 36e5, DAY = 24 * H, STEP = 90;
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const DEFAULTS = { sila: 70, vhodnost: 45, prehled: 18 };
export const empty = () => ({ v: 2, baseline: 0, lastScan: 0, lastFull: 0, apps: {}, g: {}, events: [], digests: [], digestDay: '', tags: {} });

// Prevede data z prvni verze, aby se nemuselo zacinat znovu
export function migrate(S) {
  if (S.v === 2) return { ...empty(), ...S };
  const N = empty();
  if (S.apps) {
    N.baseline = S.baseline; N.lastFull = 0;
    for (const [id, a] of Object.entries(S.apps)) N.apps[id] = { n: a.name, d: a.date, r: a.rank, s: a.seen, f: a.first, b: a.base ? 1 : 0, ref: [a.ref.t, a.ref.r] };
  }
  return N;
}

async function get(url, tries = 4) {
  for (let i = 0; ; i++) {
    let why, stop;
    try {
      const r = await fetch(url, { headers: { 'Accept-Language': 'en' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.text();
      why = 'odpověď ' + r.status; stop = r.status === 404;
    } catch (e) { why = e.name === 'TimeoutError' ? 'vypršel čas' : e.message; }
    if (stop || i >= tries - 1) throw new Error(new URL(url).hostname + ': ' + why);
    await sleep(4000 * 2 ** i);
  }
}
const json = async (u, t) => JSON.parse(await get(u, t));
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const dec = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => e[0] !== '#' ? ENT[e] ?? m
  : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))));

export function parseRows(html, start = 0) {
  const out = [];
  html.split(/<a\s+href=/).slice(1).forEach((h, i) => {
    const id = h.match(/data-ds-appid="(\d+)"/)?.[1], name = h.match(/class="title">([^<]*)</)?.[1];
    if (!id || !name) return;
    const nums = k => (h.match(new RegExp(`data-ds-${k}="\\[([^\\]]*)\\]"`))?.[1] || '').split(',').filter(Boolean).map(Number);
    const rv = h.match(/(\d+)% of the ([\d,]+) user reviews/);
    out.push({ id, name: dec(name), rank: start + i + 1, date: dec(h.match(/search_released[^>]*>\s*([^<]*)/)?.[1] || '').trim(),
      tags: nums('tagids'), adult: nums('descids').some(x => x === 3 || x === 4), rev: rv ? +rv[1] : null, revn: rv ? +rv[2].replace(/,/g, '') : 0 });
  });
  return out;
}
async function search(q, start) {
  const j = await json(`https://store.steampowered.com/search/results/?query&start=${start}&count=100&${q}&infinite=1&cc=us&l=english`);
  if (typeof j.results_html !== 'string') throw new Error('Steam změnil formát výsledků');
  return { total: j.total_count, rows: parseRows(j.results_html, start) };
}

async function roblox(q) {
  const j = await json(`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&pageType=all&sessionId=${randomUUID()}`, 3);
  return (j.searchResults || []).flatMap(x => x.contents || []).filter(x => x.universeId && x.name)
    .slice(0, 20).map(x => ({ name: x.name, ccu: x.playerCount || 0, pid: x.rootPlaceId }));
}
const push = (h = [], t, v, gap) => { if (h.length && t - h.at(-1)[0] < gap) h[h.length - 1] = [h.at(-1)[0], v]; else h.push([t, v]); return h.slice(-40); };

/** Jedna kontrola. o = {cfg, budget, log, save, now} */
export async function scan(S, o = {}) {
  const cfg = { ...DEFAULTS, ...o.cfg }, log = o.log || (() => {}), save = o.save || (() => {}), budget = o.budget ?? 60, now = o.now || Date.now();
  const first = !S.baseline, full = !S.lastFull || now - S.lastFull > DAY;

  // 1. Zebricek prani
  const found = new Map();
  for (let s = 0, end = full ? Infinity : 500; s < end; s += STEP) {
    log(full ? `Čtu celý žebříček Steamu, zatím ${found.size} her` : 'Kontroluju žebříček přání');
    const p = await search('filter=popularwishlist', s);
    if (!p.rows.length && s < p.total) throw new Error('Steam vrátil prázdnou stránku');
    if (full) end = p.total;
    for (const r of p.rows) if (!found.has(r.id)) found.set(r.id, r);
    await sleep(full ? 1500 : 800);
  }
  if (found.size < 300) throw new Error('Steam vrátil podezřele málo her');

  // 2. Oblibene novinky (vydane hry)
  log('Kontroluju nově vydané hry');
  const outs = (await search('filter=popularnew&sort_by=Released_DESC', 0)).rows
    .filter(r => { const t = Date.parse(r.date); return t && now - t < 45 * DAY && t - now < 2 * DAY; });
  if (!Object.keys(S.tags).length || full) try {
    S.tags = Object.fromEntries((await json('https://store.steampowered.com/tagdata/populartags/english')).map(t => [t.tagid, t.name]));
  } catch { /* nazvy stitku jsou jen doplnek */ }

  const jumps = new Set();
  for (const r of found.values()) {
    const a = S.apps[r.id] ??= { f: now, b: first ? 1 : 0, ref: [now, r.rank] };
    Object.assign(a, { n: r.name, d: r.date, r: r.rank, s: now });
    if (r.adult) a.x = 1; else delete a.x;
    if (r.rank <= 1500) a.t = r.tags; else delete a.t;
    if (!first && r.rank <= 500 && a.ref[1] >= r.rank * 3 && a.ref[1] - r.rank >= 100) { a.j = now; a.jf = a.ref[1]; }
    if (a.j && now - a.j < 7 * DAY) jumps.add(r.id);
    if (now - a.ref[0] > 3 * DAY) a.ref = [now, r.rank];
  }
  if (full) S.lastFull = now;

  // 3. Ktere hry sledovat podrobne
  const want = new Map();
  const upc = [...found.values()].filter(r => !r.adult && r.rank <= 1500);
  const known = full ? [] : Object.entries(S.apps).filter(([id, a]) => !found.has(id) && a.t && !a.x && a.s >= S.lastFull).map(([id, a]) => ({ id, name: a.n, date: a.d, rank: a.r, tags: a.t }));
  const pool = [...upc, ...known].sort((a, b) => b.id - a.id);
  const isNew = id => !S.apps[id].b && now - S.apps[id].f < 21 * DAY;
  pool.forEach((r, i) => { if (i < 220 || isNew(r.id) || jumps.has(r.id)) want.set(r.id, { ...r, out: 0 }); });
  for (const r of outs) if (!r.adult) want.set(r.id, { ...r, out: 1 });

  for (const [id, r] of want) {
    const g = S.g[id] ??= { first: now };
    if (r.out && !g.out && S.outBase) g.outAt = now;
    Object.assign(g, { name: r.name, date: r.date, tags: r.tags, out: r.out, live: now });
    if (r.out) Object.assign(g, { rev: r.rev, revn: r.revn });
    g.rank = S.apps[id]?.s >= S.lastFull ? S.apps[id].r : null;
    g.jump = jumps.has(id) ? S.apps[id].jf : 0;
    g.isNew = !r.out && isNew(id) ? 1 : 0;
  }
  S.outBase = 1;
  if (first) S.baseline = now;
  for (const id in S.g) if (now - S.g[id].live > 10 * DAY) delete S.g[id];
  for (const id in S.apps) if (now - S.apps[id].s > 60 * DAY) delete S.apps[id];
  score(S, now); save();

  // 4. Doplneni podrobnosti; kazdy web ma vlastni frontu, nejlepsi hry prvni
  const live = Object.entries(S.g).filter(([, g]) => g.live === now).sort((a, b) => (b[1].isNew || b[1].jump ? 1 : 0) - (a[1].isNew || a[1].jump ? 1 : 0) || b[1].f + (b[1].s ?? 70) - a[1].f - (a[1].s ?? 70));
  const errs = {}; let done = 0;
  const lane = async (name, list, gap, fn) => {
    let bad = 0;
    for (const [id, g] of list.slice(0, budget)) {
      try { await fn(id, g); bad = 0; } catch (e) { errs[name] = e.message; if (++bad >= 3) return; }
      log(`Doplňuju podrobnosti, hotovo ${++done}`); await sleep(gap);
      if (done % 60 === 0) { score(S, now); save(); }
    }
  };
  const old = (k, t) => ([, g]) => !g[k] || now - g[k] > t;
  await Promise.all([
    lane('Podrobnosti her', live.filter(([, g]) => !g.ti || now - g.ti > (g.out ? 7 : 2) * DAY), 1500, async (id, g) => {
      const d = (await json(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english&cc=us`))?.[id]?.data;
      const had = g.ti && !g.demo; g.ti = now;
      if (!d) return;
      if (had && d.demos?.[0]) g.demoNew = 1;
      Object.assign(g, { type: d.type, desc: dec(d.short_description || '').slice(0, 320), img: d.header_image, cats: (d.categories || []).map(c => c.description),
        shots: (d.screenshots || []).slice(0, 5).map(s => s.path_thumbnail), dev: (d.developers || [])[0] || '', price: d.is_free ? 'Zdarma' : d.price_overview?.final_formatted || '', demo: d.demos?.[0]?.appid || 0 });
      if ((d.content_descriptors?.ids || []).some(x => x === 3 || x === 4)) g.adult = 1;
    }),
    lane('Sledující', live.filter(([, g]) => !g.out).filter(old('tf', 11 * H)), 2500, async (id, g) => {
      const m = (await get(`https://steamcommunity.com/games/${id}/memberslistxml/?xml=1`, 3)).match(/<memberCount>(\d+)</);
      g.tf = now; if (m) { g.foll = +m[1]; g.fh = push(g.fh, now, g.foll, 10 * H); }
    }),
    lane('Roblox', live.filter(([, g]) => g.ti && g.type === 'game' && (!g.tr || now - g.tr > 5 * DAY)), 1300, async (id, g) => {
      const names = await roblox(g.name.replace(/[™®©]/g, ''));
      g.rb = names.filter(x => sameName(g.name, x.name)).sort((a, b) => b.ccu - a.ccu).slice(0, 5);
      g.tr = now;
      const q = idea(g);
      if (q) { await sleep(900); g.q = q; g.near = (await roblox(q)).filter(x => !sameName(g.name, x.name)).slice(0, 5); }
    }),
    (async () => { // pocty hracu jsou rychle, bereme je pokazde
      const cc = async id => (await json(`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${id}`, 2)).response.player_count;
      for (const [id, g] of live) {
        if (!g.out && !g.demo) continue;
        try { const n = await cc(g.out ? id : g.demo); if (g.out) { g.ccu = n; g.ch = push(g.ch, now, n, 5 * H); } else { g.demoCcu = n; g.demoMin = Math.min(g.demoMin ?? n, n); } } catch { /* hra pocet neuvadi */ }
        await sleep(150);
      }
    })(),
  ]);
  score(S, now);
  S.warn = Object.entries(errs).map(([k, v]) => `${k}: ${v}`);
  const fired = first ? [] : events(S, now, cfg);
  S.lastScan = Date.now(); save();
  const digest = first ? null : makeDigest(S, now, cfg);
  save();
  return { fired, digest };
}

// Hledani podle napadu: prvni veta popisu bez nazvu hry. Poradi nechavame podle vyhledavace Robloxu.
export function idea(g) {
  const name = g.name.replace(/[™®©]/g, '').trim();
  const sent = (g.desc || '').split(name).join(' ').split(/(?<=[.!?])\s+/).map(s => s.replace(/^[\s,:–-]*(is|are)\s+/i, '').replace(/[.!?]+$/, '').trim());
  const q = sent.find(s => s.split(/\s+/).length >= 5) || '';
  return q.length > 90 ? q.slice(0, 90).replace(/\s+\S*$/, '') : q;
}

export function score(S, now) {
  for (const g of Object.values(S.g)) {
    const f = fit(g.tags || [], g.cats);
    g.f = f.score; g.why = f.why; g.multi = f.multi || (g.tags || []).some(t => [1685, 3843, 3859].includes(t));
    g.s = strength(g, now); g.c = space(g.rb); g.t = total(g.s, g.f, g.c);
  }
}
export const waiting = S => Object.values(S.g).filter(g => !g.ti || g.type === 'game' && !g.tr).length;
export const visible = g => g.ti && g.type === 'game' && !g.adult;

export function events(S, now, cfg) {
  const last = (id, k) => S.events.find(e => e.id === id && e.k === k);
  const add = (id, k, x) => {
    const e = last(id, k);
    if (e && (k === 'new' || k === 'out' || k === 'demo' || now - e.t < 14 * DAY)) return;
    S.events.unshift({ id, k, t: now, x, name: S.g[id].name });
  };
  for (const [id, g] of Object.entries(S.g)) {
    if (g.live !== now || !visible(g)) continue;
    const fd = perDay(g.fh, now), cd = perDay(g.ch, now);
    if (g.isNew && g.rank && g.rank <= 500) add(id, 'new', { rank: g.rank });
    else if (!g.out && g.jump) add(id, 'up', { from: g.jump, rank: g.rank });
    else if (!g.out && fd && fd.abs >= 300 && fd.pct >= 10) add(id, 'up', { day: fd.abs });
    if (g.out && g.outAt && now - g.outAt < 14 * DAY && g.ccu != null) add(id, 'out', { ccu: g.ccu });
    if (g.out && cd && g.ccu >= 1500 && cd.pct >= 80) add(id, 'boom', { ccu: g.ccu });
    // Demo hlasime, jen kdyz je nove nebo prave vyrostlo, ne kdyz uz bezelo pred prvni kontrolou
    if (!g.out && g.demoCcu >= 700 && (g.demoNew || g.demoMin < 450)) add(id, 'demo', { ccu: g.demoCcu });
  }
  // Silne hry hned a bez omezeni. Slabsi cekaji: kdyz do 14 dnu zesili, odejdou taky hned.
  const fired = [];
  for (const e of S.events) {
    const g = S.g[e.id];
    if (e.sent || !g || now - e.t > 14 * DAY) continue;
    if (isStrong(g, cfg)) { e.sent = now; e.strong = 1; if (!fired.some(f => f.id === e.id)) fired.push(e); }
  }
  S.events = S.events.slice(0, 400);
  return fired;
}

export function makeDigest(S, now, cfg) {
  const p = pragueDay(now);
  if (p.hour < cfg.prehled || S.digestDay === p.day) return null;
  S.digestDay = p.day;
  const seen = new Set(), ids = [];
  const by = (a, b) => S.g[b].t - S.g[a].t;
  for (const e of S.events) if (!e.strong && !e.dig && S.g[e.id] && !seen.has(e.id)) { seen.add(e.id); e.dig = 1; ids.push(e.id); }
  const kind = ids.length ? 'new' : 'top';
  if (!ids.length) {
    const lately = new Set(S.digests.slice(0, 7).flatMap(d => d.ids));
    ids.push(...Object.entries(S.g).filter(([id, g]) => visible(g) && g.live === now && !lately.has(id)).map(([id]) => id).sort(by).slice(0, 5));
  }
  if (!ids.length) return null;
  const d = { day: p.day, t: now, kind, ids: ids.sort(by).slice(0, 20) };
  S.digests.unshift(d); S.digests = S.digests.slice(0, 30);
  return d;
}

const nf = n => Number(n).toLocaleString('cs-CZ');
export function eventText(e) {
  const x = e.x || {};
  return { new: `Nově oznámená, ${x.rank}. v přáních`, up: x.day ? `Přibývá ${nf(x.day)} sledujících za den` : `Vyskočila z ${x.from}. na ${x.rank}. místo`,
    out: `Právě vyšla, hraje ${nf(x.ccu)} lidí`, boom: `Prudce roste, hraje ${nf(x.ccu)} lidí`, demo: `Demo hraje ${nf(x.ccu)} lidí` }[e.k];
}
export function messages(S, r) {
  const m = r.fired.map(e => { const g = S.g[e.id]; return { title: g.name, body: `${eventText(e)}. Body ${g.t}, vhodnost ${g.f}.`, hash: '#hra/' + e.id, tag: `${e.id}-${e.k}-${e.t}`, image: g.img }; });
  if (r.digest) {
    const n = r.digest.ids.map(id => S.g[id].name);
    m.push({ title: r.digest.kind === 'new' ? `Denní přehled: ${n.length} ${n.length === 1 ? 'hra' : n.length < 5 ? 'hry' : 'her'}` : 'Denní přehled: nic nového, tohle stojí za pohled', body: n.slice(0, 3).join(', ') + (n.length > 3 ? ` a další` : ''), hash: '#novinky', tag: 'prehled-' + r.digest.day });
  }
  return m;
}

// Co se posila do aplikace
export function view(S, cfg) {
  const now = S.lastScan || Date.now();
  const games = Object.entries(S.g).filter(([, g]) => visible(g) && now - g.live < 2 * DAY).map(([id, g]) => {
    const fd = perDay(g.fh, now), cd = perDay(g.ch, now);
    return { id: +id, n: g.name, d: g.date, out: g.out, rank: g.rank, foll: g.foll ?? null, fd: fd?.abs ?? null, fp: fd ? Math.round(fd.pct * 10) / 10 : null, ccu: g.ccu ?? null, cd: cd?.abs ?? null, cp: cd ? Math.round(cd.pct) : null,
      rev: g.rev ?? null, revn: g.revn || 0, demo: g.demo || 0, dccu: g.demoCcu || 0, s: g.s, f: g.f, c: g.c, t: g.t, why: g.why, multi: g.multi ? 1 : 0, desc: g.desc, img: g.img, shots: g.shots, dev: g.dev, price: g.price,
      tags: (g.tags || []).slice(0, 5).map(t => S.tags[t]).filter(Boolean), rb: g.rb ?? null, near: g.near || [], q: g.q || '', strong: isStrong(g, { ...DEFAULTS, ...cfg }) ? 1 : 0, nov: g.isNew || 0, fh: (g.fh || []).slice(-20), ch: (g.ch || []).slice(-20) };
  }).sort((a, b) => b.t - a.t);
  const have = new Set(games.map(g => g.id));
  return { v: 1, scan: S.lastScan, tracked: Object.keys(S.apps).length, waiting: waiting(S), warn: S.warn || [], cfg: { ...DEFAULTS, ...cfg }, games,
    events: S.events.slice(0, 120).map(e => ({ id: +e.id, k: e.k, t: e.t, name: e.name, text: eventText(e), strong: e.strong || 0, have: have.has(+e.id) ? 1 : 0 })), digests: S.digests.slice(0, 14).map(d => ({ ...d, ids: d.ids.map(Number) })) };
}
