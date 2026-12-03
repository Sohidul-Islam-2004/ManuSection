const api = (u, m = 'GET', b) => fetch('/api' + u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(async r => { const d = await r.json(); if (!r.ok) { if (r.status === 401 && u !== '/auth/login') showLogin('আপনার সেশন শেষ হয়েছে। আবার লগইন করুন।'); throw new Error(d.error || 'সমস্যা হয়েছে'); } return d; });
const $ = id => document.getElementById(id);
const e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const T = n => '৳' + (Math.round(n * 100) / 100).toLocaleString('en-US'), dt = d => new Date(d).toLocaleString('en-GB');
const iso = v => new Date(v + 'T00:00:00').toISOString();

let MC = null, ED = null, DC = null;
let M = [], W = [], CATS = [], CSEC = {}, CL = [], SEC = 'bangla', sel = new Set(), cart = [], bill = null, dirty = true, Q = '', IO, H = [], WD = [], tm, pollErrorShown = false;
let OPEN = []; // Live open table orders from waiters
let CURRENT_USER = null, pollTimer = null, clockTimer = null;
let LOGIN_ROLE = 'cashier';
try { const sv = localStorage.getItem('fpSec'); if (sv === 'bangla' || sv === 'chinese') SEC = sv; } catch (_) { /* ignore */ }
const SECN = { bangla: 'বাংলা খাবার', chinese: 'চাইনিজ' };

// Waiter Order Page State
let W_TBL = '', W_SEL = new Set(), WCART = [], WQ = '', WIO;
const PRESET_TABLES = ['T-1', 'T-2', 'T-3', 'T-4', 'T-5', 'T-6', 'T-7', 'T-8', 'পার্সেল'];

function toast(m, bad) { const t = $('toast'); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tm); tm = setTimeout(() => t.className = '', 2600); }
const G = f => async (...a) => { try { await f(...a); } catch (x) { toast(/E11000/.test(x.message) ? 'এই নামে আগেই আছে' : x.message, 1); } };

const load = G(async () => {
  if (CURRENT_USER.role === 'cashier') {
    [M, W, CL, OPEN] = await Promise.all([api('/menu'), api('/waiters'), api('/categories'), api('/orders/open')]);
    const activeNames = new Set(W.filter(w => w.active !== false).map(w => w.name));
    sel = new Set([...sel].filter(name => activeNames.has(name)));
    W_SEL = new Set([...W_SEL].filter(name => activeNames.has(name)));
  } else {
    [M, CL] = await Promise.all([api('/menu'), api('/categories')]);
    W = []; OPEN = [];
    W_SEL = new Set([CURRENT_USER.name]);
  }
  CL.sort((a, b) => Object.keys(SECN).indexOf(a.section) - Object.keys(SECN).indexOf(b.section)); // বাংলা আগে, তারপর চাইনিজ (ভেতরের ক্রম ঠিক থাকে)
  CATS = CL.map(c => c.name); CSEC = Object.fromEntries(CL.map(c => [c.name, c.section]));
  rm(); rw(); mp(); rlive(); rword();
});

function init() {
  $('rf').value = $('rt').value = new Date().toLocaleDateString('en-CA');
  $('my-from').value = $('my-to').value = new Date().toLocaleDateString('en-CA');
  clockTimer = setInterval(() => { const c = $('clock'); if (c) c.textContent = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); }, 1000);
  // Poll open waiter orders every 5 seconds for Cashier
  pollTimer = setInterval(async () => {
    if (!CURRENT_USER || CURRENT_USER.role !== 'cashier' || $('pg-bill').hidden) return;
    try {
      OPEN = await api('/orders/open');
      if (bill && bill.status === 'open') api('/orders/' + bill._id + '/claim', 'POST').catch(() => { });
      const o = bill && bill.status === 'open' && !dirty && !printing && OPEN.find(x => x._id === bill._id);
      if (o && (o.rev || 0) !== (bill.rev || 0)) { ld(o); toast('টেবিল ' + o.tableNo + '-এ নতুন আইটেম এসেছে'); }
      rlive();
      pollErrorShown = false;
    } catch (x) {
      if (!pollErrorShown) toast('চলমান টেবিল আপডেট করা যায়নি: ' + x.message, 1);
      pollErrorShown = true;
    }
  }, 5000);
  rc();
}

function showLogin(message = '') {
  CURRENT_USER = null;
  clearInterval(clockTimer); clearInterval(pollTimer);
  clockTimer = pollTimer = null;
  $('login-screen').hidden = false;
  $('app-header').hidden = true;
  $('app-main').hidden = true;
  $('bbar').hidden = true;
  $('wbar').hidden = true;
  $('login-error').textContent = message;
  $('w-credential').hidden = true;
  $('login-name').focus();
}

function setLoginRole(role) {
  LOGIN_ROLE = role;
  const waiter = role === 'waiter';
  $('login-name').value = $('login-password').value = '';
  $('login-cashier').classList.toggle('on', !waiter);
  $('login-waiter').classList.toggle('on', waiter);
  $('login-name-label').textContent = waiter ? 'ওয়েটার ID' : 'ক্যাশিয়ার লগইন নাম';
  $('login-password-label').textContent = waiter ? '৬ সংখ্যার PIN' : 'পাসওয়ার্ড';
  $('login-name').placeholder = waiter ? 'যেমন 005' : '';
  $('login-name').inputMode = waiter ? 'numeric' : 'text';
  $('login-name').removeAttribute('pattern');
  $('login-password').placeholder = waiter ? '৬ সংখ্যার PIN লিখুন' : '';
  $('login-password').inputMode = waiter ? 'numeric' : 'text';
  $('login-password').removeAttribute('pattern');
  $('login-password').maxLength = 256;
  $('login-hint').textContent = waiter
    ? 'ওয়েটার ID ও PIN ক্যাশিয়ার / অ্যাডমিনের কাছ থেকে নিন।'
    : 'ক্যাশিয়ার / অ্যাডমিনের নির্ধারিত লগইন তথ্য ব্যবহার করুন।';
  $('login-error').textContent = '';
}

async function enterApp(user) {
  CURRENT_USER = user;
  $('login-screen').hidden = true;
  $('app-header').hidden = false;
  $('app-main').hidden = false;
  $('who').textContent = user.role === 'cashier' ? user.name + ' · ক্যাশিয়ার' : user.name + ' · ওয়েটার';
  $('who-avatar').textContent = user.name.trim().charAt(0) || '•';
  ['n-bill', 'n-hist', 'n-wtr', 'n-menu'].forEach(id => { $(id).hidden = user.role !== 'cashier'; });
  $('n-my').hidden = user.role !== 'waiter';
  // Bottom nav visibility
  document.querySelector('.bn-item[data-page="bill"]').hidden = user.role !== 'cashier';
  document.querySelector('.bn-item[data-page="hist"]').hidden = user.role !== 'cashier';
  document.querySelector('.bn-item[data-page="menu"]').hidden = user.role !== 'cashier';
  document.querySelector('.bn-item[data-page="my"]').hidden = user.role !== 'waiter';
  document.querySelector('.bn-item[data-page="ord"]').hidden = false; // Both roles can order
  $('my-name').textContent = user.name;
  $('my-waiter-id').textContent = user.waiterId ? 'ID · ' + user.waiterId : 'ID পেতে ক্যাশিয়ারের সাথে যোগাযোগ করুন';
  cart = []; sel.clear(); bill = null; WCART = []; W_TBL = '';
  W_SEL = user.role === 'waiter' ? new Set([user.name]) : new Set();
  init();
  await load();
  go(user.role === 'cashier' ? 'bill' : 'ord', false);
}

async function login(ev) {
  ev.preventDefault();
  const button = $('login-submit');
  $('login-error').textContent = '';
  button.disabled = true;
  try {
    const result = await api('/auth/login', 'POST', {
      role: LOGIN_ROLE,
      username: $('login-name').value.trim(),
      password: $('login-password').value
    });
    $('login-password').value = '';
    await enterApp(result.user);
  } catch (x) {
    $('login-error').textContent = x.message;
  } finally { button.disabled = false; }
  return false;
}

async function logout() {
  try { await api('/auth/logout', 'POST', {}); }
  catch (x) { toast(x.message, 1); }
  showLogin('আপনি নিরাপদে লগআউট করেছেন।');
}

async function boot() {
  try {
    const result = await api('/auth/session');
    if (result.user) await enterApp(result.user);
    else showLogin();
  } catch (x) {
    showLogin(x.message);
  }
}

const PG = ['bill', 'ord', 'hist', 'wtr', 'menu', 'my'];
function go(p, refresh = true) {
  PG.forEach(x => { $('pg-' + x).hidden = x !== p; $('n-' + x).classList.toggle('on', x === p); });
  $('bbar').hidden = p !== 'bill';
  $('wbar').hidden = p !== 'ord';
  // Update bottom nav
  document.querySelectorAll('.bn-item').forEach(el => el.classList.toggle('on', el.dataset.page === p));
  if (p === 'bill' && refresh) load();
  if (p === 'ord') rword();
  if (p === 'hist') hl();
  if (p === 'wtr') wp();
  if (p === 'menu') mp();
  if (p === 'my') loadMySummary();
  window.scrollTo(0, 0);
  return false;
}

const loadMySummary = G(async () => {
  if (!CURRENT_USER || CURRENT_USER.role !== 'waiter') return;
  const query = new URLSearchParams({ from: $('my-from').value, to: $('my-to').value });
  const report = await api('/my/summary?' + query.toString());
  $('my-stats').innerHTML = `
    <div class="st"><small>পরিশোধিত বিল</small><b>${report.paidCount}</b></div>
    <div class="st"><small>মোট বিক্রি</small><b>${T(report.paidSales)}</b></div>
    <div class="st"><small>আমার বোনাস</small><b>${T(report.bonus)}</b></div>
    <div class="st"><small>চলমান অর্ডার</small><b>${report.openCount}টি · ${T(report.openTotal)}</b></div>`;
  $('my-order-rows').innerHTML = report.orders.map(order => {
    const paid = order.status === 'paid';
    const detail = order.items.map(item => `${e(item.name)} × ${item.qty}${item.parcel ? ' (পার্সেল)' : ''}`).join(' · ');
    return `<tr>
      <td><span class="order-state ${paid ? 'paid' : ''}">${paid ? 'কনফার্ম হয়েছে' : 'ক্যাশিয়ারের অপেক্ষায়'}</span></td>
      <td><b>${order.no ? '#' + order.no : '—'}</b><small class="order-table">${e(order.tableNo || 'কাউন্টার')}</small><details><summary>আইটেম দেখুন</summary><small>${detail}</small></details></td>
      <td>${dt(order.createdAt)}</td>
      <td class="r"><b>${T(order.total)}</b></td>
      <td class="r">${paid ? T(order.bonus) : '—'}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="5" class="mu pad">এই সময়ে আপনার কোনো অর্ডার নেই</td></tr>';
});

/* ---------- live open tables (Cashier) ---------- */
function busyBy(o) {
  return o.claimBy && CURRENT_USER && o.claimBy !== CURRENT_USER.name && Date.now() - new Date(o.claimAt) < 120000 ? o.claimBy : '';
}
function rlive() {
  const bar = $('live-bar');
  if (!OPEN.length) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = `<b>চলমান টেবিল (${OPEN.length}):</b>` + OPEN.map(o => {
    const active = bill && bill._id === o._id;
    const by = busyBy(o);
    return `<button class="tchip ${active ? 'on' : ''} ${by ? 'busy' : ''}" onclick="loadTable('${o._id}')">${e(o.tableNo)} <small>${T(o.total)}</small>${by ? `<small class="who">${e(by)} ধরেছে</small>` : ''}</button>`;
  }).join('');
}

function loadTable(id) {
  const o = OPEN.find(x => x._id === id);
  if (!o) return;
  const by = busyBy(o);
  if (by && !confirm(by + ' এই টেবিলের বিল ধরেছে। তবুও খুলবেন?')) return;
  if (cart.length && dirty && (!bill || bill._id !== o._id)) {
    if (!confirm('বর্তমান অর্ডারটি সেভ করা হয়নি। টেবিল ' + o.tableNo + ' লোড করবেন?')) return;
  }
  ld(o);
  api('/orders/' + id + '/claim', 'POST').catch(() => { });
  rlive();
  toast('টেবিল ' + o.tableNo + ' লোড হয়েছে');
}

/* ---------- billing: menu ---------- */
const secOf = m => CSEC[m.category] || m.section || 'bangla';
// code like "52", "B1", "L20" -> ['', 52] / ['B', 1] / ['L', 20]
function codeKey(c) { const m = /^([A-Za-z]*)(\d+)$/.exec(String(c || '').trim()); return m ? [m[1].toUpperCase(), +m[2]] : null; }
function byCode([a], [b]) {
  const x = codeKey(a.code), y = codeKey(b.code);
  if (x && y) return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1];
  return x ? -1 : y ? 1 : 0;
}
// empty -> null. A code typed exactly -> only that product (exact:true). Otherwise code-prefix + name matches across both sections.
function findMenu(raw) {
  const q = String(raw || '').trim().toLowerCase();
  if (!q) return null;
  const all = M.map((m, i) => [m, i]);
  const ex = all.filter(([m]) => (m.code || '').toLowerCase() === q);
  if (ex.length) return { exact: true, list: ex };
  return {
    exact: false,
    list: all.filter(([m]) => { const c = (m.code || '').toLowerCase(); return (c && c.startsWith(q)) || m.name.toLowerCase().includes(q) || (m.nameEn || '').toLowerCase().includes(q); })
  };
}
const isExact = q => { const r = findMenu(q); return !!(r && r.exact); };

function itemRow(m, i, fn, big) {
  const en = m.nameEn && m.nameEn.toLowerCase() !== m.name.toLowerCase() ? `<small class="en">${e(m.nameEn)}</small>` : '';
  const note = m.note ? `<small class="nt">${e(m.note)}</small>` : '';
  const btns = m.variants.map((v, j) => `<button onclick="${fn}(${i},${j})">${m.variants.length > 1 ? '<small>' + e(v.label) + '</small>' : ''}${v.price || '?'}</button>`).join('');
  return `<div class="ir${big ? ' big' : ''}"><span class="nm"><span class="icode">${m.code ? e(m.code) : '–'}</span><span class="nx">${m.special ? '<em>★</em> ' : ''}${e(m.name)}${en}${note}</span></span><span class="pv">${btns}</span></div>`;
}

// one renderer for the cashier menu and the waiter menu
function buildMenu(raw, o) {
  const res = findMenu(raw);
  const list = res ? res.list : M.map((m, i) => [m, i]).filter(([m]) => secOf(m) === SEC);
  const inCat = c => list.filter(([m]) => m.category === c).sort(byCode);
  const cs = CATS.filter(c => inCat(c).length);
  const n = k => (res ? list : M.map((m, i) => [m, i])).filter(([m]) => secOf(m) === k).length;
  $(o.secs).innerHTML = Object.keys(SECN).map(k => `<button type="button" class="${!res && SEC === k ? 'on' : ''}" onclick="setSec('${k}')">${SECN[k]}<small>${n(k)}</small></button>`).join('');
  $(o.tabs).innerHTML = cs.map(c => `<a data-c="${e(c)}" onclick="return jumpCat(this,'${o.grid}')">${e(c)}<small>${inCat(c).length}</small></a>`).join('');
  $(o.grid).innerHTML = cs.map(c => {
    const l = inCat(c), codes = l.map(([m]) => m.code).filter(Boolean);
    const range = codes.length > 1 ? `${e(codes[0])}–${e(codes[codes.length - 1])}` : codes.length ? e(codes[0]) : '';
    const lab = l.reduce((a, [m]) => m.variants.length > a.length ? m.variants.map(v => v.label) : a, []);
    const where = res ? ` · ${SECN[CSEC[c] || 'bangla']}` : '';
    return `<section class="cat" data-c="${e(c)}"><h2>${e(c)}${range ? `<small>${range}</small>` : ''}<small class="lab">${lab.length > 1 ? e(lab.join(' / ')) : ''}${where}</small></h2><div class="ix">` +
      l.map(([m, i]) => itemRow(m, i, o.fn, res && res.exact)).join('') + '</div></section>';
  }).join('') || '<p class="mu pad">কোনো আইটেম পাওয়া যায়নি</p>';
  o.io && o.io.disconnect();
  const io = new IntersectionObserver(es => es.forEach(x => {
    if (!x.isIntersecting) return;
    document.querySelectorAll('#' + o.tabs + ' a').forEach(a => a.classList.toggle('on', a.dataset.c === x.target.dataset.c));
    const a = document.querySelector('#' + o.tabs + ' a.on'); if (a) $(o.tabs).scrollTo({ left: a.offsetLeft - 80, behavior: 'smooth' });
  }), { rootMargin: '-140px 0px -70% 0px' });
  document.querySelectorAll('#' + o.grid + ' .cat').forEach(sx => io.observe(sx));
  return io;
}
function jumpCat(a, grid) {
  const t = [...document.querySelectorAll('#' + grid + ' .cat')].find(sx => sx.dataset.c === a.dataset.c);
  if (t) t.scrollIntoView({ behavior: 'smooth' });
  return false;
}
function setSec(k) {
  SEC = k; try { localStorage.setItem('fpSec', k); } catch (_) { /* ignore */ }
  Q = WQ = ''; $('q').value = ''; $('wq').value = '';
  rm(); rwm();
}
function rm() { IO = buildMenu(Q, { secs: 'secs', tabs: 'tabs', grid: 'grid', fn: 'add', io: IO }); quickRow('quick', 'add'); }

/* ---------- fast menu: best-sellers row + quantity badges on every item ---------- */
function useStore() { try { return JSON.parse(localStorage.getItem('fpUse') || '{}'); } catch (_) { return {}; } }
function bump(i, j, box, fn) {
  const m = M[i]; if (!m) return;
  try { const u = useStore(), k = m.name + '|' + m.variants[j].label; u[k] = (u[k] || 0) + 1; localStorage.setItem('fpUse', JSON.stringify(u)); } catch (_) { /* private mode: skip */ }
  quickRow(box, fn);
  if (navigator.vibrate) navigator.vibrate(12);
}
function quickRow(box, fn) {
  const el = $(box); if (!el) return;
  const u = useStore(), top = [];
  M.forEach((m, i) => m.variants.forEach((v, j) => { const c = u[m.name + '|' + v.label]; if (c && v.price > 0) top.push([c, i, j]); }));
  top.sort((x, y) => y[0] - x[0]);
  el.hidden = !top.length;
  el.innerHTML = top.length ? '<b>বেশি বিক্রি</b>' + top.slice(0, 10).map(([, i, j]) => { const m = M[i], v = m.variants[j]; return `<button class="qk" onclick="${fn}(${i},${j})">${e(m.name)}${m.variants.length > 1 ? ' <small>' + e(v.label) + '</small>' : ''} <b>${v.price}</b></button>`; }).join('') : '';
  markQty();
}
function markQty() {
  [['#grid, #quick', cart], ['#wgrid, #wquick', WCART]].forEach(([sel, list]) => document.querySelectorAll(sel).forEach(root => {
    root.querySelectorAll('button[onclick^="add("], button[onclick^="waddItem("]').forEach(b => {
      const mm = /\((\d+),(\d+)/.exec(b.getAttribute('onclick')), m = M[+mm[1]]; if (!m) return;
      const v = m.variants[+mm[2]], n = m.name + (m.variants.length > 1 ? ' (' + v.label + ')' : '');
      b.dataset.q = list.filter(x => x.n === n && x.p === v.price).reduce((s, x) => s + x.q, 0) || '';
    });
    root.querySelectorAll('.ir').forEach(it => it.classList.toggle('sel', !!it.querySelector('button[data-q]:not([data-q=""])')));
  }));
}

// Enter: single-size product -> added at once; several sizes -> cashier picks the size by tap
function enterAdd(raw, fn, clear) {
  const r = findMenu(raw);
  if (!r || !r.list.length) return;
  const [m, i] = r.list[0];
  if (m.variants.length === 1) { fn(i, 0); clear(); }
  else toast((m.code ? m.code + ' · ' : '') + m.name + ' — সাইজ বাছুন: ' + m.variants.map(v => v.label).join(' / '));
}
function clearQ() { $('q').value = Q = ''; rm(); $('q').focus(); }
function qkey(ev) { if (ev.key === 'Enter') enterAdd(Q, add, clearQ); }

/* ---------- billing: waiters ---------- */
function rw() {
  const active = W.filter(w => w.active !== false);
  $('wl').innerHTML = active.length ? active.map((w, i) => `<label><input type="checkbox" ${sel.has(w.name) ? 'checked' : ''} onchange="tw(${i})"><span>${e(w.name)}</span></label>`).join('')
    : '<a class="lk" onclick="return go(\'wtr\')">আগে ওয়েটার যোগ করুন →</a>';
}
function tw(i) { const n = W.filter(w => w.active !== false)[i].name; sel.has(n) ? sel.delete(n) : sel.add(n); ri(); }

/* ---------- billing: cart ---------- */
function add(i, j, isParcel = false) {
  bump(i, j, 'quick', 'add');
  const m = M[i], v = m.variants[j], n = m.name + (m.variants.length > 1 ? ' (' + v.label + ')' : '');
  const f = cart.find(x => x.n === n && x.p === v.price && !!x.pr === isParcel);
  f ? f.q++ : cart.push({ n, b: m.name, p: v.price, q: 1, sp: m.special, pr: isParcel });
  rc();
  if (isExact(Q)) clearQ(); // code diye add korle box khali hoye jay, porer code sathe sathe likha jay
}
function ac() {
  const n = $('cn').value.trim(), p = Number($('cp').value);
  if (!n) return toast('কাস্টম আইটেমের নাম লিখুন', 1);
  if (!Number.isFinite(p) || p <= 0) return toast('সঠিক দাম লিখুন', 1);
  const known = M.find(m => m.name === n);
  cart.push({ n, b: n, p, q: 1, sp: known ? known.special : false, pr: false });
  $('cn').value = $('cp').value = ''; rc();
}
function qy(i, d) { cart[i].q += d; if (cart[i].q < 1) cart.splice(i, 1); rc(); }
function togParcel(i) { cart[i].pr = !cart[i].pr; rc(); }
function allParcel(on) { if (!cart.length) return; cart.forEach(x => x.pr = on); rc(); }

function rc() {
  $('cb').innerHTML = cart.map((x, i) => `<div class="ln">
    <div class="lt">
      <span><button class="stb ${x.sp ? 'on' : ''}" title="★ স্পেশাল (পার্সেল না হলে ৫ টাকা বোনাস)" onclick="sp(${i},${!x.sp})">★</button>${e(x.n)}</span>
      <span style="display:flex;align-items:center;gap:4px">
        <button class="pb ${x.pr ? 'on' : ''}" onclick="togParcel(${i})">${x.pr ? '✓ পার্সেল' : 'পার্সেল'}</button>
        <button class="x" onclick="cart.splice(${i},1);rc()" aria-label="সরান">×</button>
      </span>
    </div>
    <div class="lm"><span class="stp"><button onclick="qy(${i},-1)">−</button><b>${x.q}</b><button onclick="qy(${i},1)">+</button></span>×<input type="number" min="0" value="${x.p}" onchange="cart[${i}].p=+this.value;rc()"><b class="t">${T(x.p * x.q)}</b></div>
  </div>`).join('') || '<div class="emp">মেনু থেকে দামে ট্যাপ করে আইটেম যোগ করুন</div>';
  ri();
  markQty();
}

async function sp(i, on) {
  const b = cart[i].b;
  cart.forEach(x => { if (x.b === b) x.sp = on; }); M.forEach(m => { if (m.name === b) m.special = on; });
  rc(); rm(); try { await api('/items/special', 'PUT', { name: b, special: on }); } catch (x) { toast(x.message, 1); }
}

function calc() {
  const t = cart.reduce((s, x) => s + x.p * x.q, 0);
  const prc = cart.reduce((s, x) => s + (x.pr ? x.p * x.q : 0), 0);
  const sq = cart.reduce((s, x) => s + (!x.pr && x.sp ? x.q : 0), 0);
  const ot = cart.reduce((s, x) => s + (!x.pr && !x.sp ? x.p * x.q : 0), 0);
  const bl = Math.floor(ot / 500);
  const b = sel.size ? (sq * 5 + bl * 5) : 0;
  return { t, prc, sq, ot, bl, b };
}

function ri(d = true) {
  dirty = d;
  const k = calc(), ws = [...sel], n = cart.reduce((s, x) => s + x.q, 0);
  const onoText = bill && bill.no ? '#' + bill.no : '(নতুন)';
  $('ono').textContent = onoText;
  $('ono-m').textContent = onoText;
  const tb = $('tbadge'), tbm = $('tbadge-m');
  if (bill && bill.tableNo) { tb.hidden = false; tb.textContent = bill.tableNo; tbm.hidden = false; tbm.textContent = bill.tableNo; } else { tb.hidden = true; tbm.hidden = true; }

  $('tt').textContent = T(k.t);
  $('tt-m').textContent = T(k.t);
  $('mt').textContent = T(k.t); $('mn').textContent = n + ' আইটেম · বিল দেখুন';
  const ptxt = k.prc > 0 ? ` · পার্সেল ${T(k.prc)} (বোনাস বাদে)` : '';
  $('bn').textContent = `ওয়েটার বোনাস ${T(k.b)}` + (ws.length ? ` · জনপ্রতি ${T(k.b / ws.length)} (${ws.length} জন)` : ' · ওয়েটার বাছুন') + ptxt;
  $('bn-m').textContent = $('bn').textContent;

  // Update trigger button
  $('slip-trigger-text').textContent = n ? n + ' আইটেম · বিল দেখুন' : 'বিল দেখুন';
  $('slip-trigger-total').textContent = T(k.t);

  const when = new Date(bill ? bill.createdAt : Date.now());
  const rows = cart.map(x => `<div class="li"><div>${e(x.n)}${x.pr ? ' [পার্সেল]' : ''}</div><div class="rw"><span>${x.q} × ${x.p}</span><span>${x.p * x.q}</span></div></div>`).join('');
  const invHtml = `<div class="hd"><div class="n1">FOOD PLACE - RESTAURANT & PARTY CENTER</div><div class="ad">প্রধান সড়ক, কোনাপাড়া পাড়াডগাইর, ডেমরা, ঢাকা<br>01931-905088, 01991-660265</div></div>
<div class="meta"><div class="rw"><b>বিল #${bill && bill.no ? bill.no : '—'}${bill && bill.tableNo ? ' (' + e(bill.tableNo) + ')' : ''}</b><span>${when.toLocaleDateString('en-GB')} ${when.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span></div><div>ওয়েটার: ${e(ws.join(', ') || '-')}</div></div>
<div class="rw th"><span>আইটেম (পিস × দাম)</span><span>টাকা</span></div>${rows}
<div class="rw"><span>মোট পিস</span><span>${n}</span></div>
<div class="rw tot"><span>সর্বমোট</span><span>${T(k.t)}</span></div>
<div class="ft">ধন্যবাদ, আবার আসবেন!</div>`;
  $('inv').innerHTML = invHtml;

  // Update mobile slip sheet cart
  $('cb-m').innerHTML = cart.map((x, i) => `<div class="ln">
    <div class="lt">
      <span><button class="stb ${x.sp ? 'on' : ''}" title="★ স্পেশাল (পার্সেল না হলে ৫ টাকা বোনাস)" onclick="sp(${i},${!x.sp})">★</button>${e(x.n)}</span>
      <span style="display:flex;align-items:center;gap:4px">
        <button class="pb ${x.pr ? 'on' : ''}" onclick="togParcel(${i})">${x.pr ? '✓ পার্সেল' : 'পার্সেল'}</button>
        <button class="x" onclick="cart.splice(${i},1);rc()" aria-label="সরান">×</button>
      </span>
    </div>
    <div class="lm"><span class="stp"><button onclick="qy(${i},-1)">−</button><b>${x.q}</b><button onclick="qy(${i},1)">+</button></span>×<input type="number" min="0" value="${x.p}" onchange="cart[${i}].p=+this.value;rc()"><b class="t">${T(x.p * x.q)}</b></div>
  </div>`).join('') || '<div class="emp">মেনু থেকে দামে ট্যাপ করে আইটেম যোগ করুন</div>';

  // Update mobile waiter chips
  updateMobileWaiterChips();
}

function updateMobileWaiterChips() {
  const active = W.filter(w => w.active !== false);
  const html = active.length ? active.map((w, i) => `<label><input type="checkbox" ${sel.has(w.name) ? 'checked' : ''} onchange="tw(${i}); rc()"><span>${e(w.name)}</span></label>`).join('')
    : '<a class="lk" onclick="return go(\'wtr\')">আগে ওয়েটার যোগ করুন →</a>';
  $('wl-m').innerHTML = html;
}

function openSlipSheet() {
  $('slip-sheet').hidden = false;
  requestAnimationFrame(() => $('slip-sheet').classList.add('open'));
}

function closeSlipSheet() {
  $('slip-sheet').classList.remove('open');
  setTimeout(() => $('slip-sheet').hidden = true, 300);
}

function toggleSlipSheet() {
  if ($('slip-sheet').classList.contains('open')) closeSlipSheet();
  else openSlipSheet();
}


let printing = false;
async function pr() {
  if (printing) return;
  printing = true;
  try {
    if (!cart.length) return toast('আগে আইটেম যোগ করুন', 1);
    const free = cart.filter(x => !(x.p > 0));
    if (free.length && !confirm('দাম ছাড়া আইটেম আছে: ' + free.map(x => x.n).join(', ') + '। তবুও সেভ করবেন?')) return;
    const allAreParcel = cart.every(x => x.pr);
    if (!sel.size && !allAreParcel && !confirm('কোনো ওয়েটার বাছা হয়নি। তবুও সেভ করবেন?')) return;
    if (dirty || !bill || bill.status === 'open') {
      const body = {
        status: 'paid',
        rev: bill ? bill.rev || 0 : undefined,
        tableNo: bill ? bill.tableNo : '',
        waiters: [...sel],
        lines: cart.map(x => ({ name: x.n, price: x.p, qty: x.q, special: x.sp, parcel: !!x.pr }))
      };
      bill = await api(bill ? '/bills/' + bill._id : '/bills', bill ? 'PUT' : 'POST', body);
      toast('বিল #' + bill.no + ' সেভ হয়েছে');
      OPEN = await api('/orders/open');
      rlive();
    }
    ri(false); window.print();
  } catch (x) {
    toast(x.message, 1);
    try { OPEN = await api('/orders/open'); rlive(); } catch (_) { /* the 5 second poll will retry */ }
  } finally { printing = false; }
}

function nb() {
  if (cart.length && dirty && !confirm('নতুন বিল শুরু করবেন? বর্তমান অসংরক্ষিত বিল মুছে যাবে।')) return;
  cart = []; sel.clear(); bill = null; rw(); rc(); rlive();
}

/* ---------- WAITER ORDER ENTRY PAGE ---------- */
function rword() {
  $('wtables').innerHTML = PRESET_TABLES.map(t =>
    `<label><input type="radio" name="wtbl" ${W_TBL === t ? 'checked' : ''} onchange="W_TBL='${t}';$('wtbl-in').value='';rword()"><span>${t}</span></label>`
  ).join('');
  $('wtbl-lbl').textContent = W_TBL || 'টেবিল বাছুন';
  $('wwaiters').innerHTML = CURRENT_USER && CURRENT_USER.role === 'waiter'
    ? `<label><input type="checkbox" checked disabled><span>${e(CURRENT_USER.name)}</span></label>`
    : W.filter(w => w.active !== false).length ? W.filter(w => w.active !== false).map((w, i) =>
      `<label><input type="checkbox" ${W_SEL.has(w.name) ? 'checked' : ''} onchange="wtw(${i})"><span>${e(w.name)}</span></label>`
    ).join('') : 'আগে ওয়েটার পেজ থেকে নাম যোগ করুন';
  rwm();
  rwcart();
}
function wtw(i) { const n = W.filter(w => w.active !== false)[i].name; W_SEL.has(n) ? W_SEL.delete(n) : W_SEL.add(n); }

function rwm() { WIO = buildMenu(WQ, { secs: 'wsecs', tabs: 'wtabs', grid: 'wgrid', fn: 'waddItem', io: WIO }); quickRow('wquick', 'waddItem'); }
function clearWQ() { $('wq').value = WQ = ''; rwm(); $('wq').focus(); }
function wqkey(ev) { if (ev.key === 'Enter') enterAdd(WQ, waddItem, clearWQ); }
function waddItem(i, j) {
  bump(i, j, 'wquick', 'waddItem');
  const m = M[i], v = m.variants[j], n = m.name + (m.variants.length > 1 ? ' (' + v.label + ')' : '');
  const f = WCART.find(x => x.n === n && x.p === v.price && !x.pr);
  f ? f.q++ : WCART.push({ n, p: v.price, q: 1, sp: m.special, pr: false });
  rwcart();
  toast(n + ' যোগ হয়েছে');
  if (isExact(WQ)) clearWQ();
}
function rwcart() {
  $('wtbl-lbl').textContent = W_TBL || 'টেবিল বাছুন';
  $('wcb').innerHTML = WCART.map((x, i) => `<div class="ln">
    <div class="lt">
      <span>${e(x.n)}</span>
      <span style="display:flex;gap:4px">
        <button class="pb ${x.pr ? 'on' : ''}" onclick="WCART[${i}].pr=!WCART[${i}].pr;rwcart()">${x.pr ? '✓ পার্সেল' : 'পার্সেল'}</button>
        <button class="x" onclick="WCART.splice(${i},1);rwcart()">×</button>
      </span>
    </div>
    <div class="lm"><span class="stp"><button onclick="WCART[${i}].q--;if(WCART[${i}].q<1)WCART.splice(${i},1);rwcart()">−</button><b>${x.q}</b><button onclick="WCART[${i}].q++;rwcart()">+</button></span>× <span>${x.p}</span><b class="t">${T(x.p * x.q)}</b></div>
  </div>`).join('') || '<div class="emp">বাম পাশ থেকে খাবারের দামে ট্যাপ করুন</div>';
  $('wtt').textContent = T(WCART.reduce((s, x) => s + x.p * x.q, 0));
  $('wmt').textContent = $('wtt').textContent;
  $('wmn').textContent = WCART.reduce((s, x) => s + x.q, 0) + ' আইটেম · অর্ডার দেখুন';
  markQty();
}
function wclear() { WCART = []; rwcart(); }

let sending = false, sendKey = '', sendId = '';
const wsend = G(async () => {
  if (sending) return;
  if (!W_TBL) throw new Error('আগে টেবিল নম্বর বাছুন');
  if (!WCART.length) throw new Error('অর্ডারে কোনো আইটেম নেই');
  sending = true;
  try {
    const lines = WCART.map(x => ({ name: x.n, price: x.p, qty: x.q, special: x.sp, parcel: !!x.pr }));
    const key = W_TBL + '|' + JSON.stringify(lines);
    // same cart + table keeps the same id, so a retry after a slow network is not added twice
    if (key !== sendKey) { sendKey = key; sendId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2); }
    await api('/orders/table', 'POST', { tableNo: W_TBL, waiters: [...W_SEL], lines, clientId: sendId });
    sendKey = '';
  } finally { sending = false; }
  toast(W_TBL + '-এর অর্ডার ক্যাশে পাঠানো হয়েছে!');
  WCART = [];
  rwcart();
  if (CURRENT_USER.role === 'cashier') {
    OPEN = await api('/orders/open');
    rlive();
  } else {
    await loadMySummary();
  }
});

/* ---------- all sales ---------- */
const hl = G(async () => {
  const [b, s] = await Promise.all([api('/bills'), api('/reports/bonus?from=' + iso(new Date().toLocaleDateString('en-CA')))]); H = b;
  $('hs').textContent = `আজ ${s.bills}টি বিল · মোট ${T(s.sales)} — সব বিল এখানে জমা থাকে (সর্বশেষ ১০০টি)`;
  $('hb').innerHTML = H.map((x, i) => `<tr><td><b>#${x.no}</b></td><td>${dt(x.createdAt)}</td><td>${e(x.tableNo || '-')}</td><td>${e(x.waiters.join(', ') || '-')}</td><td class="r"><b>${T(x.total)}</b></td><td class="r nw"><button class="sm" onclick="hp(${i})">প্রিন্ট</button> <button class="sm" onclick="he(${i})">এডিট</button> <button class="del" onclick="hd(${i})">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="6" class="mu pad">এখনো কোনো বিল নেই</td></tr>';
});
function ld(b) {
  cart = b.lines.map(l => ({ n: l.name, b: l.name.replace(/ \([^)]*\)$/, ''), p: l.price, q: l.qty, sp: l.special, pr: !!l.parcel }));
  sel = new Set(b.waiters); bill = b; rw(); rc(); ri(false);
}
const canLeave = () => !cart.length || !dirty || confirm('বর্তমান অর্ডারটি সেভ করা হয়নি। বাদ দিয়ে পুরনো বিল খুলবেন?');
function hp(i) { if (!canLeave()) return; ld(H[i]); go('bill'); setTimeout(() => window.print(), 150); }
function he(i) { if (!canLeave()) return; ld(H[i]); go('bill'); }

const hd = G(async i => {
  const x = H[i];
  if (!confirm(`বিল #${x.no} (${T(x.total)}) মুছবেন? এটা আর ফেরত আনা যাবে না।`)) return;
  await api('/bills/' + x._id, 'DELETE');
  if (bill && bill._id === x._id) { cart = []; sel.clear(); bill = null; rw(); rc(); }
  await hl(); toast('বিল #' + x.no + ' মোছা হয়েছে');
});

/* ---------- waiters ---------- */
const wp = G(async () => {
  const r = await api('/reports/waiters?from=' + iso($('rf').value) + '&to=' + iso($('rt').value));
  const by = Object.fromEntries(r.waiters.map(w => [w.name, w]));
  WD = W.map(w => ({ bonus: 0, sales: 0, bills: [], ...(by[w.name] || {}), name: w.name, id: w._id, waiterId: w.waiterId, active: w.active !== false }));
  $('ws').innerHTML = `<div class="st"><small>মোট বিক্রি</small><b>${T(r.totalSales)}</b></div><div class="st"><small>বিল সংখ্যা</small><b>${r.bills}</b></div><div class="st"><small>মোট ওয়েটার বোনাস</small><b>${T(WD.reduce((s, w) => s + w.bonus, 0))}</b></div>`;
  $('wt').innerHTML = WD.map(w => `<tr>
    <td><b>${e(w.name)}</b></td><td>${e(w.waiterId || '—')}</td><td>••••••</td>
    <td><span class="order-state ${w.active ? 'paid' : ''}">${w.active ? 'চালু' : 'বন্ধ'}</span></td>
    <td class="r">${w.bills.length}</td><td class="r">${T(w.sales)}</td><td class="r"><b class="bon">${T(w.bonus)}</b></td>
    <td class="r nw"><button class="sm" onclick="wd('${w.id}')">বিস্তারিত</button>
      <button class="sm" onclick="wresetpin('${w.id}')">নতুন PIN</button>
      <button class="sm" onclick="wsetactive('${w.id}',${!w.active})">${w.active ? 'বন্ধ করুন' : 'চালু করুন'}</button>
      <button class="del" onclick="wdel('${w.id}')">মুছুন</button></td>
    </tr>`).join('') || '<tr><td colspan="8" class="mu pad">কোনো ওয়েটার নেই — ওপরে নাম লিখে যোগ করুন</td></tr>';
  $('wdet').innerHTML = '';
});
function wd(id) {
  const w = WD.find(x => x.id === id);
  $('wdet').innerHTML = `<div class="card" style="padding:0"><div style="padding:14px 16px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3 style="margin:0">${e(w.name)} — বিক্রির তালিকা</h3><span>মোট বোনাস: <b class="bon">${T(w.bonus)}</b> · ${w.bills.length}টি বিল</span></div><div style="overflow:auto"><table><thead><tr><th>বিল</th><th>সময়</th><th class="r">বিল মোট</th><th class="r">তার বোনাস</th></tr></thead><tbody>` +
    (w.bills.map(b => `<tr><td>#${b.no}</td><td>${dt(b.at)}</td><td class="r">${T(b.total)}</td><td class="r"><b>${T(b.share)}</b>${b.with > 1 ? ` (${b.with} জনে ভাগ)` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="mu pad">এই সময়ে কোনো বিক্রি নেই</td></tr>') + `</tbody></table></div></div>`;
  $('wdet').scrollIntoView({ behavior: 'smooth' });
}
const wadd = G(async () => {
  const n = $('wn').value.trim();
  if (!n) throw new Error('ওয়েটারের নাম দিন');
  const credentials = await api('/waiters', 'POST', { name: n });
  $('wn').value = '';
  showWaiterCredential(n, credentials.waiterId, credentials.pin);
  await load(); await wp(); toast('ওয়েটার অ্যাকাউন্ট তৈরি হয়েছে');
});
function showWaiterCredential(name, waiterId, pin) {
  $('w-credential-name').textContent = name;
  $('w-credential-id').textContent = waiterId;
  $('w-credential-pin').textContent = pin;
  $('w-credential').hidden = false;
  $('w-credential').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function hideWaiterCredential() { $('w-credential').hidden = true; }
const wresetpin = G(async id => {
  const waiter = W.find(x => x._id === id);
  if (!confirm(waiter.name + '–এর PIN নতুন করে তৈরি করবেন? পুরনো PIN আর কাজ করবে না।')) return;
  const credentials = await api('/waiters/' + id + '/pin', 'POST', {});
  showWaiterCredential(waiter.name, credentials.waiterId, credentials.pin);
  await load(); await wp();
  toast('নতুন PIN তৈরি হয়েছে');
});
const wsetactive = G(async (id, active) => {
  const waiter = W.find(x => x._id === id);
  if (!confirm(waiter.name + (active ? '–এর অ্যাকাউন্ট চালু করবেন?' : '–এর অ্যাকাউন্ট বন্ধ করবেন?'))) return;
  await api('/waiters/' + id + '/status', 'PUT', { active });
  await load(); await wp();
  toast(active ? 'ওয়েটার অ্যাকাউন্ট চালু হয়েছে' : 'ওয়েটার অ্যাকাউন্ট বন্ধ হয়েছে');
});
const wdel = G(async id => {
  const w = WD.find(x => x.id === id); if (!confirm(w.name + ' কে তালিকা থেকে মুছবেন? (আগের বিল ঠিক থাকবে)')) return;
  await api('/waiters/' + id, 'DELETE'); sel.delete(w.name); await load(); await wp();
});

/* ---------- menu management ---------- */
const noPrice = m => !m.variants.length || m.variants.some(v => !(v.price > 0));
const count = c => M.filter(m => m.category === c).length;

function mp() {
  if (MC !== null && !CATS.includes(MC)) MC = null;
  const q = $('mq').value.trim().toLowerCase(), missing = M.filter(noPrice);
  $('npbox').hidden = !missing.length;
  $('npbox').innerHTML = `<b>${missing.length}টি আইটেমের দাম নেই</b><div>${missing.map(m => `<button onclick="iform('${m._id}')">${e(m.name)}<span>দাম দিন</span></button>`).join('')}</div>`;
  $('cs').innerHTML = `<button class="${MC === null ? 'on' : ''}" onclick="pick(-1)"><span>সব আইটেম</span><small>${M.length}</small></button>` +
    Object.keys(SECN).map(k => `<div class="sechead">${SECN[k]}</div>` + CATS.map((c, i) => [c, i]).filter(([c]) => (CSEC[c] || 'bangla') === k)
      .map(([c, i]) => `<button class="${MC === c ? 'on' : ''}" onclick="pick(${i})"><span>${e(c)}</span><small>${count(c)}</small></button>`).join('')).join('');
  $('mtitle').textContent = q ? 'খোঁজার ফলাফল' : MC === null ? 'সব আইটেম' : MC;
  $('cdel').hidden = MC === null || !!q;
  const show = M.filter(m => q ? ((m.code || '') + ' ' + m.name + ' ' + (m.nameEn || '') + ' ' + m.category).toLowerCase().includes(q) : MC === null || m.category === MC);
  const cs = CATS.filter(c => show.some(m => m.category === c) || (!q && (MC === c || MC === null)));
  $('pt').innerHTML = cs.map(c => {
    const l = show.filter(m => m.category === c).map(m => [m]).sort(byCode).map(([m]) => m);
    return `<div class="grp"><h4>${e(c)}<small>${l.length}টি</small><small class="lab">${SECN[CSEC[c] || 'bangla']}</small></h4>` + (l.map(m =>
      `<div class="mi"><span class="nm">${m.code ? `<span class="icode">${e(m.code)}</span>` : ''}${e(m.name)}${m.nameEn && m.nameEn.toLowerCase() !== m.name.toLowerCase() ? `<small class="en">${e(m.nameEn)}</small>` : ''}</span><i></i><span class="pr">${m.variants.map(v => `<span class="${v.price > 0 ? '' : 'np'}">${m.variants.length > 1 ? '<small>' + e(v.label) + '</small>' : ''}<b>${v.price > 0 ? v.price : 'দাম নেই'}</b></span>`).join('')}</span> <span class="acts"><button class="stb ${m.special ? 'on' : ''}" title="স্পেশাল" aria-pressed="${!!m.special}" onclick="spm('${m._id}')">★</button><button class="sm" onclick="iform('${m._id}')">এডিট</button><button class="del" onclick="idel('${m._id}')">মুছুন</button></span></div>`).join('')
      || '<p class="mu pad">এই ক্যাটাগরিতে এখনো আইটেম নেই — "+ নতুন আইটেম" চাপুন</p>') + `</div>`;
  }).join('') || '<p class="mu pad">কোনো আইটেম পাওয়া যায়নি</p>';
}

function pick(i) { MC = i < 0 ? null : CATS[i]; if (MC !== null) $('cn2s').value = CSEC[MC] || 'bangla'; $('mq').value = ''; fclose(); mp(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

function vr(label = '', price = '') {
  $('vrows').insertAdjacentHTML('beforeend', `<div class="vrw"><input class="vl" placeholder="সাইজ (যেমন হাফ/ফুল)" value="${e(label)}"><input class="vp" type="number" min="0" placeholder="দাম" value="${price}"><button class="del" onclick="vdel(this)">×</button></div>`);
  const r = $('vrows').lastElementChild; r.querySelector('.vl').value = label; r.querySelector('.vp').value = price;
}
function vdel(b) { b.parentElement.remove(); if (!$('vrows').children.length) vr(); }

function iform(id) {
  if (!CATS.length) return toast('আগে একটি ক্যাটাগরি যোগ করুন', 1);
  const m = M.find(x => x._id === id); ED = m ? m._id : null;
  $('pc').innerHTML = Object.keys(SECN).map(k => `<optgroup label="${SECN[k]}">` + CATS.filter(c => (CSEC[c] || 'bangla') === k).map(c => `<option>${e(c)}</option>`).join('') + '</optgroup>').join('');
  $('pc').value = m ? m.category : MC !== null ? MC : CATS[0];
  $('pcode').value = m ? (m.code || '') : nextCode($('pc').value);
  $('pen').value = m && m.nameEn ? m.nameEn : ''; $('pnote').value = m && m.note ? m.note : '';
  $('pn').value = m ? m.name : ''; $('ps').checked = !!(m && m.special); $('vrows').innerHTML = '';
  m && m.variants.length ? m.variants.forEach(v => vr(m.variants.length > 1 ? v.label : v.label === 'Full' ? '' : v.label, v.price || '')) : vr();
  $('ft').textContent = m ? 'আইটেম পরিবর্তন' : 'নতুন আইটেম'; $('fs').textContent = m ? 'পরিবর্তন সেভ করুন' : 'আইটেম যোগ করুন';
  $('fm').hidden = false; $('fm').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('pn').focus({ preventScroll: true });
}
// next free code for a category: keeps the category's letter prefix (B, L, D, J, P... or plain number) and continues the highest number used anywhere with that prefix
function nextCode(cat) {
  const keys = M.filter(m => m.category === cat).map(m => codeKey(m.code)).filter(Boolean);
  let prefix = null;
  if (keys.length) { const cnt = {}; keys.forEach(k => cnt[k[0]] = (cnt[k[0]] || 0) + 1); prefix = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]; }
  else if ((CSEC[cat] || 'bangla') === 'chinese') prefix = '';
  if (prefix === null) return '';
  const nums = M.map(m => codeKey(m.code)).filter(k => k && k[0] === prefix).map(k => k[1]);
  return prefix + ((nums.length ? Math.max(...nums) : 0) + 1);
}
function fclose() { $('fm').hidden = true; ED = null; }

let saving = false;
const padd = G(async () => {
  if (saving) return;
  const code = $('pcode').value.trim();
  const name = $('pn').value.trim(), category = $('pc').value;
  const rows = [...document.querySelectorAll('.vrw')].map(r => ({ label: r.querySelector('.vl').value.trim(), price: r.querySelector('.vp').value })).filter(v => v.label || v.price !== '');
  if (!name) throw new Error('আইটেমের নাম দিন');
  if (!rows.length || rows.some(v => !(+v.price > 0))) throw new Error('প্রতিটি সাইজের সঠিক দাম দিন');
  const body = { code, name, nameEn: $('pen').value.trim(), note: $('pnote').value.trim(), category, special: $('ps').checked, variants: rows.map(v => ({ label: v.label || 'Full', price: +v.price })) };
  const editing = ED;
  saving = true;
  try { await api(editing ? '/items/' + editing : '/items', editing ? 'PUT' : 'POST', body); } finally { saving = false; }
  MC = category; $('mq').value = ''; await load();
  if (editing) fclose(); else { $('pcode').value = nextCode(category); $('pn').value = ''; $('pen').value = ''; $('pnote').value = ''; $('ps').checked = false; $('vrows').innerHTML = ''; vr(); $('pc').value = category; $('pn').focus(); }
  toast(editing ? 'আইটেম আপডেট হয়েছে' : name + ' যোগ হয়েছে');
});

const spm = G(async id => {
  const m = M.find(x => x._id === id), on = !m.special;
  await api('/items/special', 'PUT', { name: m.name, special: on });
  M.forEach(x => { if (x.name === m.name) x.special = on; }); rm(); mp();
});

const idel = G(async id => {
  const m = M.find(x => x._id === id); if (!confirm(m.name + ' মেনু থেকে মুছবেন?')) return;
  await api('/items/' + id, 'DELETE'); if (ED === id) fclose(); await load(); toast('আইটেম মোছা হয়েছে');
});

/* categories */
const cadd = G(async () => {
  const name = $('cn2').value.trim(); if (!name) throw new Error('ক্যাটাগরির নাম দিন');
  await api('/categories', 'POST', { name, section: $('cn2s').value }); $('cn2').value = ''; MC = name; $('mq').value = ''; fclose(); await load(); toast('ক্যাটাগরি যোগ হয়েছে');
});

async function cremove(query) {
  await api('/categories?' + new URLSearchParams({ name: DC, ...query }), 'DELETE');
  $('dlg').close(); MC = null; fclose(); await load(); toast('ক্যাটাগরি মোছা হয়েছে');
}

const cdl = G(async () => {
  DC = MC; const n = count(DC);
  if (!n) { if (confirm(DC + ' ক্যাটাগরি মুছবেন?')) await cremove({}); return; }
  const others = CATS.filter(c => c !== DC);
  $('dt').textContent = DC + ' মুছবেন?'; $('dm').textContent = `এই ক্যাটাগরিতে ${n}টি আইটেম আছে।`;
  $('dmv').innerHTML = others.map(c => `<option>${e(c)}</option>`).join('');
  $('dmv').closest('.f').hidden = !others.length; $('dlg').showModal();
});

const cdgo = G(async withItems => {
  if (withItems && !confirm(`${DC} ও এর ${count(DC)}টি আইটেম স্থায়ীভাবে মুছবেন?`)) return;
  await cremove(withItems ? { withItems: 1 } : { moveTo: $('dmv').value });
});

boot();