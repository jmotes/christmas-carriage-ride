import { loading } from '../core/assets.js';
import { page } from './page.js';

const FILE_COUNT = 109; // how many files the ride loads
const FILES_SHARE = 0.6; // how much of the bar the files fill; preparing the scene fills the rest

/**
 * Tells the visitor why the ride cannot start.
 */
export function showLoadingError(message) {
  page.beginButton.textContent = message;
  page.loadingBar.hidden = true;
}

let isReady = false;

/**
 * Fills the loading bar as files arrive, and reports a failure on the start screen.
 */
export function showLoadingProgress() {
  addEventListener('unhandledrejection', () => {
    if (!isReady) {
      showLoadingError('Could not load. Refresh to retry');
    }
  });
  loading.onProgress = () => fillBar(FILES_SHARE * Math.min(1, loading.done / FILE_COUNT));
}

/**
 * Fills the rest of the bar once the files are in. `share` is how much of the preparing is done, 0 to 1.
 */
export function showPreparing(share) {
  fillBar(FILES_SHARE + (1 - FILES_SHARE) * share);
}

let filled = 0;

function fillBar(share) {
  // Never moves backward
  filled = Math.max(filled, share);
  page.loadingFill.style.transform = `scaleX(${filled})`;
}

/**
 * Lifts the veil from the first picture and lets the visitor begin.
 */
export function showReady() {
  isReady = true;
  fillBar(1);
  page.beginButton.disabled = false;
  page.beginButton.textContent = 'Take the guided tour';
  page.roamButton.hidden = false;
  setTimeout(() => page.loadingBar.classList.add('off'), 300);
  page.veil.classList.add('off');
}
