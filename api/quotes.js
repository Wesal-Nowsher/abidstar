// POST: a visitor requests a quote (public). GET, PUT, PATCH, DELETE: the admin manages them.
const { isAdmin } = require('../lib/auth');
const { query } = require('../lib/db');
const { handle, admin, intParam, text, searchTerm, tooMany, addHit } = require('../lib/http');
const { findOrCreate, latinDigits, phoneOk, emailOk } = require('../lib/customers');

const STATUSES = ['new', 'contacted', 'done'];
const PAGE = 50;

function clean(b) {
  const q = { name: text(b, 'name', 100), phone: latinDigits(text(b, 'phone', 30)), email: text(b, 'email', 160), service: text(b, 'service', 100), area: text(b, 'area', 100), property: text(b, 'property', 100), date: text(b, 'date', 10), details: text(b, 'details', 2000) };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.date)) q.date = '';
  let error = null;
  if (!q.name) error = 'Please enter your name.';
  else if (!phoneOk(q.phone)) error = 'Please enter a valid phone number.';
  else if (q.email && !emailOk(q.email)) error = 'Please enter a valid email address.';
  else if (!q.service) error = 'Please select a service.';
  else if (!q.area) error = 'Please select your area.';
  return { q, error };
}

const values = q => [q.name, q.phone, q.email, q.service, q.area, q.property, q.date, q.details];

module.exports = handle({
  async POST(req, res, body) {
    if (body.website) return res.status(201).json({ ok: true }); // hidden field, only bots fill it in
    const { q, error } = clean(body);
    if (error) return res.status(400).json({ error });
    const byAdmin = isAdmin(req);
    if (!byAdmin && await tooMany(req, 'quote', 10, 60)) return res.status(429).json({ error: 'Too many requests' });
    // Save the request first, so it is never lost; the sender then becomes a customer.
    const [r] = await query('INSERT INTO quotes (name, phone, email, service, area, property, date, details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', values(q));
    await findOrCreate(q).then(c => query('UPDATE quotes SET customer_id=$1 WHERE id=$2', [c, r.id])).catch(console.error);
    if (!byAdmin) await addHit(req, 'quote').catch(console.error);
    res.status(201).json({ ok: true });
  },

  GET: admin(async (req, res) => {
    const id = intParam(req, 'id');
    if (id) {
      const [r] = await query('SELECT * FROM quotes WHERE id=$1', [id]);
      return r ? res.status(200).json(r) : res.status(404).json({ error: 'Not found' });
    }
    const status = STATUSES.includes(req.query.status) ? req.query.status : '';
    const [rows, totals] = await Promise.all([
      query(`SELECT * FROM quotes WHERE ($1 = 0 OR id < $1) AND ($2 = '' OR status = $2)
        AND ($3 = '' OR strpos(lower(concat_ws(' ', name, phone, email, service, area, details)), $3) > 0) ORDER BY id DESC LIMIT ${PAGE + 1}`, [intParam(req, 'before'), status, searchTerm(req)]),
      query('SELECT status, count(*)::int AS n FROM quotes GROUP BY status')
    ]);
    const counts = Object.fromEntries(STATUSES.map(s => [s, (totals.find(t => t.status === s) || { n: 0 }).n]));
    res.status(200).json({ rows: rows.slice(0, PAGE), more: rows.length > PAGE, counts });
  }),

  PUT: admin(async (req, res, body) => {
    const { q, error } = clean(body);
    if (error) return res.status(400).json({ error });
    const rows = await query('UPDATE quotes SET name=$1, phone=$2, email=$3, service=$4, area=$5, property=$6, date=$7, details=$8 WHERE id=$9 RETURNING id', [...values(q), intParam(req, 'id')]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  }),

  PATCH: admin(async (req, res, body) => {
    if (!STATUSES.includes(body.status)) return res.status(400).json({ error: 'Unknown status' });
    const rows = await query('UPDATE quotes SET status=$1 WHERE id=$2 RETURNING id', [body.status, intParam(req, 'id')]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  }),

  DELETE: admin(async (req, res) => {
    const rows = await query('DELETE FROM quotes WHERE id=$1 RETURNING id', [intParam(req, 'id')]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  })
});
