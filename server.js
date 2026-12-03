require('dotenv').config();
require('dns').setServers(['8.8.8.8', '1.1.1.1']);

const express = require('express'),
  mongoose = require('mongoose'),
  path = require('path'),
  crypto = require('crypto');
const { Schema, model } = mongoose;

const SECTIONS = ['bangla', 'chinese']; // মেনুর দুটি সেকশন: বাংলা খাবার ও চাইনিজ
const Item = model('Item', new Schema({
  code: String, // কোড লিখলেই আইটেম আসে (যেমন 52, B1, L20)
  name: String,
  nameEn: { type: String, default: '' },
  note: { type: String, default: '' }, // সেট/কম্বোর ভেতরে কী কী আছে
  category: String,
  section: { type: String, enum: SECTIONS, default: 'bangla' },
  special: { type: Boolean, default: false },
  variants: [{ label: String, price: Number, _id: false }]
}));
const Waiter = model('Waiter', new Schema({
  name: { type: String, unique: true, trim: true },
  waiterId: { type: String, unique: true, sparse: true },
  pinHash: { type: String, select: false },
  active: { type: Boolean, default: true },
  passwordHash: { type: String, select: false }
}));
const Category = model('Category', new Schema({ name: { type: String, unique: true }, section: { type: String, enum: SECTIONS, default: 'bangla' } }));
const Counter = model('Counter', new Schema({ _id: String, n: Number }));
const billSchema = new Schema({
  no: Number,
  tableNo: { type: String, default: '' },
  status: { type: String, default: 'paid' }, // 'open' = running table, 'paid' = completed bill
  rev: { type: Number, default: 0 }, // goes up every time a waiter adds to an open table
  waiters: [String],
  lines: [{ name: String, price: Number, qty: Number, special: Boolean, parcel: { type: Boolean, default: false }, _id: false }],
  total: Number,
  bonus: { specialQty: Number, otherSales: Number, parcelSales: Number, blocks: Number, amount: Number, each: Number },
  claimBy: String, // cashier who opened this running table (soft lock)
  claimAt: Date,
  createdAt: { type: Date, default: Date.now }
});
// only one running order per table, even when two waiters send at the same moment
billSchema.index({ tableNo: 1 }, { unique: true, partialFilterExpression: { status: 'open' }, collation: { locale: 'en', strength: 2 } });
const Bill = model('Bill', billSchema);
Bill.on('index', err => { if (err) console.error('Open-table index not built (duplicate open tables exist?):', err.message); });
// remembers each waiter send for 6 hours so a double tap or retry is not added twice
const Sent = model('Sent', new Schema({ _id: String, createdAt: { type: Date, default: Date.now, expires: 21600 } }));

// Bonus rule: Parcel items are excluded from waiter bonus.
// 5 tk per piece of non-parcel special items + 5 tk per full 500 tk of non-parcel other sales.
function calc(lines, waiters) {
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const parcelSales = lines.reduce((s, l) => s + (l.parcel ? l.price * l.qty : 0), 0);
  const specialQty = lines.reduce((s, l) => s + (!l.parcel && l.special ? l.qty : 0), 0);
  const otherSales = lines.reduce((s, l) => s + (!l.parcel && !l.special ? l.price * l.qty : 0), 0);
  const blocks = Math.floor(otherSales / 500);
  const amount = waiters.length ? (specialQty * 5 + blocks * 5) : 0;
  return {
    total,
    bonus: { specialQty, otherSales, parcelSales, blocks, amount, each: waiters.length ? amount / waiters.length : 0 }
  };
}

function clean(b) {
  const lines = (b.lines || []).map(l => ({
    name: String(l.name),
    price: +l.price || 0,
    qty: Math.max(1, +l.qty || 1),
    special: !!l.special,
    parcel: !!l.parcel
  }));
  const waiters = [...new Set((b.waiters || []).map(String).filter(Boolean))];
  const tableNo = String(b.tableNo || '').trim();
  const status = b.status === 'open' ? 'open' : 'paid';
  return { waiters, lines, tableNo, status, ...calc(lines, waiters) };
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
const ah = fn => (req, res) => fn(req, res).catch(e => res.status(500).json({ error: e.message }));

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const PASSWORD_ITERATIONS = 210000;
if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET is not set; sessions will expire when the server restarts.');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, 32, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = crypto.pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, 32, 'sha256').toString('hex');
  const a = Buffer.from(actual, 'hex'), b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function safeEqualText(a, b) {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function readSession(req) {
  const cookie = String(req.headers.cookie || '').split(';').map(x => x.trim())
    .find(x => x.startsWith('foodplace_session='));
  if (!cookie) return null;
  const [payload, signature] = cookie.slice('foodplace_session='.length).split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest();
  let actual;
  try { actual = Buffer.from(signature, 'base64url'); } catch (_) { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const user = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!user.id || !user.name || !['cashier', 'waiter'].includes(user.role) || user.exp < Date.now()) return null;
    return user;
  } catch (_) { return null; }
}

function makeSession(user) {
  const payload = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + SESSION_TTL_SECONDS * 1000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

const loginFailures = new Map();
function authMiddleware(req, res, next) {
  if (req.path === '/auth/login' || req.path === '/auth/logout') return next();
  req.user = readSession(req);
  if (req.path === '/auth/session') return next();
  if (!req.user) return res.status(401).json({ error: 'লগইন সেশন শেষ হয়েছে। আবার লগইন করুন।' });

  const waiterAllowed = (req.method === 'GET' && ['/menu', '/categories', '/my/summary'].includes(req.path)) ||
    (req.method === 'POST' && req.path === '/orders/table');
  if (req.user.role !== 'cashier' && !waiterAllowed)
    return res.status(403).json({ error: 'এই অংশটি ব্যবহারের অনুমতি নেই' });
  if (req.user.role !== 'waiter') return next();
  Waiter.exists({ _id: req.user.id, name: req.user.name, active: { $ne: false } }).then(found => {
    if (!found) return res.status(401).json({ error: 'এই ওয়েটার অ্যাকাউন্টটি আর সক্রিয় নেই' });
    next();
  }).catch(next);
}

app.use('/api', authMiddleware);

app.get('/api/auth/session', (req, res) => res.json({
  user: req.user ? { name: req.user.name, role: req.user.role, waiterId: req.user.waiterId } : null
}));

app.post('/api/auth/login', ah(async (req, res) => {
  const ip = req.ip || 'unknown';
  const attempts = loginFailures.get(ip) || { count: 0, until: 0 };
  if (attempts.until > Date.now()) return res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });

  const role = req.body.role;
  if (role !== undefined && !['cashier', 'waiter'].includes(role))
    return res.status(400).json({ error: 'লগইনের ধরন সঠিক নয়' });
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!username || !password) return res.status(400).json({ error: 'লগইন তথ্য দিন' });
  if (username.length > 100 || password.length > 256)
    return res.status(400).json({ error: 'লগইন তথ্যের দৈর্ঘ্য সঠিক নয়' });

  let user = null;
  const cashierUsername = String(process.env.CASHIER_USERNAME || '').trim();
  const cashierPassword = String(process.env.CASHIER_PASSWORD || '');
  if (role !== 'waiter' && cashierUsername && username.toLowerCase() === cashierUsername.toLowerCase() &&
    safeEqualText(password, cashierPassword)) {
    user = { id: 'cashier', name: cashierUsername, role: 'cashier' };
  } else if (role !== 'cashier') {
    let waiter = await Waiter.findOne({ waiterId: same(username) }).select('+pinHash +passwordHash');
    let validPin = waiter && waiter.pinHash && verifyPassword(password, waiter.pinHash);
    if (!waiter) {
      waiter = await Waiter.findOne({ name: same(username), waiterId: { $exists: false } }).select('+pinHash +passwordHash');
    }
    const validLegacyPassword = waiter && !waiter.pinHash && !waiter.waiterId &&
      verifyPassword(password, waiter.passwordHash);
    if (waiter && waiter.active !== false && (validPin || validLegacyPassword))
      user = { id: String(waiter._id), name: waiter.name, role: 'waiter', waiterId: waiter.waiterId };
  }
  if (!user) {
    attempts.count += 1;
    if (attempts.count >= 8) { attempts.count = 0; attempts.until = Date.now() + 10 * 60 * 1000; }
    loginFailures.set(ip, attempts);
    return res.status(401).json({ error: 'লগইন নাম অথবা পাসওয়ার্ড সঠিক নয়' });
  }

  loginFailures.delete(ip);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  const cookie = `foodplace_session=${makeSession(user)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
  res.setHeader('Set-Cookie', cookie);
  res.json({ user: { name: user.name, role: user.role, waiterId: user.waiterId } });
}));

app.post('/api/auth/logout', (req, res) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `foodplace_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
  res.json({ ok: true });
});

// Menu
app.get('/api/menu', ah(async (req, res) => res.json(await Item.find().sort('_id'))));

function cleanItem(b) {
  const code = String(b.code || '').trim();
  const name = String(b.name || '').trim(),
    category = String(b.category || '').trim();
  const variants = (Array.isArray(b.variants) ? b.variants : []).map(v => ({
    label: String(v.label || '').trim() || 'Full',
    price: +v.price
  }));
  let error = '';
  if (!name) error = 'আইটেমের নাম দিন';
  else if (!category) error = 'ক্যাটাগরি বাছুন';
  else if (!variants.length || variants.some(v => !(v.price > 0))) error = 'প্রতিটি সাইজের সঠিক দাম দিন';
  else if (new Set(variants.map(v => v.label.toLowerCase())).size !== variants.length) error = 'একই সাইজ দুইবার দেওয়া হয়েছে';
  return { error, data: { code, name, nameEn: String(b.nameEn || '').trim(), note: String(b.note || '').trim(), category, special: !!b.special, variants } };
}

const same = s => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
async function sectionOf(name) {
  const c = await Category.findOne({ name }).lean();
  if (c && c.section) return c.section;
  const it = await Item.findOne({ category: name }).lean();
  return (it && it.section) || 'bangla';
}
const keepCategory = async name => Category.updateOne({ name }, { $setOnInsert: { section: await sectionOf(name) } }, { upsert: true });

async function saveItem(req, res, id) {
  const { error, data } = cleanItem(req.body);
  if (error) return res.status(400).json({ error });
  const dup = await Item.findOne({ name: same(data.name), category: data.category });
  if (dup && String(dup._id) !== id) return res.status(400).json({ error: 'এই ক্যাটাগরিতে এই নামের আইটেম আগেই আছে' });
  if (data.code) { // কোড অবশ্যই ইউনিক, না হলে কোড লিখে ভুল আইটেম আসবে
    const cd = await Item.findOne({ code: same(data.code) });
    if (cd && String(cd._id) !== id) return res.status(400).json({ error: `কোড ${data.code} আগেই "${cd.name}" আইটেমে ব্যবহার হচ্ছে` });
  }
  data.section = await sectionOf(data.category);
  if (!id) return res.json(await Item.create(data));
  const old = await Item.findById(id);
  if (!old) return res.status(404).json({ error: 'আইটেমটি পাওয়া যায়নি' });
  await keepCategory(old.category);
  res.json(await Item.findByIdAndUpdate(id, data, { new: true }));
}

app.post('/api/items', ah((req, res) => saveItem(req, res)));
app.put('/api/items/special', ah(async (req, res) => {
  await Item.updateMany({ name: req.body.name }, { special: !!req.body.special });
  res.json({ ok: true });
}));
app.put('/api/items/:id', ah((req, res) => saveItem(req, res, req.params.id)));
app.delete('/api/items/:id', ah(async (req, res) => {
  const it = await Item.findByIdAndDelete(req.params.id);
  if (it) await keepCategory(it.category);
  res.json({ ok: true });
}));

// Waiters
app.get('/api/waiters', ah(async (req, res) => res.json(await Waiter.find().sort('_id'))));
async function newWaiterId() {
  const counter = await Counter.findOneAndUpdate(
    { _id: 'waiter' }, { $inc: { n: 1 } }, { upsert: true, new: true }
  );
  return String(counter.n).padStart(3, '0');
}
function newWaiterPin() {
  return String(crypto.randomInt(100000, 1000000));
}
app.post('/api/waiters', ah(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'ওয়েটারের নাম দিন' });
  if (name.length > 100) return res.status(400).json({ error: 'ওয়েটারের নাম ১০০ অক্ষরের মধ্যে দিন' });
  if (await Waiter.exists({ name: same(name) }))
    return res.status(400).json({ error: 'এই নামে ওয়েটার অ্যাকাউন্ট আগে থেকেই আছে' });
  const waiterId = await newWaiterId();
  const pin = newWaiterPin();
  const waiter = await Waiter.create({ name, waiterId, pinHash: hashPassword(pin) });
  res.status(201).json({ _id: waiter._id, name: waiter.name, waiterId, pin, active: waiter.active });
}));
app.post('/api/waiters/:id/pin', ah(async (req, res) => {
  const waiter = await Waiter.findById(req.params.id);
  if (!waiter) return res.status(404).json({ error: 'ওয়েটার পাওয়া যায়নি' });
  if (!waiter.waiterId) waiter.waiterId = await newWaiterId();
  const pin = newWaiterPin();
  waiter.pinHash = hashPassword(pin);
  await waiter.save();
  res.json({ waiterId: waiter.waiterId, pin });
}));
app.put('/api/waiters/:id/status', ah(async (req, res) => {
  if (typeof req.body.active !== 'boolean') return res.status(400).json({ error: 'সঠিক অ্যাকাউন্ট অবস্থা দিন' });
  const waiter = await Waiter.findByIdAndUpdate(req.params.id, { active: req.body.active }, { new: true });
  if (!waiter) return res.status(404).json({ error: 'ওয়েটার পাওয়া যায়নি' });
  res.json({ active: waiter.active });
}));
app.delete('/api/waiters/:id', ah(async (req, res) => {
  await Waiter.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

// Open Table Orders (Waiter App -> Cashier)
app.get('/api/orders/open', ah(async (req, res) => {
  res.json(await Bill.find({ status: 'open' }).sort('createdAt'));
}));

app.get('/api/my/summary', ah(async (req, res) => {
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00`) : new Date(new Date().setHours(0, 0, 0, 0));
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999`) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
    return res.status(400).json({ error: 'সঠিক তারিখের সীমা বাছুন' });
  const bills = await Bill.find({
    waiters: req.user.name,
    $or: [
      { status: 'open' },
      { status: 'paid', createdAt: { $gte: from, $lte: to } }
    ]
  }).sort('-createdAt');
  const paid = bills.filter(b => b.status === 'paid');
  const open = bills.filter(b => b.status === 'open');
  res.json({
    from, to,
    paidCount: paid.length,
    paidSales: paid.reduce((sum, b) => sum + (b.total || 0), 0),
    bonus: paid.reduce((sum, b) => sum + ((b.bonus && b.bonus.each) || 0), 0),
    openCount: open.length,
    openTotal: open.reduce((sum, b) => sum + (b.total || 0), 0),
    orders: bills.map(b => ({
      id: b._id, no: b.no, tableNo: b.tableNo, status: b.status,
      createdAt: b.createdAt, total: b.total,
      bonus: b.status === 'paid' ? ((b.bonus && b.bonus.each) || 0) : 0,
      waiterCount: (b.waiters || []).length,
      items: (b.lines || []).map(line => ({
        name: line.name, qty: line.qty, price: line.price, parcel: !!line.parcel
      }))
    }))
  });
}));

app.post('/api/orders/table', ah(async (req, res) => {
  const body = { ...req.body, status: 'open' };
  if (req.user.role === 'waiter') body.waiters = [req.user.name];
  const d = clean(body);
  if (!d.tableNo) return res.status(400).json({ error: 'টেবিল নম্বর বাছুন' });
  if (!d.lines.length) return res.status(400).json({ error: 'আগে আইটেম যোগ করুন' });

  const cid = String(req.body.clientId || '').slice(0, 80);
  if (cid) {
    try { await Sent.create({ _id: cid }); }
    catch (x) {
      if (x.code === 11000) return res.json(await Bill.findOne({ status: 'open', tableNo: same(d.tableNo) }) || { ok: true, duplicate: true });
      throw x;
    }
  }
  try {
    for (let n = 0; n < 6; n++) {
      const existing = await Bill.findOne({ status: 'open', tableNo: same(d.tableNo) });
      if (!existing) {
        try { return res.json(await Bill.create(d)); }
        catch (x) { if (x.code === 11000) continue; throw x; } // another waiter created it first: merge into theirs
      }
      const lines = existing.lines.map(l => ({ name: l.name, price: l.price, qty: l.qty, special: l.special, parcel: !!l.parcel }));
      d.lines.forEach(nl => {
        const match = lines.find(el => el.name === nl.name && el.price === nl.price && !!el.parcel === !!nl.parcel);
        if (match) match.qty += nl.qty; else lines.push({ ...nl });
      });
      const waiters = [...new Set([...existing.waiters, ...d.waiters])];
      const rev = existing.rev || 0;
      const saved = await Bill.findOneAndUpdate(
        { _id: existing._id, status: 'open', rev: rev || { $in: [0, null] } },
        { lines, waiters, ...calc(lines, waiters), rev: rev + 1 }, { new: true });
      if (saved) return res.json(saved);
    }
    throw new Error('টেবিলটি এখন ব্যস্ত। একটু পরে আবার পাঠান।');
  } catch (x) {
    if (cid) await Sent.deleteOne({ _id: cid }); // let the waiter retry
    throw x;
  }
}));

app.post('/api/orders/:id/claim', ah(async (req, res) => {
  await Bill.updateOne({ _id: req.params.id, status: 'open' }, { claimBy: req.user.name || '', claimAt: new Date() });
  res.json({ ok: true });
}));

// Bills (Cashier Finalize / Save / Print)
app.post('/api/bills', ah(async (req, res) => {
  const d = clean({ ...req.body, status: 'paid' });
  if (!d.lines.length) return res.status(400).json({ error: 'বিলে কোনো আইটেম নেই' });
  const c = await Counter.findOneAndUpdate({ _id: 'bill' }, { $inc: { n: 1 } }, { upsert: true, new: true });
  res.json(await Bill.create({ ...d, no: c.n, status: 'paid' }));
}));

app.put('/api/bills/:id', ah(async (req, res) => {
  const existing = await Bill.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'বিল পাওয়া যায়নি' });
  const d = clean({ ...req.body, status: req.body.status || 'paid' });
  const rev = existing.rev || 0;
  const stale = {
    error: existing.status === 'open'
      ? 'এই টেবিলে ওয়েটার নতুন আইটেম পাঠিয়েছে। ওপরের টেবিল বাটনে চাপ দিয়ে আবার লোড করুন।'
      : 'এই বিল অন্য কেউ আগেই সেভ বা পরিবর্তন করেছে। সব বিক্রি থেকে আবার খুলে দেখুন।'
  };
  // every save bumps rev, so a stale screen can never overwrite a bill someone else already saved
  if (req.body.rev !== undefined && +req.body.rev !== rev) return res.status(409).json(stale);
  let no = existing.no;
  if (d.status === 'paid' && !no) {
    const c = await Counter.findOneAndUpdate({ _id: 'bill' }, { $inc: { n: 1 } }, { upsert: true, new: true });
    no = c.n;
  }
  const update = { ...d, no, rev: rev + 1 };
  if (existing.status === 'open' && d.status === 'paid') update.createdAt = new Date(); // sale is dated when paid, not when ordered
  const saved = await Bill.findOneAndUpdate({ _id: req.params.id, rev: rev || { $in: [0, null] } }, update, { new: true });
  saved ? res.json(saved) : res.status(409).json(stale);
}));

app.delete('/api/bills/:id', ah(async (req, res) => {
  await Bill.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));
app.get('/api/bills', ah(async (req, res) => res.json(await Bill.find({ status: { $ne: 'open' } }).sort('-_id').limit(100))));
app.get('/api/bills/:id', ah(async (req, res) => res.json(await Bill.findById(req.params.id))));

// Reports (Only count 'paid' bills)
app.get('/api/reports/bonus', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : new Date(new Date().setHours(0, 0, 0, 0));
  const to = req.query.to ? new Date(new Date(req.query.to).setHours(23, 59, 59, 999)) : new Date();
  const bills = await Bill.find({ status: { $ne: 'open' }, createdAt: { $gte: from, $lte: to } });
  const out = {};
  bills.forEach(b => b.waiters.forEach(w => { out[w] = (out[w] || 0) + b.bonus.each; }));
  res.json({ from, to, bills: bills.length, sales: bills.reduce((s, b) => s + b.total, 0), waiters: out });
}));

app.get('/api/reports/waiters', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : new Date(new Date().setHours(0, 0, 0, 0));
  const to = req.query.to ? new Date(new Date(req.query.to).setHours(23, 59, 59, 999)) : new Date();
  const bills = await Bill.find({ status: { $ne: 'open' }, createdAt: { $gte: from, $lte: to } }).sort('-createdAt');
  const out = {};
  bills.forEach(b => b.waiters.forEach(w => {
    const o = out[w] || (out[w] = { name: w, bonus: 0, sales: 0, bills: [] });
    o.bonus += b.bonus.each;
    o.sales += b.total;
    o.bills.push({ no: b.no, at: b.createdAt, total: b.total, share: b.bonus.each, with: b.waiters.length });
  }));
  res.json({ from, to, bills: bills.length, totalSales: bills.reduce((x, b) => x + b.total, 0), waiters: Object.values(out) });
}));

// Categories
app.get('/api/categories', ah(async (req, res) => {
  // each entry: { name, section } — section decides whether it shows under বাংলা or চাইনিজ
  const items = await Item.find().sort('_id').select('category section').lean();
  const docs = await Category.find().sort('_id').lean();
  const docSec = Object.fromEntries(docs.map(c => [c.name, c.section]));
  const out = [], seen = new Set();
  items.forEach(i => {
    if (seen.has(i.category)) return;
    seen.add(i.category);
    out.push({ name: i.category, section: docSec[i.category] || i.section || 'bangla' });
  });
  docs.forEach(c => { if (!seen.has(c.name)) { seen.add(c.name); out.push({ name: c.name, section: c.section || 'bangla' }); } });
  res.json(out);
}));
app.post('/api/categories', ah(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'ক্যাটাগরির নাম দিন' });
  if (await Category.findOne({ name: same(name) }) || await Item.findOne({ category: same(name) }))
    return res.status(400).json({ error: 'এই নামে ক্যাটাগরি আগেই আছে' });
  const section = SECTIONS.includes(req.body.section) ? req.body.section : 'bangla';
  res.json(await Category.create({ name, section }));
}));
app.delete('/api/categories', ah(async (req, res) => {
  const name = String(req.query.name || ''),
    moveTo = String(req.query.moveTo || '');
  if (!name) return res.status(400).json({ error: 'ক্যাটাগরির নাম দিন' });
  if (await Item.countDocuments({ category: name })) {
    if (moveTo && moveTo !== name) {
      await keepCategory(moveTo);
      await Item.updateMany({ category: name }, { category: moveTo, section: await sectionOf(moveTo) });
    } else if (req.query.withItems === '1') {
      await Item.deleteMany({ category: name });
    } else {
      return res.status(400).json({ error: 'এই ক্যাটাগরিতে আইটেম আছে' });
    }
  }
  await Category.deleteMany({ name });
  res.json({ ok: true });
}));

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/foodplace';
mongoose.connect(uri).then(() => {
  app.listen(process.env.PORT || 3000, () => console.log('Running on http://localhost:' + (process.env.PORT || 3000)));
}).catch(e => {
  console.error('MongoDB connection failed:', e.message);
  process.exit(1);
});

module.exports = { Item, Waiter };