import test from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
import { strength, fit, space, total, sameName, perDay, pragueDay, curve } from '../lib/body.mjs';
import { events, makeDigest, score, parseRows, migrate, messages, DEFAULTS, empty, view } from '../lib/hlidac.mjs';
const N = Date.parse('2026-12-25T10:00:00Z'), H = 36e5, D = 24 * H;
const g = x => ({ name: 'Hra', live: N, ti: N, type: 'game', tags: [1685, 3968, 7178], cats: ['Online Co-op'], d: '', date: '', ...x });
const S = (o, ev = []) => { const s = { ...empty(), baseline: 1, tags: {}, g: o, events: ev }; score(s, N); return s; };
test('body jsou v mezich a rostou se silou', () => {
  const v = [1, 10, 60, 300, 900, 5000].map(rank => strength({ rank }, N)); assert.deepEqual(v, [...v].sort((a, b) => b - a)); assert.ok(v[0] === 100 && v.at(-1) >= 0);
  assert.equal(curve(5, [[10, 1], [100, 2]]), 1); assert.equal(strength({ out: 1 }, N), null); assert.equal(strength({ rank: null }, N), null);
});
test('hra s kamarady se hodi vic nez pribeh', () => { assert.ok(fit([1685, 3968, 7178], ['Co-op']).score > 75); assert.ok(fit([1742, 122, 1695], ['Single-player']).score < 20); });
test('kopie na Robloxu', () => {
  assert.ok(sameName('PEAK', '[UPD] Peak!')); assert.ok(!sameName('UNFIT', 'Unfit to fight')); assert.ok(sameName('Lethal Company', 'Lethal Company 2 [HORROR]')); assert.ok(!sameName('Veera', 'Veera RP'));
  assert.equal(space(null), null); assert.equal(space([]), 100); assert.ok(space([{ ccu: 5000 }]) < 25);
});
test('celkem bez neznamych hodnot', () => { assert.equal(total(80, 60, null), 70); assert.equal(total(null, 50, 100), 67); });
test('rust za den', () => { assert.equal(perDay([[N - H, 5]], N), null); assert.equal(perDay([[N - 5 * H, 5], [N, 9]], N), null); assert.equal(perDay([[N - D, 1000], [N, 1500]], N).abs, 500); });
test('silna hra jde hned, bez omezeni poctu a jen jednou', () => {
  const o = {}; for (let i = 1; i <= 25; i++) o[i] = g({ rank: 5 + i, isNew: 1, foll: 40000 });
  const s = S(o); assert.equal(events(s, N, DEFAULTS).length, 25); assert.equal(events(s, N, DEFAULTS).length, 0);
});
test('slaba hra jde do prehledu, a kdyz zesili, hned', () => {
  const s = S({ 1: g({ rank: 400, isNew: 1, foll: 500 }) }); assert.equal(events(s, N, DEFAULTS).length, 0);
  assert.equal(makeDigest(s, N, DEFAULTS), null, 'pred 18:00 nic'); const d = makeDigest(s, N + 8 * H, DEFAULTS); assert.deepEqual(d.ids, ['1']); assert.equal(d.kind, 'new'); assert.equal(makeDigest(s, N + 9 * H, DEFAULTS), null, 'jen jednou denne');
  s.g[1].rank = 20; s.g[1].foll = 30000; score(s, N); assert.equal(events(s, N, DEFAULTS).length, 1);
  const e = makeDigest(s, N + 32 * H, DEFAULTS); assert.equal(e?.kind ?? 'top', 'top', 'uz ohlasena hra neni v dalsim prehledu jako nova');
});
test('vydani, demo a prudky rust', () => {
  const s = S({ 1: g({ out: 1, outAt: N, ccu: 20000, rev: 95, revn: 900 }), 2: g({ rank: 200, demo: 5, demoCcu: 15000, demoMin: 20 }), 4: g({ rank: 200, demo: 6, demoCcu: 15000, demoMin: 14000 }), 3: g({ out: 1, ccu: 9000, rev: 90, revn: 500, ch: [[N - D, 3000], [N, 9000]] }) });
  assert.deepEqual(events(s, N, DEFAULTS).map(e => e.k).sort(), ['boom', 'demo', 'out']); assert.equal(messages(s, { fired: s.events, digest: null }).length, 3);
});
test('nevhodna a neherni polozka se neohlasi', () => { const s = S({ 1: g({ rank: 1, isNew: 1, type: 'dlc' }), 2: g({ rank: 1, isNew: 1, adult: 1 }) }); assert.equal(events(s, N, DEFAULTS).length, 0); assert.equal(view(s).games.length, 0); });
test('prazsky cas v lete i v zime', () => { assert.deepEqual(pragueDay(Date.parse('2026-12-25T23:30:00Z')), { day: '2026-12-26', hour: 0 }); assert.equal(pragueDay(Date.parse('2026-07-01T16:00:00Z')).hour, 18); });
test('cteni radku ze Steamu', () => {
  const r = parseRows('x<a href="u" data-ds-appid="42" data-ds-tagids="[19,21]" data-ds-descids="[3,5]"><span class="title">A &amp; B</span><div class="search_released responsive_secondrow"> Dec 1, 2026 </div><i data-tooltip-html="Good&lt;br&gt;88% of the 1,198 user reviews"></i></a>', 90);
  assert.deepEqual(r, [{ id: '42', name: 'A & B', rank: 91, date: 'Dec 1, 2026', tags: [19, 21], adult: true, rev: 88, revn: 1198 }]);
});
test('prevod dat z prvni verze', () => { const s = migrate({ baseline: 5, apps: { 7: { name: 'X', date: 'd', rank: 3, seen: 5, first: 5, base: true, ref: { t: 5, r: 3 } } } }); assert.equal(s.apps[7].b, 1); assert.equal(s.baseline, 5); });
test('upozorneni pro telefon jde desifrovat', async () => {
  const req = createRequire(import.meta.url), wp = req('web-push'), ece = req('http_ece');
  const u = crypto.createECDH('prime256v1'); u.generateKeys(); const auth = crypto.randomBytes(16), v = wp.generateVAPIDKeys(), msg = JSON.stringify({ title: 'Žluťoučký kůň', hash: '#hra/1' });
  const r = wp.generateRequestDetails({ endpoint: 'https://push.example/x', keys: { p256dh: u.getPublicKey('base64url'), auth: auth.toString('base64url') } }, msg, { vapidDetails: { subject: 'https://example.github.io', publicKey: v.publicKey, privateKey: v.privateKey } });
  assert.equal(ece.decrypt(r.body, { version: 'aes128gcm', privateKey: u, authSecret: auth.toString('base64url') }).toString(), msg); assert.match(r.headers.Authorization, /^vapid t=/);
});
test('hledani podle popisu nepouziva nazev hry', async () => {
  const { idea } = await import('../lib/hlidac.mjs');
  assert.equal(idea({ name: 'Hold My Thing', desc: 'Hold My Thing is a co-op physics-based building simulator. Team up.' }), 'a co-op physics-based building simulator');
  assert.equal(idea({ name: 'X', desc: '' }), ''); assert.ok(idea({ name: 'Q', desc: 'word '.repeat(60) }).length <= 90);
});
test('nevhodna hra jde v celkovem poradi dolu', () => assert.ok(total(100, 41, 100) < total(75, 70, 100)));
