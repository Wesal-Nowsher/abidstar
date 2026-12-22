const { query } = require('../lib/db');
const { handle, admin, intParam, text, searchTerm } = require('../lib/http');
const { cleanCustomer } = require('../lib/customers');
const { toDoc } = require('../lib/docs');
const { intlPhone } = require('../public/paper.js');

const PAGE = 50;
const save = async (res, body, sql, extra) => {
  const { c, error } = cleanCustomer(body);
  if (error) return res.status(400).json({ error });
  try {
    const rows = await query(sql, [c.name, c.phone, intlPhone(c.phone), c.email, c.address, c.trn, text(body, 'notes', 2000), ...extra]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    res.status(200).json(rows[0]);
  } catch (e) {
    if (e.code !== '23505') throw e;
    res.status(409).json({ error: 'Another customer already has this phone number.' });
  }
};

module.exports = handle({
  GET: admin(async (req, res) => {
    const id = intParam(req, 'id');
    if (id) {
      const [[customer], requests, docs] = await Promise.all([
        query('SELECT * FROM customers WHERE id=$1', [id]),
        query('SELECT * FROM quotes WHERE customer_id=$1 ORDER BY id DESC', [id]),
        query('SELECT * FROM docs WHERE customer_id=$1 ORDER BY id DESC', [id])
      ]);
      return customer ? res.status(200).json({ customer, requests, docs: docs.map(toDoc) }) : res.status(404).json({ error: 'Not found' });
    }
    const rows = await query(`SELECT c.*, (SELECT count(*)::int FROM quotes WHERE customer_id = c.id) AS requests,
        (SELECT count(*)::int FROM docs WHERE customer_id = c.id AND kind = 'quotation') AS quotations,
        (SELECT count(*)::int FROM docs WHERE customer_id = c.id AND kind = 'invoice') AS invoices
      FROM customers c WHERE ($1 = 0 OR c.id < $1) AND ($2 = '' OR strpos(lower(concat_ws(' ', name, phone, phone_key, email, address)), $2) > 0)
      ORDER BY c.id DESC LIMIT ${PAGE + 1}`, [intParam(req, 'before'), searchTerm(req)]);
    res.status(200).json({ rows: rows.slice(0, PAGE), more: rows.length > PAGE });
  }),

  POST: admin((req, res, body) => save(res, body, 'INSERT INTO customers (name, phone, phone_key, email, address, trn, notes) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *', [])),
  PUT: admin((req, res, body) => save(res, body, 'UPDATE customers SET name=$1, phone=$2, phone_key=$3, email=$4, address=$5, trn=$6, notes=$7 WHERE id=$8 RETURNING *', [intParam(req, 'id')])),

  // Their requests, quotations and invoices are kept.
  DELETE: admin(async (req, res) => {
    const rows = await query('DELETE FROM customers WHERE id=$1 RETURNING id', [intParam(req, 'id')]);
    res.status(rows.length ? 200 : 404).json(rows.length ? { ok: true } : { error: 'Not found' });
  })
});
