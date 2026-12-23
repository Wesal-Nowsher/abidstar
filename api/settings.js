// Business details and standard notes printed on quotations and invoices.
const { query } = require('../lib/db');
const { handle, admin, text } = require('../lib/http');
const { getBusiness } = require('../lib/docs');
const { BANK } = require('../public/paper.js');
const { emailOk } = require('../lib/customers');

module.exports = handle({
  GET: admin(async (req, res) => res.status(200).json(await getBusiness())),

  PUT: admin(async (req, res, b) => {
    const v = { name: text(b, 'name', 120), address: text(b, 'address', 200), phone: text(b, 'phone', 60), email: text(b, 'email', 160), trn: text(b, 'trn', 30), ...Object.fromEntries(BANK.map(([k]) => ['bank_' + k, text(b, 'bank_' + k, 120)])), quotation_notes: text(b, 'quotation_notes', 3000), invoice_notes: text(b, 'invoice_notes', 3000) };
    if (!v.name) return res.status(400).json({ error: 'Please enter the company name.' });
    if (v.email && !emailOk(v.email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
    await query('INSERT INTO settings (id, value) VALUES (1, $1::jsonb) ON CONFLICT (id) DO UPDATE SET value = excluded.value', [JSON.stringify(v)]);
    res.status(200).json(v);
  })
});
