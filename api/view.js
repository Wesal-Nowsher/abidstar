// The customer's private page for one quotation or invoice: /d/<token>
const { handle } = require('../lib/http');
const { getBusiness, getShared } = require('../lib/docs');
const { esc, html, intlPhone, money, pdfName } = require('../public/paper.js');

module.exports = handle({
  async GET(req, res) {
    const doc = await getShared(req.query.token), b = await getBusiness();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const name = doc && `${doc.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${doc.number}`;
    const origin = `https://${/^[\w.:-]+$/.test(req.headers.host || '') ? req.headers.host : ''}`;
    const body = doc
      ? `<div class="view-bar"><div><span>${esc(name)}</span><a href="https://wa.me/${intlPhone(b.phone)}?text=${encodeURIComponent(`Hello, about ${name}: `)}" target="_blank" rel="noopener">Contact us</a><a class="gold" href="/d/${doc.token}/${pdfName(doc)}" data-pdf download>Download PDF</a></div></div>${html(doc, b)}`
      : '<div class="view-bar"><div><span>This document is not available. Please ask us for a new link.</span></div></div>';
    res.status(doc ? 200 : 404).end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(name || 'Not available')} | Abid Star</title>${doc ? `<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(b.name)} - ${money(doc.total)}"><meta property="og:image" content="${origin}/assets/img/icon.png">` : ''}
<link rel="icon" href="/assets/img/icon.png"><link rel="stylesheet" href="/doc.css"><script src="/download.js" defer></script></head><body class="view">${body}</body></html>`);
  }
});
