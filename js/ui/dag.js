// Een training bekijken zonder hem te starten: de oefeningenlijst en het blad van één dag, met "Vandaag doen".
// Gebruikt door Home, Week en Vandaag.
import { icon, esc } from './icons.js';
import { openBlad } from './blad.js';
import { loopBlad } from './vandaag.js';

// De oefeningen met sets, herhalingen en het voorgestelde gewicht.
export function oefeningRijen(ctx, T) {
  const { state, P } = ctx;
  const warm = warmingVoor(ctx, T).map((s) => state.data.ex[s.ex].naam);
  const eerst = `<li class="warm"><span>Warming-up<small>${esc(warm.join(', '))}</small></span><span>${warm.length} × 10 licht</span></li>`;
  return eerst + T.lijst
    .map((o) => {
      const ex = state.data.ex[o.id];
      const v = P.voorstel(ex, o, ctx.vorige(o.id, T.plek));
      const gewicht = ex.lichaamsgewicht ? '' : `<b>${P.kg(v.kg)}<small>\u00A0kg</small></b>`;
      return `<li><span>${esc(ex.naam)}</span><span>${o.sets} × ${P.bereik(o)}${P.inSeconden(ex) ? ' s' : ''}${gewicht}</span></li>`;
    })
    .join('');
}

// De lichte oefeningen waar deze training mee begint.
export function warmingVoor(ctx, T) {
  const { state, P } = ctx;
  return P.warmingUp(state.data, state.profiel, T.plek, T.lijst.map((o) => ({ id: o.id, kg: P.voorstel(state.data.ex[o.id], o, ctx.vorige(o.id, T.plek)).kg })));
}

// Minuten opwarmen: de warming-up en de opwarmsets bij de eerste stangoefening.
export function opwarmTijd(ctx, T) {
  const { state, P } = ctx;
  const o = T.lijst.find((x) => P.soortApparaat(state.data.ex[x.id]) === 'stang');
  const warm = warmingVoor(ctx, T);
  if (!o) return P.opwarmMinuten(warm);
  const ex = state.data.ex[o.id];
  return P.opwarmMinuten([...warm, ...P.opwarmsets(ex, P.voorstel(ex, o, ctx.vorige(o.id, T.plek)).kg)]);
}

export function trainingMeta(ctx, T) {
  const plek = ctx.state.profiel.plekken.length > 1 ? `${ctx.R.PLEK[T.plek][0]} · ` : '';
  return `${plek}${esc(T.focus)} · ±\u00A0${T.duur}\u00A0min${T.finisher ? ' met finisher' : ''}`;
}

// De eerstvolgende training na vandaag: deze week, of anders de eerste van volgende week.
// Geeft { dag, T, dezeWeek }.
export function volgendeTraining(ctx) {
  const { state, P } = ctx;
  const vi = P.dagIndex(new Date());
  const dag = state.week.findIndex((x, i) => i > vi && P.isTraining(x));
  if (dag >= 0) return { dag, T: ctx.schema().dagen[dag], dezeWeek: true };
  const opt = ctx.opties();
  const week = P.weekUitProfiel(state.profiel);
  const eerste = week.findIndex(P.isTraining);
  const licht = opt.blokWeek + 1 === P.LICHTE_WEEK;
  return { dag: eerste, T: P.maakSchema(state.data, state.profiel, week, { ...opt, licht }).dagen[eerste], dezeWeek: false };
}

// Wat gebeurt er als je deze dag naar vandaag haalt? De twee dagen ruilen.
function gevolg(ctx, dag, vi) {
  const { state, P } = ctx;
  const nu = state.week[vi];
  const uit = [];
  if (nu !== 'rust') {
    uit.push(dag < vi ? `${P.label(nu)} van vandaag vervalt dan deze week.` : `${P.label(nu)} van vandaag gaat naar ${P.DAGNAMEN[dag]}.`);
  }
  const w = P.verplaats(state.week, dag, vi);
  const getraind = (i) => i >= 0 && i < 7 && P.isTraining(w[i]) && (i > vi || state.gedaan.has(P.isoDatum(P.plusDagen(P.maandagVan(new Date()), i))));
  if (P.isTraining(w[vi]) && (getraind(vi - 1) || getraind(vi + 1))) uit.push('Je traint dan twee dagen op rij. Een rustdag ertussen is beter voor je herstel.');
  return uit;
}

export function dagBlad(ctx, dag) {
  const { state, P } = ctx;
  const nu = new Date();
  const vi = P.dagIndex(nu);
  const iso = P.isoDatum(P.plusDagen(P.maandagVan(nu), dag));
  const vandaagIso = P.isoDatum(nu);
  const x = state.week[dag];
  const T = ctx.schema().dagen[dag];
  const loop = P.loopVan(state.looplog, iso);
  const klaar = T ? state.gedaan.has(iso) : !!loop;
  // Vandaag al getraind of gelopen, of een training die nog loopt: dan valt er niets te ruilen.
  const vandaagKlaar = state.gedaan.has(vandaagIso) || (P.isLoop(state.week[vi]) && !!P.loopVan(state.looplog, vandaagIso));
  const rust = x === 'rust';
  const kan = dag !== vi && !rust && !klaar && !vandaagKlaar && !state.actief;
  const naam = P.DAGNAMEN[dag];
  const reden = dag === vi || rust || klaar ? '' : state.actief ? 'Rond eerst de training af die nog loopt.' : vandaagKlaar ? 'Vandaag heb je al getraind of gelopen.' : '';
  const { blad, sluit } = openBlad(
    ctx,
    `<h2 class="d">${P.label(x)}</h2>
     <p class="blad-tekst">${naam[0].toUpperCase()}${naam.slice(1)}${dag === vi ? ', vandaag' : ''}${klaar ? ', gedaan' : ''}. ${T ? trainingMeta(ctx, T) : rust ? 'Herstel is ook training. Wandelen of fietsen telt mee.' : x === 'run-lang' ? 'Je langste loop van de week, in een tempo waarin je nog kunt praten.' : 'Rustig tempo voor herstel en conditie.'}</p>
     <div class="rol">${T ? `<ol class="lijst">${oefeningRijen(ctx, T)}</ol>` : ''}
     ${(kan ? gevolg(ctx, dag, vi) : reden ? [reden] : []).map((t) => `<p class="let">${icon('let')}<span>${t}</span></p>`).join('')}</div>
     ${loop || (P.isLoop(x) && dag < vi) ? `<button class="knop vlak press" data-loop>${loop ? 'Loop aanpassen' : 'Loop invullen'}</button>` : ''}
     <div class="blad-knoppen"><button class="knop vlak press" data-sluit>Sluiten</button>${
       kan ? '<button class="knop glass tint press" data-doen>Vandaag doen</button>' : dag === vi ? '<button class="knop glass tint press" data-open>Naar vandaag</button>' : ''
     }</div>`,
    `${P.label(x)} op ${naam}`
  );
  blad.classList.add('dag-blad');
  blad.querySelector('[data-sluit]').onclick = sluit;
  blad.querySelector('[data-open]')?.addEventListener('click', () => { sluit(); ctx.go('vandaag'); });
  blad.querySelector('[data-loop]')?.addEventListener('click', () => loopBlad(ctx, iso, x));
  blad.querySelector('[data-doen]')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const was = state.week, wasAf = state.weekAf, wasKeuzes = state.weekKeuzes;
    state.week = P.verplaats(was, dag, vi);
    // De dag die voorbij is, is hiermee geregeld: niet nog eens doorschuiven.
    if (dag < vi) state.weekAf = [...new Set([...wasAf, dag])];
    state.weekKeuzes = [];
    try {
      await ctx.opslag.weekplan();
    } catch (err) {
      Object.assign(state, { week: was, weekAf: wasAf, weekKeuzes: wasKeuzes });
      sluit();
      return ctx.fout(err);
    }
    sluit();
    ctx.toast(`${P.label(x)} staat nu op vandaag`);
    ctx.go('vandaag');
  });
}
