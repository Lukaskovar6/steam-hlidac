const $ = (s, r = document) => r.querySelector(s);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const nf = new Intl.NumberFormat('cs'), short = new Intl.NumberFormat('cs', { notation: 'compact', maximumFractionDigits: 1 });
const when = t => new Date(t).toLocaleString('cs', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const games = n => `${nf.format(n)} ${n === 1 ? 'hra' : n > 1 && n < 5 ? 'hry' : 'her'}`;
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sh.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sh.' + k, JSON.stringify(v)); } catch { /* soukromy rezim */ } } };
let D = null, by = new Map(), conf = {}, stat = null, failed = '', shown = 40, deferred = null, listKey = '';
let saved = new Set(store.get('saved', [])), hidden = new Set(store.get('hidden', []));
let F = { sort: 't', kind: 'all', multi: false, free: false, strong: false, q: '', ...store.get('filter', {}), q: '' };

const pct = v => (v > 0 ? '+' : '') + nf.format(v) + ' %';
const growth = g => g.out ? g.cp : g.fp;
const SORTS = {
  t: ['Celkové body', g => g.t, g => g.t, 'bodů'],
  f: ['Vhodnost pro Roblox', g => g.f, g => g.f, 'vhodnost'],
  s: ['Síla na Steamu', g => g.s, g => g.s, 'síla'],
  g: ['Nejrychlejší růst', growth, g => pct(growth(g)), 'za den'],
  c: ['Volné místo na Robloxu', g => g.c == null ? null : g.c + g.t / 1000, g => g.c, 'volno'],
  p: ['Hráči právě teď', g => g.ccu ?? (g.dccu || null), g => short.format(g.ccu ?? g.dccu), 'hráčů'],
  l: ['Sledující', g => g.foll, g => short.format(g.foll), 'sleduje'],
  r: ['Pořadí v přáních', g => g.rank ? -g.rank : null, g => g.rank + '.', 'v přáních'],
  n: ['Nejnovější stránky', g => g.id, g => g.t, 'bodů'],
};
const level = v => v == null ? 'na' : v >= 70 ? 'hi' : v >= 45 ? 'mid' : 'lo';
function filtered(src = D.games) {
  const q = F.q.toLowerCase().trim(), [, key] = SORTS[F.sort] || SORTS.t;
  return src.filter(g => !hidden.has(g.id) && (F.kind === 'all' || (F.kind === 'out') === !!g.out) && (!F.multi || g.multi) && (!F.free || (g.rb && !g.rb.length)) && (!F.strong || g.strong)
    && (!q || (g.n + ' ' + g.tags.join(' ') + ' ' + (g.desc || '')).toLowerCase().includes(q)))
    .sort((a, b) => (key(b) ?? -Infinity) - (key(a) ?? -Infinity) || b.t - a.t);
}
const facts = g => (g.out ? 'Vydáno ' : '') + dateCz(g.d);
function dateCz(d) {
  if (/^(coming soon|to be announced)$/i.test(d)) return 'Datum neznámé';
  if (/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(d)) return new Date(d).toLocaleDateString('cs');
  const m = d.match(/^([A-Z][a-z]+) (\d{4})$/), t = m && Date.parse(`${m[1]} 1, ${m[2]}`);
  return t ? new Date(t).toLocaleDateString('cs', { month: 'long', year: 'numeric' }) : d.replace(/^Q(\d) (\d{4})$/, '$1. čtvrtletí $2');
}
function row(g, active) {
  const [, key, fmt, unit] = SORTS[F.sort] || SORTS.t, v = key(g);
  const scored = ['t', 'f', 's', 'c', 'n'].includes(F.sort);
  return h('a', { class: 'row' + (active ? ' on' : ''), href: '#hra/' + g.id, 'data-id': g.id, 'aria-current': active ? 'true' : null },
    h('img', { src: g.img, alt: '', loading: 'lazy', width: 184, height: 86 }),
    h('span', { class: 'mid' }, h('strong', {}, g.n), h('span', { class: 'sub' }, facts(g)), h('span', { class: 'marks' }, g.strong ? h('em', { class: 'strong' }, 'Silná') : null, g.nov ? h('em', { class: 'new' }, 'Nová') : null, h('em', {}, g.multi ? 'S kamarády' : 'Pro jednoho'), g.rb?.length ? h('em', {}, 'Už na Robloxu') : null)),
    h('span', { class: 'val ' + (scored ? level(F.sort === 'n' ? g.t : v) : '') }, h('b', {}, v == null ? '?' : fmt(g)), h('small', {}, v != null ? unit : F.sort === 'g' || F.sort === 'c' ? 'měří se' : 'bez údaje')));
}
const btn = (label, on, f, cls = '') => h('button', { type: 'button', class: cls, 'aria-pressed': on == null ? null : String(on), onclick: f }, label);
const empty = (t, s, ...a) => h('div', { class: 'empty' }, h('strong', {}, t), h('p', {}, s), ...a);
function setF(x) { F = { ...F, ...x }; shown = 40; store.set('filter', { ...F, q: '' }); render(true); }

function rows(list) {
  const cur = current(), box = h('div', { class: 'rows' }, list.slice(0, shown).map(g => row(g, g.id === cur)));
  return [box, list.length > shown ? h('button', { type: 'button', class: 'more', onclick: () => { shown += 40; render(true); } }, `Ukázat dalších ${Math.min(40, list.length - shown)}`) : null];
}
function viewHry() {
  const L = filtered();
  const inp = h('input', { type: 'search', id: 'q', placeholder: 'Hledat hru nebo žánr', 'aria-label': 'Hledat hru nebo žánr', value: F.q, oninput: e => { F.q = e.target.value; shown = 40; const l = filtered(); $('#results').replaceChildren(...results(l)); } });
  const results = l => [h('p', { class: 'count' }, games(l.length)), ...(l.length ? rows(l).filter(Boolean) : [empty('Nic neodpovídá', 'Zkus ubrat filtry nebo hledat jiné slovo.', btn('Zrušit filtry', null, () => setF({ kind: 'all', multi: false, free: false, strong: false, q: '' })))])];
  return [h('div', { class: 'tools' }, inp,
    h('label', { class: 'sort' }, h('span', {}, 'Řadit podle'), h('select', { id: 'sort', onchange: e => setF({ sort: e.target.value }) }, Object.entries(SORTS).map(([k, s]) => h('option', { value: k, selected: k === F.sort }, s[0])))),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtry' }, [['all', 'Vše'], ['up', 'Oznámené'], ['out', 'Vydané']].map(([k, l]) => btn(l, F.kind === k, () => setF({ kind: k }))), h('i', { class: 'sep' }),
      btn('S kamarády', F.multi, () => setF({ multi: !F.multi })), btn('Bez kopie na Robloxu', F.free, () => setF({ free: !F.free })), btn('Jen silné', F.strong, () => setF({ strong: !F.strong })))),
  h('div', { id: 'results' }, results(L))];
}
function viewNovinky() {
  const items = [...D.events.filter(e => !hidden.has(e.id)).map(e => ({ t: e.t, e })), ...D.digests.map(d => ({ t: d.t, d }))].sort((a, b) => b.t - a.t);
  store.set('seen', Math.max(store.get('seen', 0), D.events[0]?.t || 0));
  if (!items.length) return [h('h1', {}, 'Novinky'), empty('Zatím klid', 'Silná hra se tu objeví hned a přijde i upozornění. Slabší novinky najdeš v denním přehledu.')];
  let day = '';
  return [h('h1', {}, 'Novinky'), h('div', { class: 'feed' }, items.map(({ t, e, d }) => {
    const k = new Date(t).toLocaleDateString('cs', { weekday: 'long', day: 'numeric', month: 'long' }), head = k !== day ? h('h2', {}, day = k) : null;
    if (d) return [head, h('div', { class: 'digest' }, h('strong', {}, d.kind === 'new' ? 'Denní přehled' : 'Denní přehled: nic nového, nejzajímavější hry'), h('div', { class: 'rows' }, d.ids.map(id => by.get(id)).filter(g => g && !hidden.has(g.id)).map(g => row(g, g.id === current()))))];
    const g = by.get(e.id);
    return [head, h(g ? 'a' : 'div', { class: 'ev' + (e.strong ? ' strong' : ''), href: g ? '#hra/' + e.id : null }, g ? h('img', { src: g.img, alt: '', loading: 'lazy' }) : null, h('span', {}, h('strong', {}, e.name), h('span', {}, e.text), h('small', {}, new Date(t).toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit' }) + (e.strong ? ', silná hra' : ''))))];
  }))];
}
function viewUlozene() {
  const L = filtered([...saved].map(id => by.get(id)).filter(Boolean)), all = [...saved].filter(id => by.has(id)).length, gone = saved.size - all;
  return [h('h1', {}, 'Uložené'), saved.size ? null : empty('Nic uloženého', 'U hry, která tě zaujme, klepni na Uložit. Najdeš ji pak tady.', h('a', { class: 'btn', href: '#hry' }, 'Prohlížet hry')),
    all && !L.length ? empty('Uložené hry schovávají filtry', 'V záložce Hry máš zapnuté filtry, které platí i tady.', btn('Zrušit filtry', null, () => setF({ kind: 'all', multi: false, free: false, strong: false, q: '' }))) : rows(L), gone ? h('p', { class: 'count' }, `${games(gone)} už hlídač nesleduje.`) : null];
}
const spark = hist => {
  if (!hist || hist.length < 3) return null;
  const v = hist.map(x => x[1]), t = hist.map(x => x[0]), lo = Math.min(...v), hi = Math.max(...v);
  const pts = hist.map(x => `${((x[0] - t[0]) / (t.at(-1) - t[0] || 1) * 296 + 2).toFixed(1)},${(46 - (x[1] - lo) / (hi - lo || 1) * 42).toFixed(1)}`).join(' ');
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 300 50'); s.setAttribute('class', 'spark'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `Od ${nf.format(v[0])} do ${nf.format(v.at(-1))}`);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); p.setAttribute('points', pts); s.append(p); return s;
};
const ext = (label, href, cls) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: cls }, label);
const rbx = r => h('li', {}, r.pid ? ext(r.name, `https://www.roblox.com/games/${r.pid}`) : r.name, h('span', {}, `${nf.format(r.ccu)} hraje`));
function meter(label, v, note) {
  return h('div', { class: 'meter ' + level(v) }, h('div', {}, h('span', {}, label), h('b', {}, v ?? '?')), h('i', {}, h('i', { style: `width:${v ?? 0}%` })), h('p', {}, note));
}
function toggle(set, key, id) { set.has(id) ? set.delete(id) : set.add(id); store.set(key, [...set]); }
function detail(g) {
  if (!g) return h('div', { class: 'none' }, h('p', {}, 'Vyber hru ze seznamu.'));
  const big = g.shots?.[0] || g.img;
  const hero = h('img', { class: 'hero', src: big, alt: `Ukázka ze hry ${g.n}` });
  const s = g.out ? `Hraje ${nf.format(g.ccu ?? 0)} lidí${g.revn ? `, ${g.rev} % hodnocení je kladných` : ''}` : [g.rank ? `${g.rank}. v přáních` : '', g.foll != null ? `${nf.format(g.foll)} sledujících` : '', g.dccu ? `demo hraje ${nf.format(g.dccu)}` : ''].filter(Boolean).join(', ');
  const c = g.rb == null ? 'Roblox se teprve prohledá' : g.rb.length ? `Největší kopie: ${nf.format(g.rb[0].ccu)} hráčů` : 'Hru se stejným názvem jsem nenašel';
  return h('article', { class: 'game' },
    h('button', { type: 'button', class: 'back', onclick: () => { history.state?.in ? history.back() : location.hash = '#hry'; } }, 'Zpět na seznam'),
    h('div', { class: 'heroBox' }, hero), g.shots?.length > 1 ? h('div', { class: 'shots' }, g.shots.map((u, i) => h('button', { type: 'button', 'aria-label': 'Obrázek ' + (i + 1), 'aria-pressed': String(!i), onclick: e => { hero.src = u; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, h('img', { src: u, alt: '', loading: 'lazy' })))) : null,
    h('div', { class: 'title' }, h('div', {}, h('h1', { tabindex: '-1' }, g.n), h('p', { class: 'sub' }, [g.dev, g.out ? 'vydáno ' + dateCz(g.d) : dateCz(g.d), g.price].filter(Boolean).join(' · '))), h('div', { class: 'score ' + level(g.t) }, h('b', {}, g.t), h('small', {}, 'bodů'))),
    h('div', { class: 'acts' }, btn(saved.has(g.id) ? 'Uloženo' : 'Uložit', saved.has(g.id), () => { toggle(saved, 'saved', g.id); render(true); }, 'pri'), ext('Steam', `https://store.steampowered.com/app/${g.id}/`, 'btn'), ext('Hledat na Robloxu', 'https://www.roblox.com/discover/?Keyword=' + encodeURIComponent(g.n), 'btn'),
      btn('Skrýt', null, () => { toggle(hidden, 'hidden', g.id); location.hash = '#hry'; render(true); say(`${g.n} je skrytá`, 'Vrátit', () => { toggle(hidden, 'hidden', g.id); render(true); }); })),
    h('p', { class: 'desc' }, g.desc),
    h('div', { class: 'meters' }, meter('Síla na Steamu', g.s, s || 'Údaje se doplní při další kontrole'), meter('Vhodnost pro Roblox', g.f, g.why.length ? '' : 'Bez výrazných znaků'), meter('Volné místo na Robloxu', g.c, c)),
    g.why.length ? h('ul', { class: 'why' }, g.why.map(([t, v]) => h('li', { class: v > 0 ? 'plus' : 'minus' }, t))) : null,
    growth(g) != null || (g.out ? g.ch : g.fh).length > 2 ? h('section', {}, h('h2', {}, g.out ? 'Hráči v čase' : 'Sledující v čase'), growth(g) != null ? h('p', {}, `${pct(growth(g))} za den, to je ${(g.out ? g.cd : g.fd) > 0 ? '+' : ''}${nf.format(g.out ? g.cd : g.fd)}`) : null, spark(g.out ? g.ch : g.fh)) : null,
    g.rb?.length ? h('section', {}, h('h2', {}, 'Stejný název na Robloxu'), h('ul', { class: 'rbx' }, g.rb.map(rbx))) : null,
    g.near.length ? h('section', {}, h('h2', {}, 'Možná podobné hry na Robloxu'), h('p', { class: 'sub' }, 'Našel je vyhledávač Robloxu podle popisu hry. Některé nemusí sedět.'), h('ul', { class: 'rbx' }, g.near.map(rbx))) : null,
    g.tags.length ? h('p', { class: 'sub' }, 'Štítky na Steamu: ' + g.tags.join(', ')) : null);
}
function field(label, note, ctl) { return h('div', { class: 'field' }, h('div', {}, h('strong', {}, label), note ? h('p', {}, note) : null), ctl); }
const pick = (k, opts, v) => h('select', { 'aria-label': k, onchange: async e => { await post(`set?${k}=${e.target.value}`); say('Uloženo'); await load(); } }, opts.map(([o, l]) => h('option', { value: o, selected: o === v }, l)));
function viewNastaveni() {
  const c = D.cfg, out = [h('h1', {}, 'Nastavení')];
  const SI = [[60, 'Od 60 bodů'], [70, 'Od 70 bodů'], [80, 'Od 80 bodů']], VH = [[0, 'Nezáleží'], [45, 'Od 45 bodů'], [60, 'Od 60 bodů']];
  if (LOCAL) out.push(h('section', { class: 'box' }, h('h2', {}, 'Upozornění v počítači'),
    field('Upozornění ve Windows', 'Silná hra hned a bez omezení, ostatní jednou denně.', btn(stat?.toast ? 'Zapnuto' : 'Vypnuto', !!stat?.toast, async () => { await post('set?toast=' + (stat?.toast ? 0 : 1)); await load(); })),
    field('Zkouška', 'Pošle jedno upozornění.', btn('Poslat zkušební', null, async () => { const r = await post('test'); say(r.ok ? 'Odesláno, podívej se do rohu obrazovky' : 'Windows upozornění nepustil: ' + r.detail); })),
    field('Jak silná musí hra být', 'Síla na Steamu, od které přijde upozornění hned.', pick('sila', SI, c.sila)), field('Jak moc se musí hodit na Roblox', 'Slabší shoda půjde jen do denního přehledu.', pick('vhodnost', VH, c.vhodnost)),
    field('Denní přehled', 'Přijde po této hodině.', pick('prehled', [8, 12, 15, 18, 20, 22].map(x => [x, x + ':00']), c.prehled))));
  else out.push(phoneBox(), h('section', { class: 'box' }, h('h2', {}, 'Pravidla upozornění'), h('p', {}, `Hned přijde hra se silou aspoň ${c.sila} a vhodností aspoň ${c.vhodnost}. Přehled chodí po ${c.prehled}:00. Čísla změníš v souboru web/config.json na GitHubu.`)));
  if (LOCAL) out.push(h('section', { class: 'box' }, h('h2', {}, 'Telefon'), h('p', {}, 'Tahle adresa funguje jen v počítači. Pro telefon nahraj hlídač na GitHub podle souboru NAVOD.md, potom půjde přidat na plochu a posílat upozornění.')));
  out.push(h('section', { class: 'box' }, h('h2', {}, 'Jak se počítají body'), h('p', {}, 'Celkem = 40 % síla na Steamu, 40 % vhodnost pro Roblox, 20 % volné místo. Je to odhad pro rychlé třídění, ne záruka úspěchu.'),
    h('ul', {}, h('li', {}, 'Síla: pořadí v přáních, sledující, hráči, hodnocení a rychlost růstu.'), h('li', {}, 'Vhodnost: hra s kamarády, jednoduchost, fyzika a humor přidávají. Příběh, tahy a velké světy ubírají.'), h('li', {}, 'Volné místo: kolik lidí hraje na Robloxu hru se stejným názvem.'))),
  h('section', { class: 'box' }, h('h2', {}, 'Skryté hry'), field(hidden.size ? games(hidden.size) : 'Žádná', 'Skryté hry se neukazují v seznamu.', hidden.size ? btn('Vrátit všechny', null, () => { hidden.clear(); store.set('hidden', []); render(true); }) : null)));
  return out;
}
function phoneBox() {
  const ios = /iphone|ipad/i.test(navigator.userAgent), alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const box = h('section', { class: 'box' }, h('h2', {}, 'Upozornění na telefon'));
  if (!alone) box.append(deferred ? field('Přidat na plochu', 'Aplikace se pak otevírá jako každá jiná.', btn('Přidat', null, async () => { deferred.prompt(); await deferred.userChoice; deferred = null; render(true); }, 'pri')) : h('p', {}, ios ? 'Nejdřív v Safari klepni na Sdílet a Přidat na plochu. Potom aplikaci otevři z plochy, jinak iPhone upozornění nepovolí.' : 'V nabídce prohlížeče vyber Přidat na plochu nebo Instalovat aplikaci.'));
  if (!('PushManager' in window) || !conf.klic) { box.append(h('p', {}, conf.klic ? 'Tenhle prohlížeč upozornění neumí.' : 'Chybí klíč v souboru web/config.json. Postup je v NAVOD.md.')); return box; }
  const code = store.get('sub', null);
  box.append(field('1. Povol upozornění', code ? 'Povoleno v tomhle telefonu.' : 'Telefon se zeptá na povolení.', btn(code ? 'Obnovit kód' : 'Povolit', null, async () => {
    try {
      if (await Notification.requestPermission() !== 'granted') return say('Upozornění jsou zakázaná. Povol je v nastavení telefonu.');
      const reg = await navigator.serviceWorker.ready, key = Uint8Array.from(atob(conf.klic.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
      const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      store.set('sub', sub.toJSON()); render(true);
    } catch (e) { say('Nepovedlo se: ' + e.message); }
  }, code ? '' : 'pri')));
  if (code) {
    const [o] = location.hostname.split('.'), r = location.pathname.split('/')[1];
    box.append(field('2. Zkopíruj kód', 'Je to adresa tvého telefonu. Nikomu ji neposílej.', btn('Kopírovat kód', null, async () => { try { await navigator.clipboard.writeText(JSON.stringify(code)); say('Zkopírováno'); } catch { say('Kopírování nejde, zkus jiný prohlížeč'); } }, 'pri')),
      field('3. Vlož ho na GitHub', 'Název tajné hodnoty je PUSH_ODBER.', location.hostname.endsWith('.github.io') ? ext('Otevřít GitHub', `https://github.com/${o}/${r}/settings/secrets/actions/new`, 'btn') : null));
  }
  return box;
}
let sayT;
function say(t, act, f) { const e = $('#toast'); e.replaceChildren(t, act ? btn(act, null, () => { e.className = ''; f(); }) : ''); e.className = 'show'; clearTimeout(sayT); sayT = setTimeout(() => e.className = '', act ? 6000 : 3500); }
const post = u => fetch('api/' + u, { method: 'POST' }).then(r => r.json());

const route = () => { const [a, b] = location.hash.slice(1).split('/'); return { tab: ['hry', 'novinky', 'ulozene', 'nastaveni', 'hra'].includes(a) ? a : 'hry', id: Number(b) || 0 }; };
const current = () => route().id;
let lastTab = 'hry', scrolls = {};
function render(force) {
  const r = route(), tab = r.tab === 'hra' ? lastTab : r.tab; lastTab = tab;
  document.body.dataset.tab = tab; document.body.classList.toggle('open', r.tab === 'hra');
  for (const a of document.querySelectorAll('nav a')) a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  status();
  const list = $('#list'), det = $('#detail');
  if (!D) { list.replaceChildren(failed ? empty('Data se nenačetla', failed, btn('Zkusit znovu', null, load)) : h('div', { class: 'skel', 'aria-label': 'Načítám' }, Array.from({ length: 7 }, () => h('i')))); det.replaceChildren(); return; }
  const n = D.events.filter(e => e.strong && e.t > store.get('seen', 0)).length; $('#badge').hidden = !n || tab === 'novinky'; $('#badge').textContent = n;
  if (force || listKey !== tab) {
    const f = document.activeElement, keep = f?.id && list.contains(f) ? f.id : null;
    list.replaceChildren(...({ hry: viewHry, novinky: viewNovinky, ulozene: viewUlozene, nastaveni: viewNastaveni }[tab])().flat(9).filter(Boolean)); listKey = tab;
    if (keep) $('#' + keep)?.focus();
  } else for (const a of list.querySelectorAll('.row')) { const on = +a.dataset.id === r.id; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); }
  const wide = matchMedia('(min-width: 960px)').matches;
  const g = by.get(r.id) || (r.tab !== 'hra' && wide && tab === 'hry' ? filtered()[0] : null);
  const y = det.scrollTop; det.replaceChildren(r.tab === 'hra' && !g ? empty('Tuhle hru už nesleduju', 'Mohla vypadnout ze žebříčku.', h('a', { class: 'btn', href: '#hry' }, 'Zpět na hry')) : detail(g)); if (force) det.scrollTop = y;
  document.title = r.tab === 'hra' && g ? `${g.n}, Steam hlídač` : 'Steam hlídač';
}
function status() {
  const e = $('#status'); let t = '', bad = false;
  if (stat?.running) t = stat.text || 'Kontroluju Steam';
  else if (stat?.error) { t = 'Poslední kontrola se nepovedla: ' + stat.error; bad = true; }
  else if (failed && D) { t = 'Bez spojení, ukazuju poslední uložená data.'; bad = true; }
  else if (D?.scan) { const old = Date.now() - D.scan > 4 * 36e5; t = `Zkontrolováno ${new Date(D.scan).toDateString() === new Date().toDateString() ? 'v ' + new Date(D.scan).toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit' }) : when(D.scan)}` + (old ? '. Kontrola se zpozdila.' : D.waiting ? `, zbývá doplnit: ${nf.format(D.waiting)}` : ''); bad = old; }
  e.replaceChildren(h('span', {}, t), LOCAL && !stat?.running && D ? btn('Zkontrolovat teď', null, async () => { await post('scan'); await poll(); }) : ''); e.classList.toggle('bad', bad); e.classList.toggle('run', !!stat?.running);
}
let stamp = '';
async function load() {
  try {
    const r = await fetch('data/games.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('Server odpověděl ' + r.status);
    const x = await r.json(); failed = r.headers.get('x-offline') ? 'offline' : '';
    if (LOCAL) stat = await fetch('api/status').then(q => q.json()).catch(() => null);
    const k = JSON.stringify([x, stat?.toast]); D = x; by = new Map(x.games.map(g => [g.id, g]));
    if (k !== stamp) { stamp = k; if (document.activeElement?.id !== 'q') render(true); else status(); } else status();
  } catch (e) { failed = LOCAL ? 'Hlídač v počítači neběží. Spusť ho souborem Spustit hlidac.cmd.' : 'Zkontroluj připojení k internetu.'; render(!D); }
}
let miss = 0; // jeden vypadek spojeni jeste nic neznamena
async function poll() { if (!LOCAL) return; try { const w = stat?.running; stat = await fetch('api/status').then(r => r.json()); status(); miss = 0; if (w && !stat.running) await load(); } catch { if (++miss >= 3) { failed = 'x'; status(); } } }

addEventListener('hashchange', e => {
  const o = new URL(e.oldURL).hash, n = route(), list = $('#list'), wide = matchMedia('(min-width: 960px)').matches, sc = wide ? list : document.scrollingElement;
  if (n.tab === 'hra') { if (!o.startsWith('#hra')) scrolls[lastTab] = sc.scrollTop; history.replaceState({ in: true }, ''); }
  const prev = lastTab; render(false);
  if (n.tab === 'hra') { $('#detail').scrollTop = 0; if (!wide) { scrollTo(0, 0); } $('#detail h1')?.focus({ preventScroll: true }); }
  else sc.scrollTop = o.startsWith('#hra') && n.tab === prev ? scrolls[n.tab] || 0 : 0;
});
history.scrollRestoration = 'manual';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (route().tab === 'nastaveni') render(true); });
addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.classList.add('noimg'); }, true);
render(true);
conf = await fetch('config.json').then(r => r.json()).catch(() => ({}));
await load();
setInterval(poll, 3000); setInterval(load, LOCAL ? 30000 : 300000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
