// De intake als gesprek: één vraag per keer, met grote knoppen. De check-in en het nalopen van een
// overgezet profiel gebruiken dezelfde vragen. De vragen zelf staan in js/profiel.js.
import { icon, esc } from './icons.js';

const kopie = (x) => JSON.parse(JSON.stringify(x));

/* ---------- één vraag ---------- */

export function vraagHtml(ctx, q, p) {
  const { P, R } = ctx;
  const noot = q.noot?.(p);
  let inhoud = '';
  if (q.soort === 'info') inhoud = `<div class="i-noot let-op">${icon('schild')}<span>${esc(q.tekst)}</span></div>`;
  if (q.soort === 'meer' || q.soort === 'een') {
    const v = [].concat(R.lees(q, p) ?? []).map(String);
    inhoud = `<div class="opties" role="group" aria-label="${esc(q.vraag)}">${q.opties
      .map(([id, t, s]) => `<button class="optie press" data-kies="${id}" aria-pressed="${v.includes(String(id))}"><span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span>${icon('check')}</button>`)
      .join('')}</div>`;
  }
  if (q.soort === 'dagen') {
    inhoud = `<div class="dagkeuze">${P.DAGEN.map((d, i) => `<button class="press" data-dag="${i}" aria-pressed="${p.dagen.includes(i)}" aria-label="${P.DAGNAMEN[i]}">${d}</button>`).join('')}</div>`;
  }
  if (q.soort === 'volgorde') {
    inhoud = `<ol class="volg">${p.doelen
      .map((d, i) => {
        const naam = R.DOEL[d][0];
        return `<li data-id="${d}"><div class="pak" aria-hidden="true">${icon('grip')}</div><span>${esc(naam)}${i ? '' : '<small>Weegt het zwaarst</small>'}</span>
          <button class="pijl press" data-op="${i}" aria-label="${esc(naam)} omhoog"${i ? '' : ' disabled'}>${icon('omhoog')}</button>
          <button class="pijl neer press" data-neer="${i}" aria-label="${esc(naam)} omlaag"${i < p.doelen.length - 1 ? '' : ' disabled'}>${icon('omhoog')}</button></li>`;
      })
      .join('')}</ol>`;
  }
  if (q.soort === 'week') {
    inhoud = [...p.dagen]
      .sort((a, b) => a - b)
      .map((d) => {
        const plek = p.plekken.length > 1
          ? `<div class="seg" role="group" aria-label="Plek op ${P.DAGNAMEN[d]}">${Object.keys(R.PLEK).filter((k) => p.plekken.includes(k)).map((k) => `<button data-plek="${d}|${k}" aria-pressed="${p.perDag[d].plek === k}">${R.PLEK[k][0]}</button>`).join('')}</div>`
          : '';
        return `<div class="dagrij"><h3>${P.DAGNAMEN[d]}</h3>${plek}
          <div class="seg" role="group" aria-label="Minuten op ${P.DAGNAMEN[d]}">${R.MINUTEN.map((m) => `<button data-min="${d}|${m}" aria-pressed="${p.perDag[d].min === m}" aria-label="${m} minuten">${m}</button>`).join('')}</div></div>`;
      })
      .join('');
  }
  if (q.soort === 'tel') {
    inhoud = `<div class="tel"><button class="press" data-tel="-1" aria-label="Eén minder">${icon('min')}</button><output class="d">${p.personen}</output><button class="press" data-tel="1" aria-label="Eén meer">${icon('plus')}</button></div>`;
  }
  return `<h2 class="d" tabindex="-1">${esc(q.vraag)}</h2>${q.uitleg ? `<p class="uitleg-v">${esc(q.uitleg)}</p>` : ''}${inhoud}${noot ? `<div class="i-noot" role="status">${icon('let')}<span>${esc(noot)}</span></div>` : ''}`;
}

// Bedient een vraag. opnieuw(sel): tekenen en de aandacht terug op de knop. verder(): bij één antwoord meteen door.
export function bedien(ctx, el, q, p, opnieuw, verder) {
  const { R } = ctx;
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || !el.contains(b)) return;
    const t = b.dataset;
    let sel = '';
    if (t.kies !== undefined) {
      sel = `[data-kies="${t.kies}"]`;
      if (q.soort === 'een') {
        R.zet(q, p, q.getal ? +t.kies : t.kies);
        opnieuw(sel);
        verder?.();
        return;
      }
      let v = [...(R.lees(q, p) || [])];
      if (v.includes(t.kies)) v = v.filter((x) => x !== t.kies);
      else v = t.kies === 'geen' ? ['geen'] : [...R.zonderGeen(v), t.kies];
      R.zet(q, p, v);
    } else if (t.dag !== undefined) {
      const d = +t.dag;
      p.dagen = p.dagen.includes(d) ? p.dagen.filter((x) => x !== d) : [...p.dagen, d];
      sel = `[data-dag="${d}"]`;
    } else if (t.plek) {
      const [d, k] = t.plek.split('|');
      p.perDag[d].plek = k;
      sel = `[data-plek="${t.plek}"]`;
    } else if (t.min) {
      const [d, m] = t.min.split('|');
      p.perDag[d].min = +m;
      sel = `[data-min="${t.min}"]`;
    } else if (t.tel) {
      p.personen = Math.min(8, Math.max(1, p.personen + +t.tel));
      sel = `[data-tel="${t.tel}"]`;
    } else if (t.op !== undefined || t.neer !== undefined) {
      const van = +(t.op ?? t.neer);
      const naar = van + (t.op !== undefined ? -1 : 1);
      [p.doelen[van], p.doelen[naar]] = [p.doelen[naar], p.doelen[van]];
      sel = t.op !== undefined ? `[data-op="${naar}"]` : `[data-neer="${naar}"]`;
    } else return;
    opnieuw(sel);
  };
  // Doelen slepen aan het greepje.
  el.onpointerdown = (e) => {
    const pak = e.target.closest('.pak');
    if (!pak) return;
    e.preventDefault();
    const li = pak.parentElement;
    const ol = li.parentElement;
    let y0 = e.clientY;
    li.classList.add('sleept');
    try { pak.setPointerCapture(e.pointerId); } catch { /* niet elke browser kent deze pointer */ }
    pak.onpointermove = (m) => {
      const stap = li.offsetHeight + 8;
      const dy = m.clientY - y0;
      if (dy > stap / 2 && li.nextElementSibling) { li.nextElementSibling.after(li); y0 += stap; }
      else if (dy < -stap / 2 && li.previousElementSibling) { li.previousElementSibling.before(li); y0 -= stap; }
      li.style.transform = `translateY(${m.clientY - y0}px)`;
    };
    pak.onpointerup = pak.onpointercancel = () => {
      pak.onpointermove = pak.onpointerup = pak.onpointercancel = null;
      p.doelen = [...ol.children].map((x) => x.dataset.id);
      opnieuw();
    };
  };
}

/* ---------- schema tonen (samenvatting en profiel) ---------- */

export function weekHtml(ctx, p, s) {
  const { P, R, state } = ctx;
  const week = P.weekUitProfiel(p);
  return P.DAGEN.map((n, d) => {
    const t = s.dagen[d];
    if (!t) return `<div class="dagplan rustig"><span class="dn">${n}</span><span class="dw">${P.isLoop(week[d]) ? P.label(week[d]) : '<small>Rust</small>'}</span></div>`;
    return `<details class="dagplan"><summary><span class="dn">${n}</span><span class="dw">Kracht ${t.letter}<small>${R.PLEK[t.plek][0]}, ${t.duur} van ${t.min} min${t.finisher ? ', met finisher' : ''}</small></span>${icon('omhoog')}</summary>
      <ul>${t.lijst.map((o) => `<li><span>${esc(state.data.ex[o.id].naam)}</span><em>${esc(R.oefTekst(o, state.data.ex[o.id]))}</em></li>`).join('')}</ul></details>`;
  }).join('');
}

export function volumeHtml(ctx, s) {
  const { P, R } = ctx;
  const max = Math.max(12, ...Object.values(s.volume));
  return `<div class="volume">${P.SPIEREN.map((k) => {
    const v = s.volume[k];
    return `<span>${R.FOCUS[k]}</span><i><u style="width:${(v / max) * 100}%"></u></i><b${v < P.WEINIG_SETS ? ' class="weinig"' : ''}>${String(v).replace('.', ',')}</b>`;
  }).join('')}</div>`;
}

export const letOpHtml = (ctx, s) => ctx.R.letOp(s).map((t) => `<div class="i-noot let-op">${icon('let')}<span>${esc(t)}</span></div>`).join('');

/* ---------- gesprek ---------- */

// Begin een gesprek: 'intake', 'checkin' of 'nakijken'.
export function beginGesprek(ctx, soort) {
  const { state, R } = ctx;
  state.gesprek = { soort, nr: 0, klaar: false, p: state.intakeNodig ? R.leeg() : kopie(state.profiel) };
  ctx.go('intake');
}

export function intake(el, ctx) {
  const { state, P, R } = ctx;
  const G = (state.gesprek ||= { soort: 'intake', nr: 0, klaar: false, p: state.intakeNodig ? R.leeg() : kopie(state.profiel) });
  const p = G.p;
  const lijst = { intake: R.VRAGEN, checkin: R.CHECKIN, nakijken: R.NAKIJKEN }[G.soort];
  const actief = () => lijst.filter((q) => !q.als || q.als(p));
  const vandaag = P.isoDatum(new Date());

  // Eerste keer, en doelen, dagen en plek zijn bekend.
  const kanStandaard = (qs) => state.intakeNodig && G.soort === 'intake' && G.nr > qs.findIndex((q) => q.id === R.GENOEG);

  function teken(nieuw, sel) {
    R.maakHeel(p);
    const qs = actief();
    const q = qs[G.nr];
    const laatste = G.nr === qs.length - 1;
    ctx.ghost(String(G.nr + 1));
    const terug = G.nr || !state.intakeNodig ? `<button class="circle glass press" data-terug aria-label="Terug">${icon('terug')}</button>` : '';
    el.innerHTML = `<section class="in"><div class="wrap">
      <div class="bar">${terug}<div class="i-voort" role="progressbar" aria-label="Voortgang" aria-valuemin="0" aria-valuemax="${qs.length}" aria-valuenow="${G.nr + 1}"><i style="transform:scaleX(${(G.nr + 1) / qs.length})"></i></div><span>${G.nr + 1} van ${qs.length}</span></div>
      ${G.nr ? `<div class="eerder">${qs.slice(0, G.nr).map((x, i) => `<button data-naar="${i}" aria-label="${esc(x.vraag)} Jouw antwoord: ${esc(R.antwoord(x, p))}. Aanpassen"><small>${esc(x.vraag)}</small><b>${esc(R.antwoord(x, p))}</b></button>`).join('')}</div>` : ''}
      <div class="vraag${nieuw ? ' nieuw' : ''}">${vraagHtml(ctx, q, p)}</div>
      ${kanStandaard(qs) ? '<button class="knop vlak press" data-standaard>De rest invullen met standaard</button><p class="noot">De overige vragen staan daarna in je profiel.</p>' : ''}
      ${state.intakeNodig && !G.nr ? '<button class="knop vlak press" data-backup>Ik heb al een backup</button>' : ''}
    </div></section>
    <div class="zweef"><div class="wrap"><button class="knop glass tint press groot-knop" data-verder${R.beantwoord(q, p) ? '' : ' disabled'}>${q.knop || (laatste ? 'Bekijk het resultaat' : 'Verder')}</button></div></div>`;
    const v = el.querySelector('.vraag');
    if (nieuw) {
      // De vraag staat bovenaan, met het vorige antwoord er net boven.
      const vorige = el.querySelector('.eerder button:last-child');
      scrollTo(0, vorige ? vorige.getBoundingClientRect().top + scrollY - 16 : 0);
      v.querySelector('h2').focus({ preventScroll: true });
    } else if (sel) v.querySelector(sel)?.focus({ preventScroll: true });
    bedien(ctx, v, q, p, (s) => teken(false, s), () => {
      const nu = G.nr;
      setTimeout(() => G.nr === nu && verder(), 260);
    });
    el.querySelector('[data-verder]').onclick = verder;
    const t = el.querySelector('[data-terug]');
    if (t) t.onclick = () => {
      if (G.nr) { G.nr--; teken(true); } else { state.gesprek = null; ctx.go('profiel'); }
    };
    const st = el.querySelector('[data-standaard]');
    if (st) st.onclick = () => {
      R.restStandaard(p, vandaag);
      G.klaar = true;
      samenvatting();
    };
    const bk = el.querySelector('[data-backup]');
    if (bk) bk.onclick = () => { state.instelDeel = 'backup'; ctx.go('instellingen'); };
    el.querySelectorAll('[data-naar]').forEach((b) => { b.onclick = () => { G.nr = +b.dataset.naar; teken(true); }; });
  }

  let bezig = false;
  async function verder() {
    if (bezig || state.gesprek !== G || !el.querySelector('[data-verder]')) return;
    if (G.nr < actief().length - 1) {
      G.nr++;
      return teken(true);
    }
    R.maakHeel(p);
    if (state.intakeNodig) {
      G.klaar = true;
      return samenvatting();
    }
    // Er was al een profiel: laat op Profiel zien wat er verandert. Het gesprek zelf telt als gedaan.
    bezig = true;
    try {
      if (G.soort === 'checkin') {
        state.voorstel = R.naCheckin(p, vandaag);
        await ctx.opslag.profiel({ ...state.profiel, checkin: vandaag });
      } else {
        state.voorstel = { ...p, nakijken: false };
        if (state.profiel.nakijken) await ctx.opslag.profiel({ ...state.profiel, nakijken: false });
      }
    } catch (err) {
      bezig = false;
      state.voorstel = null;
      return ctx.fout(err);
    }
    state.gesprek = null;
    ctx.go('profiel');
  }

  // Alleen de eerste keer: de week die eruit komt, met de uitleg.
  function samenvatting() {
    const s = P.maakSchema(state.data, p);
    const kracht = Object.keys(s.dagen).length;
    const lopen = P.weekUitProfiel(p).filter(P.isLoop).length;
    ctx.ghost(String(kracht));
    el.innerHTML = `<section class="in"><div class="wrap">
      <div class="bar"><button class="circle glass press" data-terug aria-label="Terug naar de vragen">${icon('terug')}</button></div>
      <h1 class="d" tabindex="-1">Dit wordt je week</h1><p>${kracht} keer kracht${lopen ? ` en ${lopen} keer hardlopen` : ''}. Tik op een dag om de oefeningen te zien.${p.nakijken ? ' De rest is standaard ingevuld en pas je aan in je profiel.' : ''}</p>
      <section class="kaart p-deel">${weekHtml(ctx, p, s)}</section>${letOpHtml(ctx, s)}
      <section class="kaart p-deel"><h2 class="d">Waarom zo</h2>${waaromHtml(ctx, p, s)}</section>
      <section class="kaart p-deel"><h2 class="d">Sets per week</h2><p>Een spier die meehelpt telt voor een halve set.</p>${volumeHtml(ctx, s)}</section>
    </div></section>
    <div class="zweef"><div class="wrap"><button class="knop glass tint press groot-knop" data-ok>Gebruik dit schema</button></div></div>`;
    scrollTo(0, 0);
    el.querySelector('h1').focus({ preventScroll: true });
    el.querySelector('[data-terug]').onclick = () => { G.klaar = false; p.nakijken = false; teken(true); };
    el.querySelector('[data-ok]').onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        await ctx.opslag.profiel({ ...p, nakijken: !!p.nakijken, checkin: vandaag });
      } catch (err) {
        el.querySelector('[data-ok]').disabled = false;
        return ctx.fout(err);
      }
      state.gesprek = null;
      ctx.toast('Schema bewaard');
      // Meteen het slot aanbieden. Later kan ook: het staat in de startlijst op Home.
      if (state.slot === 'geen') state.slotTaak = 'instellen';
      ctx.go(state.slot === 'geen' ? 'slot' : 'home');
    };
  }

  if (G.klaar) samenvatting();
  else teken(true);
}

export const waaromHtml = (ctx, p, s) => `<ul class="waarom">${ctx.R.waarom(p, s).map(([a, b]) => `<li><b>${esc(a)}</b>${esc(b)}</li>`).join('')}</ul>`;
