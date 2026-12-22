// POST: a visitor requests a quote (public). GET, PATCH, DELETE: the admin manages them.
const { isAdmin } = require('../lib/auth');
const { query } = require('../lib/db');
const { handle, tooMany, addHit } = require('../lib/http');

const STATUSES = ['new', 'contacted', 'done'];
const PAGE = 50;

function clean(b) {
  const str = (k, max) => (typeof b[k] === 'string' ? b[k].trim().slice(0, max) : '');
  const q = {
    name: str('name', 100), service: str('service', 100), area: str('area', 100), property: str('property', 100), date: str('date', 10), details: str('details', 2000),
    phone: str('phone', 30).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)) // Arabic keyboard digits
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.date)) q.date = '';
  const digits = q.phone.replace(/\D/g, '').length;
  let error = null;
  if (!q.name) error = 'Please enter your name.';
  else if (!/^\+?[\d ().-]+$/.test(q.phone) || digits < 7 || digits > 15) error = 'Please enter a valid phone number.';
  else if (!q.service) error = 'Please select a service.';
  else if (!q.area) error = 'Please select your area.';
  return { q, error };
}

const admin = fn => async (req, res, body) => (isAdmin(req) ? fn(req, res, body) : res.status(401).json({ error: 'Please log in' }));
const id = req => (/^\d{1,9}$/.test(req.query.id || '') ? Number(req.query.id) : 0);

module.exports = handle({
  async POST(req, res, body) {
    if (body.website) return res.status(201).json({ ok: true }); // hidden field, only bots fill it in
    const { q, error } = clean(body);
    if (error) return res.status(400).json({ error });
    if (await tooMany(req, 'quote', 10, 60)) return res.status(429).json({ error: 'Too many requests' });
    await query('INSERT INTO quotes (name, phone, service, area, property, date, details) VALUES ($1,$2,$3,$4,$5,$6,$7)', [q.name, q.phone, q.service, q.area, q.property, q.date, q.details]);
    await addHit(req, 'quote').catch(console.error);
    res.status(201).json({ ok: true });
  },

  GET: admin(async (req, res) => {
    const status = STATUSES.includes(req.query.status) ? req.query.status : '';
    const search = String(req.query.q || '').trim().slice(0, 100).toLowerCase();
    const before = /^\d{1,9}$/.test(req.query.before || '') ? Number(req.query.before) : 2147483647;
    const [rows, totals] = await Promise.all([
      query(`SELECT * FROM quotes WHERE id < $1 AND ($2 = '' OR status = $2)
        AND ($3 = '' OR strpos(lower(concat_ws(' ', name, phone, service, area, details)), $3) > 0) ORDER BY id DESC LIMIT ${PAGE + 1}`, [before, status, search]),
      query('SELECT status, count(*)::int AS n FROM quotes GROUP BY status')
    ]);
    const counts = Object.fromEntries(STATUSES.map(s => [s, (totals.find(t => t.status === s) || { n: 0 }).n]));
    res.status(200).json({ quotes: rows.slice(0, PAGE), more: rows.length > PAGE, counts });
  }),

  PATCH: admin(async (req, res, body) => {
    if (!STATUSES.includes(body.status)) return res.status(400).json({ error: 'Unknown status' });
    const rows = await query('UPDATE quotes SET status=$1 WHERE id=$2 RETURNING id', [body.status, id(req)]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  }),

  DELETE: admin(async (req, res) => {
    const rows = await query('DELETE FROM quotes WHERE id=$1 RETURNING id', [id(req)]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  })
});
