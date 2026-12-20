// Schermen die in een latere fase komen.
import { zweef } from './nav.js';

const teksten = {
  voortgang: ['Voortgang', 'Komt in fase 3: grafieken van je taille en gewicht, je beste set per oefening en je trainingsreeks.'],
};

export const binnenkort = (naam) => (el, ctx) => {
  const [titel, tekst] = teksten[naam];
  ctx.ghost(titel[0]);
  el.innerHTML = `<section class="scherm later"><div class="wrap">
    <h1 class="d rise">${titel}</h1>
    <p class="rise" style="animation-delay:.08s">${tekst}</p>
  </div></section>${zweef(naam)}`;
};
