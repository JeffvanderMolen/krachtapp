// Scherm Instellingen: blok, startgewichten, eigen filmpjes en de backup.
import { icon, esc } from './icons.js';
import { openBlad, vraag } from './blad.js';

const nl = (n) => String(n).replace('.', ',');

export function instellingen(el, ctx) {
  const { state, P, DB } = ctx;
  const opt = ctx.opties();
  const blokDatum = (() => {
    const [j, m, d] = state.blokstart.split('-').map(Number);
    return new Date(j, m - 1, d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' });
  })();
  const g = state.gewichten;
  const trainingen = new Set(state.log.map((r) => r.datum + r.training)).size;
  ctx.ghost('');

  const gebruikt = new Set();
  Object.values(state.data.trainingen).forEach((t) => t.oefeningen.forEach((o) => gebruikt.add(o.id)));
  const oefeningen = [...state.data.oefeningen].sort((a, b) => (gebruikt.has(b.id) - gebruikt.has(a.id)) || a.naam.localeCompare(b.naam, 'nl'));

  el.innerHTML = `<section class="scherm instel"><div class="wrap">
    <div class="bar"><a class="circle glass press" href="#vandaag" aria-label="Terug naar Vandaag">${icon('terug')}</a></div>
    <h1 class="d rise">Instellingen</h1>

    <section class="kaart rise" style="animation-delay:.05s">
      <h2 class="d">Blok</h2>
      <p>Week ${Math.min(opt.blokWeek, P.BLOKWEKEN)} van ${P.BLOKWEKEN}, gestart op ${blokDatum}. Week ${P.LICHTE_WEEK} is een lichte week met een derde minder sets.${state.alternatieven ? ' Dit blok gebruik je de alternatieven.' : ''}</p>
      <div class="blad-knoppen"><button class="knop glass press" data-blok="zelfde">Nieuw blok</button><button class="knop glass press" data-blok="alt">Nieuw blok met alternatieven</button></div>
    </section>

    <section class="kaart rise" style="animation-delay:.1s">
      <h2 class="d">Startgewichten</h2>
      <p>Voor een oefening die je nog nooit deed. De stang begint altijd leeg op 20 kg en gaat per keer 2,5 kg omhoog.</p>
      <form class="gewichten" novalidate>
        <label class="veld"><span>Dumbbells, eerste keer</span><span class="invoer"><input name="dumbbell" inputmode="decimal" value="${nl(g.dumbbell)}"><em>kg</em></span></label>
        <label class="veld"><span>Machine of kabel, eerste keer</span><span class="invoer"><input name="machine" inputmode="decimal" value="${nl(g.machine)}"><em>kg</em></span></label>
        <label class="veld"><span>Eén stap op de machine</span><span class="invoer"><input name="machinestap" inputmode="decimal" value="${nl(g.machinestap)}"><em>kg</em></span></label>
        <p class="fout" role="alert" hidden></p>
      </form>
    </section>

    <section class="kaart rise" style="animation-delay:.15s">
      <h2 class="d">Backup</h2>
      <p>Bewaar af en toe een backup in Bestanden of iCloud. Daarmee zet je alles terug op een nieuwe telefoon of na het wissen van de app.</p>
      <p class="klein" id="laatste"></p>
      <div class="blad-knoppen"><button class="knop glass tint press" data-act="export">${icon('bewaar')}Backup maken</button><button class="knop glass press" data-act="import">${icon('terugzet')}Terugzetten</button></div>
      <input type="file" id="bestand" accept="application/json,.json" hidden>
      <p class="klein">${trainingen} trainingen en ${state.lichaam.length} meetdagen bewaard op dit toestel.</p>
    </section>

    <section class="kaart rise" style="animation-delay:.25s">
      <h2 class="d">App</h2>
      <p class="klein" id="versie">Versie wordt opgehaald…</p>
    </section>

    <section class="kaart rise" style="animation-delay:.2s">
      <h2 class="d">Filmpjes</h2>
      <p>Zet per oefening je eigen vaste filmpje. Zonder eigen filmpje zoekt de app op YouTube.</p>
      <ul class="films">${oefeningen
        .map(
          (x) => `<li><button class="film-rij press" data-film="${x.id}"><span>${esc(x.naam)}</span><em>${state.videos[x.id] ? 'eigen filmpje' : 'zoekt op YouTube'}</em></button></li>`
        )
        .join('')}</ul>
    </section>
  </div></section>`;

  DB.instelling('laatsteBackup', '').then((d) => {
    const p = el.querySelector('#laatste');
    if (p) p.textContent = d ? `Laatste backup: ${new Date(d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Je hebt nog geen backup gemaakt.';
  });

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
      await DB.zetInstelling('laatsteBackup', new Date().toISOString());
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
    else if (b.dataset.film) filmBlad(b.dataset.film);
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
