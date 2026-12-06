'use strict';
/* Pocketwise – personal finance tracker. All data stays in this browser (localStorage). */

const KEY = 'pocketwise.v1';
const COLORS = ['#2bb673','#3b82f6','#8b5cf6','#ec4899','#ef4444','#f97316','#eab308','#14b8a6','#64748b','#a16207'];
/* Category/wallet/goal icons are Phosphor icon names (bundled in assets/phosphor). */
const ICONS = ['shopping-cart','shopping-bag','basket','storefront','hamburger','pizza','fork-knife','coffee','wine','beer-stein','ice-cream','cooking-pot','car','taxi','bus','train','airplane-tilt','gas-pump','bicycle','house','bed','couch','lightbulb','drop','flame','wifi-high','device-mobile','television','laptop','film-slate','game-controller','music-notes','headphones','ticket','heartbeat','pill','first-aid-kit','tooth','graduation-cap','book-open','t-shirt','sneaker','handbag','gift','briefcase','money','coins','bank','credit-card','wallet','piggy-bank','chart-line-up','trend-up','receipt','paw-print','barbell','wrench','hammer','baby','scissors','flower-tulip','tree','plant','umbrella-simple','sun','diamond','shield-check','target','globe','camera','palette','confetti','hand-heart','users','calendar','percent','tag','star'];
/* Old versions stored emoji; map them to icon names so saved data upgrades itself. */
const EMOJI_ICON = {'🛒':'shopping-cart','🍔':'hamburger','☕':'coffee','🚗':'car','🏠':'house','💡':'lightbulb','📱':'device-mobile','🎬':'film-slate','✈':'airplane-tilt','🏥':'first-aid-kit','🎓':'graduation-cap','👕':'t-shirt','🎁':'gift','💼':'briefcase','💰':'money','📈':'chart-line-up','🐶':'paw-print','🏋':'barbell','🍷':'wine','🔧':'wrench','👶':'baby','💳':'credit-card','🏦':'bank','🧾':'receipt','💵':'money','👛':'wallet','🪙':'coins','🐷':'piggy-bank','🏖':'umbrella-simple','💻':'laptop','💍':'diamond','🛡':'shield-check','🎯':'target'};
const iconName = v => /^[a-z0-9-]+$/.test(v || '') ? v : (EMOJI_ICON[String(v || '').replace(/️/g, '')] || 'tag');
const ico = v => `<i class="ph-light ph-${iconName(v)}"></i>`;
function migrateIcons() { [...S.categories, ...S.wallets, ...(S.goals || [])].forEach(x => { x.icon = iconName(x.icon); }); }
const CURRENCIES = ['USD','EUR','GBP','INR','JPY','CAD','AUD','CHF','CNY','MXN','BRL','SEK','NZD','SGD','AED','ZAR'];

const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = (s, r = document) => r.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

/* ---------- state ---------- */
function defaults() {
  const cat = (name, type, icon, color) => ({ id: uid(), name, type, icon, color });
  return {
    settings: { currency: 'USD', theme: 'light', rates: {} },
    wallets: [{ id: uid(), name: 'Cash', currency: 'USD', start: 0, color: COLORS[0], icon: 'money' }],
    categories: [
      cat('Groceries','expense','shopping-cart',COLORS[0]), cat('Eating out','expense','hamburger',COLORS[5]), cat('Transport','expense','car',COLORS[1]),
      cat('Housing','expense','house',COLORS[9]), cat('Bills & utilities','expense','lightbulb',COLORS[6]), cat('Entertainment','expense','film-slate',COLORS[2]),
      cat('Health','expense','first-aid-kit',COLORS[4]), cat('Shopping','expense','t-shirt',COLORS[3]), cat('Travel','expense','airplane-tilt',COLORS[7]), cat('Other','expense','receipt',COLORS[8]),
      cat('Salary','income','briefcase',COLORS[0]), cat('Gifts','income','gift',COLORS[3]), cat('Investments','income','chart-line-up',COLORS[1]), cat('Other income','income','money',COLORS[8])
    ],
    txs: [], budgets: [], recurring: [], goals: []
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
if (!S || !S.wallets) S = defaults();
if (!S.goals) S.goals = [];
migrateIcons();
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
save(); // persists migrated icons right away

const ui = { view: 'overview', wallet: 'all', period: 'month', ptype: '', fWallet: 'all', fCat: '', fType: '', q: '', rType: 'expense', pInc: 'week', pExp: 'month', wSel: '', focusQ: false, showFilters: false };

/* ---------- helpers ---------- */
const wById = id => S.wallets.find(w => w.id === id);
const cById = id => S.categories.find(c => c.id === id);
const main = () => S.settings.currency;
function fmt(n, cur) {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || main() }).format(n); }
  catch (e) { return (cur || '') + ' ' + n.toFixed(2); }
}
/* rate: how many units of main currency one unit of `cur` is worth (user-editable, offline) */
const rate = cur => cur === main() ? 1 : (+S.settings.rates[cur] || 1);
const toMain = (amt, cur) => amt * rate(cur);
const convert = (amt, from, to) => from === to ? amt : amt * rate(from) / rate(to);

function walletBalance(w) {
  let b = +w.start || 0;
  for (const t of S.txs) {
    if (t.type === 'income' && t.walletId === w.id) b += t.amount;
    else if (t.type === 'expense' && t.walletId === w.id) b -= t.amount;
    else if (t.type === 'transfer') {
      if (t.walletId === w.id) b -= t.amount;
      if (t.toWalletId === w.id) b += t.toAmount;
    }
  }
  return b;
}

function periodRange(p) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth();
  switch (p) {
    case 'week': { const d = (n.getDay() + 6) % 7; const s = new Date(y, m, n.getDate() - d); return [iso(s), iso(new Date(y, m, n.getDate() - d + 6))]; }
    case 'month': return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    case 'lastmonth': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case '30': return [iso(new Date(y, m, n.getDate() - 29)), today()];
    case 'year': return [`${y}-01-01`, `${y}-12-31`];
    default: return ['0000-01-01', '9999-12-31'];
  }
}
const PERIODS = [['week','This week'],['month','This month'],['lastmonth','Last month'],['30','Last 30 days'],['year','This year'],['all','All time']];

function filtered({ wallet = 'all', period = 'all', cat = '', type = '', q = '' } = {}) {
  const [a, b] = periodRange(period);
  q = q.toLowerCase();
  return S.txs.filter(t => {
    if (t.date < a || t.date > b) return false;
    if (wallet !== 'all' && t.walletId !== wallet && t.toWalletId !== wallet) return false;
    if (cat && t.catId !== cat) return false;
    if (type && t.type !== type) return false;
    if (q) { const hay = ((t.note || '') + ' ' + (cById(t.catId)?.name || '') + ' ' + (t.labels || []).join(' ')).toLowerCase(); if (!hay.includes(q)) return false; }
    return true;
  }).sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id));
}
/* amount of a tx in main currency from the point of view of a wallet filter */
function txMain(t, wallet) {
  const w = wById(t.walletId);
  return toMain(t.amount, w ? w.currency : main());
}
function sums(list) {
  let inc = 0, exp = 0;
  const byCat = {};
  for (const t of list) {
    if (t.type === 'income') inc += txMain(t);
    else if (t.type === 'expense') { const v = txMain(t); exp += v; byCat[t.catId] = (byCat[t.catId] || 0) + v; }
  }
  return { inc, exp, byCat };
}

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }

/* ---------- modal ---------- */
function modal(title, body, onSave, opts = {}) {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="back"><form class="modal"><h2>${title}</h2>${body}<div class="actions">${opts.del ? '<button type="button" class="btn danger" id="mDel" style="margin-right:auto">Delete</button>' : ''}<button type="button" class="btn" id="mCancel">Cancel</button><button class="btn primary">${opts.saveLabel || 'Save'}</button></div></form></div>`;
  const close = () => root.innerHTML = '';
  $('#mCancel').onclick = close;
  $('.back', root).addEventListener('mousedown', e => { if (e.target.classList.contains('back')) close(); });
  if (opts.del) $('#mDel').onclick = () => { if (confirm('Delete this item?')) { opts.del(); close(); } };
  $('form', root).onsubmit = e => { e.preventDefault(); if (onSave(new FormData(e.target), root) !== false) close(); };
  if (opts.setup) opts.setup(root);
  const f = $('input:not([type=hidden]),select', root); if (f && !opts.noFocus) f.focus();
}
const opt = (items, sel) => items.map(([v, l]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');
/* Every icon in the bundled Phosphor Light set, read from its stylesheet (falls back to the curated list). */
let _allIcons;
function allIcons() {
  if (_allIcons) return _allIcons;
  try {
    const sheet = [...document.styleSheets].find(s => /phosphor/.test(s.href || ''));
    const text = [...sheet.cssRules].map(r => r.selectorText || '').join(' ');
    _allIcons = [...new Set((text.match(/\.ph-light\.ph-[a-z0-9-]+/g) || []).map(s => s.slice(13)))].sort();
  } catch (e) { _allIcons = []; }
  if (_allIcons.length < 50) _allIcons = [...ICONS];
  return _allIcons;
}
/* Friendly search words that are not literally in an icon's name. */
const ICON_WORDS = {
  food: 'fork-knife hamburger pizza cooking-pot bread cookie carrot ice-cream coffee bowl-food', grocer: 'shopping-cart basket shopping-bag storefront carrot', restaurant: 'fork-knife hamburger pizza wine',
  drink: 'wine beer-stein coffee martini cheers', car: 'car taxi gas-pump car-profile', transport: 'car bus train taxi bicycle motorcycle airplane-tilt subway boat', fuel: 'gas-pump', travel: 'airplane-tilt suitcase globe map-trifold compass',
  home: 'house house-line bed couch key lamp', rent: 'house key buildings', bill: 'lightbulb receipt drop wifi-high phone flame plug', utilit: 'lightbulb drop flame plug wifi-high',
  money: 'money coins wallet bank piggy-bank currency-dollar cash-register', cash: 'money coins wallet', salary: 'briefcase money bank hand-coins', income: 'trend-up money hand-coins briefcase', saving: 'piggy-bank vault coins target',
  invest: 'chart-line-up trend-up chart-pie-slice coins bank', health: 'heartbeat first-aid-kit pill stethoscope tooth heart', medic: 'pill first-aid-kit stethoscope syringe', fitness: 'barbell person-simple-run heartbeat bicycle', gym: 'barbell person-simple-run heartbeat', dumbbell: 'barbell',
  school: 'graduation-cap book-open backpack student pencil', educat: 'graduation-cap book-open student', kid: 'baby baby-carriage balloon horse', pet: 'paw-print dog cat bone fish',
  fun: 'film-slate game-controller music-notes ticket confetti popcorn headphones', movie: 'film-slate popcorn television ticket', game: 'game-controller dice-five', music: 'music-notes headphones guitar',
  shop: 'shopping-bag shopping-cart handbag t-shirt storefront sneaker', cloth: 't-shirt sneaker handbag dress pants', gift: 'gift confetti cake heart hand-heart', phone: 'device-mobile phone phone-call',
  work: 'briefcase laptop buildings suitcase-simple', tax: 'receipt percent bank scroll', insur: 'shield-check umbrella-simple shield', subscr: 'repeat calendar-check television play-circle',
  beauty: 'scissors sparkle flower-tulip hair-dryer', garden: 'plant tree flower-tulip leaf', holiday: 'umbrella-simple sun airplane-tilt beach-ball suitcase confetti', charity: 'hand-heart heart hand-coins'
};
function searchIcons(q) {
  const toks = q.toLowerCase().trim().split(/[\s-]+/).filter(Boolean);
  if (!toks.length) return null;
  const all = allIcons(), have = new Set(all), out = [];
  const add = n => { if (have.has(n) && !out.includes(n)) out.push(n); };
  const q1 = toks.join('');
  if (q1.length >= 3) Object.entries(ICON_WORDS).forEach(([k, v]) => { if (k.startsWith(q1) || q1.startsWith(k)) v.split(' ').forEach(add); });
  all.filter(n => toks.every(t => n.includes(t))).sort((a, b) => (b.startsWith(toks[0]) - a.startsWith(toks[0])) || a.length - b.length).forEach(add);
  return out;
}
const PICK_MAX = 120;
const pickIcon = (v, cur) => `<span data-v="${v}" class="${v === cur ? 'on' : ''}" title="${v}">${ico(v)}</span>`;
const PICK_DEFAULT = {};
function picker(name, items, cur, kind) {
  const cells = kind === 'colors'
    ? items.map(v => `<span data-v="${v}" class="${v === cur ? 'on' : ''}" style="background:${v}"></span>`).join('')
    : items.map(v => pickIcon(v, cur)).join('');
  if (kind === 'icons') PICK_DEFAULT[name] = items;
  const search = kind === 'icons' ? `<input type="search" class="isearch" data-search="${name}" placeholder="Search ${allIcons().length}+ icons (e.g. food, car, gift)…" autocomplete="off">` : '';
  return `<input type="hidden" name="${name}" value="${esc(cur)}">${search}<div class="${kind}" data-pick="${name}" style="display:flex;flex-wrap:wrap;gap:8px">${cells}</div>${kind === 'icons' ? `<div class="sub" data-note="${name}" style="font-size:12px;margin-top:6px"></div>` : ''}`;
}
function wirePickers(root) {
  root.querySelectorAll('[data-pick]').forEach(box => box.addEventListener('click', e => {
    const s = e.target.closest('[data-v]'); if (!s) return;
    box.querySelectorAll('.on').forEach(x => x.classList.remove('on')); s.classList.add('on');
    root.querySelector(`input[name=${box.dataset.pick}]`).value = s.dataset.v;
  }));
  root.querySelectorAll('[data-search]').forEach(inp => {
    const name = inp.dataset.search, box = root.querySelector(`[data-pick=${name}]`), note = root.querySelector(`[data-note=${name}]`), hidden = root.querySelector(`input[name=${name}]`);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
    inp.addEventListener('input', () => {
      const res = searchIcons(inp.value), cur = hidden.value;
      if (res === null) { box.innerHTML = PICK_DEFAULT[name].map(v => pickIcon(v, cur)).join(''); note.textContent = ''; return; }
      box.innerHTML = res.slice(0, PICK_MAX).map(v => pickIcon(v, cur)).join('') || `<div class="sub" style="padding:10px 4px">No icons match “${esc(inp.value)}”.</div>`;
      note.textContent = res.length > PICK_MAX ? `Showing ${PICK_MAX} of ${res.length} — type more to narrow down` : (res.length ? `${res.length} icon${res.length > 1 ? 's' : ''}` : '');
    });
  });
}

/* ---------- transaction form ---------- */
function txForm(t = null, pre = {}) {
  if (!S.wallets.length) return toast('Create a wallet first');
  t = t || { type: 'expense', walletId: ui.wallet !== 'all' ? ui.wallet : S.wallets[0].id, amount: '', date: today(), note: '', labels: [], catId: '', ...pre };
  const isNew = !t.id;
  const body = `
    <div class="seg" id="typeSeg" style="width:100%;display:flex">${['expense','income','transfer'].map(x => `<button type="button" style="flex:1" data-t="${x}" class="${t.type === x ? 'on' : ''}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
    <input type="hidden" name="type" value="${t.type}">
    <label>Wallet<span id="toLbl"></span></label>
    <select name="walletId">${opt(S.wallets.map(w => [w.id, `${w.name} (${w.currency})`]), t.walletId)}</select>
    <div id="toWrap"><label>To wallet</label><select name="toWalletId">${opt(S.wallets.map(w => [w.id, `${w.name} (${w.currency})`]), t.toWalletId || (S.wallets.find(w => w.id !== t.walletId) || S.wallets[0]).id)}</select></div>
    <div class="row"><div><label>Amount</label><input name="amount" type="number" step="0.01" min="0.01" required value="${t.amount}"></div>
    <div id="toAmtWrap"><label>Received amount</label><input name="toAmount" type="number" step="0.01" min="0" value="${t.toAmount ?? ''}" placeholder="auto"></div></div>
    <div id="catWrap"><label>Category</label><select name="catId"></select></div>
    <label>Date</label><input name="date" type="date" required value="${t.date}">
    <label>Note</label><input name="note" value="${esc(t.note)}" placeholder="Optional">
    <label>Labels (comma separated)</label><input name="labels" value="${esc((t.labels || []).join(', '))}" placeholder="e.g. vacation, work">
    ${isNew ? `<label>Repeat</label><select name="repeat">${opt([['','Does not repeat'],['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']], '')}</select>` : ''}`;
  modal(isNew ? 'New transaction' : 'Edit transaction', body, fd => {
    const type = fd.get('type'), amount = +fd.get('amount');
    if (!(amount > 0)) return false;
    const rec = { id: t.id || uid(), type, walletId: fd.get('walletId'), amount, date: fd.get('date'), note: fd.get('note').trim(), labels: fd.get('labels').split(',').map(s => s.trim()).filter(Boolean) };
    if (type === 'transfer') {
      rec.toWalletId = fd.get('toWalletId');
      if (rec.toWalletId === rec.walletId) { toast('Choose two different wallets'); return false; }
      const given = +fd.get('toAmount');
      rec.toAmount = given > 0 ? given : convert(amount, wById(rec.walletId).currency, wById(rec.toWalletId).currency);
    } else {
      rec.catId = fd.get('catId');
      if (!rec.catId) { toast('Pick a category'); return false; }
    }
    if (isNew) {
      S.txs.push(rec);
      const rep = fd.get('repeat');
      if (rep && type !== 'transfer') S.recurring.push({ id: uid(), type, walletId: rec.walletId, catId: rec.catId, amount, note: rec.note, labels: rec.labels, freq: rep, next: nextDate(rec.date, rep) });
    } else S.txs[S.txs.findIndex(x => x.id === t.id)] = rec;
    save(); render(); toast('Saved');
  }, {
    del: isNew ? null : () => { S.txs = S.txs.filter(x => x.id !== t.id); save(); render(); toast('Deleted'); },
    setup: root => {
      const f = root.querySelector('form');
      const sync = () => {
        const type = f.type.value;
        const tr = type === 'transfer';
        $('#toWrap', root).style.display = tr ? '' : 'none';
        $('#toAmtWrap', root).style.display = tr ? '' : 'none';
        $('#catWrap', root).style.display = tr ? 'none' : '';
        const cats = S.categories.filter(c => c.type === type);
        const cur = t.catId && cById(t.catId)?.type === type ? t.catId : '';
        f.catId.innerHTML = `<option value="">Select…</option>` + opt(cats.map(c => [c.id, c.name]), cur);
        root.querySelectorAll('#typeSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === type));
      };
      root.querySelectorAll('#typeSeg button').forEach(b => b.onclick = () => { f.type.value = b.dataset.t; t.catId = ''; sync(); });
      sync();
    }
  });
}
function nextDate(d, freq) {
  const x = parseD(d);
  if (freq === 'daily') x.setDate(x.getDate() + 1);
  else if (freq === 'weekly') x.setDate(x.getDate() + 7);
  else if (freq === 'monthly') { const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + 1); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); }
  else x.setFullYear(x.getFullYear() + 1);
  return iso(x);
}
function runRecurring() {
  let n = 0;
  for (const r of S.recurring) {
    if (r.paused) continue;
    let guard = 0;
    while (r.next <= today() && guard++ < 500) {
      delete r.undo; delete r.undoBase;
      if (wById(r.walletId)) { S.txs.push({ id: uid(), type: r.type, walletId: r.walletId, catId: r.catId, amount: r.amount, date: r.next, note: r.note, labels: r.labels || [] }); n++; }
      advance(r);
    }
  }
  if (n) { save(); setTimeout(() => toast(`${n} recurring transaction(s) added`), 300); }
}

/* ---------- charts ---------- */
function donut(data, size = 190) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return `<div class="empty">No data</div>`;
  const r = 70, c = 2 * Math.PI * r; let off = 0;
  const arcs = data.map(d => { const len = d.value / total * c; const s = `<circle r="${r}" cx="100" cy="100" fill="none" stroke="${d.color}" stroke-width="30" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)"><title>${esc(d.label)}: ${fmt(d.value)}</title></circle>`; off += len; return s; }).join('');
  return `<svg viewBox="0 0 200 200" width="${size}" height="${size}">${arcs}<text x="100" y="96" text-anchor="middle" font-size="11" fill="var(--muted)">Total</text><text x="100" y="116" text-anchor="middle" font-size="15" font-weight="700" fill="var(--text)">${esc(fmt(total))}</text></svg>`;
}
function bars(series, w = 560, h = 190) {
  // series: [{label, a (income), b (expense)}]
  const max = Math.max(1, ...series.flatMap(s => [s.a, s.b]));
  const bw = w / series.length, pw = Math.max(2, Math.min(18, bw / 2.6));
  let out = `<svg viewBox="0 0 ${w} ${h + 24}" width="100%" style="max-height:260px">`;
  out += `<line x1="0" x2="${w}" y1="${h}" y2="${h}" stroke="var(--line)"/>`;
  series.forEach((s, i) => {
    const x = i * bw + bw / 2, ha = s.a / max * (h - 8), hb = s.b / max * (h - 8);
    out += `<rect x="${x - pw - 1}" y="${h - ha}" width="${pw}" height="${ha}" rx="3" fill="var(--income)"><title>${esc(s.label)} income: ${fmt(s.a)}</title></rect>`;
    out += `<rect x="${x + 1}" y="${h - hb}" width="${pw}" height="${hb}" rx="3" fill="var(--expense)"><title>${esc(s.label)} expenses: ${fmt(s.b)}</title></rect>`;
    if (series.length <= 14 || i % Math.ceil(series.length / 12) === 0) out += `<text x="${x}" y="${h + 16}" text-anchor="middle" font-size="10" fill="var(--muted)">${esc(s.label)}</text>`;
  });
  return out + '</svg>';
}
function line(points, w = 560, h = 160) {
  if (points.length < 2) return '<div class="empty">Not enough data</div>';
  const vals = points.map(p => p.v), min = Math.min(...vals, 0), max = Math.max(...vals, 1), rg = max - min || 1;
  const xy = points.map((p, i) => [i / (points.length - 1) * w, h - 6 - (p.v - min) / rg * (h - 12)]);
  const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-height:220px"><path d="${d} L${w} ${h} L0 ${h}Z" fill="var(--accent-soft)" opacity=".7"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5"/></svg>`;
}
function legend(data) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  return `<div class="legend">${data.map(d => `<div>${d.icon ? `<span class="lico" style="background:${d.color}22;color:${d.color}">${ico(d.icon)}</span>` : `<i class="sw" style="background:${d.color}"></i>`}<span>${esc(d.label)}</span><span>${fmt(d.value)} · ${(d.value / total * 100).toFixed(0)}%</span></div>`).join('')}</div>`;
}
function catData(byCat) {
  return Object.entries(byCat).map(([id, v]) => { const c = cById(id); return { label: c ? c.name : 'Uncategorized', icon: c ? c.icon : 'tag', value: v, color: c ? c.color : '#94a3b8' }; }).sort((a, b) => b.value - a.value);
}

/* ---------- shared UI pieces ---------- */
function filters(withPeriod = true) {
  return `<div class="toolbar" style="margin:0"><select class="pill" id="fWallet"><option value="all">All wallets</option>${opt(S.wallets.map(w => [w.id, w.name]), ui.wallet)}</select>${withPeriod ? `<select class="pill" id="fPeriod">${opt(PERIODS, ui.period)}</select>` : ''}</div>`;
}
function wireFilters() {
  const w = $('#fWallet'), p = $('#fPeriod');
  if (w) w.onchange = () => { ui.wallet = w.value; render(); };
  if (p) p.onchange = () => { ui.period = p.value; render(); };
}
function txRow(t) {
  const tag = k => `<small class="tag ${k}">${{ income: 'Income', expense: 'Expense', transfer: 'Transfer' }[k]}</small>`;
  if (t.type === 'transfer') {
    const a = wById(t.walletId), b = wById(t.toWalletId);
    return `<div class="tx" data-id="${t.id}"><div class="dot" style="color:var(--muted)">${ic('swap')}</div><div class="info"><b>${esc(t.note || 'Transfer')}</b><small>${esc(a?.name || '?')} → ${esc(b?.name || '?')}</small></div><div class="amtc"><div class="amt">${fmtH(t.amount, a?.currency)}</div>${tag('transfer')}</div></div>`;
  }
  const c = cById(t.catId), w = wById(t.walletId), sign = t.type === 'income' ? '+' : '−', cname = c ? c.name : 'Uncategorized';
  return `<div class="tx" data-id="${t.id}"><div class="dot" style="color:${c ? c.color : 'var(--muted)'}">${ico(c ? c.icon : 'tag')}</div><div class="info"><b>${esc(t.note || cname)}</b><small>${t.note ? esc(cname) + ' · ' : ''}${esc(w?.name || '?')}</small>${(t.labels || []).map(l => `<span class="chip">#${esc(l)}</span>`).join('')}</div><div class="amtc"><div class="amt">${sign}${fmtH(t.amount, w?.currency)}</div>${tag(t.type)}</div></div>`;
}
function dayLabel(d) {
  const n = new Date(), t = iso(n), y = iso(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1));
  if (d === t) return 'Today';
  if (d === y) return 'Yesterday';
  return parseD(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: parseD(d).getFullYear() === n.getFullYear() ? undefined : 'numeric' });
}
function txList(list, limit) {
  if (!list.length) return `<div class="empty">No transactions yet.</div>`;
  if (limit) list = list.slice(0, limit);
  let out = '', day = '';
  for (const t of list) {
    if (t.date !== day) { day = t.date; out += `<div class="tx-day">${dayLabel(day)}</div>`; }
    out += txRow(t);
  }
  return out;
}
function wireTx(root = document) { root.querySelectorAll('.tx[data-id]').forEach(el => el.onclick = () => txForm(S.txs.find(t => t.id === el.dataset.id))); }

/* ---------- views ---------- */
const views = {};

/* ---- period comparison helpers ---- */
function prevRange(p) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
  switch (p) {
    case 'week': { const dd = (n.getDay() + 6) % 7; return [iso(new Date(y, m, d - dd - 7)), iso(new Date(y, m, d - dd - 1))]; }
    case 'month': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case 'lastmonth': return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m - 1, 0))];
    case '30': return [iso(new Date(y, m, d - 59)), iso(new Date(y, m, d - 30))];
    case 'year': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    default: return null;
  }
}
const PNAME = { week: 'last week', month: 'last month', lastmonth: 'prior month', 30: 'prior 30 days', year: 'last year' };
const listIn = (a, b, wallet) => S.txs.filter(t => t.date >= a && t.date <= b && (wallet === 'all' || t.walletId === wallet || t.toWalletId === wallet));
function chg(cur, prev, goodUp, p) {
  if (prev == null || !PNAME[p]) return `<div class="chg"><span>All time</span></div>`;
  if (prev === 0) return `<div class="chg"><span>No data ${PNAME[p]}</span></div>`;
  const pct = (cur - prev) / prev * 100, up = pct >= 0;
  return `<div class="chg"><span class="badge ${up === goodUp ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(pct).toFixed(1)}%</span><span>from ${PNAME[p]}</span></div>`;
}
const statCard = (icon, label, value, sub) => `<div class="stat"><div class="top"><span class="ico">${ic(icon)}</span>${label}</div><div class="val">${value}</div>${sub}</div>`;

function buildSeries(period, wallet) {
  const n = new Date(), [a, b] = periodRange(period);
  const list = listIn(a, b, wallet).filter(t => t.type !== 'transfer');
  const out = [];
  if (period === 'year' || period === 'all') {
    const start = period === 'year' ? new Date(n.getFullYear(), 0, 1) : new Date(n.getFullYear(), n.getMonth() - 11, 1);
    for (let i = 0; i < 12; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1), key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      const x = { label: d.toLocaleDateString(undefined, { month: 'short' }), a: 0, b: 0 };
      list.forEach(t => { if (t.date.startsWith(key)) x[t.type === 'income' ? 'a' : 'b'] += txMain(t); });
      out.push(x);
    }
  } else {
    const byDay = {};
    list.forEach(t => { (byDay[t.date] ||= { a: 0, b: 0 })[t.type === 'income' ? 'a' : 'b'] += txMain(t); });
    const end = parseD(b > today() ? today() : b);
    for (let d = parseD(a); d <= end; d.setDate(d.getDate() + 1)) { const v = byDay[iso(d)] || { a: 0, b: 0 }; out.push({ label: String(d.getDate()), a: v.a, b: v.b }); }
  }
  return out;
}

/* smooth area line with a value bubble on the latest point */
function smooth(vals, w = 560, h = 180) {
  if (vals.length < 2) return '<div class="empty">Not enough data yet</div>';
  const max = Math.max(...vals, 1), top = 38, bot = 8;
  const pts = vals.map((v, i) => [i / (vals.length - 1) * w, top + (h - top - bot) * (1 - v / max)]);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const last = pts[pts.length - 1], label = fmt(vals[vals.length - 1]), bw = Math.max(70, label.length * 8 + 16), bx = Math.min(Math.max(last[0] - bw / 2, 0), w - bw);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
  <path d="${d} L${w} ${h} L0 ${h}Z" fill="url(#sg)"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
  <line x1="${last[0]}" x2="${last[0]}" y1="${top - 6}" y2="${last[1]}" stroke="var(--accent)" stroke-dasharray="3 3" opacity=".6"/>
  <circle cx="${last[0]}" cy="${last[1]}" r="5" fill="var(--accent)" stroke="var(--card)" stroke-width="2.5"/>
  <rect x="${bx}" y="2" width="${bw}" height="28" rx="9" fill="var(--ink)"/><text x="${bx + bw / 2}" y="21" text-anchor="middle" font-size="13" font-weight="600" fill="var(--ink-fg)">${esc(label)}</text></svg>`;
}

/* ---- money formatting with lighter decimals, and balance hiding ---- */
function fmtH(n, cur) {
  try {
    let html = '', dec = false;
    for (const p of new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || main() }).formatToParts(n)) {
      if (p.type === 'decimal') dec = true;
      html += dec && (p.type === 'decimal' || p.type === 'fraction') ? `<span class="dec">${esc(p.value)}</span>` : esc(p.value);
    }
    return html;
  } catch (e) { return esc(fmt(n, cur)); }
}
const hideOn = () => !!S.settings.hide;
const fmtBal = (n, cur) => hideOn() ? '••••••' : fmtH(n, cur);
function toggleHide() { S.settings.hide = !S.settings.hide; save(); render(); }

/* frosted wallet card; w = null means "all wallets" */
function walletCard(w, period, cls = '') {
  const cur = w ? w.currency : main();
  const bal = w ? walletBalance(w) : S.wallets.reduce((a, x) => a + toMain(walletBalance(x), x.currency), 0);
  const [a, b] = periodRange(period), s = sums(listIn(a, b, w ? w.id : 'all'));
  const inc = convert(s.inc, main(), cur), exp = convert(s.exp, main(), cur);
  return `<div class="wglass ${cls}" data-sel="${w ? w.id : 'all'}" style="--wc:${w ? w.color : '#7a8fa6'}">
    <div class="wg-top"><span class="wg-name"><span class="wg-ico">${ico(w ? w.icon : 'wallet')}</span>${esc(w ? w.name : 'All wallets')}</span><span class="wg-cur">${cur}</span></div>
    <div class="wg-lbl">Your balance</div>
    <div class="wg-bal"><span>${fmtBal(bal, cur)}</span><button class="eye" data-eye="1" aria-label="Show or hide balance">${ic(hideOn() ? 'eyeOff' : 'eye')}</button></div>
    <div class="wg-bot"><div><span class="wg-lbl">Income</span><b>${hideOn() ? '••••' : fmtH(inc, cur)}</b></div><div><span class="wg-lbl">Expenses</span><b>${hideOn() ? '••••' : fmtH(exp, cur)}</b></div></div></div>`;
}
const lastTxs = (wallet, n) => S.txs.filter(t => wallet === 'all' || t.walletId === wallet || t.toWalletId === wallet).sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id)).slice(0, n);

views.overview = () => {
  const name = (S.settings.name || '').trim(), w = ui.wallet;
  const ids = ['all', ...S.wallets.map(x => x.id)], idx = Math.max(0, ids.indexOf(w));
  const cards = ids.map(id => walletCard(id === 'all' ? null : wById(id), 'month')).join('');
  const dots = ids.map((id, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('');
  const lim = S.budgets.find(x => x.period === 'month') || S.budgets[0];
  const spent = lim ? budgetSpent(lim) : 0, pct = lim && lim.amount ? spent / lim.amount * 100 : 0;
  return `<div class="hero"><div class="sub">Your Financial Overview</div><h1 class="welcome">Welcome${name ? ', ' + esc(name) : ' back'}</h1></div>
  <div class="cardscroll" id="cs">${cards}</div>
  <div class="dots">${dots}</div><div class="sub" style="text-align:center;font-size:12px">Income and expenses this month</div>
  <div class="actrow"><button class="apill" data-q="expense">Expense ${ic('out')}</button><button class="apill" data-q="income">Income ${ic('in')}</button><button class="apill" data-q="transfer">Transfer ${ic('swap')}</button><button class="plusbtn" data-q="add" aria-label="Add transaction">${ic('plus')}</button></div>
  <div class="sheetcard"><i class="grab"></i>
    <div class="sh-head"><button class="ibtn flat" data-tx="filter" aria-label="Filter">${ic('filter')}</button><h2>Transactions</h2><button class="ibtn flat" data-tx="search" aria-label="Search">${ic('search')}</button></div>
    ${txList(lastTxs(w, 8))}
    <div style="text-align:center;margin-top:8px"><button class="pill white" data-go="transactions">See all</button></div></div>
  <div class="card" data-limit="1" style="cursor:pointer"><div class="sec" style="margin:0"><h2 style="margin:0">${lim ? esc(lim.name) + ' limit' : 'Monthly spending limit'}</h2><span class="sub">${lim ? lim.period : ''}</span></div>
    ${lim ? `<div style="margin-top:10px"><span class="bigval" style="font-size:22px">${fmtH(spent)}</span> <span class="sub">/spent out of ${fmt(lim.amount)}</span></div><div class="strip ${pct > 100 ? 'over' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div><div class="sub" style="font-size:12px">${pct > 100 ? fmt(spent - lim.amount) + ' over budget' : fmt(lim.amount - spent) + ' left'}</div>` : `<div class="sub" style="margin-top:8px">Set a budget to track your spending against a limit. Tap to create one.</div>`}</div>
  ${goalsCard()}`;
};
views.overview.after = r => {
  wireTx(r);
  const sc = $('#cs', r), cards = [...sc.children];
  const posOf = c => c.offsetLeft - 18;
  const cur = Math.max(0, cards.findIndex(c => c.dataset.sel === ui.wallet));
  sc.style.scrollBehavior = 'auto'; sc.scrollLeft = posOf(cards[cur]);
  let t;
  sc.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      let best = 0, bd = 1e9;
      cards.forEach((c, i) => { const d = Math.abs(posOf(c) - sc.scrollLeft); if (d < bd) { bd = d; best = i; } });
      if (cards[best].dataset.sel !== ui.wallet) { ui.wallet = cards[best].dataset.sel; render(); }
    }, 140);
  });
  cards.forEach(c => c.onclick = e => {
    if (e.target.closest('[data-eye]')) return;
    if (c.dataset.sel !== ui.wallet) { sc.style.scrollBehavior = 'smooth'; sc.scrollLeft = posOf(c); } else go('wallets');
  });
  r.querySelectorAll('[data-eye]').forEach(b => b.onclick = e => { e.stopPropagation(); toggleHide(); });
  r.querySelectorAll('[data-q]').forEach(el => el.onclick = () => el.dataset.q === 'add' ? txForm() : txForm(null, { type: el.dataset.q }));
  $('[data-tx=filter]', r).onclick = () => { ui.showFilters = true; go('transactions'); };
  $('[data-tx=search]', r).onclick = () => { ui.focusQ = true; go('transactions'); };
  $('[data-go]', r).onclick = () => go('transactions');
  $('[data-limit]', r).onclick = () => S.budgets.length ? go('budgets') : budgetForm();
  $('[data-goals]', r).onclick = () => S.goals.length ? go('goals') : goalForm();
  r.querySelectorAll('[data-g]').forEach(el => el.onclick = () => goalDetail(gById(el.dataset.g)));
};

views.transactions = () => {
  const list = filtered({ wallet: ui.fWallet, period: ui.ptype || 'all', cat: ui.fCat, type: ui.fType, q: ui.q });
  const { inc, exp } = sums(list);
  return `<div class="head"><div><h1>Transactions</h1><div class="sub">${list.length} shown · <span class="inc">${fmt(inc)}</span> in · <span class="exp">${fmt(exp)}</span> out</div></div><button class="btn primary" id="newTx">+ Add</button></div>
  <div class="searchrow"><div class="searchbox">${ic('search')}<input id="q" type="search" placeholder="Search note, category, label…" value="${esc(ui.q)}" autocomplete="off"></div>
    <button class="ibtn ${ui.showFilters ? 'on' : ''}" id="fbtn" aria-label="Filters" aria-expanded="${!!ui.showFilters}">${ic('filter')}${activeFilters() ? `<b class="fcount">${activeFilters()}</b>` : ''}</button></div>
  ${ui.showFilters ? `<div class="card fpanel"><div class="fgrid">
    <div><label>Wallet</label><select id="tW"><option value="all">All wallets</option>${opt(S.wallets.map(w => [w.id, w.name]), ui.fWallet)}</select></div>
    <div><label>Period</label><select id="tP">${opt([['', 'All time'], ...PERIODS.filter(p => p[0] !== 'all')], ui.ptype)}</select></div>
    <div><label>Type</label><select id="tT">${opt([['', 'All types'], ['expense', 'Expenses'], ['income', 'Income'], ['transfer', 'Transfers']], ui.fType)}</select></div>
    <div><label>Category</label><select id="tC"><option value="">All categories</option>${opt(S.categories.map(c => [c.id, c.name]), ui.fCat)}</select></div></div>
    <div style="text-align:right;margin-top:12px"><button class="pill white" id="fclear">Clear filters</button></div></div>` : ''}
  <div class="card">${txList(list)}</div>`;
};
const activeFilters = () => [ui.fWallet !== 'all', ui.ptype, ui.fType, ui.fCat].filter(Boolean).length;
views.transactions.after = r => {
  wireTx(r);
  $('#newTx', r).onclick = () => txForm();
  const q = $('#q', r);
  if (ui.focusQ) { ui.focusQ = false; q.focus(); } q.oninput = () => { ui.q = q.value; const pos = q.selectionStart; render(); const nq = $('#q'); nq.focus(); nq.setSelectionRange(pos, pos); };
  $('#fbtn', r).onclick = () => { ui.showFilters = !ui.showFilters; render(); };
  const clr = $('#fclear', r);
  if (clr) clr.onclick = () => { ui.fWallet = 'all'; ui.ptype = ''; ui.fType = ''; ui.fCat = ''; render(); };
  [['tW', 'fWallet'], ['tP', 'ptype'], ['tT', 'fType'], ['tC', 'fCat']].forEach(([id, k]) => { const el = $('#' + id, r); if (el) el.onchange = e => { ui[k] = e.target.value; render(); }; });
};

function budgetSpent(b) {
  const [s, e] = periodRange(b.period === 'week' ? 'week' : b.period === 'year' ? 'year' : 'month');
  return S.txs.filter(t => t.type === 'expense' && t.date >= s && t.date <= e && (!b.catIds.length || b.catIds.includes(t.catId)) && (!b.walletIds?.length || b.walletIds.includes(t.walletId))).reduce((a, t) => a + txMain(t), 0);
}
views.budgets = () => {
  const cards = S.budgets.map(b => {
    const spent = budgetSpent(b), pct = b.amount ? spent / b.amount * 100 : 0, left = b.amount - spent;
    const names = b.catIds.length ? b.catIds.map(id => cById(id)?.name).filter(Boolean).join(', ') : 'All expenses';
    return `<div class="card" style="cursor:pointer" data-b="${b.id}"><div class="row"><div><b>${esc(b.name)}</b><div class="sub" style="font-size:13px">${esc(names)} · ${b.period}</div></div><div style="text-align:right;flex:none"><b>${fmt(b.amount)}</b></div></div>
      <div class="strip ${pct > 100 ? 'over' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div>
      <div class="row" style="font-size:13px"><span class="${pct > 100 ? 'exp' : ''}">Spent ${fmt(spent)} (${pct.toFixed(0)}%)</span><span style="text-align:right" class="${left < 0 ? 'exp' : 'sub'}">${left >= 0 ? fmt(left) + ' left' : fmt(-left) + ' over'}</span></div></div>`;
  }).join('');
  return `<div class="head"><div><h1>Budgets</h1><div class="sub">Track spending limits by category</div></div><button class="btn primary" id="newB">+ New budget</button></div>
  <div class="grid g2">${cards || '<div class="card empty" style="grid-column:1/-1">No budgets yet. Create one to see progress here.</div>'}</div>`;
};
views.budgets.after = r => {
  $('#newB', r).onclick = () => budgetForm();
  r.querySelectorAll('[data-b]').forEach(el => el.onclick = () => budgetForm(S.budgets.find(b => b.id === el.dataset.b)));
};
function budgetForm(b = null) {
  const isNew = !b; b = b || { name: '', amount: '', period: 'month', catIds: [], walletIds: [] };
  const exp = S.categories.filter(c => c.type === 'expense');
  modal(isNew ? 'New budget' : 'Edit budget', `
    <label>Name</label><input name="name" required value="${esc(b.name)}" placeholder="e.g. Food">
    <div class="row"><div><label>Limit (${main()})</label><input name="amount" type="number" min="1" step="0.01" required value="${b.amount}"></div>
    <div><label>Period</label><select name="period">${opt([['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']], b.period)}</select></div></div>
    <label>Categories (none = all expenses)</label>
    <div>${exp.map(c => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" name="cat" value="${c.id}" style="width:auto" ${b.catIds.includes(c.id) ? 'checked' : ''}><span style="color:${c.color};display:grid">${ico(c.icon)}</span> ${esc(c.name)}</label>`).join('')}</div>
    <label>Wallets (none = all)</label>
    <div>${S.wallets.map(w => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" name="wal" value="${w.id}" style="width:auto" ${b.walletIds?.includes(w.id) ? 'checked' : ''}>${esc(w.name)}</label>`).join('')}</div>`,
    fd => { const rec = { id: b.id || uid(), name: fd.get('name').trim(), amount: +fd.get('amount'), period: fd.get('period'), catIds: fd.getAll('cat'), walletIds: fd.getAll('wal') }; if (isNew) S.budgets.push(rec); else S.budgets[S.budgets.findIndex(x => x.id === b.id)] = rec; save(); render(); },
    { del: isNew ? null : () => { S.budgets = S.budgets.filter(x => x.id !== b.id); save(); render(); } });
}

/* ---------- saving goals ---------- */
const GOAL_ICONS = ['umbrella-simple', 'house', 'car', 'laptop', 'graduation-cap', 'diamond', 'airplane-tilt', 'shield-check', 'gift', 'device-mobile', 'piggy-bank', 'target', 'baby', 'camera', 'heartbeat', 'bicycle', 'barbell', 'book-open', 'plant', 'star'];
const gById = id => S.goals.find(g => g.id === id);
const goalSaved = g => (g.contribs || []).reduce((a, c) => a + c.amount, 0);
/* Pausing: nothing is added while paused. Resuming skips what was missed and continues from the next upcoming date. */
function skipToToday(d, freq) { let guard = 0; while (d < today() && guard++ < 2000) d = nextDate(d, freq); return d; }
function togglePause(s) {
  if (s.paused) { s.paused = false; if (s.next < today()) delete s.base; delete s.undo; s.next = skipToToday(s.next, s.freq); toast('Resumed · next ' + parseD(s.next).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })); }
  else { s.paused = true; toast('Paused'); }
  save(); render();
}
/* Skip: drop only the next occurrence; the schedule carries on from the one after. */
const canUndo = s => !s.paused && s.undo && s.undo >= today();
/* Snooze: push the next occurrence back a few days, once. `base` remembers the original date so later occurrences keep their normal rhythm. */
const addDays = (d, n) => { const x = parseD(d); x.setDate(x.getDate() + n); return iso(x); };
const advance = s => { s.next = nextDate(s.base || s.next, s.freq); delete s.base; };
const snoozeOpts = s => s.paused ? [] : [[1, '1 day'], [3, '3 days'], [7, '1 week']].filter(([n]) => addDays(s.next, n) < nextDate(s.base || s.next, s.freq));
function snoozeFor(s, n) {
  s.undo = s.next; s.undoBase = s.base;
  s.base = s.base || s.next;
  s.next = addDays(s.next, n);
  toast('Snoozed · next ' + parseD(s.next).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  save(); render();
}
function snoozeSheet(s, title, done) {
  const r = sheet('Snooze · ' + title, `<div class="sub" style="margin-bottom:10px">Move the next occurrence back. Later ones stay on their usual dates.</div>${snoozeOpts(s).map(([n, l]) => `<button class="btn block" style="margin-bottom:8px" data-sn="${n}">${l} · ${parseD(addDays(s.next, n)).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</button>`).join('')}`);
  r.querySelectorAll('[data-sn]').forEach(b => b.onclick = () => { snoozeFor(s, +b.dataset.sn); done(); });
}
function undoSkip(s) {
  if (!canUndo(s)) return;
  s.next = s.undo; s.base = s.undoBase; if (s.base === undefined) delete s.base; delete s.undo; delete s.undoBase;
  toast('Skip undone · next ' + parseD(s.next).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  save(); render();
}
function skipNext(s) {
  s.undo = s.next; s.undoBase = s.base;
  advance(s);
  toast('Skipped · next ' + parseD(s.next).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  save(); render();
}
/* Describes a goal's automatic schedule, e.g. "$200/month · next Jan 1 · on track". */
function autoInfo(g) {
  const a = g.auto; if (!a) return null;
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[a.freq] || a.freq;
  if (a.paused) return `${fmt(a.amount)}/${unit} · paused`;
  let txt = `${fmt(a.amount)}/${unit} · next ${parseD(a.next).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${a.base ? ' (snoozed)' : ''}`;
  const saved = goalSaved(g);
  if (g.deadline && saved < g.target) {
    let n = 0, d = a.next, guard = 0;
    while (d <= g.deadline && guard++ < 2000) { n++; d = nextDate(d, a.freq); }
    const proj = saved + n * a.amount;
    txt += proj >= g.target ? ' · on track' : ` · ${fmt(g.target - proj)} short by the deadline`;
  }
  return txt;
}
function goalInfo(g) {
  const saved = goalSaved(g), left = Math.max(0, g.target - saved), pct = g.target ? saved / g.target * 100 : 0;
  let note;
  if (left <= 0) note = 'Goal reached 🎉';
  else if (g.deadline) {
    const days = Math.ceil((parseD(g.deadline) - parseD(today())) / 864e5), when = parseD(g.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    if (days < 0) note = `Deadline passed ${-days} day${days === -1 ? '' : 's'} ago · ${fmt(left)} to go`;
    else note = `${fmt(left / Math.max(1, Math.ceil(days / 30.44)))}/month to finish by ${when} (${days} day${days === 1 ? '' : 's'} left)`;
  } else note = `${fmt(left)} to go`;
  return { saved, left, pct, note, auto: autoInfo(g) };
}
const goalBar = (g, pct) => `<div class="strip"><i style="width:${Math.min(100, pct)}%;background:${pct >= 100 ? 'var(--income)' : g.color}"></i></div>`;
function goalCard(g) {
  const i = goalInfo(g);
  return `<div class="card" data-g="${g.id}" style="cursor:pointer"><div class="row" style="gap:12px"><div class="dot" style="background:${g.color}22;color:${g.color};flex:none">${ico(g.icon)}</div><div style="min-width:0"><b>${esc(g.name)}</b><div class="sub" style="font-size:12px">${esc(i.note)}</div>${i.auto ? `<div class="sub" style="font-size:12px;display:flex;gap:4px;align-items:center;margin-top:2px">${ic('repeat')} ${esc(i.auto)}</div>` : ''}</div><b style="flex:none;text-align:right">${i.pct.toFixed(0)}%</b></div>${goalBar(g, i.pct)}<div class="row" style="font-size:13px"><span>${fmt(i.saved)}</span><span class="sub" style="text-align:right">of ${fmt(g.target)}</span></div></div>`;
}
function goalsCard() {
  const open = S.goals.filter(g => goalInfo(g).pct < 100), show = (open.length ? open : S.goals).slice(0, 3);
  return `<div class="card"><div class="sec" style="margin-top:0"><h2>Saving goals</h2><button class="pill" data-goals="1">${S.goals.length ? 'See all' : '+ New goal'}</button></div>${show.length ? show.map(g => { const i = goalInfo(g); return `<div data-g="${g.id}" style="cursor:pointer;padding:6px 0"><div class="row"><b style="display:flex;align-items:center;gap:8px"><span style="color:${g.color};display:grid">${ico(g.icon)}</span>${esc(g.name)}</b><span class="sub" style="text-align:right">${i.pct.toFixed(0)}%</span></div>${goalBar(g, i.pct)}<div class="sub" style="font-size:12px">${fmt(i.saved)} of ${fmt(g.target)}</div></div>`; }).join('') : '<div class="sub">Set a savings target and watch your progress here.</div>'}</div>`;
}
function savCat(type) {
  const name = type === 'expense' ? 'Savings' : 'Savings withdrawal';
  let c = S.categories.find(x => x.name === name && x.type === type);
  if (!c) { c = { id: uid(), name, type, icon: 'piggy-bank', color: COLORS[1] }; S.categories.push(c); }
  return c.id;
}
/* Adds any automatic goal contributions that fell due; never goes past the target. */
function runGoalAuto() {
  let n = 0;
  for (const g of S.goals) {
    const a = g.auto; if (!a || a.paused) continue;
    let guard = 0;
    while (g.auto && a.next <= today() && guard++ < 500) {
      delete a.undo; delete a.undoBase;
      const left = g.target - goalSaved(g);
      if (left <= 0.005) { g.auto = null; break; }
      const amount = Math.round(Math.min(a.amount, left) * 100) / 100, w = g.walletId && wById(g.walletId);
      const c = { id: uid(), date: a.next, amount, note: 'Auto-save', auto: true };
      if (w && a.mv) {
        const t = { id: uid(), type: 'expense', walletId: w.id, catId: savCat('expense'), amount: Math.round(convert(amount, main(), w.currency) * 100) / 100, date: c.date, note: g.name + ' – Auto-save', labels: ['saving'] };
        S.txs.push(t); c.txId = t.id;
      }
      (g.contribs ||= []).push(c); n++;
      advance(a);
      if (g.target - goalSaved(g) <= 0.005) g.auto = null;
    }
  }
  if (n) { save(); setTimeout(() => toast(`${n} goal contribution${n > 1 ? 's' : ''} added`), 2600); }
}
views.goals = () => {
  const ts = S.goals.reduce((a, g) => a + goalSaved(g), 0), tt = S.goals.reduce((a, g) => a + g.target, 0);
  return `<div class="head"><div><h1>Saving goals</h1><div class="sub">Set targets and track your progress</div></div><button class="btn primary" id="newG">+ New goal</button></div>
  ${S.goals.length ? `<div class="card"><div class="sub">Total saved</div><div class="bigval">${fmt(ts)}</div><div class="strip"><i style="width:${tt ? Math.min(100, ts / tt * 100) : 0}%"></i></div><div class="sub" style="font-size:12px">of ${fmt(tt)} across ${S.goals.length} goal${S.goals.length > 1 ? 's' : ''}</div></div>` : ''}
  <div class="grid g2">${S.goals.map(goalCard).join('') || '<div class="card empty" style="grid-column:1/-1">No goals yet. Create one, like “Holiday fund”.</div>'}</div>`;
};
views.goals.after = r => {
  $('#newG', r).onclick = () => goalForm();
  r.querySelectorAll('[data-g]').forEach(el => el.onclick = () => goalDetail(gById(el.dataset.g)));
};
function goalDetail(g) {
  if (!g) return;
  const i = goalInfo(g), hist = [...(g.contribs || [])].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const r = sheet(`<span style="color:${g.color}">${ico(g.icon)}</span> ${esc(g.name)}`, `<div class="bigval">${fmt(i.saved)}</div><div class="sub">of ${fmt(g.target)} · ${i.pct.toFixed(0)}%</div>${goalBar(g, i.pct)}<div class="sub" style="font-size:13px">${esc(i.note)}</div>
    ${i.auto ? `<div class="list-row" style="margin-top:10px;border:1px solid var(--line);border-radius:16px;padding:10px 12px"><span style="font-size:20px;display:grid">${ic('repeat')}</span><div class="grow"><b style="font-weight:500">${g.auto.paused ? 'Auto-saving paused' : 'Auto-saving'}</b><div class="sub" style="font-size:12px">${esc(i.auto)}</div></div><span class="acts">${g.auto.paused ? '' : canUndo(g.auto) ? '<button class="btn sm" id="gUndo">Undo skip</button>' : '<button class="btn sm" id="gSkip">Skip next</button>'}${snoozeOpts(g.auto).length ? '<button class="btn sm" id="gSnooze">Snooze</button>' : ''}<button class="btn sm" id="gPause">${g.auto.paused ? 'Resume' : 'Pause'}</button><button class="btn sm danger" id="gStop">Stop</button></span></div>` : ''}
    <div class="row" style="margin:14px 0"><button class="btn primary" id="gAdd">Add money</button><button class="btn" id="gWd">Withdraw</button><button class="btn" id="gEd">Edit</button></div>
    <h2 style="font-size:14px">History</h2>${hist.length ? hist.map(c => `<div class="list-row"><div class="grow"><b class="${c.amount >= 0 ? 'inc' : 'exp'}">${c.amount >= 0 ? '+' : '−'}${fmt(Math.abs(c.amount))}</b><div class="sub" style="font-size:12px">${c.date}${c.note ? ' · ' + esc(c.note) : ''}${c.auto ? ' · auto' : ''}${c.txId ? ' · wallet' : ''}</div></div><button class="btn sm danger" data-rm="${c.id}">Remove</button></div>`).join('') : '<div class="sub">Nothing yet. Add your first contribution.</div>'}`);
  $('#gAdd', r).onclick = () => contribForm(g, 1);
  $('#gWd', r).onclick = () => contribForm(g, -1);
  $('#gEd', r).onclick = () => goalForm(g);
  const pz = $('#gPause', r);
  if (pz) pz.onclick = () => { togglePause(g.auto); goalDetail(g); };
  const sz = $('#gSnooze', r);
  if (sz) sz.onclick = () => snoozeSheet(g.auto, g.name, () => goalDetail(g));
  const un = $('#gUndo', r);
  if (un) un.onclick = () => { undoSkip(g.auto); goalDetail(g); };
  const sk = $('#gSkip', r);
  if (sk) sk.onclick = () => { skipNext(g.auto); goalDetail(g); };
  const stop = $('#gStop', r);
  if (stop) stop.onclick = () => { if (!confirm('Stop automatic saving for this goal? Past contributions stay.')) return; g.auto = null; save(); render(); goalDetail(g); };
  r.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    if (!confirm('Remove this entry (and its wallet transaction, if any)?')) return;
    const c = g.contribs.find(x => x.id === b.dataset.rm);
    if (c?.txId) S.txs = S.txs.filter(t => t.id !== c.txId);
    g.contribs = g.contribs.filter(x => x.id !== b.dataset.rm); save(); render(); goalDetail(g);
  });
}
function contribForm(g, sign) {
  const w = g.walletId && wById(g.walletId), saved = goalSaved(g);
  modal(`${sign > 0 ? 'Add to' : 'Withdraw from'} ${esc(g.name)}`,
    `<label>Amount (${main()})</label><input name="amount" type="number" step="0.01" min="0.01" ${sign < 0 ? `max="${saved}"` : ''} required>
    <label>Date</label><input name="date" type="date" required value="${today()}">
    <label>Note</label><input name="note" placeholder="Optional">
    ${sign > 0 ? `<label>Repeat</label><select name="repeat">${opt([['', 'Does not repeat'], ['weekly', 'Every week'], ['monthly', 'Every month'], ['yearly', 'Every year']], '')}</select>${g.auto ? `<div class="sub" style="font-size:12px;margin-top:4px">Choosing a repeat replaces the current ${esc(g.auto.freq)} schedule.</div>` : ''}` : ''}
    ${w ? `<label style="display:flex;gap:8px;align-items:center;color:var(--text)"><input type="checkbox" name="mv" checked> ${sign > 0 ? 'Take from' : 'Return to'} ${esc(w.name)}</label><div class="sub" style="font-size:12px">Recorded in that wallet as a ${sign > 0 ? '“Savings” expense' : '“Savings withdrawal” income'}.${sign > 0 ? ' Repeating deposits follow the same setting.' : ''}</div>` : ''}`,
    fd => {
      const amount = +fd.get('amount');
      if (!(amount > 0)) return false;
      if (sign < 0 && amount > saved + 1e-9) { toast('Only ' + fmt(saved) + ' saved so far'); return false; }
      const c = { id: uid(), date: fd.get('date'), amount: sign * amount, note: fd.get('note').trim() };
      if (w && fd.get('mv')) {
        const type = sign > 0 ? 'expense' : 'income';
        const t = { id: uid(), type, walletId: w.id, catId: savCat(type), amount: Math.round(convert(amount, main(), w.currency) * 100) / 100, date: c.date, note: g.name + (c.note ? ' – ' + c.note : ''), labels: ['saving'] };
        S.txs.push(t); c.txId = t.id;
      }
      (g.contribs ||= []).push(c);
      const rep = sign > 0 ? fd.get('repeat') : '';
      if (rep) g.auto = { amount, freq: rep, next: nextDate(c.date, rep), mv: !!(w && fd.get('mv')) };
      save(); render(); toast(rep ? `Money added · repeating ${rep}` : sign > 0 ? 'Money added' : 'Withdrawn');
      setTimeout(() => goalDetail(g), 0);
    }, { saveLabel: sign > 0 ? 'Add' : 'Withdraw' });
}
function goalForm(g = null) {
  const isNew = !g; g = g || { name: '', target: '', deadline: '', icon: GOAL_ICONS[0], color: COLORS[1], walletId: '', contribs: [] };
  modal(isNew ? 'New saving goal' : 'Edit goal', `
    <label>Name</label><input name="name" required value="${esc(g.name)}" placeholder="e.g. Holiday fund">
    <div class="row"><div><label>Target (${main()})</label><input name="target" type="number" min="1" step="0.01" required value="${g.target}"></div>
    <div><label>Deadline (optional)</label><input name="deadline" type="date" value="${g.deadline || ''}"></div></div>
    <label>Linked wallet (optional)</label><select name="walletId">${opt([['', 'None – track separately'], ...S.wallets.map(w => [w.id, w.name])], g.walletId || '')}</select>
    <label>Color</label>${picker('color', COLORS, g.color, 'colors')}<label>Icon</label>${picker('icon', GOAL_ICONS, g.icon, 'icons')}`,
    fd => {
      const rec = { ...g, id: g.id || uid(), name: fd.get('name').trim(), target: +fd.get('target'), deadline: fd.get('deadline'), walletId: fd.get('walletId'), color: fd.get('color'), icon: fd.get('icon'), contribs: g.contribs || [] };
      if (isNew) S.goals.push(rec); else S.goals[S.goals.findIndex(x => x.id === g.id)] = rec;
      save(); render();
      if (!isNew) setTimeout(() => goalDetail(rec), 0);
    },
    { del: isNew ? null : () => { S.goals = S.goals.filter(x => x.id !== g.id); save(); render(); }, setup: wirePickers });
}

views.wallets = () => {
  const ws = S.wallets, cur = wById(ui.wSel) || ws[0];
  ui.wSel = cur.id;
  const total = ws.reduce((a, x) => a + toMain(walletBalance(x), x.currency), 0);
  const behind = ws.filter(x => x.id !== cur.id).slice(0, 3).reverse(), nb = behind.length, step = 22;
  const back = behind.map((x, k) => `<div class="wglass behind" data-pick-w="${x.id}" style="--wc:${x.color};top:${k * step}px;left:${(nb - k) * 9}px;right:${(nb - k) * 9}px;opacity:${(0.5 + 0.15 * k).toFixed(2)};z-index:${k}"><div class="wg-top"><span class="wg-name"><span class="wg-ico">${ico(x.icon)}</span>${esc(x.name)}</span><span class="wg-cur">${x.currency}</span></div></div>`).join('');
  return `<div class="head"><div><h1>Wallets</h1><div class="sub">Total ${hideOn() ? '••••••' : fmt(total)}</div></div><button class="pill white" id="newW">New wallet</button></div>
  <div class="stack" style="padding-top:${nb * step}px">${back}${walletCard(cur, 'month', 'front')}</div>
  <div class="wactions"><button class="circbtn" id="wEdit"><span>${ic('edit')}</span>Edit wallet</button><button class="circbtn" id="wAct"><span>${ic('list')}</span>Activity</button><button class="circbtn" id="wEye"><span>${ic(hideOn() ? 'eyeOff' : 'eye')}</span>${hideOn() ? 'Show' : 'Hide'} balance</button></div>
  <button class="btn primary block" id="wAdd">Add transaction</button><button class="btn white block" id="wXfer">Transfer money</button>`;
};
views.wallets.after = r => {
  const cur = wById(ui.wSel);
  $('#newW', r).onclick = () => walletForm();
  r.querySelectorAll('[data-pick-w]').forEach(el => el.onclick = () => { ui.wSel = el.dataset.pickW; render(); });
  $('#wEdit', r).onclick = () => walletForm(cur);
  $('#wAct', r).onclick = () => { ui.fWallet = cur.id; go('transactions'); };
  $('#wEye', r).onclick = toggleHide;
  $('#wAdd', r).onclick = () => txForm(null, { walletId: cur.id });
  $('#wXfer', r).onclick = () => txForm(null, { type: 'transfer', walletId: cur.id });
  r.querySelectorAll('[data-eye]').forEach(b => b.onclick = e => { e.stopPropagation(); toggleHide(); });
  r.querySelector('.wglass.front').onclick = e => { if (!e.target.closest('[data-eye]')) walletForm(cur); };
};

function walletForm(w = null) {
  const isNew = !w; w = w || { name: '', currency: main(), start: 0, color: COLORS[S.wallets.length % COLORS.length], icon: 'wallet' };
  modal(isNew ? 'New wallet' : 'Edit wallet', `
    <label>Name</label><input name="name" required value="${esc(w.name)}">
    <div class="row"><div><label>Currency</label><select name="currency">${opt(CURRENCIES.map(c => [c, c]), w.currency)}</select></div>
    <div><label>Starting balance</label><input name="start" type="number" step="0.01" value="${w.start}"></div></div>
    <label>Color</label>${picker('color', COLORS, w.color, 'colors')}
    <label>Icon</label>${picker('icon', ['wallet', 'money', 'bank', 'credit-card', 'piggy-bank', 'coins', 'chart-line-up', 'house', 'briefcase', 'handbag', 'diamond', 'globe'], w.icon, 'icons')}`,
    fd => { const rec = { id: w.id || uid(), name: fd.get('name').trim(), currency: fd.get('currency'), start: +fd.get('start') || 0, color: fd.get('color'), icon: fd.get('icon') }; if (isNew) S.wallets.push(rec); else S.wallets[S.wallets.findIndex(x => x.id === w.id)] = rec; save(); render(); },
    { del: isNew ? null : () => { if (S.wallets.length === 1) return toast('Keep at least one wallet'); S.wallets = S.wallets.filter(x => x.id !== w.id); S.txs = S.txs.filter(t => t.walletId !== w.id && t.toWalletId !== w.id); S.recurring = S.recurring.filter(r => r.walletId !== w.id); S.goals.forEach(g => { if (g.walletId === w.id) g.walletId = ''; }); if (ui.wallet === w.id) ui.wallet = 'all'; save(); render(); }, setup: wirePickers });
}

views.categories = () => {
  const block = type => `<div class="card"><div class="head" style="margin-bottom:6px"><h2 style="margin:0">${type === 'expense' ? 'Expense' : 'Income'} categories</h2><button class="btn sm" data-new="${type}">+ Add</button></div>${S.categories.filter(c => c.type === type).map(c => `<div class="list-row" data-c="${c.id}" style="cursor:pointer"><div class="dot" style="background:${c.color}22;color:${c.color}">${ico(c.icon)}</div><div class="grow">${esc(c.name)}</div></div>`).join('')}</div>`;
  return `<div class="head"><div><h1>Categories</h1></div></div><div class="grid g2">${block('expense')}${block('income')}</div>`;
};
views.categories.after = r => {
  r.querySelectorAll('[data-new]').forEach(b => b.onclick = () => catForm(null, b.dataset.new));
  r.querySelectorAll('[data-c]').forEach(el => el.onclick = () => catForm(cById(el.dataset.c)));
};
function catForm(c = null, type = 'expense') {
  const isNew = !c; c = c || { name: '', type, icon: ICONS[0], color: COLORS[1] };
  modal(isNew ? `New ${c.type} category` : 'Edit category', `<label>Name</label><input name="name" required value="${esc(c.name)}"><label>Color</label>${picker('color', COLORS, c.color, 'colors')}<label>Icon</label>${picker('icon', ICONS, c.icon, 'icons')}`,
    fd => { const rec = { ...c, id: c.id || uid(), name: fd.get('name').trim(), color: fd.get('color'), icon: fd.get('icon') }; if (isNew) S.categories.push(rec); else S.categories[S.categories.findIndex(x => x.id === c.id)] = rec; save(); render(); },
    { del: isNew ? null : () => { const n = S.txs.filter(t => t.catId === c.id).length; if (n && !confirm(`${n} transaction(s) use this category and will become uncategorized. Continue?`)) return; S.categories = S.categories.filter(x => x.id !== c.id); S.budgets.forEach(b => b.catIds = b.catIds.filter(i => i !== c.id)); save(); render(); }, setup: wirePickers });
}

views.recurring = () => `<div class="head"><div><h1>Recurring</h1><div class="sub">Added automatically when they fall due (when you open the app). Pause one to skip it until you resume.</div></div></div>
  <div class="card">${S.recurring.length ? S.recurring.map(r => { const c = cById(r.catId), w = wById(r.walletId); return `<div class="list-row"><div class="dot" style="background:${c ? c.color + '22' : 'var(--soft)'};color:${c ? c.color : 'var(--muted)'}">${ico(c ? c.icon : 'tag')}</div><div class="grow"><b>${esc(c?.name || 'Uncategorized')}</b>${r.paused ? '<span class="chip">Paused</span>' : ''}<div class="sub" style="font-size:13px">${esc(w?.name || '?')} · ${r.freq} · ${r.paused ? 'paused' : 'next ' + r.next}${r.note ? ' · ' + esc(r.note) : ''}</div></div><div class="amt ${r.type === 'income' ? 'inc' : 'exp'}" style="font-weight:700">${r.type === 'income' ? '+' : '−'}${fmt(r.amount, w?.currency)}</div><span class="acts">${r.paused ? '' : canUndo(r) ? `<button class="btn sm" data-unskip="${r.id}">Undo skip</button>` : `<button class="btn sm" data-skip="${r.id}">Skip</button>`}${snoozeOpts(r).length ? `<button class="btn sm" data-snz="${r.id}">Snooze</button>` : ''}<button class="btn sm" data-pause="${r.id}">${r.paused ? 'Resume' : 'Pause'}</button><button class="btn sm danger" data-del="${r.id}">Stop</button></span></div>`; }).join('') : '<div class="empty">None yet. When adding a transaction, choose “Repeat”.</div>'}</div>
  ${S.goals.some(g => g.auto) ? `<div class="sec"><h2>Saving goals</h2></div><div class="card">${S.goals.filter(g => g.auto).map(g => `<div class="list-row"><div class="dot" style="background:${g.color}22;color:${g.color}">${ico(g.icon)}</div><div class="grow"><b>${esc(g.name)}</b>${g.auto.paused ? '<span class="chip">Paused</span>' : ''}<div class="sub" style="font-size:13px">${g.auto.freq} · ${g.auto.paused ? 'paused' : 'next ' + g.auto.next}${g.walletId && g.auto.mv ? ' · from ' + esc(wById(g.walletId)?.name || 'wallet') : ''}</div></div><div class="amt" style="font-weight:700">+${fmt(g.auto.amount)}</div><span class="acts">${g.auto.paused ? '' : canUndo(g.auto) ? `<button class="btn sm" data-unskipg="${g.id}">Undo skip</button>` : `<button class="btn sm" data-skipg="${g.id}">Skip</button>`}${snoozeOpts(g.auto).length ? `<button class="btn sm" data-snzg="${g.id}">Snooze</button>` : ''}<button class="btn sm" data-pauseg="${g.id}">${g.auto.paused ? 'Resume' : 'Pause'}</button><button class="btn sm danger" data-stopg="${g.id}">Stop</button></span></div>`).join('')}</div>` : ''}`;
views.recurring.after = r => {
  r.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { S.recurring = S.recurring.filter(x => x.id !== b.dataset.del); save(); render(); });
  r.querySelectorAll('[data-pause]').forEach(b => b.onclick = () => { const x = S.recurring.find(y => y.id === b.dataset.pause); if (x) togglePause(x); });
  r.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => { const x = S.recurring.find(y => y.id === b.dataset.skip); if (x) skipNext(x); });
  r.querySelectorAll('[data-snz]').forEach(b => b.onclick = () => { const x = S.recurring.find(y => y.id === b.dataset.snz); if (x) snoozeSheet(x, cById(x.catId)?.name || 'Recurring', () => { $('#modalRoot').innerHTML = ''; }); });
  r.querySelectorAll('[data-snzg]').forEach(b => b.onclick = () => { const g = gById(b.dataset.snzg); if (g?.auto) snoozeSheet(g.auto, g.name, () => { $('#modalRoot').innerHTML = ''; }); });
  r.querySelectorAll('[data-unskip]').forEach(b => b.onclick = () => { const x = S.recurring.find(y => y.id === b.dataset.unskip); if (x) undoSkip(x); });
  r.querySelectorAll('[data-unskipg]').forEach(b => b.onclick = () => { const g = gById(b.dataset.unskipg); if (g?.auto) undoSkip(g.auto); });
  r.querySelectorAll('[data-skipg]').forEach(b => b.onclick = () => { const g = gById(b.dataset.skipg); if (g?.auto) skipNext(g.auto); });
  r.querySelectorAll('[data-pauseg]').forEach(b => b.onclick = () => { const g = gById(b.dataset.pauseg); if (g?.auto) togglePause(g.auto); });
  r.querySelectorAll('[data-stopg]').forEach(b => b.onclick = () => { const g = gById(b.dataset.stopg); if (g) g.auto = null; save(); render(); });
};

/* ---------- analytics ---------- */
const RPT = {};
const WK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const axisLabels = (p, s) => p === 'week' ? s.map((x, i) => WK[i]) : s.map(x => x.label);
const argMax = a => a.reduce((b, v, i) => v > a[b] ? i : b, 0);

function hatchBars(vals, labels, sel, w = 520, h = 140) {
  const n = vals.length; if (!n) return '<div class="empty">No data</div>';
  const max = Math.max(...vals, 1), bw = w / n, bwid = Math.max(3, Math.min(24, bw * .6)), top = 40, base = top + h, every = n <= 8 ? 1 : Math.ceil(n / 7);
  let s = `<svg viewBox="0 0 ${w} ${base + 24}" width="100%" style="display:block"><defs><pattern id="hp" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="1.4" height="4" fill="var(--hatch)"/></pattern></defs>`;
  vals.forEach((v, i) => {
    const bh = Math.max(6, v / max * h), x = i * bw + (bw - bwid) / 2;
    s += `<rect x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${bwid.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${i === sel ? 'var(--ink)' : 'url(#hp)'}"/>`;
    if (i % every === 0 || i === sel) s += `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${base + 16}" text-anchor="middle" font-size="11" fill="${i === sel ? 'var(--text)' : 'var(--muted)'}" font-weight="${i === sel ? 600 : 400}">${esc(labels[i])}</text>`;
  });
  if (sel >= 0 && sel < n) {
    const label = fmt(vals[sel]), bwb = Math.max(64, label.length * 8 + 18), cx = sel * bw + bw / 2, bx = Math.min(Math.max(cx - bwb / 2, 0), w - bwb), by = Math.max(0, base - Math.max(6, vals[sel] / max * h) - 38);
    s += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bwb}" height="28" rx="14" fill="var(--ink)"/><text x="${(bx + bwb / 2).toFixed(1)}" y="${(by + 18).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink-fg)">${esc(label)}</text>`;
  }
  return s + '</svg>';
}
function bez(pts) {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
function waveChart(exp, inc, labels, sel, w = 520, h = 130) {
  const n = exp.length; if (n < 2) return '<div class="empty">Not enough data yet</div>';
  const max = Math.max(...exp, ...inc, 1), top = 40, base = top + h, every = n <= 8 ? 1 : Math.ceil(n / 7);
  const P = arr => arr.map((v, i) => [i / (n - 1) * w, base - 6 - v / max * (h - 12)]);
  const pe = P(exp), pi = P(inc), [mx, my] = pe[sel] || pe[0];
  let s = `<svg viewBox="0 0 ${w} ${base + 24}" width="100%" style="display:block"><path d="${bez(pi)}" fill="none" stroke="var(--muted)" stroke-width="1.4" opacity=".8"/><path d="${bez(pe)}" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>`;
  labels.forEach((l, i) => { if (i % every === 0) s += `<text x="${(i / (n - 1) * w).toFixed(1)}" y="${base + 16}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="11" fill="var(--muted)">${esc(l)}</text>`; });
  const label = fmt(exp[sel] || 0), bwb = Math.max(64, label.length * 8 + 18), bx = Math.min(Math.max(mx - bwb / 2, 0), w - bwb), by = Math.max(0, my - 44);
  s += `<line x1="${mx.toFixed(1)}" x2="${mx.toFixed(1)}" y1="${(by + 28).toFixed(1)}" y2="${base}" stroke="var(--ink)" stroke-width="1.2"/><circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.5" fill="var(--ink)" stroke="#fff" stroke-width="2"/>`;
  s += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bwb}" height="28" rx="14" fill="var(--ink)"/><text x="${(bx + bwb / 2).toFixed(1)}" y="${(by + 18).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink-fg)">${esc(label)}</text>`;
  return s + '</svg>';
}
function bindChart(box, n, mode, sel, draw) {
  let last = sel;
  const h = e => {
    const svg = box.querySelector('svg'); if (!svg || n < 1) return;
    const rc = svg.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width;
    const i = Math.max(0, Math.min(n - 1, mode === 'bar' ? Math.floor(x * n) : Math.round(x * (n - 1))));
    if (i !== last) { last = i; box.innerHTML = draw(i); }
  };
  box.addEventListener('pointermove', h); box.addEventListener('pointerdown', h);
}

views.reports = () => {
  const w = ui.wallet, pI = ui.pInc, pE = ui.pExp, per = (id, v) => `<select class="pill" id="${id}">${opt(PERIODS, v)}</select>`;
  const sI = buildSeries(pI, w), sE = buildSeries(pE, w);
  RPT.inc = { vals: sI.map(x => x.a), labels: axisLabels(pI, sI) };
  RPT.exp = { exp: sE.map(x => x.b), inc: sE.map(x => x.a), labels: axisLabels(pE, sE) };
  RPT.incSel = argMax(RPT.inc.vals); RPT.expSel = argMax(RPT.exp.exp);
  const [a1, b1] = periodRange(pI), [a2, b2] = periodRange(pE);
  const cI = sums(listIn(a1, b1, w)), r1 = prevRange(pI), vI = r1 ? sums(listIn(r1[0], r1[1], w)) : null;
  const listE = listIn(a2, b2, w), cE = sums(listE), r2 = prevRange(pE), vE = r2 ? sums(listIn(r2[0], r2[1], w)) : null;
  const cats = catData(cE.byCat).slice(0, 6);
  const net = cE.inc - cE.exp, rate = cE.inc > 0 ? net / cE.inc : (cE.exp > 0 ? -1 : 0);
  const score = Math.max(0, Math.min(100, Math.round(rate / 0.4 * 100)));
  const grade = s => s >= 80 ? 'Excellent' : s >= 60 ? 'Good' : s >= 35 ? 'Fair' : 'Poor';
  const incG = cE.inc > 0 ? (vE && vE.inc > cE.inc ? 'Good' : 'Excellent') : 'None';
  const expG = cE.inc > 0 ? (cE.exp <= cE.inc * .5 ? 'Excellent' : cE.exp <= cE.inc * .8 ? 'Good' : cE.exp <= cE.inc ? 'Fair' : 'Poor') : (cE.exp ? 'Poor' : 'None');
  const gauge = `<svg class="gauge" viewBox="0 0 200 118"><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="var(--soft)" stroke-width="18" stroke-linecap="round" pathLength="100"/><path d="M20 100A80 80 0 0 1 180 100" fill="none" stroke="var(--ink)" stroke-width="18" stroke-linecap="round" pathLength="100" stroke-dasharray="${score} 100" ${score ? '' : 'stroke-opacity="0"'}/><text x="100" y="74" text-anchor="middle" font-size="12" fill="var(--muted)">${grade(score)}</text><text x="100" y="98" text-anchor="middle" font-size="24" font-weight="500" fill="var(--text)">${score}/100</text></svg>`;
  const bc = {}; listE.filter(t => t.type === ui.rType).forEach(t => bc[t.catId] = (bc[t.catId] || 0) + txMain(t));
  const cd = catData(bc);
  const ws = w === 'all' ? S.wallets : S.wallets.filter(x => x.id === w);
  let bal = ws.reduce((s, x) => s + toMain(+x.start || 0, x.currency), 0);
  const byDay = {};
  for (const t of S.txs) {
    let d = 0; const f = wById(t.walletId), g = wById(t.toWalletId);
    if (t.type === 'income' && ws.includes(f)) d = txMain(t);
    else if (t.type === 'expense' && ws.includes(f)) d = -txMain(t);
    else if (t.type === 'transfer') { if (ws.includes(f)) d -= toMain(t.amount, f.currency); if (ws.includes(g)) d += toMain(t.toAmount, g.currency); }
    if (d) byDay[t.date] = (byDay[t.date] || 0) + d;
  }
  const pts = Object.keys(byDay).sort().map(k => ({ v: bal += byDay[k] }));
  const lab = {}; listE.filter(t => t.type === 'expense').forEach(t => (t.labels || []).forEach(l => lab[l] = (lab[l] || 0) + txMain(t)));
  const labs = Object.entries(lab).sort((x, y) => y[1] - x[1]);
  const pname = (PERIODS.find(x => x[0] === pE) || [])[1];
  return `<div class="head"><h1>Analytics</h1><select class="pill" id="fWallet"><option value="all">All wallets</option>${opt(S.wallets.map(x => [x.id, x.name]), ui.wallet)}</select></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2 class="lt">My Income</h2>${per('pInc', pI)}</div>
    <div class="bignum">${fmtH(cI.inc)}</div>${chg(cI.inc, vI?.inc, true, pI)}
    <div class="chartbox" id="incChart">${hatchBars(RPT.inc.vals, RPT.inc.labels, RPT.incSel)}</div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2 class="lt">My Expenses</h2>${per('pExp', pE)}</div>
    <div class="bignum">−${fmtH(cE.exp)}</div>${chg(cE.exp, vE?.exp, false, pE)}
    <div class="chartbox" id="expChart">${waveChart(RPT.exp.exp, RPT.exp.inc, RPT.exp.labels, RPT.expSel)}</div>
    <div class="sub" style="font-size:12px;margin-top:6px"><b style="color:var(--text)">━</b> Expenses &nbsp; <span>━</span> Income</div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2>Top categories</h2><span class="sub" style="font-size:12px">${esc(pname || '')}</span></div>
    ${cats.length ? cats.map(c => `<div class="list-row"><div class="dot" style="color:${c.color}">${ico(c.icon)}</div><div class="grow">${esc(c.label)}</div><b style="font-weight:500">${fmtH(c.value)}</b></div>`).join('') : '<div class="empty">No expenses in this period.</div>'}</div>
  <div class="card"><div class="sec" style="margin-top:0"><h2>Cash flow health</h2><span class="sub" style="font-size:12px">${esc(pname || '')}</span></div>${gauge}
    <div class="mini3"><div><span class="ico">${ic('in')}</span>Income<b>${incG}</b></div><div><span class="ico">${ic('out')}</span>Expenses<b>${expG}</b></div><div><span class="ico">${ic('wallet')}</span>Savings<b>${grade(score)}</b></div></div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2>By category</h2><div class="seg"><button data-rt="expense" class="${ui.rType === 'expense' ? 'on' : ''}">Expenses</button><button data-rt="income" class="${ui.rType === 'income' ? 'on' : ''}">Income</button></div></div><div class="chartwrap">${donut(cd)}<div style="flex:1;min-width:200px">${legend(cd)}</div></div></div>
  <div class="card"><h2>Balance over time</h2>${line(pts)}</div>
  <div class="card"><h2>Top labels (expenses)</h2>${labs.length ? `<table>${labs.map(([l, v]) => `<tr><td>#${esc(l)}</td><td style="text-align:right">${fmt(v)}</td></tr>`).join('')}</table>` : '<div class="empty">Add labels to transactions to see them here.</div>'}</div>`;
};
views.reports.after = r => {
  r.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { ui.rType = b.dataset.rt; render(); });
  $('#pInc', r).onchange = e => { ui.pInc = e.target.value; render(); };
  $('#pExp', r).onchange = e => { ui.pExp = e.target.value; render(); };
  bindChart($('#incChart', r), RPT.inc.vals.length, 'bar', RPT.incSel, i => hatchBars(RPT.inc.vals, RPT.inc.labels, i));
  bindChart($('#expChart', r), RPT.exp.exp.length, 'line', RPT.expSel, i => waveChart(RPT.exp.exp, RPT.exp.inc, RPT.exp.labels, i));
};

views.settings = () => {
  const used = [...new Set(S.wallets.map(w => w.currency))].filter(c => c !== main());
  return `<div class="head"><div><h1>Settings</h1></div></div>
  <div class="grid g2">
  <div class="card"><h2>General</h2><label>Your name</label><input id="sName" value="${esc(S.settings.name || '')}" placeholder="Shown in the greeting"><label>Main currency</label><select id="sCur">${opt(CURRENCIES.map(c => [c, c]), main())}</select>
    <label>Theme</label><select id="sTheme">${opt([['light', 'Light'], ['dark', 'Dark']], S.settings.theme)}</select></div>
  <div class="card"><h2>Exchange rates</h2><div class="sub" style="font-size:13px">Set manually (no network). 1 unit of the wallet currency = ? ${main()}.</div>${used.length ? used.map(c => `<label>1 ${c} in ${main()}</label><input type="number" step="0.0001" min="0" data-rate="${c}" value="${S.settings.rates[c] || ''}" placeholder="1">`).join('') : '<p class="sub">All your wallets use the main currency.</p>'}</div>
  <div class="card"><h2>Data</h2><div style="display:flex;flex-wrap:wrap;gap:8px">
    <button class="btn" id="xCsv">Export CSV</button><button class="btn" id="xJson">Backup (JSON)</button>
    <button class="btn" id="iCsv">Import CSV</button><button class="btn" id="iJson">Restore backup</button></div>
    <input type="file" id="file" hidden>
    <div class="sub" style="font-size:12px;margin-top:10px">CSV columns: date, type, wallet, category, amount, note, labels. Data is stored only in this browser — back it up regularly.</div></div>
  <div class="card"><h2>Danger zone</h2><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="demo">Load demo data</button><button class="btn danger" id="reset">Erase everything</button></div></div>
  </div>`;
};
views.settings.after = r => {
  $('#sName', r).onchange = e => { S.settings.name = e.target.value.trim(); save(); render(); };
  $('#sCur', r).onchange = e => { S.settings.currency = e.target.value; save(); render(); };
  $('#sTheme', r).onchange = e => { S.settings.theme = e.target.value; save(); applyTheme(); };
  r.querySelectorAll('[data-rate]').forEach(i => i.onchange = () => { S.settings.rates[i.dataset.rate] = +i.value || 0; save(); toast('Rate saved'); });
  $('#xCsv', r).onclick = exportCsv;
  $('#xJson', r).onclick = () => download('pocketwise-backup.json', JSON.stringify(S, null, 2), 'application/json');
  const file = $('#file', r); let mode = '';
  $('#iCsv', r).onclick = () => { mode = 'csv'; file.accept = '.csv'; file.value = ''; file.click(); };
  $('#iJson', r).onclick = () => { mode = 'json'; file.accept = '.json'; file.value = ''; file.click(); };
  file.onchange = () => { const f = file.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => mode === 'csv' ? importCsv(rd.result) : importJson(rd.result); rd.readAsText(f); };
  $('#demo', r).onclick = () => { if (confirm('This replaces all current data with sample data.')) { demo(); } };
  $('#reset', r).onclick = () => { if (confirm('Erase ALL data permanently?')) { S = defaults(); save(); render(); toast('Reset'); } };
};

/* ---------- import / export ---------- */
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const csvCell = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function exportCsv() {
  const rows = [['date', 'type', 'wallet', 'category', 'amount', 'note', 'labels', 'to_wallet', 'to_amount']];
  [...S.txs].sort((a, b) => a.date.localeCompare(b.date)).forEach(t => rows.push([t.date, t.type, wById(t.walletId)?.name, cById(t.catId)?.name || '', t.amount, t.note, (t.labels || []).join(';'), wById(t.toWalletId)?.name || '', t.toAmount ?? '']));
  download('pocketwise-transactions.csv', rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv');
}
function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
function importCsv(text) {
  const rows = parseCsv(text.replace(/^﻿/, '')); if (rows.length < 2) return toast('Empty file');
  const h = rows[0].map(x => x.trim().toLowerCase()), ix = n => h.indexOf(n);
  if (ix('date') < 0 || ix('amount') < 0) return toast('CSV needs date and amount columns');
  let n = 0, skipped = 0;
  for (const r of rows.slice(1)) {
    const g = k => ix(k) >= 0 ? (r[ix(k)] || '').trim() : '';
    let amount = parseFloat(g('amount').replace(/[^0-9.\-]/g, '')); const date = g('date').slice(0, 10);
    if (!amount || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { skipped++; continue; }
    let type = g('type').toLowerCase(); if (!['income', 'expense', 'transfer'].includes(type)) type = amount < 0 ? 'expense' : 'income';
    amount = Math.abs(amount);
    let w = S.wallets.find(x => x.name.toLowerCase() === g('wallet').toLowerCase());
    if (!w) { if (g('wallet')) { w = { id: uid(), name: g('wallet'), currency: main(), start: 0, color: COLORS[S.wallets.length % COLORS.length], icon: 'wallet' }; S.wallets.push(w); } else w = S.wallets[0]; }
    const t = { id: uid(), type, walletId: w.id, amount, date, note: g('note'), labels: g('labels').split(/[;|]/).map(s => s.trim()).filter(Boolean) };
    if (type === 'transfer') {
      const to = S.wallets.find(x => x.name.toLowerCase() === g('to_wallet').toLowerCase()); if (!to || to.id === w.id) { skipped++; continue; }
      t.toWalletId = to.id; t.toAmount = +g('to_amount') || convert(amount, w.currency, to.currency);
    } else {
      const cn = g('category') || 'Other'; let c = S.categories.find(x => x.name.toLowerCase() === cn.toLowerCase() && x.type === type);
      if (!c) { c = { id: uid(), name: cn, type, icon: 'receipt', color: COLORS[S.categories.length % COLORS.length] }; S.categories.push(c); }
      t.catId = c.id;
    }
    S.txs.push(t); n++;
  }
  save(); render(); toast(`Imported ${n}${skipped ? `, skipped ${skipped}` : ''}`);
}
function importJson(text) {
  try { const d = JSON.parse(text); if (!d.wallets || !d.txs || !d.categories) throw 0; if (!confirm('Replace current data with this backup?')) return; S = { ...defaults(), ...d }; migrateIcons(); save(); applyTheme(); render(); toast('Restored'); } catch (e) { toast('Invalid backup file'); }
}
function demo() {
  S = defaults(); S.settings.currency = 'USD';
  const bank = { id: uid(), name: 'Checking', currency: 'USD', start: 2400, color: COLORS[1], icon: 'bank' };
  S.wallets.push(bank);
  const cat = n => S.categories.find(c => c.name === n).id, cash = S.wallets[0].id;
  const rnd = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
  const now = new Date();
  for (let m = 0; m < 4; m++) {
    const d = (day) => iso(new Date(now.getFullYear(), now.getMonth() - m, day));
    const push = (type, w, c, amount, day, note) => { if (d(day) <= today()) S.txs.push({ id: uid(), type, walletId: w, catId: cat(c), amount, date: d(day), note, labels: [] }); };
    push('income', bank.id, 'Salary', 3200, 1, 'Monthly pay');
    push('expense', bank.id, 'Housing', 1100, 2, 'Rent');
    push('expense', bank.id, 'Bills & utilities', rnd(80, 140), 5, 'Electric & internet');
    for (let i = 0; i < 4; i++) push('expense', cash, 'Groceries', rnd(25, 90), 3 + i * 7, '');
    for (let i = 0; i < 3; i++) push('expense', cash, 'Eating out', rnd(12, 55), 6 + i * 8, '');
    push('expense', bank.id, 'Transport', rnd(30, 70), 10, 'Fuel');
    push('expense', bank.id, 'Entertainment', rnd(10, 45), 14, 'Streaming');
    push('expense', bank.id, 'Shopping', rnd(30, 150), 20, '');
  }
  S.txs.push({ id: uid(), type: 'transfer', walletId: bank.id, toWalletId: cash, amount: 200, toAmount: 200, date: iso(new Date(now.getFullYear(), now.getMonth(), 1)), note: 'Cash withdrawal', labels: [] });
  S.budgets.push({ id: uid(), name: 'Food', amount: 400, period: 'month', catIds: [cat('Groceries'), cat('Eating out')], walletIds: [] }, { id: uid(), name: 'Fun', amount: 60, period: 'month', catIds: [cat('Entertainment')], walletIds: [] });
  const dAgo = n => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  S.goals.push(
    { id: uid(), name: 'Holiday fund', target: 2500, deadline: iso(new Date(now.getFullYear(), now.getMonth() + 5, 1)), icon: 'umbrella-simple', color: COLORS[7], walletId: '', contribs: [{ id: uid(), date: dAgo(40), amount: 600, note: 'Kick-off' }, { id: uid(), date: dAgo(10), amount: 350, note: '' }] },
    { id: uid(), name: 'Emergency fund', target: 5000, deadline: '', icon: 'shield-check', color: COLORS[0], walletId: '', contribs: [{ id: uid(), date: dAgo(60), amount: 1800, note: '' }] },
    { id: uid(), name: 'New laptop', target: 1200, deadline: '', icon: 'laptop', color: COLORS[2], walletId: '', contribs: [{ id: uid(), date: dAgo(20), amount: 1200, note: 'Done' }] });
  save(); render(); toast('Demo data loaded');
}

/* ---------- shell ---------- */
/* Icons: Phosphor Icons (MIT), Light weight, loaded in index.html */
const IC = { home:'house', list:'receipt', wallet:'wallet', target:'target', flow:'chart-line-up', menu:'text-align-left', bell:'bell', plus:'plus', in:'arrow-down-left', out:'arrow-up-right', swap:'arrows-left-right', clock:'clock-counter-clockwise', tag:'tag', repeat:'repeat', gear:'gear-six', moon:'moon', goal:'piggy-bank', spark:'sparkle', eye:'eye', eyeOff:'eye-slash', search:'magnifying-glass', filter:'sliders-horizontal', more:'dots-three-vertical', edit:'pencil-simple', stats:'chart-bar' };
const ic = n => `<i class="ph-light ph-${IC[n] || 'circle'}"></i>`;
const DOCK = [['transactions', 'list', 'Activity'], ['budgets', 'target', 'Budgets'], ['overview', 'home', 'Home'], ['goals', 'goal', 'Goals'], ['reports', 'stats', 'Analytics']];

function applyTheme() { document.body.classList.toggle('dark', S.settings.theme === 'dark'); }
function go(v) { ui.view = v; location.hash = v; render(); window.scrollTo(0, 0); }
const overBudgets = () => S.budgets.filter(b => budgetSpent(b) > b.amount);
function sheet(title, body) {
  const root = $('#modalRoot');
  root.innerHTML = `<div class="back"><div class="modal sheet"><h2>${title}</h2>${body}</div></div>`;
  $('.back', root).addEventListener('mousedown', e => { if (e.target.classList.contains('back')) root.innerHTML = ''; });
  return root;
}
function openMenu() {
  const r = sheet('Menu', `<a data-go="wallets">${ic('wallet')} Wallets</a><a data-go="categories">${ic('tag')} Categories</a><a data-go="recurring">${ic('repeat')} Recurring</a><a data-go="settings">${ic('gear')} Settings</a><a id="thm">${ic('moon')} ${S.settings.theme === 'dark' ? 'Light' : 'Dark'} mode</a>`);
  r.querySelectorAll('[data-go]').forEach(a => a.onclick = () => { r.innerHTML = ''; go(a.dataset.go); });
  $('#thm', r).onclick = () => { S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark'; save(); r.innerHTML = ''; render(); };
}
/* Schedules (recurring transactions and goal auto-saving) falling due in the next few days, soonest first. Paused ones are left out. */
const SOON_DAYS = 3;
function upcomingSchedules() {
  const t = today(), end = addDays(t, SOON_DAYS), out = [];
  for (const r of S.recurring) if (!r.paused && r.next > t && r.next <= end) { const c = cById(r.catId), w = wById(r.walletId); out.push({ name: r.note || c?.name || 'Recurring', date: r.next, amt: (r.type === 'income' ? '+' : '−') + fmt(r.amount, w?.currency), cls: r.type === 'income' ? 'inc' : 'exp', ic: c ? c.icon : 'repeat' }); }
  for (const g of S.goals) { const a = g.auto; if (a && !a.paused && a.next > t && a.next <= end) out.push({ name: g.name + ' · saving', date: a.next, amt: '+' + fmt(a.amount), cls: '', ic: g.icon }); }
  return out.sort((x, y) => x.date.localeCompare(y.date));
}
const dueWord = d => { const n = Math.round((parseD(d) - parseD(today())) / 864e5); return n === 1 ? 'Tomorrow' : 'In ' + n + ' days'; };
function openAlerts() {
  const o = overBudgets(), u = upcomingSchedules();
  const up = u.length ? `<div class="sec"><h2>Coming up</h2></div>${u.map(x => `<div class="list-row"><div class="dot" style="color:var(--muted)">${ico(x.ic)}</div><div class="grow"><b>${esc(x.name)}</b><div class="sub" style="font-size:13px">${dueWord(x.date)} · ${parseD(x.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</div></div><div class="amt ${x.cls}" style="font-weight:700">${x.amt}</div></div>`).join('')}` : '';
  const ob = o.length ? `${u.length ? '<div class="sec"><h2>Budgets</h2></div>' : ''}${o.map(b => `<div class="list-row"><div class="grow"><b>${esc(b.name)}</b><div class="sub">Over budget by ${fmt(budgetSpent(b) - b.amount)}</div></div></div>`).join('')}` : '';
  sheet('Alerts', (up + ob) || '<div class="empty">You’re within all your budgets and nothing is due soon. 🎉</div>');
}
function render() {
  applyTheme();
  const name = (S.settings.name || '').trim();
  $('#top').innerHTML = `<div class="brand"><span class="mark">${ic('spark')}</span>Pocketwise</div><button class="ibtn" id="bell" aria-label="Alerts">${ic('bell')}${overBudgets().length || upcomingSchedules().length ? '<i class="pip"></i>' : ''}</button><button class="avatar" id="av" title="Menu" aria-label="Menu">${esc((name[0] || 'P').toUpperCase())}</button>`;
  $('#dock').innerHTML = DOCK.map(([id, i, l]) => `<a data-v="${id}" class="${ui.view === id ? 'active' : ''}"><span class="tile">${ic(i)}</span>${l}</a>`).join('');
  document.querySelectorAll('#dock a').forEach(a => a.onclick = () => go(a.dataset.v));
  $('#av').onclick = openMenu; $('#bell').onclick = openAlerts;
  const v = views[ui.view] || views.overview, m = $('#main');
  m.innerHTML = v();
  wireFilters();
  if (v.after) v.after(m);
}
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (views[h] && h !== ui.view) { ui.view = h; render(); } });
window.addEventListener('keydown', e => { if (e.key === 'Escape') $('#modalRoot').innerHTML = ''; });

if (views[location.hash.slice(1)]) ui.view = location.hash.slice(1);
runRecurring();
runGoalAuto();
render();
