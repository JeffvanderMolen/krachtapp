// Scherm Training loggen: één oefening per scherm, opzij vegen of de pijlknoppen naar de volgende.
// De rusttimer werkt met een eindtijd (tijdstempel), zodat hij klopt na een tijd op de achtergrond.
import { icon, esc } from './icons.js';
import { vraag } from './blad.js';
import { leegHtml, koppel, zet, toon, laatLeeglopen as leeglopen } from './leeg.js';

const stil = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Maak een nieuwe training aan met het voorgestelde gewicht per oefening.
export function nieuweTraining(ctx, letter, datum) {
  const { state, P } = ctx;
  const items = P.oefeningenVoor(state.data, letter, state.modus, ctx.opties()).map((o) => {
    const ex = state.data.ex[o.id];
    const v = P.voorstel(ex, o, state.logboek[o.id]);
    return {
      id: o.id,
      cur: o.id,
      doel: { sets: o.sets, min: o.min, max: o.max, rust: o.rust, per: o.per || '' },
      sets: Array.from({ length: o.sets }, () => ({ kg: v.kg, herh: v.herh, klaar: false })),
      tips: false,
    };
  });
  return { letter, datum, items, rust: null, start: Date.now() };
}

// Een training die langer dan 3 uur openstaat is waarschijnlijk vergeten af te ronden.
export const TE_LANG_OPEN = 3 * 60 * 60 * 1000;
export const teLangOpen = (A) => !!A && Date.now() - (A.start || 0) > TE_LANG_OPEN;

// Kaart voor Home en Vandaag: afronden (de afgevinkte sets bewaren) of weggooien.
export function openTrainingKaart(ctx) {
  const A = ctx.state.actief;
  if (!teLangOpen(A)) return '';
  const sets = A.items.reduce((n, it) => n + it.sets.filter((s) => s.klaar).length, 0);
  const start = new Date(A.start);
  // Zonder echte starttijd (bewaard door een oudere versie) alleen de dag.
  const dag = start.toLocaleDateString('nl-NL', { weekday: 'long' });
  const wanneer = A.geschat ? dag : `${dag} om ${start.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}`;
  return `<section class="kaart h-open" aria-label="Training staat nog open">
    <h2>Training staat nog open</h2>
    <p><b>Kracht ${esc(A.letter)}</b>, gestart ${wanneer}. ${sets ? `${sets} ${sets === 1 ? 'set' : 'sets'} afgevinkt. Afronden of weggooien?` : 'Nog geen sets afgevinkt.'}</p>
    <div class="blad-knoppen">${sets ? '<button class="knop vol press" data-open-training="afronden">Afronden</button>' : ''}<button class="knop vlak press" data-open-training="weg">Weggooien</button></div>
  </section>`;
}

export async function openTrainingActie(ctx, act) {
  const { state, DB } = ctx;
  const A = state.actief;
  if (!A) return;
  try {
    if (act === 'afronden') {
      await ctx.opslag.training(A);
      ctx.toast(`Kracht ${A.letter} bewaard`);
    } else {
      const ok = await vraag(ctx, 'Weggooien?', `De sets van Kracht ${A.letter} worden niet bewaard.`, 'Weggooien', 'Annuleren');
      if (!ok) return;
      state.actief = null;
      await DB.zetInstelling('actief', null);
      ctx.toast('Training weggegooid');
    }
  } catch (err) {
    ctx.fout(err);
  }
  ctx.render();
}

export function training(el, ctx) {
  const { state, P } = ctx;
  const A = state.actief;
  const D = state.data;
  const ex = (it) => D.ex[it.cur];
  const totaal = () => A.items.reduce((n, it) => n + it.sets.length, 0);
  const klaar = () => A.items.reduce((n, it) => n + it.sets.filter((s) => s.klaar).length, 0);
  const volgendeSet = (it) => it.sets.findIndex((s) => !s.klaar);
  let huidig = Math.max(0, A.items.findIndex((it) => volgendeSet(it) >= 0));
  if (A.items.every((it) => volgendeSet(it) < 0)) huidig = A.items.length;

  /* ---------- html ---------- */

  function oefeningHtml(it, i) {
    const e = ex(it);
    const v = P.voorstel(e, it.doel, state.logboek[it.cur]);
    const sec = P.inSeconden(e);
    const n = volgendeSet(it);
    const s = it.sets[n >= 0 ? n : it.sets.length - 1];
    const veilig = P.veiligheidsTip(e);
    const groot = e.lichaamsgewicht
      ? sec
        ? `<b class="d">${s.herh}</b><span>sec</span>`
        : `<b class="d woord">Eigen gewicht</b>`
      : `<b class="d">${P.kg(s.kg)}</b><span>kg</span>`;
    const omhoog = v.omhoog
      ? `<span class="chip">${e.lichaamsgewicht ? (sec ? '+5 s' : '+1') : '+' + P.kg(P.stapGrootte(e))}</span>`
      : '';
    const volgende = A.items[i + 1] ? `Hierna ${esc(ex(A.items[i + 1]).naam.toLowerCase())}` : 'Hierna afronden';
    return `<div class="wrap">
      <h2 class="d">${esc(e.naam)}</h2>
      <p class="meta">${i + 1} van ${A.items.length} · ${it.doel.sets} × ${P.bereik(it.doel)}${sec ? ' s' : ''}${it.doel.per ? ' ' + esc(it.doel.per) : ''} · rust ${P.tijd(it.doel.rust)}</p>
      <div class="last">${groot}${omhoog}</div>
      <p class="vorige">${v.vorigeTekst ? `Vorige keer <b>${esc(v.vorigeTekst)}</b>. ` : ''}${esc(v.tekst)}</p>
      ${veilig ? `<p class="let veilig">${icon('schild')}${esc(veilig)}</p>` : ''}
      <div class="bollen" role="list" aria-label="Sets">${it.sets
        .map(
          (x, j) =>
            `<button class="bol${x.klaar ? ' klaar' : ''}${x.klaar && x.record ? ' rec' : ''}${j === n ? ' nu' : ''}" role="listitem" data-bol="${j}" aria-label="Set ${j + 1}${
              x.klaar ? `: ${e.lichaamsgewicht ? '' : P.kg(x.kg) + ' kilo, '}${x.herh}${sec ? ' seconden' : ' keer'}. Tik om ongedaan te maken` : ''
            }">${x.klaar ? x.herh : j + 1}</button>`
        )
        .join('')}</div>
      <div class="links">
        <a class="glass press" href="${esc(P.videoLink(e))}" target="_blank" rel="noopener">${icon('film')}Filmpje</a>
        <button class="glass press" data-act="tips" aria-expanded="${it.tips}">${icon('lijst')}Tips</button>
        <button class="glass press" data-act="wissel">${icon('wissel')}${esc(D.ex[e.alt].naam)}</button>
      </div>
      ${it.tips ? `<ul class="tips">${e.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="ex-nav">
        <button class="circle press" data-naar="${i - 1}" aria-label="Vorige oefening"${i === 0 ? ' disabled' : ''}>${icon('terug')}</button>
        <p>${volgende}</p>
        <button class="circle press" data-naar="${i + 1}" aria-label="${A.items[i + 1] ? 'Volgende oefening' : 'Naar afronden'}">${icon('verder')}</button>
      </div>
    </div>`;
  }

  function eindHtml() {
    const k = klaar();
    return `<div class="wrap">
      <h2 class="d">${k === totaal() ? 'Alles gedaan' : 'Klaar?'}</h2>
      <p>${k} van ${totaal()} sets afgevinkt.</p>
      <button class="knop glass tint press" data-act="afronden">Training afronden</button>
      <button class="knop glass press stoppen" data-act="stoppen">Stoppen zonder bewaren</button>
      <button class="knop vlak press" data-naar="${A.items.length - 1}">${icon('terug')}Terug naar ${esc(ex(A.items[A.items.length - 1]).naam.toLowerCase())}</button>
    </div>`;
  }

  el.innerHTML = `<section class="training" aria-label="Training loggen">
    <div class="boven"><div class="wrap">
      <button class="circle glass press" data-act="terug" aria-label="Terug naar Vandaag">${icon('terug')}</button>
      <div class="pil glass"><span>Kracht ${A.letter}</span><span class="meter"><i id="meter"></i></span><span id="teller"></span></div>
      <button class="circle glass press" data-act="lijst" aria-label="Alle oefeningen">${icon('lijst')}</button>
    </div></div>
    <div class="reel" id="reel">
      ${A.items.map((it, i) => `<article class="ex" data-ex="${i}" aria-label="${esc(ex(it).naam)}">${oefeningHtml(it, i)}</article>`).join('')}
      <article class="ex eind" data-ex="${A.items.length}" aria-label="Afronden">${eindHtml()}</article>
    </div>
    <div class="dock" id="dock"><div class="wrap glass" id="dockin"></div></div>
    <div class="rust-laag" id="rust" role="timer" aria-live="off">${leegHtml(`
        <div class="record" data-v="record" hidden>
          <span class="vonken" aria-hidden="true">${'<i></i>'.repeat(10)}</span>
          <b class="d">Record</b><span data-v="recordtekst"></span>
        </div>
        <small data-v="rustwat">Rust</small>
        <div class="d t" data-v="rustt">0:00</div>
        <p data-v="rustna"></p>
        <div class="knoppen"><button class="glass press" data-act="plus30">+30 s</button><button class="glass press" data-act="overslaan">Overslaan</button></div>`)}
    </div>
  </section>`;

  const reel = el.querySelector('#reel');
  const dock = el.querySelector('#dock');
  const dockin = el.querySelector('#dockin');
  const rustEl = el.querySelector('#rust');
  koppel(rustEl);

  /* ---------- bijwerken ---------- */

  function tekenOefening(i) {
    const art = reel.querySelector(`[data-ex="${i}"]`);
    if (!art) return;
    art.innerHTML = i < A.items.length ? oefeningHtml(A.items[i], i) : eindHtml();
  }

  function tekenBoven() {
    const k = klaar();
    el.querySelector('#teller').textContent = `${k}/${totaal()}`;
    el.querySelector('#meter').style.width = (k / totaal()) * 100 + '%';
  }

  function tekenDock() {
    if (huidig >= A.items.length) {
      dock.classList.add('weg');
      return;
    }
    dock.classList.remove('weg');
    const it = A.items[huidig];
    const e = ex(it);
    const n = volgendeSet(it);
    const s = it.sets[n >= 0 ? n : it.sets.length - 1];
    const sec = P.inSeconden(e);
    const gewicht = e.lichaamsgewicht
      ? `<div class="stap vast">Eigen gewicht</div>`
      : `<div class="stap"><button class="press" data-kg="-1" aria-label="Minder gewicht">${icon('min')}</button><output${P.kg(s.kg).length >= 5 ? ' class="lang"' : ''}>${P.kg(s.kg)}<small>kg</small></output><button class="press" data-kg="1" aria-label="Meer gewicht">${icon('plus')}</button></div>`;
    dockin.innerHTML = `${gewicht}
      <div class="stap"><button class="press" data-herh="-1" aria-label="${sec ? 'Minder seconden' : 'Minder herhalingen'}">${icon('min')}</button><output>${s.herh}<small>${sec ? 'sec' : 'herh.'}</small></output><button class="press" data-herh="1" aria-label="${sec ? 'Meer seconden' : 'Meer herhalingen'}">${icon('plus')}</button></div>
      <button class="vink glass tint press" data-act="vink" aria-label="${n >= 0 ? `Set ${n + 1} klaar` : 'Alle sets klaar'}" ${n < 0 ? 'disabled' : ''}>${icon('check')}<i class="golf" id="golf"></i></button>`;
    ctx.ghost(e.lichaamsgewicht ? (sec ? String(s.herh) : e.naam[0]) : P.kg(s.kg));
  }

  // Werkt de waarde in het dock bij zonder het hele scherm opnieuw te tekenen.
  function wijzig(soort, richting) {
    const it = A.items[huidig];
    const e = ex(it);
    const n = volgendeSet(it);
    if (n < 0) return;
    const s = it.sets[n];
    if (soort === 'kg') {
      s.kg = Math.max(0, Math.round((s.kg + richting * P.stapGrootte(e)) * 100) / 100);
      // Volgende sets nemen het nieuwe gewicht over.
      it.sets.forEach((x, j) => { if (j > n && !x.klaar) x.kg = s.kg; });
    } else {
      s.herh = Math.max(0, s.herh + richting * (P.inSeconden(e) ? 5 : 1));
    }
    tekenDock();
    ctx.opslag.actief();
    const groot = reel.querySelector(`[data-ex="${huidig}"] .last b`);
    if (groot && !e.lichaamsgewicht) groot.textContent = P.kg(s.kg);
    if (groot && e.lichaamsgewicht && P.inSeconden(e)) groot.textContent = s.herh;
  }

  /* ---------- rust ---------- */

  function laatLeeglopen() {
    const r = A.rust;
    if (r) leeglopen(rustEl, Math.max(0, r.eind - Date.now()), r.duur);
  }

  function toonRecord(tekst, knal = true) {
    toon(rustEl, 'record', !!tekst);
    const stempels = rustEl.querySelectorAll('[data-v="record"]');
    stempels.forEach((x) => x.classList.remove('knal'));
    if (!tekst) return;
    zet(rustEl, 'recordtekst', tekst.replace('Nieuw record · ', ''));
    if (!knal) return;
    void rustEl.offsetWidth;
    stempels.forEach((x) => x.classList.add('knal'));
  }

  function startRust(it, j, record = '') {
    const e = ex(it);
    const n = volgendeSet(it);
    const volgendeEx = A.items.slice(huidig + 1).find((x) => volgendeSet(x) >= 0);
    const na =
      n >= 0
        ? `Hierna set ${n + 1} · ${e.lichaamsgewicht ? '' : P.kg(it.sets[n].kg) + ' kg × '}${it.sets[n].herh}${P.inSeconden(e) ? ' s' : ''}`
        : volgendeEx
          ? `Hierna ${ex(volgendeEx).naam.toLowerCase()}`
          : 'Dat was de laatste set';
    A.rust = { eind: Date.now() + it.doel.rust * 1000, duur: it.doel.rust * 1000, ex: huidig, na, record };
    toonRecord(record);
    zet(rustEl, 'rustwat', `Rust na set ${j + 1} · ${e.naam.toLowerCase()}`);
    zet(rustEl, 'rustna', na);
    rustEl.classList.remove('klaar');
    ctx.opslag.actief();
    setTimeout(() => {
      if (!A.rust) return;
      rustEl.classList.add('aan');
      laatLeeglopen();
      tik();
    }, stil() ? 0 : 420);
  }

  // Zwevende bediening boven op de rust: donkere inkt waar hij nog op oranje staat.
  const sectie = el.querySelector('.training');
  // Vergelijk de bovenrand van het oranje met het midden van de dock en de bovenrij.
  function inkt() {
    const r = A.rust;
    const h = innerHeight;
    const oranje = r && rustEl.classList.contains('aan') ? (Math.max(0, r.eind - Date.now()) / r.duur) * h : 0;
    const rand = h - oranje; // y van de bovenrand van het oranje
    const midden = (x) => {
      const b = x.getBoundingClientRect();
      return b.top + b.height / 2;
    };
    sectie.classList.toggle('op-oranje-onder', oranje > 0 && rand < midden(dockin));
    sectie.classList.toggle('op-oranje-boven', oranje > 0 && rand < midden(el.querySelector('.boven .wrap')));
  }

  function stopRust() {
    const r = A.rust;
    A.rust = null;
    rustEl.classList.remove('aan');
    inkt();
    ctx.opslag.actief();
    // Oefening af? Dan door naar de volgende.
    if (r && volgendeSet(A.items[r.ex]) < 0) naarOefening(r.ex + 1);
  }

  let eindTimer = null;
  function tik() {
    const r = A.rust;
    if (!r || !rustEl.classList.contains('aan')) return;
    const over = (r.eind - Date.now()) / 1000;
    zet(rustEl, 'rustt', P.tijd(Math.ceil(over)));
    inkt();
    if (over <= 0 && !eindTimer) {
      rustEl.classList.add('klaar');
      zet(rustEl, 'rustna', 'Rust voorbij. ' + r.na);
      eindTimer = setTimeout(() => {
        eindTimer = null;
        stopRust();
      }, 1400);
    }
  }
  const klok = setInterval(tik, 250);
  const opZicht = () => {
    if (!document.hidden && A.rust) {
      laatLeeglopen();
      tik();
    }
  };
  document.addEventListener('visibilitychange', opZicht);

  /* ---------- navigatie in de reel ---------- */

  function naarOefening(i) {
    const art = reel.querySelector(`[data-ex="${i}"]`);
    if (art) reel.scrollTo({ left: art.offsetLeft, behavior: stil() ? 'auto' : 'smooth' });
  }

  const kijker = new IntersectionObserver(
    (lijst) => {
      lijst.forEach((x) => {
        if (x.isIntersecting) {
          const i = +x.target.dataset.ex;
          if (i !== huidig) {
            huidig = i;
            tekenDock();
          }
        }
      });
    },
    { root: reel, threshold: 0.6 }
  );
  reel.querySelectorAll('.ex').forEach((a) => kijker.observe(a));

  function toonLijst() {
    ctx.laag.innerHTML = `<div class="blad-bg" data-act="dicht"></div>
      <div class="blad" role="dialog" aria-label="Oefeningen">
        <h2 class="d">Kracht ${A.letter}</h2>
        ${A.items
          .map((it, i) => {
            const k = it.sets.filter((s) => s.klaar).length;
            return `<button class="rij-b press" data-ga="${i}" aria-current="${i === huidig}">${esc(ex(it).naam)}<span>${k}/${it.sets.length}</span></button>`;
          })
          .join('')}
        <button class="rij-b press" data-ga="${A.items.length}">Afronden<span>${klaar()}/${totaal()}</span></button>
      </div>`;
    requestAnimationFrame(() => ctx.laag.querySelectorAll('.blad-bg,.blad').forEach((x) => x.classList.add('aan')));
    ctx.laag.querySelector('.blad button')?.focus({ preventScroll: true });
    ctx.laag.onclick = (e) => {
      const g = e.target.closest('[data-ga]');
      if (g || e.target.closest('[data-act="dicht"]')) {
        ctx.laag.querySelectorAll('.aan').forEach((x) => x.classList.remove('aan'));
        setTimeout(() => (ctx.laag.innerHTML = ''), 350);
        if (g) naarOefening(+g.dataset.ga);
      }
    };
  }

  /* ---------- acties ---------- */

  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const act = b.dataset.act;
    const art = b.closest('[data-ex]');
    const i = art ? +art.dataset.ex : huidig;

    if (b.dataset.naar !== undefined) return naarOefening(+b.dataset.naar);
    if (b.dataset.kg) return wijzig('kg', +b.dataset.kg);
    if (b.dataset.herh) return wijzig('herh', +b.dataset.herh);

    if (b.dataset.bol !== undefined) {
      // Afgevinkte set terugzetten.
      const s = A.items[i].sets[+b.dataset.bol];
      if (!s.klaar) return naarOefening(i);
      s.klaar = false;
      delete s.record;
      tekenOefening(i);
      tekenBoven();
      if (i === huidig) tekenDock();
      return;
    }

    if (act === 'vink') {
      const it = A.items[huidig];
      const j = volgendeSet(it);
      if (j < 0) return;
      // Record? Vergelijk met alles wat eerder bewaard is en met de sets van deze training.
      const eerder = A.items.flatMap((x) => x.sets.filter((s) => s.klaar && s.ex === it.cur));
      const record = P.recordTekst(ex(it), P.bestePrestatie(ex(it), state.log, eerder), it.sets[j]);
      it.sets[j].klaar = true;
      it.sets[j].ex = it.cur;
      if (record) it.sets[j].record = true;
      const golf = el.querySelector('#golf');
      golf.classList.remove('go');
      void golf.offsetWidth;
      golf.classList.add('go');
      tekenOefening(huidig);
      tekenBoven();
      const bol = reel.querySelector(`[data-ex="${huidig}"] [data-bol="${j}"]`);
      bol?.classList.add('land');
      setTimeout(() => bol?.classList.remove('land'), 600);
      tekenEind();
      startRust(it, j, record);
      setTimeout(tekenDock, 300);
    } else if (act === 'plus30') {
      if (!A.rust) return;
      clearTimeout(eindTimer);
      eindTimer = null;
      rustEl.classList.remove('klaar');
      A.rust.eind = Math.max(A.rust.eind, Date.now()) + 30000;
      A.rust.duur = Math.max(A.rust.duur, A.rust.eind - Date.now());
      laatLeeglopen();
      tik();
    } else if (act === 'overslaan') {
      clearTimeout(eindTimer);
      eindTimer = null;
      stopRust();
    } else if (act === 'tips') {
      A.items[i].tips = !A.items[i].tips;
      tekenOefening(i);
    } else if (act === 'wissel') {
      wissel(i);
    } else if (act === 'lijst') {
      toonLijst();
    } else if (act === 'terug') {
      ctx.go('vandaag');
    } else if (act === 'afronden') {
      afronden();
    } else if (act === 'stoppen') {
      stoppen();
    }
    if (state.actief) ctx.opslag.actief();
  };

  function tekenEind() {
    tekenOefening(A.items.length);
  }

  // Wissel naar het alternatief. Gedane sets blijven op naam van de vorige oefening,
  // de rest krijgt het voorstel van het alternatief (met de geschiedenis van dat alternatief).
  function wissel(i) {
    const it = A.items[i];
    const nieuw = D.ex[ex(it).alt];
    it.cur = nieuw.id;
    const v = P.voorstel(nieuw, it.doel, state.logboek[nieuw.id]);
    it.sets = it.sets.map((s) => (s.klaar ? s : { kg: v.kg, herh: v.herh, klaar: false }));
    it.tips = false;
    tekenOefening(i);
    if (i === huidig) tekenDock();
    ctx.toast(`Gewisseld naar ${nieuw.naam}`);
  }

  async function afronden() {
    if (!A.items.some((it) => it.sets.some((s) => s.klaar))) {
      ctx.toast('Vink eerst minstens één set af');
      return;
    }
    try {
      await ctx.opslag.training(A);
      ctx.toast(`Kracht ${A.letter} bewaard`);
      if (P.heeftFinisher(A.letter)) {
        // Na A en C: de finisher aanbieden.
        state.finisher = { letter: A.letter, gepland: A.datum, variant: P.FINISHER.oefeningen[0], start: 0 };
        ctx.opslag.finisher().catch(ctx.fout);
        ctx.go('finisher');
      } else {
        ctx.go('vandaag');
      }
    } catch (err) {
      ctx.fout(err);
    }
  }

  async function stoppen() {
    const ok = await vraag(ctx, 'Stoppen?', 'De sets van deze training worden niet bewaard.', 'Stoppen', 'Doorgaan');
    if (!ok) return;
    state.actief = null;
    await ctx.DB.zetInstelling('actief', null).catch(ctx.fout);
    ctx.go('vandaag');
  }

  /* ---------- start ---------- */

  tekenBoven();
  tekenDock();
  if (huidig > 0) {
    const art = reel.querySelector(`[data-ex="${huidig}"]`);
    if (art) reel.scrollLeft = art.offsetLeft;
  }
  if (A.rust) {
    // Terug in een lopende rust (bijvoorbeeld na Vandaag bekijken).
    zet(rustEl, 'rustna', A.rust.na);
    toonRecord(A.rust.record, false);
    rustEl.classList.add('aan');
    laatLeeglopen();
    tik();
  }

  return () => {
    clearInterval(klok);
    clearTimeout(eindTimer);
    kijker.disconnect();
    document.removeEventListener('visibilitychange', opZicht);
    ctx.laag.onclick = null;
  };
}
