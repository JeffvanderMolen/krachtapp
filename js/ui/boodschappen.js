// Boodschappenlijst: alle ingrediënten van het weekmenu opgeteld per eenheid, per afdeling.
// Afvinken wordt per week bewaard. Kopiëren geeft platte tekst van wat nog niet is afgevinkt.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { etenSub } from './gerechten.js';
import { openBlad } from './blad.js';

const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};

export function boodschappen(el, ctx) {
  const { state, P, E, DB } = ctx;
  const dezeWeek = P.isoDatum(P.maandagVan(new Date()));
  if (!state.menuWeek) state.menuWeek = dezeWeek;
  const week = state.menuWeek;
  const ma = datumVan(week);
  const menu = E.menuVan(state.weekmenu, week);
  const opProduct = new Map(state.producten.map((p) => [p.id, p]));
  const lijst = E.boodschappen(menu, state.gerechten, opProduct);
  const avonden = menu.filter(Boolean).length;
  const relatief = { [dezeWeek]: 'deze week', [P.isoDatum(P.plusDagen(datumVan(dezeWeek), 7))]: 'volgende week', [P.isoDatum(P.plusDagen(datumVan(dezeWeek), -7))]: 'vorige week' };
  const weekTekst = relatief[week] || `week ${P.weekNummer(ma)}`;
  const sleutel = `boodschappen-${week}`;
  ctx.ghost(String(lijst.length || ''));

  if (!avonden) {
    el.innerHTML = `<section class="scherm boodschappen"><div class="wrap">
      ${etenSub('boodschappen')}
      <h1 class="d rise" style="animation-delay:.04s">Boodschappen</h1>
      <p class="ondertitel rise" style="animation-delay:.08s">Het weekmenu voor ${weekTekst} is nog leeg. Kies eerst gerechten, dan telt de app hier alles bij elkaar op.</p>
    </div></section>${zweef('eten', `<a class="start glass tint press" href="#weekmenu">Naar het weekmenu<span class="circle">${icon('verder')}</span></a>`)}`;
    return;
  }

  el.innerHTML = `<section class="scherm boodschappen"><div class="wrap">
    ${etenSub('boodschappen')}
    <h1 class="d rise" style="animation-delay:.04s">Boodschappen</h1>
    <p class="ondertitel rise" style="animation-delay:.08s">${avonden} ${avonden === 1 ? 'avond' : 'avonden'} van ${weekTekst}, voor jullie drieën. <span class="nog"></span></p>
    <div class="afdelingen rise" style="animation-delay:.12s">${E.AFDELINGEN.map(([a, naam]) => {
      const items = lijst.filter((r) => r.afdeling === a);
      if (!items.length) return '';
      return `<section class="afdeling"><h2>${naam}</h2><ul>${items
        .map(
          (r) => `<li><button class="boodschap press" data-s="${esc(r.sleutel)}" aria-pressed="false">
            <span class="vak" aria-hidden="true">${icon('check')}</span>
            <span class="wat"><b>${esc(r.naam)}</b><small>${r.dagen.map((d) => P.DAGEN[d]).join(', ')}</small></span>
            <em>${E.boodschapTekst(r)}</em></button></li>`
        )
        .join('')}</ul></section>`;
    }).join('')}</div>
    <p class="noot">Kruiden, olie en voorraad heb je misschien al staan. Vink af wat je niet hoeft te kopen.</p>
    <button class="knop press wis-vinkjes" data-act="wis" hidden>Alle vinkjes weghalen</button>
  </div></section>${zweef('eten', `<button class="start glass tint press" data-act="kopieer">Lijst kopiëren<span class="circle">${icon('lijst')}</span></button>`)}`;

  let afgevinkt = new Set();
  const nogEl = el.querySelector('.nog');
  const wisKnop = el.querySelector('[data-act=wis]');
  const toon = () => {
    el.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', afgevinkt.has(b.dataset.s)));
    const nog = lijst.filter((r) => !afgevinkt.has(r.sleutel)).length;
    nogEl.textContent = afgevinkt.size ? (nog ? `Nog ${nog} van ${lijst.length}.` : 'Alles is binnen.') : `${lijst.length} producten.`;
    wisKnop.hidden = !afgevinkt.size;
  };
  DB.instelling(sleutel, []).then((lijstOpgeslagen) => {
    afgevinkt = new Set(lijstOpgeslagen.filter((s) => lijst.some((r) => r.sleutel === s)));
    toon();
  });
  const bewaar = () => DB.zetInstelling(sleutel, [...afgevinkt]).catch(ctx.fout);

  el.onclick = async (e) => {
    const b = e.target.closest('[data-s]');
    if (b) {
      const s = b.dataset.s;
      if (afgevinkt.has(s)) afgevinkt.delete(s);
      else afgevinkt.add(s);
      toon();
      bewaar();
      return;
    }
    if (e.target.closest('[data-act=wis]')) {
      afgevinkt = new Set();
      toon();
      bewaar();
      return;
    }
    if (e.target.closest('[data-act=kopieer]')) {
      const tekst = E.boodschappenTekst(lijst, afgevinkt, `Boodschappen ${weekTekst}`);
      if (await kopieer(tekst)) ctx.toast(afgevinkt.size ? 'Gekopieerd, zonder wat je al afvinkte' : 'Lijst gekopieerd');
      else {
        // Geen klembord: toon de tekst, zodat je hem zelf kunt selecteren.
        const { blad } = openBlad(ctx, `<div class="eet-blad"><h2 class="d kopie-kop">Kopieer de lijst</h2><textarea class="kopie" readonly rows="12" aria-label="Boodschappenlijst als tekst">${esc(tekst)}</textarea></div>`, 'Boodschappenlijst als tekst');
        const t = blad.querySelector('textarea');
        t.focus();
        t.select();
      }
    }
  };
}

// Naar het klembord. Zonder https (de testserver op wifi) werkt de klembord-API niet: dan via een tekstvak.
async function kopieer(tekst) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(tekst);
      return true;
    }
  } catch {
    /* val terug */
  }
  const t = document.createElement('textarea');
  t.value = tekst;
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
  document.body.append(t);
  t.select();
  t.setSelectionRange(0, tekst.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  t.remove();
  return ok;
}
