// Scherm Home: in één oogopslag, zonder scrollen. Taille, vandaag, de week, eiwit en avondeten.
// Open taken staan in de kaart waar ze bij horen; alleen wat nergens past krijgt één smalle regel bovenaan.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { meetBlad, loopBlad } from './vandaag.js';
import { nieuweTraining } from './training.js';
import * as V from '../voortgang.js';

const nl = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');
const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};
const hoofd = (t) => t.replace(/^./, (c) => c.toUpperCase());

/* ---------- onderdelen ---------- */

// Taille: getal links, trendlijn ernaast. Een open meting staat als knop in de kaart.
function tailleKaart(ctx, taak) {
  const { state, P } = ctx;
  const reeks = P.tailleReeks(state.lichaam);
  const knop = taak ? `<button class="knop vol press" data-meet="taille">${taak.dag === 'maandag' ? 'Meet vandaag' : 'Meet nu'}</button>` : '';
  if (!reeks.length) {
    return `<section class="kaart h-taille" aria-label="Taille">
      <div class="h-links"><h2>Taille</h2><b class="d leeg">Nog geen meting</b><p>Maandag, op navelhoogte, nuchter.</p></div>
      <div class="h-rechts">${knop || '<button class="knop vol press" data-meet="taille">Meet nu</button>'}</div>
    </section>`;
  }
  const eerste = reeks[0];
  const laatste = reeks[reeks.length - 1];
  const verschil = laatste.taille - eerste.taille;
  const start = datumVan(eerste.datum).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
  const chip =
    reeks.length < 2
      ? '<span class="chip">eerste meting</span>'
      : `<span class="chip${verschil > 0 ? ' slecht' : ''}">${verschil < 0 ? '−' : verschil > 0 ? '+' : '±'}${nl(Math.abs(verschil))}\u00A0cm sinds ${start}</span>`;
  let lijn = '';
  if (reeks.length > 1) {
    const w = 150, h = 76, px = 10, py = 12;
    const max = Math.max(...reeks.map((r) => r.taille));
    const min = Math.min(...reeks.map((r) => r.taille));
    const span = Math.max(1, max - min);
    const pt = reeks.map((r, i) => [px + (i * (w - 2 * px)) / (reeks.length - 1), py + ((max - r.taille) / span) * (h - 2 * py)]);
    const d = pt.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const [lx, ly] = pt[pt.length - 1];
    lijn = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Taille per week, van ${nl(eerste.taille)} naar ${nl(laatste.taille)} centimeter">
      <path d="${d}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${lx}" cy="${ly}" r="10" fill="var(--acc-soft)"/><circle cx="${lx}" cy="${ly}" r="5" fill="var(--acc)"/>
    </svg>`;
  }
  return `<section class="kaart h-taille" aria-label="Taille">
    <button class="h-links press" data-meet="taille" aria-label="Taille ${nl(laatste.taille)} centimeter. Tik om te meten">
      <h2>Taille</h2><b class="d n">${nl(laatste.taille)}<small>cm</small></b>${chip}
    </button>
    <div class="h-rechts">${knop || lijn}</div>
  </section>`;
}

// Vandaag in één regel, met de knop die erbij hoort.
function vandaagRegel(ctx, nu) {
  const { state, P } = ctx;
  const vi = P.dagIndex(nu);
  const iso = P.isoDatum(nu);
  const item = state.week[vi];
  let titel, sub, knop = '';
  if (state.finisher?.start) {
    titel = 'Finisher';
    sub = 'loopt nog';
    knop = '<button class="knop vol press" data-act="verder-fin">Verder</button>';
  } else if (state.actief) {
    titel = `Kracht ${state.actief.letter}`;
    sub = 'training loopt';
    knop = '<button class="knop vol press" data-act="verder">Verder</button>';
  } else if (P.isTraining(item)) {
    const lijst = P.oefeningenVoor(state.data, item, state.modus, ctx.opties());
    const duur = P.trainingsduur(lijst, (id) => state.data.ex[id], item);
    const gedaan = state.gedaan.has(iso);
    titel = `Kracht ${item}`;
    if (gedaan && P.heeftFinisher(item) && !state.finishers.has(iso)) {
      sub = 'gedaan · finisher staat nog open';
      knop = '<button class="knop vol press" data-act="finisher">Finisher</button>';
    } else if (gedaan) {
      sub = state.finishers.has(iso) ? 'gedaan, met finisher' : 'gedaan';
      knop = `<span class="h-klaar" aria-hidden="true">${icon('check')}</span>`;
    } else {
      sub = `${lijst.length} oefeningen · ±\u00A0${duur.kracht}\u00A0min${duur.finisher ? ' + finisher' : ''}`;
      knop = '<button class="knop vol press" data-act="start">Start</button>';
    }
  } else if (P.isLoop(item)) {
    const loop = P.loopVan(state.looplog, iso);
    titel = item === 'run-lang' ? 'Lange loop' : 'Rustige loop';
    sub = loop ? `${nl(loop.km, 2)}\u00A0km gelopen` : 'in een tempo waarin je kunt praten';
    knop = loop ? `<span class="h-klaar" aria-hidden="true">${icon('check')}</span>` : '<button class="knop vol press" data-act="loop">Invullen</button>';
  } else {
    titel = 'Rust';
    sub = 'mik op 8.000 tot 10.000 stappen';
  }
  return `<section class="kaart h-nu" aria-label="Vandaag">
    <a class="wat press" href="#vandaag"><small>Vandaag</small><b class="d">${esc(titel)}</b><span>${esc(sub)}</span></a>
    ${knop}
  </section>`;
}

// De week als strip, met reeks. Een loop die nog ingevuld moet worden staat hier.
function weekKaart(ctx, nu, loopTaak) {
  const { state, P } = ctx;
  const ma = P.maandagVan(nu);
  const vi = P.dagIndex(nu);
  const iso = state.week.map((_, i) => P.isoDatum(P.plusDagen(ma, i)));
  const klaar = (x, i) => state.gedaan.has(iso[i]) || (P.isLoop(x) && !!P.loopVan(state.looplog, iso[i]));
  const waarsch = new Set(P.waarschuwingen(state.week).map((w) => w.dag));
  const reeks = V.trainingsreeks(V.trainingenPerWeek(state.log, V.weken(nu, 52)));
  const kracht = state.week.filter((x, i) => P.isTraining(x) && state.gedaan.has(iso[i])).length;
  const lopen = state.week.filter(P.isLoop).length;
  const gelopen = iso.filter((d) => P.loopVan(state.looplog, d)).length;
  const tegels = state.week
    .map((x, i) => {
      const letter = P.isTraining(x) ? x : P.isLoop(x) ? 'L' : '–';
      const k = klaar(x, i);
      const cls = [k ? 'klaar' : '', x === 'rust' ? 'rust' : '', i === vi ? 'nu' : ''].filter(Boolean).join(' ');
      return `<li><button class="press ${cls}" data-dag="${i}" aria-label="${P.DAGNAMEN[i]}: ${P.label(x)}${k ? ', gedaan' : ''}${i === vi ? ', vandaag' : ''}">
        <i>${letter}</i>${P.DAGEN[i]}${waarsch.has(i) ? '<span class="let-op" aria-hidden="true"></span>' : ''}</button></li>`;
    })
    .join('');
  return `<section class="kaart h-week" aria-label="Deze week">
    <div class="kop"><h2>Deze week</h2>${reeks ? `<b class="d">${reeks}<small>${reeks === 1 ? 'week' : 'weken'} op rij</small></b>` : ''}</div>
    <ul class="h-dagen">${tegels}</ul>
    ${
      loopTaak
        ? `<button class="h-taak press" data-loop>${icon('plus')}<span>${esc(loopTaak.tekst)}</span>${icon('verder')}</button>`
        : `<p>${kracht} van ${state.modus} krachttrainingen · ${gelopen} van ${lopen} ${lopen === 1 ? 'loop' : 'lopen'}</p>`
    }
  </section>`;
}

// Eiwit als ring, en wat er vanavond op tafel staat.
function etenDuo(ctx, nu) {
  const { state, P, E } = ctx;
  const iso = P.isoDatum(nu);
  const w = E.laatsteGewicht(state.lichaam);
  const doel = w && E.eiwitDoel(w.kg, state.eten.eiwitfactor);
  const eiwit = E.eiwitOpDag(state.eetlog, iso);
  const r = 38, omtrek = 2 * Math.PI * r, deel = doel ? Math.min(1, eiwit / doel) : 0;
  const ring = `<svg viewBox="0 0 92 92" aria-hidden="true">
    <circle cx="46" cy="46" r="${r}" fill="none" stroke="var(--line)" stroke-width="8"/>
    ${deel ? `<circle cx="46" cy="46" r="${r}" fill="none" stroke="var(--acc)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(omtrek * deel).toFixed(1)} ${omtrek.toFixed(1)}" transform="rotate(-90 46 46)"/>` : ''}
    <text x="46" y="56" text-anchor="middle">${nl(eiwit, 0)}</text></svg>`;

  const ma = P.isoDatum(P.maandagVan(nu));
  const id = E.menuVan(state.weekmenu, ma)[P.dagIndex(nu)];
  const g = id && state.gerechten.find((x) => x.id === id);
  const opProduct = new Map(state.producten.map((p) => [p.id, p]));
  const portie = g ? Math.round(E.portieVoorJou(g, state.eten, opProduct).eiwit) : 0;
  return `<div class="h-duo">
    <a class="kaart h-ring press" href="#eten" aria-label="Eiwit vandaag: ${nl(eiwit, 0)}${doel ? ` van ${doel}` : ''} gram">${ring}<small>${doel ? `van ${doel}\u00A0g eiwit` : 'g eiwit vandaag'}</small></a>
    <a class="kaart h-avond press" href="#weekmenu"><small>Avondeten</small>${
      g ? `<b>${esc(g.naam)}</b><em class="d">${portie}<small>g eiwit voor jou</small></em>` : '<b class="leeg">Nog niet gekozen</b><span>Kies in Weekmenu</span>'
    }</a>
  </div>`;
}

// Zonder metingen: een korte startlijst.
function startLijst(ctx, agendaGezien) {
  const { state } = ctx;
  const heeft = (veld) => state.lichaam.some((r) => r[veld] != null);
  const stappen = [
    { af: heeft('gewicht'), act: 'data-meet="gewicht"', b: 'Gewicht invullen', s: 'Voor je eiwitdoel' },
    { af: heeft('taille'), act: 'data-meet="taille"', b: 'Taille meten', s: 'Op navelhoogte, nuchter' },
    { af: agendaGezien, link: true, b: 'Maandag-herinnering in je agenda', s: 'Elke maandag om 7:00' },
    { af: state.gedaan.size > 0, act: 'data-act="start-dag"', b: 'Eerste training', s: 'De stang begint leeg, op 20 kg' },
  ];
  return `<section class="kaart h-start" aria-label="Startlijst">
    <h2 class="d">Eerst je startpunt</h2>
    <ol>${stappen
      .map(
        (x, i) => {
          const binnen = `<span class="nr">${x.af ? icon('check') : i + 1}</span><span class="wat"><b>${x.b}</b><small>${x.s}</small></span>${x.af ? '' : icon('verder')}`;
          return x.link
            ? `<li><a class="h-check press${x.af ? ' af' : ''}" href="data/maandag-meten.ics" target="_blank" rel="noopener" data-agenda>${binnen}</a></li>`
            : `<li><button class="h-check press${x.af ? ' af' : ''}" ${x.act}>${binnen}</button></li>`;
        }
      )
      .join('')}</ol>
  </section>`;
}

/* ---------- scherm ---------- */

export function home(el, ctx) {
  const { state, P, DB } = ctx;
  const nu = new Date();
  const vi = P.dagIndex(nu);
  const opt = ctx.opties();
  const open = P.openstaand({ nu, week: state.week, lichaam: state.lichaam, looplog: state.looplog, sinds: state.sinds });
  const eersteKeer = !state.lichaam.some((r) => r.taille != null || r.gewicht != null);

  // Taille op maandag zonder meting: in de taillekaart.
  const tailleOpen = open.find((o) => o.soort === 'taille');
  const maandagVraag = vi === 0 && !P.tailleReeks(state.lichaam).some((r) => r.week === P.isoDatum(P.maandagVan(nu)));
  const tailleTaak = maandagVraag ? { dag: 'maandag' } : tailleOpen ? { dag: 'later' } : null;
  const loopTaak = open.find((o) => o.soort === 'loop');
  // Wegen en stappen hebben (nog) geen eigen kaart: één smalle regel bovenaan.
  const los = open.filter((o) => o.soort === 'gewicht' || o.soort === 'stappen');
  const regel =
    los.length && !eersteKeer
      ? `<div class="h-regel" role="group" aria-label="Nog te doen"><span>Nog te doen</span>${los
          .map((o) => `<button class="press" data-open="${o.soort}">${o.soort === 'gewicht' ? 'Wegen' : 'Stappen gisteren'}</button>`)
          .join('')}</div>`
      : '';
  const meldingen = [P.tempoMelding(state.lichaam, P.maandagVan(nu)), P.tailleStilstand(P.tailleReeks(state.lichaam))].filter(Boolean);

  const datum = nu.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  const blok = `week ${Math.min(opt.blokWeek, P.BLOKWEKEN)} van ${P.BLOKWEKEN}`;
  const laatste = P.tailleReeks(state.lichaam).at(-1);
  ctx.ghost(laatste ? String(Math.floor(laatste.taille)) : 'K');

  const render = (agendaGezien) => {
    el.innerHTML = `<section class="scherm home"><div class="wrap">
      <div class="bar"><span>${hoofd(datum)} · ${blok}</span>
        <a class="circle glass press" href="#instellingen" aria-label="Instellingen en backup">${icon('instel')}</a></div>
      ${regel}
      ${eersteKeer ? startLijst(ctx, agendaGezien) : tailleKaart(ctx, tailleTaak)}
      ${meldingen.length && !eersteKeer ? `<p class="h-melding">${icon('let')}${esc(meldingen[0])}</p>` : ''}
      ${vandaagRegel(ctx, nu)}
      ${weekKaart(ctx, nu, loopTaak)}
      ${eersteKeer ? '' : etenDuo(ctx, nu)}
    </div></section>${zweef('home')}`;
  };
  render(false);
  if (eersteKeer) DB.instelling('agenda-gezien', false).then((g) => g && render(true), () => {});

  el.onclick = (e) => {
    if (e.target.closest('[data-agenda]')) {
      // De link opent het agendabestand; onthoud dat deze stap gezien is.
      DB.zetInstelling('agenda-gezien', true).then(() => render(true), ctx.fout);
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.meet) return meetBlad(ctx, P.isoDatum(nu), b.dataset.meet);
    if (b.dataset.open) {
      const o = los.find((x) => x.soort === b.dataset.open);
      return meetBlad(ctx, o.soort === 'stappen' ? o.datum : P.isoDatum(nu), o.soort);
    }
    if (b.dataset.loop !== undefined) return loopBlad(ctx, loopTaak.datum, loopTaak.plan);
    if (b.dataset.dag) {
      state.gekozen = +b.dataset.dag;
      state.dagVast = true;
      return ctx.go('vandaag');
    }
    const act = b.dataset.act;
    const iso = P.isoDatum(nu);
    const item = state.week[vi];
    if (act === 'start') {
      state.actief = nieuweTraining(ctx, item, iso);
      ctx.opslag.actief();
      ctx.go('training');
    } else if (act === 'verder') ctx.go('training');
    else if (act === 'verder-fin') ctx.go('finisher');
    else if (act === 'finisher') {
      state.finisher = { letter: item, gepland: iso, variant: P.FINISHER.oefeningen[0], start: 0 };
      ctx.opslag.finisher().catch(ctx.fout);
      ctx.go('finisher');
    } else if (act === 'loop') loopBlad(ctx, iso, item);
    else if (act === 'start-dag') {
      state.gekozen = vi;
      ctx.go('vandaag');
    }
  };
}
