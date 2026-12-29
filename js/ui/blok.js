// Scherm Blokrapport: wat 8 weken training opleverden. Te lezen als het blok klaar is, en later via Voortgang.
import { icon, esc } from './icons.js';
import * as V from '../voortgang.js';

const nl = (n) => (Math.round(Math.abs(n) * 10) / 10).toString().replace('.', ',');
const datum = (iso, jaar) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', ...(jaar ? { year: 'numeric' } : {}) });
};

export const blokPeriode = (b) => `${datum(b.start)} tot en met ${datum(b.eind, true)}`;

// Alle blokken, het huidige als laatste.
export const alleBlokken = (state, P) => V.blokken(state.blokken, state.blokstart, P.isoDatum(new Date()));

export function blok(el, ctx) {
  const { state, P } = ctx;
  const ex = state.data.ex;
  const alle = alleBlokken(state, P);
  const b = alle.find((x) => x.start === state.blokOpen) || alle[alle.length - 1];
  const r = V.blokRapport(b, {
    log: state.log, lichaam: state.lichaam, looplog: state.looplog, plannen: state.weekplannen,
    vasteWeek: P.weekUitProfiel(state.profiel), sinds: state.sinds, vandaag: P.isoDatum(new Date()), ex,
  });

  // Taille en gewicht: het verschil groot, begin en eind klein.
  const meting = (naam, m, eenheid) => `<div class="b-meting"><h3>${naam}</h3>${
    !m ? '<p class="klein">Niet gemeten</p>'
    : m.van == null ? `<b class="d">${nl(m.tot)}<small>${eenheid}</small></b><p class="klein">Eén meting</p>`
    : `<b class="d">${m.delta < 0 ? '−' : m.delta > 0 ? '+' : ''}${nl(m.delta)}<small>${eenheid}</small></b><p class="klein">van ${nl(m.van)} naar ${nl(m.tot)}</p>`
  }</div>`;

  const prestatie = (e, s) => (e.lichaamsgewicht ? `${s.herh}${P.inSeconden(e) ? ' s' : ' keer'}` : `${P.kg(s.kg)} kg × ${s.herh}`);
  const verschil = (k) => {
    const [n, wat] = k.dKg ? [k.dKg, 'kg'] : [k.dHerh, P.inSeconden(ex[k.id]) ? 's' : 'herh.'];
    return n ? `${n > 0 ? '+' : '−'}${P.kg(Math.abs(n))} ${wat}` : 'gelijk';
  };
  const plekTekst = (k) => (k.plek ? `${ctx.R.PLEK[k.plek][0].toLowerCase()} · ` : '');
  const rij = (k) => `<li><span class="naam"><b>${esc(ex[k.id].naam)}</b><small>${plekTekst(k)}${prestatie(ex[k.id], k.van)} naar ${prestatie(ex[k.id], k.tot)}</small></span><em class="${k.score > 0 ? 'op' : ''}">${verschil(k)}</em></li>`;
  const TOP = 5;
  const kracht = r.kracht.length
    ? `<p class="klein">Beste set van je eerste en je laatste training in dit blok.</p>
       <ul class="beste b-kracht">${r.kracht.slice(0, TOP).map(rij).join('')}</ul>
       ${r.kracht.length > TOP ? `<details class="b-meer"><summary class="press">Nog ${r.kracht.length - TOP} ${r.kracht.length - TOP === 1 ? 'oefening' : 'oefeningen'}${icon('verder')}</summary><ul class="beste b-kracht">${r.kracht.slice(TOP).map(rij).join('')}</ul></details>` : ''}`
    : '<p class="klein">Zodra je een oefening twee keer hebt gedaan, zie je hier het verschil.</p>';

  const trouw = (naam, t, extra = '') => `<li><span class="naam"><b>${naam}</b><small>${t.gepland} gepland${b.klaar ? '' : ' tot vandaag'}${extra}</small></span><em class="d">${t.gedaan}</em></li>`;

  const stil = r.stil.length
    ? `<section class="kaart vg"><h2>Hier sta je stil</h2><ul class="b-stil">${r.stil.map((k) => `<li>${esc(ex[k.id].naam)}${k.plek ? `, ${ctx.R.PLEK[k.plek][0].toLowerCase()}` : ''}</li>`).join('')}</ul>
       <p class="klein">Minstens ${P.STILSTAND} trainingen op rij geen vooruitgang. Op het trainingsscherm kun je deze los wisselen of een keer lichter doen.</p></section>`
    : '';

  const kies = b.nu && b.klaar
    ? `<section class="kaart nieuw-blok"><h2 class="d">Volgend blok</h2>
        <p>Ga door met dezelfde oefeningen, of wissel ze allemaal voor hun alternatief. Week 1 begint op maandag van deze week.</p>
        <div class="blad-knoppen"><button class="knop glass press" data-blok="zelfde">Dezelfde</button><button class="knop glass tint press" data-blok="alt">Alternatieven</button></div>
      </section>`
    : '';

  const terug = state.blokVan === 'voortgang' ? 'voortgang' : 'home';
  ctx.ghost(String(b.nummer));
  el.innerHTML = `<section class="scherm pp blokrapport"><div class="wrap">
    <div class="bar"><a class="circle glass press" href="#${terug}" aria-label="Terug">${icon('terug')}</a><h1 class="d">${b.klaar ? `Blok ${b.nummer}` : 'Tussenstand'}</h1></div>
    <p class="ondertitel">${b.klaar ? blokPeriode(b) : `Blok ${b.nummer}, week ${r.weken} van ${P.BLOKWEKEN}, gestart op ${datum(b.start)}`}${b.alternatieven ? ', met alternatieven' : ''}</p>
    <section class="kaart vg b-metingen">${meting('Taille', r.taille, 'cm')}${meting('Gewicht', r.gewicht, 'kg')}</section>
    <section class="kaart vg"><h2>Kracht</h2>${kracht}</section>
    ${stil}
    <section class="kaart vg"><h2>${b.klaar ? 'Gedaan' : 'Gedaan tot nu toe'}</h2><ul class="beste">${trouw('Krachttraining', r.trainingen)}${trouw('Hardlopen', r.lopen, r.lopen.km ? `, ${nl(r.lopen.km)} km` : '')}</ul></section>
    ${kies}
  </div></section>`;

  el.onclick = async (e) => {
    const k = e.target.closest('[data-blok]')?.dataset.blok;
    if (!k) return;
    el.onclick = null; // niet twee keer
    try {
      await ctx.opslag.nieuwBlok(k === 'alt');
      ctx.toast(k === 'alt' ? 'Nieuw blok met de alternatieven' : 'Nieuw blok gestart');
      ctx.go('vandaag');
    } catch (err) {
      ctx.fout(err);
      ctx.render();
    }
  };
}
