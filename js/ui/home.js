// Scherm Home: een lijst van widgets die Jeffrey zelf indeelt (lang drukken of via Profiel).
// Open taken staan in de widget waar ze bij horen; wat nergens past komt in de widget Nog te doen.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { meetBlad, loopBlad } from './vandaag.js';
import { beginGesprek } from './intake.js';
import { nieuweTraining, nieuweFinisher, openTrainingKaart, openTrainingActie, openSets, openKnoppen, teLangOpen } from './training.js';
import * as V from '../voortgang.js';

const nl = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');
const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};
const hoofd = (t) => t.replace(/^./, (c) => c.toUpperCase());

/* ---------- onderdelen ---------- */

// Taille: getal links, trendlijn ernaast. Een open meting staat als knop in de kaart.
export function tailleKaart(ctx, taak) {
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
export function vandaagRegel(ctx, nu) {
  const { state, P } = ctx;
  const vi = P.dagIndex(nu);
  const iso = P.isoDatum(nu);
  const item = state.week[vi];
  let titel, sub, knop = '';
  // Een vergeten training: dan staat alleen de melding "Training staat nog open" er.
  if (teLangOpen(state.actief) && !state.finisher?.start) return '';
  if (state.finisher?.start) {
    titel = 'Finisher';
    sub = 'loopt nog';
    knop = '<button class="knop vol press" data-act="verder-fin">Verder</button>';
  } else if (state.actief) {
    titel = `Kracht ${state.actief.letter}`;
    sub = 'training loopt';
    knop = '<button class="knop vol press" data-act="verder">Verder</button>';
  } else if (P.isTraining(item)) {
    const t = ctx.schema().dagen[vi];
    const gedaan = state.gedaan.has(iso);
    titel = `Kracht ${item}`;
    if (gedaan && t.finisher && !state.finishers.has(iso)) {
      sub = 'gedaan · finisher staat nog open';
      knop = '<button class="knop vol press" data-act="finisher">Finisher</button>';
    } else if (gedaan) {
      sub = state.finishers.has(iso) ? 'gedaan, met finisher' : 'gedaan';
      knop = `<span class="h-klaar" aria-hidden="true">${icon('check')}</span>`;
    } else {
      sub = `${state.deels.has(iso) ? 'gedeeltelijk gedaan · ' : ''}${state.profiel.plekken.length > 1 ? `${ctx.R.PLEK[t.plek][0]} · ` : ''}${t.lijst.length} oefeningen · ±\u00A0${t.kracht}\u00A0min${t.finisher ? ' + finisher' : ''}`;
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
export function weekKaart(ctx, nu, loopTaak) {
  const { state, P } = ctx;
  const ma = P.maandagVan(nu);
  const vi = P.dagIndex(nu);
  const iso = state.week.map((_, i) => P.isoDatum(P.plusDagen(ma, i)));
  const klaar = (x, i) => state.gedaan.has(iso[i]) || (P.isLoop(x) && !!P.loopVan(state.looplog, iso[i]));
  const waarsch = new Set(P.waarschuwingen(state.week).map((w) => w.dag));
  const reeks = V.trainingsreeks(V.trainingenPerWeek(state.log, V.weken(nu, 52)), Math.min(V.REEKS_MINIMUM, state.profiel.dagen.length));
  const kracht = state.week.filter((x, i) => P.isTraining(x) && state.gedaan.has(iso[i])).length;
  const gepland = state.week.filter(P.isTraining).length;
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
        : `<p>${kracht} van ${gepland} ${gepland === 1 ? 'krachttraining' : 'krachttrainingen'}${lopen || gelopen ? ` · ${gelopen} van ${lopen} ${lopen === 1 ? 'loop' : 'lopen'}` : ''}</p>`
    }
    ${state.weekKeuzes.map((k) => `<p class="h-melding">${icon('let')}<span>${esc(P.keuzeTekst(k))}</span></p>`).join('')}
  </section>`;
}

// Eiwit vandaag als kleine ring.
function eiwitWidget(ctx, nu) {
  const { state, P, E } = ctx;
  const w = E.laatsteGewicht(state.lichaam);
  const doel = w && E.eiwitDoel(w.kg, state.eten.eiwitfactor);
  const eiwit = E.eiwitOpDag(state.eetlog, P.isoDatum(nu));
  const r = 24, o = 2 * Math.PI * r, deel = doel ? Math.min(1, eiwit / doel) : 0;
  const ring = `<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--line)" stroke-width="5"/>
    ${deel ? `<circle cx="27" cy="27" r="${r}" fill="none" stroke="var(--acc)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(o * deel).toFixed(1)} ${o.toFixed(1)}" transform="rotate(-90 27 27)"/>` : ''}
    <text x="27" y="35" text-anchor="middle">${nl(eiwit, 0)}</text></svg>`;
  const tekst = doel
    ? `<b>${nl(eiwit, 0)} van ${doel}\u00A0g eiwit</b><span>${eiwit >= doel ? 'doel gehaald' : `nog ${nl(doel - eiwit, 0)}\u00A0g vandaag`}</span>`
    : `<b>${nl(eiwit, 0)}\u00A0g eiwit vandaag</b><span>vul je gewicht in voor een doel</span>`;
  return `<a class="kaart w-rij press" href="#eten" aria-label="Eiwit vandaag">${ring}<span class="wat">${tekst}</span>${icon('verder')}</a>`;
}

// Wat er vanavond op tafel staat, uit het weekmenu.
function avondWidget(ctx, nu) {
  const { state, P, E } = ctx;
  const id = E.menuVan(state.weekmenu, P.isoDatum(P.maandagVan(nu)))[P.dagIndex(nu)];
  const g = id && state.gerechten.find((x) => x.id === id);
  if (!g) return `<a class="kaart w-rij press" href="#weekmenu"><span class="wat"><small>Avondeten</small><b class="leeg">Nog niet gekozen</b></span><span class="w-actie">Kiezen</span></a>`;
  const opProduct = new Map(state.producten.map((p) => [p.id, p]));
  const portie = Math.round(E.portieVoorJou(g, state.eten, opProduct).eiwit);
  return `<a class="kaart w-rij press" href="#weekmenu"><span class="wat"><small>Avondeten</small><b>${esc(g.naam)}</b></span><em class="d">${portie}<small>g eiwit</small></em></a>`;
}

// De eerstvolgende krachttraining: welke oefeningen worden zwaarder?
function volgendeStapWidget(ctx, nu) {
  const { state, P } = ctx;
  const vi = P.dagIndex(nu);
  const i = state.week.findIndex((x, d) => d >= vi && P.isTraining(x) && !state.gedaan.has(P.isoDatum(P.plusDagen(P.maandagVan(nu), d))));
  const letter = i >= 0 ? state.week[i] : null;
  if (!letter) return '';
  const t = ctx.schema().dagen[i];
  const stappen = t.lijst
    .map((o) => ({ o, ex: state.data.ex[o.id], v: P.voorstel(state.data.ex[o.id], o, ctx.vorige(o.id, t.plek)) }))
    .filter((x) => x.v.omhoog)
    .slice(0, 2);
  const kop = `<h2>Volgende stap · Kracht ${letter}${i === vi ? ', vandaag' : `, ${P.DAGNAMEN[i]}`}</h2>`;
  if (!stappen.length) return `<section class="kaart w-stap">${kop}<p>Nog niets zwaarder. Haal je bij alle sets het hoogste aantal, dan gaat het gewicht omhoog.</p></section>`;
  return `<section class="kaart w-stap">${kop}<ul>${stappen
    .map(
      ({ ex, v }) => `<li><span class="wat"><b>${esc(ex.naam)}</b><small>${esc(v.vorigeTekst ? `vorige keer ${v.vorigeTekst}` : 'alles gehaald')}</small></span>${
        ex.lichaamsgewicht ? `<em class="d">+${P.inSeconden(ex) ? '5<small>s</small>' : '1'}</em>` : `<em class="d">${P.kg(v.kg)}<small>kg</small></em>`
      }</li>`
    )
    .join('')}</ul></section>`;
}

function gewichtWidget(ctx, nu, taak) {
  const { state, P } = ctx;
  const gem = P.gemiddeldGewicht(state.lichaam, P.maandagVan(nu));
  return `<div class="kaart w-rij"><span class="wat"><small>Gewicht, weekgemiddelde</small><b>${gem ? `${gem.aantal} van 3 deze week` : 'mik op 3 keer per week'}</b></span>
    ${taak ? '<button class="knop vol klein press" data-meet="gewicht">Wegen</button>' : `<em class="d">${gem ? nl(gem.kg) : '–'}<small>kg</small></em>`}</div>`;
}

function stappenWidget(ctx, nu, invullen) {
  const { state, P } = ctx;
  const rec = state.lichaam.find((r) => r.datum === P.isoDatum(nu) && r.stappen != null);
  return `<div class="kaart w-rij"><span class="wat"><small>Stappen vandaag</small><b>doel 8.000 tot 10.000</b></span>
    ${invullen || !rec ? `<button class="knop vol klein press" data-meet="stappen">Invullen</button>` : `<em class="d">${rec.stappen.toLocaleString('nl-NL')}</em>`}</div>`;
}

function hardlopenWidget(ctx, nu, taak) {
  const { state, P } = ctx;
  const ma = P.maandagVan(nu);
  const km = V.kmPerWeek(state.looplog, [P.isoDatum(ma)])[0]?.waarde || 0;
  const gepland = state.week.filter(P.isLoop).length;
  const gedaan = state.week.map((_, i) => P.isoDatum(P.plusDagen(ma, i))).filter((d) => P.loopVan(state.looplog, d)).length;
  return `<div class="kaart w-rij"><span class="wat"><small>Hardlopen deze week</small><b>${gedaan} van ${gepland} ${gepland === 1 ? 'loop' : 'lopen'}</b></span>
    ${taak ? '<button class="knop vol klein press" data-loop>Invullen</button>' : `<em class="d">${nl(km)}<small>km</small></em>`}</div>`;
}

// Wat nergens anders bij past. Leeg: dan verschijnt de widget niet.
function takenWidget(taken) {
  if (!taken.length) return '';
  const knop = (o) =>
    o.soort === 'taille' ? '<button class="press" data-meet="taille">Taille meten</button>'
      : o.soort === 'loop' ? '<button class="press" data-loop>Loop invullen</button>'
        : o.soort === 'gewicht' ? '<button class="press" data-open="gewicht">Wegen</button>'
          : o.soort === 'profiel' ? '<button class="press" data-gesprek="nakijken">Profiel nalopen</button>'
          : o.soort === 'checkin' ? '<button class="press" data-gesprek="checkin">Check-in, 3 vragen</button>'
          : o.soort === 'blok' ? '<button class="press" data-rapport>Blokrapport</button>'
          : o.soort === 'slot' ? '<button class="press" data-slot>Slot instellen</button>'
          : o.soort === 'backup' ? '<button class="press" data-backup>Backup maken</button>'
          : '<button class="press" data-open="stappen">Stappen gisteren</button>';
  return `<section class="kaart w-taken"><h2>Nog te doen</h2><div>${taken.map(knop).join('')}</div></section>`;
}

// De startlijst staat er tot gewicht, taille en de eerste training er zijn. Het slot en de agenda mogen later.
const heeftMeting = (state, veld) => state.lichaam.some((r) => r[veld] != null);
const inStart = (state) => !(heeftMeting(state, 'gewicht') && heeftMeting(state, 'taille') && state.gedaan.size);
function startLijst(ctx, agendaGezien) {
  const { state } = ctx;
  const heeft = (veld) => heeftMeting(state, veld);
  const vergeten = teLangOpen(state.actief) ? state.actief : null;
  const stappen = [
    { af: heeft('gewicht'), act: 'data-meet="gewicht"', b: 'Gewicht invullen', s: 'Voor je eiwitdoel' },
    { af: heeft('taille'), act: 'data-meet="taille"', b: 'Taille meten', s: 'Op navelhoogte, nuchter' },
    { af: agendaGezien, link: true, b: 'Maandag in je agenda', s: 'Elke maandag om 7:00' },
    { af: state.gedaan.size > 0, act: 'data-act="start-dag"', b: 'Eerste training', s: state.profiel.app.werk?.includes('stang') ? 'De stang begint leeg, op 20 kg' : 'Begin licht en bouw op', open: vergeten },
    ...(state.slot === 'niet' ? [] : [{ af: state.slot === 'open', act: 'data-slot', b: 'Slot instellen', s: 'Met Face ID of een pincode' }]),
  ];
  // Compact, zodat Home ook de eerste keer op één scherm past: alleen de eerstvolgende stap krijgt uitleg, en een
  // vergeten training staat in de lijst zelf in plaats van in een eigen kaart.
  const volgende = vergeten ? -1 : stappen.findIndex((x) => !x.af);
  const klaar = stappen.filter((x) => x.af).length;
  return `<section class="kaart h-start" aria-label="Startlijst">
    <div class="kop"><h2 class="d">Eerst je startpunt</h2><span>${klaar} van ${stappen.length}</span></div>
    <ol>${stappen
      .map(
        (x, i) => {
          const breed = i === volgende ? ' class="breed"' : '';
          const binnen = `<span class="nr">${x.af ? icon('check') : i + 1}</span><span class="wat"><b>${x.b}</b>${i === volgende ? `<small>${x.s}</small>` : ''}</span>${i === volgende ? icon('verder') : ''}`;
          if (x.open) {
            return `<li class="h-check h-stap-open"><span class="nr">${i + 1}</span><span class="wat"><b>Kracht ${esc(x.open.letter)} staat nog open</b><small>${openSets(ctx, x.open)}</small></span>${openKnoppen(x.open)}</li>`;
          }
          return x.link
            ? `<li${breed}><a class="h-check press${x.af ? ' af' : ''}" href="data/maandag-meten.ics" target="_blank" rel="noopener" data-agenda>${binnen}</a></li>`
            : `<li${breed}><button class="h-check press${x.af ? ' af' : ''}" ${x.act}>${binnen}</button></li>`;
        }
      )
      .join('')}</ol>
  </section>`;
}

/* ---------- scherm ---------- */

const omlaag = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

export function home(el, ctx) {
  const { state, P, DB, H } = ctx;
  const nu = new Date();
  const vi = P.dagIndex(nu);
  const opt = ctx.opties();
  const open = P.openstaand({ nu, week: state.week, lichaam: state.lichaam, looplog: state.looplog, sinds: state.sinds });
  const eersteKeer = inStart(state);

  // Taken verdelen over de widgets waar ze bij horen; de rest gaat naar Nog te doen.
  const maandagVraag = vi === 0 && !P.tailleReeks(state.lichaam).some((r) => r.week === P.isoDatum(P.maandagVan(nu)));
  const tailleOpen = open.find((o) => o.soort === 'taille');
  const tailleTaak = maandagVraag ? { soort: 'taille', dag: 'maandag' } : tailleOpen ? { ...tailleOpen, dag: 'later' } : null;
  const loopTaak = open.find((o) => o.soort === 'loop');
  const gewichtTaak = open.find((o) => o.soort === 'gewicht');
  const stappenTaak = open.find((o) => o.soort === 'stappen');
  // De stappenwidget is voor vandaag: het getal, of Invullen als het er nog niet staat.
  // De vraag om gisteren staat altijd in Nog te doen.
  const stappenVandaag = state.lichaam.some((r) => r.datum === P.isoDatum(nu) && r.stappen != null);
  // Wat nergens anders bij past, bij de indeling van dit moment.
  const restVoor = (aan) => {
    const rest = [];
    // De eerste keer staan taille en wegen in de startlijst.
    if (tailleTaak && heeftMeting(state, 'taille') && (eersteKeer || !aan.has('taille'))) rest.push(tailleTaak);
    if (loopTaak && !aan.has('weekritme') && !aan.has('hardlopen')) rest.push(loopTaak);
    if (gewichtTaak && heeftMeting(state, 'gewicht') && !aan.has('gewicht')) rest.push(gewichtTaak);
    if (stappenTaak) rest.push(stappenTaak);
    if (state.profiel.nakijken) rest.push({ soort: 'profiel' });
    else if (P.checkinNodig(state.profiel, nu)) rest.push({ soort: 'checkin' });
    if (ctx.opties().blokWeek > P.BLOKWEKEN) rest.push({ soort: 'blok' });
    if (backupNodig) rest.push({ soort: 'backup' });
    if (state.slot === 'geen' && !eersteKeer) rest.push({ soort: 'slot' });
    return rest;
  };
  // Eén keer per maand een backup: 30 dagen na de vorige, of na de start als er nog geen is.
  const backupVanaf = state.laatsteBackup ? new Date(state.laatsteBackup) : state.sinds ? datumVan(state.sinds) : nu;
  const backupNodig = !eersteKeer && nu - backupVanaf >= 30 * 86400000;
  const meldingen = [P.tempoMelding(state.lichaam, P.maandagVan(nu)), P.tailleStilstand(P.tailleReeks(state.lichaam))].filter(Boolean);

  const datum = nu.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  const blok = `week ${Math.min(opt.blokWeek, P.BLOKWEKEN)} van ${P.BLOKWEKEN}`;

  // De html van één widget; leeg als hij nu niets te tonen heeft.
  const widget = (id, aan, agendaGezien) => {
    switch (id) {
      case 'taille':
        // Zonder metingen neemt de startlijst de plek van de taillekaart in.
        if (eersteKeer) return startLijst(ctx, agendaGezien);
        return tailleKaart(ctx, tailleTaak) + (meldingen.length ? `<p class="h-melding">${icon('let')}${esc(meldingen[0])}</p>` : '');
      case 'vandaag': return vandaagRegel(ctx, nu);
      case 'weekritme': return weekKaart(ctx, nu, loopTaak);
      case 'avondeten': return avondWidget(ctx, nu);
      // Zonder gewicht is er nog geen eiwitdoel; stap 1 van de startlijst vraagt daar al om.
      case 'eiwit': return !heeftMeting(state, 'gewicht') ? '' : eiwitWidget(ctx, nu);
      case 'volgende-stap': return volgendeStapWidget(ctx, nu);
      case 'nog-te-doen': return takenWidget(restVoor(aan));
      case 'gewicht': return gewichtWidget(ctx, nu, heeftMeting(state, 'gewicht') ? gewichtTaak : null);
      case 'stappen': return stappenWidget(ctx, nu, !stappenVandaag);
      case 'hardlopen': return hardlopenWidget(ctx, nu, aan.has('weekritme') ? null : loopTaak);
      default: return '';
    }
  };
  const widgetsHtml = (agendaGezien) => {
    const ind = state.homeIndeling || H.standaard();
    const ids = H.aanLijst(ind);
    const aan = new Set(ids);
    // Groot vult de hele breedte, klein de helft: twee kleine na elkaar staan naast elkaar.
    // De startlijst neemt de plek van de taille in en is altijd groot.
    const klein = (id) => H.maat(ind, id) === 'klein' && !(eersteKeer && id === 'taille');
    // Staat de taillekaart uit, dan staat de startlijst bovenaan. Een vergeten training staat altijd helemaal boven.
    return (eersteKeer ? '' : openTrainingKaart(ctx)) + (eersteKeer && !aan.has('taille') ? startLijst(ctx, agendaGezien) : '') +
    `<div class="w-raster">${ids
      .map((id) => {
        const h = widget(id, aan, agendaGezien);
        return h ? `<div class="widget${klein(id) ? ' w-klein' : ''}" data-w="${id}">${h}</div>` : '';
      })
      .join('')}</div>`;
  };

  let agenda = false;
  let negeerKlikTot = 0;

  /* ---------- gewone stand ---------- */

  function toonHome() {
    const laatste = P.tailleReeks(state.lichaam).at(-1);
    ctx.ghost(laatste ? String(Math.floor(laatste.taille)) : 'K');
    el.innerHTML = `<section class="scherm home"><div class="wrap">
      <div class="bar"><span>${hoofd(datum)} · ${blok}</span>
        <a class="circle glass press" href="#profiel" aria-label="Profiel, backup en Home aanpassen">${icon('profiel')}</a></div>
      ${widgetsHtml(agenda)}
    </div></section>${zweef('home')}`;
    // Onthoud waar het menu begint: de aanpasmodus laat zien wat op het eerste scherm past.
    const tabs = el.querySelector('.tabs');
    if (tabs && scrollY === 0) state.homeMenuTop = tabs.getBoundingClientRect().top;
  }

  /* ---------- aanpasmodus ---------- */

  function pastTot() {
    const m = document.createElement('div');
    m.className = 'h-meet';
    m.style.width = `${el.clientWidth}px`;
    m.innerHTML = `<section class="scherm home"><div class="wrap"><div class="bar"><span>.</span><span class="circle"></span></div>${widgetsHtml(agenda)}</div></section>`;
    document.body.append(m);
    const top = m.getBoundingClientRect().top;
    const grens = state.homeMenuTop || innerHeight - 116;
    const ids = [...m.querySelectorAll('.widget')].filter((w) => w.getBoundingClientRect().bottom - top <= grens).map((w) => w.dataset.w);
    const alle = [...m.querySelectorAll('.widget')].map((w) => w.dataset.w);
    m.remove();
    // Het laatste id dat nog past, of null als alles past.
    return ids.length < alle.length ? ids.at(-1) || null : null;
  }

  function toonAanpas() {
    ctx.ghost('');
    const ind = state.homeIndeling;
    const actief = H.aanLijst(ind);
    const metEten = state.profiel.eten === 'ja';
    const uit = ind.widgets.filter((w) => !w.aan && (metEten || !H.ETEN_WIDGETS.includes(w.id))).map((w) => w.id);
    const laatstePast = pastTot();
    const rij = (id, i) => `<li class="aw" data-id="${id}">
      <button class="greep" aria-label="Sleep ${H.NAAM[id]}">${icon('grip')}</button>
      <span class="wat"><b>${H.NAAM[id]}</b>${
        H.KAN_KLEIN.has(id)
          ? `<span class="maat" role="group" aria-label="Formaat ${H.NAAM[id]}">${['groot', 'klein']
              .map((m) => `<button class="press${H.maat(ind, id) === m ? ' aan' : ''}" data-maat="${id}" data-naar="${m}" aria-pressed="${H.maat(ind, id) === m}">${m === 'groot' ? 'Groot' : 'Klein'}</button>`)
              .join('')}</span>`
          : `<small>${H.UITLEG[id]}</small>`
      }</span>
      <button class="rk press" data-op="${id}" aria-label="${H.NAAM[id]} omhoog"${i === 0 ? ' disabled' : ''}>${icon('omhoog')}</button>
      <button class="rk press" data-neer="${id}" aria-label="${H.NAAM[id]} omlaag"${i === actief.length - 1 ? ' disabled' : ''}>${omlaag}</button>
      <button class="rk uit press" data-uit="${id}" aria-label="${H.NAAM[id]} verbergen">${icon('min')}</button>
    </li>${id === laatstePast ? '<li class="einde-scherm" aria-hidden="true">Einde scherm, hieronder scrollen</li>' : ''}`;
    el.innerHTML = `<section class="scherm aanpas"><div class="wrap">
      <h1 class="d">Home</h1>
      <p class="ondertitel">Sleep aan het handvat of gebruik de pijlen. Twee kleine widgets na elkaar staan naast elkaar.</p>
      <h2 class="aw-kop">Op Home</h2>
      ${actief.length ? `<ul class="aw-lijst" id="aw">${actief.map(rij).join('')}</ul>` : '<p class="aw-leeg">Home is leeg. Voeg hieronder widgets toe.</p>'}
      ${uit.length ? `<h2 class="aw-kop">Toevoegen</h2><ul class="aw-lijst">${uit
        .map((id) => `<li class="aw af"><span class="greep" aria-hidden="true"></span><span class="wat"><b>${H.NAAM[id]}</b><small>${H.UITLEG[id]}</small></span>
          <button class="rk aan press" data-aan="${id}" aria-label="${H.NAAM[id]} toevoegen">${icon('plus')}</button></li>`)
        .join('')}</ul>` : ''}
      <button class="knop vlak press herstel" data-act="herstel">Standaard herstellen</button>
    </div></section>
    <div class="zweef"><div class="wrap"><button class="knop glass tint press klaar-knop" data-act="klaar">Klaar</button></div></div>`;
  }

  const teken = () => (state.homeAanpassen ? toonAanpas() : toonHome());
  const bewaar = async (nieuw, focus) => {
    try {
      await ctx.opslag.homeIndeling(nieuw);
    } catch (err) {
      ctx.fout(err);
    }
    toonAanpas();
    if (focus) el.querySelector(focus)?.focus();
  };
  const openAanpas = () => {
    state.homeAanpassen = true;
    scrollTo(0, 0);
    toonAanpas();
  };

  teken();
  if (eersteKeer && !state.homeAanpassen) DB.instelling('agenda-gezien', false).then((g) => { agenda = g; if (g && !state.homeAanpassen) toonHome(); }, () => {});

  /* ---------- tikken ---------- */

  el.onclick = (e) => {
    if (Date.now() < negeerKlikTot) {
      e.preventDefault();
      return;
    }
    if (state.homeAanpassen) return klikAanpas(e);
    if (e.target.closest('[data-agenda]')) {
      // De link opent het agendabestand; onthoud dat deze stap gezien is.
      DB.zetInstelling('agenda-gezien', true).then(() => { agenda = true; toonHome(); }, ctx.fout);
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.openTraining) return openTrainingActie(ctx, b.dataset.openTraining);
    if (b.dataset.rapport !== undefined) {
      state.blokOpen = state.blokVan = '';
      return ctx.go('blok');
    }
    if (b.dataset.slot !== undefined) {
      state.slotTaak = 'instellen';
      return ctx.go('slot');
    }
    if (b.dataset.backup !== undefined) {
      state.naarBackup = true;
      state.instelDeel = 'backup';
      return ctx.go('instellingen');
    }
    if (b.dataset.gesprek) return beginGesprek(ctx, b.dataset.gesprek);
    if (b.dataset.meet) return meetBlad(ctx, P.isoDatum(nu), b.dataset.meet);
    if (b.dataset.open) {
      const o = open.find((x) => x.soort === b.dataset.open);
      return meetBlad(ctx, o && o.soort === 'stappen' ? o.datum : P.isoDatum(nu), b.dataset.open);
    }
    if (b.dataset.loop !== undefined) return loopTaak && loopBlad(ctx, loopTaak.datum, loopTaak.plan);
    if (b.dataset.dag) {
      state.gekozen = +b.dataset.dag;
      state.dagVast = true;
      return ctx.go('vandaag');
    }
    const act = b.dataset.act;
    const iso = P.isoDatum(nu);
    const item = state.week[vi];
    if (act === 'start') {
      state.actief = nieuweTraining(ctx, vi, iso);
      ctx.opslag.actief();
      ctx.go('training');
    } else if (act === 'verder') ctx.go('training');
    else if (act === 'verder-fin') ctx.go('finisher');
    else if (act === 'finisher') {
      state.finisher = nieuweFinisher(ctx, item, iso, ctx.schema().dagen[vi]?.plek);
      ctx.opslag.finisher().catch(ctx.fout);
      ctx.go('finisher');
    } else if (act === 'loop') loopBlad(ctx, iso, item);
    else if (act === 'start-dag') {
      state.gekozen = vi;
      ctx.go('vandaag');
    }
  };

  function klikAanpas(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const ind = state.homeIndeling;
    const ids = H.aanLijst(ind);
    if (b.dataset.act === 'klaar') {
      state.homeAanpassen = false;
      scrollTo(0, 0);
      return toonHome();
    }
    if (b.dataset.act === 'herstel') return bewaar(state.profiel.eten === 'ja' ? H.standaard() : H.metEten(H.standaard(), false));
    if (b.dataset.op) return bewaar(H.verplaats(ind, b.dataset.op, ids.indexOf(b.dataset.op) - 1), `[data-op="${b.dataset.op}"]:not(:disabled)`);
    if (b.dataset.neer) return bewaar(H.verplaats(ind, b.dataset.neer, ids.indexOf(b.dataset.neer) + 1), `[data-neer="${b.dataset.neer}"]:not(:disabled)`);
    if (b.dataset.maat) {
      if (H.maat(ind, b.dataset.maat) === b.dataset.naar) return;
      return bewaar(H.wisselMaat(ind, b.dataset.maat), `[data-maat="${b.dataset.maat}"][data-naar="${b.dataset.naar}"]`);
    }
    if (b.dataset.uit) return bewaar(H.zetUit(ind, b.dataset.uit));
    if (b.dataset.aan) return bewaar(H.zetAan(ind, b.dataset.aan));
  }

  /* ---------- lang drukken en slepen (pointer events, zonder library) ---------- */

  let druk = null;
  let sleep = null;

  el.onpointerdown = (e) => {
    if (!state.homeAanpassen) {
      // Lang drukken: een halve seconde stil houden op een widget opent de aanpasmodus.
      const w = e.target.closest('.widget');
      if (!w || e.button > 0) return;
      w.classList.add('drukt');
      const stop = () => {
        clearTimeout(druk?.t);
        w.classList.remove('drukt');
        druk = null;
      };
      druk = {
        x: e.clientX, y: e.clientY, stop,
        t: setTimeout(() => {
          stop();
          negeerKlikTot = Date.now() + 700; // de klik van het loslaten telt niet
          navigator.vibrate?.(15);
          openAanpas();
        }, 500),
      };
      return;
    }
    // Slepen aan het handvat. Alleen het handvat houdt scrollen tegen (touch-action: none in de css).
    const g = e.target.closest('.greep');
    const rij = g && g.closest('.aw:not(.af)');
    if (!rij) return;
    e.preventDefault();
    try {
      g.setPointerCapture(e.pointerId);
    } catch {
      /* geen echte aanwijzer */
    }
    const rijen = [...el.querySelectorAll('#aw .aw')];
    const van = rijen.indexOf(rij);
    sleep = { rij, rijen, van, naar: van, startY: e.clientY + scrollY, y: e.clientY, stap: rij.getBoundingClientRect().height + 8 };
    rij.classList.add('sleept');
    el.querySelector('.einde-scherm')?.classList.add('weg');
    const rand = () => {
      if (!sleep) return;
      // Dichtbij de boven- of onderkant scrolt de pagina mee.
      if (sleep.y < 90) scrollBy(0, -8);
      else if (sleep.y > innerHeight - 170) scrollBy(0, 8);
      tekenSleep();
      sleep.raf = requestAnimationFrame(rand);
    };
    sleep.raf = requestAnimationFrame(rand);
  };

  function tekenSleep() {
    const s = sleep;
    const dy = s.y + scrollY - s.startY;
    s.rij.style.transform = `translateY(${dy}px)`;
    s.naar = Math.max(0, Math.min(s.rijen.length - 1, s.van + Math.round(dy / s.stap)));
    s.rijen.forEach((r, i) => {
      if (r === s.rij) return;
      const schuif = s.van < s.naar && i > s.van && i <= s.naar ? -s.stap : s.van > s.naar && i < s.van && i >= s.naar ? s.stap : 0;
      r.style.transform = schuif ? `translateY(${schuif}px)` : '';
    });
  }

  el.onpointermove = (e) => {
    if (druk && Math.hypot(e.clientX - druk.x, e.clientY - druk.y) > 8) druk.stop();
    if (sleep) {
      sleep.y = e.clientY;
      tekenSleep();
    }
  };
  el.onpointerup = el.onpointercancel = () => {
    druk?.stop();
    if (!sleep) return;
    cancelAnimationFrame(sleep.raf);
    const { rij, van, naar } = sleep;
    sleep = null;
    if (van === naar) return toonAanpas();
    bewaar(H.verplaats(state.homeIndeling, rij.dataset.id, naar));
  };
  // Geen menu met "kopiëren" of een linkvoorbeeld bij lang drukken.
  el.oncontextmenu = (e) => {
    if (e.target.closest('.widget, .greep')) e.preventDefault();
  };
}
