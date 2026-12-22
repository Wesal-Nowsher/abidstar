// Shared by the API functions: method routing, JSON errors and rate limits.
const crypto = require('crypto');
const { query } = require('./db');
const { isAdmin } = require('./auth');

const handle = methods => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const fn = methods[req.method];
  if (!fn) return res.status(405).json({ error: 'Method not allowed' });
  let body;
  try { body = req.body; } catch { return res.status(400).json({ error: 'Bad JSON' }); }
  try {
    await fn(req, res, body && typeof body === 'object' ? body : {});
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};

const admin = fn => async (req, res, body) => (isAdmin(req) ? fn(req, res, body) : res.status(401).json({ error: 'Please log in' }));
const intParam = (req, name) => (/^\d{1,9}$/.test(req.query[name] || '') ? Number(req.query[name]) : 0);
const text = (o, k, max) => (o && typeof o[k] === 'string' ? o[k].trim().slice(0, max) : '');
const searchTerm = req => String(req.query.q || '').trim().slice(0, 100).toLowerCase();

// Only a hash of the visitor's IP is stored, and only for a day.
function ipHash(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return crypto.createHmac('sha256', process.env.SESSION_SECRET || 'abidstar').update(ip).digest('hex').slice(0, 32);
}
async function tooMany(req, kind, max, minutes) {
  const [r] = await query(`SELECT count(*)::int AS n FROM rate_hits WHERE kind=$1 AND ip=$2 AND at > now() - $3::int * interval '1 minute'`, [kind, ipHash(req), minutes]);
  return r.n >= max;
}
async function addHit(req, kind) {
  await query(`DELETE FROM rate_hits WHERE at < now() - interval '1 day'`);
  await query('INSERT INTO rate_hits (kind, ip) VALUES ($1, $2)', [kind, ipHash(req)]);
}

module.exports = { handle, admin, intParam, text, searchTerm, tooMany, addHit };
