// Scherm Voortgang: taille, gewicht, krachttraining, lopen, sets per spiergroep en beste sets.
// Grafieken zijn eigen SVG: één reeks per grafiek, één as, dunne lijnen, aantikken voor de waarde.
import { icon, esc } from './icons.js';
import { alleBlokken, blokPeriode } from './blok.js';
import { zweef } from './nav.js';
import { meetBlad } from './vandaag.js';
import { openBlad } from './blad.js';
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

const meetKnop = (veld, tekst) => `<button class="knop vlak press" data-meet="${veld}">${tekst}</button>`;

/* ---------- spel: level, Ritme en de punten van deze week ---------- */

const heel = (n) => n.toLocaleString('nl-NL');
const een = (n) => n.toFixed(1).replace('.', ',');

function ritmeRing(waarde, plan) {
  const r = 34, o = 2 * Math.PI * r;
  return `<svg class="ritme-ring" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${r}" stroke-width="8"/>
    ${waarde ? `<circle class="deel" cx="38" cy="38" r="${r}" stroke-width="8" stroke-dasharray="${(o * Math.min(1, waarde / plan)).toFixed(1)} ${o.toFixed(1)}" transform="rotate(-90 38 38)"/>` : ''}
    <text x="38" y="47" text-anchor="middle">${waarde ? een(waarde) : '–'}</text></svg>`;
}

// Een halterstang met tien schijven, die zich vult tot het volgende level.
function halter(deel, level) {
  const h = [34, 46, 58, 70, 82, 82, 70, 58, 46, 34];
  const schijf = h.map((x, i) => `<rect x="${(i < 5 ? 18 : 178) + (i % 5) * 26}" y="${45 - x / 2}" width="20" height="${x}" rx="5"/>`).join('');
  return `<svg class="halter" viewBox="0 0 326 90" role="img" aria-label="${Math.round(deel * 100)} procent op weg naar level ${level + 1}">
    <clipPath id="knip"><rect class="knip" x="0" y="0" width="326" height="90" style="--deel:0" data-deel="${deel.toFixed(3)}"/></clipPath>
    <rect class="as" x="0" y="42" width="326" height="6" rx="3"/><g class="open">${schijf}</g><g class="dicht" clip-path="url(#knip)">${schijf}</g></svg>`;
}

const LOOP_NAAM = { lang: 'Lange loop', rustig: 'Rustige loop' };
const wat = ({ delen }) => delen
  .map((d, i) => (d.soort === 'kracht' ? `Kracht ${d.wat}` : d.soort === 'loop' ? LOOP_NAAM[d.wat] || 'Loop' : d.soort === 'rust' ? 'Rustdag' : i ? 'finisher' : 'Finisher'))
  .join(', ').replace(/, ([^,]*)$/, ' en $1');

function spelKaart({ state, P, G }) {
  const nu = new Date();
  const { punten, level, dagen } = state.spel;
  const ritme = G.ritme(state.log, state.looplog, P.isoDatum(nu));
  if (ritme == null) return kaart('Level en Ritme', '<p class="grafiek-leeg">Na je eerste training of loop staan hier je punten en je Ritme.</p>', 0.04);
  const plan = P.weekUitProfiel(state.profiel).filter((x) => x !== 'rust').length;
  const week = G.weekPunten(dagen, nu);
  return `<section class="kaart vg spel rise" style="animation-delay:.04s" aria-label="Level en Ritme">
    <div class="vg-kop"><b class="d"><small>Level</small>${level}</b><span>${heel(punten)} punten</span></div>
    ${halter(G.deelNaarVolgend(punten, level), level)}
    <p class="klein">Nog ${heel(G.vanaf(level + 1) - punten)} punten tot level ${level + 1}.</p>
    <button class="ritme-rij press" data-uitleg>${ritmeRing(ritme, plan)}<span><b>Ritme</b><small>${ritme ? `${een(ritme)} actieve dagen per week, gemiddeld over 28 dagen. Je plan is ${plan}.` : 'Begint weer te tellen bij je volgende training of loop.'}</small></span>${icon('verder')}</button>
    ${week.length ? `<h3>Punten deze week</h3><ul class="punten">${week.map((d) => `<li><span><small>${P.DAGEN[P.dagIndex(datumVan(d.datum))]}</small>${wat(d)}</span><b>${heel(d.punten)}</b></li>`).join('')}</ul>` : ''}
  </section>`;
}

function spelUitleg(ctx) {
  const { blad, sluit } = openBlad(ctx, `<h2 class="d">Zo werkt het</h2><dl class="rol">
    <dt>Ritme</dt><dd>Op hoeveel dagen per week je gemiddeld trainde of liep, in de laatste 28 dagen. Sla je een week over, dan zakt het, en het loopt weer op zodra je verdergaat. Het valt nooit ineens terug naar nul.</dd>
    <dt>Punten</dt><dd>Voor elke krachttraining en loop, naar hoe zwaar en hoe lang die is. Een geplande rustdag na een training geeft ${ctx.G.RUST.punten} punten, tot twee keer per week, want rust hoort bij trainen.</dd>
    <dt>Level</dt><dd>Gaat omhoog met je punten en daalt nooit.</dd></dl>
    <div class="blad-knoppen"><button class="knop vol press" data-dichtdoen>Sluiten</button></div>`, 'Uitleg van Ritme, punten en level');
  blad.classList.add('uitlegblad');
  const k = blad.querySelector('[data-dichtdoen]');
  k.onclick = sluit;
  k.focus({ preventScroll: true });
}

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
      ? kop(taille, 'cm', 1, 'Op maandag gemeten, op navelhoogte.') + lijn(taille, { titel: 'Taille per week', eenheid: 'cm' }) + meetKnop('taille', 'Meten')
      : '<p class="grafiek-leeg">Nog geen taille gemeten. Doe dat op maandagochtend, nuchter.</p>' + meetKnop('taille', 'Meten'),
    0.06
  );
  const gewichtKaart = kaart(
    'Gewicht',
    gewicht.some((r) => r.waarde != null)
      ? kop(gewicht, 'kg', 1, 'Weekgemiddelde van je metingen.') + lijn(gewicht, { titel: 'Gewicht, weekgemiddelde', eenheid: 'kg' }) + meetKnop('gewicht', 'Wegen')
      : '<p class="grafiek-leeg">Nog niet gewogen. Weeg je 3 keer per week.</p>' + meetKnop('gewicht', 'Wegen'),
    0.1
  );

  // Krachttraining
  const perWeek = V.trainingenPerWeek(state.log, wk);
  const plan = state.profiel.dagen.length;
  const totaal = perWeek.reduce((a, r) => a + r.waarde, 0);
  const krachtKaart = kaart(
    'Krachttraining',
    !totaal
      ? '<p class="grafiek-leeg">Nog geen training afgerond. Na je eerste training zie je hier je trainingen per week.</p>'
      : `<div class="vg-kop"><b class="d">${perWeek.at(-1).waarde}<small>van ${plan} deze week</small></b></div>
     <p class="klein">${totaal} ${totaal === 1 ? 'training' : 'trainingen'} in 12 weken.</p>
     ${staven(perWeek, { titel: 'Krachttrainingen per week', eenheid: 'trainingen', lijnOp: plan })}`,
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

  ctx.ghost(state.spelAan && state.spel.level ? String(state.spel.level) : '');
  el.innerHTML = `<section class="scherm voortgang"><div class="wrap">
    <h1 class="d rise">Voortgang</h1>
    <p class="ondertitel rise" style="animation-delay:.03s">De laatste 12 weken. Tik op een grafiek voor de waarde van een week.</p>
    ${state.spelAan ? spelKaart(ctx) : ''}<div id="taille">${tailleKaart}</div>${gewichtKaart}${krachtKaart}${blokKaart}${loopKaart}${setsKaart}${besteKaart}
  </div></section>${zweef('voortgang')}`;
  // De stang vult zich als de kaart in beeld komt.
  requestAnimationFrame(() => requestAnimationFrame(() => el.querySelectorAll('.knip').forEach((x) => x.style.setProperty('--deel', x.dataset.deel))));
  // Vanaf de regel Taille op Home: meteen naar die kaart.
  if (state.naarTaille) el.querySelector('#taille').scrollIntoView();
  state.naarTaille = false;

  // Aantikken: de hele grafiek is het raakvlak; de dichtstbijzijnde week met een waarde wordt gekozen.
  el.onclick = (e) => {
    if (e.target.closest('[data-uitleg]')) return spelUitleg(ctx);
    const meten = e.target.closest('[data-meet]');
    if (meten) return meetBlad(ctx, P.isoDatum(new Date()), meten.dataset.meet);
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
