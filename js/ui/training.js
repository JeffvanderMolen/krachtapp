// Scherm Training loggen: één oefening per scherm, opzij vegen of de pijlknoppen naar de volgende.
// De rusttimer werkt met een eindtijd (tijdstempel), zodat hij klopt na een tijd op de achtergrond.
import { icon, esc } from './icons.js';
import { vraag, openBlad } from './blad.js';
import { puntenTekst } from './vandaag.js';
import { leegHtml, koppel, zet, toon, laatLeeglopen as leeglopen } from './leeg.js';

const stil = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Maak een nieuwe training aan voor dag 0 tot 6 van deze week, met het voorgestelde gewicht per oefening.
export function nieuweTraining(ctx, dag, datum) {
  const { state, P } = ctx;
  const { letter, plek, finisher, lijst } = ctx.schema().dagen[dag];
  const items = lijst.map((o) => {
    const ex = state.data.ex[o.id];
    const v = P.voorstel(ex, o, ctx.vorige(o.id, plek));
    return {
      id: o.id,
      cur: o.id,
      doel: { sets: o.sets, min: o.min, max: o.max, rust: o.rust, per: o.per || '' },
      sets: Array.from({ length: o.sets }, () => ({ kg: v.kg, herh: v.herh, klaar: false })),
      tips: false,
    };
  });
  const A = { letter, plek, finisher, datum, items, licht: ctx.opties().licht, rust: null, start: Date.now() };
  zetWarming(ctx, A);
  zetOpwarm(ctx, A);
  return A;
}

// Elke krachttraining begint met de warming-up. Een training van voor deze versie krijgt hem ook, als er nog niets is afgevinkt.
// Hij staat apart, wordt niet gelogd en telt nergens mee.
function zetWarming(ctx, A) {
  const { state, P } = ctx;
  if (A.warming || P.isBegonnen(A)) return;
  A.warming = P.warmingUp(state.data, state.profiel, A.plek || 'werk', A.items.map((it) => ({ id: it.cur, kg: it.sets[0].kg })));
}

// Opwarmsets staan apart van de gewone sets, bij de eerste stangoefening. Zo tellen ze nergens in mee.
// Opnieuw bepalen na wisselen of lichter trainen, zolang je nog niet met de stang begonnen bent.
function zetOpwarm(ctx, A) {
  const { state, P } = ctx;
  const stang = (id) => P.soortApparaat(state.data.ex[id]) === 'stang';
  A.items.forEach((it) => { if (!stang(it.cur)) delete it.opwarm; });
  if (A.items.some((it) => it.opwarm?.some((s) => s.klaar) || it.sets.some((s) => s.klaar && stang(s.ex)))) return;
  A.items.forEach((it) => delete it.opwarm);
  const eerste = A.items.find((it) => stang(it.cur));
  if (!eerste || A.opwarmUit) return;
  const sets = P.opwarmsets(state.data.ex[eerste.cur], eerste.sets[0].kg);
  if (sets.length) eerste.opwarm = sets;
}

// De finisher na een training, met een oefening die op die plek kan.
export function nieuweFinisher(ctx, letter, gepland, plek = 'werk') {
  return { letter, gepland, plek, variant: ctx.P.finisherKeuzes(ctx.state.data, ctx.state.profiel, plek)[0], start: 0 };
}

// Een training die langer dan 3 uur openstaat is waarschijnlijk vergeten af te ronden.
export const TE_LANG_OPEN = 3 * 60 * 60 * 1000;
export const teLangOpen = (A) => !!A && Date.now() - (A.start || 0) > TE_LANG_OPEN;

const telSets = (A) => A.items.flatMap((it) => it.sets).filter((s) => s.klaar).length;
const telt = (ctx, A) => ctx.P.isGedaan(telSets(A) + ctx.P.eerderGedeeltelijk(ctx.state.log, A.datum, A.letter), A.items.flatMap((it) => it.sets).length);
export function openSets(ctx, A) {
  const n = telSets(A), totaal = A.items.flatMap((it) => it.sets).length;
  if (!n) return 'Nog geen sets afgevinkt.';
  return `${n} van ${totaal} sets afgevinkt.${telt(ctx, A) ? '' : ' Dat telt als gedeeltelijk.'}`;
}
export const openKnoppen = (A) => `<div class="blad-knoppen">${telSets(A) ? '<button class="knop vol press" data-open-training="afronden">Afronden</button>' : ''}<button class="knop vlak press" data-open-training="verder">Verder</button><button class="knop vlak press" data-open-training="weg">Weggooien</button></div>`;

// Kaart voor Home en Vandaag: afronden (de afgevinkte sets bewaren) of weggooien.
export function openTrainingKaart(ctx) {
  const A = ctx.state.actief;
  if (!teLangOpen(A)) return '';
  const start = new Date(A.start);
  const wanneer = start.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
  return `<section class="kaart h-open" aria-label="Training staat nog open">
    <h2>Training staat nog open</h2>
    <p><b>Kracht ${esc(A.letter)}</b>, gestart ${wanneer}. ${openSets(ctx, A)}</p>
    ${openKnoppen(A)}
  </section>`;
}

export async function openTrainingActie(ctx, act) {
  const { state, DB } = ctx;
  const A = state.actief;
  if (!A) return;
  if (act === 'verder') return ctx.go('training');
  try {
    if (act === 'afronden') {
      const { deel, erbij } = await ctx.opslag.training(A);
      ctx.toast(`Kracht ${A.letter} ${deel ? 'gedeeltelijk ' : ''}bewaard${puntenTekst(ctx, erbij)}`);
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
  const { state, P, E } = ctx;
  const A = state.actief;
  const D = state.data;
  if (!A.warming) {
    zetWarming(ctx, A);
    if (A.warming) ctx.opslag.actief();
  }
  const zonderKg = (e) => (e.nodig.includes('band') ? 'Met band' : 'Eigen gewicht');
  // Een training van voor het profiel heeft nog geen plek: dat was altijd de sportschool.
  const plek = A.plek || 'werk';
  const vieren = state.profiel.stijl !== 'rustig';
  const vervanger = (it) => P.vervanger(D, D.ex[it.cur], state.profiel, plek, new Set(A.items.filter((x) => x !== it).map((x) => x.cur)));
  const ex = (it) => D.ex[it.cur];
  const totaal = () => A.items.reduce((n, it) => n + it.sets.length, 0);
  const klaar = () => A.items.reduce((n, it) => n + it.sets.filter((s) => s.klaar).length, 0);
  const volgendeSet = (it) => it.sets.findIndex((s) => !s.klaar);
  // De set die nu aan de beurt is: eerst opwarmen, dan de gewone sets.
  const nuSet = (it) => {
    const w = P.volgendeOpwarm(it), n = volgendeSet(it);
    return w >= 0 ? it.opwarm[w] : it.sets[n >= 0 ? n : it.sets.length - 1];
  };
  let huidig = Math.max(0, A.items.findIndex((it) => volgendeSet(it) >= 0));
  if (A.items.every((it) => volgendeSet(it) < 0)) huidig = A.items.length;
  // De warming-up is het scherm voor de eerste oefening, met nummer -1.
  if (!P.isBegonnen(A) && P.volgendeWarming(A) >= 0) huidig = -1;
  // Na de laatste blijft die staan.
  const nuWarm = () => A.warming.find((s) => !s.klaar) || A.warming.at(-1);
  let warmTips = false;

  /* ---------- html ---------- */

  // Alleen voor je aan de oefening begint, en niet in de lichte week of bij een lichtere keer.
  const kanStilstand = (it) => !A.licht && !it.lichter && !it.sets.some((s) => s.klaar);

  function warmingHtml() {
    const w = P.volgendeWarming(A);
    const s = nuWarm();
    const e = D.ex[s.ex];
    const na = A.warming[w + 1];
    return `<div class="wrap">
      <h2 class="d">${esc(e.naam)}</h2>
      <p class="meta">Warming-up · ${A.warming.indexOf(s) + 1} van ${A.warming.length} · rust ${P.tijd(s.rust)}</p>
      <div class="last">${e.lichaamsgewicht ? `<b class="d woord">${zonderKg(e)}</b>` : `<b class="d">${P.kg(s.kg)}</b><span>kg</span>`}</div>
      <p class="vorige">${w < 0 ? 'Je bent warm. Door naar de eerste oefening.' : `${s.herh} keer, licht en rustig. Het mag niet zwaar voelen. Telt niet mee.`}</p>
      <div class="opwarm">${A.warming
        .map((x, j) => `<button class="bol${x.klaar ? ' klaar' : ''}${j === w ? ' nu' : ''}" data-warmbol="${j}" aria-label="${esc(D.ex[x.ex].naam)}, ${x.herh} keer${x.klaar ? '. Tik om ongedaan te maken' : ''}">${x.klaar ? icon('check') : j + 1}</button>`)
        .join('')}${w >= 0 ? '<button class="opwarm-uit press" data-act="warming-uit">Overslaan</button>' : ''}</div>
      <div class="links">
        <a class="glass press" href="${esc(P.videoLink(e))}" target="_blank" rel="noopener">${icon('film')}Filmpje</a>
        <button class="glass press" data-act="tips" aria-expanded="${warmTips}">${icon('lijst')}Tips</button>
      </div>
      ${warmTips ? `<ul class="tips">${e.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="ex-nav">
        <button class="circle press" aria-label="Vorige oefening" disabled>${icon('terug')}</button>
        <p>Hierna ${esc((w >= 0 && na ? D.ex[na.ex] : ex(A.items[0])).naam.toLowerCase())}</p>
        <button class="circle press" data-naar="0" aria-label="Naar de eerste oefening">${icon('verder')}</button>
      </div>
    </div>`;
  }

  function oefeningHtml(it, i) {
    const e = ex(it);
    const v = P.voorstel(e, it.doel, ctx.vorige(it.cur, plek));
    const alt = vervanger(it);
    const sec = P.inSeconden(e);
    const n = volgendeSet(it);
    const w = P.volgendeOpwarm(it);
    const s = nuSet(it);
    const veilig = P.veiligheidsTip(e);
    const groot = e.lichaamsgewicht
      ? sec
        ? `<b class="d">${s.herh}</b><span>sec</span>`
        : `<b class="d woord">${zonderKg(e)}</b>`
      : `<b class="d">${P.kg(s.kg)}</b><span>kg</span>`;
    const stil3 = kanStilstand(it) ? ctx.stilstand(it.cur, plek) : 0;
    const omhoog = v.omhoog && w < 0 && it.lichter !== it.cur
      ? `<span class="chip">${e.lichaamsgewicht ? (sec ? '+5 s' : '+1') : '+' + P.kg(P.stapGrootte(e))}</span>`
      : '';
    const volgende = A.items[i + 1] ? `Hierna ${esc(ex(A.items[i + 1]).naam.toLowerCase())}` : 'Hierna afronden';
    return `<div class="wrap">
      <h2 class="d">${esc(e.naam)}</h2>
      <p class="meta">${i + 1} van ${A.items.length} · ${it.doel.sets} × ${P.bereik(it.doel)}${sec ? ' s' : ''}${it.doel.per ? ' ' + esc(it.doel.per) : ''} · rust ${P.tijd(it.doel.rust)}</p>
      <div class="last">${groot}${omhoog}</div>
      ${P.soortApparaat(e) === 'stang' ? `<p class="per-kant">${schijfTekst(e, s.kg)}</p>` : ''}
      <p class="vorige">${w >= 0 ? `Opwarmset ${w + 1} van ${it.opwarm.length}, ${it.opwarm[w].herh} keer. Telt niet mee. Daarna ${P.kg(it.sets[0].kg)} kg.` : `${v.vorigeTekst ? `Vorige keer <b>${esc(v.vorigeTekst)}</b>. ` : ''}${it.lichter === it.cur ? 'Vandaag bewust lichter. De volgende keer ga je verder waar je was.' : esc(v.tekst)}`}</p>
      ${stil3 >= P.STILSTAND ? `<button class="let stilstand press" data-act="stilstand">${icon('trend')}<span>${stil3} keer op rij geen vooruitgang</span>${icon('verder')}</button>` : ''}
      ${veilig ? `<p class="let veilig">${icon('schild')}${esc(veilig)}</p>` : ''}
      ${w >= 0 ? `<div class="opwarm"><span>Opwarmen</span>${it.opwarm
        .map((x, j) => `<button class="bol${x.klaar ? ' klaar' : ''}${j === w ? ' nu' : ''}" data-opbol="${j}" aria-label="Opwarmset ${j + 1}, ${P.kg(x.kg)} kilo, ${x.herh} keer${x.klaar ? '. Tik om ongedaan te maken' : ''}">${x.klaar ? icon('check') : P.kg(x.kg)}</button>`)
        .join('')}<button class="opwarm-uit press" data-act="opwarm-uit">Overslaan</button></div>` : ''}
      <div class="bollen" role="list" aria-label="Sets"${w >= 0 ? ' hidden' : ''}>${it.sets
        .map(
          (x, j) =>
            `<button class="bol${x.klaar ? ' klaar' : ''}${x.klaar && x.record ? ' rec' : ''}${j === n && w < 0 ? ' nu' : ''}" role="listitem" data-bol="${j}" aria-label="Set ${j + 1}${
              x.klaar ? `: ${e.lichaamsgewicht ? '' : P.kg(x.kg) + ' kilo, '}${x.herh}${sec ? ' seconden' : ' keer'}. Tik om ongedaan te maken` : ''
            }">${x.klaar ? x.herh : j + 1}</button>`
        )
        .join('')}</div>
      <div class="links">
        <a class="glass press" href="${esc(P.videoLink(e))}" target="_blank" rel="noopener">${icon('film')}Filmpje</a>
        <button class="glass press" data-act="tips" aria-expanded="${it.tips}">${icon('lijst')}Tips</button>
        ${alt ? `<button class="glass press" data-act="wissel">${icon('wissel')}${esc(alt.naam)}</button>` : ''}
      </div>
      ${it.tips ? `<ul class="tips">${e.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="ex-nav">
        <button class="circle press" data-naar="${i - 1}" aria-label="${i ? 'Vorige oefening' : 'Naar de warming-up'}"${i === 0 && !A.warming?.length ? ' disabled' : ''}>${icon('terug')}</button>
        <p>${volgende}</p>
        <button class="circle press" data-naar="${i + 1}" aria-label="${A.items[i + 1] ? 'Volgende oefening' : 'Naar afronden'}">${icon('verder')}</button>
      </div>
    </div>`;
  }

  function eindHtml() {
    const k = klaar();
    return `<div class="wrap">
      <h2 class="d">${k === totaal() ? 'Alles gedaan' : 'Klaar?'}</h2>
      <p>${k} van ${totaal()} sets afgevinkt.${k && !telt(ctx, A) ? ' Minder dan de helft: de app bewaart je sets als gedeeltelijk. De training telt dan niet mee voor je week.' : (A.finisher ?? P.heeftFinisher(A.letter)) ? ' Hierna nog de finisher, die telt mee in de eindtijd.' : ''}</p>
      <button class="knop glass tint press" data-act="afronden">Training afronden</button>
      <button class="knop glass press stoppen" data-act="stoppen">Stoppen zonder bewaren</button>
      <button class="knop vlak press" data-naar="${A.items.length - 1}">${icon('terug')}Terug naar ${esc(ex(A.items[A.items.length - 1]).naam.toLowerCase())}</button>
    </div>`;
  }

  el.innerHTML = `<section class="training" aria-label="Training loggen">
    <div class="boven"><div class="wrap">
      <button class="circle glass press" data-act="terug" aria-label="Terug naar Vandaag">${icon('terug')}</button>
      <div class="pil glass"><span class="wie">Kracht ${A.letter}<small id="eindtijd"></small></span><span class="meter"><i id="meter"></i></span><span id="teller"></span></div>
      <button class="circle glass press" data-act="lijst" aria-label="Alle oefeningen">${icon('lijst')}</button>
    </div></div>
    <div class="reel" id="reel">
      ${A.warming?.length ? `<article class="ex" data-ex="-1" aria-label="Warming-up">${warmingHtml()}</article>` : ''}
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
    art.innerHTML = i < 0 ? warmingHtml() : i < A.items.length ? oefeningHtml(A.items[i], i) : eindHtml();
  }

  function tekenBoven() {
    const k = klaar();
    el.querySelector('#teller').textContent = `${k}/${totaal()}`;
    el.querySelector('#meter').style.width = (k / totaal()) * 100 + '%';
    tekenEindtijd();
  }

  // Verwachte eindtijd. Loopt mee met de klok, zodat hij klopt als je langer rust dan gepland.
  function tekenEindtijd() {
    const sec = P.resterend(A, (id) => D.ex[id]);
    const tijd = new Date(Date.now() + sec * 1000).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
    const tekst = sec > 0 ? `klaar ± ${tijd}` : '';
    const t = el.querySelector('#eindtijd');
    if (t && t.textContent !== tekst) t.textContent = tekst;
  }

  function tekenDock() {
    if (huidig >= A.items.length) {
      dock.classList.add('weg');
      return;
    }
    dock.classList.remove('weg');
    const warm = huidig < 0;
    const it = A.items[huidig];
    const s = warm ? nuWarm() : nuSet(it);
    const e = warm ? D.ex[s.ex] : ex(it);
    const n = warm ? P.volgendeWarming(A) : volgendeSet(it);
    const w = warm ? -1 : P.volgendeOpwarm(it);
    const sec = P.inSeconden(e);
    const gewicht = e.lichaamsgewicht
      ? `<div class="stap vast">${zonderKg(e)}</div>`
      : `<div class="stap"><button class="press" data-kg="-1" aria-label="Minder gewicht">${icon('min')}</button><output${P.kg(s.kg).length >= 5 ? ' class="lang"' : ''}>${P.kg(s.kg)}<small>kg</small></output><button class="press" data-kg="1" aria-label="Meer gewicht">${icon('plus')}</button></div>`;
    dockin.innerHTML = `${gewicht}
      <div class="stap"><button class="press" data-herh="-1" aria-label="${sec ? 'Minder seconden' : 'Minder herhalingen'}">${icon('min')}</button><output>${s.herh}<small>${sec ? 'sec' : 'herh.'}</small></output><button class="press" data-herh="1" aria-label="${sec ? 'Meer seconden' : 'Meer herhalingen'}">${icon('plus')}</button></div>
      <button class="vink glass tint press" data-act="vink" aria-label="${warm ? `${esc(e.naam)} klaar` : w >= 0 ? `Opwarmset ${w + 1} klaar` : n >= 0 ? `Set ${n + 1} klaar` : 'Alle sets klaar'}" ${n < 0 ? 'disabled' : ''}>${icon('check')}<i class="golf" id="golf"></i></button>`;
    ctx.ghost(e.lichaamsgewicht ? (sec ? String(s.herh) : e.naam[0]) : P.kg(s.kg));
  }

  // Werkt de waarde in het dock bij zonder het hele scherm opnieuw te tekenen.
  // Welke schijven aan elke kant, alleen bij de stang.
  function schijfTekst(e, kg) {
    if (P.soortApparaat(e) !== 'stang') return '';
    const s = P.schijven(kg);
    const lijst = s.kant.map((x) => `<b>${P.kg(x)}</b>`).join(' + ');
    if (s.precies) return lijst ? `Per kant ${lijst}` : 'Alleen de stang, zonder schijven';
    return `Kan niet met je schijven. Wel <b>${P.kg(s.kg)} kg</b>${lijst ? `, per kant ${lijst}` : ', alleen de stang'}`;
  }
  // Dezelfde schijven kort, voor onder de rusttimer.
  const schijfKort = (e, kg) => {
    const s = P.soortApparaat(e) === 'stang' && P.schijven(kg);
    return s && s.precies && s.kant.length ? `\nPer kant ${s.kant.map(P.kg).join(' + ')}` : '';
  };

  function wijzig(soort, richting) {
    const warm = huidig < 0;
    const it = A.items[huidig];
    const n = warm ? P.volgendeWarming(A) : volgendeSet(it);
    if (n < 0) return;
    const opw = warm || P.volgendeOpwarm(it) >= 0;
    const s = warm ? A.warming[n] : nuSet(it);
    const e = warm ? D.ex[s.ex] : ex(it);
    if (soort === 'kg') {
      s.kg = P.stapVerder(e, s.kg, richting);
      // Volgende sets nemen het nieuwe gewicht over.
      if (!opw) it.sets.forEach((x, j) => { if (j > n && !x.klaar) x.kg = s.kg; });
    } else {
      s.herh = Math.max(0, s.herh + richting * (P.inSeconden(e) ? 5 : 1));
    }
    tekenDock();
    ctx.opslag.actief();
    const groot = reel.querySelector(`[data-ex="${huidig}"] .last b`);
    if (groot && !e.lichaamsgewicht) groot.textContent = P.kg(s.kg);
    const kant = reel.querySelector(`[data-ex="${huidig}"] .per-kant`);
    if (kant) kant.innerHTML = schijfTekst(e, s.kg);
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

  function startRust(it, j, record = '', opwarm = false) {
    const e = ex(it);
    const n = volgendeSet(it);
    const volgendeEx = A.items.slice(huidig + 1).find((x) => volgendeSet(x) >= 0);
    const w = P.volgendeOpwarm(it);
    const sec = opwarm ? it.opwarm[j].rust : it.doel.rust;
    const na = w >= 0
      ? `Hierna opwarmset ${w + 1} · ${P.kg(it.opwarm[w].kg)} kg × ${it.opwarm[w].herh}${schijfKort(e, it.opwarm[w].kg)}`
      : n >= 0
        ? `Hierna set ${n + 1} · ${e.lichaamsgewicht ? '' : P.kg(it.sets[n].kg) + ' kg × '}${it.sets[n].herh}${P.inSeconden(e) ? ' s' : ''}${opwarm ? schijfKort(e, it.sets[n].kg) : ''}`
        : volgendeEx
          ? `Hierna ${ex(volgendeEx).naam.toLowerCase()}${schijfKort(ex(volgendeEx), nuSet(volgendeEx).kg)}`
          : 'Dat was de laatste set';
    beginRust(sec, `Rust na ${opwarm ? 'opwarmset' : 'set'} ${j + 1} · ${e.naam.toLowerCase()}`, na, record);
  }

  // Rust na een oefening van de warming-up.
  function warmRust(s) {
    const na = A.warming[P.volgendeWarming(A)];
    const eerste = A.items[0];
    beginRust(s.rust, `Warming-up · ${D.ex[s.ex].naam.toLowerCase()}`, na
      ? `Hierna ${D.ex[na.ex].naam.toLowerCase()}${na.kg ? ` · ${P.kg(na.kg)} kg` : ''} × ${na.herh}`
      : `Hierna ${ex(eerste).naam.toLowerCase()}${schijfKort(ex(eerste), nuSet(eerste).kg)}`);
  }

  function beginRust(sec, wat, na, record = '') {
    A.rust = { eind: Date.now() + sec * 1000, duur: sec * 1000, ex: huidig, na, record };
    toonRecord(record);
    zet(rustEl, 'rustwat', wat);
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
    if (r && (r.ex < 0 ? P.volgendeWarming(A) : volgendeSet(A.items[r.ex])) < 0) naarOefening(r.ex + 1);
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
  const klok = setInterval(() => {
    tik();
    tekenEindtijd();
  }, 250);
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
        ${A.warming?.length ? `<button class="rij-b press" data-ga="-1" aria-current="${huidig < 0}">Warming-up<span>${A.warming.filter((s) => s.klaar).length}/${A.warming.length}</span></button>` : ''}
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
      tekenEind();
      if (i === huidig) tekenDock();
      return;
    }

    if (b.dataset.warmbol !== undefined) {
      const s = A.warming[+b.dataset.warmbol];
      if (!s.klaar) return;
      s.klaar = false;
      tekenOefening(-1);
      if (huidig < 0) tekenDock();
      tekenEindtijd();
      return ctx.opslag.actief();
    }
    if (act === 'warming-uit') {
      A.warming = []; // leeg blijft leeg: hij komt deze training niet terug
      reel.querySelector('[data-ex="-1"]').remove();
      reel.scrollLeft = 0;
      huidig = 0;
      tekenOefening(0);
      tekenDock();
      tekenEindtijd();
      return ctx.opslag.actief();
    }

    if (b.dataset.opbol !== undefined) {
      // Tik op een gedane opwarmset: ongedaan maken.
      const s = A.items[i].opwarm[+b.dataset.opbol];
      if (!s.klaar) return;
      s.klaar = false;
      tekenOefening(i);
      if (i === huidig) tekenDock();
      tekenEindtijd();
      return ctx.opslag.actief();
    }
    if (act === 'opwarm-uit') {
      A.opwarmUit = true;
      delete A.items[i].opwarm;
      tekenOefening(i);
      if (i === huidig) tekenDock();
      tekenEindtijd();
      return ctx.opslag.actief();
    }

    if (act === 'vink' && huidig < 0) {
      const s = A.warming[P.volgendeWarming(A)];
      if (!s) return;
      s.klaar = true;
      warmTips = false;
      tekenOefening(-1);
      warmRust(s);
      tekenEindtijd();
      setTimeout(tekenDock, 300);
    } else if (act === 'vink' && P.volgendeOpwarm(A.items[huidig]) >= 0) {
      const it = A.items[huidig];
      const w = P.volgendeOpwarm(it);
      it.opwarm[w].klaar = true;
      A.laatst = huidig;
      tekenOefening(huidig);
      tekenBoven();
      startRust(it, w, '', true);
      setTimeout(tekenDock, 300);
    } else if (act === 'vink') {
      const it = A.items[huidig];
      const j = volgendeSet(it);
      if (j < 0) return;
      // Record? Vergelijk met alles wat eerder bewaard is en met de sets van deze training.
      const eerder = A.items.flatMap((x) => x.sets.filter((s) => s.klaar && s.ex === it.cur));
      const sleutel = P.logSleutel(ex(it), plek);
      const zelfde = state.log.filter((r) => r.oefening === it.cur && P.logSleutel(ex(it), r.plek) === sleutel);
      const record = vieren ? P.recordTekst(ex(it), P.bestePrestatie(ex(it), zelfde, eerder), it.sets[j]) : '';
      it.sets[j].klaar = true;
      it.sets[j].ex = it.cur;
      A.laatst = huidig;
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
      if (i < 0) warmTips = !warmTips;
      else A.items[i].tips = !A.items[i].tips;
      tekenOefening(i);
    } else if (act === 'stilstand') {
      toonStilstand(i);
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
    const nieuw = vervanger(it);
    if (!nieuw) return;
    it.basis ||= { ...it.doel };
    it.doel = nieuw.id === it.id ? { ...it.basis } : P.doelVoor(it.basis, D.ex[it.id], nieuw, state.profiel.doelen[0]);
    it.cur = nieuw.id;
    const v = P.voorstel(nieuw, it.doel, ctx.vorige(nieuw.id, plek));
    it.sets = it.sets.map((s) => (s.klaar ? s : { kg: v.kg, herh: v.herh, klaar: false }));
    it.tips = false;
    if (it.lichter) {
      while (it.sets.length < it.doel.sets) it.sets.push({ kg: v.kg, herh: v.herh, klaar: false });
      if (!it.sets.some((s) => s.klaar)) it.lichter = false;
    }
    zetOpwarm(ctx, A);
    A.items.forEach((_, k) => tekenOefening(k));
    if (i === huidig) tekenDock();
    ctx.toast(`Gewisseld naar ${nieuw.naam}`);
  }

  // Stilstand: jij kiest. Een lichtere keer, een alternatief tot het einde van het blok, of niets.
  function toonStilstand(i) {
    const it = A.items[i];
    const e = ex(it);
    const n = ctx.stilstand(it.cur, plek);
    const alt = vervanger(it);
    const l = P.lichtereKeer(e, it.doel, it.sets[0].kg);
    const lichter = `${l.sets} ${l.sets === 1 ? 'set' : 'sets'}${e.lichaamsgewicht ? '' : ` met ${P.kg(l.kg)} kg`}, daarna verder waar je was`;
    const { blad, sluit } = openBlad(
      ctx,
      `<h2 class="d">Even geen vooruitgang</h2>
       <p class="blad-tekst">${esc(e.naam)}: ${n} trainingen zonder meer gewicht of herhalingen. Eet je minder om af te vallen, dan is je kracht vasthouden al goed.</p>
       <div class="opties">
         <button class="optie press" data-kies="lichter"><span>Vandaag lichter<small>${lichter}</small></span>${icon('verder')}</button>
         ${alt ? `<button class="optie press" data-kies="wissel"><span>${esc(alt.naam)}<small>In plaats van deze oefening, tot het einde van je blok</small></span>${icon('verder')}</button>` : ''}
       </div>
       <div class="blad-knoppen"><button class="knop vlak press" data-kies="weg">Zo laten</button></div>`,
      'Geen vooruitgang'
    );
    blad.classList.add('keuze-blad');
    blad.querySelector('[data-kies]').focus({ preventScroll: true });
    blad.onclick = (ev) => {
      const k = ev.target.closest('[data-kies]')?.dataset.kies;
      if (!k) return;
      sluit();
      const sleutel = P.logSleutel(e, plek);
      if (k === 'lichter') {
        it.sets = Array.from({ length: l.sets }, () => ({ kg: l.kg, herh: l.herh, klaar: false }));
        it.basis ||= { ...it.doel }; // zo komt bij wisselen het volle aantal sets terug
        it.doel = { ...it.doel, sets: l.sets };
        it.lichter = it.cur; // geldt voor deze oefening, ook als je halverwege wisselt
        zetOpwarm(ctx, A);
        ctx.toast('Vandaag lichter');
      } else {
        // Terug naar de oefening waar hij voor in de plaats kwam: dan vervalt die eerdere wissel.
        const heen = alt && P.logSleutel(alt, plek);
        const terug = k === 'wissel' && ctx.opties().wissels[heen] === it.cur;
        const nu = { op: Date.now() };
        ctx.opslag.stilstand(terug ? heen : sleutel, k === 'wissel' && !terug ? { ...nu, naar: alt.id, blok: state.blokstart } : nu).catch(ctx.fout);
        if (k === 'wissel') wissel(i);
      }
      tekenOefening(i);
      tekenBoven();
      tekenEind();
      if (i === huidig) tekenDock();
      ctx.opslag.actief();
    };
  }

  async function afronden() {
    if (!A.items.some((it) => it.sets.some((s) => s.klaar))) {
      ctx.toast('Vink eerst minstens één set af');
      return;
    }
    // Vergelijken kan alleen als alles is afgevinkt, en met het log van voor deze training.
    const per = {};
    A.items.forEach((it) => it.sets.forEach((s) => s.klaar && (per[s.ex] ||= []).push({ kg: s.kg, herhalingen: s.herh })));
    const verschil = klaar() === totaal() && !A.licht && !A.items.some((it) => it.lichter === it.cur)
      ? P.volumeVerschil(state.log, A.letter, plek, per, (id) => D.ex[id])
      : null;
    try {
      const { deel, erbij } = await ctx.opslag.training(A);
      const finisher = !deel && (A.finisher ?? P.heeftFinisher(A.letter)) && !state.finishers.has(A.datum);
      if (await samenvatting(per, verschil, deel, finisher, erbij)) {
        state.finisher = nieuweFinisher(ctx, A.letter, A.datum, plek);
        ctx.opslag.finisher().catch(ctx.fout);
        ctx.go('finisher');
      } else {
        ctx.go('vandaag');
      }
    } catch (err) {
      ctx.fout(err);
    }
  }

  // De samenvatting past bij je stijl: Cijfers toont alles, Records je nieuwe records, Rustig geen van beide.
  // Staat de finisher nog open, dan kies je hier of je hem doet. De belofte geeft true bij Finisher starten.
  function samenvatting(per, verschil, deel, finisher, { punten, level }) {
    const gedaan = A.items.flatMap((it) => it.sets.filter((s) => s.klaar));
    const { stijl } = state.profiel;
    const kilo = (n) => n.toLocaleString('nl-NL');
    const rijen = [];
    let tip = '';
    if (stijl === 'cijfers') {
      const kilos = Math.round(Object.entries(per).reduce((n, [id, sets]) => n + P.volume(D.ex[id], sets), 0));
      const sub = verschil == null ? '' : verschil ? `${kilo(Math.abs(verschil))}\u00A0kg ${verschil > 0 ? 'meer' : 'minder'} dan vorige keer` : 'Evenveel als vorige keer';
      rijen.push(['Sets', '', `${gedaan.length}<small>van ${totaal()}</small>`]);
      if (kilos) rijen.push(['Gewicht maal herhalingen', sub, `${kilo(kilos)}<small>kg</small>`]);
      if (!teLangOpen(A)) rijen.push(['Duur', '', `${Math.max(1, Math.round((Date.now() - A.start) / 60000))}<small>min</small>`]);
      if (!deel) tip = eiwitRegel();
    }
    if (stijl !== 'rustig') {
      // Per oefening alleen de laatste en dus beste recordset.
      new Map(gedaan.filter((s) => s.record).map((s) => [s.ex, s])).forEach((s, id) => {
        const e = D.ex[id];
        rijen.push([esc(e.naam), 'Nieuw record', e.lichaamsgewicht ? `${s.herh}<small>${P.inSeconden(e) ? 's' : 'keer'}</small>` : `${P.kg(s.kg)}<small>kg × ${s.herh}</small>`]);
      });
    }
    // Punten en een nieuw level. Bij Rustig en met het spel uit staat er niets over.
    const spel = state.spelAan && stijl !== 'rustig';
    if (spel && punten > 0) {
      rijen.push(['Punten', finisher ? `Met de finisher nog ${ctx.G.FINISHER_PUNTEN} erbij` : A.licht ? 'Een lichte week telt net zo zwaar mee' : '', kilo(punten)]);
    }
    const nieuw = spel && level ? `<div class="nieuw-level"><b class="d">Level ${level}</b><p>Nog ${kilo(ctx.G.vanaf(level + 1) - state.spel.punten)} punten tot level ${level + 1}.</p></div>` : '';
    if (!rijen.length && !finisher) {
      ctx.toast(`Kracht ${A.letter} ${deel ? 'gedeeltelijk ' : ''}bewaard`);
      return Promise.resolve(false);
    }
    return new Promise((klaar) => {
      let start = false;
      const { blad, sluit } = openBlad(
        ctx,
        `<h2 class="d">Kracht ${A.letter} ${deel ? 'gedeeltelijk' : 'gedaan'}</h2>
         <div class="rol">${nieuw}${rijen.length ? `<ul class="klaar-lijst">${rijen.map(([a, sub, b]) => `<li><span>${a}${sub ? `<small>${sub}</small>` : ''}</span><b>${b}</b></li>`).join('')}</ul>` : ''}
         ${tip ? `<p class="klaar-tip">${tip}</p>` : ''}
         ${finisher ? '<p class="blad-tekst">De finisher van 6 minuten staat nog open. Later kan ook, via Home.</p>' : ''}</div>
         <div class="blad-knoppen">${finisher ? '<button class="knop vlak press" data-dichtdoen>Klaar</button><button class="knop vol press" data-finisher>Finisher starten</button>' : '<button class="knop vol press" data-dichtdoen>Klaar</button>'}</div>`,
        'Samenvatting',
        () => klaar(start)
      );
      blad.classList.add('klaar-blad');
      blad.querySelector('[data-dichtdoen]').onclick = sluit;
      const f = blad.querySelector('[data-finisher]');
      if (f) f.onclick = () => { start = true; sluit(); };
      (f || blad.querySelector('[data-dichtdoen]')).focus({ preventScroll: true });
    });
  }

  // Hoeveel eiwit er vandaag nog bij moet. Alleen als je eten bijhoudt en je gewicht bekend is.
  function eiwitRegel() {
    if (state.profiel.eten !== 'ja') return '';
    const w = E.laatsteGewicht(state.lichaam);
    const doel = w && E.eiwitDoel(w.kg, state.eten.eiwitfactor);
    const al = E.eiwitOpDag(state.eetlog, P.isoDatum(new Date()));
    const t = E.eiwitTip(al, doel, state.producten, state.profiel.uitsluit);
    if (!t) return '';
    if (!t.nog) return `<b>Eiwitdoel gehaald</b>${doel}\u00A0g voor vandaag.`;
    const nl = (n) => String(n).replace('.', ',');
    return `<b>Nog ${nl(t.nog)}\u00A0g eiwit vandaag</b>${al ? '' : 'Je hebt nog geen eten ingevuld. '}${t.voorbeeld ? `Bijvoorbeeld: ${t.voorbeeld}.` : ''}`;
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
  if (huidig >= 0) {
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
