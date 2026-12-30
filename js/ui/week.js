// Scherm Week: het weekplan, met verslepen naar een andere dag.
import { icon, esc } from './icons.js';
import { zweef } from './nav.js';
import { dagBlad } from './dag.js';

const sub = (x) =>
  ({ 'run-rustig': 'hardlopen, rustig tempo', 'run-lang': 'hardlopen, je langste van de week', rust: 'stappen telt mee' })[x] || '';

// Wijzigen staat achter een knop, zodat je niet per ongeluk dagen verschuift.
let bewerken = false;

export function week(el, ctx) {
  const { state, P } = ctx;
  const nu = new Date();
  const ma = P.maandagVan(nu);
  const zo = P.plusDagen(ma, 6);
  const vi = P.dagIndex(nu);
  const waarsch = P.waarschuwingen(state.week);
  const kracht = state.week.filter(P.isTraining).length;
  const fmt = (d) => d.toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
  ctx.ghost(String(P.weekNummer(nu)));

  const schema = ctx.schema();
  const rijen = state.week
    .map((x, i) => {
      const d = P.plusDagen(ma, i);
      const klaar = state.gedaan.has(P.isoDatum(d)) || (P.isLoop(x) && !!P.loopVan(state.looplog, P.isoDatum(d)));
      const deel = state.deels.get(P.isoDatum(d));
      const t = schema.dagen[i];
      const plek = t && state.profiel.plekken.length > 1 ? `${ctx.R.PLEK[P.dagInstelling(state.profiel, i).plek][0]} · ` : '';
      const onder = t ? plek + t.focus : sub(x);
      return `<li class="rij${i === vi ? ' nu' : ''}${x === 'rust' ? ' rust' : ''}" data-i="${i}">
        <span class="dg">${P.DAGEN[i]}<b>${d.getDate()}</b></span>
        <span class="wat">${P.label(x)}${klaar ? ' ' + icon('check') : ''}<small>${deel ? (deel.letter === x ? 'gedeeltelijk · ' : `Kracht ${deel.letter} gedeeltelijk`) : ''}${deel && deel.letter !== x ? '' : esc(onder)}${i === vi ? ' · vandaag' : ''}</small></span>
        ${!bewerken && x !== 'rust' ? `<button class="rij-open" data-dag="${i}" aria-label="${P.label(x)} op ${P.DAGNAMEN[i]} bekijken">${icon('verder')}</button>` : ''}
        ${bewerken ? `<button class="grip" data-i="${i}" aria-label="${P.label(x)} op ${P.DAGNAMEN[i]} verplaatsen. Gebruik pijl omhoog of omlaag.">${icon('grip')}</button>` : ''}
      </li>`;
    })
    .join('');

  el.innerHTML = `<section class="scherm"><div class="wrap">
    <div class="week-titel">
      <h1 class="d rise">Week ${P.weekNummer(nu)}</h1>
      <p class="rise" style="animation-delay:.06s">${fmt(ma)} tot ${fmt(zo)} · ${kracht} ${kracht === 1 ? 'krachttraining' : 'krachttrainingen'}</p>
    </div>
    <div class="kop" style="margin-top:18px">
      ${bewerken
        ? `<a class="knop glass press" href="#profiel">Vaste dagen</a>
          <button class="knop glass tint press" data-act="klaar">Klaar</button>`
        : `<span></span><button class="knop glass press" data-act="wijzig">Wijzig</button>`}
    </div>
    <ol class="rijen rise${bewerken ? ' bewerk' : ''}" style="animation-delay:.1s">${rijen}</ol>
    ${state.weekKeuzes.map((k) => `<p class="let">${icon('let')}${esc(P.keuzeTekst(k))}</p>`).join('')}
    ${waarsch.map((w) => `<p class="let">${icon('let')}${esc(w.tekst)}</p>`).join('')}
    ${bewerken
      ? `<p class="noot">Sleep een dag aan het greepje rechts naar een andere dag om ze te wisselen. Ook naar het weekend.${state.profiel.plekken.length > 1 ? ' De training past zich aan de plek van de nieuwe dag aan.' : ''} Dit geldt voor deze week. Je vaste dagen pas je aan in Profiel.</p>
         <button class="knop glass press" data-act="reset" style="margin-top:14px">Terug naar standaardindeling</button>`
      : ''}
  </div></section>${zweef('week')}`;

  const lijst = el.querySelector('.rijen');

  function zet(van, naar) {
    if (van === naar || naar < 0 || naar > 6) return;
    const plekVan = (d) => P.dagInstelling(state.profiel, d).plek;
    const anders = [[van, naar], [naar, van]].find(([a, b]) => P.isTraining(state.week[a]) && plekVan(a) !== plekVan(b));
    const letter = anders && state.week[anders[0]];
    state.week = P.verplaats(state.week, van, naar);
    ctx.opslag.weekplan().catch(ctx.fout);
    ctx.render();
    const r = el.querySelector(`.rij[data-i="${naar}"]`);
    r?.classList.add('landt');
    el.querySelector(`.grip[data-i="${naar}"]`)?.focus({ preventScroll: true });
    const w = P.waarschuwingen(state.week);
    if (anders) ctx.toast(`Kracht ${letter} past zich aan: ${ctx.R.PLEK[plekVan(anders[1])][0].toLowerCase()}`);
    else if (w.length) ctx.toast('Let op: lange loop na zware training');
  }

  // Slepen met vinger of muis, via het greepje.
  let sleep = null;
  lijst.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.grip');
    if (!g) return;
    e.preventDefault();
    const rij = g.closest('.rij');
    const alle = [...lijst.children];
    sleep = {
      van: +rij.dataset.i,
      naar: +rij.dataset.i,
      y0: e.clientY,
      rij,
      vakken: alle.map((r) => r.getBoundingClientRect()),
      alle,
      id: e.pointerId,
    };
    try { g.setPointerCapture(e.pointerId); } catch { /* niet elke browser kent deze pointer */ }
    rij.classList.add('sleept');
  });
  lijst.addEventListener('pointermove', (e) => {
    if (!sleep || e.pointerId !== sleep.id) return;
    const dy = e.clientY - sleep.y0;
    sleep.rij.style.transform = `translateY(${dy}px) scale(1.02)`;
    let doel = sleep.vakken.findIndex((v) => e.clientY >= v.top && e.clientY <= v.bottom);
    if (doel < 0) doel = e.clientY < sleep.vakken[0].top ? 0 : 6;
    if (doel !== sleep.naar) {
      sleep.alle[sleep.naar]?.classList.remove('doel');
      sleep.naar = doel;
      if (doel !== sleep.van) sleep.alle[doel].classList.add('doel');
    }
  });
  const stop = (e) => {
    if (!sleep || e.pointerId !== sleep.id) return;
    const { van, naar, rij } = sleep;
    sleep = null;
    rij.classList.remove('sleept');
    rij.style.transform = '';
    if (van !== naar) zet(van, naar);
    else lijst.querySelectorAll('.doel').forEach((r) => r.classList.remove('doel'));
  };
  lijst.addEventListener('pointerup', stop);
  lijst.addEventListener('pointercancel', stop);

  el.onkeydown = (e) => {
    const g = e.target.closest('.grip');
    if (!g) return;
    const i = +g.dataset.i;
    if (e.key === 'ArrowUp') { e.preventDefault(); zet(i, i - 1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); zet(i, i + 1); }
  };

  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.dag) return dagBlad(ctx, +b.dataset.dag);
    if (b.dataset.act === 'wijzig' || b.dataset.act === 'klaar') {
      bewerken = b.dataset.act === 'wijzig';
      ctx.render();
      return;
    }
    if (b.dataset.act === 'reset') {
      // Wat gedaan is blijft staan, een dag die voorbij is schuift door.
      ctx.opslag.weekOpnieuw().then(() => {
        ctx.toast('Standaardindeling terug');
        ctx.render();
      }, ctx.fout);
    }
  };

  return () => {
    if (!location.hash.startsWith('#week')) bewerken = false;
  };
}
