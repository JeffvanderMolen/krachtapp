// Proef met Face ID (tijdelijk, voor het slot van laag 1): kan deze iPhone na Face ID een sleutel vrijgeven?
// Raakt de gegevens van de app niet aan. Bewaart alleen een versleutelde testzin in localStorage, buiten de database en de backup.
import { icon, esc } from './icons.js';
import * as F from '../faceid.js';

const SLEUTEL = 'krachtapp-proef-faceid';
const ZIN = 'Krachtapp testzin';
const DOEL = 'krachtapp-proef';
const naarTekst = (b) => btoa(String.fromCharCode(...b));
const naarBytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const lees = () => { try { return JSON.parse(localStorage.getItem(SLEUTEL)) || null; } catch { return null; } };

// Blijft alleen bestaan zolang de app open is: zo weet stap 3 dat de app echt gesloten is geweest.
let dezeKeer = false;
const zout = crypto.getRandomValues(new Uint8Array(32));

export function proef(el) {
  let kan = null, bezig = false, melding = '', mis = false;

  const toestel = () => {
    const v = /Version\/([\d.]+)/.exec(navigator.userAgent)?.[1];
    const los = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    return `${v ? `Safari ${v}` : 'Andere browser'}, ${los ? 'app op het beginscherm' : 'in de browser'}`;
  };

  function teken() {
    const s = lees();
    const nr = !s ? 1 : !s.data ? 2 : 3;
    const klaar = !!s?.geslaagd;
    const stappen = [
      ['Passkey maken', 'Je iPhone vraagt of je er een wilt bewaren'],
      ['Sleutel ophalen met Face ID', 'De app versleutelt er een testzin mee'],
      ['Opnieuw openen na een herstart', 'Sluit de app helemaal, open hem weer en kom hier terug'],
    ];
    const knop = { 1: 'Passkey maken', 2: 'Sleutel ophalen', 3: 'Testzin openen' }[nr];
    el.innerHTML = `<h2 class="d">Proef met Face ID</h2>
      <p>Kan je iPhone na Face ID de sleutel van je gegevens vrijgeven? Dit zoekt het uit. Je trainingen en metingen blijven ongemoeid.</p>
      <ol class="proef">${stappen.map(([a, b], i) => {
        const af = klaar || i + 1 < nr;
        return `<li${af ? ' class="af"' : ''}><span class="nr">${af ? icon('check') : i + 1}</span><span><b>${a}</b><small>${b}</small></span></li>`;
      }).join('')}</ol>
      <p class="uitslag${mis ? ' mis' : ''}" role="status">${esc(klaar ? 'Geslaagd. Face ID kan je gegevens openen, ook na een herstart.' : kan === false ? 'Face ID is hier niet beschikbaar. Open de app via https op je iPhone.' : melding)}</p>
      ${klaar || kan === false ? '' : `<button class="knop glass tint press" data-proef${bezig || kan === null || (nr === 3 && dezeKeer) ? ' disabled' : ''}>${knop}</button>`}
      ${s ? '<button class="knop vlak press" data-weg>Proef wissen</button>' : ''}
      <p class="klein">${esc(toestel())}${s ? `. PRF gemeld: ${s.prf ? 'ja' : 'nee'}` : ''}${s?.fout ? `. Laatste fout: ${esc(s.fout)}` : ''}</p>
      ${s ? '<p class="klein">De passkey zelf verwijder je in de app Wachtwoorden. Hij heet Krachtapp proef.</p>' : ''}`;
    const k = el.querySelector('[data-proef]');
    if (k) k.onclick = () => doe(nr, s);
    const w = el.querySelector('[data-weg]');
    if (w) w.onclick = () => { localStorage.removeItem(SLEUTEL); dezeKeer = false; melding = ''; mis = false; teken(); };
  }

  const bewaar = (s) => localStorage.setItem(SLEUTEL, JSON.stringify(s));

  async function doe(nr, s) {
    if (bezig) return;
    bezig = true;
    melding = '';
    mis = false;
    try {
      // Eerst de aanvraag, dan pas het scherm bijwerken: Safari wil hem direct na de tik.
      const vraag = nr === 1 ? F.maak('Krachtapp proef', zout) : F.open(naarBytes(s.id), naarBytes(s.zout));
      teken();
      const r = await vraag;
      if (nr === 1) {
        bewaar({ id: naarTekst(r.id), zout: naarTekst(zout), prf: r.prf });
        melding = 'Passkey gemaakt. Haal nu de sleutel op.';
      } else {
        if (!r) throw Object.assign(new Error(), { name: 'GeenPRF' });
        const sl = await F.sleutel(r, DOEL);
        if (nr === 2) {
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sl, new TextEncoder().encode(ZIN)));
          bewaar({ ...s, iv: naarTekst(iv), data: naarTekst(data), fout: undefined });
          dezeKeer = true;
          melding = 'Je iPhone gaf de sleutel vrij. Sluit de app nu helemaal: veeg hem weg uit het overzicht van apps.';
        } else {
          const tekst = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: naarBytes(s.iv) }, sl, naarBytes(s.data)));
          if (tekst !== ZIN) throw Object.assign(new Error(), { name: 'AndereZin' });
          bewaar({ ...s, geslaagd: true, fout: undefined });
        }
      }
    } catch (err) {
      mis = true;
      const naam = err?.name || 'Onbekend';
      melding = {
        NotAllowedError: 'Afgebroken of te lang gewacht. Probeer het nog eens.',
        GeenPRF: 'Face ID werkte, maar je iPhone gaf geen sleutel terug. Dan bouwen we het slot met alleen de pincode.',
        OperationError: 'Je iPhone gaf een andere sleutel dan de eerste keer. Dan is Face ID hier niet betrouwbaar genoeg.',
      }[naam] || 'Dit lukte niet. Maak een schermafbeelding van dit scherm.';
      const nu = lees();
      if (nu) bewaar({ ...nu, fout: naam });
      else if (!(naam === 'NotAllowedError')) melding += ` (${naam})`;
    } finally {
      bezig = false;
      if (el.isConnected) teken();
    }
  }

  teken();
  F.kan().then((k) => { kan = k; if (el.isConnected && !bezig) teken(); });
}
