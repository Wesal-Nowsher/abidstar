// Draws a quotation / invoice as an A4 PDF, in the same design as public/paper.js + doc.css.
const path = require('path');
const PDFDocument = require('pdfkit');
const { parts, amount, amountInWords, bankRows, date } = require('../public/paper.js');

const asset = f => path.join(__dirname, 'pdf-assets', f);
const NAVY = '#0a1a3a', GOLD = '#d4af37', LIGHT_GOLD = '#f0d78c', INK = '#101f3f', MUTED = '#566078', RULE = '#d9dde4', BAND = '#f1f3f6', GREEN = '#167a3e';
const L = 40, R = 555.28, W = R - L, BOTTOM = 770; // content area; the footer sits below BOTTOM
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufefc]/;

function drawPdf(doc, business) {
  const pdf = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, font: asset('inter-400.ttf'), info: { Title: `${doc.kind === 'invoice' ? 'Invoice' : 'Quotation'} ${doc.number}`, Author: business.name } });
  for (const f of ['inter-400', 'inter-700', 'cairo-400', 'cairo-700', 'barlow-700']) pdf.registerFont(f, asset(f + '.ttf'));
  const p = parts(doc);

  // --- text: Inter for Latin, Cairo for Arabic, wrapped here because a line can mix both ---
  const font = (ar, bold) => `${ar ? 'cairo' : 'inter'}-${bold ? 700 : 400}`;
  const known = {};
  const safe = (s, name) => { // characters the font lacks: drop the accent, else "?"
    pdf.font(name);
    const has = ch => (known[name + ch] ??= pdf._font.font.hasGlyphForCodePoint(ch.codePointAt(0)));
    return [...s].map(ch => (has(ch) ? ch : [...ch.normalize('NFD')].find(has) || (/[\p{M}\p{Cf}\ufe0f]/u.test(ch) ? '' : '?'))).join('');
  };
  // Pieces of a line in the order they are drawn, left to right: one per Arabic word, space or Latin stretch.
  function runs(s, bold) {
    let list = s.split(/([\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufefc]+(?:\s+[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufefc]+)*)/).filter(Boolean)
      .map(t => (ARABIC.test(t) ? t.split(/(\s+)/).reverse() : t.split(/^(\s+)|(\s+)$/).filter(Boolean)));
    if (ARABIC.test((s.match(/\p{L}/u) || [''])[0])) list = list.reverse().map(g => (ARABIC.test(g.join('')) ? g : g.reverse())); // reads right to left
    return list.flat().map(t => { const name = font(ARABIC.test(t), bold); return { name, t: safe(t, name) }; });
  }
  const width = (s, size, bold) => runs(s, bold).reduce((w, r) => w + pdf.font(r.name).fontSize(size).widthOfString(r.t), 0);
  function wrap(text, max, size, bold) {
    const out = [];
    for (const para of String(text).replace(/\r/g, '').replace(/\t/g, ' ').split('\n')) {
      let line = '';
      for (let word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (width(next, size, bold) <= max) { line = next; continue; }
        if (line) out.push(line);
        while (width(word, size, bold) > max) { // one very long word
          let n = word.length - 1;
          while (n > 1 && width(word.slice(0, n), size, bold) > max) n--;
          out.push(word.slice(0, n)); word = word.slice(n);
        }
        line = word;
      }
      out.push(line);
    }
    return out;
  }
  function put(s, x, y, { size = 9.5, bold, color = INK, align, w = 0 } = {}) {
    if (align) { const free = w - width(s, size, bold); x += align === 'right' ? free : free / 2; }
    for (const r of runs(s, bold)) {
      pdf.font(r.name).fontSize(size).fillColor(color);
      pdf.text(r.t, x, y + size * 0.95, { lineBreak: false, baseline: 'alphabetic' });
      x += pdf.widthOfString(r.t);
    }
  }
  const block = (lines, x, y, o) => lines.forEach((s, i) => put(s, x, y + i * (o.lead || 14), o));
  const box = (x, y, w, h, color) => pdf.rect(x, y, w, h).fill(color);

  const topEdge = () => box(0, 0, 595.28, 5, GOLD);
  let y = 40;
  const room = (h, again) => { if (y + h > BOTTOM) { pdf.addPage(); topEdge(); y = 40; if (again) again(); } };

  // --- top: logo and contact details, title box ---
  topEdge();
  pdf.image(asset('logo.png'), L, y, { width: 215 });
  const contact = [business.phone, business.email].filter(Boolean).join(' · ');
  const under = [business.address, contact, business.trn && 'TRN ' + business.trn].filter(Boolean).flatMap(s => wrap(s, 265, 8.5));
  block(under, L, y + 78, { size: 8.5, color: MUTED, lead: 12.5 });
  const bx = 340, bw = R - bx;
  box(bx, y, bw, 34, NAVY); box(bx, y + 34, bw, 2.2, GOLD);
  pdf.font('barlow-700').fontSize(22).fillColor(LIGHT_GOLD).text(p.title, bx, y + 24.5, { width: bw, align: 'center', characterSpacing: 1.2, lineBreak: false, baseline: 'alphabetic' });
  let by = y + 36.2;
  for (const [k, v] of [[p.number, doc.number], ['Date', date(doc.issue_date)], [p.due, date(doc.due_date)]]) {
    if (!v) continue;
    const vl = wrap(v, bw - 100, 9.5, true), h = 8 + vl.length * 13;
    pdf.lineWidth(0.6).strokeColor(RULE).rect(bx, by, bw, h).stroke().moveTo(bx + 84, by).lineTo(bx + 84, by + h).stroke();
    put(k, bx + 8, by + 5, { size: 9, color: MUTED });
    block(vl, bx + 92, by + 5, { bold: true, lead: 13 });
    by += h;
  }
  y = Math.max(y + 78 + under.length * 12.5, by) + 18;

  // --- customer ---
  const c = doc.customer;
  box(L, y, W, 21, NAVY); box(L, y, 4, 21, GOLD);
  put('Customer', L + 12, y + 5, { bold: true, color: '#fff' });
  y += 28;
  for (const [k, v] of [['Name', c.name], ['Phone', c.phone], ['Email', c.email], ['Address', c.address], ['TRN', c.trn]]) {
    if (!v) continue;
    const vl = wrap(v, W - 100, 9.5);
    put(k, L + 10, y, { color: MUTED });
    block(vl, L + 86, y, {});
    y += vl.length * 14 + 1;
  }
  y += 12;

  // --- items ---
  const col = { qty: 318, unit: 362, rate: 410, amt: 480 };
  const head = () => {
    box(L, y, W, 21, NAVY);
    const o = { bold: true, color: '#fff', size: 9 };
    put('Description', L + 10, y + 5.5, o); put('Qty', col.qty, y + 5.5, { ...o, align: 'center', w: 44 }); put('Unit', col.unit, y + 5.5, { ...o, align: 'center', w: 48 });
    put('Rate', col.rate, y + 5.5, { ...o, align: 'right', w: 62 }); put('Amount', col.amt, y + 5.5, { ...o, align: 'right', w: R - col.amt - 10 });
    y += 21;
  };
  head();
  doc.lines.forEach((l, i) => {
    const dl = wrap(l.description, col.qty - L - 18, 9.5), ul = wrap(l.unit || '-', 46, 9.5);
    // a description longer than a page continues on the next one
    for (let from = 0, first = true; from < dl.length; first = false) {
      room(Math.min(dl.length - from, 3) * 14 + 13, head);
      const n = Math.min(dl.length - from, Math.floor((BOTTOM - y - 13) / 14)), h = Math.max(n, first ? ul.length : 0) * 14 + 13;
      if (i % 2) box(L, y, W, h, BAND);
      block(dl.slice(from, from + n), L + 10, y + 6, {});
      if (first) {
        put(String(l.qty), col.qty, y + 6, { align: 'center', w: 44 });
        block(ul, col.unit, y + 6, { align: 'center', w: 48 });
        put(amount(l.rate), col.rate, y + 6, { align: 'right', w: 62 });
        put(amount(p.t.lines[i]), col.amt, y + 6, { align: 'right', w: R - col.amt - 10, bold: true });
      }
      y += h; from += n;
      pdf.lineWidth(0.6).strokeColor(RULE).moveTo(L, y).lineTo(R, y).stroke();
    }
  });

  // --- totals ---
  const sx = 310, sw = R - sx, pair = ([k, v], bold) => { put(k, sx + 10, y, { bold }); put(v, sx, y, { align: 'right', w: sw - 10, bold }); y += 17; };
  const wl = wrap(amountInWords(p.t.total), W, 8.5);
  room(10 + p.sums.length * 17 + 34 + wl.length * 12 + 10 + p.after.length * 17 + (p.stamp ? 40 : 0));
  y += 10;
  p.sums.forEach(r => pair(r));
  y += 2;
  const g = pdf.linearGradient(sx, y, R, y); g.stop(0, '#d9ae45').stop(0.55, '#f3dc94').stop(1, '#dcb54e');
  pdf.rect(sx, y, sw, 29).fill(g);
  put(p.total, sx + 10, y + 7.5, { size: 12, bold: true, color: NAVY });
  put('AED ' + amount(p.t.total), sx, y + 7.5, { size: 12, bold: true, color: NAVY, align: 'right', w: sw - 10 });
  y += 34;
  block(wl, L, y, { size: 8.5, color: MUTED, align: 'right', w: W, lead: 12 });
  y += wl.length * 12 + 8;
  p.after.forEach((r, i) => pair(r, i === 1));
  if (p.stamp) {
    pdf.save().rotate(-4, { origin: [R - 40, y + 16] }).lineWidth(2).strokeColor(GREEN).rect(R - 78, y + 4, 72, 26).stroke();
    pdf.font('barlow-700').fontSize(18).fillColor(GREEN).text(p.stamp, R - 78, y + 23.5, { width: 72, align: 'center', characterSpacing: 1.5, lineBreak: false, baseline: 'alphabetic' }).restore();
    y += 40;
  }

  // --- bank account details ---
  const bank = bankRows(doc).map(([k, v]) => [k + ':', wrap(v, W - 124, 9, true)]);
  if (bank.length) {
    const h = bank.reduce((n, r) => n + r[1].length * 14, 0) + 13;
    room(h + 32);
    y += 14;
    put('Bank Account Details', L, y, { bold: true, color: '#86621a', size: 10 });
    y += 18;
    box(L, y, W, h, BAND); box(L, y, 3, h, GOLD);
    let ty = y + 7;
    for (const [k, vl] of bank) { put(k, L + 14, ty, { size: 9, color: MUTED }); block(vl, L + 112, ty, { size: 9, bold: true }); ty += vl.length * 14; }
    y += h;
  }

  // --- notes ---
  if (doc.notes) {
    const nl = wrap(doc.notes, W - 26, 9);
    room(Math.min(nl.length, 4) * 13.5 + 50);
    y += 14;
    put('Notes', L, y, { bold: true, color: '#86621a', size: 10 });
    y += 18;
    for (let from = 0; from < nl.length;) {
      room(30);
      const n = Math.min(nl.length - from, Math.floor((BOTTOM - y - 14) / 13.5)), h = n * 13.5 + 14;
      box(L, y, W, h, BAND); box(L, y, 3, h, GOLD);
      block(nl.slice(from, from + n), L + 14, y + 7, { size: 9, lead: 13.5 });
      y += h; from += n;
    }
  }

  // --- footer on every page ---
  const { count } = pdf.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    pdf.switchToPage(i);
    box(L, 786, W, 1.4, GOLD);
    put(business.name, L, 793, { size: 8.5, bold: true, color: NAVY, align: 'center', w: W });
    const line = wrap([business.address, contact].filter(Boolean).join(' · '), W, 8.5);
    block(line.slice(0, 2), L, 806, { size: 8.5, color: MUTED, align: 'center', w: W, lead: 11.5 });
    if (count > 1) put(`Page ${i + 1} of ${count}`, L, 793, { size: 8, color: MUTED, align: 'right', w: W });
  }
  pdf.end();
  return pdf;
}

module.exports = { drawPdf };
