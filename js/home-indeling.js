// Indeling van Home: welke widgets aan staan en in welke volgorde. Zonder schermcode, zodat het te testen is.
// Bewaard in de instellingen onder de sleutel 'home-indeling' als { versie, widgets: [{ id, aan, maat }] }.
// Versie 1: volgorde en aan of uit. Versie 2: formaat per widget, 'groot' (hele breedte) of 'klein' (halve breedte).
// Versie 3: de ring met je week komt in de plaats van de widgets 'vandaag' en 'weekritme'. Groot is een regel, klein een kaart.

export const SLEUTEL = 'home-indeling';
export const VERSIE = 3;

// Alle widgets, met een vaste id. Nieuwe widgets komen hier achteraan bij.
export const WIDGETS = [
  ['ring', 'Je week', 'De week als ring, met vandaag in het midden'],
  ['taille', 'Taille', 'Laatste meting met trend sinds de start'],
  ['avondeten', 'Avondeten', 'Wat er vanavond op tafel staat'],
  ['eiwit', 'Eiwit', 'Eiwit vandaag tegen je doel'],
  ['volgende-stap', 'Volgende stap', 'Welke oefening zwaarder wordt'],
  ['nog-te-doen', 'Nog te doen', 'Wat nergens anders bij past'],
  ['gewicht', 'Gewicht', 'Weekgemiddelde, 3 keer per week wegen'],
  ['stappen', 'Stappen', 'Vandaag, doel 8.000 tot 10.000'],
  ['hardlopen', 'Hardlopen', 'Kilometers en lopen deze week'],
];
export const NAAM = Object.fromEntries(WIDGETS.map(([id, naam]) => [id, naam]));
export const UITLEG = Object.fromEntries(WIDGETS.map(([id, , uitleg]) => [id, uitleg]));

// Widgets die ook klein kunnen. De ring, Volgende stap en Nog te doen hebben de hele breedte nodig.
export const KAN_KLEIN = new Set(['taille', 'avondeten', 'eiwit', 'gewicht', 'stappen', 'hardlopen']);
const maatVan = (id, maat) => (maat === 'klein' && KAN_KLEIN.has(id) ? 'klein' : 'groot');

// Standaard aan, in deze volgorde. Volgende stap staat standaard uit (staat al in het trainingsscherm).
export const STANDAARD = ['ring', 'taille', 'avondeten', 'eiwit', 'nog-te-doen'];

export function standaard() {
  const aan = STANDAARD.map((id) => ({ id, aan: true, maat: 'groot' }));
  const uit = WIDGETS.map(([id]) => id).filter((id) => !STANDAARD.includes(id)).map((id) => ({ id, aan: false, maat: 'groot' }));
  return { versie: VERSIE, widgets: [...aan, ...uit] };
}

// Migratie: maakt van elke opgeslagen waarde (ook leeg, kapot of een oudere versie) een geldige indeling.
// Onbekende id's vallen weg, dubbele tellen één keer, en widgets die er later bij kwamen staan achteraan uit.
// Van versie 1 naar 2: elke widget houdt zijn plek en wordt groot, zodat Home er hetzelfde uitziet.
// Van versie 2 naar 3: de ring komt op de plek van 'vandaag' of 'weekritme', als een van de twee aan stond. Wie nog de
// standaardvolgorde had, krijgt de nieuwe standaard, met de ring bovenaan.
const OUDE_WEEK = ['vandaag', 'weekritme'];
const OUDE_STANDAARD = ['taille', 'vandaag', 'weekritme', 'avondeten', 'eiwit', 'nog-te-doen'];
function naarRing(widgets) {
  const lijst = widgets.filter((w) => w && typeof w === 'object');
  const aan = lijst.filter((w) => w.aan === true).map((w) => w.id);
  const zonderEten = (ids) => ids.filter((id) => !ETEN_WIDGETS.includes(id)).join();
  const eten = aan.filter((id) => ETEN_WIDGETS.includes(id)).length;
  const standaardOrde = zonderEten(aan) === zonderEten(OUDE_STANDAARD) && (!eten || aan.join() === OUDE_STANDAARD.join());
  const plek = lijst.findIndex((w) => w.aan === true && OUDE_WEEK.includes(w.id));
  const ring = { id: 'ring', aan: plek >= 0, maat: 'groot' };
  const rest = (l) => l.filter((w) => !OUDE_WEEK.includes(w.id));
  if (plek < 0) return [...rest(lijst), ring];
  return standaardOrde ? [ring, ...rest(lijst)] : [...rest(lijst.slice(0, plek)), ring, ...rest(lijst.slice(plek))];
}
export function normaliseer(opgeslagen) {
  if (!opgeslagen || !Array.isArray(opgeslagen.widgets)) return standaard();
  const bekend = new Set(WIDGETS.map(([id]) => id));
  const gezien = new Set();
  const widgets = [];
  for (const w of opgeslagen.versie >= 3 ? opgeslagen.widgets : naarRing(opgeslagen.widgets)) {
    if (!w || !bekend.has(w.id) || gezien.has(w.id)) continue;
    gezien.add(w.id);
    widgets.push({ id: w.id, aan: w.aan === true, maat: maatVan(w.id, w.maat) });
  }
  for (const [id] of WIDGETS) if (!gezien.has(id)) widgets.push({ id, aan: false, maat: 'groot' });
  // Aan eerst, in hun volgorde; daarna uit.
  return { versie: VERSIE, widgets: [...widgets.filter((w) => w.aan), ...widgets.filter((w) => !w.aan)] };
}

export const aanLijst = (indeling) => indeling.widgets.filter((w) => w.aan).map((w) => w.id);
export const maat = (indeling, id) => indeling.widgets.find((w) => w.id === id)?.maat || 'groot';

// Bouwt een indeling uit actieve id's en de uitgezette id's; het formaat van elke widget blijft bewaard.
function bouw(indeling, aanIds, uitIds) {
  const m = (id) => maat(indeling, id);
  return {
    versie: VERSIE,
    widgets: [...aanIds.map((id) => ({ id, aan: true, maat: m(id) })), ...uitIds.map((id) => ({ id, aan: false, maat: m(id) }))],
  };
}
const uitLijst = (indeling) => indeling.widgets.filter((w) => !w.aan).map((w) => w.id);

export function verplaats(indeling, id, naar) {
  const ids = aanLijst(indeling);
  const van = ids.indexOf(id);
  if (van < 0) return indeling;
  const doel = Math.max(0, Math.min(ids.length - 1, naar));
  ids.splice(van, 1);
  ids.splice(doel, 0, id);
  return bouw(indeling, ids, uitLijst(indeling));
}

// Uitgezet komt bovenaan de lijst Toevoegen.
export function zetUit(indeling, id) {
  return bouw(indeling, aanLijst(indeling).filter((x) => x !== id), [id, ...uitLijst(indeling).filter((x) => x !== id)]);
}

// Aangezet komt achteraan op Home.
export function zetAan(indeling, id) {
  return bouw(indeling, [...aanLijst(indeling).filter((x) => x !== id), id], uitLijst(indeling).filter((x) => x !== id));
}

// Wisselt tussen groot en klein; een widget die niet klein kan blijft groot.
export function wisselMaat(indeling, id) {
  return {
    versie: VERSIE,
    widgets: indeling.widgets.map((w) => (w.id === id ? { ...w, maat: maatVan(id, w.maat === 'klein' ? 'groot' : 'klein') } : w)),
  };
}

// Widgets over eten: uit als je je eten niet bijhoudt, en weer aan als je dat wel gaat doen.
export const ETEN_WIDGETS = ['avondeten', 'eiwit'];
export const metEten = (indeling, aan) => ETEN_WIDGETS.reduce((n, id) => (aan ? zetAan(n, id) : zetUit(n, id)), indeling);
