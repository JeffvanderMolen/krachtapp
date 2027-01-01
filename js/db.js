// IndexedDB: opslag op het toestel, migraties, export en import van de backup.
//
// Regels die altijd gelden:
// - Verander het schema nooit zonder een nieuwe migratie onderaan `migraties`.
// - Bestaande migraties pas je nooit meer aan: een toestel dat ze al draaide, draait ze niet opnieuw.
// - Een backup van een ouder schema wordt bij het terugzetten eerst bijgewerkt (zie `exportMigraties`).
//
// Met een slot staan de gegevens versleuteld in een tweede database (de kluis, zie onderaan). Na het openen staan ze
// in het geheugen. haal, alle, zet en wis werken in beide gevallen hetzelfde. Een nieuw schema moet dus ook in
// SLEUTELPAD en exportMigraties: de kluis gebruikt die in plaats van `migraties`.
import * as K from './kluis.js';

const NAAM = 'krachtapp';

// Elke functie brengt de database één versie omhoog. Index 0 gaat van versie 0 naar 1.
const migraties = [
  (db) => {
    db.createObjectStore('instellingen', { keyPath: 'sleutel' });
    db.createObjectStore('weekplan', { keyPath: 'week' });
    const t = db.createObjectStore('trainingslog', { keyPath: 'id' });
    t.createIndex('datum', 'datum');
    t.createIndex('oefening', 'oefening');
    db.createObjectStore('looplog', { keyPath: 'id' }).createIndex('datum', 'datum');
    db.createObjectStore('eetlog', { keyPath: 'id' }).createIndex('datum', 'datum');
    db.createObjectStore('weekmenu', { keyPath: ['week', 'dag'] });
    db.createObjectStore('lichaam', { keyPath: 'datum' });
    db.createObjectStore('gerechten', { keyPath: 'id' });
  },
  // Versie 2 (fase 2, eten): eigen producten met eiwit per 100 g. Bestaande stores blijven onaangeroerd.
  (db) => {
    db.createObjectStore('producten', { keyPath: 'id' });
  },
  // Versie 3 (spellaag): punten per dag en het hoogste level. Los van de logs, met alleen uitkomsten.
  (db) => {
    db.createObjectStore('spel', { keyPath: 'id' });
  },
];

export const VERSIE = migraties.length;
export const STORES = ['instellingen', 'weekplan', 'trainingslog', 'looplog', 'eetlog', 'weekmenu', 'lichaam', 'gerechten', 'producten', 'spel'];

// Werkt de inhoud van een backup bij van schema n naar n + 1. Index 0 hoort bij schema 1 naar 2.
const exportMigraties = [
  // Schema 1 naar 2: een lege lijst eigen producten erbij.
  (b) => ({ ...b, data: { ...b.data, producten: b.data.producten || [] } }),
  // Schema 2 naar 3: een lege spellaag. De app rekent de punten daarna zelf uit de logs.
  (b) => ({ ...b, data: { ...b.data, spel: b.data.spel || [] } }),
];

let dbBelofte = null;

export function open() {
  if (dbBelofte) return dbBelofte;
  dbBelofte = new Promise((klaar, fout) => {
    if (!('indexedDB' in self)) return fout(new Error('Deze browser kan niets bewaren (geen IndexedDB).'));
    const r = indexedDB.open(NAAM, VERSIE);
    r.onupgradeneeded = (e) => {
      for (let v = e.oldVersion; v < VERSIE; v++) migraties[v](r.result, r.transaction);
    };
    r.onsuccess = () => {
      const db = r.result;
      // Opent een nieuwere versie van de app de database, dan sluiten we netjes en laden opnieuw.
      db.onversionchange = () => {
        db.close();
        location.reload();
      };
      klaar(db);
    };
    r.onerror = () => fout(r.error);
    r.onblocked = () => fout(new Error('De database is nog open in een ander venster. Sluit dat en probeer opnieuw.'));
  });
  dbBelofte.catch(() => (dbBelofte = null));
  return dbBelofte;
}

const verzoek = (r) =>
  new Promise((klaar, fout) => {
    r.onsuccess = () => klaar(r.result);
    r.onerror = () => fout(r.error);
  });

const klaarMet = (t) =>
  new Promise((klaar, fout) => {
    t.oncomplete = () => klaar();
    t.onerror = () => fout(t.error);
    t.onabort = () => fout(t.error || new Error('Opslaan afgebroken'));
  });

export async function haal(store, sleutel) {
  if (kluis) {
    await rij;
    return kopie(kluis.geheugen[store].get(JSON.stringify(sleutel)));
  }
  const db = await open();
  return verzoek(db.transaction(store).objectStore(store).get(sleutel));
}

export async function alle(store) {
  if (kluis) {
    await rij;
    return opVolgorde(store, kluis.geheugen[store]).map(kopie);
  }
  const db = await open();
  return verzoek(db.transaction(store).objectStore(store).getAll());
}

// Bewaar één record of een lijst records. Wacht tot het echt op schijf staat.
export async function zet(store, waarde) {
  const lijst = Array.isArray(waarde) ? waarde : [waarde];
  if (kluis) return kluisZet(store, lijst);
  const db = await open();
  const t = db.transaction(store, 'readwrite');
  const s = t.objectStore(store);
  lijst.forEach((w) => s.put(w));
  return klaarMet(t);
}

export async function wis(store, sleutel) {
  if (kluis) return kluisWis(store, sleutel);
  const db = await open();
  const t = db.transaction(store, 'readwrite');
  t.objectStore(store).delete(sleutel);
  return klaarMet(t);
}

/* ---------- instellingen: sleutel en waarde ---------- */

export async function instelling(sleutel, standaard) {
  const r = await haal('instellingen', sleutel);
  return r === undefined ? standaard : r.waarde;
}
export const zetInstelling = (sleutel, waarde) => zet('instellingen', { sleutel, waarde });

/* ---------- backup ---------- */

// Zonder slot is de backup leesbaar. Met slot is hij versleuteld en opent hij met de herstelcode.
export async function exporteer() {
  if (kluis) {
    await rij;
    const data = Object.fromEntries(STORES.map((s) => [s, opVolgorde(s, kluis.geheugen[s])]));
    const inhoud = await K.versleutelObject(kluis.sleutels.data, data, 'backup');
    return { app: 'krachtapp', versleuteld: 1, schema: VERSIE, gemaakt: new Date().toISOString(), herstel: (await slotRecord()).herstel, inhoud };
  }
  return exporteerLeesbaar();
}

async function exporteerLeesbaar() {
  const db = await open();
  const t = db.transaction(STORES);
  const data = {};
  await Promise.all(STORES.map(async (s) => (data[s] = await verzoek(t.objectStore(s).getAll()))));
  return { app: 'krachtapp', schema: VERSIE, gemaakt: new Date().toISOString(), data };
}

// Controleert een backup en werkt hem bij naar het huidige schema. Gooit een fout met uitleg.
export function controleerBackup(b) {
  if (!b || b.app !== 'krachtapp' || typeof b.data !== 'object' || !b.data) {
    throw new Error('Dit is geen backup van de Krachtapp.');
  }
  if (!Number.isInteger(b.schema) || b.schema < 1) throw new Error('De backup mist een geldig schemanummer.');
  if (b.schema > VERSIE) {
    throw new Error('Deze backup komt uit een nieuwere versie van de app. Werk de app eerst bij.');
  }
  let kopie = structuredClone(b);
  for (let v = kopie.schema; v < VERSIE; v++) kopie = exportMigraties[v - 1](kopie);
  kopie.schema = VERSIE;
  for (const s of Object.keys(kopie.data)) {
    if (!STORES.includes(s)) throw new Error(`Onbekend onderdeel in de backup: ${s}`);
    if (!Array.isArray(kopie.data[s])) throw new Error(`Onderdeel ${s} is beschadigd.`);
  }
  return kopie;
}

// Opent een versleutelde backup met de herstelcode van toen. Een verkeerde code geeft een fout met naam FouteCode.
export async function openBackup(b, code) {
  if (!b?.herstel || !b.inhoud) throw new Error('Deze versleutelde backup is beschadigd.');
  if (b.schema > VERSIE || b.versleuteld > 1) throw new Error('Deze backup komt uit een nieuwere versie van de app. Werk de app eerst bij.');
  let gegevens;
  try {
    gegevens = await K.pakUit(b.herstel, K.schoonCode(code), 'herstel');
  } catch {
    throw fout('FouteCode', 'Deze herstelcode hoort niet bij deze backup.');
  }
  let data;
  try {
    data = await K.ontsleutelObject((await K.werksleutels(gegevens)).data, b.inhoud, 'backup');
  } catch {
    throw new Error('Deze versleutelde backup is beschadigd.');
  }
  return controleerBackup({ app: b.app, schema: b.schema, gemaakt: b.gemaakt, data });
}

// Vervangt alle gegevens door de backup, in één keer: lukt iets niet, dan blijft alles zoals het was.
export async function importeer(backup) {
  const b = controleerBackup(backup);
  if (kluis) return kluisVervang(b.data);
  const db = await open();
  const t = db.transaction(STORES, 'readwrite');
  for (const s of STORES) {
    const store = t.objectStore(s);
    store.clear();
    (b.data[s] || []).forEach((r) => store.put(r));
  }
  await klaarMet(t);
  return Object.fromEntries(STORES.map((s) => [s, (b.data[s] || []).length]));
}

// Vraag de browser om de gegevens niet zomaar op te ruimen bij weinig ruimte.
export async function vraagBlijvendeOpslag() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    /* niet ondersteund */
  }
  return false;
}

/* ---------- de kluis: dezelfde gegevens, versleuteld ---------- */

const KLUIS = 'krachtapp-kluis';
// Hoe elk record heet, gelijk aan de keyPath in `migraties`.
const SLEUTELPAD = { instellingen: 'sleutel', weekplan: 'week', trainingslog: 'id', looplog: 'id', eetlog: 'id', weekmenu: ['week', 'dag'], lichaam: 'datum', gerechten: 'id', producten: 'id', spel: 'id' };
const sleutelVan = (store, r) => (Array.isArray(SLEUTELPAD[store]) ? SLEUTELPAD[store].map((k) => r[k]) : r[SLEUTELPAD[store]]);
const opVolgorde = (store, map) => [...map.values()].sort((a, b) => indexedDB.cmp(sleutelVan(store, a), sleutelVan(store, b)));
const kopie = (r) => (r === undefined ? undefined : structuredClone(r));
const fout = (naam, tekst, extra) => Object.assign(new Error(tekst), { name: naam }, extra);

let kluis = null; // na het openen: { sleutels, geheugen, beschadigd }
let rij = Promise.resolve(); // schrijven gaat één voor één, zodat de laatste wijziging altijd wint
let kluisBelofte = null;

function kluisDb() {
  return (kluisBelofte ||= new Promise((klaar, mis) => {
    const r = indexedDB.open(KLUIS, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('slot', { keyPath: 'id' });
      r.result.createObjectStore('records', { keyPath: 'id' });
    };
    r.onsuccess = () => klaar(r.result);
    r.onerror = () => { kluisBelofte = null; mis(r.error); };
  }));
}
const kluisSchrijf = async (doe) => {
  const db = await kluisDb();
  const t = db.transaction(['slot', 'records'], 'readwrite', { durability: 'strict' });
  doe(t.objectStore('slot'), t.objectStore('records'));
  return klaarMet(t);
};
const slotRecord = async () => verzoek((await kluisDb()).transaction('slot').objectStore('slot').get('slot'));
const pasSlotAan = async (wijziging) => {
  const s = { ...(await slotRecord()), ...wijziging };
  await kluisSchrijf((slot) => slot.put(s));
  return s;
};
const inRij = (werk) => {
  const uit = rij.then(werk);
  rij = uit.catch(() => {});
  return uit;
};
// Wacht tot alles wat onderweg is op schijf staat.
export const rustig = () => rij;

const maakRij = async (sleutels, store, r) => {
  const id = await K.recordNaam(sleutels, store, sleutelVan(store, r));
  return { id, ...(await K.versleutelObject(sleutels.data, { store, r }, id)) };
};
const maakRijen = (sleutels, data) => Promise.all(STORES.flatMap((s) => (data[s] || []).map((r) => maakRij(sleutels, s, r))));
const naarGeheugen = (data) =>
  Object.fromEntries(STORES.map((s) => [s, new Map((data[s] || []).map((r) => [JSON.stringify(sleutelVan(s, r)), r]))]));

function kluisZet(store, lijst) {
  // Meteen een kopie: wat de app daarna nog aan het object wijzigt, hoort niet bij deze keer.
  const vast = lijst.map((r) => JSON.parse(K.naarJson(r)));
  const { sleutels, geheugen } = kluis;
  return inRij(async () => {
    const rijen = await Promise.all(vast.map((r) => maakRij(sleutels, store, r)));
    await kluisSchrijf((_, records) => rijen.forEach((r) => records.put(r)));
    vast.forEach((r) => geheugen[store].set(JSON.stringify(sleutelVan(store, r)), r));
  });
}
function kluisWis(store, sleutel) {
  const { sleutels, geheugen } = kluis;
  return inRij(async () => {
    const id = await K.recordNaam(sleutels, store, sleutel);
    await kluisSchrijf((_, records) => records.delete(id));
    geheugen[store].delete(JSON.stringify(sleutel));
  });
}
function kluisVervang(data) {
  return inRij(async () => {
    const rijen = await maakRijen(kluis.sleutels, data);
    await kluisSchrijf((_, records) => {
      records.clear();
      rijen.forEach((r) => records.put(r));
    });
    kluis.geheugen = naarGeheugen(JSON.parse(K.naarJson(data)));
    return Object.fromEntries(STORES.map((s) => [s, (data[s] || []).length]));
  });
}

// Leest alle records. Een beschadigd record blijft staan en telt mee in `beschadigd`; de rest opent gewoon.
async function leesRecords(sleutels) {
  const rijen = await verzoek((await kluisDb()).transaction('records').objectStore('records').getAll());
  const data = Object.fromEntries(STORES.map((s) => [s, []]));
  let beschadigd = 0;
  await Promise.all(rijen.map(async (x) => {
    try {
      const { store, r } = await K.ontsleutelObject(sleutels.data, x, x.id);
      data[store].push(r);
    } catch {
      beschadigd++;
    }
  }));
  return { data, beschadigd, aantal: rijen.length };
}

/* ---------- slot: stand, instellen en openen ---------- */

export const kanSlot = () => isSecureContext && !!crypto.subtle;

// 'geen' (nog geen slot), 'dicht' of 'open'. Een kopie die nooit is goedgekeurd, gaat weg: de oude gegevens gelden dan nog.
export async function slotStand() {
  if (kluis) return 'open';
  const s = await slotRecord();
  if (s?.status === 'klaar') return 'dicht';
  if (s) await kluisSchrijf((slot, records) => { slot.clear(); records.clear(); });
  return 'geen';
}
export async function slotInfo() {
  const s = await slotRecord();
  return s && { face: s.face ? { id: K.naarBytes(s.face.id), zout: K.naarBytes(s.face.zout) } : null, minuten: s.minuten, wachtTot: s.wachtTot };
}
export const zetMinuten = (minuten) => pasSlotAan({ minuten });

const gezichtRecord = async (gegevens, f) => (f ? { id: K.naarB64(f.id), zout: K.naarB64(f.zout), ...(await K.pakInGezicht(gegevens, f.geheim)) } : null);
export const zetGezicht = async (gegevens, f) => pasSlotAan({ face: await gezichtRecord(gegevens, f) });
export const zetPin = async (gegevens, pin) => pasSlotAan({ pin: await K.pakIn(gegevens, pin, 'pin'), mis: 0, wachtTot: 0 });
export const zetCode = async (gegevens, code) => pasSlotAan({ herstel: await K.pakIn(gegevens, code, 'herstel') });

// Alles als vergelijkbare tekst, per record, los van de volgorde.
const afdruk = (data) => STORES.flatMap((s) => (data[s] || []).map((r) => `${s} ${JSON.stringify(sleutelVan(s, r))} ${K.naarJson(r)}`)).sort().join('\n');

// Zet het slot erop en versleutelt alles wat er al is. De oude gegevens gaan pas weg als de versleutelde kopie is
// teruggelezen, met de pincode, de herstelcode en Face ID, en precies gelijk is. Gaat er iets mis, dan verandert er niets.
// `stap(n)` meldt de voortgang: 1 versleuteld, 2 gecontroleerd, 3 oude gegevens weg.
export async function maakSlot({ pin, code, face = null, minuten = 5 }, stap = async () => {}) {
  if ((await slotStand()) !== 'geen') throw new Error('Er zit al een slot op.');
  const gegevens = K.willekeurig(32);
  const nieuw = await K.werksleutels(gegevens);
  try {
    const [pinPak, herstelPak, facePak] = await Promise.all([K.pakIn(gegevens, pin, 'pin'), K.pakIn(gegevens, code, 'herstel'), gezichtRecord(gegevens, face)]);
    const rijen = await maakRijen(nieuw, (await exporteerLeesbaar()).data);
    await kluisSchrijf((slot, records) => {
      records.clear();
      rijen.forEach((r) => records.put(r));
      slot.put({ id: 'slot', versie: 1, status: 'controle', schema: VERSIE, pin: pinPak, herstel: herstelPak, face: facePak, minuten, mis: 0, wachtTot: 0, oudWeg: false, gemaakt: new Date().toISOString() });
    });
    await stap(1);

    const s = await slotRecord();
    const sloten = [K.pakUit(s.pin, pin, 'pin'), K.pakUit(s.herstel, code, 'herstel')];
    if (face) sloten.push(K.pakUitGezicht(s.face, face.geheim));
    const terug = await Promise.all(sloten);
    if (!terug.every((t) => K.naarB64(t) === K.naarB64(gegevens))) throw new Error('De sleutel kwam niet goed terug.');
    const gelezen = await leesRecords(await K.werksleutels(terug[1]));
    const origineel = (await exporteerLeesbaar()).data;
    if (gelezen.beschadigd || afdruk(gelezen.data) !== afdruk(origineel)) throw new Error('De versleutelde kopie is niet gelijk aan je gegevens.');
    await stap(2);

    await pasSlotAan({ status: 'klaar' });
    kluis = { sleutels: nieuw, geheugen: naarGeheugen(gelezen.data), beschadigd: 0 };
  } catch (err) {
    await kluisSchrijf((slot, records) => { slot.clear(); records.clear(); }).catch(() => {});
    throw err;
  }
  await ruimOudOp().catch(() => {});
  await stap(3);
}

// Haalt de onversleutelde database weg, één keer. Lukt het nu niet, dan bij de volgende keer openen.
async function ruimOudOp() {
  if ((await slotRecord()).oudWeg) return;
  if (dbBelofte) {
    const db = await dbBelofte.catch(() => null);
    if (db) { db.onversionchange = null; db.close(); }
    dbBelofte = null;
  }
  const weg = await new Promise((klaar) => {
    const r = indexedDB.deleteDatabase(NAAM);
    r.onsuccess = () => klaar(true);
    r.onerror = () => klaar(false);
    setTimeout(() => klaar(false), 4000);
  });
  if (weg) await pasSlotAan({ oudWeg: true });
}

async function ontgrendel(gegevens) {
  const s = await slotRecord();
  const sleutels = await K.werksleutels(gegevens);
  const { data, beschadigd } = await leesRecords(sleutels);
  kluis = { sleutels, geheugen: naarGeheugen(data), beschadigd };
  if (s.schema < VERSIE && !beschadigd) {
    await kluisVervang(controleerBackup({ app: 'krachtapp', schema: s.schema, data }).data);
    await pasSlotAan({ schema: VERSIE });
  }
  await ruimOudOp().catch(() => {});
  return { beschadigd };
}

const WACHT = [1, 5, 15, 60]; // minuten, na elke vijf foute pincodes
// Controleert de pincode en geeft de gegevenssleutel. Elke poging telt al voordat hij gecontroleerd is.
export async function metPin(pin) {
  const s = await slotRecord();
  if (s.wachtTot > Date.now()) throw fout('Wachten', 'Even wachten', { tot: s.wachtTot });
  const mis = s.mis + 1;
  const wachtTot = mis % 5 ? 0 : Date.now() + WACHT[Math.min(mis / 5, WACHT.length) - 1] * 60000;
  await pasSlotAan({ mis, wachtTot });
  let gegevens;
  try {
    gegevens = await K.pakUit(s.pin, pin, 'pin');
  } catch {
    if (wachtTot) throw fout('Wachten', 'Even wachten', { tot: wachtTot });
    throw fout('FoutePin', 'Deze pincode klopt niet.', { over: 5 - (mis % 5) });
  }
  await pasSlotAan({ mis: 0, wachtTot: 0 });
  return gegevens;
}
export async function metCode(code) {
  try {
    return await K.pakUit((await slotRecord()).herstel, K.schoonCode(code), 'herstel');
  } catch {
    throw fout('FouteCode', 'Deze herstelcode klopt niet.');
  }
}
export const metGezicht = async (geheim) => K.pakUitGezicht((await slotRecord()).face, geheim);
export const ontgrendelMet = ontgrendel;
