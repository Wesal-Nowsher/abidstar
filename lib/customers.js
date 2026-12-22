const { query } = require('./db');
const { text } = require('./http');
const { intlPhone } = require('../public/paper.js');

const latinDigits = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); // Arabic keyboard digits
const phoneOk = p => /^\+?[\d ().-]+$/.test(p) && /^\d{7,15}$/.test(p.replace(/\D/g, ''));
const emailOk = e => /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(e);

function cleanCustomer(b) {
  const c = { name: text(b, 'name', 120), phone: latinDigits(text(b, 'phone', 30)), email: text(b, 'email', 160), address: text(b, 'address', 300), trn: text(b, 'trn', 30) };
  let error = null;
  if (!c.name) error = "Please enter the customer's name.";
  else if (c.phone && !phoneOk(c.phone)) error = 'Please enter a valid phone number.';
  else if (c.email && !emailOk(c.email)) error = 'Please enter a valid email address.';
  return { c, error };
}

// The customer with this phone number, created if new. An existing customer is never changed here,
// because the public quote form also ends up in this function.
async function findOrCreate(c) {
  const [r] = await query(`INSERT INTO customers (name, phone, phone_key, email, address, trn) VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (phone_key) WHERE phone_key <> '' DO UPDATE SET phone_key = excluded.phone_key RETURNING id`,
  [c.name, c.phone, intlPhone(c.phone), c.email || '', c.address || '', c.trn || '']);
  return r.id;
}

module.exports = { cleanCustomer, findOrCreate, latinDigits, phoneOk, emailOk };
