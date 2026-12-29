// Het profiel: de antwoorden uit de intake, de vragen zelf en de uitleg bij het schema. Zonder schermcode.
// Bewaard in de instellingen onder de sleutel 'profiel'. Het schema zelf rekent js/plan.js uit.
import * as P from './plan.js';

export const SLEUTEL = 'profiel';
export const VERSIE = 1;

export const DOEL = {
  vet: ['Buikvet minderen', 'Totaal vetverlies, met behoud van spier'],
  kracht: ['Sterker worden', 'Meer gewicht op de grote oefeningen'],
  spier: ['Spiermassa opbouwen', '8 tot 12 herhalingen per set'],
  conditie: ['Betere conditie', 'Kortere rust en vaker intervallen'],
  fit: ['Fit blijven', 'Alles onderhouden, zonder intervallen'],
};
export const ERVARING = { 1: ['Net begonnen', 'Minder dan een half jaar'], 2: ['Ervaren', 'Een half jaar tot twee jaar'], 3: ['Gevorderd', 'Meer dan twee jaar'] };
export const PLEK = { werk: ['Sportschool', 'Bijvoorbeeld op je werk'], thuis: ['Thuis', ''], buiten: ['Buiten', 'Park of tuin'] };
export const PLEK_IN = { werk: 'In de sportschool', thuis: 'Thuis', buiten: 'Buiten' };
export const SPULLEN = {
  werk: { stang: 'Halterstang in een rek', dumbbells: 'Dumbbells', bank: 'Bankje (ook schuin)', kabel: 'Kabelmachine', pulldown: 'Pulldown/row machine', beenmachine: 'Leg curl/extension machine' },
  thuis: { dumbbells: 'Dumbbells', bank: 'Bankje', band: 'Weerstandsband', optrekstang: 'Optrekstang' },
  buiten: { bank: 'Stevige bank', band: 'Weerstandsband', optrekstang: 'Optrekstang' },
};
export const FOCUS = { Romp: 'Buik en romp', Borst: 'Borst', Rug: 'Rug', Schouders: 'Schouders', Armen: 'Armen', Benen: 'Voorkant bovenbenen', Hamstrings: 'Hamstrings', Billen: 'Billen' };
export const MIJDEN = { knie: 'Knie', rug: 'Onderrug', schouder: 'Schouder' };
export const SPORT = { hardlopen: 'Hardlopen', fietsen: 'Fietsen', wandelen: 'Wandelen', zwemmen: 'Zwemmen', team: 'Teamsport' };
export const UITSLUIT = { varken: 'Geen varkensvlees', walnoot: 'Geen walnoten', pittig: 'Niet te pittig', vis: 'Weinig vis', vlees: 'Geen vlees', zuivel: 'Geen zuivel' };
export const STIJL = { cijfers: ['Cijfers', 'Je sets en kilo\'s na elke training'], records: ['Records', 'Je nieuwe records na elke training'], rustig: ['Rustig', 'Geen viering, alleen wat je moet doen'] };
export const MINUTEN = [20, 30, 40, 50, 60];

export const zonderGeen = (a) => (a || []).filter((x) => x !== 'geen');
export const lijstje = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} en ${a.at(-1)}`);
const kopie = (x) => JSON.parse(JSON.stringify(x));

/* ---------- profiel ---------- */

// Migratie: het profiel dat precies het schema geeft dat er al was (2 of 3 keer per week op het werk).
// `nakijken`: ervaring en minuten zijn aannames, dus Home vraagt één keer om ze na te lopen.
export function uitModus(modus, vandaagIso) {
  const dagen = modus === 2 ? [0, 3] : [0, 2, 4];
  return {
    versie: VERSIE,
    doelen: ['vet', 'kracht', 'spier'],
    ervaring: '2',
    dagen,
    plekken: ['werk'],
    app: { werk: Object.keys(SPULLEN.werk) },
    perDag: Object.fromEntries(dagen.map((d) => [d, { plek: 'werk', min: 60 }])),
    focus: ['geen'],
    mijden: ['geen'],
    sporten: ['hardlopen'],
    loop: 2,
    eten: 'ja',
    personen: 3,
    uitsluit: ['varken', 'walnoot', 'pittig', 'vis'],
    stijl: 'cijfers',
    zwaarte: 0,
    checkin: vandaagIso,
    nakijken: true,
  };
}

// Begin van een lege intake.
export const leeg = () => ({ versie: VERSIE, doelen: [], ervaring: null, dagen: [], plekken: [], app: {}, perDag: {}, focus: [], mijden: [], sporten: [], loop: 2, eten: null, personen: 2, uitsluit: [], stijl: null, zwaarte: 0 });

// Houd dagen en plekken bij elkaar passend tijdens het invullen.
export function maakHeel(p) {
  p.dagen.sort((a, b) => a - b);
  if (!p.plekken.length) return p;
  for (const d of p.dagen) {
    const x = p.perDag[d];
    if (!x) p.perDag[d] = { plek: p.plekken[0], min: 50 };
    else if (!p.plekken.includes(x.plek)) x.plek = p.plekken[0];
  }
  return p;
}

// Maakt van een opgeslagen waarde een geldig profiel. Wat ontbreekt of niet klopt, krijgt de standaard.
export function normaliseer(opgeslagen, modus, vandaagIso) {
  const s = uitModus(modus, vandaagIso);
  if (!opgeslagen || typeof opgeslagen !== 'object') return s;
  const o = kopie(opgeslagen);
  const uit = { ...s, ...o, versie: VERSIE, nakijken: !!o.nakijken };
  const lijst = (k, toegestaan, metGeen) => {
    const v = Array.isArray(o[k]) ? [...new Set(o[k])].filter((x) => toegestaan.includes(x) || (metGeen && x === 'geen')) : [];
    uit[k] = v.length ? v : metGeen ? ['geen'] : s[k];
  };
  lijst('doelen', Object.keys(DOEL));
  lijst('dagen', [0, 1, 2, 3, 4, 5, 6]);
  lijst('plekken', Object.keys(PLEK));
  lijst('focus', Object.keys(FOCUS), true);
  lijst('mijden', Object.keys(MIJDEN), true);
  lijst('sporten', Object.keys(SPORT), true);
  lijst('uitsluit', Object.keys(UITSLUIT), true);
  const een = (k, toegestaan) => { if (!toegestaan.includes(uit[k])) uit[k] = s[k]; };
  een('ervaring', Object.keys(ERVARING));
  een('loop', [1, 2, 3]);
  een('eten', ['ja', 'nee']);
  een('stijl', Object.keys(STIJL));
  een('zwaarte', [-1, 0, 1]);
  if (!(Number.isInteger(uit.personen) && uit.personen >= 1 && uit.personen <= 8)) uit.personen = s.personen;
  uit.app = {};
  for (const plek of uit.plekken) {
    const v = Array.isArray(o.app?.[plek]) ? o.app[plek].filter((x) => x === 'geen' || SPULLEN[plek][x]) : [];
    uit.app[plek] = v.length ? v : ['geen'];
  }
  uit.perDag = {};
  for (const [d, x] of Object.entries(o.perDag || {})) if (x && PLEK[x.plek] && MINUTEN.includes(x.min)) uit.perDag[d] = { plek: x.plek, min: x.min };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(uit.checkin || '')) uit.checkin = vandaagIso;
  return maakHeel(uit);
}

/* ---------- vragen ---------- */

const opties = (o) => Object.entries(o).map(([id, t]) => (Array.isArray(t) ? [id, ...t] : [id, t, '']));
const dagenOpVolgorde = (p) => [...p.dagen].sort((a, b) => a - b);
const spullenVraag = (plek, waar) => ({
  id: `app-${plek}`, soort: 'meer', als: (p) => p.plekken.includes(plek), vraag: `Wat kun je ${waar} gebruiken?`, uitleg: 'Je hoeft dit maar één keer op te geven.',
  opties: [...opties(SPULLEN[plek]), ['geen', 'Niets, alleen mijn lichaam', '']],
  lees: (p) => p.app[plek] || [], zet: (p, v) => { p.app[plek] = v; },
});

// soort: info, meer (meerkeuze), een (één antwoord), volgorde, dagen, week of tel.
export const VRAGEN = [
  { id: 'veilig', soort: 'info', vraag: 'Eerst even dit', tekst: 'Heb je pijn, klachten of een medische aandoening? Overleg dan eerst met je huisarts of fysiotherapeut voordat je begint.', knop: 'Begrepen', antw: () => 'Begrepen' },
  { id: 'doelen', soort: 'meer', vraag: 'Wat wil je bereiken?', uitleg: 'Kies er zoveel als je wilt.', opties: opties(DOEL) },
  { id: 'volgorde', soort: 'volgorde', als: (p) => p.doelen.length > 1, vraag: 'Wat is het belangrijkst?', uitleg: 'Zet je doelen op volgorde. Botsen ze, dan wint het bovenste.', antw: (p) => `${DOEL[p.doelen[0]][0]} eerst` },
  { id: 'dagen', soort: 'dagen', vraag: 'Op welke dagen wil je trainen?', uitleg: 'Ruilen kan later altijd, per week.', antw: (p) => lijstje(dagenOpVolgorde(p).map((d) => P.DAGEN[d])) },
  { id: 'plekken', soort: 'meer', vraag: 'Waar train je?', uitleg: 'Meer plekken kiezen mag.', opties: opties(PLEK) },
  { id: 'ervaring', soort: 'een', vraag: 'Hoeveel ervaring heb je met krachttraining?', opties: opties(ERVARING) },
  spullenVraag('werk', 'in de sportschool'), spullenVraag('thuis', 'thuis'), spullenVraag('buiten', 'buiten'),
  { id: 'week', soort: 'week', vraag: 'Waar en hoe lang per dag?', uitleg: 'In minuten, met rust erbij en zonder omkleden.', antw: (p) => dagenOpVolgorde(p).map((d) => `${P.DAGEN[d]} ${PLEK[p.perDag[d].plek][0].toLowerCase()} ${p.perDag[d].min}`).join(', ') },
  { id: 'focus', soort: 'meer', vraag: 'Wat wil je extra trainen?', uitleg: 'Elk gebied krijgt zo mogelijk 2 tot 4 sets per week erbij, binnen je tijd.', opties: [['geen', 'Niets extra', 'Alles even veel'], ...opties(FOCUS)],
    noot: (p) => (p.doelen.includes('vet') && p.focus.includes('Romp') ? 'Buikvet gaat weg door totaal vetverlies, niet door buikoefeningen. Je romp extra trainen is wel goed voor kracht en houding.' : zonderGeen(p.focus).length > 3 ? 'Meer dan 3 gebieden: de app verdeelt ze over de week. Per gebied blijft er dan minder over.' : '') },
  { id: 'mijden', soort: 'meer', vraag: 'Wat wil je ontzien?', uitleg: 'Oefeningen die dit zwaar belasten vallen af. Dit blijft op je telefoon en komt ook in je backup.', opties: [['geen', 'Niets', ''], ...opties(MIJDEN)],
    noot: (p) => (zonderGeen(p.mijden).length ? 'De app kan niet beoordelen wat jij aankunt. Overleg bij klachten met je huisarts of fysiotherapeut.' : '') },
  { id: 'sporten', soort: 'meer', vraag: 'Doe je nog een andere sport?', uitleg: 'Hardlopen plant de app voor je in. De rest is alleen ter informatie.', opties: [['geen', 'Nee', ''], ...opties(SPORT)] },
  { id: 'loop', soort: 'een', getal: true, als: (p) => p.sporten.includes('hardlopen'), vraag: 'Hoe vaak wil je hardlopen?', opties: [[1, '1 keer per week', 'Een rustige loop'], [2, '2 keer per week', 'Een rustige en een lange loop'], [3, '3 keer per week', 'Twee rustige en een lange loop']],
    noot: (p) => (p.loop > 7 - p.dagen.length ? 'Zoveel dagen zijn er niet over naast je trainingen. De app plant in wat past.' : '') },
  { id: 'eten', soort: 'een', vraag: 'Wil je je eten bijhouden?', uitleg: 'Op eiwit, zonder calorieën te tellen.', opties: [['ja', 'Ja', 'Met weekmenu en boodschappen'], ['nee', 'Nee', 'Eten verdwijnt uit het menu en van Home']] },
  { id: 'personen', soort: 'tel', als: (p) => p.eten === 'ja', vraag: 'Voor hoeveel mensen kook je?', uitleg: 'Jezelf meegeteld. Vanaf de derde persoon rekent de app met een kinderportie.', antw: (p) => `${p.personen} ${p.personen === 1 ? 'persoon' : 'personen'}` },
  { id: 'uitsluit', soort: 'meer', als: (p) => p.eten === 'ja', vraag: 'Waar houden de gerechten rekening mee?', uitleg: 'Varkensvlees, walnoten en pittige gerechten staan niet in de bibliotheek.', opties: [['geen', 'Nergens mee', ''], ...opties(UITSLUIT)],
    noot: (p) => (p.uitsluit.includes('vlees') || p.uitsluit.includes('zuivel') ? 'Zonder vlees of zuivel blijven er maar een paar gerechten over in de bibliotheek.' : '') },
  { id: 'stijl', soort: 'een', vraag: 'Wat houdt je gaande?', uitleg: 'Dit bepaalt wat de app na een training laat zien.', opties: opties(STIJL) },
];
// Na deze vraag weet de app genoeg om de rest met de standaard in te vullen.
export const GENOEG = 'plekken';
export function restStandaard(p, vandaagIso) {
  const s = uitModus(3, vandaagIso);
  if (p.eten == null) p.personen = s.personen;
  p.ervaring ??= '1';
  for (const plek of p.plekken) if (!p.app[plek]?.length) p.app[plek] = plek === 'werk' ? Object.keys(SPULLEN.werk) : ['geen'];
  for (const k of ['focus', 'mijden', 'sporten', 'uitsluit']) if (!p[k].length) p[k] = [...s[k]];
  for (const k of ['eten', 'stijl']) p[k] ??= s[k];
  p.nakijken = true;
  return maakHeel(p);
}
export const vraagVan = (id) => VRAGEN.find((q) => q.id === id);

// Na de overstap van een oudere versie: alleen wat de app niet zeker weet.
export const NAKIJKEN = [
  { ...vraagVan('plekken'), vraag: 'Train je ook ergens anders?', uitleg: 'Je sportschool staat al aan. Train je ook thuis of buiten, zet dat dan ook aan.' },
  ...VRAGEN.filter((q) => ['app-werk', 'app-thuis', 'app-buiten', 'ervaring', 'week'].includes(q.id)),
];

// De check-in elke 4 weken. Antwoorden die met c- beginnen, horen niet in het profiel.
export const CHECKIN = [
  { id: 'c-voel', soort: 'een', vraag: 'Hoe voelden de laatste 4 weken?', opties: [['licht', 'Te licht', ''], ['goed', 'Goed', ''], ['zwaar', 'Te zwaar', '']] },
  { id: 'c-doel', soort: 'een', vraag: 'Zijn je doelen nog hetzelfde?', opties: [['ja', 'Ja', ''], ['nee', 'Nee, ik wil ze aanpassen', '']] },
  { ...vraagVan('doelen'), als: (p) => p['c-doel'] === 'nee', vraag: 'Wat wil je nu bereiken?' },
  { ...vraagVan('volgorde'), als: (p) => p['c-doel'] === 'nee' && p.doelen.length > 1 },
  { id: 'c-tijd', soort: 'een', vraag: 'Past de tijd nog?', opties: [['ja', 'Ja', ''], ['korter', 'Nee, het moet korter', '10 minuten per dag eraf'], ['langer', 'Er kan meer bij', '10 minuten per dag erbij']] },
];
export function naCheckin(p, vandaagIso) {
  const n = kopie(p);
  n.zwaarte = Math.max(-1, Math.min(1, n.zwaarte + ({ licht: 1, zwaar: -1 }[n['c-voel']] || 0)));
  const stap = { korter: -10, langer: 10 }[n['c-tijd']] || 0;
  for (const d of n.dagen) n.perDag[d].min = Math.max(MINUTEN[0], Math.min(MINUTEN.at(-1), n.perDag[d].min + stap));
  for (const k of Object.keys(n)) if (k.startsWith('c-')) delete n[k];
  n.checkin = vandaagIso;
  return n;
}

export const lees = (q, p) => (q.lees ? q.lees(p) : p[q.id]);
export const zet = (q, p, v) => { if (q.zet) q.zet(p, v); else p[q.id] = v; };
export function beantwoord(q, p) {
  if (q.soort === 'meer') return lees(q, p)?.length > 0;
  if (q.soort === 'een') return lees(q, p) != null;
  if (q.soort === 'dagen') return p.dagen.length > 0;
  return true;
}
export function antwoord(q, p) {
  if (q.antw) return q.antw(p);
  const v = [].concat(lees(q, p) ?? []).map(String);
  return lijstje(q.opties.filter(([id]) => v.includes(String(id))).map(([, t], i) => (i ? t[0].toLowerCase() + t.slice(1) : t)));
}

/* ---------- uitleg bij het schema ---------- */

export const oefTekst = (o, ex) => `${o.sets} × ${o.min === o.max ? o.min : `${o.min} tot ${o.max}`}${P.inSeconden(ex) ? ' s' : ''}${o.per ? ` ${o.per}` : ''}`;

export function waarom(p, s) {
  const r = [];
  const eerste = p.doelen[0];
  const dagen = Object.values(s.dagen);
  const fin = dagen.some((t) => t.finisher);
  r.push([`${DOEL[eerste][0]} weegt het zwaarst`, {
    vet: `Zware sets om spier te behouden${fin ? ', met intervallen na de training' : ''}. Eet met een klein, vast tekort en genoeg eiwit.`,
    kracht: `${dagen.some((t) => t.lijst.some((o) => o.max === 6)) ? 'De eerste oefeningen met de stang doe je met 4 tot 6 herhalingen en 3 minuten rust.' : dagen.some((t) => t.lijst.some((o) => o.min <= 8 && o.rust >= 120)) ? 'De zware oefeningen doe je met weinig herhalingen en 2 tot 3 minuten rust.' : 'Zonder zware gewichten word je sterker door elke keer een herhaling of wat gewicht toe te voegen.'} Eet genoeg eiwit en niet te weinig.`,
    spier: 'Je oefeningen doe je met minstens 8 herhalingen en hooguit 90 seconden rust. Eet genoeg eiwit en niet te weinig.',
    conditie: `Hooguit 60 seconden rust bij de lichtere oefeningen${fin ? ', met intervallen na de training' : ''}. Eet genoeg om te herstellen.`,
    fit: 'Alle spiergroepen komen aan bod, zonder intervallen achteraf. Eet gevarieerd met genoeg eiwit.',
  }[eerste]]);
  if (s.balans.armen) r.push(['Geen losse armoefening', 'Je armen werken al mee bij het drukken en trekken. Die plek gaat naar je romp.']);
  if (s.balans.erbij.length) r.push([`Meer sets voor ${lijstje(s.balans.erbij.map((k) => ({ Romp: 'je romp', Billen: 'je billen' })[k]))}`, 'Zo blijven je heupen en romp sterk genoeg voor de zware oefeningen en het lopen.']);
  const focus = zonderGeen(p.focus);
  if (p.doelen.includes('vet') && focus.includes('Romp')) r.push(['Buikvet en buikspieren zijn twee dingen', 'Buikvet verdwijnt door totaal vetverlies, niet door buikoefeningen. Je romp train je extra voor kracht en houding.']);
  focus.forEach((f) => r.push([`${FOCUS[f]}: ${s.extra[f]} ${s.extra[f] === 1 ? 'set' : 'sets'} extra per week`, s.extra[f] >= 2 ? 'Dat past binnen de minuten die je opgaf.' : !s.volume[f] ? 'Met je spullen en keuzes is hier nu geen oefening voor.' : 'Meer past er nu niet bij. Met meer minuten of een extra dag lukt dat wel.']));
  const mijden = zonderGeen(p.mijden);
  if (mijden.length) r.push([`${lijstje(mijden.map((m, i) => (i ? MIJDEN[m].toLowerCase() : MIJDEN[m])))} ontzien`, 'Oefeningen met een hoge belasting daarop doen niet mee.']);
  if (new Set(dagen.map((t) => t.plek)).size > 1) r.push(['Elke dag past bij de plek', 'Ruil je een dag, dan past de training zich aan de spullen op die plek aan.']);
  if (p.zwaarte) r.push([p.zwaarte < 0 ? 'Iets lichter' : 'Iets zwaarder', p.zwaarte < 0 ? 'Na je check-in: een set minder bij de laatste twee oefeningen.' : 'Na je check-in: een set meer bij de eerste oefening, als dat past.']);
  return r;
}

const TEKORT = { trekken: 'goede trekoefening. Een weerstandsband of optrekstang lost dat op', squat: 'passende squat', lunge: 'passende lunge', scharnier: 'passende oefening voor hamstrings en billen', duwen: 'passende duwoefening', romp: 'passende rompoefening' };
export function letOp(s) {
  const dagen = Object.values(s.dagen);
  const uit = [...new Set(s.tekort.map((t) => `${PLEK_IN[t.plek]} is er met deze keuzes geen ${TEKORT[t.patroon]}.`))];
  dagen.filter((t) => !t.past).forEach((t) => uit.push(`${P.DAGNAMEN[t.dag][0].toUpperCase()}${P.DAGNAMEN[t.dag].slice(1)} past niet in ${t.min} minuten. Kies meer tijd.`));
  const weinig = P.SPIEREN.filter((k) => s.volume[k] < P.WEINIG_SETS).map((k) => FOCUS[k].toLowerCase());
  if (weinig.length) uit.push(`Weinig sets voor ${lijstje(weinig)}. Meer tijd of een extra dag helpt.`);
  return uit;
}

// Wat verandert er per dag tussen twee profielen, bij de vaste weekindeling?
// Geeft [{dag, regels: [{was, wordt, sub}]}]. Alleen was: vervalt. Alleen wordt: erbij.
export function verschil(data, oudP, nieuwP) {
  const wo = P.weekUitProfiel(oudP), wn = P.weekUitProfiel(nieuwP);
  const oud = P.maakSchema(data, oudP, wo), nieuw = P.maakSchema(data, nieuwP, wn);
  const naam = (o) => data.ex[o.id].naam, tekst = (o) => oefTekst(o, data.ex[o.id]);
  const uit = [];
  for (let d = 0; d < 7; d++) {
    const a = oud.dagen[d], b = nieuw.dagen[d], r = [];
    if (wo[d] !== wn[d]) {
      const sub = b ? `${PLEK[b.plek][0]}, ${b.duur} minuten, ${b.lijst.length} oefeningen` : '';
      r.push({ was: P.label(wo[d]), wordt: P.label(wn[d]), sub });
    } else if (a && b) {
      if (a.plek !== b.plek) r.push({ was: PLEK[a.plek][0], wordt: PLEK[b.plek][0].toLowerCase() });
      const weg = a.lijst.filter((o) => !b.lijst.some((x) => x.id === o.id));
      for (const o of b.lijst) {
        const x = a.lijst.find((y) => y.id === o.id);
        if (!x) {
          const i = weg.findIndex((w) => data.ex[w.id].patroon === data.ex[o.id].patroon);
          r.push({ was: i >= 0 ? naam(weg.splice(i, 1)[0]) : '', wordt: naam(o), sub: tekst(o) });
        } else if (tekst(x) !== tekst(o)) r.push({ kop: naam(o), was: tekst(x), wordt: tekst(o) });
        else if (x.rust !== o.rust) r.push({ kop: naam(o), was: `${x.rust} seconden rust`, wordt: `${o.rust} seconden` });
      }
      weg.forEach((o) => r.push({ was: naam(o), wordt: '' }));
      if (a.finisher !== b.finisher) r.push(b.finisher ? { was: '', wordt: 'Finisher' } : { was: 'Finisher', wordt: '' });
    }
    if (r.length) uit.push({ dag: d, regels: r });
  }
  return uit;
}

// Is de weekindeling zelf veranderd (andere dagen of lopen)?
export const andereWeek = (a, b) => P.weekUitProfiel(a).join() !== P.weekUitProfiel(b).join();
