// De lichte spellaag: punten, level en Ritme. Alleen pure functies, zodat het los te testen is.
// Kernregel: de app straft nooit. Niets valt naar nul, een level daalt nooit en rust telt mee.
// Hier komen nooit gezondheidsgegevens (gewicht, taille, blessures) in: alleen wat je deed en de punten ervoor.
import { isoDatum, maandagVan, plusDagen, rustVoor, inSeconden, DUUR, FINISHER } from './plan.js';

export const PER_MINUUT = 0.5; // punten = zwaarte (MET) × minuten × 0,5
export const MET = { kracht: 6, finisher: 8 };
const LOOP_MET = [[8, 8.3], [10, 9.8], [12, 11.8]]; // [km per uur, MET]
export const RUST = { punten: 25, perWeek: 2, terug: 2 };
const LICHT = 1.5; // een lichte week heeft een derde minder sets en levert evenveel op
const DAGEN_RITME = 28;

const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};
const schuif = (iso, n) => isoDatum(plusDagen(datumVan(iso), n));
const dagenTussen = (a, b) => Math.round((datumVan(b) - datumVan(a)) / 86400000);
// De dag waar een training bij hoort, ook als de finisher pas na middernacht klaar was.
const dagVan = (r) => r.gepland || r.datum;

/* ---------- punten ---------- */

// MET van een loop. Tussen de meetpunten naar verhouding, daarbuiten met het tempo mee.
export function loopMet(km, minuten) {
  const v = (km * 60) / minuten;
  const eerste = LOOP_MET[0], laatste = LOOP_MET.at(-1);
  if (v <= eerste[0]) return (eerste[1] * v) / eerste[0];
  if (v >= laatste[0]) return (laatste[1] * v) / laatste[0];
  const i = LOOP_MET.findIndex(([s]) => v < s);
  const [v0, m0] = LOOP_MET[i - 1], [v1, m1] = LOOP_MET[i];
  return m0 + ((v - v0) / (v1 - v0)) * (m1 - m0);
}
export const loopPunten = ({ km, minuten }) => (km > 0 && minuten > 0 ? Math.round(loopMet(km, minuten) * minuten * PER_MINUUT) : 0);
export const FINISHER_PUNTEN = Math.round((MET.finisher * PER_MINUUT * FINISHER.rondes * (FINISHER.werk + FINISHER.rust)) / 60);

// Minuten van een krachttraining uit de afgevinkte sets, met dezelfde aannames als trainingsduur.
// Oudere regels hebben geen rusttijd: dan telt de rust die bij die herhalingen hoort.
export function krachtMinuten(regels, ex) {
  let sec = 0, laatste = 0;
  [...regels].sort((a, b) => a.tijdstempel - b.tijdstempel).forEach((r) => {
    const sets = (r.sets || []).filter((s) => s.klaar);
    if (!sets.length) return;
    const e = ex[r.oefening];
    const rust = r.rust ?? (e ? rustVoor(e, { max: Math.max(...sets.map((s) => s.herhalingen)) }) : 90);
    const per = e && inSeconden(e) ? 1 : DUUR.perHerhaling;
    sec += sets.reduce((n, s) => n + s.herhalingen * per + DUUR.klaarstaan + rust, 0) * (r.licht ? LICHT : 1);
    laatste = rust;
  });
  return Math.max(0, sec - laatste) / 60;
}

// Dagcurve: tot 250 telt alles, tot 500 de helft, daarboven een kwart, met 600 als maximum.
export const dagcurve = (n) => Math.round(Math.min(600, Math.min(n, 250) + Math.max(0, Math.min(n, 500) - 250) / 2 + Math.max(0, n - 500) / 4));

/* ---------- alle dagen ---------- */

// Gemiste dagen van een week (0 tot 6). Weken van voor versie 40 noemen een doorgeschoven dag alleen in `keuzes`.
export const gemisteDagen = ({ af, keuzes }) => new Set([...(af || []), ...(keuzes || []).map((k) => k.van)]);

/**
 * De punten van elke dag, als records voor de store `spel`: { id, datum, delen: [{ soort, wat, punten }], punten }.
 * plannen: bewaarde weken [{ week, dagen, af, keuzes }]. vandaag: jjjj-mm-dd.
 * eerder: wat er al in `spel` staat. Een rustdag van voor vandaag houdt zijn punten, ook als je week later verandert.
 */
export function dagen({ log, looplog, plannen, vandaag, ex, eerder = [] }) {
  const per = new Map();
  const erbij = (datum, deel) => deel.punten > 0 && per.set(datum, [...(per.get(datum) || []), deel]);
  const trainingen = new Map();
  log.forEach((r) => {
    if (r.soort === 'finisher') return;
    const s = `${dagVan(r)} ${r.training}`;
    trainingen.set(s, [...(trainingen.get(s) || []), r]);
  });
  trainingen.forEach((regels) => erbij(dagVan(regels[0]), { soort: 'kracht', wat: regels[0].training, punten: Math.round(MET.kracht * PER_MINUUT * krachtMinuten(regels, ex)) }));
  new Set(log.filter((r) => r.soort === 'finisher').map(dagVan)).forEach((d) => erbij(d, { soort: 'finisher', wat: '', punten: FINISHER_PUNTEN }));
  looplog.forEach((r) => erbij(r.datum, { soort: 'loop', wat: r.soort, punten: loopPunten(r) }));

  const actief = new Set(per.keys());
  const gegeven = new Set(eerder.filter((r) => r.datum && r.datum < vandaag && !actief.has(r.datum) && r.delen.some((d) => d.soort === 'rust')).map((r) => r.datum));
  const rust = (d) => erbij(d, { soort: 'rust', wat: '', punten: RUST.punten });
  gegeven.forEach(rust);
  plannen.forEach((p) => {
    let n = [...gegeven].filter((d) => d >= p.week && d <= schuif(p.week, 6)).length;
    const gemist = gemisteDagen(p);
    p.dagen.forEach((x, i) => {
      const d = schuif(p.week, i);
      // Een gemiste dag die is doorgeschoven, staat ook als rust in de week, maar was geen geplande rustdag.
      if (x !== 'rust' || gemist.has(i) || d > vandaag || actief.has(d) || gegeven.has(d) || n >= RUST.perWeek) return;
      if (![...Array(RUST.terug)].some((_, k) => actief.has(schuif(d, -k - 1)))) return;
      n++;
      rust(d);
    });
  });
  return [...per].sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([datum, delen]) => ({ id: datum, datum, delen, punten: dagcurve(delen.reduce((n, d) => n + d.punten, 0)) }));
}

/* ---------- level ---------- */

export const vanaf = (level) => Math.round(400 * level ** 1.6);
export function levelBij(punten) {
  let n = 0;
  while (punten >= vanaf(n + 1)) n++;
  return n;
}
// Hoe ver je bent naar het volgende level, van 0 tot 1. Na een correctie kan het totaal onder je level liggen.
export const deelNaarVolgend = (punten, level) => Math.max(0, Math.min(1, (punten - vanaf(level)) / (vanaf(level + 1) - vanaf(level))));

// De hele stand uit de logs en wat er al bewaard was. Het hoogste level blijft altijd staan.
export function stand(invoer) {
  const lijst = dagen(invoer);
  const punten = lijst.reduce((n, d) => n + d.punten, 0);
  const was = (invoer.eerder || []).find((r) => r.id === 'level')?.level || 0;
  return { dagen: lijst, punten, level: Math.max(was, levelBij(punten)) };
}
export const records = (s) => [...s.dagen, { id: 'level', level: s.level }];

// Wat er in de store moet veranderen om van `oud` naar `nieuw` te gaan.
export function wijzigingen(oud, nieuw) {
  const was = new Map(oud.map((r) => [r.id, JSON.stringify(r)]));
  const ids = new Set(nieuw.map((r) => r.id));
  return { zet: nieuw.filter((r) => was.get(r.id) !== JSON.stringify(r)), wis: oud.filter((r) => !ids.has(r.id)).map((r) => r.id) };
}

/* ---------- Ritme ---------- */

// Gemiddeld aantal actieve dagen per week over de laatste 28 dagen, of over de tijd sinds je eerste training of loop.
// Vandaag telt pas mee als je iets gedaan hebt, zodat Ritme 's ochtends niet even zakt.
export function ritme(log, looplog, vandaag) {
  const actief = new Set([...log.map(dagVan), ...looplog.map((r) => r.datum)].filter((d) => d <= vandaag));
  if (!actief.size) return null;
  const eind = actief.has(vandaag) ? vandaag : schuif(vandaag, -1);
  const eerste = [...actief].sort()[0];
  const lengte = Math.max(7, Math.min(DAGEN_RITME, dagenTussen(eerste, eind) + 1));
  const begin = schuif(eind, 1 - lengte);
  return Math.round(([...actief].filter((d) => d >= begin).length * 70) / lengte) / 10;
}

// De punten van deze week, per dag.
export const weekPunten = (lijst, nu) => {
  const ma = isoDatum(maandagVan(nu));
  return lijst.filter((d) => d.datum >= ma && d.datum <= schuif(ma, 6));
};
