import { clamp } from '../core/math.js';
import { page } from './page.js';
import { STOPS } from './route.js';

const LAST_STOP = STOPS.length - 1;

/**
 * Adds a button for each stop at the foot of the page, and moves the dot above them as the ride goes on.
 */
export function createRouteMarker() {
  page.route.insertAdjacentHTML(
    'beforeend',
    STOPS.map(({ name }, i) => `<button id="stop${i}">${name}</button>`).join(''),
  );
  const stopButtons = STOPS.map((_, i) => document.getElementById(`stop${i}`));
  let currentStop = -1;

  function update(routeIndex) {
    let passed = 0;
    while (passed < LAST_STOP - 1 && routeIndex >= STOPS[passed + 1].routeIndex) {
      passed++;
    }
    const from = STOPS[passed].routeIndex;
    const to = STOPS[passed + 1].routeIndex;
    const progress = clamp((routeIndex - from) / (to - from), 0, 1);
    page.routeMarker.style.left = ((passed + progress) * 100) / LAST_STOP + '%';

    const stop = routeIndex >= STOPS[LAST_STOP].routeIndex ? LAST_STOP : passed;
    if (stop !== currentStop) {
      currentStop = stop;
      markCurrentStop();
    }
  }

  function markCurrentStop() {
    stopButtons.forEach((button, i) => {
      if (i === currentStop) {
        button.setAttribute('aria-current', 'step');
      } else {
        button.removeAttribute('aria-current');
      }
    });
  }

  return { stopButtons, update };
}
