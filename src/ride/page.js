const element = (id) => document.getElementById(id);

/**
 * The parts of index.html the ride works with.
 */
export const page = {
  canvas: element('c'),
  veil: element('veil'),
  fade: element('fade'),

  startPanel: element('start'),
  beginButton: element('go'),
  roamButton: element('roam'),
  loadingBar: element('bar'),
  loadingFill: element('bar').firstElementChild,

  tools: element('tools'),
  pathButton: element('path'),
  viewButton: element('view'),
  soundButton: element('snd'),

  foot: element('foot'),
  carolTitle: element('carol'),
  pads: element('pads'),
  leftPad: element('pL'),
  rightPad: element('pR'),
  goPad: element('pG'),
  whoaPad: element('pB'),
  route: element('route'),
  routeMarker: element('track').firstElementChild,

  endPanel: element('end'),
  againButton: element('again'),
  onwardButton: element('onward'),
  stayButton: element('stay'),

  creditsButtons: document.querySelectorAll('.credit'),
  creditsDialog: element('credits'),
  closeCreditsButton: element('shut'),
};

/**
 * Swaps the stops at the foot of the page for the closing message.
 */
export function showEndPanel() {
  page.endPanel.classList.remove('off');
  page.foot.classList.add('off');
  // Focus once the panel has faded in
  setTimeout(() => page.againButton.focus({ preventScroll: true }), 700);
}

/**
 * Puts the stops back at the foot of the page.
 */
export function hideEndPanel() {
  page.endPanel.classList.add('off');
  page.foot.classList.remove('off');
}
