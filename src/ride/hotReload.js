import { clamp } from '../core/math.js';
import { FINISH_INDEX } from './route.js';
import { FIRST_INDEX, placeOnRoute } from './state.js';

/**
 * When the page is reloaded with new code inside Claude, puts the carriage back where it was.
 */
export function keepPlaceOnReload(ride) {
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ i: ride.routeIndex, playing: ride.playing }));

  const restore = (snapshot) => {
    if (snapshot?.playing && Number.isFinite(snapshot.i)) {
      placeOnRoute(ride, clamp(snapshot.i, FIRST_INDEX, FINISH_INDEX - 20));
    }
  };
  if (hot?.ready) {
    hot.ready(restore);
  } else {
    restore(hot?.data);
  }
}
