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

// Instelbare startgewichten, machinestap en schijven. De stang staat vast: leeg is 20 kg.
// Per keer gaat er aan elke kant de lichtste schijf bij, met de standaard dus 2,5 kg.
export const STANG = 20;
export const SCHIJVEN = [1.25, 2.5, 5, 10, 15, 20, 25];
export const STANDAARD_GEWICHTEN = { dumbbell: 8, machine: 10, machinestap: 5, schijven: [1.25, 2.5, 5, 10, 15, 20] };
let gewichten = { ...STANDAARD_GEWICHTEN };
export function stelGewichtenIn(g) {
  gewichten = { ...STANDAARD_GEWICHTEN, ...(g || {}) };
  const s = SCHIJVEN.filter((x) => Array.isArray(gewichten.schijven) && gewichten.schijven.includes(x));
  gewichten.schijven = s.length ? s : STANDAARD_GEWICHTEN.schijven;
}

// Welke schijven aan elke kant, zo weinig mogelijk en de zwaarste eerst. Van elke soort zijn er genoeg.
// Kan het gewicht niet, dan het dichtstbijzijnde dat wel kan, bij gelijke afstand het lichtste.
export function schijven(totaal) {
  const E = 1.25; // alle schijven zijn hier een veelvoud van
  const soorten = [...gewichten.schijven].reverse().map((s) => s / E);
  const doel = Math.max(0, (totaal - STANG) / 2 / E);
  const beste = [[]];
  for (let n = 1; n <= doel + soorten[0]; n++) {
    soorten.forEach((s) => {
      const rest = beste[n - s];
      if (rest && (!beste[n] || rest.length + 1 < beste[n].length)) beste[n] = [s, ...rest];
    });
  }
  let n = 0;
  beste.forEach((_, i) => { if (Math.abs(i - doel) < Math.abs(n - doel)) n = i; });
  const kg = STANG + n * E * 2;
  return { kg, kant: beste[n].map((s) => s * E).sort((a, b) => b - a), precies: kg === totaal };
}
// Een gewicht voor de stang dat je met je schijven kunt maken. Lichter dan de stang blijft zoals het is.
const opStang = (ex, n) => (soortApparaat(ex) === 'stang' && n >= STANG ? schijven(n).kg : n);
// Het gewicht een stap zwaarder of lichter.
export const stapVerder = (ex, van, richting = 1) => opStang(ex, Math.max(0, Math.round((van + richting * stapGrootte(ex)) * 100) / 100));

export function stapGrootte(ex) {
  return { stang: 2 * Math.min(...gewichten.schijven), dumbbell: 2, machine: gewichten.machinestap, lichaam: 0, anders: 1 }[soortApparaat(ex)];
}

// Van de vloer til je nooit de lege stang: die ligt te laag. Begin met een lichte schijf van 5 kg aan elke kant.
export const VLOER_START = 30;
const vanVloer = (ex) => ex.id === 'deadlift';
export const DEADLIFT_MAX = 6; // herhalingen: daarboven wordt de techniek slordig

// Een zware heupscharnier (deadlift, Romanian deadlift) belast je onderrug. Hoogstens één per training.
export const isZwaarScharnier = (ex) => ex?.patroon === 'scharnier' && ex.belasting.rug !== 'laag';
const tweedeScharnier = (data, ex, bezet) => isZwaarScharnier(ex) && [...bezet].some((id) => id !== ex.id && isZwaarScharnier(data.ex[id]));

export function startGewicht(ex) {
  if (vanVloer(ex)) return VLOER_START;
  return { stang: STANG, dumbbell: gewichten.dumbbell, machine: gewichten.machine, lichaam: 0, anders: 0 }[soortApparaat(ex)];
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

/* ---------- gemiste training: doorschuiven, ruilen of overslaan ---------- */

// Een training op een dag die voorbij is en niet gedaan is gemist. Dan, in deze volgorde:
// 1. schuif: naar de eerste rustdag vanaf vandaag, alleen als er een rustdag tussen twee krachtdagen blijft.
// 2. ruil: hij neemt de plek in van de volgende training, en die vervalt deze week.
// 3. over: hij wordt overgeslagen.
// `gedaan`: gedane dagen. `af`: gemiste dagen waarvoor al gekozen is. `maandagKracht`: is maandag erna een krachtdag?
export function schuifDoor(week, vandaagIdx, gedaan, af = [], maandagKracht = false) {
  const w = [...week];
  const klaar = new Set(af);
  const gebruikt = new Set();
  const keuzes = [];
  // Een gemiste training telt niet als krachtdag, want er is niet getraind.
  const kracht = (d) => (d === 7 ? maandagKracht : d >= 0 && isTraining(w[d]) && (d >= vandaagIdx || gedaan.has(d)));
  for (let i = 0; i < vandaagIdx; i++) {
    if (!isTraining(w[i]) || gedaan.has(i) || klaar.has(i)) continue;
    klaar.add(i); // ook na schuiven: zo blijft bekend dat deze dag gemist is en geen geplande rustdag was
    const letter = w[i];
    const vrij = w.findIndex((x, d) => d >= vandaagIdx && x === 'rust' && !kracht(d - 1) && !kracht(d + 1));
    const volgende = w.findIndex((x, d) => d >= vandaagIdx && isTraining(x) && !gedaan.has(d));
    if (vrij >= 0) {
      w[i] = 'rust';
      w[vrij] = letter;
      gebruikt.add(vrij);
      keuzes.push({ soort: 'schuif', letter, van: i, naar: vrij });
      continue;
    }
    if (volgende >= 0 && !gebruikt.has(volgende) && w[volgende] !== letter) {
      keuzes.push({ soort: 'ruil', letter, van: i, naar: volgende, vervalt: w[volgende] });
      w[i] = w[volgende];
      w[volgende] = letter;
      gebruikt.add(volgende);
    } else keuzes.push({ soort: 'over', letter, van: i });
  }
  return { week: w, keuzes, af: [...klaar] };
}

// De keuze in gewone taal, voor de melding, Home en Week.
export function keuzeTekst(k) {
  const naar = DAGNAMEN[k.naar];
  const hoe = k.deel ? 'maar voor een deel gedaan' : 'gemist';
  if (k.soort === 'schuif') return `Kracht ${k.letter} ${hoe} en verplaatst naar ${naar}.`;
  if (k.soort === 'ruil') return `Kracht ${k.letter} ${hoe}. Je doet hem ${naar}, Kracht ${k.vervalt} vervalt deze week.`;
  if (k.soort === 'nieuw') return `Je week was al begonnen, dus Kracht ${k.letter} staat deze week op ${naar}.`;
  return `Kracht ${k.letter} ${hoe} en overgeslagen, zodat je rust houdt tussen je trainingen.`;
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
    if (vanVloer(ex)) tekst = 'Eerste keer: begin met 5 kg aan elke kant (30 kg), niet met de lege stang vanaf de vloer. Zijn je schijven klein, leg de stang dan iets hoger.';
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
  if (vanVloer(ex) && vorigKg < VLOER_START) {
    return { kg: VLOER_START, herh: doel.min, tekst: 'Vanaf de vloer begin je met 5 kg aan elke kant, samen 30 kg.', omhoog: false, vorigeTekst };
  }
  return alles
    ? { kg: stapVerder(ex, vorigKg), herh: doel.min, tekst: 'Alles gehaald, dus zwaarder.', omhoog: true, vorigeTekst }
    : { kg: vorigKg, herh: doel.max, tekst: 'Zelfde gewicht, probeer meer herhalingen.', omhoog: false, vorigeTekst };
}

/* ---------- stilstand ---------- */

export const STILSTAND = 3; // zoveel trainingen op rij zonder vooruitgang
const PAUZE_DAGEN = 28; // na zo lang niets begint het tellen opnieuw

// Is prestatie a beter dan b? Eerst telt het zwaarste gewicht, dan de herhalingen daarmee, over evenveel sets.
function beter(a, b) {
  const top = (sets) => Math.max(...sets.map((s) => s.kg || 0));
  const ka = top(a), kb = top(b);
  if (ka !== kb) return ka > kb;
  const reeks = (sets) => sets.filter((s) => (s.kg || 0) === ka).map((s) => s.herhalingen).sort((x, y) => y - x);
  const ra = reeks(a), rb = reeks(b);
  const n = Math.min(ra.length, rb.length);
  const som = (r) => r.slice(0, n).reduce((t, x) => t + x, 0);
  return som(ra) > som(rb);
}

// Een training telt als gedaan vanaf de helft van de sets. Minder heet gedeeltelijk: de sets blijven bewaard
// (`deel` in het log) en tellen voor je gewichten, maar niet voor de reeks, de week en de startlijst.
export const isGedaan = (klaar, totaal) => klaar > 0 && klaar * 2 >= totaal;
// Sets die je op dezelfde dag al eerder deed in een gedeeltelijke keer van deze training: die tellen samen.
export const eerderGedeeltelijk = (log, gepland, letter) =>
  log.filter((r) => r.deel && r.training === letter && (r.gepland || r.datum) === gepland).reduce((n, r) => n + r.sets.filter((s) => s.klaar).length, 0);

// Hoeveel trainingen op rij was er geen vooruitgang bij deze oefening?
// log: de logregels van deze oefening op dezelfde spullen. isLicht(regel): viel hij in de lichte week? Die telt niet mee.
// Na een lichtere keer, een lange pauze of `sinds` (een eerdere keuze) begint het tellen opnieuw.
export function zonderVooruitgang(log, isLicht = () => false, sinds = 0) {
  let best = null, n = 0, vorige = 0;
  [...log].sort((a, b) => a.tijdstempel - b.tijdstempel).forEach((r) => {
    const sets = r.sets.filter((s) => s.klaar);
    if (r.soort === 'finisher' || r.tijdstempel <= sinds || !sets.length) return;
    if (r.lichter || r.tijdstempel - vorige > PAUZE_DAGEN * 86400000) { best = null; n = 0; }
    vorige = r.tijdstempel;
    if (r.lichter || (r.licht ?? isLicht(r))) return;
    if (!best || beter(sets, best)) { best = sets; n = 0; } else if (!r.deel) n++;
  });
  return n;
}

// Gewicht maal herhalingen in kilo. Seconden en eigen gewicht tellen niet mee.
export const volume = (ex, sets) => (inSeconden(ex) ? 0 : sets.reduce((n, s) => n + (s.kg || 0) * s.herhalingen, 0));

// Hoeveel kilo meer of minder dan de vorige keer dat je deze training deed, of null als dat niet eerlijk te vergelijken is:
// een andere plek, andere oefeningen, een ander aantal sets, een lichte week of een lichtere keer.
// per: { [oefening]: [{ kg, herhalingen }] } van nu, log: alles van daarvoor.
export function volumeVerschil(log, letter, plek, per, exVan) {
  const eerder = log.filter((r) => r.training === letter && r.soort !== 'finisher');
  const laatste = eerder.reduce((a, r) => (!a || r.tijdstempel > a.tijdstempel ? r : a), null);
  if (!laatste) return null;
  const toen = eerder.filter((r) => r.datum === laatste.datum);
  if (toen.length !== Object.keys(per).length) return null;
  if (toen.some((r) => r.deel || r.licht || r.lichter || (r.plek || 'werk') !== plek || r.sets.length !== per[r.oefening]?.length)) return null;
  const som = (lijst) => lijst.reduce((n, [id, sets]) => n + volume(exVan(id), sets), 0);
  return Math.round(som(Object.entries(per))) - Math.round(som(toen.map((r) => [r.oefening, r.sets])));
}

// Een lichtere keer: ongeveer 10 procent minder gewicht en een derde minder sets.
export function lichtereKeer(ex, doel, kgNu) {
  const stap = stapGrootte(ex);
  const minder = stap ? kgNu - Math.max(1, Math.round((kgNu * 0.1) / stap)) * stap : kgNu;
  const kan = minder >= (vanVloer(ex) ? VLOER_START : soortApparaat(ex) === 'stang' ? STANG : stap || 0);
  return { kg: kan ? minder : kgNu, herh: doel.min, sets: Math.max(1, Math.round((doel.sets * 2) / 3)) };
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
// Eén set in seconden, zonder rust.
const setDuur = (o, ex) => ((o.min + o.max) / 2) * (inSeconden(ex) ? 1 : DUUR.perHerhaling) + DUUR.klaarstaan;
export function trainingsduur(lijst, exVan, letter) {
  let sec = 0;
  let sets = 0;
  lijst.forEach((o) => {
    sec += o.sets * (setDuur(o, exVan(o.id)) + o.rust);
    sets += o.sets;
  });
  if (lijst.length) sec -= lijst[lijst.length - 1].rust;
  const kracht = Math.round(sec / 60);
  const fin = heeftFinisher(letter) ? Math.round((FINISHER.klaarmaken + FINISHER.rondes * (FINISHER.werk + FINISHER.rust)) / 60) : 0;
  return { kracht, finisher: fin, totaal: kracht + fin, sets };
}

// De warming-up voor elke krachttraining: drie lichte oefeningen van één set, met de bewegingen van de training zelf.
// Alles kan op één plek, met een licht paar dumbbells. Zonder dumbbells met eigen gewicht.
const WARM = {
  benen: ['goblet-squat', 'bw-squat'],
  scharnier: ['rdl', 'glute-bridge'],
  duwen: ['floor-press', 'pushup-kant'],
  trekken: ['db-row-vrij', 'band-row'],
};
const warmGroep = { squat: 'benen', lunge: 'benen', scharnier: 'scharnier', duwen: 'duwen', trekken: 'trekken' };
// lijst: de oefeningen van de training als [{ id, kg }]. Staat een oefening er zelf ook in, dan de helft van dat gewicht.
export function warmingUp(data, profiel, plek, lijst) {
  const groepen = new Set([...lijst.map((o) => warmGroep[data.ex[o.id].patroon]), ...Object.keys(WARM)].filter(Boolean));
  const uit = [];
  groepen.forEach((g) => {
    if (uit.length === 3) return;
    for (const id of WARM[g]) {
      const ex = data.ex[id];
      if (!magOefening(ex, profiel, plek)) continue;
      const werk = lijst.find((o) => o.id === id)?.kg ?? startGewicht(ex);
      const kg = ex.lichaamsgewicht ? 0 : Math.max(2, Math.floor(werk / 4) * 2);
      if (!ex.lichaamsgewicht && kg >= werk) continue; // niet lichter dan de training zelf
      uit.push({ ex: id, kg, herh: 10, rust: 30, klaar: false });
      return;
    }
  });
  if (uit.length) uit.at(-1).rust = 60;
  return uit;
}
// De lichte oefening die nu aan de beurt is, of -1.
export const volgendeWarming = (A) => (A.warming || []).findIndex((s) => !s.klaar);
// Is er al een (opwarm)set van de training zelf afgevinkt? Dan is de warming-up voorbij.
export const isBegonnen = (A) => A.items.some((it) => [...it.sets, ...(it.opwarm || [])].some((s) => s.klaar));

// Opwarmsets voor de eerste stangoefening, na de warming-up. Afgeleid van het werkgewicht: leeg, de helft en driekwart, op 5 kg afgerond
// zodat je weinig hoeft te laden. Wat te dicht op elkaar of op het werkgewicht ligt, valt weg.
export function opwarmsets(ex, werkKg) {
  if (soortApparaat(ex) !== 'stang') return [];
  const op5 = (n) => schijven(Math.round(n / 5) * 5).kg; // en te maken met je schijven
  const uit = [];
  [[startGewicht(ex), vanVloer(ex) ? 5 : 10], [op5(werkKg / 2), 5], [op5(werkKg * 0.75), 3]].forEach(([kg, herh]) => {
    if (kg >= startGewicht(ex) && werkKg - kg >= 5 && (!uit.length || kg - uit.at(-1).kg >= 5)) uit.push({ kg, herh, rust: 45, klaar: false });
  });
  if (uit.length) uit.at(-1).rust = 90; // voor de eerste echte set iets langer
  return uit;
}
const opwarmSec = (sets) => sets.reduce((n, s) => n + s.herh * DUUR.perHerhaling + DUUR.klaarstaan + s.rust, 0);
export const opwarmMinuten = (sets) => Math.round(opwarmSec(sets) / 60);
// De opwarmset die nu aan de beurt is, of -1. Zodra er een echte set is afgevinkt, is het opwarmen voorbij.
export const volgendeOpwarm = (it) => (it.sets.some((s) => s.klaar) ? -1 : (it.opwarm || []).findIndex((s) => !s.klaar));

// Hoeveel seconden een lopende training nog duurt: de warming-up, de opwarmsets en sets die open staan, de rust die nu loopt en de finisher.
// Dezelfde aannames als trainingsduur. Een oefening van voor de laatst afgevinkte set (A.laatst) is overgeslagen
// en telt niet mee, tot je er weer een set van afvinkt.
export function resterend(A, exVan, nu = Date.now()) {
  let sec = 0;
  let laatsteRust = 0;
  A.items.slice(A.laatst || 0).forEach((it) => {
    const open = it.sets.filter((s) => !s.klaar).length;
    if (!open) return;
    sec += open * (setDuur(it.doel, exVan(it.cur)) + it.doel.rust);
    if (volgendeOpwarm(it) >= 0) sec += opwarmSec(it.opwarm.filter((s) => !s.klaar));
    laatsteRust = it.doel.rust;
  });
  if (sec && !isBegonnen(A)) sec += opwarmSec((A.warming || []).filter((s) => !s.klaar));
  if (sec) sec += Math.max(0, ((A.rust?.eind || 0) - nu) / 1000) - laatsteRust;
  return sec + ((A.finisher ?? heeftFinisher(A.letter)) ? FINISHER.klaarmaken + FINISHER.rondes * (FINISHER.werk + FINISHER.rust) : 0);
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

/* ---------- regelsysteem: van profiel naar schema ----------
   Het profiel staat in js/profiel.js. Kracht A, B en C zijn het startpunt. Per dag kijkt de app welke
   oefening op die plek kan, wat ontzien moet worden en wat in de tijd past. */

export const SPIEREN = ['Romp', 'Borst', 'Rug', 'Schouders', 'Armen', 'Benen', 'Hamstrings', 'Billen'];
export const FOCUS_MAX = 4; // hoogstens zoveel extra sets per week voor een focusgebied
export const WEINIG_SETS = 6; // minder sets per week dan dit noemt de app weinig
const MAX_SETS = 5; // per oefening
// Sets per week per hoofddoel: romp en billen minstens, armen hoogstens. Meehelpen telt voor een halve set.
export const BALANS = {
  vet: { Romp: 10, Billen: 10, armen: 12 },
  kracht: { Romp: 9, Billen: 10, armen: 12 },
  spier: { Romp: 8, Billen: 10, armen: 14 },
  conditie: { Romp: 9, Billen: 8, armen: 12 },
  fit: { Romp: 8, Billen: 8, armen: 12 },
};
// Oefeningen die erbij kunnen komen, beste keuze eerst, met hun doel.
const AANVULLING = {
  Romp: ['side-plank', 'dead-bug', 'cable-crunch', 'plank', 'bird-dog'],
  Billen: ['pull-through', 'sumo', 'bridge-1', 'glute-bridge'],
};
const LETTERS = ['A', 'B', 'C'];
const FINISHER_KEUZES = [...FINISHER.oefeningen, 'step-back', 'bw-squat'];
const FINISHER_MIN = Math.round((FINISHER.klaarmaken + FINISHER.rondes * (FINISHER.werk + FINISHER.rust)) / 60);

const zonderGeen = (lijst) => (lijst || []).filter((x) => x !== 'geen');

// Kan en mag deze oefening op deze plek? Kijkt naar spullen, niveau en wat ontzien moet worden.
export function magOefening(ex, profiel, plek) {
  const heb = profiel.app[plek] || [];
  return (
    ex.nodig.every((n) => heb.includes(n)) &&
    ex.niveau <= Number(profiel.ervaring) &&
    zonderGeen(profiel.mijden).every((m) => ex.belasting[m] !== 'hoog')
  );
}

// Plek en minuten van een dag. Een dag zonder eigen keuze (na ruilen) krijgt de eerste plek en de meeste tijd.
export function dagInstelling(profiel, dag) {
  const d = profiel.perDag[dag];
  if (d && profiel.plekken.includes(d.plek)) return d;
  return { plek: profiel.plekken[0], min: Math.max(...profiel.dagen.map((i) => profiel.perDag[i]?.min || 0)) || 60 };
}

// De vaste weekindeling die bij het profiel hoort: letters op de trainingsdagen, lopen ertussen.
export function weekUitProfiel(profiel) {
  const week = Array(7).fill('rust');
  [...profiel.dagen].sort((a, b) => a - b).forEach((d, i) => (week[d] = LETTERS[i % 3]));
  if (!profiel.sporten.includes('hardlopen')) return week;
  const vrij = (d) => week[d] === 'rust';
  const naZwaar = (d) => d > 0 && (week[d - 1] === 'A' || week[d - 1] === 'C');
  const eerste = (volgorde, ...eisen) => {
    for (const eis of eisen) {
      const d = volgorde.find((x) => vrij(x) && eis(x));
      if (d !== undefined) return d;
    }
    return -1;
  };
  let rustig = profiel.loop;
  // De lange loop het liefst in het weekend en niet na Kracht A of C.
  if (profiel.loop > 1) {
    const d = eerste([5, 6, 4, 3, 2, 1, 0], (x) => !naZwaar(x), () => true);
    if (d >= 0) { week[d] = 'run-lang'; rustig--; }
  }
  // Rustige lopen: niet na een training en niet naast een andere loop, als dat kan.
  const los = (x) => !isLoop(week[x - 1]) && !isLoop(week[x + 1]);
  for (; rustig > 0; rustig--) {
    const d = eerste([1, 2, 3, 4, 5, 6, 0], (x) => !isTraining(week[x - 1]) && los(x), los, () => true);
    if (d < 0) break;
    week[d] = 'run-rustig';
  }
  return week;
}

// De lopende week na een andere weekindeling. Wat gedaan is blijft staan (`gedaan`: dagen 0 tot 6), gemiste dagen
// worden rust, en de trainingen die nog over zijn komen op de nieuwe dagen vanaf vandaag. Een trainingsdag die al
// voorbij is, schuift naar de eerste rustdag met een rustdag tussen twee krachtdagen. Is er zo geen enkele training
// meer over, dan gaat er toch één op een loopdag of een dag naast een krachtdag: de week raakt nooit leeg.
export function weekNaWissel(profiel, oud, vandaagIdx, gedaan) {
  const nieuw = weekUitProfiel(profiel);
  const uit = oud.map((x, i) => (gedaan.has(i) ? x : i < vandaagIdx ? 'rust' : nieuw[i]));
  const over = nieuw.filter(isTraining);
  let lopen = profiel.sporten.includes('hardlopen') ? profiel.loop : 0;
  gedaan.forEach((i) => {
    if (isLoop(oud[i])) lopen--;
    if (!isTraining(oud[i])) return;
    const j = over.indexOf(oud[i]);
    over.splice(j < 0 ? over.length - 1 : j, 1);
  });
  const vrij = (i) => i >= vandaagIdx && !gedaan.has(i);
  const letters = [...over];
  uit.forEach((x, i) => { if (vrij(i) && isTraining(x)) uit[i] = over.shift() || 'rust'; });
  // Te veel lopen over: eerst valt een rustige af.
  for (const soort of ['run-rustig', 'run-lang'])
    uit.forEach((x, i) => { if (vrij(i) && x === soort && uit.filter((y, k) => vrij(k) && isLoop(y)).length > Math.max(0, lopen)) uit[i] = 'rust'; });
  const kracht = (d) => isTraining(d === 7 ? nieuw[0] : uit[d]);
  const los = (d) => !kracht(d - 1) && !kracht(d + 1);
  const zoek = (eis) => uit.findIndex((x, d) => vrij(d) && !isTraining(x) && eis(x, d));
  while (over.length) {
    let d = zoek((x, i) => x === 'rust' && los(i));
    if (d < 0) {
      // Past het alleen op een loopdag, dan verhuist de loop naar een rustdag.
      const loop = zoek((x, i) => isLoop(x) && los(i)), rust = zoek((x) => x === 'rust');
      if (loop >= 0 && rust >= 0) { uit[rust] = uit[loop]; d = loop; }
    }
    if (d < 0 && !uit.some(isTraining)) {
      for (const eis of [(x, i) => los(i), (x) => x === 'rust', () => true]) if ((d = zoek(eis)) >= 0) break;
    }
    if (d < 0) break;
    uit[d] = over.shift();
  }
  // A, B en C op volgorde over de dagen die nog komen.
  uit.forEach((x, i) => { if (vrij(i) && isTraining(x)) uit[i] = letters.shift(); });
  return uit;
}

// Rust na een set, in seconden: hangt af van hoe zwaar de oefening is en hoeveel herhalingen je doet, niet van de plek
// in de training. Zwaar met weinig herhalingen: 2 tot 3 minuten. Lichter of met je eigen gewicht: 45 tot 90 seconden.
export function rustVoor(ex, doel, hoofddoel = '') {
  let r;
  if (ex.spieren[0] === 'Romp') r = 45;
  else if (ex.lichaamsgewicht || inSeconden(ex)) r = ex.niveau > 2 ? 90 : 60;
  else if (doel.max <= 6) r = 180;
  else if (doel.max <= 8) r = 120;
  else r = doel.max <= 12 && ex.spieren.length > 1 && ex.spieren[0] !== 'Armen' ? 90 : 60;
  // Conditie: korter rusten bij het lichte werk, niet bij de zware sets.
  return hoofddoel === 'conditie' && r <= 90 ? Math.min(60, r) : r;
}

// Waar ligt de nadruk van een training? Kracht en spieropbouw volgen uit de herhalingen van de eerste twee oefeningen.
export function nadruk(data, t) {
  if (t.letter === 'C') return data.trainingen.C.focus;
  const eerste = t.lijst.slice(0, 2);
  const hoogste = Math.max(...eerste.map((o) => o.max));
  if (eerste.some((o) => data.ex[o.id].lichaamsgewicht)) return 'Hele lichaam';
  return hoogste <= 8 ? 'Nadruk kracht' : hoogste <= 12 ? 'Nadruk spieropbouw' : 'Hele lichaam';
}

// Doelen opnieuw afstellen als een andere oefening de plek inneemt (seconden of herhalingen, per been of niet).
export function doelVoor(doel, van, naar, hoofddoel) {
  const n = { ...doel };
  if (inSeconden(naar) !== inSeconden(van)) Object.assign(n, inSeconden(naar) ? { min: 30, max: 45 } : { min: 8, max: 12 });
  // Het vaste alternatief houdt de herhalingen van het schema.
  else if (van.alt !== naar.id && !inSeconden(naar) && naar.lichaamsgewicht && !van.lichaamsgewicht) Object.assign(n, { min: Math.max(10, n.min), max: Math.max(15, n.max) });
  if (vanVloer(naar)) Object.assign(n, { min: Math.min(5, n.min), max: Math.min(DEADLIFT_MAX, n.max) });
  n.per = naar.per || '';
  n.rust = rustVoor(naar, n, hoofddoel);
  return n;
}

// De beste vervanger met hetzelfde bewegingspatroon. Voorkeur: het vaste alternatief, dan dezelfde spiergroep.
export function vervanger(data, ex, profiel, plek, bezet = new Set()) {
  const kan = (e) => e && e.id !== ex.id && !bezet.has(e.id) && !tweedeScharnier(data, e, bezet) && magOefening(e, profiel, plek);
  if (kan(data.ex[ex.alt])) return data.ex[ex.alt];
  const zelfde = data.oefeningen.filter((e) => e.patroon === ex.patroon && kan(e));
  const punten = (e) => (e.spieren[0] === ex.spieren[0] ? 2 : 0) + (e.nodig.length ? 1 : 0);
  return zelfde.sort((a, b) => punten(b) - punten(a))[0] || null;
}

// Herhalingen en rust passend bij het hoofddoel. Een beginner begint met de lege stang en doet geen sets van 4 tot 6.
function naarDoel(o, ex, profiel, nr) {
  const doel = profiel.doelen[0];
  const n = { ...o };
  if (!inSeconden(ex)) {
    if (doel === 'kracht' && nr < 2 && soortApparaat(ex) === 'stang' && Number(profiel.ervaring) > 1) Object.assign(n, { min: 4, max: 6 });
    // De deadlift houdt zijn weinige herhalingen, ook voor spiermassa.
    if (doel === 'spier' && !vanVloer(ex)) Object.assign(n, { min: Math.max(8, n.min), max: Math.max(12, n.max) });
  }
  n.rust = rustVoor(ex, n, doel);
  return n;
}

// Een oefening erbij voor romp of billen: liefst een die deze week nog niet voorkomt.
function aanvulling(data, profiel, dagen, t, spier) {
  const inWeek = new Set(dagen.flatMap((x) => x.lijst.map((o) => o.id)));
  const ids = t.lijst.map((o) => o.id);
  const kan = AANVULLING[spier].map((id) => data.ex[id]).filter((e) => e && magOefening(e, profiel, t.plek) && !tweedeScharnier(data, e, ids) && !t.lijst.some((o) => o.id === e.id));
  const e = kan.find((x) => !inWeek.has(x.id)) || kan[0];
  if (!e) return null;
  const reeks = inSeconden(e) ? { min: 30, max: 45 } : e.lichaamsgewicht ? { min: 10, max: 15 } : { min: 10, max: 12 };
  return naarDoel({ id: e.id, sets: 3, ...reeks, per: e.per || '' }, e, profiel, 9);
}

// Sets per week per spier. Een spier die meehelpt telt voor een halve set.
function telVolume(data, dagen) {
  const v = Object.fromEntries(SPIEREN.map((s) => [s, 0]));
  dagen.forEach((t) => t.lijst.forEach((o) => data.ex[o.id].spieren.forEach((s, i) => (v[s] += i ? o.sets / 2 : o.sets))));
  return v;
}

// Eén training, nog zonder extra sets voor focusgebieden.
function maakTraining(data, profiel, dag, letter, modus, alternatieven, tekort) {
  const { plek, min } = dagInstelling(profiel, dag);
  const doel = profiel.doelen[0];
  const bezet = new Set();
  const lijst = [];
  oefeningenVoor(data, letter, modus).forEach((o, nr) => {
    const vast = data.ex[o.id];
    const basis = (alternatieven && data.ex[vast.alt]) || vast;
    const e = [basis, vast].find((x) => magOefening(x, profiel, plek) && !bezet.has(x.id) && !tweedeScharnier(data, x, bezet)) || vervanger(data, basis, profiel, plek, bezet);
    if (!e) {
      // Alleen noemen als het patroon helemaal ontbreekt, niet als er al een andere oefening voor staat.
      if (!lijst.some((x) => data.ex[x.id].patroon === basis.patroon)) tekort.push({ patroon: basis.patroon, plek, dag });
      return;
    }
    bezet.add(e.id);
    const n = e.id === vast.id ? { ...o } : { ...o, ...doelVoor(o, vast, e), id: e.id };
    lijst.push(naarDoel(n, e, profiel, nr));
  });
  const finisher = doel === 'conditie' || (doel !== 'fit' && heeftFinisher(letter));
  return { dag, letter, plek, min, lijst, finisher };
}

/**
 * Het schema van een week. `week` is de echte week (ook na ruilen), standaard de vaste indeling van het profiel.
 * opties: { licht, alternatieven, wissels }. wissels: { [logSleutel]: id }, gekozen bij stilstand.
 * Geeft { dagen: { [dag]: training }, extra, volume, tekort, balans }. Een training heeft kracht, finisher en duur in minuten.
 */
export function maakSchema(data, profiel, week = weekUitProfiel(profiel), opties = {}) {
  const tekort = [];
  const modus = profiel.dagen.length === 2 ? 2 : 3;
  const dagen = week
    .map((x, d) => (isTraining(x) ? maakTraining(data, profiel, d, x, modus, opties.alternatieven, tekort) : null))
    .filter(Boolean);
  const kracht = (t) => trainingsduur(t.lijst, (id) => data.ex[id], '').kracht;
  const duur = (t) => kracht(t) + (t.finisher ? FINISHER_MIN : 0);

  // Armen begrenzen: ze werken al mee bij drukken en trekken. Te veel? Dan maakt een losse armoefening plaats voor romp.
  const doel = BALANS[profiel.doelen[0]] || BALANS.fit;
  const focus = zonderGeen(profiel.focus);
  const balans = { armen: false, erbij: [] };
  if (!focus.includes('Armen')) {
    for (const t of [...dagen].reverse()) {
      const i = t.lijst.findIndex((o) => data.ex[o.id].spieren[0] === 'Armen');
      if (i < 0 || telVolume(data, dagen).Armen <= doel.armen) continue;
      const n = aanvulling(data, profiel, dagen, t, 'Romp');
      if (!n) continue;
      t.lijst[i] = n;
      balans.armen = true;
    }
  }

  for (const t of dagen) {
    // Te zwaar bij de check-in: een set minder bij de laatste twee oefeningen. Te licht: een set erbij vooraan.
    if (profiel.zwaarte < 0) t.lijst.slice(-2).forEach((o) => (o.sets = Math.max(2, o.sets - 1)));
    if (profiel.zwaarte > 0 && t.lijst[0]) t.lijst[0].sets = Math.min(MAX_SETS, t.lijst[0].sets + 1);
    // Past het niet, dan vervalt eerst de finisher, dan sets, en als laatste de achterste oefening.
    if (duur(t) > t.min) t.finisher = false;
    while (duur(t) > t.min && t.lijst.some((o) => o.sets > 2)) {
      const meeste = Math.max(...t.lijst.map((o) => o.sets));
      t.lijst.findLast((o) => o.sets === meeste).sets--;
    }
    while (duur(t) > t.min && t.lijst.length > 3) t.lijst.pop();
    t.past = duur(t) <= t.min;
  }

  // Billen en romp omhoog tot het minimum van het hoofddoel, zolang het in de tijd past. Niet als het al te zwaar voelde.
  const past = (t) => duur(t) <= t.min;
  for (const spier of profiel.zwaarte < 0 ? [] : ['Billen', 'Romp']) {
    const erbij = new Set();
    while (telVolume(data, dagen)[spier] < doel[spier]) {
      const sets = dagen
        .flatMap((t) => t.lijst.map((o) => ({ t, o })))
        .filter(({ o }) => data.ex[o.id].spieren[0] === spier && o.sets < 4)
        .sort((a, b) => a.o.sets - b.o.sets)
        .some(({ t, o }) => {
          o.sets++;
          if (past(t)) return true;
          o.sets--;
          return false;
        });
      if (sets) { erbij.add('sets'); continue; }
      // Geen set meer mogelijk: een oefening erbij op de dag met de meeste tijd over, hoogstens één per training.
      const nieuw = !erbij.has('oefening') && [...dagen]
        .sort((a, b) => b.min - duur(b) - (a.min - duur(a)))
        .some((t) => {
          if (t.lijst.length > 6) return false;
          const n = aanvulling(data, profiel, dagen, t, spier);
          if (!n) return false;
          const voor = t.lijst;
          // Romp blijft achteraan.
          const eind = spier !== 'Romp' && data.ex[voor.at(-1)?.id]?.spieren[0] === 'Romp' ? voor.length - 1 : voor.length;
          t.lijst = [...voor.slice(0, eind), n, ...voor.slice(eind)];
          if (past(t)) return true;
          t.lijst = voor;
          return false;
        });
      if (!nieuw) break;
      erbij.add('oefening');
    }
    if (erbij.size) balans.erbij.push(spier);
  }

  // Focusgebieden: om de beurt een set erbij, bij de oefening met de minste sets, zolang het in de tijd past.
  const extra = Object.fromEntries(focus.map((f) => [f, 0]));
  for (let ronde = 0; ronde < FOCUS_MAX; ronde++) {
    for (const f of focus) {
      const alle = dagen.flatMap((t) => t.lijst.map((o) => ({ t, o })));
      const ruim = alle.filter(({ o }) => data.ex[o.id].spieren.includes(f) && o.sets < MAX_SETS);
      const hoofd = ruim.filter(({ o }) => data.ex[o.id].spieren[0] === f);
      const kan = hoofd.length ? hoofd : ruim;
      for (const { t, o } of kan.sort((a, b) => a.o.sets - b.o.sets)) {
        o.sets++;
        if (duur(t) <= t.min) { extra[f]++; break; }
        o.sets--;
      }
    }
  }

  // Gewisseld na stilstand: het alternatief neemt de plek in, met dezelfde sets.
  for (const t of dagen) {
    t.lijst = t.lijst.map((o) => {
      const van = data.ex[o.id];
      const naar = data.ex[opties.wissels?.[logSleutel(van, t.plek)]];
      const anderen = t.lijst.filter((x) => x !== o).map((x) => x.id);
      if (!naar || !magOefening(naar, profiel, t.plek) || tweedeScharnier(data, naar, anderen) || t.lijst.some((x) => x.id === naar.id)) return o;
      return { ...o, ...doelVoor(o, van, naar, profiel.doelen[0]), id: naar.id };
    });
  }

  // Gerekend zonder de lichte week.
  const volume = telVolume(data, dagen);

  for (const t of dagen) {
    if (opties.licht) t.lijst.forEach((o) => (o.sets = Math.max(1, Math.round((o.sets * 2) / 3))));
    t.kracht = kracht(t);
    t.duur = duur(t);
    t.focus = nadruk(data, t);
  }
  return { dagen: Object.fromEntries(dagen.map((t) => [t.dag, t])), extra, volume, tekort, balans };
}

// Welke oefeningen kunnen als finisher op deze plek? Hoogstens twee.
export function finisherKeuzes(data, profiel, plek) {
  const kan = FINISHER_KEUZES.filter((id) => magOefening(data.ex[id], profiel, plek));
  return kan.length ? kan.slice(0, 2) : ['bw-squat'];
}

// Progressie vergelijkt alleen dezelfde oefening op dezelfde spullen. Gewichten thuis zijn andere spullen dan
// die in de sportschool; een oefening met je eigen gewicht is overal hetzelfde.
export const logSleutel = (ex, plek) => (!plek || plek === 'werk' || ex?.lichaamsgewicht ? ex?.id : `${ex.id}@${plek}`);

export const CHECKIN_DAGEN = 28;
export function checkinNodig(profiel, nu) {
  if (!profiel.checkin) return false;
  const [j, m, d] = profiel.checkin.split('-').map(Number);
  return Math.round((new Date(nu.getFullYear(), nu.getMonth(), nu.getDate()) - new Date(j, m - 1, d)) / 86400000) >= CHECKIN_DAGEN;
}
