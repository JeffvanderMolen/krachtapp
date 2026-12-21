// Scherm Vandaag: wat staat er op het plan, de taille-trend, metingen en de week.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { openBlad } from './blad.js';
import { nieuweTraining } from './training.js';

const kortLabel = (x) =>
  x === 'A' || x === 'B' || x === 'C' ? [x, 'kracht'] : x === 'run-rustig' ? ['Loop', 'rustig'] : x === 'run-lang' ? ['Loop', 'lang'] : ['Rust', ''];

const nl = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString().replace('.', ',');
const datumVan = (iso) => {
  const [j, m, d] = iso.split('-').map(Number);
  return new Date(j, m - 1, d);
};

let weekScroll = 0;

/* ---------- taillekaart ---------- */

function tailleKaart(ctx, maandag) {
  const { state, P } = ctx;
  const reeks = P.tailleReeks(state.lichaam);
  const isMaandag = P.dagIndex(new Date()) === 0;
  const dezeWeek = reeks.find((r) => r.week === P.isoDatum(maandag));
  const vraag = isMaandag && !dezeWeek;

  if (!reeks.length) {
    return `<section class="taille kaart rise" style="animation-delay:.24s" aria-label="Tailleomtrek">
      <h2>Taille</h2>
      <div class="d leeg">Nog geen meting</div>
      <p>Meet op maandagochtend je taille op navelhoogte, nuchter. Daarna zie je hier de trend.</p>
      <button class="knop glass tint press meet-knop" data-act="meten">Taille invullen</button>
    </section>`;
  }

  const eerste = reeks[0];
  const laatste = reeks[reeks.length - 1];
  const verschil = laatste.taille - eerste.taille;
  const startTekst = datumVan(eerste.datum).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
  let lijn = '';
  if (reeks.length > 1) {
    const w = 320, h = 84, px = 18, py = 16; // ruimte voor de halo van de eindstip
    const max = Math.max(...reeks.map((r) => r.taille));
    const min = Math.min(...reeks.map((r) => r.taille));
    const span = Math.max(1, max - min);
    const pt = reeks.map((r, i) => [px + (i * (w - 2 * px)) / (reeks.length - 1), py + ((max - r.taille) / span) * (h - 2 * py)]);
    const d = pt.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const [lx, ly] = pt[pt.length - 1];
    lijn = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Taille per week, van ${nl(eerste.taille)} naar ${nl(laatste.taille)} centimeter">
      <path class="draw" d="${d}" fill="none" stroke="var(--acc)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/>
      <circle class="pop" cx="${lx}" cy="${ly}" r="15" fill="var(--acc-soft)"/>
      <circle class="pop" cx="${lx}" cy="${ly}" r="7" fill="var(--acc)"/>
    </svg>`;
  }
  const verschilTekst =
    reeks.length < 2 ? 'eerste meting' : `${verschil < 0 ? '−' : verschil > 0 ? '+' : '±'}${nl(Math.abs(verschil))} cm sinds ${startTekst}`;

  return `<section class="taille kaart rise" style="animation-delay:.24s" aria-label="Tailleomtrek">
    <h2>Taille${vraag ? ' · maandag, tijd om te meten' : ''}</h2>
    <div class="d n"><span data-tel="${laatste.taille}" data-van="${eerste.taille}">${nl(laatste.taille)}</span><small>cm</small></div>
    <span class="chip${verschil > 0 ? ' slecht' : ''}">${verschilTekst}</span>
    ${lijn}
    <button class="knop glass${vraag ? ' tint' : ''} press meet-knop" data-act="meten">${vraag ? 'Taille invullen' : 'Meten'}</button>
  </section>`;
}

/* ---------- meetblad ---------- */

function meetBlad(ctx, iso = ctx.P.isoDatum(new Date()), focusVeld = 'taille') {
  const { state, P } = ctx;
  const gisteren = iso !== P.isoDatum(new Date());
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
        <span class="invoer"><input name="stappen" inputmode="numeric" autocomplete="off" value="${nu.stappen ?? ''}" placeholder="doel 8.000 tot 10.000"><em>stappen</em></span>
      </label>
      <p class="fout" role="alert" hidden></p>
      <div class="blad-knoppen"><button type="button" class="knop glass press" data-annuleer>Annuleren</button><button class="knop glass tint press">Bewaren</button></div>
    </form>`,
    'Meten'
  );
  const form = blad.querySelector('form');
  form.querySelector(`[name=${focusVeld}]`).focus();
  blad.querySelector('[data-annuleer]').onclick = sluit;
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
    if (Object.keys(rec).length === 1) return meld('Vul minstens één waarde in.');
    try {
      await ctx.opslag.meting(rec);
      sluit();
      ctx.toast('Bewaard');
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

function loopBlad(ctx, iso, gepland) {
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
      await ctx.opslag.loop(rec);
      sluit();
      ctx.toast(`${nl(rec.km, 2)}\u00A0km bewaard`);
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
  if (P.isTraining(item)) {
    const t = state.data.trainingen[item];
    const lijst = P.oefeningenVoor(state.data, item, state.modus, opt);
    const sets = lijst.reduce((n, o) => n + o.sets, 0);
    const rijen = lijst
      .map((o) => {
        const ex = state.data.ex[o.id];
        const v = P.voorstel(ex, o, state.logboek[o.id]);
        const eenheid = P.inSeconden(ex) ? ' s' : '';
        const gewicht = ex.lichaamsgewicht ? '' : `<b>${P.kg(v.kg)}</b>`;
        return `<li><span>${esc(ex.naam)}</span><span>${o.sets} × ${P.bereik(o)}${eenheid}${gewicht}</span></li>`;
      })
      .join('');
    titel = `<h1 class="d rise" style="animation-delay:.06s">Kracht <em>${item}</em></h1>
      <p class="rise" style="animation-delay:.12s">${esc(t.focus)} · ${lijst.length} oefeningen · ${sets} sets · ± 45 min</p>
      ${gedaan ? `<span class="chip rise">${icon('check')}Gedaan</span>` : ''}${state.finishers.has(iso) ? ` <span class="chip rise">${icon('check')}Finisher</span>` : ''}
      <ol class="lijst rise" style="animation-delay:.18s">${rijen}</ol>`;
    const bezig = state.actief && state.actief.letter === item && state.actief.datum === iso;
    start = `<button class="start glass tint press" data-act="start">${bezig ? 'Ga verder met' : gedaan ? 'Nog eens' : 'Start'} Kracht ${item}<span class="circle">${icon('play')}</span></button>`;
    // Na A of C: de finisher, als die nog niet gedaan is.
    if (gedaan && !bezig && P.heeftFinisher(item) && !state.finishers.has(iso)) {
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
      <p class="uitleg rise" style="animation-delay:.12s">Herstel is ook training. Mik op 8.000 tot 10.000 stappen. Wandelen of fietsen met het gezin telt mee.</p>`;
    ctx.ghost('R');
  }
  // Een finisher of training die nog loopt: altijd terug te vinden.
  if (state.finisher?.start) {
    start = `<button class="start glass tint press" data-act="verder-fin">Ga verder met finisher<span class="circle">${icon('play')}</span></button>`;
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
          <p>Acht weken zitten erop. Begin een nieuw blok met dezelfde oefeningen, of wissel voor de afwisseling naar de alternatieven.</p>
          <div class="blad-knoppen"><button class="knop glass press" data-blok="zelfde">Zelfde oefeningen</button><button class="knop glass tint press" data-blok="alt">Alternatieven</button></div>
        </section>`
      : '';

  // Gewicht, stappen en meldingen
  const gem = P.gemiddeldGewicht(state.lichaam, ma);
  const gisterIso = P.isoDatum(P.plusDagen(nu, -1));
  const vandaagIso = P.isoDatum(nu);
  const stapRec = state.lichaam.find((r) => r.datum === vandaagIso && r.stappen != null) || state.lichaam.find((r) => r.datum === gisterIso && r.stappen != null);
  const stapWanneer = stapRec ? (stapRec.datum === vandaagIso ? 'vandaag' : 'gisteren') : 'vandaag';
  // Eiwit vandaag, met een link naar Eten.
  const { E } = ctx;
  const ew = E.laatsteGewicht(state.lichaam);
  const eDoel = ew && E.eiwitDoel(ew.kg, state.eten.eiwitfactor);
  const eNu = E.eiwitOpDag(state.eetlog, vandaagIso);
  const eiwitStat = `<a class="stat breed press" href="#eten"><small>Eiwit vandaag</small><b class="d">${nl(eNu)} <small>${eDoel ? `van ${eDoel} g` : 'g'}</small></b>${
    eDoel ? `<span class="balk${eNu >= eDoel ? ' vol' : ''}" aria-hidden="true"><i style="--deel:${Math.min(1, eNu / eDoel)}"></i></span>` : '<i>vul je gewicht in voor een doel</i>'
  }</a>`;
  // Herinneringen: wat staat er open? Alleen op de dag van vandaag.
  const open = sel === vi ? P.openstaand({ nu, week: state.week, lichaam: state.lichaam, looplog: state.looplog, sinds: state.sinds }) : [];
  const openLijst = open.length
    ? `<section class="open rise" style="animation-delay:.2s" aria-label="Nog te doen"><h2>Nog te doen</h2><ul>${open
        .map(
          (o, i) => `<li><button class="open-rij press" data-open="${i}"><span class="wat"><b>${esc(o.tekst)}</b><small>${esc(o.sub)}</small></span>${icon('verder')}</button></li>`
        )
        .join('')}</ul></section>`
    : '';
  const meldingen = [P.tempoMelding(state.lichaam, ma), P.tailleStilstand(P.tailleReeks(state.lichaam))].filter(Boolean);

  const weekIso = state.week.map((_, i) => P.isoDatum(P.plusDagen(ma, i)));
  const krachtGedaan = state.week.filter((x, i) => P.isTraining(x) && state.gedaan.has(weekIso[i])).length;
  const finGedaan = weekIso.filter((d) => state.finishers.has(d)).length;
  const lopenGepland = state.week.filter(P.isLoop).length;
  const lopenGedaan = weekIso.filter((d) => P.loopVan(state.looplog, d)).length;
  const weektal = `<p class="weektal"><b>${krachtGedaan} van ${state.modus}</b> krachttrainingen · <b>${lopenGedaan} van ${lopenGepland}</b> ${lopenGepland === 1 ? 'loop' : 'lopen'}${
    finGedaan ? ` · <b>${finGedaan}</b> ${finGedaan === 1 ? 'finisher' : 'finishers'}` : ''
  }</p>`;

  const dagen = state.week
    .map((x, i) => {
      const [groot, klein] = kortLabel(x);
      const d = P.plusDagen(ma, i);
      const klaar = state.gedaan.has(P.isoDatum(d)) || (P.isLoop(x) && !!P.loopVan(state.looplog, P.isoDatum(d)));
      const fin = state.finishers.has(P.isoDatum(d));
      const let_op = waarsch.some((w) => w.dag === i);
      const cls = ['dag', 'press', i === vi ? 'nu' : '', x === 'rust' ? 'rust' : ''].join(' ');
      return `<button class="${cls}" data-dag="${i}" aria-pressed="${i === sel}" aria-label="${P.DAGNAMEN[i]} ${d.getDate()}: ${P.label(x)}${klaar ? ', gedaan' : ''}${fin ? ', met finisher' : ''}">
        <small>${P.DAGEN[i]} ${d.getDate()}</small><b class="d">${groot}</b><i>${i === vi ? 'vandaag' : klein}</i>
        ${klaar ? `<span class="vink">${icon('check')}</span>` : let_op ? '<span class="let-op"></span>' : ''}${fin ? '<span class="fin-stip" aria-hidden="true"></span>' : ''}
      </button>`;
    })
    .join('');

  el.innerHTML = `<section class="scherm"><div class="wrap">
    <div class="bar rise"><span>${dagWoord} · ${datumTekst} · ${blok}</span>
      <a class="circle glass press" href="#instellingen" aria-label="Instellingen en backup">${icon('instel')}</a></div>
    ${nieuwBlok}
    <div class="titel">${titel}</div>
    ${lichtTekst}

    ${openLijst}
    ${tailleKaart(ctx, ma)}
    ${meldingen.map((m) => `<p class="let">${icon('let')}${esc(m)}</p>`).join('')}
    <div class="stats rise" style="animation-delay:.3s">
      <button class="stat press" data-act="meten"><small>Gewicht, weekgemiddelde</small><b class="d">${gem ? nl(gem.kg) : '–'} <small>kg</small></b><i>${gem ? `${gem.aantal} van 3 metingen` : 'mik op 3 per week'}</i></button>
      <button class="stat press" data-act="meten"><small>Stappen ${stapWanneer}</small><b class="d">${stapRec ? stapRec.stappen.toLocaleString('nl-NL') : '–'}</b><i>doel 8.000 tot 10.000</i></button>
      ${eiwitStat}
    </div>

    <div class="kop"><h2 class="d">Deze week</h2>
      <div class="seg glass" role="group" aria-label="Krachttrainingen per week">
        <button class="press" data-modus="2" aria-pressed="${state.modus === 2}">2×</button>
        <button class="press" data-modus="3" aria-pressed="${state.modus === 3}">3×</button>
      </div>
    </div>
    ${weektal}
    <nav class="week" aria-label="Kies een dag">${dagen}</nav>
    ${waarsch.map((w) => `<p class="let">${icon('let')}${esc(w.tekst)}</p>`).join('')}
  </div></section>${zweef('vandaag', start)}`;

  // Taille telt af van de startwaarde naar nu (alleen bij binnenkomst).
  const tel = el.querySelector('[data-tel]');
  if (tel && !el.classList.contains('zelfde') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const van = +tel.dataset.van, naar = +tel.dataset.tel, t0 = performance.now() + 300;
    const stap = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 1400));
      tel.textContent = nl(van + (naar - van) * (1 - Math.pow(1 - p, 4)));
      if (p < 1 && tel.isConnected) requestAnimationFrame(stap);
    };
    requestAnimationFrame(stap);
  }

  const strip = el.querySelector('.week');
  strip.scrollLeft = weekScroll;
  if (!weekScroll) {
    const k = strip.children[Math.max(0, sel - 1)];
    if (k) strip.scrollLeft = k.offsetLeft - 18;
  }

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.dag) {
      weekScroll = strip.scrollLeft;
      state.gekozen = +b.dataset.dag;
      ctx.render();
    } else if (b.dataset.modus) {
      const m = +b.dataset.modus;
      if (m === state.modus) return;
      weekScroll = strip.scrollLeft;
      try {
        await ctx.opslag.modus(m);
        ctx.toast(`Week ingedeeld voor ${m} krachttrainingen`);
      } catch (err) {
        ctx.fout(err);
      }
      ctx.render();
    } else if (b.dataset.open) {
      const o = open[+b.dataset.open];
      if (o.soort === 'loop') loopBlad(ctx, o.datum, o.plan);
      else meetBlad(ctx, o.soort === 'stappen' ? o.datum : undefined, o.soort);
    } else if (b.dataset.act === 'loop') {
      loopBlad(ctx, iso, item);
    } else if (b.dataset.act === 'meten') {
      meetBlad(ctx);
    } else if (b.dataset.blok) {
      try {
        await ctx.opslag.nieuwBlok(b.dataset.blok === 'alt');
        ctx.toast(b.dataset.blok === 'alt' ? 'Nieuw blok met de alternatieven' : 'Nieuw blok gestart');
      } catch (err) {
        ctx.fout(err);
      }
      ctx.render();
    } else if (b.dataset.act === 'finisher') {
      state.finisher = { letter: item, gepland: iso, variant: P.FINISHER.oefeningen[0], start: 0 };
      ctx.opslag.finisher().catch(ctx.fout);
      weekScroll = 0;
      ctx.go('finisher');
    } else if (b.dataset.act === 'verder-fin') {
      ctx.go('finisher');
    } else if (b.dataset.act === 'verder') {
      ctx.go('training');
    } else if (b.dataset.act === 'start') {
      if (!(state.actief && state.actief.letter === item && state.actief.datum === iso)) {
        state.actief = nieuweTraining(ctx, item, iso);
        ctx.opslag.actief();
      }
      weekScroll = 0;
      ctx.go('training');
    }
  };
}
