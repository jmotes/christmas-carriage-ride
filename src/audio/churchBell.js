import { createGain } from './nodes.js';

const BELL_PITCH = 196; // hertz

// The tones that make up one stroke: [multiple of the bell's pitch, volume, seconds to fade out]
const PARTIALS = [
  [0.5, 0.5, 5],
  [1, 0.8, 4],
  [1.19, 0.5, 3],
  [1.5, 0.3, 2.6],
  [2, 0.6, 2.2],
  [2.52, 0.25, 1.4],
  [3.01, 0.2, 1],
];

/**
 * Tolls the church bell once. Most of it reaches you as echo. `pan` runs from -1 (left) to 1 (right).
 */
export function tollChurchBell({ context, master, echo }, volume, pan) {
  const time = context.currentTime + 0.01;
  const panner = context.createStereoPanner();
  panner.pan.value = pan;
  panner.connect(echo);
  panner.connect(createGain(context, 0.35)).connect(master);
  for (const [pitch, loudness, fadeSeconds] of PARTIALS) {
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.frequency.value = BELL_PITCH * pitch;
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(volume * loudness, time + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + fadeSeconds);
    tone.connect(envelope).connect(panner);
    tone.start(time);
    tone.stop(time + fadeSeconds);
  }
}
