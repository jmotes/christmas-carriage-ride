import { Sound } from '../audio/Sound.js';
import { clamp } from '../core/math.js';
import { wrapAngle } from './angles.js';
import { VIEW_NAMES } from './cameras.js';
import { hideEndPanel, page } from './page.js';
import { FINISH_INDEX, ROUTE, STOPS } from './route.js';
import { lookAhead, placeOnRoute } from './state.js';

// To rejoin the tour without a jump, the horse must already be facing down the road
const MAX_ANGLE_TO_JOIN = 0.5; // radians
const ROOM_BEFORE_CABIN = 60; // route points

const FADE_TIME = 380; // milliseconds; the fade itself is in styles.css

const DRIVING_KEYS = {
  KeyW: 'faster',
  ArrowUp: 'faster',
  KeyS: 'slower',
  ArrowDown: 'slower',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

const PADS = [
  { pad: page.leftPad, control: 'left' },
  { pad: page.rightPad, control: 'right' },
  { pad: page.goPad, control: 'faster' },
  { pad: page.whoaPad, control: 'slower' },
];

/**
 * Connects buttons, keyboard, touch pads and dragging to the ride.
 */
export function connectControls(ride, stopButtons) {
  connectButtons(ride, stopButtons);
  connectKeyboard(ride);
  connectPads(ride);
  connectDragging(ride);
  releaseControlsOnBlur(ride);
  pauseSoundWhileHidden(ride);
}

function connectButtons(ride, stopButtons) {
  page.beginButton.onclick = () => beginRide(ride);
  page.roamButton.onclick = () => {
    leaveTour(ride);
    beginRide(ride);
  };
  page.onwardButton.onclick = () => {
    ride.ended = false;
    hideEndPanel();
    leaveTour(ride);
    page.onwardButton.blur();
  };
  page.againButton.onclick = () => travelTo(ride, STOPS[0].routeIndex, 1.2);
  page.stayButton.onclick = () => page.endPanel.classList.add('off');
  stopButtons.forEach((button, i) => {
    button.onclick = () => {
      button.blur();
      travelTo(ride, STOPS[i].routeIndex, 1.5);
    };
  });

  // Buttons give up focus after a click, so that Space shakes the bells instead of pressing them again
  page.pathButton.onclick = () => {
    switchPath(ride);
    page.pathButton.blur();
  };
  page.viewButton.onclick = () => {
    showNextView(ride);
    page.viewButton.blur();
  };
  page.soundButton.onclick = () => {
    toggleSound(ride);
    page.soundButton.blur();
  };

  for (const button of page.creditsButtons) {
    button.onclick = () => page.creditsDialog.showModal();
  }
  page.closeCreditsButton.onclick = () => page.creditsDialog.close();
}

function beginRide(ride) {
  ride.playing = true;
  page.startPanel.classList.add('off');
  page.tools.classList.remove('off');
  page.foot.classList.remove('off');
  page.pads.classList.add('play');
  page.beginButton.blur();
  page.roamButton.blur();
  ride.speed = Math.max(ride.speed, 1.2);
  if (!ride.sound) {
    startSound(ride);
  }
  ride.sound?.context.resume();
  ride.nextBellTime = ride.time + 3;
}

function startSound(ride) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (AudioContext) {
    ride.sound = new Sound(new AudioContext());
    ride.sound.setMuted(!ride.soundOn);
    ride.sound.choir.playNext();
  }
}

/**
 * Fades out, moves the carriage to another point of the route, and fades back in.
 */
function travelTo(ride, routeIndex, speed, onArrival) {
  page.fade.style.opacity = 1;
  setTimeout(() => {
    ride.ended = false;
    hideEndPanel();
    placeOnRoute(ride, routeIndex);
    ride.speed = speed;
    onArrival?.();
    page.fade.style.opacity = 0;
  }, FADE_TIME);
}

function switchPath(ride) {
  if (ride.ownPath) {
    joinTour(ride);
  } else if (!ride.ended) {
    leaveTour(ride);
  }
}

/**
 * From here on the horse goes wherever the visitor steers.
 */
function leaveTour(ride) {
  ride.ownPath = true;
  page.pathButton.textContent = 'My own way';
}

/**
 * Lets the horse follow the road again, from the nearest place on it.
 */
function joinTour(ride) {
  const followRoad = () => {
    ride.ownPath = false;
    page.pathButton.textContent = 'Guided tour';
  };
  const { x, z, heading } = ROUTE[ride.routeIndex];
  const isOnCourse =
    Math.hypot(ride.x - x, ride.z - z) < 0.9 &&
    Math.abs(wrapAngle(ride.heading - heading)) < MAX_ANGLE_TO_JOIN &&
    ride.routeIndex < FINISH_INDEX;
  if (isOnCourse) {
    followRoad();
  } else {
    travelTo(ride, Math.min(ride.routeIndex, FINISH_INDEX - ROOM_BEFORE_CABIN), 1.2, followRoad);
  }
}

function showNextView(ride) {
  ride.view = (ride.view + 1) % VIEW_NAMES.length;
  lookAhead(ride);
  page.viewButton.textContent = 'View: ' + VIEW_NAMES[ride.view];
}

function toggleSound(ride) {
  ride.soundOn = !ride.soundOn;
  ride.sound?.setMuted(!ride.soundOn);
  page.soundButton.textContent = ride.soundOn ? 'Sound on' : 'Sound off';
  page.soundButton.setAttribute('aria-pressed', ride.soundOn);
}

function connectKeyboard(ride) {
  addEventListener('keydown', (event) => {
    const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
    if (hasModifier || !ride.playing || page.creditsDialog.open) {
      return;
    }
    const control = DRIVING_KEYS[event.code];
    if (control) {
      ride.keysHeld[control] = true;
      event.preventDefault();
    } else if (!event.repeat) {
      pressShortcut(ride, event);
    }
  });
  addEventListener('keyup', (event) => {
    const control = DRIVING_KEYS[event.code];
    if (control) {
      ride.keysHeld[control] = false;
    }
  });
}

function pressShortcut(ride, event) {
  // On a focused button, Space presses that button
  if (event.code === 'Space' && !event.target.closest?.('button')) {
    ride.sound?.harnessBells.shake();
    event.preventDefault();
  } else if (event.code === 'KeyG') {
    switchPath(ride);
  } else if (event.code === 'KeyC') {
    showNextView(ride);
  } else if (event.code === 'KeyM') {
    toggleSound(ride);
  }
}

function connectPads(ride) {
  for (const { pad, control } of PADS) {
    const release = () => {
      ride.padsHeld[control] = false;
    };
    pad.onpointerdown = (event) => {
      ride.padsHeld[control] = true;
      pad.setPointerCapture(event.pointerId);
    };
    pad.onpointerup = release;
    pad.onpointercancel = release;
    pad.onlostpointercapture = release;
    // A long press would otherwise open a menu
    pad.oncontextmenu = (event) => event.preventDefault();
  }
}

/**
 * Lets the visitor look around by dragging the picture.
 */
function connectDragging(ride) {
  const { canvas } = page;
  let dragPoint = null; // [x, y] of the pointer at the last move, null when not dragging
  const stopDragging = () => {
    dragPoint = null;
  };
  canvas.onpointerdown = (event) => {
    dragPoint = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = (event) => {
    if (!dragPoint || !ride.playing) {
      return;
    }
    const [lastX, lastY] = dragPoint;
    ride.lookYaw = clamp(ride.lookYaw + (lastX - event.clientX) * 0.005, -2.9, 2.9);
    ride.lookPitch = clamp(ride.lookPitch + (event.clientY - lastY) * 0.004, -0.42, 0.8);
    dragPoint = [event.clientX, event.clientY];
    ride.lastDragTime = ride.time;
  };
  canvas.onpointerup = stopDragging;
  canvas.onpointercancel = stopDragging;
}

/**
 * A key released while another window has focus is never reported, so let go of everything.
 */
function releaseControlsOnBlur(ride) {
  addEventListener('blur', () => {
    for (const held of [ride.keysHeld, ride.padsHeld]) {
      for (const control in held) {
        held[control] = false;
      }
    }
  });
}

function pauseSoundWhileHidden(ride) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      ride.sound?.pause();
    } else {
      ride.sound?.resume();
    }
  });
}
