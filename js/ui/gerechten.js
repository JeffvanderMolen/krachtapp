// Gerechtenbibliotheek: zoeken en filteren op labels, en een gerecht met jouw portie.
// De bibliotheek is voor 3 personen; de app rekent om naar het aantal uit je profiel. Het eiwit rekent de app uit de ingrediënten (zie js/eten.js).
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';

const nl = (n) => String(n).replace('.', ',');

// Kleine navigatie binnen Eten. Weekmenu en boodschappen komen in de volgende stappen.
export function etenSub(actief) {
  const items = [
    ['eten', 'Eiwit'],
    ['gerechten', 'Gerechten'],
    ['weekmenu', 'Weekmenu'],
    ['boodschappen', 'Boodschappen'],
  ];
  return `<nav class="sub rise" aria-label="Eten">${items
    .map(([id, t]) => `<a href="#${id}" class="press"${id === actief ? ' aria-current="page"' : ''}>${t}</a>`)
    .join('')}</nav>`;
}

const opProductVan = (state) => new Map(state.producten.map((p) => [p.id, p]));

/* ---------- lijst ---------- */

export function gerechten(el, ctx) {
  const { state, E } = ctx;
  const f = (state.gerechtFilter ||= { labels: [], tekst: '' });
  const opProduct = opProductVan(state);
  ctx.ghost('G');

  if (!state.gerechten.length) {
    el.innerHTML = `<section class="scherm gerechten"><div class="wrap">
      ${etenSub('gerechten')}
      <h1 class="d rise">Gerechten</h1>
      <p class="rise">De gerechten konden niet laden. Vernieuw de pagina.</p>
    </div></section>${zweef('eten')}`;
    return;
  }

  const eiwitVoorJou = new Map(state.gerechten.map((g) => [g.id, E.portieVoorJou(g, state.eten, opProduct).eiwit]));
  const telLabel = (l) => state.gerechten.filter((g) => g.labels.includes(l)).length;
  const labels = E.LABELS.filter((l) => telLabel(l) > 0);

  el.innerHTML = `<section class="scherm gerechten"><div class="wrap">
    ${etenSub('gerechten')}
    <h1 class="d rise" style="animation-delay:.04s">Gerechten</h1>
    <p class="ondertitel rise" style="animation-delay:.08s">${state.gerechten.length} avondmaaltijden voor ${state.profiel.personen} ${state.profiel.personen === 1 ? 'persoon' : 'personen'}. Eiwit is jouw portie.</p>
    <label class="invoer zoek rise" style="animation-delay:.1s">${icon('zoek')}<input type="search" placeholder="Zoek op gerecht of ingrediënt" autocomplete="off" enterkeyhint="search" aria-label="Zoek een gerecht" value="${esc(f.tekst)}"></label>
    <div class="filters rise" style="animation-delay:.12s" role="group" aria-label="Filter op label">${labels
      .map((l) => `<button class="filter press" data-label="${l}" aria-pressed="${f.labels.includes(l)}">${l}</button>`)
      .join('')}</div>
    <p class="aantal" aria-live="polite"></p>
    <ul class="gerecht-lijst"></ul>
  </div></section>${zweef('eten')}`;

  const lijst = el.querySelector('.gerecht-lijst');
  const aantal = el.querySelector('.aantal');
  const toon = () => {
    const r = E.filterGerechten(state.gerechten, f.labels, f.tekst).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
    aantal.textContent = r.length === state.gerechten.length ? '' : r.length ? `${r.length} ${r.length === 1 ? 'gerecht' : 'gerechten'}` : '';
    lijst.innerHTML = r.length
      ? r
          .map(
            (g) => `<li><a class="gerecht-rij press" href="#gerecht" data-g="${esc(g.id)}">
              <span><b>${esc(g.naam)}</b><small>${g.tijd} min · ${g.labels.filter((l) => l !== 'kindvriendelijk').map(esc).join(', ') || 'kindvriendelijk'}</small></span>
              <em class="d">${Math.round(eiwitVoorJou.get(g.id))}<small>g</small></em></a></li>`
          )
          .join('')
      : `<li class="let">${icon('let')}<span>${
          f.labels.length
            ? `Geen gerecht met deze labels${f.tekst.trim() ? ` en "${esc(f.tekst.trim())}"` : ''}. Zet een filter uit.`
            : `Geen gerecht met "${esc(f.tekst.trim())}".`
        }</span></li>`;
  };
  toon();

  const zoek = el.querySelector('.zoek input');
  zoek.oninput = () => {
    f.tekst = zoek.value;
    toon();
  };
  el.onclick = (e) => {
    const b = e.target.closest('[data-label]');
    if (b) {
      const l = b.dataset.label;
      f.labels = f.labels.includes(l) ? f.labels.filter((x) => x !== l) : [...f.labels, l];
      b.setAttribute('aria-pressed', f.labels.includes(l));
      toon();
      return;
    }
    const g = e.target.closest('[data-g]');
    if (g) state.gerechtId = g.dataset.g;
  };
}

/* ---------- één gerecht ---------- */

export function gerecht(el, ctx) {
  const { state, E, P } = ctx;
  const g = state.gerechten.find((x) => x.id === state.gerechtId);
  if (!g) {
    location.replace('#gerechten');
    return;
  }
  const opProduct = opProductVan(state);
  const jij = E.portieVoorJou(g, state.eten, opProduct);
  const aan = E.aanvulling(jij.eiwit, state.eten.aanvulGrens, state.producten);
  ctx.ghost(g.naam[0]);

  const hoofd = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const stuks = (n, p) => `${nl(n)} ${p?.stukNaam ? E.stukLabel(p, n) : n <= 1 ? 'stuk' : 'stuks'}`;
  const hoeveel = (i) => (i.eenheid === 'stuks' ? stuks(i.hoeveelheid, i.product) : `${nl(i.hoeveelheid)} ${i.eenheid}`);
  const ingr = g.ingredienten
    .map((i) => {
      const p = i.product && opProduct.get(i.product);
      const tekst = i.eenheid === 'stuks' ? stuks(i.hoeveelheid, p) : `${nl(i.hoeveelheid)} ${i.eenheid}`;
      return `<li><span>${esc(hoofd(i.naam))}</span><span>${tekst}</span></li>`;
    })
    .join('');

  el.innerHTML = `<section class="scherm gerecht"><div class="wrap">
    <div class="bar rise"><a class="circle glass press" href="#gerechten" aria-label="Terug naar gerechten">${icon('terug')}</a><span>${g.tijd} min · voor ${g.personen || 3}</span></div>
    <h1 class="d rise" style="animation-delay:.04s">${esc(g.naam)}</h1>
    <div class="tags rise" style="animation-delay:.08s">${g.labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>

    <section class="kaart jouw rise" style="animation-delay:.12s">
      <h2>Jouw portie</h2>
      <div class="d n">${nl(jij.eiwit)}<small>g eiwit</small></div>
      <ul class="lijst">${jij.items.map((i) => `<li><span>${esc(hoofd(i.naam))}</span><span>${hoeveel(i)}</span></li>`).join('')}</ul>
      <p class="klein">Ongeveer ${Math.round(E.jouwDeel(state.eten, g.personen) * 100)} procent van de pan. Eén keer opscheppen, geen tweede portie.</p>
      ${aan ? `<p class="let">${icon('let')}<span>Onder de ${state.eten.aanvulGrens}\u00A0g eiwit. Vul aan met ${aan.opties.map(esc).join(' of ')}.</span></p>` : ''}
    </section>

    <h2 class="d sectie rise" style="animation-delay:.16s">Ingrediënten</h2>
    <ul class="lijst ingr rise" style="animation-delay:.18s">${ingr}</ul>

    <h2 class="d sectie">Bereiding</h2>
    <ol class="stappen">${g.stappen.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  </div></section>${zweef(
    'eten',
    `<button class="start glass tint press" data-act="log">Eet ik vanavond<span class="circle">${icon('plus')}</span></button>`
  )}`;

  el.onclick = async (e) => {
    if (!e.target.closest('[data-act=log]')) return;
    const dag = P.isoDatum(new Date());
    const id = E.maaltijdId(dag, 'avond');
    const oud = state.eetlog.find((r) => r.id === id);
    const item = { product: `gerecht:${g.id}`, naam: g.naam, hoeveelheid: 1, eenheid: 'portie', eiwit: jij.eiwit, eiwit100: jij.eiwit };
    const rec = { id, datum: dag, maaltijd: 'avond', items: [...(oud?.items || []), item], tijd: Date.now() };
    try {
      await ctx.opslag.maaltijd(rec);
    } catch (err) {
      return ctx.fout(err);
    }
    state.etenDag = dag;
    ctx.toast(`${nl(jij.eiwit)} g eiwit bij avondeten`);
    ctx.go('eten');
  };
}
