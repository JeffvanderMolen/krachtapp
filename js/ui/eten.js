// Scherm Eten: per maaltijd producten met een hoeveelheid, en een eiwitteller voor de dag.
// Geen calorieën en geen handmethode: alles in g, ml, el, tl, stuks of schep.
import { meetBlad } from './vandaag.js';
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { openBlad } from './blad.js';
import { etenSub } from './gerechten.js';

const nl = (n) => String(n).replace('.', ',');
const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};

export function eten(el, ctx) {
  const { state, P, E } = ctx;
  const vandaagIso = P.isoDatum(new Date());
  if (!state.etenDag || state.etenDag > vandaagIso) state.etenDag = vandaagIso;
  const dag = state.etenDag;
  const datum = datumVan(dag);
  const gisterIso = P.isoDatum(P.plusDagen(new Date(), -1));
  const dagWoord = dag === vandaagIso ? 'Vandaag' : dag === gisterIso ? 'Gisteren' : P.DAGNAMEN[P.dagIndex(datum)].replace(/^./, (c) => c.toUpperCase());
  const datumTekst = datum.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });

  // Lange loop op deze dag? Alleen bekend voor de huidige week.
  const ma = P.maandagVan(new Date());
  const idx = Math.round((datum - ma) / 86400000);
  const langeLoop = idx >= 0 && idx < 7 && state.week[idx] === 'run-lang';

  const w = E.laatsteGewicht(state.lichaam);
  const doel = w && E.eiwitDoel(w.kg, state.eten.eiwitfactor);
  const eiwit = E.eiwitOpDag(state.eetlog, dag);
  const deel = doel ? Math.min(1, eiwit / doel) : 0;
  const binnen = doel && eiwit >= doel;
  ctx.ghost(String(Math.round(eiwit)));

  const opProduct = new Map(state.producten.map((p) => [p.id, p]));
  const recVan = (m) => state.eetlog.find((r) => r.id === E.maaltijdId(dag, m));

  const blokken = E.MAALTIJDEN.map(([m, naam], i) => {
    const rec = recVan(m);
    const items = rec?.items || [];
    const rijen = items
      .map(
        (it, j) => `<li><button class="eet-rij press" data-item="${m}:${j}">
          <span><b>${esc(it.naam)}</b><small>${esc(E.hoeveelheidTekst(opProduct.get(it.product), it.hoeveelheid, it.eenheid))}</small></span>
          <em class="d">${nl(it.eiwit)}<small>g</small></em></button></li>`
      )
      .join('');
    let extra = '';
    if (m === 'avond') {
      // Staat er een gerecht op het weekmenu en is het nog niet gelogd? Dan met één tik erbij.
      const menuId = E.menuVan(state.weekmenu, P.isoDatum(P.maandagVan(datum)))[P.dagIndex(datum)];
      const mg = menuId && state.gerechten.find((g) => g.id === menuId);
      if (mg && !items.some((it) => it.product === `gerecht:${mg.id}`)) {
        const mEiwit = E.portieVoorJou(mg, state.eten, opProduct).eiwit;
        extra += `<button class="op-menu press" data-menu="${esc(mg.id)}" data-eiwit="${mEiwit}"><span><small>Op het menu</small><b>${esc(mg.naam)}</b></span><em class="d">${nl(mEiwit)}<small>g</small></em>${icon('plus')}</button>`;
      }
      const richt = E.richtporties(state.eten, langeLoop)
        .map(([wat, hoeveel, dubbel]) => `<li><span>${wat}</span><span>${hoeveel}${dubbel ? ' <i>dubbel</i>' : ''}</span></li>`)
        .join('');
      const aan = items.length ? E.aanvulling(rec.eiwit, state.eten.aanvulGrens, state.producten) : null;
      extra += `${aan ? `<p class="let">${icon('let')}<span>Nog ${nl(aan.tekort)}\u00A0g eiwit tot ${state.eten.aanvulGrens}\u00A0g. Bijvoorbeeld ${aan.opties.map(esc).join(' of ')}.</span></p>` : ''}
        <details class="richt"${items.length ? '' : ' open'}><summary>Richtporties voor jou${langeLoop ? ', na de lange loop' : ''}</summary>
          <ul class="lijst">${richt}</ul><p class="klein">Rauw of droog gewogen. Eén keer opscheppen, geen tweede portie.</p></details>`;
    }
    return `<section class="maaltijd rise" style="animation-delay:${0.14 + i * 0.04}s">
      <div class="m-kop"><h2 class="d">${naam}</h2><span class="d">${items.length ? `${nl(rec.eiwit)} <small>g eiwit</small>` : ''}</span></div>
      ${rijen ? `<ul class="eet-lijst">${rijen}</ul>` : ''}
      <button class="voeg press" data-voeg="${m}">${icon('plus')}${items.length ? 'Nog iets' : 'Toevoegen'}</button>
      ${extra}
    </section>`;
  }).join('');

  const nu = dag === vandaagIso ? E.maaltijdNu() : 'avond';
  const nuNaam = E.MAALTIJDEN.find(([m]) => m === nu)[1];
  const start = `<button class="start glass tint press" data-voeg="${nu}">${nuNaam} toevoegen<span class="circle">${icon('plus')}</span></button>`;

  el.innerHTML = `<section class="scherm eten"><div class="wrap">
    <div class="bar eten-bar">
      <span>${dag < P.isoDatum(P.plusDagen(new Date(), -2)) ? `${dagWoord} · ` : ''}${datumTekst}</span>
      <div class="seg m-seg dag-seg" role="group" aria-label="Dag">${[-2, -1, 0]
        .map((n) => {
          const iso = P.isoDatum(P.plusDagen(new Date(), n));
          const naam = n === 0 ? 'Vandaag' : n === -1 ? 'Gisteren' : P.DAGNAMEN[P.dagIndex(P.plusDagen(new Date(), n))].slice(0, 2).replace(/^./, (c) => c.toUpperCase());
          return `<button class="press" data-dagiso="${iso}" aria-pressed="${iso === dag}"${n === -2 ? ` aria-label="${P.DAGNAMEN[P.dagIndex(P.plusDagen(new Date(), n))]}"` : ''}>${naam}</button>`;
        })
        .join('')}</div>
    </div>
    ${etenSub('eten')}
    <div class="teller rise" style="animation-delay:.06s">
      <h1 class="d"><span data-tel="${eiwit}">${nl(eiwit)}</span><small>g eiwit</small></h1>
      ${
        doel
          ? `<p>${binnen ? `Doel van ${doel} g gehaald.` : `Nog <b>${nl(Math.max(0, doel - eiwit))} g</b> tot je doel van ${doel} g.`}</p>
             <div class="balk${binnen ? ' vol' : ''}" role="progressbar" aria-label="Eiwit van je doel" aria-valuemin="0" aria-valuemax="${doel}" aria-valuenow="${eiwit}"><i style="--deel:${deel}"></i></div>`
          : `<p>Vul je gewicht in, dan rekent de app je eiwitdoel uit.</p>
             <button class="knop vlak press" data-weeg>${icon('plus')}Gewicht invullen</button>`
      }
    </div>
    ${blokken}
  </div></section>${zweef('eten', start)}`;

  el.onclick = (e) => {
    const d = e.target.closest('[data-dagiso]');
    if (d) {
      state.etenDag = d.dataset.dagiso;
      ctx.render();
      return;
    }
    if (e.target.closest('[data-weeg]')) {
      meetBlad(ctx, vandaagIso, 'gewicht');
      return;
    }
    const mb = e.target.closest('[data-menu]');
    if (mb) {
      const g = state.gerechten.find((x) => x.id === mb.dataset.menu);
      const eiwitPortie = Number(mb.dataset.eiwit);
      const id = E.maaltijdId(dag, 'avond');
      const oud = state.eetlog.find((r) => r.id === id);
      const item = { product: `gerecht:${g.id}`, naam: g.naam, hoeveelheid: 1, eenheid: 'portie', eiwit: eiwitPortie, eiwit100: eiwitPortie };
      ctx.opslag
        .maaltijd({ id, datum: dag, maaltijd: 'avond', items: [...(oud?.items || []), item], tijd: Date.now() })
        .then(() => {
          ctx.toast(`${nl(eiwitPortie)} g eiwit bij avondeten`);
          ctx.render();
        }, ctx.fout);
      return;
    }
    const v = e.target.closest('[data-voeg]');
    if (v) return kiesBlad(ctx, dag, v.dataset.voeg);
    const it = e.target.closest('[data-item]');
    if (it) {
      const [m, j] = it.dataset.item.split(':');
      const rec = recVan(m);
      const item = rec.items[Number(j)];
      const p = opProduct.get(item.product) || { id: item.product, naam: item.naam, eiwit: item.eiwit100 ?? 0, portie: item.eenheid === 'portie' };
      return hoeveelBlad(ctx, dag, m, p, { index: Number(j), hoeveelheid: item.hoeveelheid, eenheid: item.eenheid });
    }
  };
}

/* ---------- blad 1: product kiezen ---------- */

function kiesBlad(ctx, dag, maaltijd) {
  const { state, E } = ctx;
  const vaak = E.vaakGebruikt(state.eetlog, state.producten);
  const seg = E.MAALTIJDEN.map(([m, n]) => `<button type="button" class="press" data-m="${m}" aria-pressed="${m === maaltijd}">${n.replace('Avondeten', 'Avond')}</button>`).join('');
  const { blad, sluit } = openBlad(
    ctx,
    `<div class="eet-blad">
      <div class="seg m-seg" role="group" aria-label="Maaltijd">${seg}</div>
      <label class="invoer zoek">${icon('zoek')}<input type="search" placeholder="Zoek een product" autocomplete="off" enterkeyhint="search" aria-label="Zoek een product"></label>
      <ul class="resultaten" aria-live="polite"></ul>
      <button type="button" class="knop glass press nieuw-product">${icon('plus')}Eigen product</button>
    </div>`,
    'Eten toevoegen'
  );
  let m = maaltijd;
  const lijst = blad.querySelector('.resultaten');
  const zoek = blad.querySelector('input');
  const rij = (p) => `<li><button class="rij-b press" data-p="${esc(p.id)}">${esc(p.naam)}<span>${nl(p.eiwit)} g per 100 ${p.per === 'ml' ? 'ml' : 'g'}</span></button></li>`;
  const toon = () => {
    const q = zoek.value.trim();
    if (!q) {
      lijst.innerHTML =
        (vaak.length ? `<li class="lijst-kop">Vaak gegeten</li>${vaak.map(rij).join('')}<li class="lijst-kop">Alle producten</li>` : '') +
        state.producten.map(rij).join('');
    } else {
      const r = E.zoek(state.producten, q);
      lijst.innerHTML = r.length ? r.map(rij).join('') : `<li class="klein leeg-zoek">Niets gevonden. Voeg het toe als eigen product.</li>`;
    }
  };
  toon();
  zoek.oninput = toon;
  blad.onclick = (e) => {
    const s = e.target.closest('[data-m]');
    if (s) {
      m = s.dataset.m;
      blad.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', b === s));
      return;
    }
    const p = e.target.closest('[data-p]');
    if (p) {
      const prod = state.producten.find((x) => x.id === p.dataset.p);
      sluit();
      setTimeout(() => hoeveelBlad(ctx, dag, m, prod), 360);
      return;
    }
    if (e.target.closest('.nieuw-product')) {
      sluit();
      setTimeout(() => productBlad(ctx, dag, m, zoek.value.trim()), 360);
    }
  };
}

/* ---------- blad 2: hoeveelheid ---------- */

function hoeveelBlad(ctx, dag, maaltijd, p, bestaand = null) {
  const { state, E } = ctx;
  const eenheden = E.eenhedenVan(p);
  const start = bestaand || E.startHoeveelheid(p, state.eetlog);
  let eenheid = eenheden.includes(start.eenheid) ? start.eenheid : eenheden[0];
  const labelVan = (e) => (e === 'stuks' ? E.stukLabel(p, 2) : e);
  const seg =
    eenheden.length > 1
      ? `<div class="seg eenheid" role="group" aria-label="Eenheid">${eenheden
          .map((x) => `<button type="button" class="press" data-e="${x}" aria-pressed="${x === eenheid}">${labelVan(x)}</button>`)
          .join('')}</div>`
      : '';
  const maaltijdNaam = E.MAALTIJDEN.find(([m]) => m === maaltijd)[1].toLowerCase();
  const { blad, sluit } = openBlad(
    ctx,
    `<form class="meet hoeveel" novalidate>
      <h2 class="d">${esc(p.naam)}</h2>
      <p class="blad-tekst">${bestaand ? 'Bij' : 'Toevoegen aan'} ${maaltijdNaam} · ${nl(p.eiwit)} g eiwit per ${p.portie ? 'portie' : `100 ${p.per === 'ml' ? 'ml' : 'g'}`}${p.let ? `. ${esc(p.let)}` : ''}</p>
      ${seg}
      <label class="veld"><span>Hoeveel</span>
        <span class="invoer"><input name="n" inputmode="decimal" autocomplete="off" value="${nl(start.hoeveelheid)}"><em class="eenh">${labelVan(eenheid)}</em></span></label>
      <p class="uitkomst"><b class="d">0</b> g eiwit</p>
      <p class="fout" role="alert" hidden></p>
      <div class="blad-knoppen">
        ${bestaand ? '<button type="button" class="knop glass press" data-weg>Weghalen</button>' : '<button type="button" class="knop glass press" data-annuleer>Annuleren</button>'}
        <button class="knop glass tint press">Bewaren</button>
      </div>
    </form>`,
    p.naam
  );
  const form = blad.querySelector('form');
  const inp = form.querySelector('input');
  const uit = form.querySelector('.uitkomst b');
  const reken = () => {
    const n = ctx.P.getal(inp.value);
    const g = n != null ? E.eiwitVan(p, n, eenheid) : null;
    uit.textContent = g != null ? nl(g) : '–';
    return { n, g };
  };
  reken();
  inp.oninput = reken;
  inp.select();
  blad.querySelector('[data-annuleer]')?.addEventListener('click', sluit);
  blad.onclick = async (e) => {
    const s = e.target.closest('[data-e]');
    if (s) {
      eenheid = s.dataset.e;
      blad.querySelectorAll('[data-e]').forEach((b) => b.setAttribute('aria-pressed', b === s));
      form.querySelector('.eenh').textContent = labelVan(eenheid);
      reken();
      inp.focus();
      return;
    }
    if (e.target.closest('[data-weg]')) {
      await bewaar((items) => items.splice(bestaand.index, 1));
      sluit();
      ctx.toast(`${p.naam} weggehaald`);
      ctx.render();
    }
  };
  async function bewaar(pas) {
    const id = E.maaltijdId(dag, maaltijd);
    const oud = state.eetlog.find((r) => r.id === id);
    const rec = { id, datum: dag, maaltijd, items: oud ? [...oud.items] : [], tijd: Date.now() };
    pas(rec.items);
    try {
      await ctx.opslag.maaltijd(rec);
    } catch (err) {
      ctx.fout(err);
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { n, g } = reken();
    const fout = form.querySelector('.fout');
    if (n == null || n <= 0 || n > 5000 || g == null) {
      fout.textContent = 'Vul een hoeveelheid in, bijvoorbeeld 150 of 2.';
      fout.hidden = false;
      return;
    }
    const item = { product: p.id, naam: p.naam, hoeveelheid: n, eenheid, eiwit: g, eiwit100: p.eiwit };
    await bewaar((items) => (bestaand ? (items[bestaand.index] = item) : items.push(item)));
    sluit();
    ctx.toast(`${nl(g)} g eiwit bij ${maaltijdNaam}`);
    ctx.render();
  };
}

/* ---------- blad 3: eigen product ---------- */

function productBlad(ctx, dag, maaltijd, naam = '') {
  const { E } = ctx;
  const { blad, sluit } = openBlad(
    ctx,
    `<form class="meet" novalidate>
      <h2 class="d">Eigen product</h2>
      <p class="blad-tekst">Neem de waarden over van de verpakking.</p>
      <label class="veld"><span>Naam</span><span class="invoer"><input name="naam" class="tekst" autocomplete="off" value="${esc(naam)}" placeholder="bijvoorbeeld Skyr van de Aldi"></span></label>
      <div class="seg per" role="group" aria-label="Eiwit per"><button type="button" class="press" data-per="g" aria-pressed="true">Per 100 g</button><button type="button" class="press" data-per="ml" aria-pressed="false">Per 100 ml</button></div>
      <label class="veld"><span>Eiwit</span><span class="invoer"><input name="eiwit" inputmode="decimal" autocomplete="off" placeholder="staat op de verpakking"><em class="per-t">g per 100 g</em></span></label>
      <label class="veld"><span>Gewicht per stuk, als je het per stuk eet</span><span class="invoer"><input name="stuk" inputmode="decimal" autocomplete="off" placeholder="mag leeg blijven"><em>g</em></span></label>
      <p class="fout" role="alert" hidden></p>
      <div class="blad-knoppen"><button type="button" class="knop glass press" data-annuleer>Annuleren</button><button class="knop glass tint press">Bewaren</button></div>
    </form>`,
    'Eigen product'
  );
  const form = blad.querySelector('form');
  let per = 'g';
  blad.querySelector('[data-annuleer]').onclick = sluit;
  blad.querySelectorAll('[data-per]').forEach(
    (b) =>
      (b.onclick = () => {
        per = b.dataset.per;
        blad.querySelectorAll('[data-per]').forEach((x) => x.setAttribute('aria-pressed', x === b));
        form.querySelector('.per-t').textContent = `g per 100 ${per}`;
      })
  );
  form.querySelector('input').focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const stukTekst = String(f.get('stuk')).trim();
    const p = {
      id: `eigen-${Date.now().toString(36)}`,
      naam: String(f.get('naam')).trim().replace(/^./, (c) => c.toUpperCase()),
      eiwit: ctx.P.getal(f.get('eiwit')),
      afdeling: 'overig',
    };
    if (per === 'ml') p.per = 'ml';
    if (stukTekst) p.stuk = ctx.P.getal(stukTekst);
    const fout = E.controleerProduct(p);
    if (fout) {
      const el = form.querySelector('.fout');
      el.textContent = fout;
      el.hidden = false;
      return;
    }
    try {
      await ctx.opslag.product(p);
    } catch (err) {
      return ctx.fout(err);
    }
    sluit();
    setTimeout(() => hoeveelBlad(ctx, dag, maaltijd, ctx.state.producten.find((x) => x.id === p.id)), 360);
  };
}
