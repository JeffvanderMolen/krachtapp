// Iconen als één SVG-sprite, in één lijndikte.

const paden = {
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  min: '<path d="M5 12h14"/>',
  terug: '<path d="M15 5l-7 7 7 7"/>',
  verder: '<path d="M9 5l7 7-7 7"/>',
  zoek: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  omhoog: '<path d="M6 15l6-6 6 6"/>',
  wissel: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  lijst: '<path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/>',
  schild: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
  huis: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10.5 19v-4.5h3V19"/>',
  vandaag: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  week: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  eten: '<path d="M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M16 21V3c-2 1-3.5 3.5-3.5 7s1.5 4 3.5 4"/>',
  trend: '<path d="M4 7l6 6 4-4 6 6M15 15h5v-5"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3.2"/>',
  profiel: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.6-4 3.6-6.2 7.5-6.2s6.9 2.2 7.5 6.2"/>',
  instel: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  bewaar: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  terugzet: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
  deel: '<path d="M12 14.5V3.5M8 7l4-3.5L16 7M8.5 10.5H6v10h12v-10h-2.5"/>',
  gezicht: '<path d="M4 8.5V6a2 2 0 012-2h2.5M15.5 4H18a2 2 0 012 2v2.5M20 15.5V18a2 2 0 01-2 2h-2.5M8.5 20H6a2 2 0 01-2-2v-2.5M9 9.5v1M15 9.5v1M9 15c1.7 1.3 4.3 1.3 6 0"/>',
  wis: '<path d="M9 6h11v12H9l-5-6zM12.5 9.8l4 4.4M16.5 9.8l-4 4.4"/>',
  slot: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  let: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
};

export function zetSprite() {
  if (document.getElementById('sprite')) return;
  const s = Object.entries(paden)
    .map(([n, p]) => `<symbol id="i-${n}" viewBox="0 0 24 24">${p}</symbol>`)
    .join('');
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<svg id="sprite" width="0" height="0" style="position:absolute" aria-hidden="true">${s}</svg>`
  );
}

export const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
