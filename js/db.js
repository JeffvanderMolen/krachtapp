// IndexedDB: opslag op het toestel, migraties, export en import van de backup.
//
// Regels die altijd gelden:
// - Verander het schema nooit zonder een nieuwe migratie onderaan `migraties`.
// - Bestaande migraties pas je nooit meer aan: een toestel dat ze al draaide, draait ze niet opnieuw.
// - Een backup van een ouder schema wordt bij het terugzetten eerst bijgewerkt (zie `exportMigraties`).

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
];

export const VERSIE = migraties.length;
export const STORES = ['instellingen', 'weekplan', 'trainingslog', 'looplog', 'eetlog', 'weekmenu', 'lichaam', 'gerechten', 'producten'];

// Werkt de inhoud van een backup bij van schema n naar n + 1. Index 0 hoort bij schema 1 naar 2.
const exportMigraties = [
  // Schema 1 naar 2: een lege lijst eigen producten erbij.
  (b) => ({ ...b, data: { ...b.data, producten: b.data.producten || [] } }),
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
  const db = await open();
  return verzoek(db.transaction(store).objectStore(store).get(sleutel));
}

export async function alle(store) {
  const db = await open();
  return verzoek(db.transaction(store).objectStore(store).getAll());
}

// Bewaar één record of een lijst records. Wacht tot het echt op schijf staat.
export async function zet(store, waarde) {
  const db = await open();
  const t = db.transaction(store, 'readwrite');
  const s = t.objectStore(store);
  (Array.isArray(waarde) ? waarde : [waarde]).forEach((w) => s.put(w));
  return klaarMet(t);
}

export async function wis(store, sleutel) {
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

export async function exporteer() {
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

// Vervangt alle gegevens door de backup, in één keer: lukt iets niet, dan blijft alles zoals het was.
export async function importeer(backup) {
  const b = controleerBackup(backup);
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
