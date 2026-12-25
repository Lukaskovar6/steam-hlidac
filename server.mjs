// Steam hlidac v pocitaci. Spousti se souborem "Spustit hlidac.cmd".
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan, migrate, empty, view, messages, waiting, DEFAULTS } from './lib/hlidac.mjs';
import { toast } from './lib/toast.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(DIR, 'web');
const PORT = Number(process.env.PORT) || 4178, FILE = process.env.HLIDAC_DATA || path.join(DIR, 'data.json');
const EVERY = 30 * 60e3, FILL = 3 * 60e3, // dokud chybi podrobnosti, kontroluje casteji
  HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const load = f => migrate(JSON.parse(fs.readFileSync(f, 'utf8')));
let S;
try { S = fs.existsSync(FILE) ? load(FILE) : empty(); if (S.baseline) fs.copyFileSync(FILE, FILE + '.zaloha'); }
catch { console.error('Data jsou poškozená, beru zálohu.'); try { S = load(FILE + '.zaloha'); } catch { S = empty(); } }
S.set ??= { toast: true, cfg: {} };
const save = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(S)); fs.renameSync(FILE + '.tmp', FILE); };
const st = { running: false, text: '', error: '' };
let lastTry = 0;

async function run() {
  if (st.running) return;
  Object.assign(st, { running: true, error: '', text: 'Začínám' }); lastTry = Date.now();
  try {
    const r = await scan(S, { cfg: S.set.cfg, budget: Number(process.env.BUDGET) || 60, log: t => { st.text = t; }, save });
    if (S.set.toast) for (const m of messages(S, r)) await toast(m.title, m.body, `http://localhost:${PORT}/${m.hash}`);
  } catch (e) { st.error = e.message; console.error(new Date().toLocaleString('cs'), e.message); }
  st.running = false; st.text = '';
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const handler = async (q, r) => {
  const send = (c, type, b) => { r.writeHead(c, { 'Content-Type': type + (/text|json/.test(type) ? '; charset=utf-8' : ''), 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }); r.end(b); };
  const json = o => send(200, 'application/json', JSON.stringify(o));
  if (!HOSTS.includes(q.headers.host)) return send(403, 'text/plain', 'Zakázáno');
  const u = new URL(q.url, 'http://localhost');
  if (q.method === 'POST') {
    if (q.headers.origin && !HOSTS.some(h => q.headers.origin === 'http://' + h)) return send(403, 'text/plain', 'Zakázáno');
    if (u.pathname === '/api/scan') { run(); return json({ ok: true }); }
    if (u.pathname === '/api/test') return json(await toast('Steam hlídač', 'Upozornění fungují. Takhle ti ohlásím silnou hru.', `http://localhost:${PORT}/`));
    if (u.pathname === '/api/set') {
      for (const [k, lo, hi] of [['sila', 40, 95], ['vhodnost', 0, 90], ['prehled', 0, 23]]) if (u.searchParams.has(k)) {
        const n = Number(u.searchParams.get(k)); if (Number.isInteger(n) && n >= lo && n <= hi) S.set.cfg[k] = n;
      }
      if (u.searchParams.has('toast')) S.set.toast = u.searchParams.get('toast') === '1';
      save(); return json({ ok: true });
    }
  }
  if (q.method === 'GET') {
    if (u.pathname === '/api/status') return json({ ...st, toast: S.set.toast, cfg: { ...DEFAULTS, ...S.set.cfg }, next: S.lastScan + EVERY, scan: S.lastScan });
    if (u.pathname === '/data/games.json') return json(view(S, S.set.cfg));
    let p; try { p = path.join(WEB, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)); } catch { p = ''; }
    if (p.startsWith(WEB + path.sep) && MIME[path.extname(p)] && fs.existsSync(p)) return send(200, MIME[path.extname(p)], fs.readFileSync(p));
  }
  send(404, 'text/plain', 'Nenalezeno');
};
http.createServer(handler).on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Hlídač už běží na http://localhost:' + PORT : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => {
    console.log('Steam hlídač běží: http://localhost:' + PORT);
    const tick = () => { const w = !S.lastScan || waiting(S) ? FILL : EVERY; if (Date.now() - S.lastScan >= w && Date.now() - lastTry >= (st.error ? 10 * 60e3 : w)) run(); };
    http.createServer(handler).on('error', () => {}).listen(PORT, '::1'); // localhost nekdy miri na IPv6
    tick(); setInterval(tick, 60e3);
  });
