// Start van de app en routering tussen schermen.
import * as P from './plan.js';
import * as DB from './db.js';
import * as E from './eten.js';
import { zetSprite } from './ui/icons.js';
import { vandaag } from './ui/vandaag.js';
import { home } from './ui/home.js';
import * as H from './home-indeling.js';
import * as G from './spel.js';
import { week } from './ui/week.js';
import { training } from './ui/training.js';
import * as R from './profiel.js';
import { intake } from './ui/intake.js';
import { profiel, uitleg } from './ui/profiel.js';
import { toonEten } from './ui/nav.js';
import { instellingen } from './ui/instellingen.js';
import { finisher } from './ui/finisher.js';
import { voortgang } from './ui/voortgang.js';
import { blok } from './ui/blok.js';
import { blokEind } from './voortgang.js';
import { eten } from './ui/eten.js';
import { slot, inloggen, zetWachttijd, schermVanNet } from './ui/slot.js';
import { gerechten, gerecht } from './ui/gerechten.js';
import { weekmenu } from './ui/weekmenu.js';
import { boodschappen } from './ui/boodschappen.js';

// Toestand in het geheugen. Alles wat moet blijven, staat ook in IndexedDB (zie `opslag`).
const state = {
  data: null,
  modus: 3, // de keuze 2 of 3 van voor het profiel, alleen nog voor de migratie
  profiel: null, // zie js/profiel.js
  intakeNodig: false, // eerste keer openen: eerst de intake
  gesprek: null, // intake, check-in of nalopen dat nu open staat
  voorstel: null, // nieuw profiel waarvan Profiel eerst het verschil laat zien
  instelDeel: '', // getoond onderdeel van de instellingen
  week: [],
  weekAf: [], // gemiste dagen (0 tot 6) waarvoor al gekozen is
  weekKeuzes: [], // wat er met gemiste trainingen gebeurde, voor de uitleg op Home en Week
  weekVan: '', // maandag (jjjj-mm-dd) waarvoor `week` geldt
  gekozen: P.dagIndex(new Date()),
  blokstart: '', // maandag waarop het huidige blok begon
  blokken: [], // eerdere blokken: {start, eind, alternatieven}
  blokOpen: '', // start van het blok waarvan het rapport open staat, leeg is het huidige
  blokVan: '', // het scherm waar je het rapport opende
  weekplannen: [], // alle bewaarde weken, voor het blokrapport
  sinds: '', // eerste dag dat de app gebruikt werd: eerdere dagen tellen niet als gemist
  stilstand: {}, // keuzes bij stilstand per oefening, zie opslag.stilstand
  alternatieven: false, // dit blok met de alternatieven
  gewichten: { ...P.STANDAARD_GEWICHTEN },
  videos: {}, // eigen filmpje per oefening
  log: [], // trainingslog
  lichaam: [], // metingen
  actief: null, // de training die nu loopt
  finisher: null, // de finisher die nu loopt of wordt aangeboden: {letter, gepland, variant, start}
  doorgeschoven: [], // meldingen van deze keer openen
  eten: E.metStandaard(null), // eiwitfactor, aanvulgrens en richtporties
  productenBasis: [], // data/producten.json
  producten: [], // basis plus eigen producten, op naam
  eetlog: [], // per dag en maaltijd één record met items
  etenDag: '', // gekozen dag op het scherm Eten (jjjj-mm-dd), leeg is vandaag
  gerechtenBasis: [], // data/gerechten.json
  gerechten: [], // basis plus eigen gerechten
  gerechtId: '', // het gerecht dat open staat
  gerechtFilter: null, // {labels, tekst}
  weekmenu: [], // {week (maandag), dag (0 is maandag), gerecht}
  menuWeek: '', // getoonde week op het scherm Weekmenu, leeg is deze week
  slot: '', // het slot op de gegevens: niet (kan hier niet), geen of open
  slotTaak: '', // wat het scherm Slot doet: instellen, pin, face of code
  spelAan: true, // punten, level en Ritme tonen
  spelRecords: [], // wat er in de store `spel` staat
  spel: { dagen: [], punten: 0, level: 0 }, // zie js/spel.js
  looplog: [], // {id, datum, soort (rustig of lang), km, minuten, tijdstempel}
};

const main = document.getElementById('main');
const laag = document.getElementById('laag');
const ghostEl = document.getElementById('ghost');
const toastEl = document.getElementById('toast');

let toastTimer;
let toastSinds = 0;
const toastWeg = () => {
  clearTimeout(toastTimer);
  toastEl.classList.remove('aan');
};
// Van scherm wisselen haalt de melding weg. Een melding die net bij die wissel hoort ("Schema bewaard"), blijft even staan.
const toastBijWissel = () => Date.now() - toastSinds > 400 && toastWeg();
// Op de achtergrond staan timers stil: een oude melding hoort er bij terugkeer niet meer te staan.
document.addEventListener('visibilitychange', () => document.hidden && toastWeg());
function toast(tekst) {
  toastEl.textContent = tekst;
  toastEl.classList.add('aan');
  toastSinds = Date.now();
  clearTimeout(toastTimer);
  // Kort in beeld. Een lange zin krijgt wat meer leestijd, hoogstens 4 seconden.
  toastTimer = setTimeout(toastWeg, Math.min(4000, Math.max(2000, tekst.length * 55)));
}

function ghost(tekst) {
  if (ghostEl.textContent !== tekst) ghostEl.textContent = tekst;
}

/* ---------- afgeleide gegevens ---------- */

// Laatste prestatie per oefening, alleen afgevinkte sets.
function maakLogboek() {
  const lb = {};
  [...state.log]
    .sort((a, b) => a.tijdstempel - b.tijdstempel)
    .forEach((r) => {
      const sets = r.sets.filter((s) => s.klaar).map((s) => ({ kg: s.kg, herh: s.herhalingen }));
      // Een lichtere keer na stilstand telt niet: daarna ga je verder met je oude gewicht.
      if (sets.length && !r.lichter) lb[P.logSleutel(state.data.ex[r.oefening] || { id: r.oefening }, r.plek)] = { sets };
    });
  state.logboek = lb;
}

// Datums (gepland) waarop een training is gedaan. Gedeeltelijk gedaan staat apart: datum met de letter en het aantal sets.
function maakGedaan() {
  state.gedaan = new Set(state.log.filter((r) => r.soort !== 'finisher' && !r.deel).map((r) => r.gepland || r.datum));
  state.deels = new Map();
  state.log.filter((r) => r.deel).forEach((r) => {
    const d = r.gepland || r.datum;
    if (!state.gedaan.has(d)) state.deels.set(d, { letter: r.training, sets: (state.deels.get(d)?.sets || 0) + r.sets.filter((s) => s.klaar).length });
  });
  state.finishers = new Set(state.log.filter((r) => r.soort === 'finisher').map((r) => r.gepland || r.datum));
}

const opties = () => {
  const bw = P.blokWeek(state.blokstart, P.maandagVan(new Date()));
  // Een wissel na stilstand geldt tot het einde van het blok.
  const wissels = Object.fromEntries(Object.entries(state.stilstand).filter(([, k]) => k.naar && k.blok === state.blokstart).map(([s, k]) => [s, k.naar]));
  return { licht: bw === P.LICHTE_WEEK, alternatieven: state.alternatieven, blokWeek: bw, wissels };
};

// Het schema van deze week, volgens het profiel. Een geruilde dag krijgt de plek van de nieuwe dag.
const schema = () => P.maakSchema(state.data, state.profiel, state.week, opties());
// De vorige keer van een oefening, op dezelfde spullen.
const vorige = (id, plek) => state.logboek[P.logSleutel(state.data.ex[id], plek)];

// Trainingen op rij zonder vooruitgang bij een oefening, op dezelfde spullen.
const stilstand = (id, plek) => {
  const ex = state.data.ex[id];
  const s = P.logSleutel(ex, plek);
  const log = state.log.filter((r) => r.oefening === id && P.logSleutel(ex, r.plek) === s);
  const maandag = (iso) => P.maandagVan(new Date(`${iso}T12:00`));
  return P.zonderVooruitgang(log, (r) => P.blokWeek(state.blokstart, maandag(r.datum)) === P.LICHTE_WEEK, state.stilstand[s]?.op);
};

// Alles wat van het deel Eten in het profiel afhangt: de gerechten en het menu.
function pasEtenToe() {
  const { personen, uitsluit, eten } = state.profiel;
  state.gerechten = E.voorHuishouden([...state.gerechtenBasis, ...state.gerechtenEigen], personen, uitsluit, state.eten);
  toonEten(eten === 'ja');
}

/* ---------- opslag ---------- */

const opslag = {
  // Rekent punten en level opnieuw uit de logs en bewaart alleen wat veranderde. Geeft { punten, level } die erbij kwamen.
  async spel() {
    if (!state.spelAan) return { punten: 0, level: 0 };
    const was = state.spel;
    const nu = { week: state.weekVan, dagen: state.week, af: state.weekAf, keuzes: state.weekKeuzes };
    const nieuw = G.stand({
      log: state.log, looplog: state.looplog, ex: state.data.ex, vandaag: P.isoDatum(new Date()), eerder: state.spelRecords,
      plannen: [...state.weekplannen.filter((w) => w.week !== nu.week), ...(nu.week ? [nu] : [])],
    });
    const records = G.records(nieuw);
    const { zet, wis } = G.wijzigingen(state.spelRecords, records);
    state.spel = nieuw;
    state.spelRecords = records;
    if (zet.length) await DB.zet('spel', zet);
    for (const id of wis) await DB.wis('spel', id);
    return { punten: nieuw.punten - was.punten, level: nieuw.level > was.level ? nieuw.level : 0 };
  },
  // Uitzetten laat alles staan. Bij aanzetten rekent de app de punten opnieuw uit de logs.
  async spelAan(aan) {
    await DB.zetInstelling('spel-aan', aan);
    state.spelAan = aan;
  },
  // Keuze bij stilstand: { op: tijdstempel } is weggetikt, met naar en blok is het een wissel tot het einde van het blok.
  async stilstand(sleutel, keuze) {
    if (keuze) state.stilstand = { ...state.stilstand, [sleutel]: keuze };
    else delete state.stilstand[sleutel];
    await DB.zetInstelling('stilstand', state.stilstand);
  },
  async homeIndeling(indeling) {
    state.homeIndeling = indeling;
    await DB.zetInstelling(H.SLEUTEL, indeling);
  },
  async weekplan() {
    const rec = { week: state.weekVan, modus: state.week.filter(P.isTraining).length, dagen: state.week, af: state.weekAf, keuzes: state.weekKeuzes };
    await DB.zet('weekplan', rec);
    state.weekplannen = state.weekplannen.filter((r) => r.week !== rec.week).concat({ ...rec, dagen: [...rec.dagen] });
  },
  // De week opnieuw indelen volgens het profiel. Een trainingsdag die al voorbij is, schuift door.
  async weekOpnieuw() {
    const vi = P.dagIndex(new Date());
    const vast = P.weekUitProfiel(state.profiel);
    const gedaan = gedaneDagen();
    state.week = P.weekNaWissel(state.profiel, state.week, vi, gedaan);
    state.weekAf = [];
    state.weekKeuzes = state.week
      .map((x, i) => (i >= vi && !gedaan.has(i) && P.isTraining(x) && !P.isTraining(vast[i]) ? { soort: 'nieuw', letter: x, naar: i } : null))
      .filter(Boolean);
    await opslag.weekplan();
  },
  // Nieuw profiel: geldt vanaf de volgende training. Logs blijven zoals ze zijn.
  async profiel(p) {
    const vandaag = P.isoDatum(new Date());
    const oud = state.profiel;
    const nieuw = R.normaliseer(p, state.modus, vandaag);
    await DB.zetInstelling(R.SLEUTEL, nieuw);
    if (state.intakeNodig) await DB.zetInstelling('intake-open', false);
    state.profiel = nieuw;
    if (state.intakeNodig || R.andereWeek(oud, nieuw)) await opslag.weekOpnieuw();
    if (oud.eten !== nieuw.eten) await opslag.homeIndeling(H.metEten(state.homeIndeling, nieuw.eten === 'ja'));
    state.intakeNodig = false;
    pasEtenToe();
  },
  // De lopende training (met rust) bewaren, zodat hij een herstart van de app overleeft.
  actief: (() => {
    let t;
    return () => {
      clearTimeout(t);
      t = setTimeout(() => DB.zetInstelling('actief', state.actief).catch(fout), 150);
    };
  })(),
  async training(A) {
    const nu = Date.now();
    // De dag waarop de training begon, ook als hij pas na middernacht wordt afgerond.
    const vandaagIso = P.isoDatum(new Date(A.start || nu));
    const perOefening = {};
    const rust = {}; // voor de minuten in de spellaag
    A.items.forEach((it) =>
      it.sets.forEach((s) => {
        if (!s.klaar) return;
        (perOefening[s.ex] ||= []).push({ kg: s.kg, herhalingen: s.herh, klaar: true });
        if (s.ex === it.cur) rust[s.ex] = it.doel.rust;
      })
    );
    // Minder dan de helft van de sets: gedeeltelijk. Een eerdere gedeeltelijke keer van dezelfde dag telt mee.
    const sets = A.items.flatMap((it) => it.sets);
    const deel = !P.isGedaan(sets.filter((s) => s.klaar).length + P.eerderGedeeltelijk(state.log, A.datum, A.letter), sets.length);
    const records = Object.entries(perOefening).map(([oefening, sets], i) => ({
      id: `${vandaagIso}-${A.letter}-${oefening}-${nu}`,
      datum: vandaagIso,
      gepland: A.datum,
      training: A.letter,
      plek: A.plek || 'werk',
      oefening,
      sets,
      licht: !!A.licht,
      ...(rust[oefening] ? { rust: rust[oefening] } : {}),
      ...(A.items.some((it) => it.lichter === oefening) ? { lichter: true } : {}),
      ...(deel ? { deel: true } : {}),
      tijdstempel: nu + i,
    }));
    await DB.zet('trainingslog', records);
    await DB.zetInstelling('actief', null);
    state.log.push(...records);
    state.actief = null;
    maakLogboek();
    maakGedaan();
    return { deel, erbij: await spelErbij() };
  },
  async finisher() {
    await DB.zetInstelling('finisher', state.finisher);
  },
  // Finisher afgevinkt: één regel in het trainingslog, zodat hij in de backup en het weekoverzicht zit.
  async finisherKlaar(F) {
    const nu = Date.now();
    const rec = {
      id: `${P.isoDatum(new Date())}-finisher-${nu}`,
      datum: P.isoDatum(new Date()),
      gepland: F.gepland,
      training: F.letter,
      oefening: F.variant,
      plek: F.plek || 'werk',
      soort: 'finisher',
      rondes: P.FINISHER.rondes,
      sets: [],
      tijdstempel: nu,
    };
    await DB.zet('trainingslog', rec);
    await DB.zetInstelling('finisher', null);
    state.log.push(rec);
    state.finisher = null;
    maakGedaan();
    return spelErbij();
  },
  // Eén loop per dag: bewaren of (zonder km) weghalen.
  async loop(rec, weg = false) {
    if (weg) await DB.wis('looplog', rec.id);
    else await DB.zet('looplog', rec);
    state.looplog = state.looplog.filter((r) => r.id !== rec.id).concat(weg ? [] : [rec]);
    return spelErbij();
  },
  async meting(rec) {
    const bestaand = state.lichaam.find((r) => r.datum === rec.datum) || { datum: rec.datum };
    const nieuw = { ...bestaand, ...rec };
    await DB.zet('lichaam', nieuw);
    state.lichaam = state.lichaam.filter((r) => r.datum !== rec.datum).concat(nieuw);
  },
  async nieuwBlok(alternatieven) {
    const start = P.isoDatum(P.maandagVan(new Date()));
    // Het oude blok bewaren voor het rapport. Twee keer in dezelfde week beginnen is één blok.
    if (state.blokstart < start) {
      const oud = { start: state.blokstart, eind: blokEind(state.blokstart, start), alternatieven: state.alternatieven };
      state.blokken = [...state.blokken.filter((b) => b.start !== oud.start), oud];
    }
    state.blokstart = start;
    state.blokOpen = '';
    state.alternatieven = alternatieven;
    // Een nieuw blok begint zonder wissels. De keuzes zelf blijven, zodat het tellen niet terugspringt.
    state.stilstand = Object.fromEntries(Object.entries(state.stilstand).map(([s, k]) => [s, { op: k.op }]));
    await DB.zet('instellingen', [
      { sleutel: 'blokstart', waarde: state.blokstart },
      { sleutel: 'alternatieven', waarde: alternatieven },
      { sleutel: 'stilstand', waarde: state.stilstand },
      { sleutel: 'blokken', waarde: state.blokken },
    ]);
  },
  // Eén maaltijd van één dag bewaren. Zonder items verdwijnt het record.
  async maaltijd(rec) {
    const i = state.eetlog.findIndex((r) => r.id === rec.id);
    if (rec.items.length) {
      rec.eiwit = E.totaal(rec.items);
      await DB.zet('eetlog', rec);
      if (i >= 0) state.eetlog[i] = rec;
      else state.eetlog.push(rec);
    } else {
      await DB.wis('eetlog', rec.id);
      if (i >= 0) state.eetlog.splice(i, 1);
    }
  },
  async product(prod) {
    const { eigen, ...p } = prod;
    await DB.zet('producten', p);
    state.producten = E.voegSamen(state.productenBasis, await DB.alle('producten'));
  },
  // Eén avond van het weekmenu zetten of leegmaken.
  async menu(week, dag, gerechtId) {
    state.weekmenu = state.weekmenu.filter((r) => !(r.week === week && r.dag === dag));
    if (gerechtId) {
      const rec = { week, dag, gerecht: gerechtId };
      await DB.zet('weekmenu', rec);
      state.weekmenu.push(rec);
    } else {
      await DB.wis('weekmenu', [week, dag]);
    }
  },
  async eten(e) {
    state.eten = E.metStandaard(e);
    await DB.zetInstelling('eten', state.eten);
    pasEtenToe();
  },
  async gewichten(g) {
    state.gewichten = { ...P.STANDAARD_GEWICHTEN, ...state.gewichten, ...g };
    P.stelGewichtenIn(state.gewichten);
    await DB.zetInstelling('gewichten', state.gewichten);
  },
  async video(id, url) {
    if (url) state.videos[id] = url;
    else delete state.videos[id];
    state.data.ex[id].videoUrl = url || '';
    await DB.zetInstelling('videos', state.videos);
  },
};

function fout(e) {
  console.error(e);
  toast('Opslaan lukte niet. Probeer het nog eens.');
}

// Je log is op dit punt al bewaard: gaat er iets mis met de punten, dan hoort daar geen foutmelding bij.
const spelErbij = () => opslag.spel().catch((e) => (console.error(e), { punten: 0, level: 0 }));

/* ---------- week ---------- */

// Dagen van deze week (0 tot 6) waarop een training of loop gedaan is, of nu loopt.
function gedaneDagen() {
  const ma = P.maandagVan(new Date());
  return new Set(
    state.week.map((x, i) => i).filter((i) => {
      const iso = P.isoDatum(P.plusDagen(ma, i));
      return state.gedaan.has(iso) || state.actief?.datum === iso || (P.isLoop(state.week[i]) && !!P.loopVan(state.looplog, iso));
    })
  );
}

// Nieuwe week: haal het plan op of maak het. Een gemiste training schuift door, ruilt of vervalt (zie P.schuifDoor).
async function controleerWeek() {
  const nu = new Date();
  const ma = P.isoDatum(P.maandagVan(nu));
  if (state.weekVan !== ma) {
    state.weekVan = ma;
    const r = await DB.haal('weekplan', ma);
    state.week = r ? r.dagen : P.weekUitProfiel(state.profiel);
    state.weekAf = r?.af || [];
    state.weekKeuzes = r?.keuzes || [];
    if (!r) await opslag.weekplan();
    state.gekozen = P.dagIndex(nu);
  }
  const maandag = P.maandagVan(nu);
  const gedaanIdx = new Set(state.week.map((_, i) => i).filter((i) => state.gedaan.has(P.isoDatum(P.plusDagen(maandag, i)))));
  // Dagen van voor het eerste gebruik tellen niet als gemist.
  state.week.forEach((_, i) => {
    if (P.isoDatum(P.plusDagen(maandag, i)) < state.sinds) gedaanIdx.add(i);
  });
  // Een lopende training telt als niet gemist.
  if (state.actief) {
    const i = Math.round((new Date(state.actief.datum) - new Date(ma)) / 86400000);
    if (i >= 0 && i < 7) gedaanIdx.add(i);
  }
  const { week: w, keuzes, af } = P.schuifDoor(state.week, P.dagIndex(nu), gedaanIdx, state.weekAf, P.isTraining(P.weekUitProfiel(state.profiel)[0]));
  if (keuzes.length) {
    keuzes.forEach((k) => { if (state.deels.get(P.isoDatum(P.plusDagen(maandag, k.van)))?.letter === k.letter) k.deel = true; });
    state.week = w;
    state.weekAf = af;
    state.weekKeuzes = keuzes;
    await opslag.weekplan();
    toast(P.keuzeTekst(keuzes[0]));
  }
}

/* ---------- routering ---------- */

const routes = {
  home,
  vandaag,
  week,
  training,
  instellingen,
  profiel,
  uitleg,
  intake,
  finisher,
  eten,
  gerechten,
  gerecht,
  weekmenu,
  boodschappen,
  voortgang,
  blok,
  slot,
};

const ETEN_SCHERMEN = ['eten', 'gerechten', 'gerecht', 'weekmenu', 'boodschappen'];
let opruimen = null;
let vorigeRoute = '';
async function render() {
  if (!state.data || !state.gedaan) return; // nog aan het laden
  await controleerWeek();
  // Ook bij een nieuwe dag of een andere week: een rustdag telt zodra hij er is. Lukt het niet, dan werkt de app gewoon door.
  await spelErbij();
  const naam = location.hash.slice(1) || 'home';
  if ((naam === 'training' && !state.actief) || (naam === 'finisher' && !state.finisher) || (naam === 'gerecht' && !state.gerechtId) || (naam === 'slot' && !state.slotTaak)) {
    location.replace('#home');
    return;
  }
  // Eerste keer: eerst de intake. Alleen een backup terugzetten kan ook.
  if (state.intakeNodig && naam !== 'intake' && !(naam === 'instellingen' && state.instelDeel === 'backup')) {
    location.replace('#intake');
    return;
  }
  if (state.profiel.eten !== 'ja' && ETEN_SCHERMEN.includes(naam)) {
    location.replace('#home');
    return;
  }
  if (opruimen) opruimen();
  opruimen = null;
  laag.innerHTML = '';
  laag.onclick = null;
  main.onclick = main.onkeydown = main.onchange = main.onsubmit = null;
  main.onpointerdown = main.onpointermove = main.onpointerup = main.onpointercancel = main.oncontextmenu = null;
  if (naam !== 'home') state.homeAanpassen = false;
  // Opnieuw tekenen op hetzelfde scherm: geen intro-animatie.
  main.classList.toggle('zelfde', naam === vorigeRoute);
  if (naam !== vorigeRoute) toastBijWissel();
  document.body.dataset.scherm = naam; // de melding "Nieuwe versie klaar" staat alleen op Home
  vorigeRoute = naam;
  const scherm = routes[naam] || home;
  opruimen = scherm(main, ctx) || null;
  meetZweef();
  // De navigatie binnen Eten scrolt op een smal scherm: zet de actieve knop in beeld, zonder de pagina te verschuiven.
  // Rijen die opzij scrollen (navigatie in Eten, filters): zet de actieve knop in beeld, zonder de pagina te verschuiven.
  for (const [rij, sel] of [['.sub', '[aria-current=page]'], ['.filters', '[aria-pressed=true]']]) {
    const r0 = main.querySelector(rij);
    const knop = r0?.querySelector(sel);
    if (!knop) continue;
    const r = knop.getBoundingClientRect(), s = r0.getBoundingClientRect();
    if (r.left < s.left || r.right > s.right) r0.scrollLeft += r.left - s.left - (s.width - r.width) / 2;
  }
}

// Onderaan elke pagina genoeg ruimte voor wat er zweeft (menu en knoppen), ook met grote tekst.
const meetZweef = () => {
  const sub = main.querySelector('.sub');
  sub?.classList.toggle('past-niet', sub.scrollWidth > sub.clientWidth + 1);
  const z = main.querySelector('.zweef');
  main.style.setProperty('--zweef', `${z ? Math.ceil(z.getBoundingClientRect().height) : 0}px`);
};
addEventListener('resize', meetZweef);
new MutationObserver(meetZweef).observe(main, { childList: true });

function go(naam) {
  if (location.hash === '#' + naam) render();
  else location.hash = naam;
}

const ctx = { state, P, E, R, DB, H, G, schema, vorige, stilstand, render, go, toast, ghost, laag, opslag, opties, fout };

/* ---------- stappen via een link ---------- */

// #stappen=8412 bewaart de stappen van vandaag; met &datum=2026-12-21 die van een andere dag.
async function stappenUitLink() {
  const m = /^#stappen=([^&]*)(?:&datum=(\d{4}-\d{2}-\d{2}))?$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', '#home');
  const vandaag = P.isoDatum(new Date());
  const datum = m[2] || vandaag;
  const n = P.leesStappen(m[1]);
  if (n == null || n > 100000 || datum > vandaag) {
    toast('De stappen in de link kloppen niet');
    return true;
  }
  try {
    await opslag.meting({ datum, stappen: n });
    const dag = datum === vandaag ? 'vandaag' : datumVanIso(datum).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
    toast(`${n.toLocaleString('nl-NL')} stappen bewaard voor ${dag}`);
  } catch (err) {
    fout(err);
  }
  return true;
}
const datumVanIso = (iso) => {
  const [j, mnd, d] = iso.split('-').map(Number);
  return new Date(j, mnd - 1, d);
};

addEventListener('hashchange', async () => {
  if (location.hash.startsWith('#stappen=')) await stappenUitLink();
  render();
  scrollTo(0, 0);
});

// Komt de app terug uit de achtergrond op een nieuwe dag, teken dan opnieuw.
let laatsteDag = P.isoDatum(new Date());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const nu = P.isoDatum(new Date());
  if (nu !== laatsteDag && location.hash !== '#training' && location.hash !== '#finisher') {
    laatsteDag = nu;
    state.gekozen = P.dagIndex(new Date());
    render();
  }
});

/* ---------- laden ---------- */

export async function laadUitDatabase() {
  const [sinds, modus, blokstart, alternatieven, gewichten, videos, actief, fin, log, lichaam, etenInst, eigenProducten, eetlog, eigenGerechten, menu, lopen] = await Promise.all([
    DB.instelling('sinds', ''),
    DB.instelling('modus', 3),
    DB.instelling('blokstart', ''),
    DB.instelling('alternatieven', false),
    DB.instelling('gewichten', P.STANDAARD_GEWICHTEN),
    DB.instelling('videos', {}),
    DB.instelling('actief', null),
    DB.instelling('finisher', null),
    DB.alle('trainingslog'),
    DB.alle('lichaam'),
    DB.instelling('eten', null),
    DB.alle('producten'),
    DB.alle('eetlog'),
    DB.alle('gerechten'),
    DB.alle('weekmenu'),
    DB.alle('looplog'),
  ]);
  state.sinds = sinds;
  // Migratie naar een profiel. Wie de app al gebruikte, krijgt een profiel dat precies het oude schema geeft.
  // Alleen een lege app begint met de intake.
  const vandaag = P.isoDatum(new Date());
  const bewaard = await DB.instelling(R.SLEUTEL, null);
  const leegBegin = !log.length && !lichaam.length && !eetlog.length && !lopen.length;
  state.intakeNodig = !bewaard && leegBegin && (!sinds || (await DB.instelling('intake-open', false)));
  state.profiel = R.normaliseer(bewaard, modus === 2 ? 2 : 3, vandaag);
  if (state.intakeNodig) await DB.zetInstelling('intake-open', true);
  else if (!bewaard || bewaard.versie !== R.VERSIE) await DB.zetInstelling(R.SLEUTEL, state.profiel);
  if (!state.sinds) {
    state.sinds = P.isoDatum(new Date());
    await DB.zetInstelling('sinds', state.sinds);
  }
  state.modus = modus === 2 ? 2 : 3;
  state.blokstart = blokstart;
  if (!state.blokstart) {
    state.blokstart = P.isoDatum(P.maandagVan(new Date()));
    await DB.zetInstelling('blokstart', state.blokstart);
  }
  state.alternatieven = !!alternatieven;
  state.gewichten = { ...P.STANDAARD_GEWICHTEN, ...gewichten };
  P.stelGewichtenIn(state.gewichten);
  state.videos = videos || {};
  state.data.oefeningen.forEach((x) => (x.videoUrl = state.videos[x.id] || x.videoUrl || ''));
  // Oudere bewaarde trainingen hebben geen starttijd: van een eerdere dag telt het begin van die dag, anders nu.
  state.actief = actief && !actief.start
    ? { ...actief, start: actief.datum < P.isoDatum(new Date()) ? new Date(`${actief.datum}T00:00`).getTime() : Date.now() }
    : actief;
  state.finisher = fin;
  state.log = log;
  state.blokken = (await DB.instelling('blokken', null)) || [];
  state.weekplannen = await DB.alle('weekplan');
  state.stilstand = (await DB.instelling('stilstand', null)) || {};
  state.spelAan = (await DB.instelling('spel-aan', true)) !== false;
  state.spelRecords = await DB.alle('spel');
  state.spel = { dagen: [], punten: 0, level: state.spelRecords.find((r) => r.id === 'level')?.level || 0 };
  state.lichaam = lichaam;
  state.eten = E.metStandaard(etenInst);
  state.eetlog = eetlog;
  state.weekmenu = menu;
  state.looplog = lopen;
  // Indeling van Home. Migratie: een lege, kapotte of oudere indeling wordt geldig gemaakt en teruggeschreven.
  const indeling = await DB.instelling(H.SLEUTEL, null);
  state.homeIndeling = H.normaliseer(indeling);
  state.laatsteBackup = await DB.instelling('laatsteBackup', '');
  if (!indeling || indeling.versie !== H.VERSIE) await DB.zetInstelling(H.SLEUTEL, state.homeIndeling);
  state.gerechtenEigen = eigenGerechten.map((g) => ({ ...g, eigen: true }));
  state.producten = E.voegSamen(state.productenBasis, eigenProducten);
  state.weekVan = '';
  state.gesprek = state.voorstel = null;
  pasEtenToe();
  maakLogboek();
  maakGedaan();
}
// Vanaf nu vergrendelt de app na de ingestelde tijd op de achtergrond.
ctx.bewaking = async () => zetWachttijd((await DB.slotInfo()).minuten);
ctx.herlaad = async () => {
  await laadUitDatabase();
  await render();
};

async function start() {
  zetSprite();
  try {
    const r = await fetch('data/oefeningen.json');
    if (!r.ok) throw new Error(r.status);
    state.data = await r.json();
    state.data.ex = Object.fromEntries(state.data.oefeningen.map((x) => [x.id, x]));
    // Producten voor eten: lukt dit niet, dan werkt trainen gewoon door.
    try {
      const rp = await fetch('data/producten.json');
      if (rp.ok) state.productenBasis = (await rp.json()).producten;
      const rg = await fetch('data/gerechten.json');
      if (rg.ok) state.gerechtenBasis = (await rg.json()).gerechten;
    } catch {
      /* geen productenlijst */
    }
  } catch (e) {
    main.innerHTML = '<p class="laden">De oefeningen konden niet laden. Vernieuw de pagina.</p>';
    return;
  }
  registreerServiceWorker(); // al voor het slot, zodat een update altijd binnenkomt
  let beschadigd = 0;
  try {
    localStorage.removeItem('krachtapp-proef-faceid'); // van de proef in versie 31
    state.slot = DB.kanSlot() ? await DB.slotStand() : 'niet';
    if (state.slot === 'dicht') {
      document.body.dataset.scherm = 'inlog';
      ({ beschadigd } = await inloggen(main));
      state.slot = 'open';
      await ctx.bewaking();
    }
    await laadUitDatabase();
  } catch (e) {
    console.error(e);
    main.innerHTML = `<p class="laden">De opslag op dit toestel opent niet: ${String(e.message || e)}</p>`;
    return;
  }
  DB.vraagBlijvendeOpslag();
  // Stappen uit een link (zet zelf het adres terug op Home). Verder opent de app altijd op Home.
  const viaLink = await stappenUitLink();
  // Na automatisch vergrendelen gaat de app verder op het scherm van net, bijvoorbeeld een lopende training.
  const net = schermVanNet();
  if (!viaLink && (net || (location.hash && location.hash !== '#home'))) history.replaceState(null, '', `#${net || 'home'}`);
  // Eén keer na de update: het slot aanbieden aan wie al gegevens heeft. Niet tijdens een training.
  if (state.slot === 'geen' && !viaLink && !state.intakeNodig && !state.actief && !state.finisher && (state.log.length || state.lichaam.length) && !(await DB.instelling('slot-later', ''))) {
    state.slotTaak = 'instellen';
    history.replaceState(null, '', '#slot');
  }
  await render();
  if (beschadigd) toast(`${beschadigd} ${beschadigd === 1 ? 'onderdeel is' : 'onderdelen zijn'} beschadigd en niet te lezen. Je laatste backup heeft ze misschien nog.`);
}

/* ---------- offline en updates ---------- */

// De service worker bewaart de app-bestanden op het toestel. Staat er een nieuwe versie klaar,
// dan verschijnt een melding. Pas na "Vernieuwen" neemt de nieuwe versie het over.
function registreerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const melding = document.getElementById('update');
  let wachtend = null;
  const toon = (sw) => {
    wachtend = sw;
    melding.hidden = false;
    requestAnimationFrame(() => melding.classList.add('aan'));
  };
  document.getElementById('vernieuw').onclick = () => {
    if (!wachtend) return location.reload();
    melding.querySelector('span').textContent = 'Bijwerken…';
    wachtend.postMessage('activeer');
  };
  let herladen = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (herladen) return;
    herladen = true;
    location.reload();
  });
  navigator.serviceWorker
    .register('sw.js')
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) toon(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nieuw = reg.installing;
        nieuw?.addEventListener('statechange', () => {
          // Alleen een melding als er al een versie draaide (niet bij de eerste installatie).
          if (nieuw.state === 'installed' && navigator.serviceWorker.controller) toon(nieuw);
        });
      });
      // Bij terugkeer in de app even kijken of er iets nieuws is.
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    })
    .catch((e) => console.warn('Service worker niet geregistreerd', e));
}

start();
