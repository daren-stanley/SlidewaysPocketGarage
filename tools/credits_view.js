// The ⓘ Credits button's pop-up. (Source: tools/credits_view.js, joined to the list by tools/sync_parts.py)
export function openCredits() {
  if (document.getElementById('crBox')) return;
  const el = (t, css, text) => { const e = document.createElement(t); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
  const link = (href, text) => { const a = el('a', 'color:#9fc4ff', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const back = el('div', 'position:fixed;inset:0;z-index:50;background:rgba(6,8,14,.72);display:flex;align-items:center;justify-content:center;padding:14px'); back.id = 'crBox';
  const card = el('div', 'box-sizing:border-box;width:100%;max-width:560px;max-height:100%;display:flex;flex-direction:column;background:#1d2230;color:#f3f1ea;border-radius:14px;font:13px/1.45 system-ui,sans-serif;overflow:hidden');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'Credits');
  const top = el('div', 'display:flex;justify-content:space-between;align-items:center;padding:10px 10px 10px 16px;font:italic 900 18px system-ui,sans-serif', 'CREDITS');
  const x = el('button', 'width:44px;height:44px;border:0;border-radius:10px;background:#e8402f;color:#fff;font:900 18px system-ui,sans-serif', '✕'); x.setAttribute('aria-label', 'Close');
  const list = el('div', 'overflow:auto;padding:0 16px 16px;overscroll-behavior:contain');
  for (const [what, title, by, url, lic, licUrl] of LIST) {
    const p = el('p', 'margin:0 0 10px'); p.append(el('b', '', what), document.createElement('br'));
    p.append(url ? link(url, title) : title); if (by) p.append(' by ' + by);
    if (lic) { p.append(' · '); p.append(licUrl ? link(licUrl, lic) : lic); }
    list.append(p);
  }
  list.append(el('p', 'margin:0;opacity:.7', 'Models were simplified, recoloured and changed for Slideways; badges and lettering removed.'));
  const key = (e) => { if (e.key === 'Escape') close(); }, close = () => { back.remove(); removeEventListener('keydown', key); };
  x.onclick = close; back.onclick = (e) => { if (e.target === back) close(); }; addEventListener('keydown', key);
  top.append(x); card.append(top, list); back.append(card); document.body.append(back); x.focus();
}
