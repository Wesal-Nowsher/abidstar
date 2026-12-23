// The same document as a PDF: /d/<token>/<number>.pdf
const { handle } = require('../lib/http');
const { getBusiness, getShared } = require('../lib/docs');
const { drawPdf } = require('../lib/pdf');
const { pdfName } = require('../public/paper.js');

module.exports = handle({
  async GET(req, res) {
    res.setHeader('Set-Cookie', 'pdf_ready=1; Path=/; Max-Age=30; SameSite=Lax'); // ends the button's loader, see public/download.js
    const doc = await getShared(req.query.token);
    if (!doc) return res.status(404).json({ error: 'Not found' });
    const pdf = drawPdf(doc, await getBusiness()), chunks = [];
    for await (const c of pdf) chunks.push(c);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Disposition', `inline; filename="${pdfName(doc)}"`);
    res.status(200).end(Buffer.concat(chunks));
  }
});
