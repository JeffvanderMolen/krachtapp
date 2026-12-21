// Weekplan, trainingen en progressie.
// Alleen rekenwerk: geen scherm en geen opslag. Zo blijft het makkelijk te testen.

export const DAGEN = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
export const DAGNAMEN = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];

export const isTraining = (x) => x === 'A' || x === 'B' || x === 'C';
export const isLoop = (x) => x === 'run-rustig' || x === 'run-lang';

/* ---------- datums ---------- */

export function maandagVan(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}
export const dagIndex = (d) => (d.getDay() + 6) % 7;
export function plusDagen(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export const isoDatum = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ISO-weeknummer (week begint op maandag, week 1 bevat de eerste donderdag)
export function weekNummer(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const jan1 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - jan1) / 86400000 + 1) / 7);
}

/* ---------- weekplan ---------- */

export function standaardWeek(data, modus) {
  return [...data.weekplan[String(modus)]];
}

// Tot versie 14 stond de lange loop in modus 3 op zaterdag, direct na Kracht C.
// Een opgeslagen week die nog precies zo is, krijgt de nieuwe standaard.
const OUDE_STANDAARD_3 = ['A', 'run-rustig', 'B', 'rust', 'C', 'run-lang', 'rust'];
export const isOudeStandaard = (dagen) => dagen.length === 7 && dagen.every((x, i) => x === OUDE_STANDAARD_3[i]);

// Verwissel wat er op twee dagen staat. Geeft een nieuwe week terug.
export function verplaats(week, van, naar) {
  const w = [...week];
  [w[van], w[naar]] = [w[naar], w[van]];
  return w;
}

export function label(x) {
  if (isTraining(x)) return `Kracht ${x}`;
  if (x === 'run-rustig') return 'Rustige loop';
  if (x === 'run-lang') return 'Lange loop';
  return 'Rust';
}

// Waarschuwing (geen blokkade): lange loop op de dag na training A of C.
export function waarschuwingen(week) {
  const lijst = [];
  week.forEach((x, i) => {
    if (x === 'run-lang' && i > 0 && (week[i - 1] === 'A' || week[i - 1] === 'C')) {
      lijst.push({
        dag: i,
        tekst: `De lange loop op ${DAGNAMEN[i]} valt direct na Kracht ${week[i - 1]}. Dat kan, maar je benen zijn dan nog moe.`,
      });
    }
  });
  return lijst;
}

/* ---------- trainingen ---------- */

// Oefeningen van een training.
// - Modus 2: de eerste twee oefeningen van A en B krijgen één extra set.
// - Lichte week (week 5 van het blok): een derde minder sets, afgerond.
// - Alternatieven: na week 8 kan Jeffrey een blok met de alternatieven kiezen.
export function oefeningenVoor(data, letter, modus, opties = {}) {
  const t = data.trainingen[letter];
  return t.oefeningen.map((o, i) => {
    let sets = o.sets + (modus === 2 && letter !== 'C' && i < 2 ? 1 : 0);
    if (opties.licht) sets = Math.max(1, Math.round((sets * 2) / 3));
    const id = opties.alternatieven && data.ex?.[o.id]?.alt ? data.ex[o.id].alt : o.id;
    return { ...o, id, sets };
  });
}

export function soortApparaat(ex) {
  if (ex.lichaamsgewicht) return 'lichaam';
  const a = ex.apparaat.toLowerCase();
  if (a.includes('stang')) return 'stang';
  if (a.includes('dumbbell')) return 'dumbbell';
  if (a.includes('machine') || a.includes('kabel')) return 'machine';
  return 'anders';
}

// Instelbare startgewichten en machinestap. De stang staat vast: leeg is 20 kg, per keer 2,5 kg.
export const STANDAARD_GEWICHTEN = { dumbbell: 8, machine: 10, machinestap: 5 };
let gewichten = { ...STANDAARD_GEWICHTEN };
export function stelGewichtenIn(g) {
  gewichten = { ...STANDAARD_GEWICHTEN, ...(g || {}) };
}

export function stapGrootte(ex) {
  return { stang: 2.5, dumbbell: 2, machine: gewichten.machinestap, lichaam: 0, anders: 1 }[soortApparaat(ex)];
}

export function startGewicht(ex) {
  return { stang: 20, dumbbell: gewichten.dumbbell, machine: gewichten.machine, lichaam: 0, anders: 0 }[soortApparaat(ex)];
}

/* ---------- blok van 8 weken ---------- */

export const BLOKWEKEN = 8;
export const LICHTE_WEEK = 5;

// Week van het blok (1 is de eerste week). Groter dan 8 betekent: tijd voor een nieuw blok.
export function blokWeek(blokstartIso, maandag) {
  const [j, m, d] = blokstartIso.split('-').map(Number);
  const start = new Date(j, m - 1, d);
  return Math.floor(Math.round((maandag - start) / 86400000) / 7) + 1;
}

/* ---------- gemiste training schuift door ---------- */

// Een training op een dag die al voorbij is en niet gedaan, schuift naar de eerstvolgende
// rustdag vanaf vandaag. Is er geen rustdag meer deze week, dan blijft hij staan.
export function schuifDoor(week, vandaagIdx, gedaan) {
  let w = [...week];
  const verschoven = [];
  for (let i = 0; i < vandaagIdx; i++) {
    if (!isTraining(w[i]) || gedaan.has(i)) continue;
    const j = w.findIndex((x, k) => k >= vandaagIdx && x === 'rust');
    if (j < 0) break;
    verschoven.push({ letter: w[i], van: i, naar: j });
    w = verplaats(w, i, j);
  }
  return { week: w, verschoven };
}

/* ---------- lichaam: taille, gewicht, stappen ---------- */

const metingenIn = (lichaam, maandag) => {
  const van = isoDatum(maandag);
  const tot = isoDatum(plusDagen(maandag, 6));
  return lichaam.filter((r) => r.datum >= van && r.datum <= tot);
};

export function gemiddeldGewicht(lichaam, maandag) {
  const g = metingenIn(lichaam, maandag).filter((r) => r.gewicht > 0).map((r) => r.gewicht);
  return g.length ? { kg: g.reduce((a, b) => a + b, 0) / g.length, aantal: g.length } : null;
}

// Per week de laatste taillemeting, oudste eerst.
export function tailleReeks(lichaam) {
  const perWeek = new Map();
  [...lichaam]
    .filter((r) => r.taille > 0)
    .sort((a, b) => (a.datum < b.datum ? -1 : 1))
    .forEach((r) => {
      const [j, m, d] = r.datum.split('-').map(Number);
      perWeek.set(isoDatum(maandagVan(new Date(j, m - 1, d))), { week: isoDatum(maandagVan(new Date(j, m - 1, d))), datum: r.datum, taille: r.taille });
    });
  return [...perWeek.values()];
}

// Melding als het gewicht sneller zakt dan 1 procent per week.
export function tempoMelding(lichaam, maandag) {
  const nu = gemiddeldGewicht(lichaam, maandag);
  const vorig = gemiddeldGewicht(lichaam, plusDagen(maandag, -7));
  if (!nu || !vorig) return '';
  const procent = ((vorig.kg - nu.kg) / vorig.kg) * 100;
  if (procent > 1) {
    return `Je weekgemiddelde zakte ${String(procent.toFixed(1)).replace('.', ',')} procent. Dat is sneller dan 1 procent per week en kost spier en kracht. Eet wat meer.`;
  }
  return '';
}

// Zakt de taille 3 weken op rij niet, stel dan een kleine aanpassing voor.
// Vergelijkt de laatste meting met die van 3 weken eerder, zodat één uitschieter niet telt.
export function tailleStilstand(reeks) {
  if (reeks.length < 4) return '';
  const nu = reeks[reeks.length - 1].taille;
  const toen = reeks[reeks.length - 4].taille;
  return nu < toen
    ? ''
    : 'Je taille zakt al 3 weken niet. Maak de portie koolhydraten bij het avondeten wat kleiner, of zet er 2.000 stappen per dag bij.';
}

export const STAPPENDOEL = [8000, 10000];

/* ---------- invoer ---------- */

// Leest een getal zoals "98,5" of "98.5". Geeft null bij lege of ongeldige invoer.
export function getal(tekst) {
  const t = String(tekst ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const inSeconden = (ex) => ex.eenheid === 's';

/**
 * Voorstel voor vandaag volgens dubbele progressie.
 * doel: { sets, min, max }. vorige: { sets: [{ kg, herh }] } of null.
 */
export function voorstel(ex, doel, vorige) {
  const soort = soortApparaat(ex);
  if (!vorige || !vorige.sets.length) {
    const startKg = startGewicht(ex);
    let tekst = 'Eerste keer: kies een licht gewicht en voel hoe het gaat.';
    if (soort === 'stang') tekst = 'Eerste keer: start met de lege stang (20 kg) en bouw op.';
    if (soort === 'lichaam') tekst = 'Eerste keer: kijk wat je haalt met goede techniek.';
    return { kg: startKg, herh: inSeconden(ex) ? doel.min : doel.max, tekst, omhoog: false, vorigeTekst: "" };
  }
  const sets = vorige.sets;
  const alles = sets.length >= doel.sets && sets.every((s) => s.herh >= doel.max);
  const vorigeTekst =
    (soort === 'lichaam' ? '' : `${kg(sets[0].kg)} kg × `) +
    sets.map((s) => s.herh + (inSeconden(ex) ? ' s' : '')).join(', ');

  if (soort === 'lichaam') {
    const beste = Math.max(...sets.map((s) => s.herh));
    if (inSeconden(ex)) {
      return alles
        ? { kg: 0, herh: beste + 5, tekst: 'Alles gehaald, dus vandaag 5 seconden langer.', omhoog: true, vorigeTekst }
        : { kg: 0, herh: beste, tekst: 'Probeer vandaag iets langer vol te houden.', omhoog: false, vorigeTekst };
    }
    return alles
      ? { kg: 0, herh: beste + 1, tekst: 'Alles gehaald, dus vandaag 1 à 2 herhalingen meer.', omhoog: true, vorigeTekst }
      : { kg: 0, herh: beste, tekst: 'Probeer vandaag meer herhalingen dan vorige keer.', omhoog: false, vorigeTekst };
  }

  const vorigKg = sets[0].kg;
  return alles
    ? { kg: vorigKg + stapGrootte(ex), herh: doel.min, tekst: 'Alles gehaald, dus zwaarder.', omhoog: true, vorigeTekst }
    : { kg: vorigKg, herh: doel.max, tekst: 'Zelfde gewicht, probeer meer herhalingen.', omhoog: false, vorigeTekst };
}

export function veiligheidsTip(ex) {
  if (!/stang in rek/i.test(ex.apparaat)) return '';
  const tip = ex.tips.find((t) => /veiligheidsstang/i.test(t));
  return tip || 'Zet de veiligheidsstangen van het rek net onder je laagste punt.';
}

export function videoLink(ex) {
  return ex.videoUrl || 'https://www.youtube.com/results?search_query=' + encodeURIComponent(ex.video);
}

/* ---------- opmaak ---------- */

export function kg(n) {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
export function tijd(sec) {
  const s = Math.max(0, Math.round(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
export function bereik(o) {
  return o.min === o.max ? String(o.min) : `${o.min}–${o.max}`;
}

/* ---------- records ---------- */

// Beste prestatie ooit bij een oefening: het zwaarste gewicht, en bij gelijk gewicht de meeste herhalingen.
// Bij oefeningen met eigen gewicht (of seconden) telt alleen het aantal.
export function bestePrestatie(ex, log, extra = []) {
  let best = null;
  const bekijk = (kg, herh) => {
    if (!(herh > 0)) return;
    if (ex.lichaamsgewicht) {
      if (!best || herh > best.herh) best = { kg: 0, herh };
    } else if (!best || kg > best.kg || (kg === best.kg && herh > best.herh)) {
      best = { kg, herh };
    }
  };
  log.forEach((r) => {
    if (r.oefening !== ex.id || r.soort === 'finisher') return;
    r.sets.forEach((s) => s.klaar && bekijk(s.kg, s.herhalingen));
  });
  extra.forEach((s) => bekijk(s.kg, s.herh));
  return best;
}

// Is deze set een nieuw record? De eerste keer telt niet: dan is er nog niets te verbeteren.
export function recordTekst(ex, best, set) {
  if (!best || !(set.herh > 0)) return '';
  const sec = inSeconden(ex);
  if (ex.lichaamsgewicht) {
    return set.herh > best.herh ? `Nieuw record · ${set.herh}${sec ? ' seconden' : ' herhalingen'}` : '';
  }
  if (set.kg > best.kg || (set.kg === best.kg && set.herh > best.herh)) {
    return `Nieuw record · ${kg(set.kg)} kg × ${set.herh}`;
  }
  return '';
}

/* ---------- finisher ---------- */

// Na Kracht A en C: 4 rondes van 60 seconden werk en 30 seconden rust, na 5 seconden klaarmaken.
export const FINISHER = { rondes: 4, werk: 60, rust: 30, klaarmaken: 5, oefeningen: ['db-swing', 'walking-lunge'] };
export const heeftFinisher = (letter) => letter === 'A' || letter === 'C';

// Waar staat de intervaltimer nu? Werkt met de starttijd, zodat hij klopt na een tijd op de achtergrond.
export function finisherFase(start, nu) {
  const { rondes, werk, rust, klaarmaken } = FINISHER;
  let t = (nu - start) / 1000;
  if (t < klaarmaken) return { fase: 'klaarmaken', ronde: 1, over: klaarmaken - t, duur: klaarmaken };
  t -= klaarmaken;
  const ronde = Math.floor(t / (werk + rust));
  if (ronde >= rondes) return { fase: 'klaar', ronde: rondes, over: 0, duur: 0 };
  const inRonde = t - ronde * (werk + rust);
  return inRonde < werk
    ? { fase: 'werk', ronde: ronde + 1, over: werk - inRonde, duur: werk }
    : { fase: 'rust', ronde: ronde + 1, over: werk + rust - inRonde, duur: rust };
}

/* ---------- trainingsduur ---------- */

// Geschatte duur van een training, in minuten, inclusief rust en eventueel de finisher.
// Aanname per set: 3 seconden per herhaling plus 15 seconden om klaar te gaan staan.
// Na elke set volgt de rust van de oefening, behalve na de allerlaatste set.
export const DUUR = { perHerhaling: 3, klaarstaan: 15 };
export function trainingsduur(lijst, exVan, letter) {
  let sec = 0;
  let sets = 0;
  lijst.forEach((o) => {
    const gem = (o.min + o.max) / 2;
    const set = inSeconden(exVan(o.id)) ? gem : gem * DUUR.perHerhaling;
    sec += o.sets * (set + DUUR.klaarstaan + o.rust);
    sets += o.sets;
  });
  if (lijst.length) sec -= lijst[lijst.length - 1].rust;
  const kracht = Math.round(sec / 60);
  const fin = heeftFinisher(letter) ? Math.round((FINISHER.klaarmaken + FINISHER.rondes * (FINISHER.werk + FINISHER.rust)) / 60) : 0;
  return { kracht, finisher: fin, totaal: kracht + fin, sets };
}

/* ---------- lopen ---------- */

export const LOOP_SOORTEN = [['rustig', 'Rustig'], ['lang', 'Lang']];

// Tempo in minuten per km, als "6:12". Null als het niet te berekenen is.
export function tempo(km, minuten) {
  if (!(km > 0) || !(minuten > 0)) return null;
  const sec = Math.round((minuten * 60) / km);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export const loopVan = (looplog, iso) => looplog.find((r) => r.datum === iso) || null;

// Controle van een ingevulde loop. Geeft een foutmelding of null.
export function controleerLoop(km, minuten) {
  if (km == null || minuten == null) return 'Vul de afstand en de tijd in.';
  if (km < 0.5 || km > 60) return 'Afstand lijkt niet te kloppen. Vul kilometers in, bijvoorbeeld 5,2.';
  if (minuten < 3 || minuten > 480) return 'Tijd lijkt niet te kloppen. Vul minuten in, bijvoorbeeld 34.';
  const sec = (minuten * 60) / km;
  if (sec < 150 || sec > 1200) return 'Afstand en tijd passen niet bij elkaar. Kijk ze nog even na.';
  return null;
}

/* ---------- herinneringen in de app ---------- */

// Wat staat er open vandaag? Alleen wat sinds het eerste gebruik had moeten gebeuren.
// Geeft [{soort: taille | gewicht | loop | stappen, tekst, sub, datum?, plan?}]
export function openstaand({ nu, week, lichaam, looplog, sinds }) {
  const vi = dagIndex(nu);
  const ma = maandagVan(nu);
  const maIso = isoDatum(ma);
  const vandaagIso = isoDatum(nu);
  const gisterIso = isoDatum(plusDagen(nu, -1));
  const dezeWeek = metingenIn(lichaam, ma).filter((r) => r.datum <= vandaagIso);
  const uit = [];
  // Taille hoort op maandag. Op maandag zelf vraagt de taillekaart erom; daarna staat hij hier.
  if (vi >= 1 && maIso >= sinds && !dezeWeek.some((r) => r.taille != null)) {
    uit.push({ soort: 'taille', tekst: 'Taille meten', sub: 'Deze week nog niet gedaan. Op navelhoogte en nuchter.' });
  }
  // Gewicht 3 keer per week: na maandag 1, na woensdag 2, na vrijdag 3.
  const gewogen = dezeWeek.filter((r) => r.gewicht != null).length;
  const nodig = vi >= 4 ? 3 : vi >= 2 ? 2 : 1;
  if (gewogen < nodig && !dezeWeek.some((r) => r.datum === vandaagIso && r.gewicht != null)) {
    uit.push({ soort: 'gewicht', tekst: 'Gewicht wegen', sub: `${gewogen} van 3 deze week` });
  }
  // Lopen van eerder deze week die nog niet zijn ingevuld.
  week.forEach((x, i) => {
    const d = isoDatum(plusDagen(ma, i));
    if (i < vi && isLoop(x) && d >= sinds && !looplog.some((r) => r.datum === d)) {
      uit.push({ soort: 'loop', tekst: `Loop van ${DAGNAMEN[i]} invullen`, sub: x === 'run-lang' ? 'Lange loop' : 'Rustige loop', datum: d, plan: x });
    }
  });
  // Stappen van gisteren.
  if (gisterIso >= sinds && !lichaam.some((r) => r.datum === gisterIso && r.stappen != null)) {
    uit.push({ soort: 'stappen', tekst: 'Stappen van gisteren invullen', sub: 'Doel 8.000 tot 10.000', datum: gisterIso });
  }
  return uit;
}

// Een getal uit een link, ook als een iOS-opdracht het opmaakt als 8.412, 8,412 of 8412,0.
export function leesStappen(tekst) {
  let s = String(tekst);
  try { s = decodeURIComponent(s); } catch { /* geen geldige codering: neem de tekst zoals hij is */ }
  s = s.replace(/\s/g, '');
  s = s.replace(/[.,](?=\d{3}(?:\D|$))/g, ''); // scheidingsteken voor duizendtallen
  s = s.replace(/[.,]\d*$/, ''); // decimalen weg
  return /^\d+$/.test(s) ? Number(s) : null;
}

// Stappen uit wat er op het klembord staat: een kaal getal ("8412", "8.412 stappen")
// of de oude link (...#stappen=8412). Geeft null als er geen aantal in staat.
export function stappenUitTekst(tekst) {
  const t = String(tekst || '');
  const link = /stappen=([^&\s]+)/.exec(t);
  if (link) return leesStappen(link[1]);
  const getal = /\d[\d.,\u00a0 ]*/.exec(t);
  return getal ? leesStappen(getal[0].trim()) : null;
}

// Stappen van meerdere dagen uit het klembord: één regel per dag met een datum en een aantal,
// bijvoorbeeld "2026-12-15 9120", "15-12-2026 9.120" of "15 dec. 2026 9120".
// Geeft [{datum, stappen}] (oud naar nieuw); regels zonder datum of aantal tellen mee als overgeslagen.
// Dagen in de toekomst of met meer dan 100.000 stappen slaat hij over. Een dag die vaker voorkomt: het hoogste aantal.
const MAANDEN = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const maandNummer = (t) => {
  const k = t.toLowerCase().slice(0, 3);
  const i = MAANDEN.indexOf(k === 'mar' ? 'mrt' : k === 'may' ? 'mei' : k === 'oct' ? 'okt' : k);
  return i < 0 ? null : i + 1;
};
const geldigeDatum = (j, m, d) => {
  const x = new Date(j, m - 1, d);
  return x.getFullYear() === j && x.getMonth() === m - 1 && x.getDate() === d ? isoDatum(x) : null;
};
function datumInRegel(regel) {
  let m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(regel);
  if (m) return { datum: geldigeDatum(+m[1], +m[2], +m[3]), rest: regel.replace(m[0], ' ') };
  m = /(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(regel);
  if (m) return { datum: geldigeDatum(+m[3], +m[2], +m[1]), rest: regel.replace(m[0], ' ') };
  m = /(\d{1,2})\s+([a-zA-Z]{3,})\.?\s+(\d{4})/.exec(regel);
  if (m && maandNummer(m[2])) return { datum: geldigeDatum(+m[3], maandNummer(m[2]), +m[1]), rest: regel.replace(m[0], ' ') };
  return null;
}
export function stappenDagenUitTekst(tekst, vandaagIso) {
  const perDag = new Map();
  let overgeslagen = 0;
  for (const regel of String(tekst || '').split(/[\r\n;]+/)) {
    if (!regel.trim()) continue;
    const gevonden = datumInRegel(regel);
    // Een tijd achter de datum ("om 00:00") is geen aantal.
    const n = gevonden && gevonden.datum ? stappenUitTekst(gevonden.rest.replace(/\d{1,2}:\d{2}(?::\d{2})?/g, ' ')) : null;
    if (n == null || n > 100000 || gevonden.datum > vandaagIso) {
      overgeslagen++;
      continue;
    }
    perDag.set(gevonden.datum, Math.max(n, perDag.get(gevonden.datum) ?? 0));
  }
  const dagen = [...perDag].map(([datum, stappen]) => ({ datum, stappen })).sort((a, b) => (a.datum < b.datum ? -1 : 1));
  return { dagen, overgeslagen };
}
