// Jedna kontrola na GitHubu: nacte stav, zkontroluje Steam, ulozi data pro aplikaci a posle upozorneni na telefon.
import fs from 'node:fs';
import * as webpush from 'web-push';
import { scan, migrate, empty, view, messages, waiting } from './lib/hlidac.mjs';

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const STATE = 'stav/stav.json', conf = read('web/config.json');
const S = fs.existsSync(STATE) ? migrate(read(STATE)) : empty();
const save = () => {
  fs.mkdirSync('stav', { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(S));
  fs.mkdirSync('web/data', { recursive: true }); fs.writeFileSync('web/data/games.json', JSON.stringify(view(S, conf)));
};
async function notify(list) {
  const subs = [].concat(process.env.PUSH_ODBER ? JSON.parse(process.env.PUSH_ODBER) : []);
  if (!subs.length || !process.env.PUSH_KLIC) return console.log(`Telefon není připojený, neposláno: ${list.length}`);
  const vapidDetails = { subject: `https://${process.env.GITHUB_REPOSITORY_OWNER || 'example'}.github.io`, publicKey: conf.klic, privateKey: process.env.PUSH_KLIC.trim() };
  for (const m of list) for (const [i, s] of subs.entries())
    try { await webpush.sendNotification(s, JSON.stringify(m), { vapidDetails, TTL: 86400, urgency: 'high' }); console.log('Odesláno na zařízení', i + 1); }
    catch (e) { console.log(`::warning::Zařízení ${i + 1} upozornění nepřijalo (${e.statusCode || e.message}). ${[404, 410].includes(e.statusCode) ? 'Zapni upozornění v aplikaci znovu a vlož nový kód.' : ''}`); process.exitCode = 0; }
}
if (process.argv.includes('--test')) await notify([{ title: 'Steam hlídač', body: 'Upozornění na telefonu fungují.', hash: '', tag: 'test-' + Date.now() }]);
let last = '';
const r = await scan(S, { cfg: conf, budget: Number(process.env.BUDGET) || (waiting(S) || !S.baseline ? 120 : 60), save, log: t => { const k = t.replace(/\d+/g, ''); if (k !== last) console.log(last = k); } });
save();
console.log(`Her v aplikaci: ${view(S, conf).games.length}, silných upozornění: ${r.fired.length}, přehled: ${r.digest ? 'ano' : 'ne'}`);
for (const w of S.warn) console.log('::warning::' + w);
await notify(messages(S, r));
