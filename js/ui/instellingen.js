// Instellingen van de app, per onderdeel te openen vanuit Profiel (state.instelDeel):
// blok en startgewichten, eten, herinnering, backup en versie, en eigen filmpjes.
import { icon, esc } from './icons.js';
import { openBlad, vraag } from './blad.js';
import { proef } from './proef.js';

const nl = (n) => String(n).replace('.', ',');

const TITEL = { blok: 'Blok en gewichten', eten: 'Eiwit en porties', herinnering: 'Herinnering', backup: 'Backup', filmpjes: 'Filmpjes', slot: 'Slot' };

export function instellingen(el, ctx) {
  const { state, P, E, DB } = ctx;
  const deel = TITEL[state.instelDeel] ? state.instelDeel : 'backup';
  const opt = ctx.opties();
  const blokDatum = (() => {
    const [j, m, d] = state.blokstart.split('-').map(Number);
    return new Date(j, m - 1, d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
  })();
  const g = state.gewichten;
  const et = state.eten;
  const trainingen = new Set(state.log.map((r) => r.datum + r.training)).size;
  ctx.ghost('');
  // Oefeningen die je bij stilstand hebt gewisseld. De sleutel kan een plek hebben: oefening@thuis.
  const wissels = Object.entries(opt.wissels).filter(([, naar]) => state.data.ex[naar]);
  const naamVan = (s) => state.data.ex[s.split('@')[0]]?.naam || s;

  const gebruikt = new Set();
  Object.values(state.data.trainingen).forEach((t) => t.oefeningen.forEach((o) => gebruikt.add(o.id)));
  const oefeningen = [...state.data.oefeningen].sort((a, b) => (gebruikt.has(b.id) - gebruikt.has(a.id)) || a.naam.localeCompare(b.naam, 'nl'));

  el.innerHTML = `<section class="scherm instel"><div class="wrap">
    <div class="bar"><a class="circle glass press" href="#profiel" aria-label="Terug">${icon('terug')}</a></div>
    <h1 class="d rise">${TITEL[deel]}</h1>

    <section class="kaart rise" style="animation-delay:.05s" data-deel="blok">
      <h2 class="d">Blok</h2>
      <p>Week ${Math.min(opt.blokWeek, P.BLOKWEKEN)} van ${P.BLOKWEKEN}, gestart op ${blokDatum}. Week ${P.LICHTE_WEEK} is een lichte week met een derde minder sets.${state.alternatieven ? ' Dit blok gebruik je de alternatieven.' : ''}</p>
      <div class="blad-knoppen"><button class="knop glass press" data-blok="zelfde">Nieuw blok</button><button class="knop glass press" data-blok="alt">Nieuw blok met alternatieven</button></div>
      ${wissels.length ? `<h3>Gewisseld tot het einde van dit blok</h3>${wissels.map(([s, naar]) => `<button class="film-rij" data-terugwissel="${esc(s)}"><span>${esc(state.data.ex[naar].naam)}<small>in plaats van ${esc(naamVan(s))}</small></span><em>Zet terug</em></button>`).join('')}` : ''}
    </section>

    <section class="kaart rise" style="animation-delay:.1s" data-deel="blok">
      <h2 class="d">Startgewichten</h2>
      <p>Voor een oefening die je nog nooit deed. De stang begint altijd leeg op 20 kg en gaat per keer 2,5 kg omhoog.</p>
      <form class="gewichten" novalidate>
        <label class="veld"><span>Dumbbells, eerste keer</span><span class="invoer"><input name="dumbbell" inputmode="decimal" value="${nl(g.dumbbell)}"><em>kg</em></span></label>
        <label class="veld"><span>Machine of kabel, eerste keer</span><span class="invoer"><input name="machine" inputmode="decimal" value="${nl(g.machine)}"><em>kg</em></span></label>
        <label class="veld"><span>Eén stap op de machine</span><span class="invoer"><input name="machinestap" inputmode="decimal" value="${nl(g.machinestap)}"><em>kg</em></span></label>
        <p class="fout" role="alert" hidden></p>
      </form>
    </section>

    <section class="kaart rise" style="animation-delay:.12s" data-deel="eten">
      <h2 class="d">Eten</h2>
      <p id="eiwitdoel"></p>
      <form class="eten" novalidate>
        <label class="veld"><span>Eiwit per kilo lichaamsgewicht</span><span class="invoer"><input name="eiwitfactor" inputmode="decimal" value="${nl(et.eiwitfactor)}"><em>g</em></span></label>
        <label class="veld"><span>Avondeten aanvullen onder</span><span class="invoer"><input name="aanvulGrens" inputmode="numeric" value="${et.aanvulGrens}"><em>g eiwit</em></span></label>
        <label class="veld"><span>Portie vanaf de derde persoon</span><span class="invoer"><input name="kindDeel" inputmode="decimal" value="${nl(et.kindDeel)}"><em>× volwassen</em></span></label>
        <h3>Richtporties avondeten, voor jou</h3>
        <p class="klein">Rauw of droog gewogen. Na de lange loop mag het dubbele aan aardappel, pasta of rijst.</p>
        <label class="veld"><span>Vlees, vis of kip</span><span class="invoer"><input name="eiwitbron" inputmode="numeric" value="${et.richt.eiwitbron}"><em>g</em></span></label>
        <label class="veld"><span>Groente</span><span class="invoer"><input name="groente" inputmode="numeric" value="${et.richt.groente}"><em>g</em></span></label>
        <label class="veld"><span>Aardappelen</span><span class="invoer"><input name="aardappel" inputmode="numeric" value="${et.richt.aardappel}"><em>g</em></span></label>
        <label class="veld"><span>Of pasta of rijst, droog</span><span class="invoer"><input name="droog" inputmode="numeric" value="${et.richt.droog}"><em>g</em></span></label>
        <label class="veld"><span>Olie of boter</span><span class="invoer"><input name="vet" inputmode="decimal" value="${nl(et.richt.vet)}"><em>el</em></span></label>
        <p class="fout" role="alert" hidden></p>
      </form>
      <p class="klein">${state.producten.length} producten met eiwitwaarden in de lijst.</p>
    </section>

    <section class="kaart rise" style="animation-delay:.14s" data-deel="herinnering">
      <h2 class="d">Herinnering</h2>
      <p>Zet de maandagmeting in de Agenda van je iPhone: elke maandag om 7:00 een melding om je taille te meten en je te wegen. De tijd pas je daarna aan in Agenda.</p>
      <a class="knop vlak press" href="data/maandag-meten.ics" target="_blank" rel="noopener">${icon('plus')}Zet in mijn agenda</a>
      <p class="klein">Wat er verder openstaat, zoals wegen, een loop of je stappen, zie je op Home onder Nog te doen.</p>
    </section>

    <section class="kaart rise" id="backup" style="animation-delay:.15s" data-deel="backup">
      <h2 class="d">Backup</h2>
      <p>Bewaar af en toe een backup in Bestanden of iCloud. Daarmee zet je alles terug op een nieuwe telefoon of na het wissen van de app.</p>
      <p class="klein" id="laatste"></p>
      <div class="blad-knoppen"><button class="knop glass tint press" data-act="export">${icon('bewaar')}Backup maken</button><button class="knop glass press" data-act="import">${icon('terugzet')}Terugzetten</button></div>
      <input type="file" id="bestand" accept="application/json,.json" hidden>
      <p class="klein">${trainingen} trainingen en ${state.lichaam.length} meetdagen bewaard op dit toestel.</p>
    </section>

    <section class="kaart rise" style="animation-delay:.25s" data-deel="backup">
      <h2 class="d">App</h2>
      <p class="klein" id="versie">Versie wordt opgehaald…</p>
    </section>

    <section class="kaart rise" data-deel="slot" id="proef"></section>

    <section class="kaart rise" style="animation-delay:.2s" data-deel="filmpjes">
      <h2 class="d">Filmpjes</h2>
      <p>Zet per oefening je eigen vaste filmpje. Zonder eigen filmpje zoekt de app op YouTube.</p>
      <ul class="films">${oefeningen
        .map(
          (x) => `<li><button class="film-rij press" data-film="${x.id}"><span>${esc(x.naam)}</span><em>${state.videos[x.id] ? 'eigen filmpje' : 'zoekt op YouTube'}</em></button></li>`
        )
        .join('')}</ul>
    </section>
  </div></section>`;

  el.querySelectorAll('[data-deel]').forEach((x) => { if (x.dataset.deel !== deel) x.hidden = true; });
  if (deel === 'slot') proef(el.querySelector('#proef'));

  DB.instelling('laatsteBackup', '').then((d) => {
    const p = el.querySelector('#laatste');
    if (!p) return;
    const dagen = d ? Math.floor((Date.now() - new Date(d).getTime()) / 86400000) : 0;
    const geleden = dagen === 0 ? 'vandaag' : dagen === 1 ? 'gisteren' : `${dagen} dagen geleden`;
    p.textContent = d
      ? `Laatste backup: ${new Date(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}, ${geleden}. Na een maand herinnert Home je eraan.`
      : 'Je hebt nog geen backup gemaakt. Na een maand herinnert Home je eraan.';
  });
  // Vanaf de herinnering op Home: meteen naar de backup.
  if (state.naarBackup) {
    state.naarBackup = false;
    setTimeout(() => {
      el.querySelector('#backup')?.scrollIntoView({ block: 'center' });
      el.querySelector('[data-act="export"]')?.focus({ preventScroll: true });
    }, 50);
  }

  // Versie en offline-status, af te lezen uit de opslag van de service worker.
  (async () => {
    const p = el.querySelector('#versie');
    let tekst = 'Offline werken staat uit. Dat kan alleen via https of op deze computer.';
    if ('caches' in self && navigator.serviceWorker?.controller) {
      const k = (await caches.keys()).filter((x) => x.startsWith('krachtapp-v')).sort().pop();
      if (k) tekst = `Versie ${k.slice(11)}. Werkt ook zonder internet.`;
    }
    const blijvend = await navigator.storage?.persisted?.().catch(() => false);
    if (blijvend) tekst += ' Opslag is vastgezet, de browser ruimt hem niet op.';
    if (p) p.textContent = tekst;
  })();

  /* ---------- startgewichten: bewaren bij elke wijziging ---------- */
  const form = el.querySelector('.gewichten');
  form.onsubmit = (e) => e.preventDefault();
  form.onchange = async () => {
    const f = new FormData(form);
    const n = Object.fromEntries(['dumbbell', 'machine', 'machinestap'].map((k) => [k, P.getal(f.get(k))]));
    const foutEl = form.querySelector('.fout');
    const slecht = Object.entries(n).find(([k, v]) => v == null || v < (k === 'machinestap' ? 0.5 : 0) || v > 200);
    if (slecht) {
      foutEl.textContent = 'Vul een gewicht in kilo in, bijvoorbeeld 8 of 2,5.';
      foutEl.hidden = false;
      return;
    }
    foutEl.hidden = true;
    try {
      await ctx.opslag.gewichten(n);
      ctx.toast('Bewaard');
    } catch (err) {
      ctx.fout(err);
    }
  };

  /* ---------- eten: bewaren bij elke wijziging ---------- */
  const doelEl = el.querySelector('#eiwitdoel');
  function toonDoel(factor) {
    const w = E.laatsteGewicht(state.lichaam);
    const doel = w && E.eiwitDoel(w.kg, factor);
    doelEl.innerHTML = doel
      ? `Je eiwitdoel is <b>${doel} g</b> per dag: ${nl(w.kg)} kg, je laatst gemeten gewicht, maal ${nl(factor)} g.`
      : 'Vul bij Meten op Vandaag je gewicht in, dan rekent de app je eiwitdoel per dag uit.';
  }
  toonDoel(et.eiwitfactor);
  const etenForm = el.querySelector('.eten');
  etenForm.onsubmit = (e) => e.preventDefault();
  etenForm.onchange = async () => {
    const f = new FormData(etenForm);
    const n = Object.fromEntries(Object.keys(E.GRENZEN).map((k) => [k, P.getal(f.get(k))]));
    const foutEl = etenForm.querySelector('.fout');
    const slecht = Object.entries(n).find(([k, v]) => v == null || v < E.GRENZEN[k][0] || v > E.GRENZEN[k][1]);
    if (slecht) {
      const [k] = slecht;
      const [min, max] = E.GRENZEN[k];
      foutEl.textContent = `Vul bij ${etenForm.querySelector(`[name=${k}]`).closest('.veld').firstElementChild.textContent.toLowerCase()} een getal in tussen ${nl(min)} en ${nl(max)}.`;
      foutEl.hidden = false;
      return;
    }
    foutEl.hidden = true;
    const { eiwitfactor, aanvulGrens, kindDeel, ...richt } = n;
    try {
      await ctx.opslag.eten({ eiwitfactor, aanvulGrens, kindDeel, richt });
      toonDoel(eiwitfactor);
      ctx.toast('Bewaard');
    } catch (err) {
      ctx.fout(err);
    }
  };

  /* ---------- backup ---------- */
  async function maakBackup() {
    try {
      const b = await DB.exporteer();
      const naam = `krachtapp-backup-${P.isoDatum(new Date())}.json`;
      const bestand = new File([JSON.stringify(b, null, 1)], naam, { type: 'application/json' });
      if (navigator.canShare?.({ files: [bestand] })) {
        try {
          await navigator.share({ files: [bestand], title: 'Krachtapp backup' });
        } catch (e) {
          if (e.name === 'AbortError') return; // zelf geannuleerd
          throw e;
        }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(bestand);
        a.download = naam;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      state.laatsteBackup = new Date().toISOString();
      await DB.zetInstelling('laatsteBackup', state.laatsteBackup);
      // Nog een keer vragen om blijvende opslag, nu na een tik van Jeffrey zelf.
      DB.vraagBlijvendeOpslag();
      ctx.toast('Backup gemaakt');
      ctx.render();
    } catch (err) {
      console.error(err);
      ctx.toast('Backup maken lukte niet');
    }
  }

  const invoer = el.querySelector('#bestand');
  invoer.onchange = async () => {
    const f = invoer.files[0];
    invoer.value = '';
    if (!f) return;
    let b;
    try {
      b = DB.controleerBackup(JSON.parse(await f.text()));
    } catch (err) {
      ctx.toast(err instanceof SyntaxError ? 'Dit bestand is geen geldige backup' : err.message);
      return;
    }
    const n = (s) => (b.data[s] || []).length;
    const wanneer = b.gemaakt ? new Date(b.gemaakt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' }) : 'onbekende datum';
    const ok = await vraag(
      ctx,
      'Terugzetten?',
      `Backup van ${wanneer} met ${n('trainingslog')} oefeningregels en ${n('lichaam')} meetdagen. Alles wat nu op dit toestel staat, wordt vervangen.`,
      'Vervangen'
    );
    if (!ok) return;
    try {
      await DB.importeer(b);
      await ctx.herlaad();
      ctx.toast('Backup teruggezet');
      ctx.go('home');
    } catch (err) {
      console.error(err);
      ctx.toast('Terugzetten lukte niet. Er is niets veranderd.');
    }
  };

  /* ---------- filmpje per oefening ---------- */
  function filmBlad(id) {
    const x = state.data.ex[id];
    const { blad, sluit } = openBlad(
      ctx,
      `<form class="meet" novalidate>
        <h2 class="d">${esc(x.naam)}</h2>
        <label class="veld"><span>Link naar je filmpje</span>
          <span class="invoer"><input name="url" type="url" inputmode="url" autocomplete="off" value="${esc(state.videos[id] || '')}" placeholder="https://youtube.com/..."></span></label>
        <p class="klein">Laat leeg om op YouTube te zoeken naar "${esc(x.video)}".</p>
        <p class="fout" role="alert" hidden></p>
        <div class="blad-knoppen"><button type="button" class="knop glass press" data-annuleer>Annuleren</button><button class="knop glass tint press">Bewaren</button></div>
      </form>`,
      x.naam
    );
    const form = blad.querySelector('form');
    blad.querySelector('[data-annuleer]').onclick = sluit;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const url = String(new FormData(form).get('url')).trim();
      if (url && !/^https?:\/\/\S+$/i.test(url)) {
        const f = form.querySelector('.fout');
        f.textContent = 'Een link begint met https://';
        f.hidden = false;
        return;
      }
      try {
        await ctx.opslag.video(id, url);
        sluit();
        ctx.toast(url ? 'Filmpje bewaard' : 'Zoekt weer op YouTube');
        ctx.render();
      } catch (err) {
        ctx.fout(err);
      }
    };
  }

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'export') maakBackup();
    else if (b.dataset.act === 'import') invoer.click();
    else if (b.dataset.terugwissel) {
      await ctx.opslag.stilstand(b.dataset.terugwissel, { op: Date.now() }).catch(ctx.fout);
      ctx.toast('Teruggezet, vanaf je volgende training');
      ctx.render();
    } else if (b.dataset.film) filmBlad(b.dataset.film);
    else if (b.dataset.blok) {
      const alt = b.dataset.blok === 'alt';
      const ok = await vraag(
        ctx,
        'Nieuw blok?',
        `Je begint deze week opnieuw bij week 1${alt ? ', met de alternatieven van elke oefening' : ''}. Je logs blijven bewaard.`,
        'Start nieuw blok'
      );
      if (!ok) return;
      await ctx.opslag.nieuwBlok(alt).catch(ctx.fout);
      ctx.toast('Nieuw blok gestart');
      ctx.render();
    }
  };
}
