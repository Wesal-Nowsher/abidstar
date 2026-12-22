// Admin login: one password (ADMIN_PASSWORD) and a signed, HTTP-only session cookie.
const crypto = require('crypto');
const COOKIE = 'as_admin';
const MAX_AGE = 8 * 60 * 60; // 8 hours

function password() {
  if (!process.env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD is not set');
  return process.env.ADMIN_PASSWORD;
}
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (at least 32 characters)');
  return s + password(); // changing the password also ends every session
}
const sign = data => crypto.createHmac('sha256', secret()).update(data).digest('base64url');
const sameText = (a, b) => {
  const hash = s => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
};

const checkPassword = pw => typeof pw === 'string' && sameText(pw, password());

function sessionCookie() {
  const exp = String(Date.now() + MAX_AGE * 1000);
  return `${COOKIE}=${exp}.${sign(exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${MAX_AGE}${process.env.LOCAL_PG ? '' : '; Secure'}`;
}
const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

function isAdmin(req) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (!raw) return false;
  const [exp, mac] = raw.slice(COOKIE.length + 1).split('.');
  return Boolean(exp && mac && sameText(mac, sign(exp)) && Number(exp) > Date.now());
}

module.exports = { checkPassword, sessionCookie, clearCookie, isAdmin };
