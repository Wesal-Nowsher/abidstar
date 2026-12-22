const { checkPassword, sessionCookie } = require('../lib/auth');
const { handle, tooMany, addHit } = require('../lib/http');

module.exports = handle({
  async POST(req, res, body) {
    if (await tooMany(req, 'login', 10, 15)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    if (!checkPassword(body.password)) {
      await addHit(req, 'login');
      return res.status(401).json({ error: 'Wrong password' });
    }
    res.setHeader('Set-Cookie', sessionCookie());
    res.status(200).json({ ok: true });
  }
});
