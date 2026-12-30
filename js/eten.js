// Eten: pure rekenlogica, zonder scherm of opslag. Eiwit in gram, geen calorieën.
// Alle hoeveelheden in eenheden die op een verpakking of weegschaal staan: g, ml, el, tl, stuks, schep.

// Startwaarden, allemaal aan te passen in Instellingen.
// De richtporties gelden voor één volwassen avondmaaltijd. Na de lange loop tellen koolhydraten dubbel.
export const STANDAARD_ETEN = {
  eiwitfactor: 2, // gram eiwit per kilo lichaamsgewicht per dag
  aanvulGrens: 40, // onder deze hoeveelheid eiwit bij het avondeten stelt de app een aanvulling voor
  kindDeel: 0.6, // het kind van 8 eet dit deel van een volwassen portie
  richt: { eiwitbron: 150, groente: 250, aardappel: 250, droog: 75, vet: 1 },
};

// Grenzen voor invoer in Instellingen.
export const GRENZEN = {
  eiwitfactor: [1, 3],
  aanvulGrens: [10, 80],
  kindDeel: [0.3, 1],
  eiwitbron: [50, 400],
  groente: [50, 600],
  aardappel: [50, 600],
  droog: [20, 200],
  vet: [0, 4],
};

export function metStandaard(e) {
  const s = STANDAARD_ETEN;
  return {
    eiwitfactor: e?.eiwitfactor ?? s.eiwitfactor,
    aanvulGrens: e?.aanvulGrens ?? s.aanvulGrens,
    kindDeel: e?.kindDeel ?? s.kindDeel,
    richt: { ...s.richt, ...(e?.richt || {}) },
  };
}

// Het meest recente gewicht uit de metingen, of null.
export function laatsteGewicht(lichaam) {
  const r = [...lichaam].filter((x) => x.gewicht > 0).sort((a, b) => (a.datum < b.datum ? 1 : -1))[0];
  return r ? { kg: r.gewicht, datum: r.datum } : null;
}

// Eiwitdoel per dag, afgerond op 5 gram.
export function eiwitDoel(kg, factor) {
  if (!(kg > 0) || !(factor > 0)) return null;
  return Math.round((kg * factor) / 5) * 5;
}

// Eigen producten gaan voor: dezelfde id vervangt het standaardproduct.
export function voegSamen(standaard, eigen) {
  const m = new Map(standaard.map((p) => [p.id, p]));
  eigen.forEach((p) => m.set(p.id, { ...p, eigen: true }));
  return [...m.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

// Welke eenheden kan dit product gebruiken? De eerste is de basis (g of ml).
export function eenhedenVan(p) {
  if (p.portie) return ['portie'];
  const e = [p.per === 'ml' ? 'ml' : 'g'];
  if (p.stuk) e.push('stuks');
  if (p.el) e.push('el');
  if (p.tl) e.push('tl');
  if (p.schep) e.push('schep');
  return e;
}

// Naam van één stuk bij een hoeveelheid: "2 sneeën", "1 plak", "3 stuks".
export function stukLabel(p, n) {
  const naam = p.stukNaam;
  if (!naam) return n <= 1 ? 'stuk' : 'stuks';
  if (n <= 1) return naam;
  return { snee: 'sneeën', plak: 'plakken' }[naam] || naam;
}

// Hoeveel gram of ml is deze hoeveelheid? Null als het product die eenheid niet kent.
export function inGram(p, hoeveelheid, eenheid) {
  if (!(hoeveelheid >= 0)) return null;
  if (eenheid === 'g' || eenheid === 'ml') return hoeveelheid;
  if (eenheid === 'portie') return p.portie ? hoeveelheid * 100 : null; // eiwit van een gerecht staat per portie
  const per = { stuks: p.stuk, el: p.el, tl: p.tl, schep: p.schep }[eenheid];
  return per ? hoeveelheid * per : null;
}

// Eiwit in gram, afgerond op 0,5 g. Null als de eenheid niet past.
export function eiwitVan(p, hoeveelheid, eenheid) {
  const g = inGram(p, hoeveelheid, eenheid);
  if (g == null) return null;
  return Math.round(((g * p.eiwit) / 100) * 2) / 2;
}

// Zoeken op naam, zonder op accenten en hoofdletters te letten. Begint-met komt eerst.
const plat = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function zoek(producten, tekst) {
  const q = plat(tekst).trim();
  if (!q) return producten;
  const begin = [];
  const midden = [];
  producten.forEach((p) => {
    const n = plat(p.naam);
    if (n.startsWith(q)) begin.push(p);
    else if (n.includes(q)) midden.push(p);
  });
  return [...begin, ...midden];
}

/* ---------- maaltijden en het eetlog ---------- */

export const MAALTIJDEN = [
  ['ontbijt', 'Ontbijt'],
  ['lunch', 'Lunch'],
  ['avond', 'Avondeten'],
  ['tussendoor', 'Tussendoor'],
];

// Welke maaltijd ligt voor de hand op dit uur?
export function maaltijdNu(d = new Date()) {
  const u = d.getHours() + d.getMinutes() / 60;
  if (u >= 4 && u < 10.5) return 'ontbijt';
  if (u >= 11.5 && u < 14.5) return 'lunch';
  if (u >= 17 && u < 21) return 'avond';
  return 'tussendoor';
}

export const maaltijdId = (datum, maaltijd) => `${datum}-${maaltijd}`;

const half = (n) => Math.round(n * 2) / 2;
export const totaal = (items) => half(items.reduce((s, it) => s + (it.eiwit || 0), 0));

export function eiwitOpDag(eetlog, datum) {
  return half(eetlog.filter((r) => r.datum === datum).reduce((s, r) => s + (r.eiwit || 0), 0));
}

// "150 g", "2 sneeën", "1 el"
export function hoeveelheidTekst(p, hoeveelheid, eenheid) {
  const n = String(hoeveelheid).replace('.', ',');
  if (eenheid === 'stuks') return `${n} ${p ? stukLabel(p, hoeveelheid) : 'stuks'}`;
  if (eenheid === 'portie') return `${n} ${hoeveelheid === 1 ? 'portie' : 'porties'}`;
  return `${n} ${eenheid}`;
}

// Laatst gebruikte hoeveelheid van een product, anders een redelijke start.
export function startHoeveelheid(p, eetlog) {
  let laatste = null;
  for (const r of eetlog) {
    for (const it of r.items) {
      if (it.product === p.id && (!laatste || r.tijd > laatste.tijd)) laatste = { tijd: r.tijd || 0, hoeveelheid: it.hoeveelheid, eenheid: it.eenheid };
    }
  }
  if (laatste && eenhedenVan(p).includes(laatste.eenheid)) return laatste;
  if (p.stuk) return { hoeveelheid: 1, eenheid: 'stuks' };
  if (p.schep) return { hoeveelheid: 1, eenheid: 'schep' };
  return { hoeveelheid: 100, eenheid: eenhedenVan(p)[0] };
}

// Vaakst gebruikte producten van de laatste tijd, voor bovenaan de keuzelijst.
export function vaakGebruikt(eetlog, producten, max = 8) {
  const tel = new Map();
  [...eetlog]
    .sort((a, b) => (a.datum < b.datum ? 1 : -1))
    .slice(0, 60)
    .forEach((r) => r.items.forEach((it) => tel.set(it.product, (tel.get(it.product) || 0) + 1)));
  const op = new Map(producten.map((p) => [p.id, p]));
  return [...tel.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => op.get(id))
    .filter(Boolean)
    .slice(0, max);
}

// Richtporties voor het avondeten. Na de lange loop dubbele koolhydraten.
export function richtporties(eten, langeLoop) {
  const r = eten.richt;
  const k = langeLoop ? 2 : 1;
  return [
    ['Vlees, vis of kip', `${r.eiwitbron} g`],
    ['Groente', `${r.groente} g`],
    ['Aardappelen', `${r.aardappel * k} g`, langeLoop],
    ['Of pasta of rijst, droog', `${r.droog * k} g`, langeLoop],
    ['Olie of boter', `${String(r.vet).replace('.', ',')} el`],
  ];
}

// Aanvulling als het avondeten onder de grens blijft: kwark als toetje of extra kip.
export function aanvulling(eiwit, grens, producten) {
  if (!(eiwit < grens)) return null;
  const tekort = grens - eiwit;
  const op = Object.fromEntries(producten.map((p) => [p.id, p]));
  const opties = [];
  const kwark = op['magere-kwark'];
  if (kwark) {
    const g = Math.min(500, Math.ceil(((tekort * 100) / kwark.eiwit) / 50) * 50);
    opties.push(`${g}\u00A0g magere kwark als toetje (${String(eiwitVan(kwark, g, 'g')).replace('.', ',')}\u00A0g)`);
  }
  const kip = op.kipfilet;
  if (kip) {
    const g = Math.min(300, Math.ceil(((tekort * 100) / kip.eiwit) / 25) * 25);
    opties.push(`${g}\u00A0g extra kipfilet (${String(eiwitVan(kip, g, 'g')).replace('.', ',')}\u00A0g)`);
  }
  return { tekort: half(tekort), opties };
}

// Na de training: hoeveel eiwit er vandaag nog bij moet, met één gewone portie als voorbeeld.
// Wie geen zuivel eet krijgt kip, wie ook geen vlees eet tofu.
export function eiwitTip(eiwit, doel, producten, uitsluit = []) {
  if (!doel) return null;
  const nog = half(doel - eiwit);
  if (nog <= 0) return { nog: 0, voorbeeld: '' };
  const [id, soort, max] = [['magere-kwark', 'zuivel', 250], ['kipfilet', 'vlees', 150], ['tofu', '', 200]].find(([, s]) => !uitsluit.includes(s));
  const p = producten.find((x) => x.id === id);
  if (!p) return { nog, voorbeeld: '' };
  const g = Math.min(max, Math.ceil((nog * 100) / p.eiwit / 50) * 50);
  return { nog, voorbeeld: `${g}\u00A0g ${p.naam.toLowerCase()} is ${String(eiwitVan(p, g, 'g')).replace('.', ',')}\u00A0g` };
}

// Een eigen product controleren. Geeft een foutmelding of null.
export function controleerProduct(p) {
  if (!p.naam || p.naam.length < 2) return 'Geef het product een naam.';
  if (!(p.eiwit >= 0 && p.eiwit <= 100)) return 'Vul het eiwit per 100 g in, tussen 0 en 100. Het staat op de verpakking.';
  if (p.stuk != null && !(p.stuk > 0 && p.stuk <= 2000)) return 'Het gewicht per stuk lijkt niet te kloppen.';
  return null;
}

/* ---------- gerechten ---------- */

export const LABELS = ['kindvriendelijk', 'snel', 'ovenschotel', 'soep', 'stamppot', 'pasta', 'rijst', 'aardappel', 'vega', 'vis'];

// Hoeveel volwassen porties je kookt: twee volwassenen, en vanaf de derde persoon een kinderportie.
const porties = (personen, eten) => Math.min(personen, 2) + Math.max(0, personen - 2) * eten.kindDeel;

// Jouw deel van een gerecht, standaard voor 2 volwassenen en een kind.
export const jouwDeel = (eten, personen = 3) => 1 / porties(personen, eten);

// De gerechten passend bij het huishouden: hoeveelheden voor het aantal personen, zonder wat je niet eet.
// De bibliotheek is geschreven voor 3 personen; een eigen gerecht kan een ander aantal hebben.
// Hoeveelheden in de bereiding ("20 g boter", "draai er 6 ballen van") gaan mee. Tijden en temperaturen niet.
const schaalStap = (stap, factor) =>
  stap
    .replace(/(\d+(?:,\d+)?) (g|ml|el|tl)(?![a-z])/g, (_, n, e) => `${String(netjes(Number(n.replace(',', '.')) * factor, e) || 0.25).replace('.', ',')} ${e}`)
    .replace(/(\d+) ballen\b/g, (_, n) => { const x = Math.max(1, Math.round(n * factor)); return `${x} ${x === 1 ? 'bal' : 'ballen'}`; });

export function voorHuishouden(gerechten, personen, uitsluit, eten) {
  const heeft = {
    vlees: (i) => i.afdeling === 'vlees' || plat(i.naam).startsWith('kippenbouillon'),
    zuivel: (i) => i.afdeling === 'zuivel' && plat(i.naam) !== 'ei',
  };
  const weg = Object.keys(heeft).filter((k) => uitsluit.includes(k));
  return gerechten
    .filter((g) => g.eigen || !g.ingredienten.some((i) => weg.some((k) => heeft[k](i))))
    .map((g) => {
      const van = g.personen || 3;
      if (personen === van) return g;
      const factor = porties(personen, eten) / porties(van, eten);
      return {
        ...g,
        personen,
        ingredienten: g.ingredienten.map((i) => ({ ...i, hoeveelheid: netjes(i.hoeveelheid * factor, i.eenheid) || 0.25 })),
        stappen: (g.stappen || []).map((s) => schaalStap(s, factor)),
      };
    });
}

// Eiwit van het hele gerecht, uit de ingrediënten die aan een product gekoppeld zijn.
export function eiwitGerecht(g, opProduct) {
  let t = 0;
  for (const i of g.ingredienten) {
    const p = i.product && opProduct.get(i.product);
    if (!p) continue;
    const e = eiwitVan(p, i.hoeveelheid, i.eenheid);
    if (e != null) t += (inGram(p, i.hoeveelheid, i.eenheid) * p.eiwit) / 100;
  }
  return t;
}

const netjes = (n, eenheid) => {
  if (eenheid === 'g' || eenheid === 'ml') return n >= 100 ? Math.round(n / 10) * 10 : Math.round(n / 5) * 5 || Math.round(n);
  return Math.round(n * 4) / 4; // stuks, el, tl op kwarten
};

// Jouw portie: eiwit en de hoeveelheden van de hoofdingrediënten.
export function portieVoorJou(g, eten, opProduct) {
  const deel = jouwDeel(eten, g.personen);
  const eiwit = half(eiwitGerecht(g, opProduct) * deel);
  const items = g.ingredienten
    .filter((i) => i.product && opProduct.get(i.product) && (i.eenheid === 'g' || i.eenheid === 'ml' || i.eenheid === 'stuks'))
    .map((i) => ({ naam: i.naam, hoeveelheid: netjes(i.hoeveelheid * deel, i.eenheid), eenheid: i.eenheid, product: opProduct.get(i.product) }))
    .filter((i) => i.hoeveelheid > 0);
  return { eiwit, items };
}

// Filteren: alle gekozen labels moeten erop staan, en de naam of een ingrediënt moet de zoektekst bevatten.
export function filterGerechten(gerechten, labels, tekst = '') {
  const q = plat(tekst).trim();
  return gerechten.filter(
    (g) =>
      [...labels].every((l) => g.labels.includes(l)) &&
      (!q || plat(g.naam).includes(q) || g.ingredienten.some((i) => plat(i.naam).includes(q)))
  );
}

/* ---------- weekmenu ---------- */

export const menuVan = (weekmenu, week) => {
  const m = Array(7).fill(null);
  weekmenu.filter((r) => r.week === week).forEach((r) => (m[r.dag] = r.gerecht));
  return m;
};

// Vul lege avonden met gerechten die deze en vorige week nog niet op het menu stonden.
// Hoogstens `maxVis` visgerechten per week. `kans` is een functie die 0 tot 1 geeft (voor testen vast te zetten).
export function vulAan(menu, gerechten, vorigeWeek = [], kans = Math.random, maxVis = 1) {
  const uit = [...menu];
  const gebruikt = new Set([...menu, ...vorigeWeek].filter(Boolean));
  const opId = new Map(gerechten.map((g) => [g.id, g]));
  let vis = menu.filter((id) => id && opId.get(id)?.labels.includes('vis')).length;
  for (let d = 0; d < 7; d++) {
    if (uit[d]) continue;
    let pool = gerechten.filter((g) => !gebruikt.has(g.id) && (vis < maxVis || !g.labels.includes('vis')));
    if (!pool.length) pool = gerechten.filter((g) => !uit.includes(g.id));
    if (!pool.length) break;
    const g = pool[Math.floor(kans() * pool.length) % pool.length];
    uit[d] = g.id;
    gebruikt.add(g.id);
    if (g.labels.includes('vis')) vis++;
  }
  return uit;
}

/* ---------- boodschappenlijst ---------- */

export const AFDELINGEN = [
  ['groente', 'Groente'],
  ['fruit', 'Fruit'],
  ['vlees', 'Vlees'],
  ['vis', 'Vis'],
  ['zuivel', 'Zuivel en eieren'],
  ['koeling', 'Koeling'],
  ['brood', 'Brood'],
  ['diepvries', 'Diepvries'],
  ['voorraad', 'Voorraadkast'],
  ['kruiden', 'Kruiden en specerijen'],
  ['overig', 'Overig'],
];

const naamSleutel = (t) => plat(t).replace(/[^a-z0-9]+/g, ' ').trim();

// Telt alle ingrediënten van het weekmenu op, per product (of naam) en per eenheid.
// menu: 7 gerecht-id's of null, maandag eerst.
export function boodschappen(menu, gerechten, opProduct) {
  const opId = new Map(gerechten.map((g) => [g.id, g]));
  const lijst = new Map();
  menu.forEach((id, dag) => {
    const g = id && opId.get(id);
    if (!g) return;
    for (const i of g.ingredienten) {
      const p = i.product && opProduct.get(i.product);
      const sleutel = `${p ? p.id : naamSleutel(i.naam)}|${i.eenheid}`;
      let r = lijst.get(sleutel);
      if (!r) {
        const naam = p ? p.naam : i.naam;
        r = { sleutel, naam: naam.charAt(0).toUpperCase() + naam.slice(1), product: p || null, hoeveelheid: 0, eenheid: i.eenheid, afdeling: i.afdeling || p?.afdeling || 'overig', dagen: [], gerechten: [] };
        lijst.set(sleutel, r);
      }
      r.hoeveelheid += i.hoeveelheid;
      if (!r.dagen.includes(dag)) r.dagen.push(dag);
      if (!r.gerechten.includes(g.naam)) r.gerechten.push(g.naam);
    }
  });
  const volgorde = new Map(AFDELINGEN.map(([a], i) => [a, i]));
  return [...lijst.values()].sort(
    (a, b) => (volgorde.get(a.afdeling) ?? 99) - (volgorde.get(b.afdeling) ?? 99) || a.naam.localeCompare(b.naam, 'nl')
  );
}

// "1,2 kg", "750 g", "1,5 l", "3 el", "2 stuks", "4 sneeën"
export function boodschapTekst(r) {
  const n = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const h = r.hoeveelheid;
  if (r.eenheid === 'g') return h >= 1000 ? `${n(Math.round(h / 100) / 10)} kg` : `${n(Math.round(h))} g`;
  if (r.eenheid === 'ml') return h >= 1000 ? `${n(Math.round(h / 100) / 10)} l` : `${n(Math.round(h))} ml`;
  if (r.eenheid === 'stuks') {
    const k = Math.ceil(h * 4) / 4;
    return r.product?.stukNaam ? `${n(k)} ${stukLabel(r.product, k)}` : `${n(k)} ${k === 1 ? 'stuk' : 'stuks'}`;
  }
  return `${n(h)} ${r.eenheid}`;
}

// Platte tekst om te kopiëren of te delen, alleen wat nog niet is afgevinkt.
export function boodschappenTekst(lijst, afgevinkt, kop = 'Boodschappen') {
  const regels = [kop];
  for (const [a, naam] of AFDELINGEN) {
    const items = lijst.filter((r) => r.afdeling === a && !afgevinkt.has(r.sleutel));
    if (!items.length) continue;
    regels.push('', naam);
    items.forEach((r) => regels.push(`- ${boodschapTekst(r)} ${r.naam.toLowerCase()}`));
  }
  return regels.join('\n');
}
