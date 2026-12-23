const WA = '971553178355';
const BRAND = 'Abid Star';
const waLink = msg => `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;
const services = window.SERVICES.map(x => [x.n, x.i, x.c, x.d, x.inc, x]);
const slug = n => n.toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
const catName = {repair:'Repairs & MEP', fitout:'Renovation', care:'Property Care'};
const CATS = {
  repair:{slug:'repairs', name:'Repairs & MEP', icon:'🔧', desc:'AC, plumbing, electrical, leaks, emergencies and everyday repairs.'},
  fitout:{slug:'renovation', name:'Renovation & Finishing', icon:'🏡', desc:'Painting, tiling, flooring, ceilings, kitchens, bathrooms and full renovations.'},
  care:{slug:'property-care', name:'Cleaning & Property Care', icon:'✨', desc:'Cleaning, pest control, gardens, pools, handyman and maintenance contracts.'}
};
const catBySlug = Object.fromEntries(Object.entries(CATS).map(([k,v]) => [v.slug, k]));
const tints = ['b1','b2','b3','b4','b5','b6'];
const card = ([n,i,c,d], k) => `<a href="#/services/${slug(n)}" class="service reveal tint-${tints[k % tints.length]}" data-c="${c}">
  <img class="thumb-img" src="assets/img/service-${slug(n)}-sm.webp" alt="" loading="lazy" decoding="async" width="640" height="427">
  <span class="ic">${i}</span>
  <span class="body"><span class="cat">${catName[c]}</span><h4>${n}</h4><p>${d}</p>
    <span class="go"><span class="arrow">↗</span><span class="go-text">View service</span></span></span>
</a>`;
document.querySelectorAll('[data-grid="all"]').forEach(g => g.innerHTML = services.map(card).join(''));
const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 });
// photos below the fold load just before they are scrolled into view
const bgs = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.style.backgroundImage = `url('assets/img/${x.target.dataset.bg}.webp')`; bgs.unobserve(x.target); } }), { rootMargin: '400px' });
document.querySelectorAll('[data-bg]').forEach(el => bgs.observe(el));
// home: 6 services from each category, side menu follows the scroll
const HOME_GROUP_SIZE = 6;
document.querySelector('[data-home-groups]').innerHTML = Object.entries(CATS).map(([k, c]) => {
  const list = services.filter(x => x[2] === k);
  if (!list.length) return '';
  return `<div class="svc-group" id="grp-${k}" data-group="${k}">
    <div class="grp-head"><span class="grp-ic">${c.icon}</span><div><h3>${c.name}</h3><p>${c.desc}</p></div></div>
    <div class="services-grid">${list.slice(0, HOME_GROUP_SIZE).map(card).join('')}</div>
    <div class="grp-foot"><a href="#/services/${c.slug}" class="btn btn-primary">See all ${list.length} ${c.name} services <span>→</span></a></div>
  </div>`;
}).join('');
document.querySelectorAll('[data-home-groups] .reveal').forEach(el => el.classList.add('in'));
const homeChips = document.querySelector('[data-home-filters]');
homeChips.addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  document.getElementById('grp-' + b.dataset.f).scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function spy() {
  if (!document.querySelector('[data-page="home"].active')) return;
  const first = document.querySelector('.svc-group');
  let cur = first ? first.dataset.group : 'repair';
  document.querySelectorAll('.svc-group').forEach(g => { if (g.getBoundingClientRect().top < 260) cur = g.dataset.group; });
  homeChips.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x.dataset.f === cur));
}
addEventListener('scroll', spy, { passive: true });

// category icons and counts on the side menu chips
document.querySelectorAll('.svc-side .chip').forEach(ch => {
  const f = ch.dataset.f, cnt = f === 'all' ? services.length : services.filter(x => x[2] === f).length;
  const ic = f === 'all' ? '🧰' : CATS[f].icon;
  if (!cnt) { ch.parentNode.removeChild(ch); return; }
  ch.innerHTML = (ic ? `<i>${ic}</i>` : '') + `<span>${ch.textContent.trim().replace(/^All \d+$/, 'All services')}</span><small>${cnt}</small>`;
});

document.getElementById('mega').innerHTML = Object.entries(CATS).map(([k,c]) => {
  const list = services.filter(x => x[2] === k);
  if (!list.length) return '';
  return `<div class="mega-col"><a class="mega-head" href="#/services/${c.slug}"><span>${c.icon}</span><b>${c.name}</b><small>${list.length} services</small></a>
    <div class="mega-links">${list.slice(0,7).map(([n,i]) => `<a href="#/services/${slug(n)}"><i>${i}</i>${n}</a>`).join('')}</div>
    <a class="mega-all" href="#/services/${c.slug}">View all ${list.length} →</a></div>`;
}).join('') + `<div class="mega-promo"><div><span class="kicker light">Free quotation</span><h4>Not sure what you need?</h4><p>Send a photo and we'll tell you.</p><a class="btn btn-whatsapp btn-sm" href="https://wa.me/${WA}" target="_blank" rel="noopener">WhatsApp us</a><a class="mega-all light" href="#/services">Browse all ${services.length} services →</a></div></div>`;
document.querySelector('.has-mega').addEventListener('pointerenter', () => { document.querySelector('.mega-promo').style.backgroundImage = "url('assets/img/hero-sm.webp')"; }, { once: true });
document.querySelectorAll('.mega a').forEach(a => a.addEventListener('click', () => { const m = document.querySelector('.has-mega'); m.classList.add('closed'); setTimeout(() => m.classList.remove('closed'), 400); }));

document.querySelectorAll('select[name=service]').forEach(s => services.forEach(([n]) => s.add(new Option(n, n))));

const titles = {home:'Same-Day Maintenance in Dubai & Abu Dhabi',services:'All Services',about:'About Us',faq:'FAQ',contact:'Contact Us','404':'Page Not Found'};

function showService(sv) {
  const [n,,c,d,inc] = sv, page = document.querySelector('[data-page="service"]');
  page.querySelectorAll('[data-s="name"]').forEach(e => e.textContent = n);
  page.querySelector('[data-s="desc"]').textContent = d;
  page.querySelector('[data-s="wa"]').href = waLink(`Hello ${BRAND}, I need ${n}.`);
  page.querySelector('[data-s="img"]').style.backgroundImage = `url('assets/img/service-${slug(n)}.webp')`;
  const x = sv[5];
  page.querySelector('[data-s="intro"]').textContent = x.intro;
  page.querySelector('[data-s="list"]').innerHTML = inc.map(t => `<li><span>✓</span>${t}</li>`).join('');
  page.querySelector('[data-s="fix"]').innerHTML = x.fix.map(t => `<li><i>🔧</i>${t}</li>`).join('');
  page.querySelector('[data-s="faq"]').innerHTML = window.CATEGORY_FAQ[c].map(f => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join('');
  page.querySelector('select[name=service]').value = n;
  page.querySelector('.page-hero').style.setProperty('--img', `url('assets/img/service-${slug(n)}.webp')`);
  page.querySelector('#related').innerHTML = services.filter(s => s[2] === c && s[0] !== n).slice(0,4).map(card).join('');
  page.querySelectorAll('#related .reveal').forEach(el => io.observe(el));
  return n;
}

function showCategory(k) {
  const page = document.querySelector('[data-page="services"]'), c = CATS[k];
  page.querySelectorAll('[data-filters] .chip').forEach(x => x.classList.toggle('active', x.dataset.f === (k || 'all')));
  page.querySelectorAll('.service').forEach(s => s.classList.toggle('hide', !!k && s.dataset.c !== k));
  page.querySelector('[data-cat-title]').textContent = c ? c.name : 'All Services';
  page.querySelector('[data-cat-crumb]').innerHTML = c ? `<a href="#/services">Services</a> / ${c.name}` : 'All Services';
  page.querySelector('[data-cat-desc]').textContent = c ? `${c.desc} ${services.filter(x => x[2] === k).length} services.` : `${services.length} services under one roof, for homes and businesses in Dubai & Abu Dhabi.`;
  return c ? c.name + ' Services' : 'All Services';
}

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  let name = parts[0] || 'home', title;
  if (name === 'services') title = showCategory(catBySlug[parts[1]]);
  if (name === 'services' && parts[1] && !catBySlug[parts[1]]) {
    const sv = services.find(s => slug(s[0]) === parts[1]);
    if (sv) { title = showService(sv); name = 'service'; } else { name = '404'; title = null; }
  }
  if (!document.querySelector(`[data-page="${name}"]`)) { name = '404'; title = null; }
  if (name !== 'home') document.documentElement.classList.remove('is-home');
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.dataset.page === name));
  document.querySelectorAll('[data-link]').forEach(a => a.classList.toggle('current', a.dataset.link === (name === 'service' ? 'services' : name)));
  document.title = `${title || titles[name]} | Abid Star`;
  scrollTo({ top: 0, behavior: 'instant' });
}
addEventListener('hashchange', route);
route();

// Quote forms: saved through /api/quotes. If that fails, the visitor can still send the same details on WhatsApp.
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
document.querySelectorAll('[data-quote]').forEach(f => {
  f.elements.date.min = today;
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)), send = f.querySelector('button');
    const msg = `Hello ${BRAND}, my name is ${d.name}. I need ${d.service} in ${d.area}.\nPhone: ${d.phone}` + (d.email ? `\nEmail: ${d.email}` : '') + (d.property ? `\nProperty: ${d.property}` : '') + (d.date ? `\nPreferred date: ${d.date}` : '') + (d.details ? `\nDetails: ${d.details}` : '');
    f.querySelectorAll('.form-error').forEach(x => x.remove());
    const label = [...send.childNodes];
    send.disabled = true; send.classList.add('busy'); send.replaceChildren('Sending...');
    let error = '', invalid = false;
    try {
      const r = await fetch('/api/quotes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      if (!r.ok) { invalid = r.status === 400; error = (invalid && (await r.json()).error) || 'Sorry, we could not save your request.'; }
    } catch { error = 'Sorry, we could not save your request.'; }
    send.disabled = false; send.classList.remove('busy'); send.replaceChildren(...label);
    const box = document.createElement('div');
    if (error) {
      box.className = 'form-error';
      box.setAttribute('role', 'alert');
      box.innerHTML = '<div></div>' + (invalid ? '' : '<a target="_blank" rel="noopener">Send it on WhatsApp instead</a>');
      box.firstChild.textContent = error;
      send.before(box);
    } else {
      box.className = 'form-done';
      box.setAttribute('role', 'status');
      box.innerHTML = '<i>✓</i><h4>Request received</h4><p>Thank you. We will contact you shortly with your free quote.</p><a class="btn btn-whatsapp" target="_blank" rel="noopener">Add photos on WhatsApp</a>';
      f.replaceWith(box);
    }
    const a = box.querySelector('a');
    if (a) a.href = waLink(msg);
  });
});

const nav = document.getElementById('nav'), btn = document.getElementById('menuBtn');
btn.addEventListener('click', () => btn.setAttribute('aria-expanded', nav.classList.toggle('open')));
nav.addEventListener('click', e => { if (e.target.tagName === 'A') { nav.classList.remove('open'); btn.setAttribute('aria-expanded', false); } });

const header = document.getElementById('header');
addEventListener('scroll', () => header.classList.toggle('scrolled', scrollY > 10), { passive: true });

document.querySelectorAll('.reveal').forEach(el => io.observe(el));
document.getElementById('year').textContent = new Date().getFullYear();

document.getElementById('toTop').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); });

// Arabic: the translations are only downloaded when needed.
const langBtn = document.createElement('button');
langBtn.className = 'lang-btn'; langBtn.type = 'button'; langBtn.textContent = 'العربية';
langBtn.setAttribute('aria-label', 'التبديل إلى العربية');
nav.insertBefore(langBtn, nav.querySelector('.btn-primary'));
const load = src => new Promise((ok, fail) => { const x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = fail; document.body.appendChild(x); });
let i18n;
const setLang = l => (i18n = i18n || load('content-ar.js').then(() => load('i18n.js'))).then(() => window.setLang(l)).catch(() => { i18n = null; });
langBtn.addEventListener('click', () => setLang(document.documentElement.lang === 'ar' ? 'en' : 'ar'));
try { if (localStorage.getItem('as-lang') === 'ar') setLang('ar'); } catch {}
