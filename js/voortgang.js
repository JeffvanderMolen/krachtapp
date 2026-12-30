// Rekenwerk voor het scherm Voortgang. Alleen pure functies, zodat het los te testen is.
import { maandagVan, plusDagen, isoDatum, tailleReeks, bestePrestatie, logSleutel, isTraining, isLoop, zonderVooruitgang, STILSTAND, BLOKWEKEN, LICHTE_WEEK } from './plan.js';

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

// Aantal krachttrainingen per week: verschillende dagen met gelogde sets, zonder finishers en gedeeltelijke trainingen.
export function trainingenPerWeek(log, wk) {
  const dagen = new Map(wk.map((w) => [w, new Set()]));
  log.forEach((r) => {
    if (r.soort === 'finisher' || r.deel || !r.sets?.some((s) => s.klaar)) return;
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

/* ---------- blokrapport ---------- */

const plus = (iso, n) => isoDatum(plusDagen(datumVan(iso), n));

// De laatste dag van een blok: na 8 weken, of eerder als er al een nieuw blok begon.
export const blokEind = (start, volgende = '') => {
  const vol = plus(start, BLOKWEKEN * 7 - 1);
  return volgende && plus(volgende, -1) < vol ? plus(volgende, -1) : vol;
};

// Eerdere blokken plus het huidige, genummerd, oudste eerst. klaar: de laatste dag is voorbij.
export function blokken(eerdere, blokstart, vandaag) {
  return [...eerdere.filter((b) => b.start !== blokstart), { start: blokstart, eind: blokEind(blokstart), nu: true }]
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .map((b, i) => ({ ...b, nummer: i + 1, klaar: vandaag > b.eind }));
}

// Alles voor het rapport van één blok {start, eind}. plannen: de bewaarde weekplannen.
// vasteWeek: de week uit het profiel, voor weken waarin de app niet open is geweest.
export function blokRapport(b, { log, lichaam, looplog, plannen, vasteWeek, sinds = '', vandaag, ex }) {
  const tot = vandaag < b.eind ? vandaag : b.eind;
  const wk = [];
  for (let w = b.start; w <= tot; w = plus(w, 7)) wk.push(w);
  const binnen = (iso) => iso >= b.start && iso <= b.eind;

  // Eerste en laatste waarde. De maandagmeting vlak na het blok hoort er nog bij.
  const verloop = (reeks) => {
    const v = reeks.filter((r) => r.waarde != null);
    if (!v.length) return null;
    const eind = v[v.length - 1].waarde;
    return v.length < 2 ? { van: null, tot: eind, delta: 0 } : { van: v[0].waarde, tot: eind, delta: eind - v[0].waarde };
  };
  const metingen = lichaam
    .filter((r) => r.taille > 0 && r.datum >= b.start && r.datum <= plus(b.eind, 1))
    .sort((x, y) => (x.datum < y.datum ? -1 : 1))
    .map((r) => ({ waarde: r.taille }));

  // Kracht: per oefening op dezelfde spullen de eerste en de laatste gewone training.
  const lichteWeek = plus(b.start, (LICHTE_WEEK - 1) * 7);
  const isLicht = (r) => r.licht ?? weekVan(r.datum) === lichteWeek;
  const per = new Map();
  [...log].sort((x, y) => x.tijdstempel - y.tijdstempel).forEach((r) => {
    if (r.soort === 'finisher' || !ex[r.oefening] || r.datum > b.eind || !r.sets.some((s) => s.klaar)) return;
    const s = logSleutel(ex[r.oefening], r.plek);
    per.set(s, [...(per.get(s) || []), r]);
  });
  const kracht = [], stil = [];
  for (const [sleutel, regels] of per) {
    const id = regels[0].oefening, e = ex[id];
    const plek = sleutel === id ? '' : regels[0].plek;
    const gewoon = regels.filter((r) => binnen(r.datum) && !r.lichter && !isLicht(r));
    if (!gewoon.length) continue;
    if (gewoon.length > 1) {
      const van = bestePrestatie(e, [gewoon[0]]), eind = bestePrestatie(e, [gewoon[gewoon.length - 1]]);
      if (van && eind) {
        const dKg = eind.kg - van.kg, dHerh = eind.herh - van.herh;
        // Volgorde: de grootste stijger in procenten. Bij gelijk gewicht tellen herhalingen mee, een stuk lichter.
        const score = dKg ? dKg / Math.max(van.kg, 1) : dHerh / (30 + van.herh);
        kracht.push({ id, plek, van, tot: eind, dKg, dHerh, score });
      }
    }
    // Stilstand alleen bij oefeningen die je aan het eind nog deed.
    if (gewoon[gewoon.length - 1].datum > plus(tot, -21) && zonderVooruitgang(regels, isLicht) >= STILSTAND) stil.push({ id, plek });
  }
  kracht.sort((x, y) => y.score - x.score || ex[x.id].naam.localeCompare(ex[y.id].naam, 'nl'));

  // Gepland en gedaan. Vandaag telt pas als gepland zodra het gedaan is.
  const getraind = new Set(log.filter((r) => r.soort !== 'finisher' && !r.deel && binnen(r.datum) && r.sets?.some((s) => s.klaar)).map((r) => r.datum));
  const lopen = looplog.filter((r) => binnen(r.datum));
  const gelopen = new Set(lopen.map((r) => r.datum));
  const plan = { trainingen: 0, lopen: 0 };
  wk.forEach((w) => {
    const dagen = plannen.find((p) => p.week === w)?.dagen || vasteWeek;
    dagen.forEach((x, i) => {
      const d = plus(w, i);
      if (d < sinds || d > tot) return;
      if (isTraining(x) && (d < vandaag || getraind.has(d))) plan.trainingen++;
      if (isLoop(x) && (d < vandaag || gelopen.has(d))) plan.lopen++;
    });
  });
  return {
    weken: wk.length,
    taille: verloop(metingen),
    gewicht: verloop(gewichtPerWeek(lichaam, wk)),
    kracht,
    stil,
    trainingen: { gedaan: getraind.size, gepland: plan.trainingen },
    lopen: { gedaan: lopen.length, gepland: plan.lopen, km: lopen.reduce((a, r) => a + (r.km || 0), 0) },
  };
}
