// Het slot: inlogscherm, slot instellen, en pincode, Face ID of herstelcode wijzigen (Profiel, App).
import { icon, esc } from './icons.js';
import * as DB from '../db.js';
import * as F from '../faceid.js';
import * as K from '../kluis.js';
import { deelBackup } from './backup.js';

/* ---------- de stang: elk cijfer legt een schijf erop ---------- */

const MAAT = [[34, 104], [56, 84], [78, 60]]; // afstand tot het midden en hoogte, van binnen naar buiten
const stangHtml = () => {
  const schijf = ([dx, h], i, rechts) => {
    const r = `x="${rechts ? 170 + dx : 154 - dx}" y="${60 - h / 2}" width="16" height="${h}" rx="5"`;
    return `<rect class="s" ${r}/><rect class="v" data-n="${i * 2 + rechts}" ${r}/>`;
  };
  return `<svg class="stang" viewBox="0 0 340 120" role="img" aria-label="0 van 6 cijfers ingevuld"><g class="alles"><rect class="as" x="8" y="57" width="324" height="6" rx="3"/>
    <g class="links">${MAAT.map((m, i) => schijf(m, i, 0)).join('')}</g><g class="rechts">${MAAT.map((m, i) => schijf(m, i, 1)).join('')}</g></g></svg>`;
};
const toetsen = (face) => `<div class="toetsen">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="glass press" data-t="${n}">${n}</button>`).join('')}
  ${face ? `<button class="press" data-face aria-label="Open met Face ID">${icon('gezicht')}</button>` : '<span></span>'}<button class="glass press" data-t="0">0</button><button class="press" data-wis aria-label="Laatste cijfer wissen">${icon('wis')}</button></div>`;

const vul = (el, n) => {
  const s = el.querySelector('.stang');
  if (!s) return;
  s.querySelectorAll('.v').forEach((r) => r.classList.toggle('aan', +r.dataset.n < n));
  s.setAttribute('aria-label', `${n} van 6 cijfers ingevuld`);
};
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
async function hef(el) {
  vul(el, 6);
  await wacht(200);
  el.querySelector('.stang')?.classList.add('open');
  await wacht(matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 420);
}
const zeg = (el, tekst, mis = false) => {
  const p = el.querySelector('.status');
  if (!p) return;
  p.textContent = tekst;
  p.classList.toggle('mis', mis);
};
function schud(el) {
  const s = el.querySelector('.stang');
  s?.classList.add('fout');
  setTimeout(() => s?.classList.remove('fout'), 420);
}

// Zes cijfers invullen, met de toetsen op het scherm of het toetsenbord. `klaar(pin)` mag een belofte geven.
function pinInvoer(el, klaar) {
  let p = '', dicht = false;
  const cijfer = async (c) => {
    if (dicht || p.length === 6) return;
    p += c;
    vul(el, p.length);
    if (p.length < 6) return;
    dicht = true;
    await wacht(260); // laat de laatste schijf zien
    const pin = p;
    p = '';
    await klaar(pin);
    dicht = false;
  };
  const wis = () => { if (!dicht) vul(el, (p = p.slice(0, -1)).length); };
  el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => cijfer(b.dataset.t)));
  el.querySelector('[data-wis]').onclick = wis;
  const veld = el.querySelector('.toetsen');
  const toets = (e) => {
    if (!veld.isConnected) return removeEventListener('keydown', toets);
    if (/^\d$/.test(e.key)) cijfer(e.key);
    else if (e.key === 'Backspace') wis();
  };
  addEventListener('keydown', toets);
}

// Pincode controleren, met uitleg bij een foute code of een wachttijd. Geeft de gegevenssleutel, of null.
async function probeerPin(el, pin) {
  try {
    zeg(el, 'Even controleren');
    return await DB.metPin(pin);
  } catch (err) {
    vul(el, 0);
    if (err.name === 'Wachten') wachttijd(el, err.tot);
    else if (err.name === 'FoutePin') {
      schud(el);
      zeg(el, `Deze pincode klopt niet. Nog ${err.over} ${err.over === 1 ? 'poging' : 'pogingen'}, daarna moet je even wachten.`, true);
    } else {
      console.error(err);
      zeg(el, 'De opslag reageert niet. Sluit de app en open hem opnieuw.', true);
    }
    return null;
  }
}
function wachttijd(el, tot) {
  const veld = el.querySelector('.toetsen');
  const knoppen = veld.querySelectorAll('[data-t],[data-wis]');
  const tik = () => {
    if (!veld.isConnected) return;
    const s = Math.ceil((tot - Date.now()) / 1000);
    knoppen.forEach((b) => (b.disabled = s > 0));
    if (s <= 0) return zeg(el, 'Probeer het opnieuw.');
    zeg(el, `Te vaak mis. Probeer het over ${s > 90 ? `${Math.ceil(s / 60)} minuten` : `${s} seconden`} opnieuw, of gebruik een andere manier.`, true);
    setTimeout(tik, 1000);
  };
  tik();
}

const teMakkelijk = (p) => /^(\d)\1{5}$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p) || /^(\d{2})\1\1$/.test(p) || /^(\d{3})\1$/.test(p);

// Twee keer een nieuwe pincode kiezen. `boven` is de html boven de titel.
function kiesPin(el, boven, titel = 'Kies een pincode') {
  return new Promise((klaar) => {
    let eerste = '';
    const teken = (tekst, mis) => {
      el.innerHTML = `<section class="slot">${boven}<h1 class="d kop-k" tabindex="-1">${eerste ? 'Nog een keer dezelfde' : titel}</h1>
        <div class="midden">${stangHtml()}<p class="status" role="status"></p></div>${toetsen(false)}</section>`;
      zeg(el, tekst || (eerste ? 'Zo weet je zeker dat hij klopt.' : 'Zes cijfers. Neem niet de pincode van je iPhone.'), mis);
      pinInvoer(el, (p) => {
        if (!eerste && teMakkelijk(p)) return teken('Deze is te makkelijk te raden. Kies een andere.', true);
        if (!eerste) { eerste = p; return teken(); }
        if (p === eerste) return klaar(p);
        eerste = '';
        teken('Dat was een andere pincode. Kies opnieuw.', true);
      });
    };
    teken();
    el.querySelector('h1').focus({ preventScroll: true });
  });
}

const gezichtFout = (err) => err?.name === 'NotAllowedError' ? 'Face ID is afgebroken. Probeer het nog eens.'
  : err?.name === 'GeenGeheim' ? 'Je toestel gaf geen sleutel terug.' : 'Face ID lukte niet.';

// Passkey maken en de geheime waarde ophalen. Soms geeft het toestel die pas bij een tweede keer Face ID.
function gezichtMaker() {
  const zout = K.willekeurig(32);
  let id = null;
  return async () => {
    let geheim = null;
    if (!id) {
      const r = await F.maak('Krachtapp', zout);
      id = r.id;
      geheim = r.geheim;
    }
    geheim ||= await F.open(id, zout);
    if (!geheim) throw Object.assign(new Error(), { name: 'GeenGeheim' });
    return { id, zout, geheim };
  };
}
// Geeft { id, zout, geheim }, of null voor alleen de pincode.
function kiesGezicht(el, boven, nee) {
  return new Promise((klaar) => {
    const maak = gezichtMaker();
    el.innerHTML = `<section class="slot">${boven}<h1 class="d kop-k" tabindex="-1">Open met Face ID</h1>
      <p>Je iPhone vraagt om een passkey voor de Krachtapp te bewaren. Daarmee komt de sleutel van je gegevens vrij. Je gezicht zelf blijft bij Apple op je toestel.</p>
      <div class="midden groot-i">${icon('gezicht')}<p class="status" role="status"></p></div>
      <div class="onder"><button class="knop glass tint press" data-ja>Face ID gebruiken</button><button class="knop vlak press" data-nee>${nee}</button></div></section>`;
    el.querySelector('h1').focus({ preventScroll: true });
    const ja = el.querySelector('[data-ja]');
    ja.onclick = () => {
      const bezig = maak(); // eerst de aanvraag: Safari staat hem alleen toe direct na de tik
      ja.disabled = true;
      zeg(el, '');
      bezig.then(klaar, (err) => {
        ja.disabled = false;
        zeg(el, err.name === 'GeenGeheim' ? 'Je toestel gaf geen sleutel terug. Kies voor alleen de pincode.' : gezichtFout(err), true);
      });
    };
    el.querySelector('[data-nee]').onclick = () => klaar(null);
  });
}

// Herstelcode tonen en laten bevestigen met twee groepen van papier.
function toonCode(el, boven, code, terug) {
  const g = K.groepen(code);
  const vraagNr = [...K.willekeurig(5)].map((w, i) => [w, i]).sort((a, b) => a[0] - b[0]).slice(0, 2).map((x) => x[1]).sort();
  return new Promise((klaar) => {
    const toon = () => {
      el.innerHTML = `<section class="slot">${boven}<h1 class="d kop-k" tabindex="-1">Schrijf je herstelcode op</h1>
        <p><b>Pincode kwijt en geen Face ID? Dan is dit de enige weg terug.</b> Niemand anders kan hem opzoeken, ook de app niet. Je hebt hem ook nodig om een backup terug te zetten.</p>
        <ol class="code">${g.map((c, i) => `<li><i>Groep ${i + 1}</i><b>${c}</b></li>`).join('')}</ol>
        <p>Een 0 is altijd een nul. De letters I, L, O en U komen niet voor.</p>
        <div class="midden"></div><div class="onder"><button class="knop glass tint press" data-ok>Ik heb hem opgeschreven</button>${terug ? '<button class="knop vlak press" data-terug>Annuleren</button>' : ''}</div></section>`;
      scrollTo(0, 0);
      el.querySelector('h1').focus({ preventScroll: true });
      el.querySelector('[data-ok]').onclick = controle;
      if (terug) el.querySelector('[data-terug]').onclick = () => klaar(false);
    };
    const controle = () => {
      el.innerHTML = `<section class="slot">${boven}<h1 class="d kop-k" tabindex="-1">Pak je papier erbij</h1><p>Neem twee groepen over van wat je hebt opgeschreven.</p>
        ${vraagNr.map((n) => `<label class="vak"><span>Groep ${n + 1}</span><input data-g="${n}" maxlength="4" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>`).join('')}
        <p class="status" role="status"></p>
        <div class="onder"><button class="knop glass tint press" data-ok disabled>Klopt, ga verder</button><button class="knop vlak press" data-weer>Toon de code opnieuw</button></div></section>`;
      const v = [...el.querySelectorAll('[data-g]')];
      const kijk = () => {
        const w = v.map((i) => K.schoonCode(i.value));
        const goed = v.every((i, k) => w[k] === g[i.dataset.g]);
        el.querySelector('[data-ok]').disabled = !goed;
        zeg(el, !goed && w.every((x) => x.length === 4) ? 'Dit komt niet overeen. Kijk je papier na of toon de code opnieuw.' : '', true);
      };
      v.forEach((i) => (i.oninput = kijk));
      scrollTo(0, 0);
      v[0].focus({ preventScroll: true });
      el.querySelector('[data-ok]').onclick = () => klaar(true);
      el.querySelector('[data-weer]').onclick = toon;
    };
    toon();
  });
}

/* ---------- inloggen ---------- */

const ZELF = 'krachtapp-zelf-op-slot';

// Toont het inlogscherm en is klaar zodra de gegevens open zijn. Geeft { beschadigd }.
export async function inloggen(el) {
  const info = await DB.slotInfo();
  const face = info.face && (await F.kan()) ? info.face : null;
  return new Promise((klaar) => {
    const open = async (gegevens) => {
      try {
        const [r] = await Promise.all([DB.ontgrendelMet(gegevens), hef(el)]);
        klaar(r);
      } catch (err) {
        console.error(err);
        el.innerHTML = `<section class="slot"><div class="midden"><h1 class="d kop-k">Openen lukte niet</h1><p>${esc(err.message)} Je gegevens zijn niet veranderd. Sluit de app en open hem opnieuw.</p></div></section>`;
      }
    };
    let lopend = null; // er kan maar één vraag om Face ID tegelijk lopen
    const vraagGezicht = async () => {
      lopend?.abort();
      const deze = (lopend = new AbortController());
      const geheim = await F.open(face.id, face.zout, deze.signal);
      if (!geheim) throw Object.assign(new Error(), { name: 'GeenGeheim' });
      const gegevens = await DB.metGezicht(geheim);
      if (!deze.signal.aborted) await open(gegevens);
    };
    const metGezicht = () => vraagGezicht().catch((err) => err?.name !== 'AbortError' && zeg(el, `${gezichtFout(err)} Je pincode werkt ook.`, true));
    // Bij het openen van de app meteen om Face ID vragen. Breek je af, of staat iOS het niet toe zonder tik,
    // dan blijft het gewone scherm staan, zonder foutmelding.
    const vanzelf = async () => {
      const scherm = el.querySelector('.slot');
      const nog = () => scherm.isConnected && !lopend;
      while (document.hidden) await new Promise((r) => document.addEventListener('visibilitychange', r, { once: true }));
      for (let i = 0; i < 20 && !document.hasFocus(); i++) await wacht(50);
      for (let keer = 0; keer < 2 && nog(); keer++) {
        const start = Date.now();
        try {
          return await vraagGezicht();
        } catch (err) {
          // Meteen geweigerd, dus nog niets in beeld geweest: één keer opnieuw als het scherm er rustig staat.
          if (err?.name !== 'NotAllowedError' || Date.now() - start > 300) return;
          lopend = null;
          await wacht(500);
        }
      }
    };
    const begin = () => {
      el.innerHTML = `<section class="slot"><div class="midden">${stangHtml()}</div>
        <h1 class="d">Krachtapp</h1><p class="status links" role="status">Vergrendeld. Je gegevens zijn versleuteld.</p>
        <div class="onder"><button class="start glass tint press" data-face>Open met Face ID<span class="circle">${icon('gezicht')}</span></button>
        <button class="knop glass press" data-pin>Pincode gebruiken</button>${account}</div></section>`;
      el.querySelector('[data-face]').onclick = metGezicht;
      el.querySelector('[data-pin]').onclick = pincode;
    };
    const account = '<button class="account" disabled>Inloggen met account<small>Komt later</small></button>';
    const pincode = () => {
      lopend?.abort();
      el.innerHTML = `<section class="slot"><h1 class="d ${face ? 'kop-k' : ''}">${face ? 'Vul je pincode in' : 'Krachtapp'}</h1>
        <div class="midden">${stangHtml()}<p class="status" role="status">${face ? '' : 'Vul je pincode in.'}</p></div>${toetsen(!!face)}
        <div class="rij2"><button class="tekstknop" data-kwijt>Pincode vergeten</button></div>${face ? '' : account}</section>`;
      if (face) el.querySelector('[data-face]').onclick = metGezicht;
      el.querySelector('[data-kwijt]').onclick = herstel;
      pinInvoer(el, async (p) => {
        const g = await probeerPin(el, p);
        if (g) { zeg(el, ''); await open(g); }
      });
      if (info.wachtTot > Date.now()) wachttijd(el, info.wachtTot);
    };
    const herstel = () => {
      el.innerHTML = `<section class="slot"><h1 class="d kop-k">Open met je herstelcode</h1>
        <p>De 20 tekens die je hebt opgeschreven. Hoofdletters en spaties maken niet uit. Daarna kies je een nieuwe pincode.</p>
        <form novalidate><label class="vak breed"><span>Herstelcode</span><input name="code" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>
        <p class="status" role="status"></p><div class="onder"><button class="knop glass tint press">Verder</button><button type="button" class="knop vlak press" data-terug>Terug</button></div></form></section>`;
      el.querySelector('[data-terug]').onclick = face ? begin : pincode;
      const form = el.querySelector('form');
      form.onsubmit = async (e) => {
        e.preventDefault();
        const code = K.schoonCode(form.code.value);
        if (code.length !== K.CODE_LENGTE) return zeg(el, `De code heeft ${K.CODE_LENGTE} tekens, dit zijn er ${code.length}.`, true);
        zeg(el, 'Even controleren');
        try {
          const g = await DB.metCode(code);
          await DB.zetPin(g, await kiesPin(el, '', 'Kies een nieuwe pincode'));
          await open(g);
        } catch (err) {
          zeg(el, err.name === 'FouteCode' ? 'Deze herstelcode klopt niet. Kijk elke groep na.' : 'Dit lukte niet. Sluit de app en probeer het opnieuw.', true);
        }
      };
      form.code.focus({ preventScroll: true });
    };
    // Na "Nu vergrendelen" niet vanzelf: dan zou de app meteen weer opengaan.
    const zelfOpSlot = sessionStorage.getItem(ZELF);
    sessionStorage.removeItem(ZELF);
    if (face) {
      begin();
      if (!zelfOpSlot) vanzelf();
    } else pincode();
  });
}

/* ---------- instellen en wijzigen, vanuit de app ---------- */

const voort = (n) => `<div class="voort" role="img" aria-label="Stap ${n} van 5">${[1, 2, 3, 4, 5].map((i) => `<i${i <= n ? ' class="aan"' : ''}></i>`).join('')}</div>`;

let vakNu = null;
// state.slotTaak: instellen, pin, face of code.
export function slot(el, ctx) {
  ctx.ghost('');
  const taak = ctx.state.slotTaak;
  // Weg van dit scherm: wat nog loopt, tekent niet meer.
  if (vakNu?.isConnected) return; // opnieuw tekenen (nieuwe dag, terug in de app) begint het instellen niet opnieuw
  const vak = (vakNu = document.createElement('div'));
  el.replaceChildren(vak);
  (taak === 'instellen' ? instellen(vak, ctx) : wijzigen(vak, ctx, taak)).catch((err) => {
    console.error(err);
    ctx.toast('Dit lukte niet. Er is niets veranderd.');
    if (vak.isConnected) ctx.go('home');
  });
}
const naarSlot = (ctx) => { ctx.state.instelDeel = 'slot'; ctx.go('instellingen'); };

// Nog niets gelogd, zoals direct na de intake: dan valt er niets te bewaren en begint het slot zonder backup.
const nogLeeg = (s) => ![s.log, s.lichaam, s.eetlog, s.looplog, s.weekmenu, s.gerechtenEigen].some((x) => x.length) && !s.producten.some((p) => p.eigen);

async function instellen(el, ctx) {
  const { state } = ctx;
  const leeg = nogLeeg(state);
  await new Promise((klaar) => {
    el.innerHTML = `<section class="slot">${voort(1)}<h1 class="d kop-k" tabindex="-1">Zet een slot op je gegevens</h1>
      <p>Daarna kan niemand je trainingen, gewicht en taille lezen zonder je gezicht of pincode.</p>
      <ul class="lijstje">${leeg ? '' : `<li>${icon('bewaar')}<span><b>Eerst een backup</b><small>Bewaar hem in Bestanden. Pas daarna gaat de app verder.</small></span></li>`}
      <li>${icon('slot')}<span><b>Pincode en Face ID</b><small>De pincode werkt altijd, ook als Face ID het niet doet.</small></span></li>
      <li>${icon('schild')}<span><b>Een herstelcode</b><small>Leg pen en papier klaar.</small></span></li></ul>
      <div class="midden"></div><div class="onder"><button class="knop glass tint press" data-backup>${leeg ? `${icon('slot')}Slot instellen` : `${icon('bewaar')}Backup maken`}</button><button class="knop vlak press" data-later>Later instellen</button></div></section>`;
    el.querySelector('h1').focus({ preventScroll: true });
    el.querySelector('[data-later]').onclick = async () => {
      await ctx.DB.zetInstelling('slot-later', new Date().toISOString()).catch(ctx.fout);
      state.slotTaak = '';
      ctx.go('home');
    };
    let gemaakt = false;
    const b = el.querySelector('[data-backup]');
    b.onclick = async () => {
      if (gemaakt || leeg) return klaar();
      b.disabled = true;
      gemaakt = await deelBackup(ctx);
      b.disabled = false;
      if (!gemaakt) return;
      el.querySelector('h1').textContent = 'Staat je backup in Bestanden?';
      el.querySelector('h1 + p').textContent = 'Kijk even of hij er echt staat. Gaat er iets mis bij het versleutelen, dan zet je hiermee alles terug.';
      b.textContent = 'Ja, hij staat er';
    };
  });
  const pin = await kiesPin(el, voort(2));
  const face = (await F.kan()) ? await kiesGezicht(el, voort(3), 'Alleen de pincode') : null;
  const code = K.maakCode();
  await toonCode(el, voort(4), code);
  if (!el.isConnected) return;

  el.innerHTML = `<section class="slot">${voort(5)}<h1 class="d kop-k" role="status">Gegevens versleutelen</h1><p>Houd de app even open.</p>
    <ul class="lijstje">${[['Kopie versleutelen', 'Je oude gegevens blijven nog staan'], ['Alles teruglezen en vergelijken', 'Elk onderdeel moet precies gelijk zijn'], ['Onversleutelde gegevens weghalen', 'Pas als alles klopt']]
      .map(([a, b]) => `<li class="wacht">${icon('check')}<span><b>${a}</b><small>${b}</small></span></li>`).join('')}</ul>
    <div class="midden"></div><div class="onder"></div></section>`;
  const h = el.querySelector('h1'), p = h.nextElementSibling, onder = el.querySelector('.onder');
  try {
    await ctx.DB.maakSlot({ pin, code, face }, async (n) => {
      el.querySelectorAll('.lijstje li')[n - 1].classList.remove('wacht');
      await wacht(350);
    });
  } catch (err) {
    console.error(err);
    h.textContent = 'Het slot staat er niet op';
    p.textContent = `${err.message} Er is niets veranderd: je gegevens staan er nog precies zo. De herstelcode die je opschreef, geldt niet.`;
    onder.innerHTML = '<button class="knop glass tint press" data-klaar>Naar Home</button>';
    onder.querySelector('[data-klaar]').onclick = () => { state.slotTaak = ''; ctx.go('home'); };
    return;
  }
  state.slotTaak = '';
  state.slot = 'open';
  await ctx.bewaking();
  h.textContent = 'Je gegevens zijn versleuteld';
  p.textContent = `Maak nu een ${leeg ? '' : 'nieuwe '}backup. Die open je alleen met je herstelcode.${leeg ? '' : ' De backup van net is nog leesbaar voor iedereen, dus gooi die daarna weg.'}`;
  onder.innerHTML = `<button class="knop glass tint press" data-backup>${icon('bewaar')}Versleutelde backup maken</button><button class="knop vlak press" data-klaar>Nu niet</button>`;
  onder.querySelector('[data-klaar]').onclick = () => ctx.go('home');
  onder.querySelector('[data-backup]').onclick = async () => { if (await deelBackup(ctx)) ctx.go('home'); };
}

// Pincode, Face ID of herstelcode wijzigen: eerst de huidige pincode.
async function wijzigen(el, ctx, taak) {
  const gegevens = await new Promise((klaar) => {
    el.innerHTML = `<section class="slot"><div class="bar"><button class="circle glass press" data-terug aria-label="Terug">${icon('terug')}</button></div><h1 class="d kop-k">Eerst je huidige pincode</h1>
      <div class="midden">${stangHtml()}<p class="status" role="status"></p></div>${toetsen(false)}</section>`;
    el.querySelector('[data-terug]').onclick = () => naarSlot(ctx);
    pinInvoer(el, async (p) => { const g = await probeerPin(el, p); if (g) klaar(g); });
  });
  if (!el.isConnected) return;
  let klaar = '';
  if (taak === 'pin') {
    await ctx.DB.zetPin(gegevens, await kiesPin(el, '', 'Kies een nieuwe pincode'));
    klaar = 'Pincode gewijzigd';
  } else if (taak === 'face') {
    const f = await kiesGezicht(el, '', 'Annuleren');
    if (f) { await ctx.DB.zetGezicht(gegevens, f); klaar = 'Face ID staat aan'; }
  } else if (taak === 'code') {
    const code = K.maakCode();
    // De nieuwe code geldt pas na het bevestigen.
    if (await toonCode(el, '', code, true)) { await ctx.DB.zetCode(gegevens, code); klaar = 'Nieuwe herstelcode bewaard'; }
  }
  ctx.state.slotTaak = '';
  if (klaar) ctx.toast(klaar);
  naarSlot(ctx);
}

/* ---------- vergrendelen op de achtergrond ---------- */

const TERUG = 'krachtapp-terug';
const TERUG_MAG = ['training', 'finisher', 'vandaag', 'week', 'eten', 'boodschappen', 'weekmenu', 'voortgang'];
// Na het openen terug naar het scherm waar je was. Alleen de naam van het scherm wordt onthouden.
export function schermVanNet() {
  const s = sessionStorage.getItem(TERUG);
  sessionStorage.removeItem(TERUG);
  return TERUG_MAG.includes(s) ? s : '';
}

let bezig = false;
// `zelf`: met de knop in de instellingen, niet door de tijd op de achtergrond.
export async function vergrendel(zelf = false) {
  if (bezig) return;
  bezig = true;
  if (zelf) sessionStorage.setItem(ZELF, '1');
  dek(true);
  sessionStorage.setItem(TERUG, location.hash.slice(1));
  await Promise.race([DB.rustig(), wacht(3000)]);
  location.reload(); // wist de sleutel en alle gegevens uit het geheugen
}
function dek(aan) {
  let d = document.getElementById('dek');
  if (aan && !d) {
    d = document.createElement('div');
    d.id = 'dek';
    document.body.append(d);
  } else if (!aan) d?.remove();
}

let minuten = null;
export const zetWachttijd = (m) => (minuten = m);
let wegSinds = 0, timer;
// Werkt met een tijdstempel: iOS zet timers stil zolang de app op de achtergrond staat.
document.addEventListener('visibilitychange', () => {
  if (minuten === null) return;
  clearTimeout(timer);
  if (document.hidden) {
    wegSinds = Date.now();
    dek(true); // ook in het overzicht van apps is dan niets te lezen
    timer = setTimeout(() => vergrendel(), minuten * 60000);
  } else if (wegSinds && Date.now() - wegSinds >= minuten * 60000) vergrendel();
  else if (!bezig) dek(false);
});
