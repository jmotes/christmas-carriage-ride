import { loadRawAudio, saveFile } from './files.js';

const SAMPLE_RATE = 32000;
const BEATS_PER_FILE = 8;
/**
 * Silence kept before each impact. src/audio relies on it to land the sound with the foot.
 */
const LEAD_IN_MS = 12;
/**
 * Samples in one step of a loudness envelope.
 */
const ENVELOPE_STEP = 64;

// filters: [type, frequency in Hz, Q]. lengthMs: how much of each step to keep. secondHoofMs: listen from here for another foot.
const SURFACES = {
  snow: {
    source: 'sleigh_snow',
    filters: [
      ['highpass', 260],
      ['highpass', 200],
      ['lowpass', 9000],
    ],
    lengthMs: 230,
    secondHoofMs: 130,
  },
  stone: {
    source: 'stone_slow',
    filters: [
      ['highpass', 110],
      ['lowpass', 8000],
    ],
    lengthMs: 260,
    secondHoofMs: 150,
  },
  wood: {
    source: 'wooden_bridge',
    filters: [['highpass', 65]],
    lengthMs: 250,
    secondHoofMs: 150,
  },
  soft: {
    source: 'foley_walk',
    filters: [
      ['highpass', 60],
      ['lowpass', 7000],
    ],
    lengthMs: 230,
    secondHoofMs: 130,
  },
};

/**
 * Cuts single hoofbeats out of the raw recordings and saves one file for each surface, plus the wheels on the bridge.
 */
export async function bakeHoofbeats() {
  const surfaces = Object.entries(SURFACES).map(([name, surface]) => bakeSurface(name, surface));
  return Promise.all([...surfaces, bakeBridgeWheels()]);
}

async function bakeSurface(name, { source, filters, lengthMs, secondHoofMs }) {
  const samples = await loadFiltered(source, filters);
  const cleanest = findCleanSteps(samples, lengthMs, secondHoofMs);
  const steps = chooseAlike(samples, cleanest).map((step) => cutStep(samples, step, lengthMs));
  const joined = new Float32Array(steps[0].length * steps.length);
  steps.forEach((step, i) => joined.set(step, i * step.length));
  return saveFile(`sound/hoof_${name}.wav`, encodeWav(joined));
}

/**
 * A stretch of the buggy recording, faded over its own ending so that it loops without a seam.
 */
async function bakeBridgeWheels() {
  const samples = await loadFiltered('covered_bridge', [
    ['highpass', 55],
    ['lowpass', 7000],
  ]);
  const start = SAMPLE_RATE * 11;
  const length = SAMPLE_RATE * 7;
  const fade = SAMPLE_RATE * 1.2;
  const loop = new Float32Array(length);
  let energy = 0;
  for (let i = 0; i < length; i++) {
    const progress = Math.min(1, i / fade);
    const ending = i < fade ? samples[start + length + i] * Math.sqrt(1 - progress) : 0;
    loop[i] = samples[start + i] * Math.sqrt(progress) + ending;
    energy += loop[i] ** 2;
  }
  const gain = 0.12 / Math.sqrt(energy / length);
  return saveFile('sound/bridge_wheels.wav', encodeWav(loop.map((sample) => sample * gain)));
}

async function loadFiltered(name, filters) {
  const recording = await loadRawAudio(`hooves/${name}.mp3`, SAMPLE_RATE);
  const context = new OfflineAudioContext(1, recording.length, SAMPLE_RATE);
  const source = new AudioBufferSourceNode(context, { buffer: recording });
  let output = source;
  for (const [type, frequency] of filters) {
    output = output.connect(new BiquadFilterNode(context, { type, frequency, Q: 0.7 }));
  }
  output.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0);
}

/**
 * Converts milliseconds to steps of the loudness envelope.
 */
const envelopeSteps = (ms) => Math.round(((ms / 1000) * SAMPLE_RATE) / ENVELOPE_STEP);

function loudnessEnvelope(samples) {
  const envelope = new Float32Array(Math.floor(samples.length / ENVELOPE_STEP));
  for (let i = 0; i < envelope.length; i++) {
    for (let k = 0; k < ENVELOPE_STEP; k++) {
      envelope[i] = Math.max(envelope[i], Math.abs(samples[i * ENVELOPE_STEP + k]));
    }
  }
  return envelope;
}

function loudestBetween(envelope, from, to) {
  let loudest = 0;
  for (let i = Math.max(0, from); i < Math.min(envelope.length, to); i++) {
    loudest = Math.max(loudest, envelope[i]);
  }
  return loudest;
}

/**
 * Finds impacts that stand alone: quiet before them, and no second hoof soon after. Best first.
 */
function findCleanSteps(samples, lengthMs, secondHoofMs) {
  const envelope = loudnessEnvelope(samples);
  const loudest = (from, to) => loudestBetween(envelope, from, to);
  const candidates = [];
  const last = envelope.length - envelopeSteps(lengthMs + 60);
  for (let at = envelopeSteps(90); at < last; at++) {
    const isSuddenRise = envelope[at] >= 1.6 * loudest(at - envelopeSteps(12), at - 1);
    if (!isSuddenRise || envelope[at] < 0.02) continue;

    const peak = loudest(at, at + envelopeSteps(25));
    const before = loudest(at - envelopeSteps(80), at - envelopeSteps(4)) / peak;
    if (before >= 0.5) continue;
    const end = at + envelopeSteps(lengthMs);
    const after = loudest(at + envelopeSteps(secondHoofMs), end) / peak;
    const tail = loudest(at + envelopeSteps(lengthMs * 0.85), end) / peak;
    candidates.push({ at, noise: before * 1.4 + after + tail * 0.6 });
  }
  candidates.sort((a, b) => a.noise - b.noise);

  const MOST = 22;
  const chosen = [];
  for (const candidate of candidates) {
    const overlaps = (other) => Math.abs(other.at - candidate.at) < envelopeSteps(lengthMs);
    if (!chosen.some(overlaps)) chosen.push(candidate);
    if (chosen.length === MOST) break;
  }
  return chosen;
}

/**
 * Of the cleanest steps, keeps those most alike in tone, so no single one sticks out.
 */
function chooseAlike(samples, steps) {
  const tones = steps.map((step) => measureTone(samples, step.at * ENVELOPE_STEP - 64));
  const typical = tones[0].map((_, band) => {
    const values = tones.map((tone) => tone[band]).sort((a, b) => a - b);
    return values[values.length >> 1];
  });
  return steps
    .map((step, i) => {
      const squares = tones[i].reduce((sum, level, band) => sum + (level - typical[band]) ** 2, 0);
      const difference = Math.sqrt(squares / typical.length);
      return { ...step, oddness: step.noise * 4 + difference };
    })
    .sort((a, b) => a.oddness - b.oddness)
    .slice(0, BEATS_PER_FILE);
}

/**
 * Loudness in seven bands from low to high, relative to the step's own average.
 */
function measureTone(samples, start) {
  const BANDS_HZ = [120, 240, 480, 960, 1900, 3800, 7600];
  const levels = BANDS_HZ.map((band) => {
    const power = [0.8, 1, 1.25]
      .map((offset) => powerAt(samples, start, band * offset))
      .reduce((sum, value) => sum + value);
    return Math.log(power + 1e-9);
  });
  const average = levels.reduce((sum, level) => sum + level) / levels.length;
  return levels.map((level) => level - average);
}

/**
 * Strength of one frequency in a short window of sound.
 */
function powerAt(samples, start, frequency) {
  const WINDOW = 2048;
  let real = 0;
  let imaginary = 0;
  for (let i = 0; i < WINDOW; i++) {
    const angle = (2 * Math.PI * frequency * i) / SAMPLE_RATE;
    const taper = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW);
    const sample = (samples[start + i] || 0) * taper;
    real += sample * Math.cos(angle);
    imaginary += sample * Math.sin(angle);
  }
  return real * real + imaginary * imaginary;
}

/**
 * Copies one step with its impact at the lead-in, fades it out and brings it to the common loudness.
 */
function cutStep(samples, step, lengthMs) {
  const length = Math.round((lengthMs / 1000) * SAMPLE_RATE);
  const leadIn = Math.round((LEAD_IN_MS / 1000) * SAMPLE_RATE);
  const impact = findImpact(samples, step.at * ENVELOPE_STEP);
  const start = impact.index - leadIn;
  const end = findSecondHoof(samples.subarray(start, start + length), impact.peak);

  const cut = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const progress = Math.min(1, i / end);
    const fadeIn = Math.min(1, i / (leadIn * 0.7));
    const fadeOut = progress < 0.3 ? 1 : Math.cos((((progress - 0.3) / 0.7) * Math.PI) / 2) ** 2;
    cut[i] = (samples[start + i] || 0) * fadeIn * fadeOut;
  }
  return matchLoudness(cut);
}

function findImpact(samples, from) {
  let index = from;
  let peak = 0;
  for (let i = from; i < from + SAMPLE_RATE * 0.045; i++) {
    if (Math.abs(samples[i]) > peak) {
      peak = Math.abs(samples[i]);
      index = i;
    }
  }
  return { index, peak };
}

/**
 * Where the fade has to finish so another foot isn't heard, or the full length if there is none.
 */
function findSecondHoof(samples, peak) {
  const envelope = loudnessEnvelope(samples);
  for (let i = envelopeSteps(62); i < envelope.length; i++) {
    const justBefore = loudestBetween(envelope, i - envelopeSteps(14), i - 1);
    if (envelope[i] > 0.3 * peak && envelope[i] > 1.7 * justBefore) {
      return i * ENVELOPE_STEP - Math.round(0.004 * SAMPLE_RATE);
    }
  }
  return samples.length;
}

function matchLoudness(samples) {
  const TARGET_LOUDNESS = 0.13;
  const HIGHEST_PEAK = 0.95;
  // Only the first 90 ms counts: that is the hit itself
  const measured = SAMPLE_RATE * 0.09;
  let energy = 0;
  for (let i = 0; i < measured; i++) energy += samples[i] ** 2;
  const loud = samples.map((s) => (s * TARGET_LOUDNESS) / Math.sqrt(energy / measured));
  const peak = loud.reduce((highest, s) => Math.max(highest, Math.abs(s)), 0);
  return peak > HIGHEST_PEAK ? loud.map((s) => (s * HIGHEST_PEAK) / peak) : loud;
}

/**
 * Packs samples as a 16-bit mono WAV file.
 */
function encodeWav(samples) {
  const HEADER = 44;
  const dataSize = samples.length * 2;
  const view = new DataView(new ArrayBuffer(HEADER + dataSize));
  const writeText = (offset, text) => {
    [...text].forEach((letter, i) => view.setUint8(offset + i, letter.charCodeAt(0)));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // size of the format section
  view.setUint16(20, 1, true); // uncompressed
  view.setUint16(22, 1, true); // channels
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample
  view.setUint16(34, 16, true); // bits per sample
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);
  samples.forEach((sample, i) => {
    view.setInt16(HEADER + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  });
  return view.buffer;
}
