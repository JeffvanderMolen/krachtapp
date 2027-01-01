// Scherm Home: een lijst van widgets die Jeffrey zelf indeelt (lang drukken of via Profiel).
// Open taken staan in de widget waar ze bij horen; wat nergens past komt in de widget Nog te doen.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { meetBlad, loopBlad } from './vandaag.js';
import { beginGesprek } from './intake.js';
import { nieuweTraining, nieuweFinisher, openTrainingKaart, openTrainingActie, openSets, openKnoppen, teLangOpen } from './training.js';
import { openBlad } from './blad.js';
import { dagBlad } from './dag.js';
import * as V from '../voortgang.js';

const nl = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');
const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};
const hoofd = (t) => t.replace(/^./, (c) => c.toUpperCase());

const een = (n) => n.toFixed(1).replace('.', ','); // Ritme altijd met één cijfer achter de komma

/* ---------- onderdelen ---------- */

// Groot is een regel zonder kaart, klein een kaart van de halve breedte.
// open: het begin van de tag ('a href="#eten"' of 'button data-...'). Zonder open is het een regel met een eigen knop.
const regel = (naam, waarde, open) =>
  open ? `<${open} class="regel press"><span>${naam}</span>${waarde}${icon('verder')}</${open.split(' ')[0]}>` : `<div class="regel"><span>${naam}</span>${waarde}</div>`;

const tailleChip = (reeks) => {
  const eerste = reeks[0], verschil = reeks.at(-1).taille - eerste.taille;
  const start = datumVan(eerste.datum).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
  return reeks.length < 2
    ? '<span class="chip">eerste meting</span>'
    : `<span class="chip${verschil > 0 ? ' slecht' : ''}">${verschil < 0 ? '−' : verschil > 0 ? '+' : '±'}${nl(Math.abs(verschil))}\u00A0cm sinds ${start}</span>`;
};

function tailleRegel(ctx, taak) {
  const reeks = ctx.P.tailleReeks(ctx.state.lichaam);
  const meet = `<button class="knop vol klein press" data-meet="taille">${taak?.dag === 'maandag' ? 'Meet vandaag' : 'Meet nu'}</button>`;
  if (!reeks.length) return regel('Taille', meet);
  const getal = `<b class="d">${nl(reeks.at(-1).taille)}<small>cm</small></b>`;
  return taak ? regel('Taille', getal + meet) : regel('Taille', tailleChip(reeks) + getal, 'a href="#voortgang" data-naar-taille');
}

// Taille als kleine kaart. Een open meting staat als knop in de kaart.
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
  const laatste = reeks.at(-1);
  return `<section class="kaart h-taille" aria-label="Taille">
    <button class="h-links press" data-meet="taille" aria-label="Taille ${nl(laatste.taille)} centimeter. Tik om te meten">
      <h2>Taille</h2><b class="d n">${nl(laatste.taille)}<small>cm</small></b>${tailleChip(reeks)}
    </button>
    ${knop ? `<div class="h-rechts">${knop}</div>` : ''}
  </section>`;
}

// Wat er vandaag speelt, voor het midden van de ring: { kop, titel, sub, knop: [actie, tekst], af }.
function vandaagKern(ctx, nu) {
  const { state, P } = ctx;
  const vi = P.dagIndex(nu);
  const iso = P.isoDatum(nu);
  const item = state.week[vi];
  if (state.finisher?.start) return { titel: 'Finisher', sub: 'loopt nog', knop: ['verder-fin', 'Verder'] };
  // Een vergeten training heeft een eigen kaart bovenaan: hier dan geen tweede knop.
  const vergeten = teLangOpen(state.actief);
  if (state.actief && !vergeten) return { titel: `Kracht ${state.actief.letter}`, sub: 'training loopt', knop: ['verder', 'Verder'] };
  if (P.isTraining(item)) {
    const t = ctx.schema().dagen[vi];
    const titel = `Kracht ${item}`;
    if (state.gedaan.has(iso)) {
      const finisher = t.finisher && !state.finishers.has(iso) && !vergeten;
      return { titel, af: true, sub: finisher ? 'finisher staat nog open' : state.finishers.has(iso) ? 'gedaan, met finisher' : 'gedaan', knop: finisher && ['finisher', 'Finisher'] };
    }
    if (vergeten) return { titel, sub: 'na je open training' };
    const plek = state.profiel.plekken.length > 1 ? `${ctx.R.PLEK[t.plek][0]}, ` : '';
    return { titel, sub: state.deels.has(iso) ? 'gedeeltelijk gedaan' : `${plek}${t.lijst.length} oefeningen, ±\u00A0${t.kracht}\u00A0min`, knop: ['start', 'Start'] };
  }
  const loop = P.loopVan(state.looplog, iso);
  if (loop) return { titel: P.isLoop(item) ? P.label(item) : 'Loop', af: true, sub: `${nl(loop.km, 2)}\u00A0km gelopen` };
  if (P.isLoop(item)) return { titel: P.label(item), sub: 'rustig, je kunt praten', knop: ['loop', 'Invullen'] };
  const punten = state.spelAan && state.spel.dagen.find((d) => d.datum === iso)?.delen.find((d) => d.soort === 'rust')?.punten;
  return { titel: 'Rust', sub: punten ? `${punten} punten erbij` : '8.000 tot 10.000 stappen' };
}

// Een deel van de ring, maandag bovenaan en met de klok mee. De dikke rand met ronde hoeken maakt hem af.
function ringDeel(i) {
  const R = 151, r = 103, gat = 0.062, per = (2 * Math.PI) / 7;
  const a = i * per - Math.PI / 2 - per / 2 + gat, b = a + per - 2 * gat, k = (gat * R) / r - gat;
  const p = (s, h) => `${(160 + s * Math.cos(h)).toFixed(1)} ${(160 + s * Math.sin(h)).toFixed(1)}`;
  return `M${p(R, a)}A${R} ${R} 0 0 1 ${p(R, b)}L${p(r, b - k)}A${r} ${r} 0 0 0 ${p(r, a + k)}Z`;
}

// De week als ring, met vandaag in het midden. Gedaan is vol, een rustdag die er al is half. Een gemiste dag blijft open,
// zonder kleur of waarschuwing: de app straft nooit.
function weekRing(ctx, nu) {
  const { state, P, G } = ctx;
  const ma = P.maandagVan(nu);
  const vi = P.dagIndex(nu);
  const waarsch = new Set(P.waarschuwingen(state.week).map((w) => w.dag));
  const gemist = G.gemisteDagen({ af: state.weekAf, keuzes: state.weekKeuzes });
  const delen = state.week.map((x, i) => {
    const iso = P.isoDatum(P.plusDagen(ma, i));
    const loop = P.loopVan(state.looplog, iso);
    const klaar = P.isTraining(x) ? state.gedaan.has(iso) : !!loop || state.gedaan.has(iso);
    const deels = !klaar && state.deels.has(iso);
    // Een gemiste dag die is doorgeschoven staat als rust in de week, maar was geen rustdag.
    const gerust = !klaar && !deels && x === 'rust' && i <= vi && iso >= state.sinds && !gemist.has(i);
    const letter = P.isTraining(x) ? x : P.isLoop(x) || loop ? 'L' : '–';
    const h = (i * 2 * Math.PI) / 7 - Math.PI / 2, mx = (160 + 127 * Math.cos(h)).toFixed(1), my = 160 + 127 * Math.sin(h);
    const nuCls = i === vi ? ' nu' : '';
    const stand = klaar ? ', gedaan' : deels ? ', gedeeltelijk gedaan' : gerust ? ', gerust' : '';
    return [i === vi, `<g class="${klaar ? 'klaar' : deels || gerust ? 'gerust' : ''}${nuCls}" role="button" tabindex="0" data-dag="${i}" aria-label="${P.DAGNAMEN[i]}: ${P.label(x)}${stand}${i === vi ? ', vandaag' : ''}${waarsch.has(i) ? ', let op: direct na een zware training' : ''}">
      ${i === vi ? `<path class="rand" d="${ringDeel(i)}"/>` : ''}<path d="${ringDeel(i)}"/><text x="${mx}" y="${(my + 4).toFixed(1)}">${letter}</text><text class="dg" x="${mx}" y="${(my + 20).toFixed(1)}">${P.DAGEN[i]}</text>${waarsch.has(i) && !klaar ? `<circle class="let-op" cx="${(+mx + 16).toFixed(1)}" cy="${(my - 16).toFixed(1)}" r="5"/>` : ''}</g>`];
  }).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(''); // vandaag als laatste, zodat de rand bovenop ligt
  const k = vandaagKern(ctx, nu);
  const ritme = state.spelAan ? G.ritme(state.log, state.looplog, P.isoDatum(nu)) : null;
  const plan = P.weekUitProfiel(state.profiel).filter((x) => x !== 'rust').length;
  // Na 28 dagen zonder training staat er geen nul, alleen je level.
  return `<div class="wring"><svg class="r" viewBox="0 0 320 320" role="group" aria-label="Deze week">${delen}</svg>
      <div class="wkern"><a class="press" href="#vandaag" aria-label="Vandaag: ${esc(k.titel)}, ${esc(k.sub)}">${k.af ? icon('check').replace('class="i"', 'class="i vinkje"') : '<small>Vandaag</small>'}<b class="d">${esc(k.titel)}</b><small class="sub">${esc(k.sub)}</small></a>${k.knop ? `<button class="knop vol press" data-act="${k.knop[0]}">${k.knop[1]}</button>` : ''}</div></div>
    ${ritme == null ? '' : `<a class="wstand press" href="#voortgang" aria-label="${ritme ? `Ritme ${een(ritme)} van ${plan}, level` : 'Level'} ${state.spel.level}. Naar Voortgang">${ritme ? `Ritme <b>${een(ritme)}</b> van ${plan}<i></i>` : ''}Level <b>${state.spel.level}</b>${icon('verder')}</a>`}
    ${state.weekKeuzes.map((x) => `<p class="h-melding">${icon('let')}<span>${esc(P.keuzeTekst(x))}</span></p>`).join('')}`;
}

// Eiwit vandaag als kleine ring.
function eiwitWidget(ctx, nu, klein) {
  const { state, P, E } = ctx;
  const w = E.laatsteGewicht(state.lichaam);
  const doel = w && E.eiwitDoel(w.kg, state.eten.eiwitfactor);
  const eiwit = E.eiwitOpDag(state.eetlog, P.isoDatum(nu));
  if (!klein) return regel('Eiwit', `<b>${nl(eiwit, 0)}${doel ? ` van ${doel}` : ''}\u00A0g</b>`, 'a href="#eten"');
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
function avondWidget(ctx, nu, klein) {
  const { state, P, E } = ctx;
  const id = E.menuVan(state.weekmenu, P.isoDatum(P.maandagVan(nu)))[P.dagIndex(nu)];
  const g = id && state.gerechten.find((x) => x.id === id);
  if (!klein) return regel('Avondeten', g ? `<b>${esc(g.naam)}</b>` : '<b class="leeg">Nog niet gekozen</b>', g ? `button data-gerecht="${esc(g.id)}"` : 'a href="#weekmenu"');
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

function gewichtWidget(ctx, nu, taak, klein) {
  const { state, P } = ctx;
  const gem = P.gemiddeldGewicht(state.lichaam, P.maandagVan(nu));
  const wegen = '<button class="knop vol klein press" data-meet="gewicht">Wegen</button>';
  if (!klein) return taak ? regel('Gewicht', wegen) : regel('Gewicht, gemiddeld', `<b>${gem ? `${nl(gem.kg)}\u00A0kg` : 'nog niet gewogen'}</b>`, 'button data-meet="gewicht"');
  return `<div class="kaart w-rij"><span class="wat"><small>Gewicht, weekgemiddelde</small><b>${gem ? `${gem.aantal} van 3 deze week` : 'mik op 3 keer per week'}</b></span>
    ${taak ? wegen : `<em class="d">${gem ? nl(gem.kg) : '–'}<small>kg</small></em>`}</div>`;
}

function stappenWidget(ctx, nu, klein) {
  const { state, P } = ctx;
  const rec = state.lichaam.find((r) => r.datum === P.isoDatum(nu) && r.stappen != null);
  if (!klein) return regel('Stappen vandaag', `<b>${rec ? rec.stappen.toLocaleString('nl-NL') : 'invullen'}</b>`, 'button data-meet="stappen"');
  return `<div class="kaart w-rij"><span class="wat"><small>Stappen vandaag</small><b>doel 8.000 tot 10.000</b></span>
    ${!rec ? `<button class="knop vol klein press" data-meet="stappen">Invullen</button>` : `<em class="d">${rec.stappen.toLocaleString('nl-NL')}</em>`}</div>`;
}

function hardlopenWidget(ctx, nu, taak, klein) {
  const { state, P } = ctx;
  const ma = P.maandagVan(nu);
  const km = V.kmPerWeek(state.looplog, [P.isoDatum(ma)])[0]?.waarde || 0;
  const gepland = state.week.filter(P.isLoop).length;
  const gedaan = state.week.map((_, i) => P.isoDatum(P.plusDagen(ma, i))).filter((d) => P.loopVan(state.looplog, d)).length;
  if (!klein) return taak ? regel('Hardlopen', '<button class="knop vol klein press" data-loop>Invullen</button>') : regel('Hardlopen', `<b>${gedaan} van ${gepland}, ${nl(km)}\u00A0km</b>`, 'a href="#voortgang"');
  return `<div class="kaart w-rij"><span class="wat"><small>Hardlopen deze week</small><b>${gedaan} van ${gepland} ${gepland === 1 ? 'loop' : 'lopen'}</b></span>
    ${taak ? '<button class="knop vol klein press" data-loop>Invullen</button>' : `<em class="d">${nl(km)}<small>km</small></em>`}</div>`;
}

// Wat nergens anders bij past: [attribuut, tekst].
const TAAK = {
  taille: ['data-meet="taille"', 'Taille meten'],
  loop: ['data-loop', 'Loop invullen'],
  gewicht: ['data-open="gewicht"', 'Wegen'],
  profiel: ['data-gesprek="nakijken"', 'Profiel nalopen'],
  checkin: ['data-gesprek="checkin"', 'Check-in, 3 vragen'],
  blok: ['data-rapport', 'Blokrapport'],
  slot: ['data-slot', 'Slot instellen'],
  backup: ['data-backup', 'Backup maken'],
  stappen: ['data-open="stappen"', 'Stappen gisteren'],
};
const taakTekst = (ctx, o) => (o.soort === 'loop' ? `Loop van ${ctx.P.DAGNAMEN[ctx.P.dagIndex(datumVan(o.datum))]}` : TAAK[o.soort][1]);
// Eén regel. Bij meer dan één ding opent hij een blad met de hele lijst. Leeg: dan verschijnt de widget niet.
function takenWidget(ctx, taken) {
  if (!taken.length) return '';
  const meer = taken.length - 1;
  return regel('Nog te doen', `<b>${taakTekst(ctx, taken[0])}${meer ? ` <small>en ${meer} meer</small>` : ''}</b>`, `button ${meer ? 'data-taken' : TAAK[taken[0].soort][0]}`);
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
  // De stappenwidget is voor vandaag. De vraag om gisteren staat altijd in Nog te doen.
  // Wat nergens anders bij past, bij de indeling van dit moment.
  const restVoor = (aan) => {
    const rest = [];
    // De eerste keer staan taille en wegen in de startlijst.
    if (tailleTaak && heeftMeting(state, 'taille') && (eersteKeer || !aan.has('taille'))) rest.push(tailleTaak);
    if (loopTaak && !aan.has('hardlopen')) rest.push(loopTaak);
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
  const widget = (id, aan, klein) => {
    switch (id) {
      // Staat er in de startlijst een vergeten training open, dan komt de ring terug zodra die geregeld is: zo past alles.
      case 'ring': return eersteKeer && teLangOpen(state.actief) ? '' : weekRing(ctx, nu);
      case 'taille':
        // De eerste keer staat de startlijst bovenaan, met daarin de taille.
        if (eersteKeer) return '';
        return (klein ? tailleKaart : tailleRegel)(ctx, tailleTaak) + (meldingen.length ? `<p class="h-melding">${icon('let')}${esc(meldingen[0])}</p>` : '');
      case 'avondeten': return avondWidget(ctx, nu, klein);
      // Pas na de startlijst: zonder gewicht is er nog geen eiwitdoel, en zo past alles op één scherm.
      case 'eiwit': return eersteKeer || !heeftMeting(state, 'gewicht') ? '' : eiwitWidget(ctx, nu, klein);
      case 'volgende-stap': return volgendeStapWidget(ctx, nu);
      case 'nog-te-doen': return takenWidget(ctx, restVoor(aan));
      case 'gewicht': return gewichtWidget(ctx, nu, heeftMeting(state, 'gewicht') ? gewichtTaak : null, klein);
      case 'stappen': return stappenWidget(ctx, nu, klein);
      case 'hardlopen': return hardlopenWidget(ctx, nu, loopTaak, klein);
      default: return '';
    }
  };
  const widgetsHtml = (agendaGezien) => {
    const ind = state.homeIndeling || H.standaard();
    const ids = H.aanLijst(ind);
    const aan = new Set(ids);
    // Groot vult de hele breedte, klein de helft: twee kleine na elkaar staan naast elkaar.
    const klein = (id) => H.maat(ind, id) === 'klein';
    // Bovenaan de startlijst, of een training die is blijven openstaan.
    return (eersteKeer ? startLijst(ctx, agendaGezien) : openTrainingKaart(ctx)) +
    `<div class="w-raster${eersteKeer ? ' met-start' : ''}">${ids
      .map((id) => {
        const h = widget(id, aan, klein(id));
        return h ? `<div class="widget${klein(id) ? ' w-klein' : ''}" data-w="${id}">${h}</div>` : '';
      })
      .join('')}</div>`;
  };

  let agenda = false;
  let negeerKlikTot = 0;

  /* ---------- gewone stand ---------- */

  function toonHome() {
    ctx.ghost(''); // de ring is het beeld: geen cijfer erachter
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
    if (e.target.closest('[data-naar-taille]')) state.naarTaille = true;
    const b = e.target.closest('button,[data-dag]');
    if (b) tik(b);
  };
  // De delen van de ring zijn geen echte knoppen: Enter en spatie doen daar hetzelfde als tikken.
  el.onkeydown = (e) => {
    const g = e.target.closest('g[data-dag]');
    if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    tik(g);
  };

  // Alle dingen die nog openstaan, in een blad.
  function takenBlad() {
    const taken = restVoor(new Set(H.aanLijst(state.homeIndeling)));
    const { blad, sluit } = openBlad(ctx, `<h2 class="d">Nog te doen</h2><div class="opties rol">${taken
      .map((o) => `<button class="optie press" ${TAAK[o.soort][0]}><span>${taakTekst(ctx, o)}</span>${icon('verder')}</button>`)
      .join('')}</div><div class="blad-knoppen"><button class="knop vlak press" data-sluit>Sluiten</button></div>`, 'Nog te doen');
    blad.classList.add('keuze-blad');
    blad.querySelector('.optie').focus({ preventScroll: true });
    blad.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.sluit !== undefined) return sluit();
      // Een volgend blad komt in de plaats van dit blad; een ander scherm haalt het weg.
      tik(b);
    };
  }

  function tik(b) {
    if (b.dataset.taken !== undefined) return takenBlad();
    if (b.dataset.gerecht) {
      state.gerechtId = b.dataset.gerecht;
      return ctx.go('gerecht');
    }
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
    if (b.dataset.dag) return dagBlad(ctx, +b.dataset.dag);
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
  }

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
