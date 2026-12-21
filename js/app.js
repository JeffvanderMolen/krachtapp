// Start van de app en routering tussen schermen.
import * as P from './plan.js';
import * as DB from './db.js';
import * as E from './eten.js';
import { zetSprite } from './ui/icons.js';
import { vandaag } from './ui/vandaag.js';
import { home } from './ui/home.js';
import * as H from './home-indeling.js';
import { week } from './ui/week.js';
import { training } from './ui/training.js';
import { instellingen } from './ui/instellingen.js';
import { finisher } from './ui/finisher.js';
import { voortgang } from './ui/voortgang.js';
import { eten } from './ui/eten.js';
import { gerechten, gerecht } from './ui/gerechten.js';
import { weekmenu } from './ui/weekmenu.js';
import { boodschappen } from './ui/boodschappen.js';

// Toestand in het geheugen. Alles wat moet blijven, staat ook in IndexedDB (zie `opslag`).
const state = {
  data: null,
  modus: 3,
  week: [],
  weekVan: '', // maandag (jjjj-mm-dd) waarvoor `week` geldt
  gekozen: P.dagIndex(new Date()),
  blokstart: '', // maandag waarop het huidige blok begon
  sinds: '', // eerste dag dat de app gebruikt werd: eerdere dagen tellen niet als gemist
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
  looplog: [], // {id, datum, soort (rustig of lang), km, minuten, tijdstempel}
};

const main = document.getElementById('main');
const laag = document.getElementById('laag');
const ghostEl = document.getElementById('ghost');
const toastEl = document.getElementById('toast');

let toastTimer;
function toast(tekst) {
  toastEl.textContent = tekst;
  toastEl.classList.add('aan');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('aan'), 2800);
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
      if (sets.length) lb[r.oefening] = { sets };
    });
  state.logboek = lb;
}

// Datums (gepland) waarop een training is gedaan.
function maakGedaan() {
  state.gedaan = new Set(state.log.filter((r) => r.soort !== 'finisher').map((r) => r.gepland || r.datum));
  state.finishers = new Set(state.log.filter((r) => r.soort === 'finisher').map((r) => r.gepland || r.datum));
}

const opties = () => {
  const bw = P.blokWeek(state.blokstart, P.maandagVan(new Date()));
  return { licht: bw === P.LICHTE_WEEK, alternatieven: state.alternatieven, blokWeek: bw };
};

/* ---------- opslag ---------- */

const opslag = {
  async homeIndeling(indeling) {
    state.homeIndeling = indeling;
    await DB.zetInstelling(H.SLEUTEL, indeling);
  },
  async weekplan() {
    await DB.zet('weekplan', { week: state.weekVan, modus: state.modus, dagen: state.week });
  },
  async modus(m) {
    state.modus = m;
    state.week = P.standaardWeek(state.data, m);
    await DB.zetInstelling('modus', m);
    await opslag.weekplan();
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
    A.items.forEach((it) =>
      it.sets.forEach((s) => {
        if (!s.klaar) return;
        (perOefening[s.ex] ||= []).push({ kg: s.kg, herhalingen: s.herh, klaar: true });
      })
    );
    const records = Object.entries(perOefening).map(([oefening, sets], i) => ({
      id: `${vandaagIso}-${A.letter}-${oefening}-${nu}`,
      datum: vandaagIso,
      gepland: A.datum,
      training: A.letter,
      oefening,
      sets,
      tijdstempel: nu + i,
    }));
    await DB.zet('trainingslog', records);
    await DB.zetInstelling('actief', null);
    state.log.push(...records);
    state.actief = null;
    maakLogboek();
    maakGedaan();
    return records.length;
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
  },
  // Eén loop per dag: bewaren of (zonder km) weghalen.
  async loop(rec, weg = false) {
    if (weg) await DB.wis('looplog', rec.id);
    else await DB.zet('looplog', rec);
    state.looplog = state.looplog.filter((r) => r.id !== rec.id).concat(weg ? [] : [rec]);
  },
  async meting(rec) {
    const bestaand = state.lichaam.find((r) => r.datum === rec.datum) || { datum: rec.datum };
    const nieuw = { ...bestaand, ...rec };
    await DB.zet('lichaam', nieuw);
    state.lichaam = state.lichaam.filter((r) => r.datum !== rec.datum).concat(nieuw);
  },
  async nieuwBlok(alternatieven) {
    state.blokstart = P.isoDatum(P.maandagVan(new Date()));
    state.alternatieven = alternatieven;
    await DB.zet('instellingen', [
      { sleutel: 'blokstart', waarde: state.blokstart },
      { sleutel: 'alternatieven', waarde: alternatieven },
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
  },
  async gewichten(g) {
    state.gewichten = { ...P.STANDAARD_GEWICHTEN, ...g };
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

/* ---------- week ---------- */

// Nieuwe week: haal het plan op of maak het. Een gemiste training schuift door.
async function controleerWeek() {
  const nu = new Date();
  const ma = P.isoDatum(P.maandagVan(nu));
  if (state.weekVan !== ma) {
    state.weekVan = ma;
    const r = await DB.haal('weekplan', ma);
    state.week = r ? r.dagen : P.standaardWeek(state.data, state.modus);
    const oud = r && r.modus === 3 && P.isOudeStandaard(r.dagen);
    if (oud) state.week = P.standaardWeek(state.data, 3);
    if (!r || oud) await opslag.weekplan();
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
  const { week: w, verschoven } = P.schuifDoor(state.week, P.dagIndex(nu), gedaanIdx);
  if (verschoven.length) {
    state.week = w;
    await opslag.weekplan();
    const v = verschoven[0];
    toast(`Kracht ${v.letter} gemist, schuift door naar ${P.DAGNAMEN[v.naar]}`);
  }
}

/* ---------- routering ---------- */

const routes = {
  home,
  vandaag,
  week,
  training,
  instellingen,
  finisher,
  eten,
  gerechten,
  gerecht,
  weekmenu,
  boodschappen,
  voortgang,
};

let opruimen = null;
let vorigeRoute = '';
async function render() {
  if (!state.data || !state.gedaan) return; // nog aan het laden
  await controleerWeek();
  const naam = location.hash.slice(1) || 'home';
  if ((naam === 'training' && !state.actief) || (naam === 'finisher' && !state.finisher) || (naam === 'gerecht' && !state.gerechtId)) {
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
  vorigeRoute = naam;
  const scherm = routes[naam] || home;
  opruimen = scherm(main, ctx) || null;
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

function go(naam) {
  if (location.hash === '#' + naam) render();
  else location.hash = naam;
}

const ctx = { state, P, E, DB, H, render, go, toast, ghost, laag, opslag, opties, fout };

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
    ? { ...actief, geschat: true, start: actief.datum < P.isoDatum(new Date()) ? new Date(`${actief.datum}T00:00`).getTime() : Date.now() }
    : actief;
  state.finisher = fin;
  state.log = log;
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
  state.gerechten = [...state.gerechtenBasis, ...eigenGerechten.map((g) => ({ ...g, eigen: true }))];
  state.producten = E.voegSamen(state.productenBasis, eigenProducten);
  state.weekVan = '';
  maakLogboek();
  maakGedaan();
}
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
  try {
    await laadUitDatabase();
  } catch (e) {
    console.error(e);
    main.innerHTML = `<p class="laden">De opslag op dit toestel opent niet: ${String(e.message || e)}</p>`;
    return;
  }
  DB.vraagBlijvendeOpslag();
  // Stappen uit een link (zet zelf het adres terug op Home). Verder opent de app altijd op Home.
  const viaLink = await stappenUitLink();
  if (!viaLink && location.hash && location.hash !== '#home') history.replaceState(null, '', '#home');
  await render();
  registreerServiceWorker();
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
