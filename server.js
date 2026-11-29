require('dotenv').config();
require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const express = require('express'), mongoose = require('mongoose'), path = require('path');
const { Schema, model } = mongoose;

const Item = model('Item', new Schema({
  name: String, category: String, special: { type: Boolean, default: false },
  variants: [{ label: String, price: Number, _id: false }]
}));
const Waiter = model('Waiter', new Schema({ name: { type: String, unique: true } }));
const Category = model('Category', new Schema({ name: { type: String, unique: true } }));
const Counter = model('Counter', new Schema({ _id: String, n: Number }));
const Bill = model('Bill', new Schema({
  no: Number, waiters: [String],
  lines: [{ name: String, price: Number, qty: Number, special: Boolean, _id: false }],
  total: Number,
  bonus: { specialQty: Number, otherSales: Number, blocks: Number, amount: Number, each: Number },
  createdAt: { type: Date, default: Date.now }
}));

// Bonus rule: 5 tk per piece of special items + 5 tk per full 500 tk of other sales. Split equally among waiters.
function calc(lines, waiters) {
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const specialQty = lines.reduce((s, l) => s + (l.special ? l.qty : 0), 0);
  const otherSales = lines.reduce((s, l) => s + (l.special ? 0 : l.price * l.qty), 0);
  const blocks = Math.floor(otherSales / 500);
  const amount = specialQty * 5 + blocks * 5;
  return { total, bonus: { specialQty, otherSales, blocks, amount, each: waiters.length ? amount / waiters.length : 0 } };
}
function clean(b) {
  const lines = (b.lines || []).map(l => ({ name: String(l.name), price: +l.price || 0, qty: Math.max(1, +l.qty || 1), special: !!l.special }));
  const waiters = (b.waiters || []).map(String);
  return { waiters, lines, ...calc(lines, waiters) };
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
const ah = fn => (req, res) => fn(req, res).catch(e => res.status(500).json({ error: e.message }));

// Menu
app.get('/api/menu', ah(async (req, res) => res.json(await Item.find().sort('_id'))));
// Item input check: name, category and at least one size with a price
function cleanItem(b) {
  const name = String(b.name || '').trim(), category = String(b.category || '').trim();
  const variants = (Array.isArray(b.variants) ? b.variants : []).map(v => ({ label: String(v.label || '').trim() || 'Full', price: +v.price }));
  let error = '';
  if (!name) error = 'আইটেমের নাম দিন';
  else if (!category) error = 'ক্যাটাগরি বাছুন';
  else if (!variants.length || variants.some(v => !(v.price > 0))) error = 'প্রতিটি সাইজের সঠিক দাম দিন';
  else if (new Set(variants.map(v => v.label.toLowerCase())).size !== variants.length) error = 'একই সাইজ দুইবার দেওয়া হয়েছে';
  return { error, data: { name, category, special: !!b.special, variants } };
}
const same = s => new RegExp('^' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
const keepCategory = name => Category.updateOne({ name }, { name }, { upsert: true });
async function saveItem(req, res, id) {
  const { error, data } = cleanItem(req.body);
  if (error) return res.status(400).json({ error });
  const dup = await Item.findOne({ name: same(data.name), category: data.category });
  if (dup && String(dup._id) !== id) return res.status(400).json({ error: 'এই ক্যাটাগরিতে এই নামের আইটেম আগেই আছে' });
  if (!id) return res.json(await Item.create(data));
  const old = await Item.findById(id);
  if (!old) return res.status(404).json({ error: 'আইটেমটি পাওয়া যায়নি' });
  await keepCategory(old.category);
  res.json(await Item.findByIdAndUpdate(id, data, { new: true }));
}
app.post('/api/items', ah((req, res) => saveItem(req, res)));
app.put('/api/items/special', ah(async (req, res) => {
  await Item.updateMany({ name: req.body.name }, { special: !!req.body.special }); res.json({ ok: true });
}));
app.put('/api/items/:id', ah((req, res) => saveItem(req, res, req.params.id)));
app.delete('/api/items/:id', ah(async (req, res) => {
  const it = await Item.findByIdAndDelete(req.params.id);
  if (it) await keepCategory(it.category); // the category stays even when its last item is removed
  res.json({ ok: true });
}));

// Waiters
app.get('/api/waiters', ah(async (req, res) => res.json(await Waiter.find().sort('_id'))));
app.post('/api/waiters', ah(async (req, res) => res.json(await Waiter.create({ name: req.body.name }))));
app.delete('/api/waiters/:id', ah(async (req, res) => { await Waiter.findByIdAndDelete(req.params.id); res.json({ ok: true }); }));

// Bills
app.post('/api/bills', ah(async (req, res) => {
  const d = clean(req.body);
  if (!d.lines.length) return res.status(400).json({ error: 'Bill has no items' });
  const c = await Counter.findOneAndUpdate({ _id: 'bill' }, { $inc: { n: 1 } }, { upsert: true, new: true });
  res.json(await Bill.create({ ...d, no: c.n }));
}));
app.put('/api/bills/:id', ah(async (req, res) => res.json(await Bill.findByIdAndUpdate(req.params.id, clean(req.body), { new: true }))));
app.delete('/api/bills/:id', ah(async (req, res) => { await Bill.findByIdAndDelete(req.params.id); res.json({ ok: true }); }));
app.get('/api/bills', ah(async (req, res) => res.json(await Bill.find().sort('-_id').limit(100))));
app.get('/api/bills/:id', ah(async (req, res) => res.json(await Bill.findById(req.params.id))));

// Bonus report per waiter (default: today). ?from=YYYY-MM-DD&to=YYYY-MM-DD
app.get('/api/reports/bonus', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : new Date(new Date().setHours(0, 0, 0, 0));
  const to = req.query.to ? new Date(new Date(req.query.to).setHours(23, 59, 59, 999)) : new Date();
  const bills = await Bill.find({ createdAt: { $gte: from, $lte: to } });
  const out = {};
  bills.forEach(b => b.waiters.forEach(w => { out[w] = (out[w] || 0) + b.bonus.each; }));
  res.json({ from, to, bills: bills.length, sales: bills.reduce((s, b) => s + b.total, 0), waiters: out });
}));

// Categories (menu categories come from items + any empty ones added here)
app.get('/api/categories', ah(async (req, res) => {
  const order = [...new Set((await Item.find().sort('_id').select('category')).map(i => i.category))];
  const extra = (await Category.find().sort('_id')).map(c => c.name).filter(n => !order.includes(n));
  res.json([...order, ...extra]);
}));
app.post('/api/categories', ah(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'ক্যাটাগরির নাম দিন' });
  if (await Category.findOne({ name: same(name) }) || await Item.findOne({ category: same(name) }))
    return res.status(400).json({ error: 'এই নামে ক্যাটাগরি আগেই আছে' });
  res.json(await Category.create({ name }));
}));
// ?name=X  plus, when it has items: &moveTo=Y  or  &withItems=1
app.delete('/api/categories', ah(async (req, res) => {
  const name = String(req.query.name || ''), moveTo = String(req.query.moveTo || '');
  if (!name) return res.status(400).json({ error: 'ক্যাটাগরির নাম দিন' });
  if (await Item.countDocuments({ category: name })) {
    if (moveTo && moveTo !== name) { await keepCategory(moveTo); await Item.updateMany({ category: name }, { category: moveTo }); }
    else if (req.query.withItems === '1') await Item.deleteMany({ category: name });
    else return res.status(400).json({ error: 'এই ক্যাটাগরিতে আইটেম আছে' });
  }
  await Category.deleteMany({ name });
  res.json({ ok: true });
}));

// Per-waiter report: every bill each waiter served + their bonus share. ?from=ISO&to=ISO
app.get('/api/reports/waiters', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : new Date(new Date().setHours(0, 0, 0, 0));
  const to = req.query.to ? new Date(new Date(req.query.to).setHours(23, 59, 59, 999)) : new Date();
  const bills = await Bill.find({ createdAt: { $gte: from, $lte: to } }).sort('-createdAt');
  const out = {};
  bills.forEach(b => b.waiters.forEach(w => {
    const o = out[w] || (out[w] = { name: w, bonus: 0, sales: 0, bills: [] });
    o.bonus += b.bonus.each; o.sales += b.total;
    o.bills.push({ no: b.no, at: b.createdAt, total: b.total, share: b.bonus.each, with: b.waiters.length });
  }));
  res.json({ from, to, bills: bills.length, totalSales: bills.reduce((x, b) => x + b.total, 0), waiters: Object.values(out) });
}));

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/foodplace';
mongoose.connect(uri).then(() => {
  app.listen(process.env.PORT || 3000, () => console.log('Running on http://localhost:' + (process.env.PORT || 3000)));
}).catch(e => { console.error('MongoDB connection failed:', e.message); process.exit(1); });

module.exports = { Item, Waiter };