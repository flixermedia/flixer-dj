import type { WaveformPeaks } from "../types/dj";

const DEFAULT_BUCKETS = 1400;

/**
 * Computes frequency-banded RGB waveform peaks, estimates BPM, and detects the first-beat grid offset.
 * Designed to run fast in the browser with zero external dependencies.
 */
export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  buckets = DEFAULT_BUCKETS,
  knownBpm?: number | null,
): {
  peaks: WaveformPeaks;
  bpm: number;
  beatOffset: number;
} {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const totalSamples = buffer.length;
  const step = Math.max(1, Math.floor(totalSamples / buckets));

  const low = new Float32Array(buckets);
  const mid = new Float32Array(buckets);
  const high = new Float32Array(buckets);
  const all = new Float32Array(buckets);

  // Simple 1-pole IIR crossover filters for fast Low (<250Hz) / Mid / High (>2.5kHz) energy separation
  const sr = buffer.sampleRate;
  const lowAlpha = 1 - Math.exp((-2 * Math.PI * 250) / sr);
  const highAlpha = 1 - Math.exp((-2 * Math.PI * 2500) / sr);
  let lp = 0;
  let hpPrevIn = 0;
  let hpPrevOut = 0;

  let maxAll = 0.001;
  let maxLow = 0.001;
  let maxMid = 0.001;
  let maxHigh = 0.001;

  for (let b = 0; b < buckets; b++) {
    const start = b * step;
    const end = Math.min(totalSamples, start + step);
    const stride = Math.max(1, Math.floor((end - start) / 64));

    let sumAll = 0;
    let sumLow = 0;
    let sumMid = 0;
    let sumHigh = 0;
    let count = 0;

    for (let i = start; i < end; i += stride) {
      const s = 0.5 * (ch0[i] + ch1[i]);
      lp += lowAlpha * (s - lp);
      const hp = (1 - highAlpha * 0.5) * (hpPrevOut + s - hpPrevIn);
      hpPrevIn = s;
      hpPrevOut = hp;
      const bp = s - lp - hp;

      const absS = Math.abs(s);
      const absL = Math.abs(lp);
      const absM = Math.abs(bp);
      const absH = Math.abs(hp);

      if (absS > sumAll) sumAll = absS;
      if (absL > sumLow) sumLow = absL;
      if (absM > sumMid) sumMid = absM;
      if (absH > sumHigh) sumHigh = absH;
      count++;
    }

    if (count > 0) {
      all[b] = sumAll;
      low[b] = sumLow;
      mid[b] = sumMid;
      high[b] = sumHigh;
      if (sumAll > maxAll) maxAll = sumAll;
      if (sumLow > maxLow) maxLow = sumLow;
      if (sumMid > maxMid) maxMid = sumMid;
      if (sumHigh > maxHigh) maxHigh = sumHigh;
    }
  }

  for (let b = 0; b < buckets; b++) {
    all[b] = Math.min(1, all[b] / maxAll);
    low[b] = Math.min(1, low[b] / maxLow);
    mid[b] = Math.min(1, mid[b] / maxMid);
    high[b] = Math.min(1, high[b] / maxHigh);
  }

  const bpm = knownBpm && knownBpm > 0 ? knownBpm : estimateBpm(ch0, sr);
  const beatOffset = estimateBeatOffset(ch0, sr, bpm);

  return {
    peaks: { length: buckets, low, mid, high, all },
    bpm,
    beatOffset,
  };
}

/**
 * Estimates BPM using onset energy envelope autocorrelation in [70..175] BPM.
 */
export function estimateBpm(samples: Float32Array, sampleRate: number): number {
  const analysisSamples = Math.min(samples.length, sampleRate * 45);
  const startOffset = Math.max(0, Math.min(samples.length - analysisSamples, sampleRate * 10));
  const hop = 512;
  const frames = Math.floor(analysisSamples / hop);
  if (frames < 64) return 120;

  const env = new Float32Array(frames);
  let prevEnergy = 0;
  for (let f = 0; f < frames; f++) {
    const base = startOffset + f * hop;
    let e = 0;
    for (let i = 0; i < hop; i += 4) {
      const v = samples[base + i] || 0;
      e += v * v;
    }
    const flux = Math.max(0, e - prevEnergy);
    env[f] = flux;
    prevEnergy = e;
  }

  const fps = sampleRate / hop;
  const minLag = Math.floor((60 / 175) * fps);
  const maxLag = Math.ceil((60 / 70) * fps);

  let bestLag = minLag;
  let bestScore = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0;
    for (let i = 0; i < frames - lag; i++) {
      score += env[i] * env[i + lag];
    }
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  let bpm = (60 * fps) / bestLag;
  while (bpm < 75) bpm *= 2;
  while (bpm > 170) bpm /= 2;
  return Math.round(bpm * 10) / 10;
}

/**
 * Finds the beatgrid phase anchor `beatOffset` in [0, 60/bpm) where low-end beat onsets peak.
 */
export function estimateBeatOffset(samples: Float32Array, sampleRate: number, bpm: number): number {
  const safeBpm = Math.max(30, bpm || 120);
  const beatSec = 60 / safeBpm;
  const hop = 256;
  const analysisLen = Math.min(samples.length, Math.floor(sampleRate * 30));
  const frames = Math.floor(analysisLen / hop);
  if (frames < 16) return 0;

  // Low-pass filter to focus on kick/bass downbeat transients
  const alpha = 1 - Math.exp((-2 * Math.PI * 220) / sampleRate);
  let lp = 0;
  let prevE = 0;
  const flux = new Float32Array(frames);

  for (let f = 0; f < frames; f++) {
    const base = f * hop;
    let e = 0;
    for (let i = 0; i < hop; i += 2) {
      lp += alpha * ((samples[base + i] || 0) - lp);
      e += lp * lp;
    }
    flux[f] = Math.max(0, e - prevE);
    prevE = e;
  }

  const frameSec = hop / sampleRate;
  const numCandidates = 96;
  let bestPhaseSec = 0;
  let bestScore = -1;

  for (let c = 0; c < numCandidates; c++) {
    const candidateOffset = (c / numCandidates) * beatSec;
    let score = 0;
    for (let t = candidateOffset; t < frames * frameSec; t += beatSec) {
      const idx = Math.round(t / frameSec);
      if (idx >= 0 && idx < frames) {
        score += flux[idx] + 0.5 * (flux[idx + 1] || 0);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestPhaseSec = candidateOffset;
    }
  }

  // Snap near-zero phase within 12ms cleanly to 0
  if (bestPhaseSec < 0.012 || beatSec - bestPhaseSec < 0.012) {
    return 0;
  }
  return Math.round(bestPhaseSec * 1000) / 1000;
}

/**
 * Snaps an arbitrary track timestamp onto the track's beatgrid marker.
 */
export function snapToBeatMarker(
  timeSec: number,
  bpm: number,
  beatOffset = 0,
  mode: "nearest" | "current" = "nearest",
): number {
  const beatSec = 60 / Math.max(30, bpm || 120);
  const rel = (timeSec - beatOffset) / beatSec;
  // "current" snaps to the active beat's marker (unless within 15% of the upcoming beat marker)
  const beatIdx = mode === "nearest" ? Math.round(rel) : Math.floor(rel + 0.15);
  const snapped = beatOffset + beatIdx * beatSec;
  if (snapped < 0) {
    return Math.max(0, beatOffset);
  }
  return snapped;
}

/**
 * Computes a beat-marker-aligned loop `[start, end]` of `beats` length.
 */
export function computeQuantizedLoop(opts: {
  timeSec: number;
  duration: number;
  bpm: number;
  beatOffset?: number;
  beats: number;
  isPlaying: boolean;
}): { start: number; end: number } {
  const { timeSec, duration, bpm, beatOffset = 0, beats, isPlaying } = opts;
  const beatSec = 60 / Math.max(30, bpm || 120);
  const len = beatSec * beats;
  let start = snapToBeatMarker(timeSec, bpm, beatOffset, isPlaying ? "current" : "nearest");

  // Ensure full loop fits before track end when possible
  while (start - beatSec >= 0 && start + len > duration) {
    start -= beatSec;
  }
  start = Math.max(0, Math.min(Math.max(0, duration - 0.02), start));
  const end = Math.min(duration, start + len);
  return { start, end };
}

/**
 * Computes the phase-aligned track timestamp for a follower deck so its beat markers
 * cross the playhead at the exact same beat phase as the master deck.
 */
export function computePhaseAlignedTime(opts: {
  masterTime: number;
  masterBpm: number;
  masterBeatOffset?: number;
  followerTime: number;
  followerBpm: number;
  followerBeatOffset?: number;
  followerDuration: number;
}): number {
  const masterBeatSec = 60 / Math.max(30, opts.masterBpm || 120);
  const followerBeatSec = 60 / Math.max(30, opts.followerBpm || 120);
  const mOffset = opts.masterBeatOffset ?? 0;
  const fOffset = opts.followerBeatOffset ?? 0;

  const masterBeats = (opts.masterTime - mOffset) / masterBeatSec;
  const masterPhase = ((masterBeats % 1) + 1) % 1;

  const followerBeats = (opts.followerTime - fOffset) / followerBeatSec;
  const nearestBeatIndex = Math.round(followerBeats - masterPhase);
  let aligned = fOffset + (nearestBeatIndex + masterPhase) * followerBeatSec;

  if (aligned < 0) aligned += followerBeatSec;
  if (aligned >= opts.followerDuration && opts.followerDuration > followerBeatSec) {
    aligned -= followerBeatSec;
  }
  return Math.max(0, Math.min(opts.followerDuration, aligned));
}
