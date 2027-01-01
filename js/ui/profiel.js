// Scherm Profiel: alle antwoorden per onderdeel aan te passen. Een wijziging laat eerst zien wat er
// verandert en geldt pas na akkoord. Vijf groepen die dicht één regel samenvatting tonen; App staat onderaan.
import { icon, esc } from './icons.js';
import { openBlad } from './blad.js';
import { vraagHtml, bedien, beginGesprek, volumeHtml, letOpHtml, waaromHtml, weekHtml } from './intake.js';

const kopie = (x) => JSON.parse(JSON.stringify(x));
const hoofd = (t) => t[0].toUpperCase() + t.slice(1);

// Onderdelen die meer dan één vraag doorlopen. De rest is één vraag met dezelfde naam.
const REEKS = {
  doelen: ['doelen', 'volgorde'],
  dagen: ['dagen', 'week'],
  plekken: ['plekken', 'app-werk', 'app-thuis', 'app-buiten', 'week'],
  sporten: ['sporten', 'loop'],
  eten: ['eten', 'personen', 'uitsluit'],
};

// Welke groepen openstaan. Blijft zo tot de app opnieuw start.
const open = new Set();

export function profiel(el, ctx) {
  const { state, P, R } = ctx;
  const p = state.profiel;
  ctx.ghost('');

  const klein = (t) => t[0].toLowerCase() + t.slice(1);
  const antw = (id) => esc(R.antwoord(R.vraagVan(id), p));
  const loopt = p.sporten.includes('hardlopen');
  const sport = antw('sporten') + (loopt ? `, ${p.loop} keer per week${p.sporten.length > 1 ? ' hardlopen' : ''}` : '');
  const punten = R.letOp(P.maakSchema(state.data, p)).length;
  // [attribuut, label, waarde]. Zonder label is de waarde zelf de actie.
  const deel = (id, label, waarde = antw(id)) => [`data-deel="${id}"`, label, waarde];
  const app = (id, tekst) => [`data-app="${id}"`, '', tekst];
  const groepen = [
    ['plan', 'Mijn plan', `${p.dagen.map((d) => P.DAGEN[d]).join(', ')} · ${klein(R.DOEL[p.doelen[0]][0])}${p.doelen.length > 1 ? ' eerst' : ''}`, [
      ...p.dagen.map((d) => deel(`dag-${d}`, hoofd(P.DAGNAMEN[d]), `${R.PLEK[p.perDag[d].plek][0]}, ${p.perDag[d].min} min`)),
      deel('doelen', 'Doelen', p.doelen.map((d, i) => `${p.doelen.length > 1 ? `${i + 1}. ` : ''}${esc(R.DOEL[d][0])}`).join('<br>')),
      deel('focus', 'Extra'),
      deel('mijden', 'Ontzien'),
      deel('dagen', '', 'Andere dagen kiezen'),
      ['data-act="uitleg"', '', `Mijn schema uitgelegd${punten ? `<small>${punten} ${punten === 1 ? 'aandachtspunt' : 'aandachtspunten'}</small>` : ''}`],
    ]],
    ['plek', 'Plekken en spullen', p.plekken.map((k) => { const n = R.zonderGeen(p.app[k]).length; return `${R.PLEK[k][0]}${n ? ` (${n})` : ''}`; }).join(', '), [
      deel('plekken', 'Plekken'),
      ...p.plekken.map((k) => deel(`app-${k}`, R.PLEK[k][0])),
      ...(p.plekken.some((k) => p.app[k].includes('stang')) ? [['data-act="schijven"', 'Schijven', `${state.gewichten.schijven.map(P.kg).join(', ')} kg`]] : []),
    ]],
    ['mij', 'Over mij', `${R.ERVARING[p.ervaring][0]} · ${p.sporten.includes('geen') ? 'geen andere sport' : klein(antw('sporten'))}`, [
      deel('ervaring', 'Ervaring'), deel('sporten', 'Sport', sport), deel('stijl', 'Na training'),
    ]],
    ['eten', 'Eten', p.eten === 'ja' ? `Bijhouden, voor ${antw('personen')}` : 'Niet bijhouden', [
      deel('eten', 'Bijhouden'),
      ...(p.eten === 'ja' ? [deel('personen', 'Koken voor'), deel('uitsluit', 'Rekening houden met'), app('eten', 'Eiwitdoel en richtporties')] : []),
    ]],
    ['app', 'App', 'Spel, Home, backup, blok, filmpjes, slot', [
      ['data-act="spel" role="switch"', '', 'Spel<small>Punten, level en Ritme</small>'],
      app('home', 'Home aanpassen'), app('backup', 'Backup en versie'), app('blok', 'Blok en startgewichten'),
      app('herinnering', 'Herinnering in Agenda'), app('filmpjes', 'Filmpjes'), app('slot', 'Slot en beveiliging'),
      ['data-act="opnieuw"', '', 'Alle vragen opnieuw'],
    ]],
  ];
  const tip = (act, kop, tekst) => `<button class="p-tip press" data-act="${act}"><span><b>${kop}</b><small>${tekst}</small></span>${icon('verder')}</button>`;

  el.innerHTML = `<section class="scherm pp"><div class="wrap">
    <div class="bar"><a class="circle glass press" href="#home" aria-label="Terug naar Home">${icon('terug')}</a><h1 class="d">Profiel</h1></div>
    ${p.nakijken ? tip('nakijken', 'Klopt dit nog?', 'Loop je ervaring, minuten en plekken na') : ''}
    ${P.checkinNodig(p, new Date()) ? tip('checkin', 'Check-in', 'Drie vragen om je schema bij te sturen') : ''}
    ${groepen.map(([id, naam, samen, rijen]) => `<details class="kaart p-groep" data-groep="${id}"${open.has(id) ? ' open' : ''}><summary><span><b>${naam}</b><small>${samen}</small></span>${icon('omhoog')}</summary>
      <div class="p-rijen">${rijen.map(([attr, label, waarde]) => `<button class="p-rij" ${attr}${attr.includes('switch') ? ` aria-checked="${state.spelAan}"` : ''}>${label ? `<span>${esc(label)}</span>` : ''}<em>${waarde}</em>${attr.includes('switch') ? '<i class="schuif"></i>' : icon('verder')}</button>`).join('')}</div></details>`).join('')}
    <p class="noot">Je ziet altijd eerst wat er verandert. Pas na je akkoord verandert je schema.</p>
  </div></section>`;
  el.querySelectorAll('.p-groep').forEach((d) => { d.ontoggle = () => (d.open ? open.add(d.dataset.groep) : open.delete(d.dataset.groep)); });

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
    if (b.dataset.act === 'spel') {
      return ctx.opslag.spelAan(!state.spelAan).then(() => {
        b.setAttribute('aria-checked', state.spelAan);
        ctx.toast(state.spelAan ? 'Spel staat aan' : 'Spel staat uit. Je trainingen blijven staan.');
      }, ctx.fout);
    }
    if (b.dataset.act === 'schijven') return kiesSchijven();
    if (b.dataset.act === 'uitleg') return ctx.go('uitleg');
    if (b.dataset.act) beginGesprek(ctx, b.dataset.act === 'opnieuw' ? 'intake' : b.dataset.act);
  };

  /* ---------- schijven voor de halterstang ---------- */

  function kiesSchijven() {
    let keuze = [...state.gewichten.schijven];
    const { blad, sluit } = openBlad(
      ctx,
      `<h2 class="d">Schijven</h2><p class="blad-tekst">Welke schijven liggen er bij de stang? Reken op minstens twee van elke soort.</p>
       <div class="schijfkeuze">${P.SCHIJVEN.map((s) => `<button class="press" data-schijf="${s}" aria-label="${P.kg(s)} kilo">${P.kg(s)}</button>`).join('')}</div>
       <p class="blad-tekst" data-gevolg role="status"></p>
       <div class="blad-knoppen"><button class="knop vlak press" data-nee>Annuleren</button><button class="knop vol press" data-ja>Bewaren</button></div>`,
      'Schijven'
    );
    const ja = blad.querySelector('[data-ja]');
    const teken = () => {
      blad.querySelectorAll('[data-schijf]').forEach((x) => x.setAttribute('aria-pressed', keuze.includes(+x.dataset.schijf)));
      ja.disabled = !keuze.length;
      blad.querySelector('[data-gevolg]').textContent = keuze.length
        ? `Bij de stang ga je per keer ${P.kg(2 * Math.min(...keuze))} kg omhoog.`
        : 'Kies minstens één schijf.';
    };
    teken();
    blad.onclick = async (e) => {
      const x = e.target.closest('button');
      if (!x) return;
      if (x.dataset.schijf) {
        const s = +x.dataset.schijf;
        keuze = keuze.includes(s) ? keuze.filter((k) => k !== s) : [...keuze, s].sort((a, b) => a - b);
        return teken();
      }
      if (x === ja) {
        ja.disabled = true;
        try {
          await ctx.opslag.gewichten({ schijven: keuze });
          ctx.toast('Bewaard');
        } catch (err) {
          ctx.fout(err);
        }
      }
      sluit();
      if (x === ja) ctx.render();
    };
  }

  /* ---------- één onderdeel aanpassen ---------- */

  function wijzig(id) {
    const n = kopie(p);
    const dag = id.startsWith('dag-') ? +id.slice(4) : null;
    const reeks = dag != null ? ['week'] : REEKS[id] || [id];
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

// Mijn schema uitgelegd: waarom het schema zo is, de week en de sets per spiergroep.
export function uitleg(el, ctx) {
  const { state, P } = ctx;
  const p = state.profiel;
  const s = P.maakSchema(state.data, p);
  ctx.ghost('');
  el.innerHTML = `<section class="scherm pp"><div class="wrap">
    <div class="bar"><a class="circle glass press" href="#profiel" aria-label="Terug naar Profiel">${icon('terug')}</a><h1 class="d">Mijn schema uitgelegd</h1></div>
    <section class="kaart p-deel"><h2 class="d">Waarom zo</h2>${waaromHtml(ctx, p, s)}</section>
    <section class="kaart p-deel"><h2 class="d">Je vaste week</h2><div>${weekHtml(ctx, p, s)}</div></section>
    <section class="kaart p-deel"><h2 class="d">Sets per week</h2><p>Een spier die meehelpt telt voor een halve set.</p>${volumeHtml(ctx, s)}</section>${letOpHtml(ctx, s)}
  </div></section>`;
  scrollTo(0, 0);
}
