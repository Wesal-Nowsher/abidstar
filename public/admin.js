// Admin: log in, then view, search, update and delete quote requests.
const $ = id => document.getElementById(id);
const state = { status: '', q: '' };
let quotes = [], request = 0;

async function api(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') show(false);
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong'), { status: r.status });
  return data;
}
function show(loggedIn) {
  $('login').hidden = loggedIn;
  $('app').hidden = !loggedIn;
  if (!loggedIn) { $('list').replaceChildren(); $('password').focus(); }
}
function fail(e) {
  if (e.status === 401) return;
  $('error').textContent = e.message;
  $('error').hidden = false;
}

const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
// WhatsApp needs the international format: 050... -> 97150..., 00971... -> 971...
const waNumber = p => p.replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '').replace(/^0/, '971').replace(/^(5\d{8})$/, '971$1');

function row(q) {
  const el = $('row').content.firstElementChild.cloneNode(true), f = n => el.querySelector(`[data-f="${n}"]`);
  el.dataset.status = q.status;
  el.querySelector('h2').textContent = q.name;
  el.querySelector('time').textContent = when.format(new Date(q.created_at));
  f('service').textContent = q.service;
  f('meta').textContent = [q.area, q.property, q.date && 'Preferred date: ' + q.date].filter(Boolean).join(' · ');
  f('details').textContent = q.details;
  f('details').hidden = !q.details;
  f('call').textContent = q.phone;
  f('call').href = 'tel:' + q.phone.replace(/[^\d+]/g, '');
  f('wa').href = `https://wa.me/${waNumber(q.phone)}?text=${encodeURIComponent(`Hello ${q.name}, this is Abid Star Building Maintenance & Technical Services about your request for ${q.service}.`)}`;
  const select = el.querySelector('select');
  select.value = q.status;
  select.addEventListener('change', () => api('quotes?id=' + q.id, 'PATCH', { status: select.value }).then(() => load()).catch(e => { select.value = q.status; fail(e); }));
  el.querySelector('.delete').addEventListener('click', () => {
    if (confirm(`Delete the request from ${q.name}? This cannot be undone.`)) api('quotes?id=' + q.id, 'DELETE').then(() => load()).catch(fail);
  });
  return el;
}

async function load(more) {
  const mine = ++request;
  const params = new URLSearchParams(state);
  if (more) params.set('before', quotes[quotes.length - 1].id);
  try {
    const d = await api('quotes?' + params);
    if (mine !== request) return; // a newer search has started
    show(true);
    $('error').hidden = true;
    quotes = more ? quotes.concat(d.quotes) : d.quotes;
    $('list').replaceChildren(...quotes.map(row));
    if (!quotes.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = state.q || state.status ? 'No matching quote requests.' : 'No quote requests yet. New ones from the website will appear here.';
      $('list').append(p);
    }
    $('more').hidden = !d.more;
    const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
    $('tabs').querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', b.dataset.status === state.status);
      b.querySelector('b').textContent = b.dataset.status ? d.counts[b.dataset.status] : total;
    });
  } catch (e) {
    if (e.status !== 401) $('app').hidden = false;
    fail(e);
  }
}

$('login').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginError').hidden = true;
  try {
    await api('login', 'POST', { password: $('password').value });
    $('password').value = '';
    load();
  } catch (err) {
    $('loginError').textContent = err.message;
    $('loginError').hidden = false;
  }
});
$('logout').addEventListener('click', () => api('logout', 'POST').then(() => show(false)).catch(fail));
$('refresh').addEventListener('click', () => load());
$('more').addEventListener('click', () => load(true));
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { state.status = b.dataset.status; load(); } });
let typing;
$('search').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { state.q = $('search').value.trim(); load(); }, 250); });
load();
