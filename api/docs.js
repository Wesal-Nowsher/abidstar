// Quotations and invoices (admin).
const crypto = require('crypto');
const { query } = require('../lib/db');
const { handle, admin, intParam, text, searchTerm } = require('../lib/http');
const { cleanCustomer, findOrCreate } = require('../lib/customers');
const { getBusiness, toDoc } = require('../lib/docs');
const { BANK, defaultBank, num, round2, totals } = require('../public/paper.js');

const PAGE = 50;
const STATUSES = { quotation: ['draft', 'sent', 'accepted', 'declined'], invoice: ['draft', 'sent'] };
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
const dubaiDate = (days = 0) => new Date(Date.now() + days * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
const within = (v, max) => Math.min(max, Math.max(0, num(v)));

function clean(b) {
  const { c: customer, error } = cleanCustomer(b.customer);
  const d = {
    kind: b.kind, customer, number: text(b, 'number', 40), issue_date: text(b, 'issue_date', 10), due_date: text(b, 'due_date', 10), notes: text(b, 'notes', 3000),
    lines: (Array.isArray(b.lines) ? b.lines : []).slice(0, 100)
      .map(l => ({ description: text(l, 'description', 1000), qty: within(l && l.qty, 1e6), unit: text(l, 'unit', 20), rate: round2(within(l && l.rate, 1e8)) }))
      .filter(l => l.description || l.rate),
    vat_enabled: b.vat_enabled === true, vat_rate: within(b.vat_rate, 100),
    discount_type: b.discount_type === 'amount' ? 'amount' : 'percent', discount_value: round2(within(b.discount_value, b.discount_type === 'amount' ? 1e10 : 100)),
    bank: { show: Boolean(b.bank && b.bank.show === true), ...Object.fromEntries(BANK.map(([k]) => [k, text(b.bank, k, 120)])) },
    paid: b.kind === 'invoice' ? round2(within(b.paid, 1e10)) : 0
  };
  const fail = !STATUSES[d.kind] ? 'Unknown document type.' : error || (!isDate(d.issue_date) ? 'Please choose the date.'
    : d.due_date && !isDate(d.due_date) ? 'The second date is not valid.'
      : !d.lines.length ? 'Add at least one line.' : d.lines.some(l => !l.description) ? 'Every line needs a description.' : null);
  if (!fail) d.total = totals(d).total;
  return { d, error: fail };
}

const nextNumber = async kind => {
  const [r] = await query('INSERT INTO counters (kind, n) VALUES ($1, 1) ON CONFLICT (kind) DO UPDATE SET n = counters.n + 1 RETURNING n', [kind]);
  return (kind === 'invoice' ? 'INV-' : 'QT-') + String(r.n).padStart(4, '0');
};
const duplicate = (e, name) => e.code === '23505' && String(e.constraint || e.message).includes(name);

async function insert(d) {
  for (let tries = 0; ; tries++) {
    const number = d.number || await nextNumber(d.kind);
    try {
      const [r] = await query(`INSERT INTO docs (kind, number, token, customer_id, quotation_id, customer, issue_date, due_date, lines, vat_enabled, vat_rate, discount_type, discount_value, total, paid, notes, bank)
        VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17::jsonb) RETURNING id`,
      [d.kind, number, crypto.randomBytes(16).toString('hex'), d.customer_id, d.quotation_id || null, JSON.stringify(d.customer), d.issue_date, d.due_date, JSON.stringify(d.lines), d.vat_enabled, d.vat_rate, d.discount_type, d.discount_value, d.total, d.paid, d.notes, JSON.stringify(d.bank)]);
      return r.id;
    } catch (e) {
      // the automatic number was already typed in by hand: take the next one
      if (d.number || tries > 50 || !duplicate(e, 'number')) throw e;
    }
  }
}
const numberTaken = res => res.status(409).json({ error: 'This number is already used. Choose another one, or leave it empty.' });

const LINKED = `SELECT d.*, i.id AS invoice_id, i.number AS invoice_number, q.number AS quotation_number
  FROM docs d LEFT JOIN docs i ON i.quotation_id = d.id LEFT JOIN docs q ON q.id = d.quotation_id`;

module.exports = handle({
  GET: admin(async (req, res) => {
    const id = intParam(req, 'id');
    if (id) {
      const [r] = await query(`${LINKED} WHERE d.id=$1`, [id]);
      return r ? res.status(200).json(toDoc(r)) : res.status(404).json({ error: 'Not found' });
    }
    const kind = req.query.kind === 'invoice' ? 'invoice' : 'quotation';
    const state = ['draft', 'sent', 'accepted', 'declined', 'unpaid', 'paid'].includes(req.query.status) ? req.query.status : '';
    const rows = await query(`${LINKED} WHERE d.kind = $1 AND ($2 = 0 OR d.id < $2)
      AND ($3 = '' OR d.status = $3 OR ($3 = 'paid' AND d.paid > 0 AND d.paid >= d.total) OR ($3 = 'unpaid' AND (d.paid = 0 OR d.paid < d.total)))
      AND ($4 = '' OR strpos(lower(concat_ws(' ', d.number, d.customer->>'name', d.customer->>'phone', d.customer->>'email')), $4) > 0)
      ORDER BY d.id DESC LIMIT ${PAGE + 1}`, [kind, intParam(req, 'before'), state, searchTerm(req)]);
    res.status(200).json({ rows: rows.slice(0, PAGE).map(toDoc), more: rows.length > PAGE });
  }),

  POST: admin(async (req, res, body) => {
    const from = intParam(req, 'convert'); // quotation -> invoice, once
    if (from) {
      const [q] = await query(`${LINKED} WHERE d.id=$1 AND d.kind='quotation'`, [from]);
      if (!q) return res.status(404).json({ error: 'Not found' });
      if (q.invoice_id) return res.status(200).json({ id: q.invoice_id });
      const business = await getBusiness(), notes = `Ref. quotation ${q.number}\n${business.invoice_notes}`.trim();
      const bank = BANK.some(([k]) => q.bank[k]) ? q.bank : defaultBank(business);
      let id;
      try {
        id = await insert({ ...toDoc(q), kind: 'invoice', number: '', quotation_id: q.id, issue_date: dubaiDate(), due_date: dubaiDate(7), paid: 0, notes, bank });
      } catch (e) {
        if (!duplicate(e, 'quotation_id')) throw e;
        [{ id }] = await query('SELECT id FROM docs WHERE quotation_id=$1', [from]); // double click
      }
      await query(`UPDATE docs SET status='accepted' WHERE id=$1`, [from]);
      return res.status(201).json({ id });
    }
    const { d, error } = clean(body);
    if (error) return res.status(400).json({ error });
    const [known] = Number.isInteger(body.customer_id) ? await query('SELECT id FROM customers WHERE id=$1', [body.customer_id]) : [];
    d.customer_id = known ? known.id : await findOrCreate(d.customer);
    let id;
    try { id = await insert(d); } catch (e) { if (!duplicate(e, 'number')) throw e; return numberTaken(res); }
    if (Number.isInteger(body.request_id)) await query("UPDATE quotes SET status='done' WHERE id=$1", [body.request_id]).catch(console.error);
    res.status(201).json({ id });
  }),

  PUT: admin(async (req, res, body) => {
    const { d, error } = clean(body);
    if (error) return res.status(400).json({ error });
    if (!d.number) return res.status(400).json({ error: 'Please enter the number.' });
    try {
      const rows = await query(`UPDATE docs SET number=$1, customer=$2::jsonb, issue_date=$3, due_date=$4, lines=$5::jsonb, vat_enabled=$6, vat_rate=$7, discount_type=$8, discount_value=$9, total=$10, paid=$11, notes=$12, bank=$13::jsonb
        WHERE id=$14 AND kind=$15 RETURNING id`, [d.number, JSON.stringify(d.customer), d.issue_date, d.due_date, JSON.stringify(d.lines), d.vat_enabled, d.vat_rate, d.discount_type, d.discount_value, d.total, d.paid, d.notes, JSON.stringify(d.bank), intParam(req, 'id'), d.kind]);
      res.status(rows.length ? 200 : 404).json(rows[0] || { error: 'Not found' });
    } catch (e) { if (!duplicate(e, 'number')) throw e; numberTaken(res); }
  }),

  // { status } or { paid }
  PATCH: admin(async (req, res, body) => {
    const [d] = await query('SELECT kind FROM docs WHERE id=$1', [intParam(req, 'id')]);
    if (!d) return res.status(404).json({ error: 'Not found' });
    if (STATUSES[d.kind].includes(body.status)) await query('UPDATE docs SET status=$1 WHERE id=$2', [body.status, intParam(req, 'id')]);
    else if (d.kind === 'invoice' && typeof body.paid === 'number') await query('UPDATE docs SET paid=$1 WHERE id=$2', [round2(within(body.paid, 1e10)), intParam(req, 'id')]);
    else return res.status(400).json({ error: 'Nothing to change' });
    res.status(200).json({ ok: true });
  }),

  DELETE: admin(async (req, res) => {
    const rows = await query('DELETE FROM docs WHERE id=$1 RETURNING id', [intParam(req, 'id')]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  })
});
