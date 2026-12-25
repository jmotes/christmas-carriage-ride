export const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Lets the page draw, and answer clicks, between two heavy steps. Uses a timer because browsers hold back
 * animation frames in a background tab, which would stop the loading there.
 */
export const letPageDraw = () => wait(16);
