// Zwevende glazen menubalk onderin, met optioneel een startknop erboven.
import { icon } from './icons.js';

const tabs = [
  ['vandaag', 'Vandaag', 'vandaag'],
  ['week', 'Week', 'week'],
  ['eten', 'Eten', 'eten'],
  ['voortgang', 'Voortgang', 'trend'],
];

export function zweef(actief, start = '') {
  return `<div class="zweef"><div class="wrap">
    ${start}
    <nav class="tabs glass" aria-label="Hoofdmenu">
      ${tabs
        .map(
          ([id, tekst, ic]) =>
            `<a href="#${id}" class="press"${id === actief ? ' aria-current="page"' : ''}>${icon(ic)}${tekst}</a>`
        )
        .join('')}
    </nav>
  </div></div>`;
}
