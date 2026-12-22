const { clearCookie } = require('../lib/auth');
const { handle } = require('../lib/http');

module.exports = handle({
  async POST(req, res) {
    res.setHeader('Set-Cookie', clearCookie());
    res.status(200).json({ ok: true });
  }
});
