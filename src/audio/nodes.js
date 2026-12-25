/**
 * Creates a gain node that starts at the given volume.
 */
export function createGain(context, volume) {
  const node = context.createGain();
  node.gain.value = volume;
  return node;
}

/**
 * Plays a buffer in an endless loop into the given node.
 */
export function playLoop(context, buffer, destination) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(destination);
  source.start();
}
