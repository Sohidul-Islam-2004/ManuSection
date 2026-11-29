const api = (u, m = 'GET', b) => fetch('/api' + u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'সমস্যা হয়েছে'); return d; });
const $ = id => document.getElementById(id);
const e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const T = n => '৳' + (Math.round(n * 100) / 100).toLocaleString('en-US'), dt = d => new Date(d).toLocaleString('en-GB');
const iso = v => new Date(v + 'T00:00:00').toISOString();
let MC = null, ED = null, DC = null;
let M = [], W = [], CATS = [], sel = new Set(), cart = [], bill = null, dirty = true, Q = '', IO, H = [], WD = [], tm;
function toast(m, bad) { const t = $('toast'); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tm); tm = setTimeout(() => t.className = '', 2600); }
const G = f => async (...a) => { try { await f(...a); } catch (x) { toast(/E11000/.test(x.message) ? 'এই নামে আগেই আছে' : x.message, 1); } };

const load = G(async () => { [M, W, CATS] = await Promise.all([api('/menu'), api('/waiters'), api('/categories')]); rm(); rw(); mp(); });
function init() { $('rf').value = $('rt').value = new Date().toLocaleDateString('en-CA'); rc(); load(); }
const PG = ['bill', 'hist', 'wtr', 'menu'];
function go(p) {
  PG.forEach(x => { $('pg-' + x).hidden = x !== p; $('n-' + x).classList.toggle('on', x === p); });
  document.querySelector('.mbar').hidden = p !== 'bill';
  if (p === 'hist') hl(); if (p === 'wtr') wp(); if (p === 'menu') mp(); window.scrollTo(0, 0); return false;
}

/* ---------- billing: menu ---------- */
function rm() {
  const q = Q.toLowerCase(), L = c => M.map((m, i) => [m, i]).filter(([m]) => m.category === c && m.name.toLowerCase().includes(q)), cs = CATS.filter(c => L(c).length);
  $('tabs').innerHTML = cs.map(c => `<a data-c="${e(c)}" onclick="return jc(this)">${e(c)}<small>${L(c).length}</small></a>`).join('');
  $('grid').innerHTML = cs.map(c => {
    const l = L(c), lab = l.reduce((a, [m]) => m.variants.length > a.length ? m.variants.map(v => v.label) : a, []);
    return `<section class="cat" data-c="${e(c)}"><h2>${e(c)}<small>${lab.length > 1 ? e(lab.join(' / ')) : ''}</small></h2><div class="its">` +
      l.map(([m, i]) => `<div class="it"><span class="nm">${m.special ? '<em>★</em> ' : ''}${e(m.name)}</span><i></i><span class="pv">${m.variants.map((v, j) => `<button onclick="add(${i},${j})">${m.variants.length > 1 ? '<small>' + e(v.label) + '</small>' : ''}${v.price || '?'}</button>`).join('')}</span></div>`).join('') + '</div></section>';
  }).join('') || '<p class="mu pad">কোনো আইটেম পাওয়া যায়নি</p>';
  IO && IO.disconnect();
  IO = new IntersectionObserver(es => es.forEach(x => {
    if (!x.isIntersecting) return;
    document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.c === x.target.dataset.c));
    const a = document.querySelector('#tabs a.on'); if (a) $('tabs').scrollTo({ left: a.offsetLeft - 80, behavior: 'smooth' });
  }), { rootMargin: '-140px 0px -70% 0px' });
  document.querySelectorAll('.cat').forEach(s => IO.observe(s));
}
function jc(a) { [...document.querySelectorAll('.cat')].find(s => s.dataset.c === a.dataset.c).scrollIntoView({ behavior: 'smooth' }); return false; }

/* ---------- billing: waiters (select from existing) ---------- */
function rw() {
  $('wl').innerHTML = W.length ? W.map((w, i) => `<label><input type="checkbox" ${sel.has(w.name) ? 'checked' : ''} onchange="tw(${i})"><span>${e(w.name)}</span></label>`).join('')
    : '<a class="lk" onclick="return go(\'wtr\')">আগে ওয়েটার যোগ করুন →</a>';
}
function tw(i) { const n = W[i].name; sel.has(n) ? sel.delete(n) : sel.add(n); ri(); }

/* ---------- billing: cart ---------- */
function add(i, j) {
  const m = M[i], v = m.variants[j], n = m.name + (m.variants.length > 1 ? ' (' + v.label + ')' : '');
  const f = cart.find(x => x.n === n && x.p === v.price);
  f ? f.q++ : cart.push({ n, b: m.name, p: v.price, q: 1, sp: m.special });
  rc();
}
function ac() {
  const n = $('cn').value.trim(), p = +$('cp').value; if (!n) return;
  const known = M.find(m => m.name === n);
  cart.push({ n, b: n, p, q: 1, sp: known ? known.special : false });
  $('cn').value = $('cp').value = ''; rc();
}
function qy(i, d) { cart[i].q += d; if (cart[i].q < 1) cart.splice(i, 1); rc(); }
function rc() {
  $('cb').innerHTML = cart.map((x, i) => `<div class="ln"><div class="lt"><span><button class="stb ${x.sp ? 'on' : ''}" title="★ স্পেশাল: ওয়েটার প্রতি পিসে ৫ টাকা পায়" onclick="sp(${i},${!x.sp})">★</button>${e(x.n)}</span><button class="x" onclick="cart.splice(${i},1);rc()" aria-label="সরান">×</button></div>
<div class="lm"><span class="stp"><button onclick="qy(${i},-1)">−</button><b>${x.q}</b><button onclick="qy(${i},1)">+</button></span>×<input type="number" min="0" value="${x.p}" onchange="cart[${i}].p=+this.value;rc()"><b class="t">${T(x.p * x.q)}</b></div></div>`).join('') || '<div class="emp">মেনু থেকে দামে ট্যাপ করে আইটেম যোগ করুন</div>';
  ri();
}
async function sp(i, on) {
  const b = cart[i].b;
  cart.forEach(x => { if (x.b === b) x.sp = on; }); M.forEach(m => { if (m.name === b) m.special = on; });
  rc(); rm(); try { await api('/items/special', 'PUT', { name: b, special: on }); } catch (x) { toast(x.message, 1); }
}
function calc() {
  const t = cart.reduce((s, x) => s + x.p * x.q, 0), sq = cart.reduce((s, x) => s + (x.sp ? x.q : 0), 0);
  const ot = cart.reduce((s, x) => s + (x.sp ? 0 : x.p * x.q), 0), bl = Math.floor(ot / 500);
  return { t, sq, ot, bl, b: sq * 5 + bl * 5 };
}
function ri(d = true) {
  dirty = d;
  const k = calc(), ws = [...sel], n = cart.reduce((s, x) => s + x.q, 0);
  $('ono').textContent = bill ? '#' + bill.no : '(নতুন)'; $('tt').textContent = T(k.t);
  $('mt').textContent = T(k.t); $('mn').textContent = n + ' আইটেম · বিল দেখুন';
  $('bn').textContent = `ওয়েটার বোনাস ${T(k.b)}` + (ws.length ? ` · জনপ্রতি ${T(k.b / ws.length)} (${ws.length} জন)` : ' · ওয়েটার বাছুন') + ' — কাস্টমারের বিলে আসবে না';
  const when = new Date(bill ? bill.createdAt : Date.now());
  const rows = cart.map(x => `<div class="li"><div>${e(x.n)}</div><div class="rw"><span>${x.q} × ${x.p}</span><span>${x.p * x.q}</span></div></div>`).join('');
  $('inv').innerHTML = `<div class="hd"><div class="n1">FOOD PLACE</div><div class="n2">RESTAURANT &amp; PARTY CENTER</div><div class="ad">প্রধান সড়ক, কোনাপাড়া পাড়াডগাইর, ডেমরা, ঢাকা<br>01931-905088, 01991-660265</div></div>
<div class="meta"><div class="rw"><b>বিল #${bill ? bill.no : '—'}</b><span>${when.toLocaleDateString('en-GB')} ${when.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span></div><div>ওয়েটার: ${e(ws.join(', ') || '-')}</div></div>
<div class="rw th"><span>আইটেম (পিস × দাম)</span><span>টাকা</span></div>${rows}
<div class="rw sum"><span>মোট পিস</span><span>${n}</span></div><div class="rw gt"><span>সর্বমোট</span><span>${T(k.t)}</span></div><div class="ft">ধন্যবাদ, আবার আসবেন!</div>`;
}
async function pr() {
  try {
    if (!cart.length) return toast('আগে আইটেম যোগ করুন', 1);
    if (!sel.size && !confirm('কোনো ওয়েটার বাছা হয়নি। তবুও সেভ করবেন?')) return;
    if (dirty || !bill) {
      const body = { waiters: [...sel], lines: cart.map(x => ({ name: x.n, price: x.p, qty: x.q, special: x.sp })) };
      bill = await api(bill ? '/bills/' + bill._id : '/bills', bill ? 'PUT' : 'POST', body);
      toast('বিল #' + bill.no + ' সেভ হয়েছে');
    }
    ri(false); window.print();
  } catch (x) { toast(x.message, 1); }
}
function nb() {
  if (cart.length && !confirm('নতুন বিল শুরু করবেন? বর্তমান বিল মুছে যাবে (সেভ না করা থাকলে)।')) return;
  cart = []; sel.clear(); bill = null; rw(); rc();
}

/* ---------- all sales ---------- */
const hl = G(async () => {
  const [b, s] = await Promise.all([api('/bills'), api('/reports/bonus')]); H = b;
  $('hs').textContent = `আজ ${s.bills}টি বিল · মোট ${T(s.sales)} — সব বিল এখানে জমা থাকে (সর্বশেষ ১০০টি)`;
  $('hb').innerHTML = H.map((x, i) => `<tr><td><b>#${x.no}</b></td><td>${dt(x.createdAt)}</td><td>${e(x.waiters.join(', ') || '-')}</td><td class="r"><b>${T(x.total)}</b></td><td class="r nw"><button class="sm" onclick="hp(${i})">প্রিন্ট</button> <button class="sm" onclick="he(${i})">এডিট</button> <button class="del" onclick="hd(${i})">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="5" class="mu pad">এখনো কোনো বিল নেই</td></tr>';
});
function ld(b) {
  cart = b.lines.map(l => ({ n: l.name, b: l.name.replace(/ \([^)]*\)$/, ''), p: l.price, q: l.qty, sp: l.special }));
  sel = new Set(b.waiters); bill = b; rw(); rc(); ri(false);
}
function hp(i) { ld(H[i]); go('bill'); setTimeout(() => window.print(), 150); }
function he(i) { ld(H[i]); go('bill'); }

const hd = G(async i => {
  const x = H[i];
  if (!confirm(`বিল #${x.no} (${T(x.total)}) মুছবেন? এটা আর ফেরত আনা যাবে না।`)) return;
  await api('/bills/' + x._id, 'DELETE');
  if (bill && bill._id === x._id) { cart = []; sel.clear(); bill = null; rw(); rc(); } // it was open in the order box
  await hl(); toast('বিল #' + x.no + ' মোছা হয়েছে');
});

/* ---------- waiters ---------- */
const wp = G(async () => {
  const r = await api('/reports/waiters?from=' + iso($('rf').value) + '&to=' + iso($('rt').value));
  const by = Object.fromEntries(r.waiters.map(w => [w.name, w]));
  WD = W.map(w => ({ bonus: 0, sales: 0, bills: [], ...(by[w.name] || {}), name: w.name, id: w._id }));
  $('ws').innerHTML = `<div class="st"><small>মোট বিক্রি</small><b>${T(r.totalSales)}</b></div><div class="st"><small>বিল সংখ্যা</small><b>${r.bills}</b></div><div class="st"><small>মোট ওয়েটার বোনাস</small><b>${T(WD.reduce((s, w) => s + w.bonus, 0))}</b></div>`;
  $('wt').innerHTML = WD.map(w => `<tr><td><b>${e(w.name)}</b></td><td class="r">${w.bills.length}</td><td class="r">${T(w.sales)}</td><td class="r"><b class="bon">${T(w.bonus)}</b></td><td class="r nw"><button class="sm" onclick="wd('${w.id}')">বিস্তারিত</button> <button class="del" onclick="wdel('${w.id}')">মুছুন</button></td></tr>`).join('') || '<tr><td colspan="5" class="mu pad">কোনো ওয়েটার নেই — ওপরে নাম লিখে যোগ করুন</td></tr>';
  $('wdet').innerHTML = '';
});
function wd(id) {
  const w = WD.find(x => x.id === id);
  $('wdet').innerHTML = `<div class="card" style="padding:0"><div style="padding:14px 16px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3 style="margin:0">${e(w.name)} — বিক্রির তালিকা</h3><span>মোট বোনাস: <b class="bon">${T(w.bonus)}</b> · ${w.bills.length}টি বিল</span></div><div style="overflow:auto"><table><thead><tr><th>বিল</th><th>সময়</th><th class="r">বিল মোট</th><th class="r">তার বোনাস</th></tr></thead><tbody>` +
    (w.bills.map(b => `<tr><td>#${b.no}</td><td>${dt(b.at)}</td><td class="r">${T(b.total)}</td><td class="r"><b>${T(b.share)}</b>${b.with > 1 ? ` <span class="mu">(${b.with} জনে ভাগ)</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="mu pad">এই সময়ে কোনো বিক্রি নেই</td></tr>') + '</tbody></table></div></div>';
  $('wdet').scrollIntoView({ behavior: 'smooth' });
}
const wadd = G(async () => {
  const n = $('wn').value.trim(); if (!n) return;
  await api('/waiters', 'POST', { name: n }); $('wn').value = ''; await load(); await wp(); toast('ওয়েটার যোগ হয়েছে');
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
  $('cs').innerHTML = [`<button class="${MC === null ? 'on' : ''}" onclick="pick(-1)"><span>সব আইটেম</span><small>${M.length}</small></button>`,
    ...CATS.map((c, i) => `<button class="${MC === c ? 'on' : ''}" onclick="pick(${i})"><span>${e(c)}</span><small>${count(c)}</small></button>`)].join('');
  $('mtitle').textContent = q ? 'খোঁজার ফলাফল' : MC === null ? 'সব আইটেম' : MC;
  $('cdel').hidden = MC === null || !!q;
  const show = M.filter(m => q ? (m.name + ' ' + m.category).toLowerCase().includes(q) : MC === null || m.category === MC);
  const cs = CATS.filter(c => show.some(m => m.category === c) || (!q && (MC === c || MC === null)));
  $('pt').innerHTML = cs.map(c => {
    const l = show.filter(m => m.category === c);
    return `<div class="grp"><h4>${e(c)}<small>${l.length}টি</small></h4>` + (l.map(m =>
      `<div class="mi"><span class="nm">${e(m.name)}</span><i></i><span class="pr">${m.variants.map(v => `<span class="${v.price > 0 ? '' : 'np'}">${m.variants.length > 1 ? '<small>' + e(v.label) + '</small>' : ''}${v.price > 0 ? v.price : 'দাম নেই'}</span>`).join('')}</span>
<span class="acts"><button class="stb ${m.special ? 'on' : ''}" title="স্পেশাল" aria-pressed="${!!m.special}" onclick="spm('${m._id}')">★</button><button class="sm" onclick="iform('${m._id}')">এডিট</button><button class="del" onclick="idel('${m._id}')">মুছুন</button></span></div>`).join('')
      || '<p class="mu pad">এই ক্যাটাগরিতে এখনো আইটেম নেই — "+ নতুন আইটেম" চাপুন</p>') + '</div>';
  }).join('') || '<p class="mu pad">কোনো আইটেম পাওয়া যায়নি</p>';
}
function pick(i) { MC = i < 0 ? null : CATS[i]; $('mq').value = ''; fclose(); mp(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

/* item form (add + edit) */
function vr(label = '', price = '') {
  $('vrows').insertAdjacentHTML('beforeend', '<div class="vrw"><input class="vl" placeholder="সাইজ (যেমন Half, Full, 1:2)"><input class="vp" type="number" min="1" inputmode="decimal" placeholder="দাম"><button class="x" title="সাইজ সরান" onclick="vdel(this)">×</button></div>');
  const r = $('vrows').lastElementChild; r.querySelector('.vl').value = label; r.querySelector('.vp').value = price;
}
function vdel(b) { b.parentElement.remove(); if (!$('vrows').children.length) vr(); }
function iform(id) {
  if (!CATS.length) return toast('আগে একটি ক্যাটাগরি যোগ করুন', 1);
  const m = M.find(x => x._id === id); ED = m ? m._id : null;
  $('pc').innerHTML = CATS.map(c => `<option>${e(c)}</option>`).join('');
  $('pc').value = m ? m.category : MC !== null ? MC : CATS[0];
  $('pn').value = m ? m.name : ''; $('ps').checked = !!(m && m.special); $('vrows').innerHTML = '';
  m && m.variants.length ? m.variants.forEach(v => vr(m.variants.length > 1 ? v.label : v.label === 'Full' ? '' : v.label, v.price || '')) : vr();
  $('ft').textContent = m ? 'আইটেম পরিবর্তন' : 'নতুন আইটেম'; $('fs').textContent = m ? 'পরিবর্তন সেভ করুন' : 'আইটেম যোগ করুন';
  $('fm').hidden = false; $('fm').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('pn').focus({ preventScroll: true });
}
function fclose() { $('fm').hidden = true; ED = null; }
let saving = false;
const padd = G(async () => {
  if (saving) return;
  const name = $('pn').value.trim(), category = $('pc').value;
  const rows = [...document.querySelectorAll('.vrw')].map(r => ({ label: r.querySelector('.vl').value.trim(), price: r.querySelector('.vp').value })).filter(v => v.label || v.price !== '');
  if (!name) throw new Error('আইটেমের নাম দিন');
  if (!rows.length || rows.some(v => !(+v.price > 0))) throw new Error('প্রতিটি সাইজের সঠিক দাম দিন');
  const body = { name, category, special: $('ps').checked, variants: rows.map(v => ({ label: v.label || 'Full', price: +v.price })) };
  const editing = ED;
  saving = true;
  try { await api(editing ? '/items/' + editing : '/items', editing ? 'PUT' : 'POST', body); } finally { saving = false; }
  MC = category; $('mq').value = ''; await load();
  if (editing) fclose(); else { $('pn').value = ''; $('ps').checked = false; $('vrows').innerHTML = ''; vr(); $('pc').value = category; $('pn').focus(); }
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
  await api('/categories', 'POST', { name }); $('cn2').value = ''; MC = name; $('mq').value = ''; fclose(); await load(); toast('ক্যাটাগরি যোগ হয়েছে');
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
init();