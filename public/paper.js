// The quotation / invoice "paper": money rules and HTML. Used by the admin editor (in the
// browser) and by the customer's page (api/doc.js). lib/pdf.js draws the same design as a PDF.
(function (root) {
  const round2 = v => (Number.isFinite(v) ? Math.round((v + Number.EPSILON * Math.sign(v) * 100) * 100) / 100 : 0);
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const amount = v => round2(num(v)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = v => 'AED ' + amount(v);

  // Each line is rounded before adding up, so the total always matches the column the customer sees.
  // The discount comes off before VAT, as UAE VAT rules require.
  function totals(doc) {
    const lines = doc.lines.map(l => round2(num(l.qty) * num(l.rate)));
    const subtotal = round2(lines.reduce((a, b) => a + b, 0));
    const dv = Math.max(0, num(doc.discount_value));
    const discount = doc.discount_type === 'percent' ? round2(subtotal * Math.min(100, dv) / 100) : round2(Math.min(dv, subtotal));
    const vat = doc.vat_enabled ? round2((subtotal - discount) * num(doc.vat_rate) / 100) : 0;
    const total = round2(subtotal - discount + vat);
    const paid = doc.kind === 'invoice' ? round2(Math.max(0, num(doc.paid))) : 0;
    const balance = round2(Math.max(0, total - paid));
    return { lines, subtotal, discount, vat, total, paid, balance, state: paid <= 0 ? 'unpaid' : balance <= 0 ? 'paid' : 'partly paid' };
  }

  const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  function words(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + words(n % 100) : '');
    const [size, name] = n >= 1e9 ? [1e9, 'billion'] : n >= 1e6 ? [1e6, 'million'] : [1e3, 'thousand'], rest = n % size;
    return `${words(Math.floor(n / size))} ${name}` + (rest ? (rest < 100 ? ' and ' : ', ') + words(rest) : '');
  }
  function amountInWords(v) {
    const whole = Math.floor(round2(v)), fils = Math.round((round2(v) - whole) * 100), w = words(whole);
    return `${w[0].toUpperCase()}${w.slice(1)} UAE Dirhams${fils ? ` and ${words(fils)} Fils` : ''} only`;
  }

  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const date = iso => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ''); return m ? `${m[3]} ${MONTHS[m[2] - 1]} ${m[1]}` : ''; };

  // 050... -> 97150..., 00971... -> 971...
  const intlPhone = p => String(p || '').replace(/\D/g, '').replace(/^00/, '').replace(/^0(?=\d{8,9}$)/, '971').replace(/^(5\d{8})$/, '971$1');

  const pdfName = doc => (doc.number.replace(/[^\w.-]+/g, '-') || 'document') + '.pdf';

  // Bank account details. The keys are the same in a document's bank and, with bank_ in front, in the settings.
  const BANK = [['name', 'Bank Name'], ['account', 'Account Number'], ['iban', 'IBAN Number'], ['swift', 'SWIFT Code'], ['branch', 'Branch']];
  const defaultBank = b => { const bank = Object.fromEntries(BANK.map(([k]) => [k, b['bank_' + k] || ''])); return { show: BANK.some(([k]) => bank[k]), ...bank }; };
  const bankRows = doc => (doc.bank && doc.bank.show ? BANK.map(([k, label]) => [label, doc.bank[k]]).filter(r => r[1]) : []);

  // The wording and rows of a document, shared by the HTML and the PDF.
  function parts(doc) {
    const inv = doc.kind === 'invoice', t = totals(doc);
    const sums = [];
    if (t.discount || t.vat || doc.vat_enabled) sums.push(['Subtotal', money(t.subtotal)]);
    if (t.discount) sums.push([doc.discount_type === 'percent' ? `Discount ${num(doc.discount_value)}%` : 'Discount', '- ' + money(t.discount)]);
    if (doc.vat_enabled) sums.push([`VAT ${num(doc.vat_rate)}%`, money(t.vat)]);
    return {
      t, sums,
      title: inv ? (doc.vat_enabled ? 'TAX INVOICE' : 'INVOICE') : 'QUOTATION',
      number: inv ? 'Invoice no.' : 'Quotation no.', due: inv ? 'Due date' : 'Valid until', total: inv ? 'Total due' : 'Total',
      after: t.paid ? [['Paid', money(t.paid)], ['Balance due', money(t.balance)]] : [],
      stamp: inv && t.total > 0 && t.state === 'paid' ? 'PAID' : ''
    };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const row = (cls, [k, v]) => `<div class="${cls}"><span>${esc(k)}</span><span>${esc(v)}</span></div>`;

  function sumsHtml(doc) {
    const p = parts(doc);
    return p.sums.map(r => row('p-sum', r)).join('') + row('p-total', [p.total, money(p.t.total)]) + `<div class="p-words">${esc(amountInWords(p.t.total))}</div>`
      + p.after.map(r => row('p-sum', r)).join('') + (p.stamp ? `<div class="p-stamp">${p.stamp}</div>` : '');
  }

  // edit: every value becomes an input that looks like the printed text (data-f / data-line name the field).
  function html(doc, business, edit) {
    const p = parts(doc), c = doc.customer;
    const field = (f, v, label, type) => (edit
      ? type === 'area' ? `<textarea class="ed" rows="1" data-f="${f}" aria-label="${label}" placeholder="${label}">${esc(v)}</textarea>`
        : `<input class="ed" type="${type || 'text'}" data-f="${f}" aria-label="${label}" placeholder="${label}" value="${esc(v)}">`
      : `<span dir="auto">${esc(type === 'date' ? date(v) : v)}</span>`);
    const pair = (k, f, v, label) => (edit || v ? `<div><dt>${k}</dt><dd>${field(f, v, label || k)}</dd></div>` : '');
    const cell = (i, k, v, label, type) => (edit
      ? k === 'description' ? `<textarea class="ed" rows="1" data-line="${i}" data-k="${k}" aria-label="${label}" placeholder="${label}">${esc(v)}</textarea>`
        : `<input class="ed" type="${type || 'text'}" ${type ? 'min="0" step="any" inputmode="decimal"' : ''} data-line="${i}" data-k="${k}" aria-label="${label}" placeholder="${label}" value="${esc(v)}">`
      : `<span dir="auto">${esc(k === 'rate' ? amount(v) : v)}</span>`);
    const contact = [business.phone, business.email].filter(Boolean).map(esc).join(' · ');
    return `<div class="paper${edit ? ' editing' : ''}">
  <div class="p-top">
    <div class="p-brand"><img src="/assets/img/logo.png" alt="${esc(business.name)}" width="760" height="249">
      <div>${[esc(business.address), contact, business.trn && 'TRN ' + esc(business.trn)].filter(Boolean).join('<br>')}</div></div>
    <div class="p-box"><div class="p-title">${p.title}</div>
      <dl><div><dt>${p.number}</dt><dd>${field('number', doc.number, edit && !doc.number ? 'Automatic' : p.number)}</dd></div>
      <div><dt>Date</dt><dd>${field('issue_date', doc.issue_date, 'Date', 'date')}</dd></div>
      ${edit || doc.due_date ? `<div><dt>${p.due}</dt><dd>${field('due_date', doc.due_date, p.due, 'date')}</dd></div>` : ''}</dl></div>
  </div>
  <div class="p-bar">Customer</div>
  <dl class="p-pairs">${pair('Name', 'name', c.name, 'Customer name')}${pair('Phone', 'phone', c.phone)}${pair('Email', 'email', c.email)}${pair('Address', 'address', c.address)}${pair('TRN', 'trn', c.trn, 'Customer TRN (optional)')}</dl>
  <table class="p-items"><thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Unit</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>
  ${doc.lines.map((l, i) => `<tr><td class="d">${cell(i, 'description', l.description, 'Describe the work')}</td><td class="n" data-l="Qty">${cell(i, 'qty', l.qty, 'Qty', 'number')}</td><td class="n" data-l="Unit">${cell(i, 'unit', l.unit, 'Unit')}</td><td class="r" data-l="Rate">${cell(i, 'rate', l.rate, 'Rate', 'number')}</td><td class="r" data-l="Amount"><b data-amount="${i}">${amount(p.t.lines[i])}</b>${edit && doc.lines.length > 1 ? `<button type="button" class="p-rm" data-remove="${i}" aria-label="Remove line ${i + 1}">×</button>` : ''}</td></tr>`).join('')}
  </tbody></table>
  ${edit ? '<button type="button" class="p-add" data-add>+ Add line</button>' : ''}
  <div class="p-sums" data-sums>${sumsHtml(doc)}</div>
  ${edit ? `<div class="p-note p-bank${doc.bank.show ? '' : ' off'}"><h4>Bank Account Details<label><input type="checkbox" data-bank="show" ${doc.bank.show ? 'checked' : ''}> Include</label></h4><dl class="p-pairs">${BANK.map(([k, label]) => `<div><dt>${label}:</dt><dd><input class="ed" type="text" data-bank="${k}" aria-label="${label}" value="${esc(doc.bank[k])}"></dd></div>`).join('')}</dl></div>`
    : bankRows(doc).length ? `<div class="p-note p-bank"><h4>Bank Account Details</h4><dl class="p-pairs">${bankRows(doc).map(([k, v]) => `<div><dt>${k}:</dt><dd><span dir="auto">${esc(v)}</span></dd></div>`).join('')}</dl></div>` : ''}
  ${edit || doc.notes ? `<div class="p-note"><h4>Notes</h4>${edit ? field('notes', doc.notes, 'Terms, timing, what is included', 'area') : `<p dir="auto">${esc(doc.notes)}</p>`}</div>` : ''}
  <div class="p-foot"><b>${esc(business.name)}</b><br>${[esc(business.address), contact].filter(Boolean).join(' · ')}</div>
</div>`;
  }

  const Paper = { round2, num, amount, money, totals, amountInWords, date, intlPhone, pdfName, BANK, defaultBank, bankRows, parts, esc, sumsHtml, html };
  if (typeof module === 'object') module.exports = Paper; else root.Paper = Paper;
})(this);
