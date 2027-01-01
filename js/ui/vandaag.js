// Scherm Vandaag: alleen de training (of loop of rust) van de dag. Metingen, week en eiwit staan op Home.
// Het meetblad en het loopblad staan hier en worden ook door Home en Eten gebruikt.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { openBlad } from './blad.js';
import { oefeningRijen, opwarmTijd, trainingMeta, volgendeTraining, dagBlad } from './dag.js';
import { nieuweFinisher, nieuweTraining, openTrainingKaart, openTrainingActie, teLangOpen } from './training.js';

const nl = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');

/* ---------- meetblad ---------- */

export function meetBlad(ctx, iso = ctx.P.isoDatum(new Date()), focusVeld = 'taille') {
  const { state, P } = ctx;
  const gisteren = iso !== P.isoDatum(new Date());
  // Plakken vraagt de klembord-API; die werkt alleen via https (dus niet op de testserver op wifi).
  const kanPlakken = !!(navigator.clipboard && navigator.clipboard.readText && window.isSecureContext);
  const nu = state.lichaam.find((r) => r.datum === iso) || {};
  const veld = (naam, label, eenheid, waarde, hint) => `
    <label class="veld"><span>${label}</span>
      <span class="invoer"><input name="${naam}" inputmode="decimal" autocomplete="off" value="${waarde != null ? nl(waarde) : ''}" placeholder="${hint}"><em>${eenheid}</em></span>
    </label>`;
  const { blad, sluit } = openBlad(
    ctx,
    `<form class="meet" novalidate>
      <h2 class="d">${gisteren ? 'Meten gisteren' : 'Meten vandaag'}</h2>
      ${veld('taille', 'Taille, op navelhoogte en nuchter', 'cm', nu.taille, 'bijvoorbeeld 98,5')}
      ${veld('gewicht', 'Gewicht', 'kg', nu.gewicht, 'bijvoorbeeld 91,4')}
      <label class="veld"><span>Stappen</span>
        <span class="invoer"><input name="stappen" inputmode="numeric" autocomplete="off" value="${nu.stappen ?? ''}" placeholder="doel 8.000 tot 10.000"><em>stappen</em>${kanPlakken ? '<button type="button" class="knop plak press" data-plak>Plak</button>' : ''}</span>
      </label>
      <div class="plak-lijst" hidden></div>
      <p class="fout" role="alert" hidden></p>
      <div class="blad-knoppen"><button type="button" class="knop glass press" data-annuleer>Annuleren</button><button class="knop glass tint press">Bewaren</button></div>
    </form>`,
    'Meten'
  );
  const form = blad.querySelector('form');
  form.querySelector(`[name=${focusVeld}]`).focus();
  blad.querySelector('[data-annuleer]').onclick = sluit;
  // Plak de stappen die een iOS-opdracht naar het klembord kopieerde: een lijst met een datum
  // per regel (bij Bewaren gaan alle dagen erin), of een los getal voor de dag van dit blad.
  const plak = blad.querySelector('[data-plak]');
  const lijstEl = blad.querySelector('.plak-lijst');
  let geplakt = []; // dagen uit het klembord, behalve de dag van dit blad (die staat in het vak)
  if (plak) plak.onclick = async () => {
    const foutEl = form.querySelector('.fout');
    const vandaagIso = P.isoDatum(new Date());
    let tekst = '';
    try {
      tekst = await navigator.clipboard.readText();
    } catch {
      foutEl.textContent = 'Plakken lukte niet. Houd het vak Stappen ingedrukt en kies Plak.';
      foutEl.hidden = false;
      return;
    }
    const { dagen, overgeslagen } = P.stappenDagenUitTekst(tekst, vandaagIso);
    let n = null;
    geplakt = [];
    if (dagen.length) {
      const deze = dagen.find((d) => d.datum === iso);
      n = deze ? deze.stappen : null;
      geplakt = dagen.filter((d) => d.datum !== iso);
      const dag = (d) => {
        const [j, m, dd] = d.datum.split('-').map(Number);
        const datum = new Date(j, m - 1, dd);
        return d.datum === vandaagIso ? 'vandaag' : datum.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });
      };
      lijstEl.innerHTML = `<p>${dagen.length === 1 ? '1 dag' : `${dagen.length} dagen`} gevonden${overgeslagen ? `, ${overgeslagen} ${overgeslagen === 1 ? 'regel' : 'regels'} overgeslagen` : ''}. Bewaren zet ze allemaal in de app.</p>
        <ul>${dagen.map((d) => `<li><span>${dag(d)}</span><b class="d">${d.stappen.toLocaleString('nl-NL')}</b></li>`).join('')}</ul>`;
      lijstEl.hidden = false;
    } else {
      lijstEl.hidden = true;
      n = P.stappenUitTekst(tekst);
      if (n == null || n > 100000) {
        foutEl.textContent = 'Op je klembord staan geen stappen. Draai je opdracht opnieuw.';
        foutEl.hidden = false;
        return;
      }
    }
    foutEl.hidden = true;
    if (n == null) return;
    const veld = form.querySelector('[name=stappen]');
    veld.value = n.toLocaleString('nl-NL');
    veld.closest('.invoer').classList.remove('geplakt');
    void veld.offsetWidth;
    veld.closest('.invoer').classList.add('geplakt');
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const taille = P.getal(f.get('taille'));
    const gewicht = P.getal(f.get('gewicht'));
    const stappen = P.getal(String(f.get('stappen')).replace(/\./g, ''));
    const foutEl = form.querySelector('.fout');
    const meld = (t) => { foutEl.textContent = t; foutEl.hidden = false; };
    if (taille != null && (taille < 50 || taille > 200)) return meld('Taille lijkt niet te kloppen. Vul centimeters in, bijvoorbeeld 98,5.');
    if (gewicht != null && (gewicht < 30 || gewicht > 250)) return meld('Gewicht lijkt niet te kloppen. Vul kilo in, bijvoorbeeld 91,4.');
    if (stappen != null && (stappen < 0 || stappen > 100000)) return meld('Stappen lijken niet te kloppen.');
    const rec = { datum: iso };
    if (taille != null) rec.taille = taille;
    if (gewicht != null) rec.gewicht = gewicht;
    if (stappen != null) rec.stappen = Math.round(stappen);
    if (Object.keys(rec).length === 1 && !geplakt.length) return meld('Vul minstens één waarde in.');
    try {
      if (Object.keys(rec).length > 1) await ctx.opslag.meting(rec);
      for (const d of geplakt) await ctx.opslag.meting(d);
      const dagen = geplakt.length + (rec.stappen != null && geplakt.length ? 1 : 0);
      sluit();
      ctx.toast(dagen > 1 ? `Bewaard, stappen van ${dagen} dagen` : 'Bewaard');
      ctx.render();
    } catch (err) {
      ctx.fout(err);
    }
  };
}

/* ---------- loopblad ---------- */

// Minuten als tekst: 34 of 62:30.
const minTekst = (m) => {
  const sec = Math.round(m * 60);
  return sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : String(sec / 60);
};

// "34", "34,5" of "34:30" naar minuten.
const leesMinuten = (t, getal) => {
  const m = String(t || '').trim().match(/^(\d{1,3}):([0-5]\d)$/);
  return m ? +m[1] + +m[2] / 60 : getal(t);
};

// Wat er in een melding bij komt: de punten en een nieuw level. Niet bij de stijl Rustig of met het spel uit.
export const puntenTekst = ({ state }, { punten, level }) =>
  !state.spelAan || state.profiel.stijl === 'rustig' ? '' : `${punten > 0 ? `, ${punten} punten` : ''}${level ? `. Level ${level}` : ''}`;

export function loopBlad(ctx, iso, gepland) {
  const { state, P } = ctx;
  const oud = P.loopVan(state.looplog, iso);
  let soort = oud?.soort || (gepland === 'run-lang' ? 'lang' : 'rustig');
  const { blad, sluit } = openBlad(
    ctx,
    `<form class="meet loop-form" novalidate>
      <h2 class="d">${oud ? 'Loop aanpassen' : 'Loop invullen'}</h2>
      <div class="seg m-seg" role="group" aria-label="Soort loop">${P.LOOP_SOORTEN.map(
        ([s, naam]) => `<button type="button" class="press" data-soort="${s}" aria-pressed="${s === soort}">${naam}</button>`
      ).join('')}</div>
      <label class="veld"><span>Afstand</span>
        <span class="invoer"><input name="km" inputmode="decimal" autocomplete="off" value="${oud ? nl(oud.km, 2) : ''}" placeholder="bijvoorbeeld 5,2"><em>km</em></span></label>
      <label class="veld"><span>Tijd, in minuten of als 34:30</span>
        <span class="invoer"><input name="minuten" inputmode="text" autocomplete="off" value="${oud ? minTekst(oud.minuten) : ''}" placeholder="bijvoorbeeld 34"><em>min</em></span></label>
      <p class="uitkomst" aria-live="polite"></p>
      <p class="fout" role="alert" hidden></p>
      <div class="blad-knoppen">${oud ? '<button type="button" class="knop glass press" data-weg>Weghalen</button>' : '<button type="button" class="knop glass press" data-annuleer>Annuleren</button>'}<button class="knop glass tint press">Bewaren</button></div>
    </form>`,
    'Loop invullen'
  );
  const form = blad.querySelector('form');
  const uit = form.querySelector('.uitkomst');
  const lees = () => ({ km: P.getal(form.km.value), minuten: leesMinuten(form.minuten.value, P.getal) });
  const toonTempo = () => {
    const { km, minuten } = lees();
    const t = P.tempo(km, minuten);
    uit.innerHTML = t ? `<b class="d">${t}</b> per km` : '';
  };
  toonTempo();
  form.oninput = toonTempo;
  form.km.focus();
  blad.querySelector('[data-annuleer]')?.addEventListener('click', sluit);
  blad.querySelectorAll('[data-soort]').forEach((b) =>
    b.addEventListener('click', () => {
      soort = b.dataset.soort;
      blad.querySelectorAll('[data-soort]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    })
  );
  blad.querySelector('[data-weg]')?.addEventListener('click', async () => {
    try {
      await ctx.opslag.loop(oud, true);
      sluit();
      ctx.toast('Loop weggehaald');
      ctx.render();
    } catch (err) {
      ctx.fout(err);
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { km, minuten } = lees();
    const fout = P.controleerLoop(km, minuten);
    const foutEl = form.querySelector('.fout');
    if (fout) {
      foutEl.textContent = fout;
      foutEl.hidden = false;
      return;
    }
    const rec = { id: `${iso}-loop`, datum: iso, soort, km: Math.round(km * 100) / 100, minuten: Math.round(minuten * 60) / 60, tijdstempel: Date.now() };
    try {
      const erbij = await ctx.opslag.loop(rec);
      sluit();
      ctx.toast(`${nl(rec.km, 2)}\u00A0km bewaard${puntenTekst(ctx, oud ? { ...erbij, punten: 0 } : erbij)}`);
      ctx.render();
    } catch (err) {
      ctx.fout(err);
    }
  };
}

/* ---------- scherm ---------- */

export function vandaag(el, ctx) {
  const { state, P } = ctx;
  const nu = new Date();
  const ma = P.maandagVan(nu);
  const vi = P.dagIndex(nu);
  if (!el.classList.contains('zelfde')) state.gekozen = vi;
  const sel = state.gekozen;
  const item = state.week[sel];
  const datum = P.plusDagen(ma, sel);
  const iso = P.isoDatum(datum);
  const gedaan = state.gedaan.has(iso);
  const opt = ctx.opties();
  const dagWoord = sel === vi ? 'Vandaag' : sel === vi + 1 ? 'Morgen' : sel === vi - 1 ? 'Gisteren' : P.DAGNAMEN[sel][0].toUpperCase() + P.DAGNAMEN[sel].slice(1);
  const datumTekst = datum.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
  const waarsch = P.waarschuwingen(state.week);

  let titel;
  let start = '';
  const T = ctx.schema().dagen[sel];
  if (T) {
    const lijst = T.lijst;
    const op = opwarmTijd(ctx, T);
    const sets = lijst.reduce((n, o) => n + o.sets, 0);
    const plek = state.profiel.plekken.length > 1 ? `${ctx.R.PLEK[T.plek][0]} · ` : '';
    titel = `<h1 class="d rise" style="animation-delay:.06s">Kracht <em>${item}</em></h1>
      <p class="rise" style="animation-delay:.12s">${plek}${esc(T.focus)} · ${lijst.length} oefeningen · ${sets} sets · ±\u00A0${T.kracht}\u00A0min met rust${op ? ` · opwarmen ${op}\u00A0min` : ''}${T.finisher ? ` · finisher ${T.duur - T.kracht}\u00A0min` : ''}</p>
      ${gedaan ? `<span class="chip rise">${icon('check')}Gedaan</span>` : state.deels.has(iso) ? `<span class="chip rise">Gedeeltelijk, ${state.deels.get(iso).sets} ${state.deels.get(iso).sets === 1 ? 'set' : 'sets'}</span>` : ''}${state.finishers.has(iso) ? ` <span class="chip rise">${icon('check')}Finisher</span>` : ''}
      <ol class="lijst rise" style="animation-delay:.18s">${oefeningRijen(ctx, T)}</ol>`;
    const bezig = state.actief && state.actief.letter === item && state.actief.datum === iso;
    start = `<button class="start glass tint press" data-act="start">${bezig ? 'Ga verder met' : gedaan ? 'Nog eens' : 'Start'} Kracht ${item}<span class="circle">${icon('play')}</span></button>`;
    // Hoort er een finisher bij en is die nog niet gedaan?
    if (gedaan && !bezig && T.finisher && !state.finishers.has(iso)) {
      start = `<button class="start glass tint press" data-act="finisher">Finisher · 6 min<span class="circle">${icon('play')}</span></button>`;
    }
    ctx.ghost(item);
  } else if (P.isLoop(item)) {
    const lang = item === 'run-lang';
    titel = `<h1 class="d lang rise" style="animation-delay:.06s">${lang ? 'Lange loop' : 'Rustige loop'}</h1>
      <p class="uitleg rise" style="animation-delay:.12s">${
        lang ? 'Je langste loop van de week, in een tempo waarin je nog kunt praten.' : 'Rustig tempo voor herstel en conditie. Je kunt onderweg nog praten.'
      }</p>`;
    const loop = P.loopVan(state.looplog, iso);
    if (loop) {
      const t = P.tempo(loop.km, loop.minuten);
      titel += `<span class="chip rise">${icon('check')}${nl(loop.km, 2)}\u00A0km in ${minTekst(loop.minuten)}\u00A0min${t ? ` · ${t} per km` : ''}</span>`;
    }
    if (iso <= P.isoDatum(nu)) {
      start = `<button class="start glass tint press" data-act="loop">${loop ? 'Loop aanpassen' : 'Loop invullen'}<span class="circle">${icon(loop ? 'check' : 'plus')}</span></button>`;
    }
    ctx.ghost('L');
  } else {
    titel = `<h1 class="d rise" style="animation-delay:.06s">Rust</h1>
      <p class="uitleg rise" style="animation-delay:.12s">Herstel is ook training. Wandelen of fietsen met het gezin telt mee.</p>`;
    if (sel === vi) {
      const s = state.lichaam.find((r) => r.datum === iso)?.stappen;
      const [van, tot] = P.STAPPENDOEL;
      const mis = van - (s || 0);
      titel += `<section class="kaart r-stappen rise" style="animation-delay:.15s" aria-label="Stappen vandaag"><h2>Stappen vandaag</h2>
        <b class="d${s == null ? ' leeg' : ''}">${s == null ? 'Nog niet ingevuld' : s.toLocaleString('nl-NL')}</b>
        <span class="r-balk" aria-hidden="true"><i style="width:${Math.min(100, ((s || 0) / tot) * 100)}%"></i><u style="left:${(van / tot) * 100}%"></u></span>
        <p>${s == null ? 'Doel 8.000 tot 10.000' : mis > 0 ? `Nog ${mis.toLocaleString('nl-NL')} tot je doel van 8.000` : 'Doel gehaald'}</p></section>`;
      const v = volgendeTraining(ctx);
      const wanneer = v.dag === vi + 1 && v.dezeWeek ? 'morgen' : !v.dezeWeek && vi === 6 && v.dag === 0 ? 'morgen' : `${v.dezeWeek ? '' : 'volgende week '}${P.DAGNAMEN[v.dag]}`;
      titel += `<section class="kaart volgende rise" style="animation-delay:.18s">
        <h2>Volgende training, ${wanneer}</h2><b class="d">Kracht ${v.T.letter}</b><p>${trainingMeta(ctx, v.T)}</p>
        <ol class="lijst">${oefeningRijen(ctx, v.T)}</ol>
        ${v.dezeWeek ? `<button class="knop vlak press" data-dagblad="${v.dag}">Vandaag doen</button>` : ''}</section>`;
      start = `<button class="start glass tint press" data-act="stappen">${s != null ? 'Stappen aanpassen' : 'Stappen invullen'}<span class="circle">${icon(s != null ? 'check' : 'plus')}</span></button>`;
    }
    ctx.ghost('R');
  }
  // Een finisher of training die nog loopt: altijd terug te vinden.
  if (state.finisher?.start) {
    start = `<button class="start glass tint press" data-act="verder-fin">Ga verder met finisher<span class="circle">${icon('play')}</span></button>`;
  } else if (teLangOpen(state.actief)) {
    // Een vergeten training: de kaart bovenaan regelt dat. Starten kan pas daarna, stappen of een loop invullen wel.
    if (T) start = '';
  } else if (state.actief && !start.includes('Ga verder')) {
    start = `<button class="start glass tint press" data-act="verder">Ga verder met Kracht ${state.actief.letter}<span class="circle">${icon('play')}</span></button>`;
  }

  // Blok en lichte week
  // Blokweek staat in de datumregel; de lichte week krijgt een eigen regel onder de titel.
  const blok = `week ${Math.min(opt.blokWeek, P.BLOKWEKEN)} van ${P.BLOKWEKEN}`;
  const lichtTekst = opt.licht ? `<p class="let">${icon('let')}Lichte week: een derde minder sets, zodat je herstelt voor de laatste drie weken.</p>` : '';
  const nieuwBlok =
    opt.blokWeek > P.BLOKWEKEN
      ? `<section class="kaart nieuw-blok rise" style="animation-delay:.2s">
          <h2 class="d">Blok klaar</h2>
          <p>Acht weken zitten erop. Bekijk wat het opleverde en kies hoe je verdergaat.</p>
          <div class="blad-knoppen"><button class="knop glass tint press" data-rapport>Blokrapport</button></div>
        </section>`
      : '';

  el.innerHTML = `<section class="scherm"><div class="wrap">
    <div class="bar rise"><span>${dagWoord} · ${datumTekst} · ${blok}</span>
      <a class="circle glass press" href="#profiel" aria-label="Profiel en backup">${icon('profiel')}</a></div>
    ${openTrainingKaart(ctx)}
    ${nieuwBlok}
    <div class="titel">${titel}</div>
    ${lichtTekst}
    ${waarsch.filter((w) => w.dag === sel).map((w) => `<p class="let">${icon('let')}${esc(w.tekst)}</p>`).join('')}
    ${sel !== vi ? `<button class="knop vlak press" data-act="naar-vandaag">${icon('terug')}Naar vandaag</button>` : ''}
  </div></section>${zweef('vandaag', start)}`;

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.openTraining) return openTrainingActie(ctx, b.dataset.openTraining);
    if (b.dataset.act === 'naar-vandaag') {
      state.gekozen = vi;
      ctx.render();
    } else if (b.dataset.dagblad) {
      dagBlad(ctx, +b.dataset.dagblad);
    } else if (b.dataset.act === 'stappen') {
      meetBlad(ctx, iso, 'stappen');
    } else if (b.dataset.act === 'loop') {
      loopBlad(ctx, iso, item);
    } else if (b.dataset.rapport !== undefined) {
      state.blokOpen = state.blokVan = '';
      ctx.go('blok');
    } else if (b.dataset.act === 'finisher') {
      state.finisher = nieuweFinisher(ctx, item, iso, T.plek);
      ctx.opslag.finisher().catch(ctx.fout);
      ctx.go('finisher');
    } else if (b.dataset.act === 'verder-fin') {
      ctx.go('finisher');
    } else if (b.dataset.act === 'verder') {
      ctx.go('training');
    } else if (b.dataset.act === 'start') {
      if (!(state.actief && state.actief.letter === item && state.actief.datum === iso)) {
        state.actief = nieuweTraining(ctx, sel, iso);
        ctx.opslag.actief();
      }
      ctx.go('training');
    }
  };
}
