const { query } = require('./db');

const DEFAULTS = {
  name: 'Abid Star Building Maintenance & Technical Services LLC', address: 'Dubai, United Arab Emirates', phone: '+971 55 317 8355', email: '', trn: '',
  bank_name: '', bank_account: '', bank_iban: '', bank_swift: '', bank_branch: '',
  quotation_notes: 'This quotation is valid until the date shown.\nPrices include materials unless stated.\nPayment is due after the job is completed.',
  invoice_notes: 'Thank you for choosing Abid Star. Please pay by the due date.'
};
async function getBusiness() {
  const [r] = await query('SELECT value FROM settings WHERE id = 1');
  return { ...DEFAULTS, ...(r && r.value) };
}

// NUMERIC columns arrive as text
const toDoc = r => ({ ...r, vat_rate: Number(r.vat_rate), discount_value: Number(r.discount_value), total: Number(r.total), paid: Number(r.paid) });

// What the holder of the private link may see
async function getShared(token) {
  if (!/^[0-9a-f]{32}$/.test(token || '')) return null;
  const [r] = await query('SELECT kind, number, token, customer, issue_date, due_date, lines, vat_enabled, vat_rate, discount_type, discount_value, total, paid, bank, notes FROM docs WHERE token = $1', [token]);
  return r ? toDoc(r) : null;
}

module.exports = { DEFAULTS, getBusiness, toDoc, getShared };
