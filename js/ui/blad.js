// Een glazen blad dat van onder in beeld schuift (voor invullen en vragen).

// opSluit draait één keer als het blad dichtgaat, hoe dan ook.
export function openBlad(ctx, inhoud, label, opSluit) {
  ctx.laag.innerHTML = `<div class="blad-bg" data-dicht></div>
    <div class="blad" role="dialog" aria-modal="true" aria-label="${label}">${inhoud}</div>`;
  const blad = ctx.laag.querySelector('.blad');
  requestAnimationFrame(() => ctx.laag.querySelectorAll('.blad-bg,.blad').forEach((x) => x.classList.add('aan')));
  const sluit = () => {
    ctx.laag.querySelectorAll('.aan').forEach((x) => x.classList.remove('aan'));
    setTimeout(() => {
      if (ctx.laag.contains(blad)) ctx.laag.innerHTML = '';
    }, 350);
    removeEventListener('keydown', esc);
    opSluit?.();
    opSluit = null;
  };
  const esc = (e) => e.key === 'Escape' && sluit();
  addEventListener('keydown', esc);
  ctx.laag.querySelector('[data-dicht]').onclick = sluit;
  return { blad, sluit };
}

// Ja/nee-vraag. Geeft een belofte die true of false oplevert.
export function vraag(ctx, titel, tekst, ja, nee = 'Annuleren') {
  return new Promise((klaar) => {
    const { blad, sluit } = openBlad(
      ctx,
      `<h2 class="d">${titel}</h2><p class="blad-tekst">${tekst}</p>
       <div class="blad-knoppen"><button class="knop glass press" data-nee>${nee}</button><button class="knop glass tint press" data-ja>${ja}</button></div>`,
      titel
    );
    blad.querySelector('[data-ja]').focus();
    blad.onclick = (e) => {
      if (e.target.closest('[data-ja]')) { sluit(); klaar(true); }
      if (e.target.closest('[data-nee]')) { sluit(); klaar(false); }
    };
    ctx.laag.querySelector('[data-dicht]').addEventListener('click', () => klaar(false));
  });
}
