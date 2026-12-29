// Scherm Voortgang: taille, gewicht, krachttraining, lopen, sets per spiergroep en beste sets.
// Grafieken zijn eigen SVG: één reeks per grafiek, één as, dunne lijnen, aantikken voor de waarde.
import { icon, esc } from './icons.js';
import { alleBlokken, blokPeriode } from './blok.js';
import { zweef } from './nav.js';
import { meetBlad } from './vandaag.js';
import * as V from '../voortgang.js';

const nl = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');
const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};
const kort = (iso) => datumVan(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
const weekTekst = (iso, laatste) => (laatste ? 'deze week' : `week van ${kort(iso)}`);

const W = 340; // breedte van elke grafiek in SVG-eenheden
const LINKS = 4, RECHTS = 40; // ruimte rechts voor de aswaarden

// Verborgen tabel met dezelfde cijfers, voor schermlezers.
const tabel = (titel, reeks, fmt) =>
  `<table class="vh"><caption>${esc(titel)}</caption><tr><th>Week</th><th>Waarde</th></tr>${reeks
    .map((r, i) => `<tr><td>${weekTekst(r.week, i === reeks.length - 1)}</td><td>${r.waarde == null ? 'geen meting' : fmt(r.waarde)}</td></tr>`)
    .join('')}</table>`;

const xAs = (reeks, x) =>
  `<text class="as" x="${x(0)}" y="${150 - 2}" text-anchor="start">${kort(reeks[0].week)}</text>
   <text class="as" x="${x(reeks.length - 1)}" y="${150 - 2}" text-anchor="end">deze week</text>`;

// Lijn voor een reeks met gaten (weken zonder meting). Verbindt de gemeten weken.
function lijn(reeks, { titel, eenheid, d = 1 }) {
  const punten = reeks.map((r, i) => ({ ...r, i })).filter((r) => r.waarde != null);
  if (punten.length < 2) return `<p class="grafiek-leeg">Na twee metingen zie je hier de lijn.</p>`;
  const H = 150, BOVEN = 14, ONDER = 26;
  const waarden = punten.map((p) => p.waarde);
  let min = Math.min(...waarden), max = Math.max(...waarden);
  const marge = Math.max((max - min) * 0.15, 0.5);
  min -= marge;
  max += marge;
  const x = (i) => LINKS + 8 + (i * (W - LINKS - RECHTS - 16)) / (reeks.length - 1);
  const y = (v) => BOVEN + ((max - v) / (max - min)) * (H - BOVEN - ONDER);
  const pad = punten.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.waarde).toFixed(1)}`).join(' ');
  const laatste = punten[punten.length - 1];
  const fmt = (v) => `${nl(v, d)} ${eenheid}`;
  const kolom = (W - LINKS - RECHTS) / reeks.length;
  return `<div class="grafiek"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titel)}: van ${fmt(punten[0].waarde)} naar ${fmt(laatste.waarde)}">
    <line class="raster" x1="${LINKS}" x2="${W - RECHTS + 6}" y1="${y(max - marge)}" y2="${y(max - marge)}"/>
    <line class="raster" x1="${LINKS}" x2="${W - RECHTS + 6}" y1="${y(min + marge)}" y2="${y(min + marge)}"/>
    <text class="as n" x="${W}" y="${y(max - marge) + 5}" text-anchor="end">${nl(max - marge, d)}</text>
    <text class="as n" x="${W}" y="${y(min + marge) + 5}" text-anchor="end">${nl(min + marge, d)}</text>
    <path class="draw" d="${pad}" pathLength="1" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle class="keuze" r="8" cx="0" cy="0"/>
    ${punten.map((p) => `<circle cx="${x(p.i)}" cy="${y(p.waarde)}" r="${p === laatste ? 6 : 4}" class="punt${p === laatste ? ' laatste' : ''}"/>`).join('')}
    ${xAs(reeks, x)}
    ${punten
      .map(
        (p) => `<rect class="raak" x="${x(p.i) - kolom / 2}" y="0" width="${kolom}" height="${H - ONDER}" data-tip="${esc(`${weekTekst(p.week, p.i === reeks.length - 1)}: ${fmt(p.waarde)}`)}" data-x="${x(p.i) / W}" data-y="${y(p.waarde) / H}" data-cx="${x(p.i)}" data-cy="${y(p.waarde)}"/>`
      )
      .join('')}
  </svg><span class="tip" hidden></span>${tabel(titel, reeks, fmt)}</div>`;
}

// Staven per week. De laatste (deze week) in de accentkleur, de rest gedempt.
function staven(reeks, { titel, eenheid, d = 0, lijnOp = null }) {
  const H = 150, BOVEN = 20, ONDER = 26;
  const max = Math.max(lijnOp || 0, ...reeks.map((r) => r.waarde), 1);
  const ruimte = W - LINKS - RECHTS;
  const kolom = ruimte / reeks.length;
  const b = Math.min(12, kolom - 10);
  const x = (i) => LINKS + kolom * i + kolom / 2;
  const y = (v) => BOVEN + ((max - v) / max) * (H - BOVEN - ONDER);
  const basis = y(0);
  const fmt = (v) => `${nl(v, d)} ${eenheid}`;
  const staaf = (r, i) => {
    if (!(r.waarde > 0)) return '';
    const top = y(r.waarde), l = x(i) - b / 2, rr = Math.min(4, (basis - top) / 2);
    return `<path class="staaf${i === reeks.length - 1 ? ' nu' : ''}" d="M${l} ${basis}V${top + rr}Q${l} ${top} ${l + rr} ${top}H${l + b - rr}Q${l + b} ${top} ${l + b} ${top + rr}V${basis}Z"/>`;
  };
  const nu = reeks[reeks.length - 1];
  return `<div class="grafiek"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titel)}">
    <line class="raster" x1="${LINKS}" x2="${W - RECHTS + 6}" y1="${basis}" y2="${basis}"/>
    ${lijnOp ? `<line class="raster doel" x1="${LINKS}" x2="${W - RECHTS + 6}" y1="${y(lijnOp)}" y2="${y(lijnOp)}"/><text class="as n" x="${W}" y="${y(lijnOp) + 5}" text-anchor="end">${lijnOp}</text>` : ''}
    ${reeks.map(staaf).join('')}
    ${nu.waarde > 0 ? `<text class="waarde" x="${x(reeks.length - 1)}" y="${y(nu.waarde) - 6}" text-anchor="middle">${nl(nu.waarde, d)}</text>` : ''}
    ${xAs(reeks, (i) => (i ? x(i) + b / 2 : x(i) - b / 2))}
    ${reeks
      .map(
        (r, i) => `<rect class="raak" x="${LINKS + kolom * i}" y="0" width="${kolom}" height="${H - ONDER}" data-tip="${esc(`${weekTekst(r.week, i === reeks.length - 1)}: ${fmt(r.waarde)}`)}" data-x="${x(i) / W}" data-y="${y(r.waarde) / H}"/>`
      )
      .join('')}
  </svg><span class="tip" hidden></span>${tabel(titel, reeks, fmt)}</div>`;
}

const kaart = (titel, inhoud, vertraging) => `<section class="kaart vg rise" style="animation-delay:${vertraging}s"><h2>${titel}</h2>${inhoud}</section>`;

export function voortgang(el, ctx) {
  const { state, P } = ctx;
  // Nog niets gelogd: één uitnodiging in plaats van zes lege grafieken.
  const leeg = !state.log.length && !state.looplog.length && !state.lichaam.some((r) => r.taille != null || r.gewicht != null);
  if (leeg) {
    ctx.ghost('');
    el.innerHTML = `<section class="scherm voortgang"><div class="wrap">
      <h1 class="d rise">Voortgang</h1>
      <section class="kaart vg-leeg rise" style="animation-delay:.05s">
        <h2 class="d">Begin met één meting</h2>
        <p>Meet je taille op navelhoogte. Na je tweede meting zie je hier de eerste lijn. Je trainingen, loopjes en beste sets komen er vanzelf bij.</p>
        <button class="knop glass tint press" data-meet>Taille meten</button>
      </section>
    </div></section>${zweef('voortgang')}`;
    el.onclick = (e) => e.target.closest('[data-meet]') && meetBlad(ctx, P.isoDatum(new Date()), 'taille');
    return;
  }

  const wk = V.weken(new Date());
  const ex = state.data.ex;

  // Taille en gewicht
  const taille = V.taillePerWeek(state.lichaam, wk);
  const gewicht = V.gewichtPerWeek(state.lichaam, wk);
  const kop = (reeks, eenheid, d, startTekst) => {
    const v = V.verschil(reeks);
    const laatste = [...reeks].reverse().find((r) => r.waarde != null);
    if (!laatste) return '';
    const chip = v
      ? `<span class="chip${v.delta > 0 ? ' slecht' : ''}">${v.delta < 0 ? '−' : v.delta > 0 ? '+' : '±'}${nl(Math.abs(v.delta), d)}\u00A0${eenheid} sinds ${kort(v.van.week)}</span>`
      : '';
    return `<div class="vg-kop"><b class="d">${nl(laatste.waarde, d)}<small>${eenheid}</small></b>${chip}</div><p class="klein">${startTekst}</p>`;
  };
  const tailleKaart = kaart(
    'Taille',
    taille.some((r) => r.waarde != null)
      ? kop(taille, 'cm', 1, 'Op maandag gemeten, op navelhoogte.') + lijn(taille, { titel: 'Taille per week', eenheid: 'cm' })
      : '<p class="grafiek-leeg">Nog geen taille gemeten. Doe dat op maandagochtend via Vandaag.</p>',
    0.06
  );
  const gewichtKaart = kaart(
    'Gewicht',
    gewicht.some((r) => r.waarde != null)
      ? kop(gewicht, 'kg', 1, 'Weekgemiddelde van je metingen.') + lijn(gewicht, { titel: 'Gewicht, weekgemiddelde', eenheid: 'kg' })
      : '<p class="grafiek-leeg">Nog niet gewogen. Weeg je 3 keer per week via Vandaag.</p>',
    0.1
  );

  // Krachttraining en reeks
  const perWeek = V.trainingenPerWeek(state.log, wk);
  const minimum = Math.min(V.REEKS_MINIMUM, state.profiel.dagen.length);
  const reeks = V.trainingsreeks(perWeek, minimum);
  const totaal = perWeek.reduce((a, r) => a + r.waarde, 0);
  const krachtKaart = kaart(
    'Krachttraining',
    !totaal
      ? '<p class="grafiek-leeg">Nog geen training afgerond. Na je eerste training zie je hier je trainingen per week en je reeks.</p>'
      : `<div class="vg-kop"><b class="d">${reeks}<small>${reeks === 1 ? 'week' : 'weken'} op rij</small></b></div>
     <p class="klein">Met minstens ${minimum} ${minimum === 1 ? 'training' : 'trainingen'} per week. ${totaal} ${totaal === 1 ? 'training' : 'trainingen'} in 12 weken.</p>
     ${staven(perWeek, { titel: 'Krachttrainingen per week', eenheid: 'trainingen', lijnOp: minimum })}`,
    0.14
  );

  // Lopen
  const km = V.kmPerWeek(state.looplog, wk);
  const kmNu = km[km.length - 1].waarde;
  const kmTotaal = km.reduce((a, r) => a + r.waarde, 0);
  const loopKaart = kaart(
    'Hardlopen',
    kmTotaal
      ? `<div class="vg-kop"><b class="d">${nl(kmNu)}<small>km deze week</small></b></div>
         <p class="klein">${nl(kmTotaal)} km in 12 weken, ${state.looplog.filter((r) => r.datum >= wk[0]).length} lopen.</p>
         ${staven(km, { titel: 'Kilometers per week', eenheid: 'km', d: 1 })}`
      : '<p class="grafiek-leeg">Nog geen loop ingevuld. Dat doe je op een loopdag via Vandaag.</p>',
    0.18
  );

  // Sets per spiergroep, deze week en vorige week
  const deze = V.setsPerGroep(state.log, ex, wk[wk.length - 1]);
  const vorige = V.setsPerGroep(state.log, ex, wk[wk.length - 2]);
  const maxSets = Math.max(1, ...deze.map((g) => g.sets), ...vorige.map((g) => g.sets));
  const rijen = deze
    .map((g, i) => ({ ...g, vorig: vorige[i].sets }))
    .filter((g) => g.sets || g.vorig)
    .map(
      (g) => `<li><span class="naam">${g.groep}</span><span class="balkje" aria-hidden="true"><i style="--deel:${g.sets / maxSets}"></i></span><b class="d">${g.sets}</b><small>${g.vorig ? `vorige week ${g.vorig}` : ''}</small></li>`
    )
    .join('');
  const setsKaart = kaart(
    'Sets per spiergroep',
    rijen ? `<p class="klein">Afgevinkte sets deze week.</p><ul class="groepen">${rijen}</ul>` : '<p class="grafiek-leeg">Deze en vorige week nog geen sets afgevinkt.</p>',
    0.22
  );

  // Beste set per oefening
  const beste = V.besteSets(state.log, ex);
  const besteKaart = kaart(
    'Beste set per oefening',
    beste.length
      ? `<ul class="beste">${beste
          .map((b) => {
            const e = ex[b.id];
            const sec = P.inSeconden(e);
            const wat = e.lichaamsgewicht ? `${b.herh}<small>${sec ? 's' : '×'}</small>` : `${P.kg(b.kg)}<small>kg × ${b.herh}</small>`;
            return `<li><span class="naam"><b>${esc(b.naam)}</b><small>${b.groep}${b.plek ? ` · ${ctx.R.PLEK[b.plek][0].toLowerCase()}` : ''}${b.datum ? ` · ${kort(b.datum)}` : ''}</small></span><em class="d">${wat}</em></li>`;
          })
          .join('')}</ul>`
      : '<p class="grafiek-leeg">Na je eerste training staan hier je beste sets.</p>',
    0.26
  );

  // Blokken: het rapport van elk blok, het nieuwste bovenaan
  const blokKaart = kaart(
    'Blokken van 8 weken',
    `<div class="b-lijst">${alleBlokken(state, P)
      .reverse()
      .map((b) => `<button class="film-rij" data-rapport="${b.start}"><span>Blok ${b.nummer}<small>${b.klaar ? blokPeriode(b) : `loopt sinds ${kort(b.start)}`}</small></span><em>${b.klaar ? 'Rapport' : 'Tussenstand'}</em>${icon('verder')}</button>`)
      .join('')}</div>`,
    0.16
  );

  ctx.ghost(String(reeks));
  el.innerHTML = `<section class="scherm voortgang"><div class="wrap">
    <h1 class="d rise">Voortgang</h1>
    <p class="ondertitel rise" style="animation-delay:.03s">De laatste 12 weken. Tik op een grafiek voor de waarde van een week.</p>
    ${tailleKaart}${gewichtKaart}${krachtKaart}${blokKaart}${loopKaart}${setsKaart}${besteKaart}
  </div></section>${zweef('voortgang')}`;

  // Aantikken: de hele grafiek is het raakvlak; de dichtstbijzijnde week met een waarde wordt gekozen.
  el.onclick = (e) => {
    const rapport = e.target.closest('[data-rapport]');
    if (rapport) {
      state.blokOpen = rapport.dataset.rapport;
      state.blokVan = 'voortgang';
      return ctx.go('blok');
    }
    el.querySelectorAll('.tip').forEach((t) => (t.hidden = true));
    el.querySelectorAll('.raak.aan').forEach((t) => t.classList.remove('aan'));
    el.querySelectorAll('.keuze.aan').forEach((c) => c.classList.remove('aan'));
    const g = e.target.closest('.grafiek');
    if (!g) return;
    const vlak = g.getBoundingClientRect();
    const fx = (e.clientX - vlak.left) / vlak.width;
    const opties = [...g.querySelectorAll('[data-tip]')];
    if (!opties.length) return;
    const r = opties.reduce((a, b) => (Math.abs(+b.dataset.x - fx) < Math.abs(+a.dataset.x - fx) ? b : a));
    r.classList.add('aan');
    const keuze = g.querySelector('.keuze');
    if (keuze && r.dataset.cx) {
      keuze.setAttribute('cx', r.dataset.cx);
      keuze.setAttribute('cy', r.dataset.cy);
      keuze.classList.add('aan');
    }
    const tip = g.querySelector('.tip');
    tip.textContent = r.dataset.tip;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    const links = Math.min(vlak.width - half, Math.max(half, +r.dataset.x * vlak.width));
    tip.style.left = `${links}px`;
    tip.style.top = `${Math.max(0, +r.dataset.y) * 100}%`;
  };
}
