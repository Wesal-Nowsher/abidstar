// Shows "Preparing PDF..." on a download button until the file starts to arrive.
// api/pdf.js sets the pdf_ready cookie with its answer; a page cannot see a download any other way.
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-pdf]');
  if (!a || a.classList.contains('busy')) return;
  const label = a.textContent, end = Date.now() + 30000;
  document.cookie = 'pdf_ready=; Path=/; Max-Age=0';
  a.classList.add('busy'); a.textContent = 'Preparing PDF...';
  const t = setInterval(() => {
    if (!document.cookie.includes('pdf_ready=1') && Date.now() < end) return;
    clearInterval(t); a.classList.remove('busy'); a.textContent = label;
  }, 200);
});
