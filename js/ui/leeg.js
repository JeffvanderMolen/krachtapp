// Een scherm dat leegloopt (rust en finisher).
// Twee lagen met dezelfde inhoud: onder een effen donker vlak met lichte tekst, boven het oranje
// vlak met donkere tekst. Het oranje wordt van boven weggeknipt, zodat de tekst op elke hoogte
// leesbaar blijft, ook precies op de grens.

const stil = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function leegHtml(inhoud) {
  return `<div class="leeg-basis"><div class="wrap">${inhoud}</div></div>
    <div class="leeg-vul" aria-hidden="true"><div class="wrap">${inhoud}</div></div>`;
}

// Na het tekenen: knoppen in de oranje laag niet dubbel in de tabvolgorde, ids alleen in de onderste laag.
export function koppel(root) {
  root.querySelectorAll('.leeg-vul button, .leeg-vul a').forEach((b) => (b.tabIndex = -1));
  root.querySelectorAll('.leeg-vul [id]').forEach((x) => x.removeAttribute('id'));
}

// Zet dezelfde tekst in beide lagen.
export function zet(root, veld, tekst) {
  root.querySelectorAll(`[data-v="${veld}"]`).forEach((x) => (x.textContent = tekst));
}

export function toon(root, veld, aan) {
  root.querySelectorAll(`[data-v="${veld}"]`).forEach((x) => (x.hidden = !aan));
}

// Laat het oranje in `overMs` leeglopen, vanaf het deel `overMs / duurMs`.
// Met smal: alleen een smalle rand rechts (voor rust tussen twee werkblokken).
export function laatLeeglopen(root, overMs, duurMs, smal = false) {
  const v = root.querySelector('.leeg-vul');
  if (!v) return;
  v.classList.toggle('smal', smal);
  const links = smal ? 'calc(100% - 10px)' : '0px';
  const clip = (f) => `inset(${((1 - f) * 100).toFixed(3)}% 0px 0px ${links})`;
  const zetClip = (c) => {
    v.style.clipPath = c;
    v.style.webkitClipPath = c;
  };
  v.style.transition = 'none';
  zetClip(clip(duurMs > 0 ? Math.max(0, Math.min(1, overMs / duurMs)) : 0));
  void v.offsetWidth;
  if (!stil() && overMs > 0) {
    v.style.transition = `clip-path ${overMs}ms linear, -webkit-clip-path ${overMs}ms linear`;
    zetClip(clip(0));
  }
}
