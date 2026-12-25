import { loadRawAudio, saveFile } from './files.js';

const SAMPLE_RATE = 44100;
const MP3_FRAME = 1152;
const LAME_URL = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';

const RECORDINGS = [
  { file: 'silent_night.ogg', kbps: 96 },
  { file: 'midnight_clear_deck_the_halls.mp3', kbps: 96 },
  { file: 'o_come_all_ye_faithful.mp3', kbps: 96 },
  { file: 'joy_to_the_world.ogg', kbps: 80 },
  { file: 'sleigh_bells.wav', kbps: 96 },
];

/**
 * Saves the carols and sleigh bells as mono MP3s, all at about the same loudness.
 */
export async function bakeCarols() {
  const lame = await loadLame();
  const saved = [];
  for (const { file, kbps } of RECORDINGS) {
    const samples = mixToMono(await loadRawAudio(`audio/${file}`, SAMPLE_RATE));
    const mp3 = encodeMp3(lame, toPcm(samples, evenLoudness(samples)), kbps);
    saved.push(await saveFile(`sound/${file.replace(/\.\w+$/, '.mp3')}`, mp3));
  }
  return saved;
}

function loadLame() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = LAME_URL;
    script.onload = () => resolve(window.lamejs);
    script.onerror = () => reject(new Error('Could not load the MP3 encoder'));
    document.head.append(script);
  });
}

function mixToMono(buffer) {
  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < mono.length; i++) mono[i] += samples[i] / buffer.numberOfChannels;
  }
  return mono;
}

/**
 * The gain that reaches the target loudness without the loudest moment clipping.
 */
function evenLoudness(samples) {
  const TARGET_LOUDNESS = 0.12;
  const HIGHEST_PEAK = 0.95;
  let peak = 0;
  let energy = 0;
  for (const sample of samples) {
    peak = Math.max(peak, Math.abs(sample));
    energy += sample * sample;
  }
  const loudness = Math.sqrt(energy / samples.length);
  return Math.min(HIGHEST_PEAK / peak, TARGET_LOUDNESS / loudness);
}

function toPcm(samples, gain) {
  return Int16Array.from(samples, (s) => Math.max(-1, Math.min(1, s * gain)) * 32767);
}

function encodeMp3(lame, pcm, kbps) {
  const encoder = new lame.Mp3Encoder(1, SAMPLE_RATE, kbps);
  const parts = [];
  for (let start = 0; start < pcm.length; start += MP3_FRAME) {
    const frame = encoder.encodeBuffer(pcm.subarray(start, start + MP3_FRAME));
    if (frame.length) parts.push(frame);
  }
  parts.push(encoder.flush());
  return new Blob(parts);
}
