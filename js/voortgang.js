// Rekenwerk voor het scherm Voortgang. Alleen pure functies, zodat het los te testen is.
import { maandagVan, plusDagen, isoDatum, tailleReeks, bestePrestatie, logSleutel } from './plan.js';

export const AANTAL_WEKEN = 12;
// Een week telt mee voor de reeks bij minstens zoveel krachttrainingen (de laagste modus).
export const REEKS_MINIMUM = 2;

const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};
const weekVan = (iso) => isoDatum(maandagVan(datumVan(iso)));

// De maandagen van de laatste n weken, oudste eerst, deze week als laatste.
export function weken(nu, n = AANTAL_WEKEN) {
  const ma = maandagVan(nu);
  return Array.from({ length: n }, (_, i) => isoDatum(plusDagen(ma, (i - n + 1) * 7)));
}

// Weekgemiddelde van het gewicht, of null als er die week niet gewogen is.
export function gewichtPerWeek(lichaam, wk) {
  return wk.map((w) => {
    const g = lichaam.filter((r) => r.gewicht > 0 && weekVan(r.datum) === w).map((r) => r.gewicht);
    return { week: w, waarde: g.length ? g.reduce((a, b) => a + b, 0) / g.length : null };
  });
}

// De taillemeting van elke week (de laatste van die week), of null.
export function taillePerWeek(lichaam, wk) {
  const per = new Map(tailleReeks(lichaam).map((r) => [r.week, r.taille]));
  return wk.map((w) => ({ week: w, waarde: per.get(w) ?? null }));
}

// Aantal krachttrainingen per week: verschillende dagen met gelogde sets, zonder finishers.
export function trainingenPerWeek(log, wk) {
  const dagen = new Map(wk.map((w) => [w, new Set()]));
  log.forEach((r) => {
    if (r.soort === 'finisher' || !r.sets?.some((s) => s.klaar)) return;
    dagen.get(weekVan(r.datum))?.add(r.datum);
  });
  return wk.map((w) => ({ week: w, waarde: dagen.get(w).size }));
}

// Weken op rij met genoeg krachttrainingen. Deze week telt mee als hij al vol is,
// maar breekt de reeks niet zolang hij nog loopt.
export function trainingsreeks(perWeek, minimum = REEKS_MINIMUM) {
  let n = 0;
  for (let i = perWeek.length - 1; i >= 0; i--) {
    const ok = perWeek[i].waarde >= minimum;
    if (ok) n++;
    else if (i === perWeek.length - 1) continue;
    else break;
  }
  return n;
}

// Kilometers hardlopen per week.
export function kmPerWeek(looplog, wk) {
  const km = new Map(wk.map((w) => [w, 0]));
  looplog.forEach((r) => {
    const w = weekVan(r.datum);
    if (km.has(w)) km.set(w, km.get(w) + (r.km || 0));
  });
  return wk.map((w) => ({ week: w, waarde: Math.round(km.get(w) * 10) / 10 }));
}

// De spiergroepen uit de oefeningen samengevoegd tot een handvol hoofdgroepen.
export const HOOFDGROEPEN = ['Benen', 'Billen en hamstrings', 'Borst', 'Rug', 'Schouders', 'Core', 'Hele lichaam'];
export function hoofdgroep(groep = '') {
  const g = groep.toLowerCase();
  if (g.startsWith('billen') || g.startsWith('hamstrings')) return 'Billen en hamstrings';
  if (g.startsWith('benen') || g.startsWith('voorkant')) return 'Benen';
  if (g.startsWith('borst')) return 'Borst';
  if (g.startsWith('rug')) return 'Rug';
  if (g.startsWith('schouders')) return 'Schouders';
  if (g.startsWith('core')) return 'Core';
  return 'Hele lichaam';
}

// Afgevinkte sets per hoofdgroep in één week, in vaste volgorde. Alleen groepen met sets.
export function setsPerGroep(log, ex, week) {
  const tel = new Map(HOOFDGROEPEN.map((g) => [g, 0]));
  log.forEach((r) => {
    if (r.soort === 'finisher' || weekVan(r.datum) !== week || !ex[r.oefening]) return;
    const g = hoofdgroep(ex[r.oefening].groep);
    tel.set(g, tel.get(g) + r.sets.filter((s) => s.klaar).length);
  });
  return HOOFDGROEPEN.map((g) => ({ groep: g, sets: tel.get(g) }));
}

// Beste set per oefening die je ooit deed, met de datum waarop je hem haalde. Op naam gesorteerd.
export function besteSets(log, ex) {
  // Per oefening en per plek: gewichten thuis zijn andere spullen dan die in de sportschool.
  const per = new Map();
  log.forEach((r) => {
    if (r.soort === 'finisher' || !ex[r.oefening]) return;
    const s = logSleutel(ex[r.oefening], r.plek);
    per.set(s, [...(per.get(s) || []), r]);
  });
  return [...per]
    .map(([sleutel, regels]) => {
      const id = regels[0].oefening;
      const e = ex[id];
      const best = bestePrestatie(e, regels);
      if (!best) return null;
      // De eerste keer dat deze prestatie gehaald werd.
      const keer = regels
        .filter((r) => r.sets.some((s) => s.klaar && s.herhalingen === best.herh && (e.lichaamsgewicht || s.kg === best.kg)))
        .sort((a, b) => (a.datum < b.datum ? -1 : 1))[0];
      return { id, plek: sleutel === id ? '' : regels[0].plek, naam: e.naam, groep: hoofdgroep(e.groep), ...best, datum: keer?.datum || '' };
    })
    .filter(Boolean)
    .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

// Verschil tussen de eerste en laatste waarde in een reeks met gaten.
export function verschil(reeks) {
  const w = reeks.filter((r) => r.waarde != null);
  if (w.length < 2) return null;
  return { van: w[0], tot: w[w.length - 1], delta: w[w.length - 1].waarde - w[0].waarde };
}
