// Food Place: মেনু ডাটাবেস রিসেট ও নতুন করে ভরা (বাংলা + চাইনিজ সেকশন)
//
//   node seed-menu.js          -> শুধু দেখায় কী হবে (কিছু মোছে না)
//   node seed-menu.js --yes    -> পুরনো মেনু (আইটেম + ক্যাটাগরি) মুছে নতুন মেনু বসায়
//
// বিল, ওয়েটার, বিক্রির হিসাব — এগুলোতে হাত দেওয়া হয় না।
// আগে যে আইটেমে ★ (স্পেশাল) দেওয়া ছিল, নাম মিললে নতুন মেনুতেও ★ থেকে যায়।
require('dotenv').config();
require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const data = require('./menu-data');

const SECTIONS = ['bangla', 'chinese'];
// server.js-er schema-r sathe mile thakte hobe
const Item = model('Item', new Schema({
  code: String, name: String,
  nameEn: { type: String, default: '' }, note: { type: String, default: '' },
  category: String,
  section: { type: String, enum: SECTIONS, default: 'bangla' },
  special: { type: Boolean, default: false },
  variants: [{ label: String, price: Number, _id: false }]
}));
const Category = model('Category', new Schema({ name: { type: String, unique: true }, section: { type: String, enum: SECTIONS, default: 'bangla' } }));

(async () => {
  const count = s => data.items.filter(i => i.section === s).length;
  console.log(`নতুন মেনু: বাংলা ${count('bangla')}টি, চাইনিজ ${count('chinese')}টি, মোট ${data.items.length}টি আইটেম, ${data.categories.length}টি ক্যাটাগরি`);
  const noPrice = data.items.filter(i => i.variants.some(v => !(v.price > 0)));
  if (noPrice.length) console.log('দাম লেখা নেই (পরে মেনু পেজ থেকে দাম দিন): ' + noPrice.map(i => `${i.code} ${i.nameEn}`).join(', '));
  if (!process.argv.includes('--yes')) {
    console.log('\nএটা শুধু প্রিভিউ। সত্যিই পুরনো মেনু মুছে নতুন বসাতে চালান:  node seed-menu.js --yes');
    return;
  }
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/foodplace');
  const specials = new Set((await Item.find({ special: true }).lean()).map(i => (i.name || '').toLowerCase()));
  const del = await Item.deleteMany({});
  await Category.deleteMany({});
  await Category.insertMany(data.categories, { ordered: true });
  let kept = 0;
  const docs = data.items.map(i => {
    const special = specials.has(i.name.toLowerCase()) || (i.nameEn && specials.has(i.nameEn.toLowerCase()));
    if (special) kept++;
    return { ...i, special: !!special };
  });
  await Item.insertMany(docs, { ordered: true });
  console.log(`\nহয়ে গেছে: ${del.deletedCount}টি পুরনো আইটেম মুছে ${docs.length}টি নতুন আইটেম বসেছে (★ রাখা হয়েছে ${kept}টিতে)।`);
})().catch(e => { console.error('ব্যর্থ:', e.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
