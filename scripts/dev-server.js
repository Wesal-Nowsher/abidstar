// Local stand-in for Vercel: serves public/ and the /api functions. See README.md.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.status = c => { res.statusCode = c; return res; };
  res.json = d => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(d)); };
  const doc = url.pathname.match(/^\/d\/([^/]+)(\/[^/]+)?$/); // same rewrites as vercel.json
  if (doc) { url.pathname = doc[2] ? '/api/pdf' : '/api/view'; url.searchParams.set('token', doc[1]); }
  const api = url.pathname.match(/^\/api\/([a-z]+)$/);
  if (api && fs.existsSync(path.join(ROOT, 'api', api[1] + '.js'))) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { return res.status(400).json({ error: 'Bad JSON' }); }
    req.query = Object.fromEntries(url.searchParams);
    return require(path.join(ROOT, 'api', api[1] + '.js'))(req, res);
  }
  const p = url.pathname === '/' ? '/index.html' : path.extname(url.pathname) ? url.pathname : url.pathname + '.html';
  const file = path.join(PUBLIC, p);
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file)) return res.status(404).end('Not found');
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Abid Star dev server on http://localhost:${PORT}`));
