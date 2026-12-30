// Face ID via een passkey (WebAuthn). Met de PRF-extensie geeft de iPhone na Face ID steeds dezelfde geheime waarde terug.
// Daar maakt de app een sleutel van. Zonder die waarde zou Face ID alleen een scherm openen en niets beschermen.
// De aanvraag gaat meteen de deur uit, zonder eerst op iets te wachten: Safari staat hem alleen toe direct na een tik.

const willekeurig = (n) => crypto.getRandomValues(new Uint8Array(n));
const uitkomst = (cred) => {
  const u = cred.getClientExtensionResults()?.prf?.results?.first;
  return u ? new Uint8Array(u) : null;
};

// Kan dit toestel een passkey met Face ID (of Touch ID) maken?
export async function kan() {
  if (!isSecureContext || !('PublicKeyCredential' in self) || !crypto.subtle) return false;
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
}

// Maakt een passkey. Geeft { id, prf, geheim }: prf zegt of het toestel PRF meldt. Het geheim is er soms pas bij `open`.
export async function maak(naam, zout) {
  const cred = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Krachtapp' },
      user: { id: willekeurig(16), name: naam, displayName: naam },
      challenge: willekeurig(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      timeout: 60000,
      extensions: { prf: { eval: { first: zout } } },
    },
  });
  return { id: new Uint8Array(cred.rawId), prf: !!cred.getClientExtensionResults()?.prf?.enabled, geheim: uitkomst(cred) };
}

// Vraagt Face ID en geeft de geheime waarde (32 bytes), of null als het toestel die niet geeft.
// Met `signaal` (AbortSignal) is de vraag weer in te trekken.
export async function open(id, zout, signaal) {
  const cred = await navigator.credentials.get({
    signal: signaal,
    publicKey: {
      challenge: willekeurig(32),
      allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }],
      userVerification: 'required',
      timeout: 60000,
      extensions: { prf: { eval: { first: zout } } },
    },
  });
  return uitkomst(cred);
}

// Van de geheime waarde naar een AES-sleutel, die de app zelf niet kan uitlezen.
export async function sleutel(geheim, doel) {
  const basis = await crypto.subtle.importKey('raw', geheim, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode(doel) },
    basis,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
