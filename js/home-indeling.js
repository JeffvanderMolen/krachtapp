// Indeling van Home: welke widgets aan staan en in welke volgorde. Zonder schermcode, zodat het te testen is.
// Bewaard in de instellingen onder de sleutel 'home-indeling' als { versie, widgets: [{ id, aan }] }.

export const SLEUTEL = 'home-indeling';
export const VERSIE = 1;

// Alle widgets, met een vaste id. Nieuwe widgets komen hier achteraan bij.
export const WIDGETS = [
  ['taille', 'Taille', 'Hoofdgetal met trend sinds de start'],
  ['vandaag', 'Vandaag', 'Training van vandaag met Start'],
  ['weekritme', 'Weekritme', 'De week als strip, met je reeks'],
  ['avondeten', 'Avondeten', 'Wat er vanavond op tafel staat'],
  ['eiwit', 'Eiwit', 'Eiwit vandaag tegen je doel'],
  ['volgende-stap', 'Volgende stap', 'Welke oefening zwaarder wordt'],
  ['nog-te-doen', 'Nog te doen', 'Wat nergens anders bij past'],
  ['gewicht', 'Gewicht', 'Weekgemiddelde, 3 keer per week wegen'],
  ['stappen', 'Stappen', 'Gisteren, doel 8.000 tot 10.000'],
  ['hardlopen', 'Hardlopen', 'Kilometers en lopen deze week'],
];
export const NAAM = Object.fromEntries(WIDGETS.map(([id, naam]) => [id, naam]));
export const UITLEG = Object.fromEntries(WIDGETS.map(([id, , uitleg]) => [id, uitleg]));

// Standaard aan, in deze volgorde. Volgende stap staat standaard uit (staat al in het trainingsscherm).
export const STANDAARD = ['taille', 'vandaag', 'weekritme', 'avondeten', 'eiwit', 'nog-te-doen'];

export function standaard() {
  const aan = STANDAARD.map((id) => ({ id, aan: true }));
  const uit = WIDGETS.map(([id]) => id).filter((id) => !STANDAARD.includes(id)).map((id) => ({ id, aan: false }));
  return { versie: VERSIE, widgets: [...aan, ...uit] };
}

// Migratie: maakt van elke opgeslagen waarde (ook leeg, kapot of een oudere versie) een geldige indeling.
// Onbekende id's vallen weg, dubbele tellen één keer, en widgets die er later bij kwamen staan achteraan uit.
export function normaliseer(opgeslagen) {
  if (!opgeslagen || !Array.isArray(opgeslagen.widgets)) return standaard();
  const bekend = new Set(WIDGETS.map(([id]) => id));
  const gezien = new Set();
  const widgets = [];
  for (const w of opgeslagen.widgets) {
    if (!w || !bekend.has(w.id) || gezien.has(w.id)) continue;
    gezien.add(w.id);
    widgets.push({ id: w.id, aan: w.aan === true });
  }
  for (const [id] of WIDGETS) if (!gezien.has(id)) widgets.push({ id, aan: false });
  // Aan eerst, in hun volgorde; daarna uit.
  return { versie: VERSIE, widgets: [...widgets.filter((w) => w.aan), ...widgets.filter((w) => !w.aan)] };
}

export const aanLijst = (indeling) => indeling.widgets.filter((w) => w.aan).map((w) => w.id);

// Zet de actieve widgets in een nieuwe volgorde (lijst van id's). Uitgezette blijven achteraan.
function metVolgorde(indeling, ids) {
  const uit = indeling.widgets.filter((w) => !w.aan);
  return { versie: VERSIE, widgets: [...ids.map((id) => ({ id, aan: true })), ...uit] };
}

export function verplaats(indeling, id, naar) {
  const ids = aanLijst(indeling);
  const van = ids.indexOf(id);
  if (van < 0) return indeling;
  const doel = Math.max(0, Math.min(ids.length - 1, naar));
  ids.splice(van, 1);
  ids.splice(doel, 0, id);
  return metVolgorde(indeling, ids);
}

export function zetUit(indeling, id) {
  const ids = aanLijst(indeling).filter((x) => x !== id);
  const uit = [{ id, aan: false }, ...indeling.widgets.filter((w) => !w.aan && w.id !== id)];
  return { versie: VERSIE, widgets: [...ids.map((x) => ({ id: x, aan: true })), ...uit] };
}

export function zetAan(indeling, id) {
  const ids = [...aanLijst(indeling).filter((x) => x !== id), id];
  const uit = indeling.widgets.filter((w) => !w.aan && w.id !== id);
  return { versie: VERSIE, widgets: [...ids.map((x) => ({ id: x, aan: true })), ...uit] };
}
