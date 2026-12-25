const ECHO_SECONDS = 1.7;
const ECHO_SLAP_TIMES = [0.031, 0.047, 0.072]; // seconds
const NOISE_SECONDS = 3;

const SHIMMER_SECONDS = 7;
const SHIMMER_GRAINS_PER_SECOND = 34;
const SHIMMER_GRAIN_SECONDS = 0.42;
const SHIMMER_LOUDNESS = 0.1; // root mean square of the finished loop

/**
 * Impulse response of a brick street: short, dull, with a couple of early slaps off the walls.
 */
export function makeStreetEcho(context) {
  const { sampleRate } = context;
  const length = Math.floor(sampleRate * ECHO_SECONDS);
  const echo = context.createBuffer(2, length, sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = echo.getChannelData(channel);
    let smoothed = 0;
    for (let i = 0; i < length; i++) {
      const time = i / sampleRate;
      smoothed += (Math.random() * 2 - 1 - smoothed) * 0.32;
      samples[i] = smoothed * Math.exp(-time * 4.2) * (time < 0.012 ? 0 : 1);
    }
    for (const time of ECHO_SLAP_TIMES) {
      samples[Math.floor((time + channel * 0.006) * sampleRate)] += 0.5;
    }
  }
  return echo;
}

/**
 * A few seconds of white noise, the raw material for wind, water and crackling fire.
 */
export function makeWhiteNoise(context) {
  const noise = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/**
 * Turns a recording of sleigh bells into a steady shimmer that loops.
 *
 * The recording has a beat of its own. Many short overlapping pieces of it, taken at random, have none.
 */
export function makeBellShimmer(context, recording) {
  const { sampleRate } = recording;
  const length = Math.floor(sampleRate * SHIMMER_SECONDS);
  const shimmer = context.createBuffer(1, length, sampleRate);
  const output = shimmer.getChannelData(0);
  const input = recording.getChannelData(0);
  const grainLength = Math.floor(sampleRate * SHIMMER_GRAIN_SECONDS);
  const sourceRange = Math.floor(sampleRate * SHIMMER_SECONDS) - grainLength;
  const grainCount = SHIMMER_SECONDS * SHIMMER_GRAINS_PER_SECOND;
  for (let grain = 0; grain < grainCount; grain++) {
    const outputStart = Math.floor(((grain + Math.random()) / grainCount) * length);
    const inputStart = Math.floor(sampleRate * 0.3 + Math.random() * sourceRange);
    const volume = 0.5 + Math.random() * 0.5;
    for (let i = 0; i < grainLength; i++) {
      // Grains that run past the end wrap around to the start, so the loop has no gap
      output[(outputStart + i) % length] +=
        (input[inputStart + i] || 0) * volume * Math.sin((Math.PI * i) / grainLength) ** 2;
    }
  }
  setLoudness(output, SHIMMER_LOUDNESS);
  return shimmer;
}

function setLoudness(samples, loudness) {
  let energy = 0;
  for (const sample of samples) {
    energy += sample * sample;
  }
  const scale = loudness / Math.sqrt(energy / samples.length || 1);
  for (let i = 0; i < samples.length; i++) {
    samples[i] *= scale;
  }
}
