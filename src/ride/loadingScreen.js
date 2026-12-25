import { loading } from '../core/assets.js';
import { page } from './page.js';

const FILE_COUNT = 107; // how many files the ride loads, roughly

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
  let progress = 0;
  loading.onProgress = () => {
    // Never moves backward, and stops just short of full until the first picture is drawn
    progress = Math.max(progress, Math.min(0.97, loading.done / FILE_COUNT));
    page.loadingFill.style.width = progress * 100 + '%';
  };
}

/**
 * Lifts the veil from the first picture and lets the visitor begin.
 */
export function showReady() {
  isReady = true;
  page.loadingFill.style.width = '100%';
  page.beginButton.disabled = false;
  page.beginButton.textContent = 'Take the reins';
  setTimeout(() => page.loadingBar.classList.add('off'), 300);
  page.veil.classList.add('off');
}
