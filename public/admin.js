// Admin: quote requests, customers, quotations, invoices and settings.
// The page shown follows the address: #requests, #customers/12, #quotations, #doc/5, #edit/5, #new/invoice...
const $ = id => document.getElementById(id);
const { BANK, defaultBank, esc, money, date, totals, intlPhone, pdfName, sumsHtml, parts, html: paperHtml, amount, num, round2 } = Paper;
const view = $('view');
let business, dirty = false, current = '', turn = 0;

/* ---------- helpers ---------- */
// The gold bar at the top runs while anything is loading or saving.
let working = 0;
const bar = n => { working += n; $('bar').hidden = !working; };
async function api(...args) { bar(1); try { return await request(...args); } finally { bar(-1); } }
async function request(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }).catch(() => { throw new Error('No connection. Please try again.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') showLogin();
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status });
  return data;
}
// A spinner on the button that was pressed, until its work is finished.
async function busy(b, fn) {
  b.classList.add('busy'); b.disabled = true; b.setAttribute('aria-busy', 'true');
  try { return await fn(); } finally { b.classList.remove('busy'); b.disabled = false; b.removeAttribute('aria-busy'); }
}
// Grey shapes where the content will appear
const skeleton = page => `<div class="skel" role="status"><span class="sr">Loading...</span>${page
  ? `<div class="panel"><i style="width:35%;height:60px"></i><br>${[90, 60, 75].map(w => `<i style="width:${w}%"></i>`).join('')}<br>${'<i style="height:30px"></i>'.repeat(4)}</div>`
  : '<div class="card"><div><i style="width:70%"></i><i style="width:50%"></i></div><div><i style="width:45%"></i><i style="width:80%"></i></div><div><i style="width:80px"></i></div></div>'.repeat(4)}</div>`;
function showLogin() {
  $('boot').hidden = true;
  $('app').hidden = true; $('login').hidden = false; dirty = false; business = null;
  view.replaceChildren(); if ($('dialog').open) $('dialog').close();
  $('password').focus();
}
function fail(e) {
  if (e.status === 401) return;
  if (!business) { $('boot').hidden = $('login').hidden = true; $('app').hidden = false; view.innerHTML = skeleton(); }
  view.querySelectorAll('.skel').forEach(s => { s.outerHTML = '<p class="empty"><button onclick="route()">Try again</button></p>'; });
  $('error').textContent = e.message; $('error').hidden = false;
  $('error').scrollIntoView({ block: 'center' });
}
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2500); }
const run = fn => async (...a) => { $('error').hidden = true; try { await fn(...a); } catch (e) { fail(e); } };
const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
const dubaiDate = (days = 0) => new Date(Date.now() + days * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
const waUrl = (phone, text) => `https://wa.me/${intlPhone(phone)}?text=${encodeURIComponent(text)}`;
const badge = s => `<span class="badge s-${s.split(' ')[0]}">${s}</span>`;
const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };

// A small form in a dialog. fields: [name, label, type]. save() may throw to keep it open.
function formDialog(title, fields, values, save) {
  const f = $('dialog').firstElementChild;
  f.innerHTML = `<h2>${esc(title)}</h2><p class="error" role="alert" hidden></p><div class="fields">${inputs(fields, values)}</div>
    <div class="actions"><button type="button" data-cancel>Cancel</button><button class="gold">Save</button></div>`;
  f.querySelector('[data-cancel]').onclick = () => $('dialog').close();
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('.gold'), err = f.querySelector('.error');
    err.hidden = true;
    try { await busy(b, () => save(Object.fromEntries(new FormData(f)))); $('dialog').close(); } catch (x) { err.textContent = x.message; err.hidden = false; }
  };
  $('dialog').showModal();
}
const inputs = (fields, values) => fields.map(([k, label, type]) => {
  const v = esc(values[k] ?? '');
  const el = type === 'area' ? `<textarea name="${k}" rows="4">${v}</textarea>`
    : `<input name="${k}" type="${type || 'text'}" value="${v}" ${type === 'number' ? 'min="0" step="0.01"' : ''}>`;
  return `<label class="${type === 'area' ? 'wide' : ''}">${label}${el}</label>`;
}).join('');

/* ---------- lists: tabs, search and "load more" ---------- */
async function list({ title, button, path, tabs, placeholder, card, empty }) {
  const mine = turn, state = { status: '', q: '' };
  let rows = [], latest = 0;
  view.innerHTML = `<div class="head"><h1>${title}</h1>${button}</div><div class="tools">${tabs ? `<div class="tabs">${tabs.map(([v, l]) => `<button data-status="${v}">${l}<b></b></button>`).join('')}</div>` : ''}
    <input type="search" placeholder="${placeholder}" aria-label="${placeholder}"></div><div class="rows">${skeleton()}</div><button class="more" hidden>Load more</button>`;
  const load = run(async more => {
    const id = ++latest, p = new URLSearchParams(state);
    if (more === true) p.set('before', rows[rows.length - 1].id);
    const box = view.querySelector('.rows');
    view.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.status === state.status));
    if (more !== true && rows.length) box.classList.add('stale');
    let d;
    try { d = await api(`${path}${path.includes('?') ? '&' : '?'}${p}`); } finally { if (id === latest) box.classList.remove('stale'); }
    if (id !== latest || mine !== turn) return; // something newer is on screen
    rows = more === true ? rows.concat(d.rows) : d.rows;
    box.innerHTML = rows.map(card).join('') || `<p class="empty">${state.q || state.status ? 'Nothing matches.' : empty}</p>`;
    view.querySelector('.more').hidden = !d.more;
    view.querySelectorAll('.tabs button').forEach(b => {
      if (d.counts) b.querySelector('b').textContent = b.dataset.status ? d.counts[b.dataset.status] : Object.values(d.counts).reduce((x, y) => x + y, 0);
    });
  });
  refresh = load;
  view.querySelector('.more').onclick = e => busy(e.target, () => load(true));
  view.querySelector('.tabs')?.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.status = b.dataset.status; load(); } });
  view.querySelector('[type=search]').oninput = e => { state.q = e.target.value.trim(); search(); };
  const search = debounce(load, 250);
  await load();
}
let refresh = () => {}; // reloads what is on screen after a change

/* ---------- cards ---------- */
const requestCard = q => `<div class="card s-${q.status}">
  <div><h2>${q.customer_id ? `<a href="#customers/${q.customer_id}">${esc(q.name)}</a>` : esc(q.name)}</h2><span class="muted">${when.format(new Date(q.created_at))}</span></div>
  <div class="mid"><b>${esc(q.service)}</b><div class="muted">${esc([q.area, q.property, q.date && 'Preferred date: ' + date(q.date), q.phone, q.email].filter(Boolean).join(' · '))}</div>${q.details ? `<p>${esc(q.details)}</p>` : ''}</div>
  <div class="right">${badge(q.status === 'new' ? 'new' : 'handled')}</div>
  <div class="actions"><a class="btn gold" href="#new/quotation?request=${q.id}">Create quotation</a><a class="btn" href="#new/invoice?request=${q.id}">Create invoice</a>
    <a class="btn navy" href="tel:${esc(q.phone.replace(/[^\d+]/g, ''))}">Call</a><a class="btn wa" target="_blank" rel="noopener" href="${esc(waUrl(q.phone, `Hello ${q.name}, this is ${business.name} about your request for ${q.service}.`))}">WhatsApp</a>
    <button class="danger" data-act="request-delete" data-id="${q.id}">Delete</button></div></div>`;

const customerCard = c => `<div class="card"><div><h2><a href="#customers/${c.id}">${esc(c.name)}</a></h2><span class="muted">${esc(c.phone)}</span></div>
  <div class="mid">${esc([c.email, c.address].filter(Boolean).join(' · '))}<div class="muted">${c.requests} requests · ${c.quotations} quotations · ${c.invoices} invoices</div></div><div></div>
  <div class="actions"><a class="btn" href="#customers/${c.id}">Open</a><a class="btn gold" href="#new/quotation?customer=${c.id}">Create quotation</a><a class="btn" href="#new/invoice?customer=${c.id}">Create invoice</a>
    <button data-act="customer-edit" data-id="${c.id}">Edit</button><button class="danger" data-act="customer-delete" data-id="${c.id}">Delete</button></div></div>`;

const docState = d => { const t = totals(d); return d.kind === 'invoice' && d.status !== 'draft' || t.paid ? t.state : d.status; };
const docCard = d => { const t = totals(d); return `<div class="card s-${docState(d).split(' ')[0]}">
  <div><h2><a href="#doc/${d.id}">${esc(d.number)}</a></h2><span class="muted">${date(d.issue_date)}</span></div>
  <div class="mid"><b>${esc(d.customer.name)}</b><div class="muted">${esc(d.customer.phone)}</div></div>
  <div class="right"><div class="money">${money(t.total)}</div>${t.paid && t.balance ? `<div class="muted">Balance ${money(t.balance)}</div>` : ''}${badge(docState(d))}</div>
  <div class="actions"><a class="btn" href="#doc/${d.id}">Open / send</a><a class="btn" href="#edit/${d.id}">Edit</a><button class="danger" data-act="doc-delete" data-id="${d.id}">Delete</button></div></div>`; };

/* ---------- pages ---------- */
const pages = {
  requests: () => list({ title: 'Quote requests', path: 'quotes', button: '', tabs: [['', 'All'], ['new', 'New'], ['handled', 'Handled']], placeholder: 'Search name, phone or service', card: requestCard, empty: 'No quote requests yet. New ones from the website will appear here.' }),

  async customers(id) {
    if (!id) return list({ title: 'Customers', path: 'customers', button: '<button class="gold" data-act="customer-new">+ New customer</button>', placeholder: 'Search name, phone or email', card: customerCard, empty: 'No customers yet. Everyone who requests a quote is added here automatically.' });
    const mine = turn;
    refresh = run(async () => {
      const { customer: c, requests, docs } = await api('customers?id=' + id);
      if (mine !== turn) return;
      const part = (t, l) => (l.length ? `<h2 class="sub">${t}</h2>${l.join('')}` : '');
      view.innerHTML = `<div class="head"><h1>${esc(c.name)}</h1><a class="btn gold" href="#new/quotation?customer=${c.id}">Create quotation</a><a class="btn" href="#new/invoice?customer=${c.id}">Create invoice</a></div>
        <div class="panel"><dl>${[['Phone', c.phone], ['Email', c.email], ['Address', c.address], ['TRN', c.trn], ['Notes', c.notes]].filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        <div class="actions" style="margin-top:1rem">${c.phone ? `<a class="btn navy" href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">Call</a><a class="btn wa" target="_blank" rel="noopener" href="${esc(waUrl(c.phone, `Hello ${c.name}, `))}">WhatsApp</a>` : ''}
        <button data-act="customer-edit" data-id="${c.id}">Edit</button><button class="danger" data-act="customer-delete" data-id="${c.id}">Delete</button></div></div>`
        + part('Quotations', docs.filter(d => d.kind === 'quotation').map(docCard)) + part('Invoices', docs.filter(d => d.kind === 'invoice').map(docCard)) + part('Quote requests', requests.map(requestCard));
    });
    await refresh();
  },

  quotations: () => list({ title: 'Quotations', path: 'docs?kind=quotation', button: '<a class="btn gold" href="#new/quotation">+ New quotation</a>', tabs: [['', 'All'], ['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['declined', 'Declined']], placeholder: 'Search number, name or phone', card: docCard, empty: 'No quotations yet.' }),
  invoices: () => list({ title: 'Invoices', path: 'docs?kind=invoice', button: '<a class="btn gold" href="#new/invoice">+ New invoice</a>', tabs: [['', 'All'], ['unpaid', 'Unpaid'], ['paid', 'Paid'], ['draft', 'Draft']], placeholder: 'Search number, name or phone', card: docCard, empty: 'No invoices yet.' }),

  async settings() {
    view.innerHTML = `<div class="head"><h1>Settings</h1></div><form class="panel"><p class="muted" style="margin-bottom:1rem">Printed on every quotation and invoice, including ones already sent.</p><div class="fields">${inputs([['name', 'Company name'], ['address', 'Address'], ['phone', 'Phone / WhatsApp'], ['email', 'Email', 'email'], ['trn', 'Tax registration number (TRN), if VAT registered']], business)}
      <h2 class="sub wide">Bank account details <span class="muted">(filled in on new quotations and invoices)</span></h2>${inputs(BANK.map(([k, label]) => ['bank_' + k, label]), business)}
      ${inputs([['quotation_notes', 'Standard notes on new quotations', 'area'], ['invoice_notes', 'Standard notes on new invoices', 'area']], business)}</div><div class="actions" style="margin-top:1rem"><button class="gold">Save settings</button></div></form>`;
    view.querySelector('form').onsubmit = run(async e => { e.preventDefault(); business = await busy(e.target.querySelector('.gold'), () => api('settings', 'PUT', Object.fromEntries(new FormData(e.target)))); toast('Settings saved'); });
  },

  async doc(id) {
    const mine = turn;
    refresh = run(async () => {
      const d = await api('docs?id=' + id);
      if (mine !== turn) return;
      const inv = d.kind === 'invoice', t = totals(d), kind = inv ? 'invoice' : 'quotation';
      const link = `${location.origin}/d/${d.token}`, pdf = `${link}/${pdfName(d)}`;
      const msg = [`Hello ${d.customer.name},`, '', `Here is your ${kind} ${d.number} from ${business.name}.`, `${t.paid ? 'Balance due' : 'Total'}: ${money(t.paid ? t.balance : t.total)}`, d.due_date && `${parts(d).due}: ${date(d.due_date)}`, '', `View: ${link}`, `PDF: ${pdf}`, '', 'Thank you.'].filter((x, i) => x || i !== 4).join('\n');
      view.innerHTML = `<div class="head"><h1>${esc(d.number)} ${badge(docState(d))}</h1>${d.customer_id ? `<a href="#customers/${d.customer_id}">${esc(d.customer.name)}</a>` : ''}</div>
        <div class="panel actions">
          <a class="btn wa" data-act="doc-sent" data-id="${d.id}" data-status="${d.status}" target="_blank" rel="noopener" href="${esc(d.customer.phone ? waUrl(d.customer.phone, msg) : 'https://wa.me/?text=' + encodeURIComponent(msg))}">Send by WhatsApp</a>
          <a class="btn navy" data-act="doc-sent" data-id="${d.id}" data-status="${d.status}" href="${esc(`mailto:${encodeURIComponent(d.customer.email).replace('%40', '@')}?subject=${encodeURIComponent(`${inv ? 'Invoice' : 'Quotation'} ${d.number} - Abid Star`)}&body=${encodeURIComponent(msg.replace(/\n/g, '\r\n'))}`)}">Send by email</a>
          <a class="btn gold" href="${esc(pdf)}" data-pdf download>Download PDF</a>
          <button data-act="copy" data-text="${esc(link)}">Copy link</button><a class="btn" href="${esc(link)}" target="_blank">Customer's view</a>
          <a class="btn" href="#edit/${d.id}">Edit</a>
          ${inv ? (t.balance ? `<button data-act="doc-pay" data-id="${d.id}" data-paid="${t.paid}" data-balance="${t.balance}">Record payment</button>` : '') + (d.quotation_id ? `<a class="btn" href="#doc/${d.quotation_id}">Quotation ${esc(d.quotation_number)}</a>` : '')
    : d.invoice_id ? `<a class="btn" href="#doc/${d.invoice_id}">Invoice ${esc(d.invoice_number)}</a>` : `<button data-act="doc-convert" data-id="${d.id}">Convert to invoice</button>`}
          <select data-act="doc-status" data-id="${d.id}" aria-label="Status">${(inv ? ['draft', 'sent'] : ['draft', 'sent', 'accepted', 'declined']).map(s => `<option value="${s}" ${s === d.status ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
          <button class="danger" data-act="doc-delete" data-id="${d.id}">Delete</button>
        </div>${paperHtml(d, business)}`;
    });
    await refresh();
  },

  async edit(id) { const mine = turn, d = await api('docs?id=' + id); if (!BANK.some(([k]) => d.bank[k])) d.bank = { ...defaultBank(business), show: false }; if (mine === turn) editor(d); },

  async new(kind, params) {
    const mine = turn, inv = kind === 'invoice';
    const d = { kind: inv ? 'invoice' : 'quotation', number: '', customer: { name: '', phone: '', email: '', address: '', trn: '' }, customer_id: null, issue_date: dubaiDate(), due_date: dubaiDate(inv ? 7 : 14), lines: [{ description: '', qty: 1, unit: 'job', rate: 0 }], vat_enabled: Boolean(business.trn), vat_rate: 5, discount_type: 'percent', discount_value: 0, paid: 0, bank: defaultBank(business), notes: inv ? business.invoice_notes : business.quotation_notes };
    const q = params.get('request') && await api('quotes?id=' + params.get('request'));
    const cid = q ? q.customer_id : params.get('customer');
    const c = cid && (await api('customers?id=' + cid)).customer;
    if (c) { d.customer_id = c.id; for (const k in d.customer) d.customer[k] = c[k]; }
    if (q) {
      if (!c) Object.assign(d.customer, { name: q.name, phone: q.phone });
      d.customer.email = d.customer.email || q.email; d.customer.address = d.customer.address || q.area;
      d.lines[0].description = q.service + (q.details ? '\n' + q.details : '');
      d.request_id = q.id;
    }
    if (mine === turn) editor(d);
  }
};

/* ---------- editor: type directly on the paper ---------- */
function editor(d) {
  view.innerHTML = `<div class="head"><h1>${d.id ? 'Edit ' + esc(d.number) : 'New ' + d.kind}</h1></div><div class="editor"><div class="sheet"></div><form class="side">
    <p class="muted">Click any highlighted text on the ${d.kind} to change it.</p>
    <div><label for="e-disc">Discount</label><div class="line"><input id="e-disc" type="number" min="0" step="any" data-s="discount_value" value="${d.discount_value || ''}" placeholder="0"><select data-s="discount_type" aria-label="Discount type"><option value="percent">%</option><option value="amount" ${d.discount_type === 'amount' ? 'selected' : ''}>AED</option></select></div></div>
    <div><label class="line"><input type="checkbox" data-s="vat_enabled" ${d.vat_enabled ? 'checked' : ''}> Add VAT</label><div class="line" style="margin-top:.4rem"><input type="number" min="0" max="100" step="any" data-s="vat_rate" value="${d.vat_rate}" aria-label="VAT rate">%</div>
      <p class="muted" data-trn hidden>Add your TRN in Settings before charging VAT.</p></div>
    <label class="line"><input type="checkbox" data-s="bank" ${d.bank.show ? 'checked' : ''}> Include bank details</label>
    ${d.kind === 'invoice' ? `<div><label for="e-paid">Amount paid (AED)</label><div class="line"><input id="e-paid" type="number" min="0" step="any" data-s="paid" value="${d.paid || ''}" placeholder="0"></div></div>` : ''}
    <p class="error" role="alert" hidden></p><button class="gold">${d.id ? 'Save changes' : 'Create ' + d.kind}</button><a class="btn" href="${d.id ? '#doc/' + d.id : '#' + d.kind + 's'}">Cancel</a></form></div>`;
  const sheet = view.querySelector('.sheet'), side = view.querySelector('.side'), err = side.querySelector('.error');
  const draw = () => { sheet.innerHTML = paperHtml(d, business, true); };
  const update = () => {
    const t = totals(d);
    sheet.querySelector('[data-sums]').innerHTML = sumsHtml(d);
    sheet.querySelector('.p-title').textContent = parts(d).title;
    sheet.querySelectorAll('[data-amount]').forEach(b => { b.textContent = amount(t.lines[b.dataset.amount]); });
    side.querySelector('[data-trn]').hidden = !d.vat_enabled || Boolean(business.trn);
  };
  draw(); update();
  sheet.oninput = e => {
    const { f, line, k, bank } = e.target.dataset, v = e.target.value;
    dirty = true;
    if (bank) d.bank[bank] = v;
    else if (line) d.lines[line][k] = k === 'qty' || k === 'rate' ? num(v) : v;
    else if (f in d.customer) d.customer[f] = v;
    else d[f] = v;
    update();
  };
  sheet.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    dirty = true;
    if (b.dataset.remove) d.lines.splice(b.dataset.remove, 1); else d.lines.push({ description: '', qty: 1, unit: '', rate: 0 });
    draw(); update();
    if (!b.dataset.remove) sheet.querySelector(`[data-line="${d.lines.length - 1}"]`).focus();
  };
  side.oninput = e => {
    const { s } = e.target.dataset;
    dirty = true;
    if (s === 'bank') { d.bank.show = e.target.checked; sheet.querySelector('.p-bank').classList.toggle('off', !d.bank.show); return; }
    d[s] = s === 'vat_enabled' ? e.target.checked : s === 'discount_type' ? e.target.value : num(e.target.value);
    update();
  };
  side.onsubmit = async e => {
    e.preventDefault();
    err.hidden = true;
    try {
      const r = await busy(side.querySelector('.gold'), () => api(d.id ? 'docs?id=' + d.id : 'docs', d.id ? 'PUT' : 'POST', d));
      dirty = false; toast('Saved');
      location.hash = '#doc/' + r.id;
    } catch (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'center' }); }
  };
}

/* ---------- actions on cards and pages ---------- */
const CUSTOMER = [['name', 'Name'], ['phone', 'Phone / WhatsApp', 'tel'], ['email', 'Email', 'email'], ['trn', 'TRN (optional)'], ['address', 'Address', 'area'], ['notes', 'Private notes', 'area']];
const saved = async t => { toast(t || 'Saved'); await refresh(); };
async function remove(path, question, page) {
  if (!confirm(question + ' This cannot be undone.')) return;
  await api(path, 'DELETE');
  toast('Deleted');
  if (page && location.hash === page.from) location.hash = page.to; else await refresh();
}
const actions = {
  'request-delete': id => remove('quotes?id=' + id, 'Delete this request?'),
  'customer-new': () => formDialog('New customer', CUSTOMER, {}, async v => { const c = await api('customers', 'POST', v); toast('Saved'); location.hash = '#customers/' + c.id; }),
  'customer-edit': async id => formDialog('Edit customer', CUSTOMER, (await api('customers?id=' + id)).customer, async v => { await api('customers?id=' + id, 'PUT', v); await saved(); }),
  'customer-delete': id => remove('customers?id=' + id, 'Delete this customer? Their requests, quotations and invoices are kept.', { from: '#customers/' + id, to: '#customers' }),
  'doc-delete': id => remove('docs?id=' + id, 'Delete this document? The customer\'s link will stop working.', { from: '#doc/' + id, to: view.querySelector('.p-title')?.textContent.includes('INVOICE') ? '#invoices' : '#quotations' }),
  'doc-convert': async id => { const r = await api('docs?convert=' + id, 'POST', {}); toast('Invoice created'); location.hash = '#doc/' + r.id; },
  'doc-sent': async (id, el) => { if (el.dataset.status === 'draft') { await api('docs?id=' + id, 'PATCH', { status: 'sent' }); await refresh(); } },
  'doc-pay': (id, el) => formDialog('Record payment', [['amount', 'Amount received (AED)', 'number']], { amount: el.dataset.balance }, async v => {
    const a = num(v.amount);
    if (a <= 0 || a > num(el.dataset.balance)) throw new Error(`Enter an amount up to the balance of ${money(el.dataset.balance)}.`);
    await api('docs?id=' + id, 'PATCH', { paid: round2(num(el.dataset.paid) + a) }); await saved('Payment recorded');
  }),
  copy: async (id, el) => { await navigator.clipboard.writeText(el.dataset.text); toast('Link copied'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && actions[b.dataset.act]) busy(b, () => run(actions[b.dataset.act])(b.dataset.id, b)); });
document.addEventListener('change', e => {
  if (e.target.dataset.act === 'doc-status') busy(e.target, run(async () => { await api(`docs?id=${e.target.dataset.id}`, 'PATCH', { status: e.target.value }); await saved(); }));
});

/* ---------- start, navigation, login ---------- */
const route = run(async () => {
  if (dirty && location.hash !== current) {
    if (!confirm('Leave without saving your changes?')) { history.replaceState(null, '', current); return; }
    dirty = false;
  }
  current = location.hash;
  const mine = ++turn;
  if (!business) business = await api('settings');
  if (mine !== turn) return;
  $('boot').hidden = $('login').hidden = true; $('app').hidden = false;
  const [path, search] = location.hash.slice(1).split('?'), [page, arg] = path.split('/');
  const name = Object.hasOwn(pages, page) ? page : 'requests';
  refresh = () => {};
  view.innerHTML = skeleton(['doc', 'edit', 'new'].includes(name));
  scrollTo(0, 0);
  $('nav').querySelectorAll('a').forEach(a => a.classList.toggle('on', a.hash === '#' + (name === 'new' ? arg + 's' : name)));
  await pages[name](arg, new URLSearchParams(search));
});
addEventListener('hashchange', route);
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
$('login').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginError').hidden = true;
  try { await busy(e.target.querySelector('.gold'), async () => { await api('login', 'POST', { password: $('password').value }); $('password').value = ''; await route(); }); } catch (x) { $('loginError').textContent = x.message; $('loginError').hidden = false; }
});
$('logout').addEventListener('click', run(async e => { if (dirty && !confirm('Leave without saving your changes?')) return; await busy(e.target, () => api('logout', 'POST')); showLogin(); }));
route();
