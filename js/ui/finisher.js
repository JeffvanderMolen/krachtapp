// Finisher na een training: 4 rondes van 60 seconden werk en 30 seconden rust.
// De timer rekent vanaf de starttijd (tijdstempel), zodat hij klopt als de app even op de achtergrond was.
import { puntenTekst } from './vandaag.js';
import { icon, esc } from './icons.js';
import { vraag } from './blad.js';
import { leegHtml, koppel, zet, laatLeeglopen as leeglopen } from './leeg.js';

/* ---------- geluid: korte piepjes, zonder geluidsbestanden ---------- */

let ac = null;
function geluidAan() {
  if (!ac) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) ac = new C();
  }
  ac?.resume?.().catch(() => {});
}
function piep(freq, duur, wanneer = 0, vol = 0.3) {
  if (!ac || ac.state !== 'running') return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  const t = ac.currentTime + wanneer;
  o.type = 'triangle';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + duur + 0.05);
}
// Trillen kan alleen na een tik op het scherm (en niet op de iPhone; daar zie en hoor je de wissel).
const tril = (patroon) => {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(patroon);
};
const signaal = {
  werk: () => { piep(880, 0.16); piep(1320, 0.4, 0.18); tril([120, 60, 220]); },
  rust: () => { piep(520, 0.6); tril(300); },
  klaar: () => { piep(660, 0.18); piep(880, 0.18, 0.2); piep(1320, 0.6, 0.4); tril([100, 60, 100, 60, 300]); },
  tel: () => piep(700, 0.07, 0, 0.18),
};

/* ---------- scherm ---------- */

export function finisher(el, ctx) {
  const { state, P } = ctx;
  const F = state.finisher;
  const ex = (id) => state.data.ex[id];

  if (!F.start) return kiezen(el, ctx);

  // Scherm aan houden tijdens de finisher.
  let slot = null;
  const wakker = async () => {
    try { slot = await navigator.wakeLock?.request('screen'); } catch { slot = null; }
  };
  wakker();

  const e = ex(F.variant);
  el.innerHTML = `<section class="fin" id="fin" role="timer" aria-label="Finisher">
    <div class="lopen">${leegHtml(`
      <small data-v="wat"></small>
      <div class="d fase" data-v="fase"></div>
      <div class="d t" data-v="t"></div>
      <div class="rondes" aria-hidden="true">${'<i></i>'.repeat(P.FINISHER.rondes)}</div>
      <div class="knoppen"><button class="glass press" data-act="stop">Stoppen</button></div>`)}
    </div>
    <div class="wrap klaar-paneel">
      <h1 class="d">Klaar</h1>
      <p>${P.FINISHER.rondes} rondes ${esc(e.naam.toLowerCase())}. Vink af, dan telt hij mee in je week.</p>
      <button class="knop glass tint press groot" data-act="afvinken">${icon('check')}Afvinken</button>
      <button class="knop glass press" data-act="weg">Niet bewaren</button>
    </div>
  </section>`;
  ctx.ghost('F');

  const fin = el.querySelector('#fin');
  koppel(fin);
  let vorige = '';
  let vorigeTel = 0;

  function tik() {
    const f = P.finisherFase(F.start, Date.now());
    const sleutel = f.fase + f.ronde;
    if (sleutel !== vorige) {
      const vers = vorige !== '' && (f.fase === 'klaar' || f.duur - f.over < 1.5); // niet piepen bij terugkomen
      vorige = sleutel;
      fin.dataset.fase = f.fase;
      if (f.fase === 'klaar') {
        if (vers) signaal.klaar();
        slot?.release?.().catch(() => {});
        slot = null;
        el.querySelector('[data-act="afvinken"]').focus({ preventScroll: true });
        return;
      }
      zet(fin, 'fase', { klaarmaken: 'Klaar maken', werk: 'Werk', rust: 'Rust' }[f.fase]);
      zet(fin, 'wat', f.fase === 'klaarmaken' ? `${e.naam} · ${P.FINISHER.rondes} rondes` : `Ronde ${f.ronde} van ${P.FINISHER.rondes} · ${e.naam}`);
      fin.querySelectorAll('.rondes i').forEach((b, j) => {
        const i = j % P.FINISHER.rondes;
        b.className = i < f.ronde - 1 || (i === f.ronde - 1 && f.fase === 'rust') ? 'af' : i === f.ronde - 1 && f.fase === 'werk' ? 'nu' : '';
      });
      leeglopen(fin, f.over * 1000, f.duur * 1000, f.fase !== 'werk');
      if (vers) (f.fase === 'werk' ? signaal.werk : f.fase === 'rust' ? signaal.rust : () => {})();
    }
    if (f.fase === 'klaar') return;
    const sec = Math.ceil(f.over);
    zet(fin, 't', sec);
    if (sec <= 3 && sec !== vorigeTel) signaal.tel();
    vorigeTel = sec;
  }
  tik();
  const klok = setInterval(tik, 200);
  const opZicht = () => {
    if (document.hidden) return;
    vorige = vorige ? 'terug' : vorige; // fase opnieuw tekenen, zonder piep
    tik();
    if (!slot && fin.dataset.fase !== 'klaar') wakker();
  };
  document.addEventListener('visibilitychange', opZicht);

  el.onclick = async (ev) => {
    geluidAan(); // na herladen mag geluid pas na een tik
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'stop') {
      const ok = await vraag(ctx, 'Finisher stoppen?', 'Deze finisher wordt niet bewaard.', 'Stoppen', 'Doorgaan');
      if (ok) weg();
    } else if (b.dataset.act === 'afvinken') {
      try {
        const erbij = await ctx.opslag.finisherKlaar(F);
        ctx.toast(`Finisher afgevinkt${puntenTekst(ctx, erbij)}`);
        ctx.go('vandaag');
      } catch (err) {
        ctx.fout(err);
      }
    } else if (b.dataset.act === 'weg') {
      weg();
    }
  };

  function weg() {
    state.finisher = null;
    ctx.opslag.finisher().catch(ctx.fout);
    ctx.go('vandaag');
  }

  return () => {
    clearInterval(klok);
    document.removeEventListener('visibilitychange', opZicht);
    slot?.release?.().catch(() => {});
  };
}

/* ---------- kiezen tussen swings en walking lunges ---------- */

function kiezen(el, ctx) {
  const { state, P } = ctx;
  const F = state.finisher;
  const ex = (id) => state.data.ex[id];
  const { rondes, werk, rust } = P.FINISHER;
  ctx.ghost('F');
  el.innerHTML = `<section class="scherm fin-kies"><div class="wrap">
    <div class="bar"><button class="circle glass press" data-act="later" aria-label="Terug naar Vandaag">${icon('terug')}</button><span>Na Kracht ${F.letter}</span></div>
    <h1 class="d rise">Finisher</h1>
    <p class="rise" style="animation-delay:.06s">${rondes} rondes van ${werk} seconden werk en ${rust} seconden rust. Zes minuten, zo zwaar als je volhoudt.</p>
    <div class="keuzes rise" style="animation-delay:.12s" role="radiogroup" aria-label="Oefening">
      ${P.finisherKeuzes(state.data, state.profiel, F.plek || 'werk')
        .map((id) => {
          const e = ex(id);
          return `<button class="keuze press" role="radio" aria-checked="${id === F.variant}" data-variant="${id}">
            <b class="d">${esc(e.naam)}</b><span>${esc(e.tips[0])}</span></button>`;
        })
        .join('')}
    </div>
    <div class="links rise" style="animation-delay:.18s"><a class="glass press" id="film" href="${esc(P.videoLink(ex(F.variant)))}" target="_blank" rel="noopener">${icon('film')}Filmpje</a></div>
    <p class="klein">Bij elke wissel hoor je een piepje. Staat je iPhone op stil, dan zie je de wissel aan de kleur van het scherm.</p>
  </div></section>
  <div class="zweef"><div class="wrap">
    <button class="start glass tint press" data-act="start">Start finisher<span class="circle">${icon('play')}</span></button>
    <button class="knop glass press later" data-act="later">Vandaag niet</button>
  </div></div>`;

  el.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.variant) {
      F.variant = b.dataset.variant;
      el.querySelectorAll('[data-variant]').forEach((x) => x.setAttribute('aria-checked', x === b));
      el.querySelector('#film').href = P.videoLink(ex(F.variant));
      ctx.opslag.finisher().catch(ctx.fout);
    } else if (b.dataset.act === 'start') {
      geluidAan(); // geluid mag op de iPhone alleen starten na een tik
      F.start = Date.now();
      ctx.opslag.finisher().catch(ctx.fout);
      ctx.render();
    } else if (b.dataset.act === 'later') {
      state.finisher = null;
      ctx.opslag.finisher().catch(ctx.fout);
      ctx.go('vandaag');
    }
  };
}
