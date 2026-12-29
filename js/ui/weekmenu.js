// Weekmenu: zeven avonden kiezen uit de gerechtenbibliotheek, filteren op labels.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { openBlad } from './blad.js';
import { etenSub } from './gerechten.js';

const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};

export function weekmenu(el, ctx) {
  const { state, P, E } = ctx;
  const dezeWeek = P.isoDatum(P.maandagVan(new Date()));
  if (!state.menuWeek) state.menuWeek = dezeWeek;
  const week = state.menuWeek;
  const ma = datumVan(week);
  const opId = new Map(state.gerechten.map((g) => [g.id, g]));
  // Een gerecht dat niet meer bij je profiel past, telt als een lege avond.
  const menu = E.menuVan(state.weekmenu, week).map((id) => (opId.has(id) ? id : null));
  const opProduct = new Map(state.producten.map((p) => [p.id, p]));
  const vandaagIdx = week === dezeWeek ? P.dagIndex(new Date()) : -1;
  const isDeze = week === dezeWeek;
  const relatief = { [P.isoDatum(P.plusDagen(datumVan(dezeWeek), 7))]: 'Volgende week', [P.isoDatum(P.plusDagen(datumVan(dezeWeek), -7))]: 'Vorige week' };
  const titel = isDeze ? 'Deze week' : relatief[week] || `Week ${P.weekNummer(ma)}`;
  const vanTot = `${ma.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })} tot ${P.plusDagen(ma, 6).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}`;
  const leeg = menu.filter((x) => !x).length;
  ctx.ghost(String(7 - leeg));

  const rijen = menu
    .map((id, d) => {
      const g = id && opId.get(id);
      const datum = P.plusDagen(ma, d);
      const plan = isDeze ? state.week[d] : '';
      const planTekst = plan === 'run-lang' ? 'lange loop, dubbele koolhydraten' : P.isTraining(plan) ? `Kracht ${plan}` : plan === 'run-rustig' ? 'rustige loop' : '';
      const eiwit = g ? Math.round(E.portieVoorJou(g, state.eten, opProduct).eiwit) : null;
      return `<li><button class="menu-dag press${d === vandaagIdx ? ' nu' : ''}${g ? '' : ' leeg'}" data-dag="${d}">
        <span class="dg">${P.DAGEN[d]}<b class="d">${datum.getDate()}</b></span>
        <span class="wat">${g ? `<b>${esc(g.naam)}</b>` : '<b>Nog kiezen</b>'}${[g ? `${g.tijd} min` : '', planTekst].filter(Boolean).length ? `<small>${[g ? `${g.tijd} min` : '', planTekst].filter(Boolean).join(' · ')}</small>` : ''}</span>
        <em class="d">${g ? `${eiwit}<small>g</small>` : icon('plus')}</em>
      </button></li>`;
    })
    .join('');

  el.innerHTML = `<section class="scherm menu"><div class="wrap">
    ${etenSub('weekmenu')}
    <div class="bar rise menu-bar">
      <button class="circle glass press" data-week="-7" aria-label="Vorige week">${icon('terug')}</button>
      <span><b class="d">${titel}</b>${vanTot}</span>
      <button class="circle glass press" data-week="7" aria-label="Volgende week">${icon('verder')}</button>
    </div>
    <ul class="menu-lijst rise" style="animation-delay:.08s">${rijen}</ul>
    ${leeg ? '' : '<p class="noot">Alle zeven avonden staan erop. Tik een avond aan om te wisselen.</p>'}
  </div></section>${zweef(
    'eten',
    leeg
      ? `<button class="start glass tint press" data-act="vul">${leeg === 7 ? 'Vul de week' : `Vul ${leeg} ${leeg === 1 ? 'avond' : 'avonden'}`}<span class="circle">${icon('plus')}</span></button>`
      : `<a class="start glass tint press" href="#boodschappen">Boodschappenlijst<span class="circle">${icon('verder')}</span></a>`
  )}`;

  el.onclick = async (e) => {
    const w = e.target.closest('[data-week]');
    if (w) {
      state.menuWeek = P.isoDatum(P.plusDagen(ma, Number(w.dataset.week)));
      ctx.render();
      return;
    }
    const d = e.target.closest('[data-dag]');
    if (d) return kiesGerecht(ctx, week, Number(d.dataset.dag), menu[Number(d.dataset.dag)]);
    if (e.target.closest('[data-act=vul]')) {
      const vorige = E.menuVan(state.weekmenu, P.isoDatum(P.plusDagen(ma, -7)));
      const nieuw = E.vulAan(menu, state.gerechten, vorige, Math.random, state.profiel.uitsluit.includes('vis') ? 1 : 2);
      try {
        for (let i = 0; i < 7; i++) if (!menu[i] && nieuw[i]) await ctx.opslag.menu(week, i, nieuw[i]);
      } catch (err) {
        return ctx.fout(err);
      }
      ctx.toast('Week gevuld. Tik een avond aan om te wisselen.');
      ctx.render();
    }
  };
}

/* ---------- blad: gerecht kiezen voor één avond ---------- */

function kiesGerecht(ctx, week, dag, huidig) {
  const { state, P, E } = ctx;
  const f = { labels: [], tekst: '' }; // elk blad begint zonder filter
  const opProduct = new Map(state.producten.map((p) => [p.id, p]));
  const eiwit = new Map(state.gerechten.map((g) => [g.id, Math.round(E.portieVoorJou(g, state.eten, opProduct).eiwit)]));
  const opDeze = new Set(E.menuVan(state.weekmenu, week).filter(Boolean));
  const labels = E.LABELS.filter((l) => state.gerechten.some((g) => g.labels.includes(l)));
  const dagNaam = P.DAGNAMEN[dag];
  const { blad, sluit } = openBlad(
    ctx,
    `<div class="eet-blad kies-gerecht">
      <h2 class="d">${dagNaam[0].toUpperCase() + dagNaam.slice(1)}</h2>
      <label class="invoer zoek">${icon('zoek')}<input type="search" placeholder="Zoek op gerecht of ingrediënt" autocomplete="off" enterkeyhint="search" aria-label="Zoek een gerecht" value=""></label>
      <div class="filters" role="group" aria-label="Filter op label">${labels
        .map((l) => `<button type="button" class="filter press" data-label="${l}" aria-pressed="${f.labels.includes(l)}">${l}</button>`)
        .join('')}</div>
      <ul class="resultaten"></ul>
      ${huidig ? '<button type="button" class="knop glass press nieuw-product" data-leeg>Avond leegmaken</button>' : ''}
    </div>`,
    `Gerecht voor ${dagNaam}`
  );
  const lijst = blad.querySelector('.resultaten');
  const toon = () => {
    const r = E.filterGerechten(state.gerechten, f.labels, f.tekst).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
    lijst.innerHTML = r.length
      ? r
          .map(
            (g) => `<li><button class="rij-b press" data-g="${esc(g.id)}"${g.id === huidig ? ' aria-current="true"' : ''}>
              <span class="naam">${esc(g.naam)}${opDeze.has(g.id) && g.id !== huidig ? '<i>staat al deze week</i>' : ''}</span><span><b class="d">${eiwit.get(g.id)}</b>g</span></button></li>`
          )
          .join('')
      : `<li class="klein leeg-zoek">Niets gevonden. Zet een filter uit.</li>`;
  };
  toon();
  const zoek = blad.querySelector('input');
  zoek.oninput = () => {
    f.tekst = zoek.value;
    toon();
  };
  blad.onclick = async (e) => {
    const b = e.target.closest('[data-label]');
    if (b) {
      const l = b.dataset.label;
      f.labels = f.labels.includes(l) ? f.labels.filter((x) => x !== l) : [...f.labels, l];
      b.setAttribute('aria-pressed', f.labels.includes(l));
      toon();
      return;
    }
    const g = e.target.closest('[data-g]');
    const weg = e.target.closest('[data-leeg]');
    if (!g && !weg) return;
    try {
      await ctx.opslag.menu(week, dag, g ? g.dataset.g : null);
    } catch (err) {
      return ctx.fout(err);
    }
    sluit();
    ctx.render();
  };
}
