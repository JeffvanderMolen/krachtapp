// Scherm Profiel: alle antwoorden per onderdeel aan te passen. Een wijziging laat eerst zien wat er
// verandert en geldt pas na akkoord. De instellingen van de app zelf staan onderaan.
import { icon, esc } from './icons.js';
import { openBlad } from './blad.js';
import { vraagHtml, bedien, beginGesprek, volumeHtml, letOpHtml, waaromHtml } from './intake.js';

const kopie = (x) => JSON.parse(JSON.stringify(x));
const hoofd = (t) => t[0].toUpperCase() + t.slice(1);

// Per kaart: [onderdeel, label, vragen die je dan doorloopt].
const DELEN = [
  ['Doelen', [['doelen', 'Doelen, op volgorde', ['doelen', 'volgorde']], ['focus', 'Extra trainen'], ['mijden', 'Ontzien']]],
  ['Plekken en spullen', [['plekken', 'Plekken', ['plekken', 'app-werk', 'app-thuis', 'app-buiten', 'week']], ['app-werk', 'Sportschool'], ['app-thuis', 'Thuis'], ['app-buiten', 'Buiten']]],
  ['Over jou', [['ervaring', 'Ervaring'], ['sporten', 'Andere sport', ['sporten', 'loop']], ['stijl', 'Wat je gaande houdt']]],
  ['Eten', [['eten', 'Eten bijhouden', ['eten', 'personen', 'uitsluit']], ['personen', 'Koken voor'], ['uitsluit', 'Rekening houden met']]],
];

export function profiel(el, ctx) {
  const { state, P, R } = ctx;
  const p = state.profiel;
  const s = P.maakSchema(state.data, p);
  ctx.ghost('');

  const rij = (attr, label, waarde) => `<button class="prij" ${attr}><span>${label ? `<small>${esc(label)}</small>` : ''}${waarde}</span>${icon('verder')}</button>`;
  const waarde = (id) => {
    if (id === 'doelen') return p.doelen.map((d, i) => `${i + 1}. ${esc(R.DOEL[d][0])}`).join('<br>');
    const t = esc(R.antwoord(R.vraagVan(id), p));
    return id === 'sporten' && p.sporten.includes('hardlopen') ? `${t}<small>${p.loop} keer per week hardlopen</small>` : t;
  };
  const app = [
    ['home', 'Home aanpassen'],
    ['backup', 'Backup en versie'],
    ['blok', 'Blok en startgewichten'],
    ...(p.eten === 'ja' ? [['eten', 'Eiwitdoel en richtporties']] : []),
    ['herinnering', 'Herinnering in Agenda'],
    ['filmpjes', 'Filmpjes'],
  ];

  el.innerHTML = `<section class="in profiel"><div class="wrap">
    <div class="bar"><a class="circle glass press" href="#home" aria-label="Terug naar Home">${icon('terug')}</a></div>
    <h1 class="d">Profiel</h1><p>Je ziet eerst wat er verandert. Pas na je akkoord verandert je schema.</p>
    ${p.nakijken ? '<section class="kaart p-deel"><h2 class="d">Klopt dit nog?</h2><p>Je oude instellingen zijn overgezet. Je ervaring en minuten zijn aannames, en misschien train je ook thuis.</p><button class="knop vol press" data-act="nakijken">Loop het na</button></section>' : ''}
    ${P.checkinNodig(p, new Date()) ? '<section class="kaart p-deel"><h2 class="d">Check-in</h2><p>Vier weken verder. Drie vragen om je schema bij te sturen.</p><button class="knop vol press" data-act="checkin">Doe de check-in</button></section>' : ''}
    <section class="kaart p-deel"><h2 class="d">Je week</h2>
      ${p.dagen.map((d) => rij(`data-deel="dag-${d}"`, hoofd(P.DAGNAMEN[d]), `${R.PLEK[p.perDag[d].plek][0]}, ${p.perDag[d].min} minuten`)).join('')}
      <button class="knop vlak press" data-deel="dagen">Andere dagen kiezen</button></section>
    ${DELEN.map(([kop, rijen]) => `<section class="kaart p-deel"><h2 class="d">${kop}</h2>${rijen
      .filter(([id]) => { const q = R.vraagVan(id); return !q.als || q.als(p); })
      .map(([id, l]) => rij(`data-deel="${id}"`, l, waarde(id)))
      .join('')}</section>`).join('')}
    <section class="kaart p-deel"><h2 class="d">Waarom dit schema</h2>${waaromHtml(ctx, p, s)}</section>
    <section class="kaart p-deel"><h2 class="d">Sets per week</h2><p>Een spier die meehelpt telt voor een halve set.</p>${volumeHtml(ctx, s)}</section>${letOpHtml(ctx, s)}
    <section class="kaart p-deel"><h2 class="d">App</h2>${app.map(([id, t]) => rij(`data-app="${id}"`, '', t)).join('')}</section>
    <button class="knop vlak press" data-act="opnieuw">Alle vragen opnieuw doorlopen</button>
  </div></section>`;

  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.deel) return wijzig(b.dataset.deel);
    if (b.dataset.app === 'home') {
      state.homeAanpassen = true;
      return ctx.go('home');
    }
    if (b.dataset.app) {
      state.instelDeel = b.dataset.app;
      return ctx.go('instellingen');
    }
    if (b.dataset.act) beginGesprek(ctx, b.dataset.act === 'opnieuw' ? 'intake' : b.dataset.act);
  };

  /* ---------- één onderdeel aanpassen ---------- */

  function wijzig(id) {
    const n = kopie(p);
    const dag = id.startsWith('dag-') ? +id.slice(4) : null;
    const reeks = dag != null ? ['week'] : id === 'dagen' ? ['dagen', 'week'] : DELEN.flatMap(([, r]) => r).find(([x]) => x === id)?.[2] || [id];
    const qs = () => reeks.map(R.vraagVan).filter((q) => !q.als || q.als(n));
    let nr = 0;
    const { blad, sluit } = openBlad(ctx, '<div class="rol"><div class="vraag"></div></div><div class="blad-knoppen"><button class="knop vlak press" data-nee>Annuleren</button><button class="knop vol press" data-ja></button></div>', 'Profiel aanpassen');
    blad.classList.add('hoog');
    const v = blad.querySelector('.vraag');
    const ja = blad.querySelector('[data-ja]');
    const teken = (sel) => {
      R.maakHeel(n);
      const q = qs()[nr];
      if (dag != null) {
        // Eén dag: alleen die dag, met meteen de training die eruit komt.
        const uitleg = n.plekken.length > 1 ? 'Plek en minuten' : 'Minuten. Een andere plek voeg je toe bij Plekken en spullen.';
        v.innerHTML = vraagHtml(ctx, { ...q, vraag: hoofd(P.DAGNAMEN[dag]), uitleg }, { ...n, dagen: [dag] }).replace(/<h3>.*?<\/h3>/, '') +
          `<ul class="waarom">${P.maakSchema(state.data, n).dagen[dag].lijst.map((o) => `<li><b>${esc(state.data.ex[o.id].naam)}</b>${esc(R.oefTekst(o, state.data.ex[o.id]))}</li>`).join('')}</ul>`;
      } else v.innerHTML = vraagHtml(ctx, q, n);
      ja.disabled = !R.beantwoord(q, n);
      ja.textContent = nr < qs().length - 1 ? 'Verder' : 'Bekijk wijziging';
      bedien(ctx, v, q, n, teken);
      if (sel) v.querySelector(sel)?.focus({ preventScroll: true });
    };
    teken();
    v.querySelector('h2').focus({ preventScroll: true });
    blad.querySelector('[data-nee]').onclick = sluit;
    ja.onclick = () => {
      if (nr < qs().length - 1) {
        nr++;
        teken();
        blad.querySelector('.rol').scrollTop = 0;
        v.querySelector('h2').focus({ preventScroll: true });
        return;
      }
      sluit();
      toonVerschil(n);
    };
  }

  /* ---------- wat er verandert ---------- */

  function toonVerschil(n) {
    R.maakHeel(n);
    if (JSON.stringify(n) === JSON.stringify(state.profiel)) return ctx.toast('Er is niets veranderd');
    const delen = R.verschil(state.data, state.profiel, n);
    const regel = (r) => {
      const kop = r.kop ? `<b>${esc(r.kop)}</b> ` : '';
      const wat = r.was && r.wordt ? `<s>${esc(r.was)}</s> wordt ${esc(r.wordt)}` : r.was ? `<s>${esc(r.was)}</s> vervalt` : `${esc(r.wordt)} erbij`;
      return `<li>${kop ? `${kop}<small>${wat}</small>` : wat}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</li>`;
    };
    const { blad, sluit } = openBlad(
      ctx,
      `<h2 class="d">${delen.length ? 'Dit verandert er' : 'Je schema blijft gelijk'}</h2>
       <div class="rol versch"><p class="blad-tekst">${delen.length ? 'Vanaf je volgende training. Je logs en gewichten blijven staan.' : 'Alleen je profiel wordt bijgewerkt.'}</p>
       ${delen.map((d) => `<h3>${hoofd(P.DAGNAMEN[d.dag])}</h3><ul>${d.regels.map(regel).join('')}</ul>`).join('')}${letOpHtml(ctx, P.maakSchema(state.data, n))}</div>
       <div class="blad-knoppen"><button class="knop vlak press" data-nee>Niet doen</button><button class="knop vol press" data-ja>${delen.length ? 'Pas toe' : 'Bewaren'}</button></div>`,
      'Wat er verandert'
    );
    blad.classList.add('hoog');
    blad.querySelector('[data-nee]').onclick = sluit;
    blad.querySelector('[data-ja]').onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        await ctx.opslag.profiel(n);
        ctx.toast(delen.length ? 'Nieuw schema actief' : 'Profiel bewaard');
      } catch (err) {
        ctx.fout(err);
      }
      sluit();
      ctx.render();
    };
    blad.querySelector('[data-ja]').focus({ preventScroll: true });
  }

  // Terug van de vragen: meteen laten zien wat er verandert.
  if (state.voorstel) {
    const n = state.voorstel;
    state.voorstel = null;
    toonVerschil(n);
  }
}
