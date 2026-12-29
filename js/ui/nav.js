// Zwevende glazen menubalk onderin, met optioneel een startknop erboven.
import { icon } from './icons.js';

// Vijf plekken; Vandaag staat in het midden, groter en in de accentkleur.
const tabs = [
  ['home', 'Home', 'huis'],
  ['week', 'Week', 'week'],
  ['vandaag', 'Vandaag', 'play'],
  ['eten', 'Eten', 'eten'],
  ['voortgang', 'Voortgang', 'trend'],
];

// Houd je je eten niet bij (zie Profiel), dan staat Eten niet in het menu.
let metEten = true;
export const toonEten = (aan) => { metEten = aan; };

export function zweef(actief, start = '') {
  return `<div class="zweef"><div class="wrap">
    ${start}
    <nav class="tabs glass vijf" aria-label="Hoofdmenu">
      ${tabs
        .filter(([id]) => id !== 'eten' || metEten)
        .map(
          ([id, tekst, ic]) =>
            `<a href="#${id}" class="press${id === 'vandaag' ? ' midden' : ''}"${id === actief ? ' aria-current="page"' : ''}>${icon(ic)}${tekst}</a>`
        )
        .join('')}
    </nav>
  </div></div>`;
}
