// Versleuteling voor het slot (WebCrypto). Alleen rekenwerk: opslaan gebeurt in db.js.
//
// Eén willekeurige gegevenssleutel (32 bytes) versleutelt alles met AES-GCM. Die sleutel staat nooit leesbaar op het
// toestel: hij is apart ingepakt met de pincode, met de herstelcode en met de geheime waarde van Face ID.

export const RONDES = 600000; // PBKDF2 met SHA-256, het advies van OWASP
const ALFABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // zonder I, L, O en U
export const CODE_LENGTE = 20;

const tekst = new TextEncoder();
const uitTekst = new TextDecoder();
export const willekeurig = (n) => crypto.getRandomValues(new Uint8Array(n));

export function naarB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export const naarBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/* ---------- herstelcode ---------- */

export const maakCode = () => [...willekeurig(CODE_LENGTE)].map((b) => ALFABET[b & 31]).join('');
export const groepen = (code) => code.match(/.{4}/g) || [];
// Wat iemand intikt: streepjes, spaties en hoofdletters maken niet uit, en een O is een 0.
export const schoonCode = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

/* ---------- versleutelen ---------- */

// `plek` hoort bij de inhoud: een record dat op een andere plek wordt gezet, gaat niet open.
export async function versleutel(sleutel, bytes, plek) {
  const iv = willekeurig(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: tekst.encode(plek) }, sleutel, bytes);
  return { iv: naarB64(iv), data: naarB64(new Uint8Array(data)) };
}
export async function ontsleutel(sleutel, pak, plek) {
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: naarBytes(pak.iv), additionalData: tekst.encode(plek) }, sleutel, naarBytes(pak.data))
  );
}
export const versleutelObject = (sleutel, object, plek) => versleutel(sleutel, tekst.encode(naarJson(object)), plek);
export const ontsleutelObject = async (sleutel, pak, plek) => JSON.parse(uitTekst.decode(await ontsleutel(sleutel, pak, plek)));

// JSON, maar met een fout bij iets wat JSON niet kan bewaren. Zo raakt er nooit stil iets kwijt.
export function naarJson(object) {
  return JSON.stringify(object, function (sleutel, waarde) {
    const w = this[sleutel];
    const goed = w === null || ['string', 'boolean', 'undefined'].includes(typeof w) || (typeof w === 'number' && Number.isFinite(w))
      || Array.isArray(w) || (typeof w === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(w)));
    if (!goed) throw new Error(`Dit onderdeel is niet te versleutelen: ${sleutel}`);
    return waarde;
  });
}

/* ---------- sleutels ---------- */

async function hkdf(geheim, doel, soort, gebruik) {
  const basis = await crypto.subtle.importKey('raw', geheim, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: tekst.encode(doel) }, basis, soort, false, gebruik);
}

// De werksleutels uit de gegevenssleutel. Niet uit te lezen, ook niet door de app zelf.
export async function werksleutels(gegevens) {
  const [data, naam] = await Promise.all([
    hkdf(gegevens, 'krachtapp gegevens', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']),
    hkdf(gegevens, 'krachtapp namen', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']),
  ]);
  return { data, naam };
}
// Een onherkenbare naam per record: ook datums en namen van onderdelen blijven verborgen.
export const recordNaam = async (sleutels, store, sleutel) =>
  naarB64(new Uint8Array(await crypto.subtle.sign('HMAC', sleutels.naam, tekst.encode(`${store}\n${JSON.stringify(sleutel)}`))));

async function uitGeheim(geheim, zout, rondes) {
  const basis = await crypto.subtle.importKey('raw', tekst.encode(geheim), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: zout, iterations: rondes }, basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// Pak de gegevenssleutel in met een pincode of herstelcode. `soort` is 'pin' of 'herstel'.
export async function pakIn(gegevens, geheim, soort) {
  const zout = willekeurig(16);
  return { zout: naarB64(zout), rondes: RONDES, ...(await versleutel(await uitGeheim(geheim, zout, RONDES), gegevens, soort)) };
}
export const pakUit = async (pak, geheim, soort) => ontsleutel(await uitGeheim(geheim, naarBytes(pak.zout), pak.rondes), pak, soort);

// Hetzelfde met de geheime waarde van Face ID (zie faceid.js).
const gezicht = (geheim) => hkdf(geheim, 'krachtapp face', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']);
export const pakInGezicht = async (gegevens, geheim) => versleutel(await gezicht(geheim), gegevens, 'face');
export const pakUitGezicht = async (pak, geheim) => ontsleutel(await gezicht(geheim), pak, 'face');
