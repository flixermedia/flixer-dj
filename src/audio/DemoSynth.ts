import type { DjTrack } from "../types/dj";

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function makeCoverSvgDataUrl(title: string, subtitle: string, c1: string, c2: string): string {
  const safeTitle = escapeXml(title);
  const safeSub = escapeXml(subtitle);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#g)"/>
    <circle cx="185" cy="55" r="70" fill="rgba(255,255,255,0.12)"/>
    <circle cx="45" cy="195" r="85" fill="rgba(0,0,0,0.22)"/>
    <text x="20" y="180" fill="#fff" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="22">${safeTitle}</text>
    <text x="20" y="206" fill="rgba(255,255,255,0.8)" font-family="Inter,system-ui,sans-serif" font-weight="600" font-size="13">${safeSub}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Generates an in-memory 16-bit stereo WAV blob URL with kicks, bassline, chords, hi-hats,
 * and dynamic arrangement sections (Intro -> Buildup -> Breakdown -> Drop -> Outro) so
 * standalone mode has real playable, beat-matched DJ tracks with rich RGB waveforms!
 */
function synthesizeDemoTrackWav(opts: {
  bpm: number;
  durationSec: number;
  rootHz: number;
  style: "house" | "techno" | "chill" | "dnb";
}): string {
  const sr = 22050; // Fast generation while crisp enough for full spectrum
  const totalSamples = Math.floor(sr * opts.durationSec);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const beatSec = 60 / opts.bpm;
  const chordRatios = opts.style === "techno" ? [1, 1.189, 1.498] : [1, 1.2, 1.498, 1.782];
  let noiseSeed = 1337;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 16807) % 2147483647;
    return (noiseSeed / 1073741823.5) - 1;
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const beatFloat = t / beatSec;
    const beatIdx = Math.floor(beatFloat);
    const barIdx = Math.floor(beatIdx / 4);
    const beatPhase = beatFloat - beatIdx; // 0..1 within beat
    const sixteenthIdx = Math.floor(beatFloat * 4) % 16;
    const sixteenthPhase = (beatFloat * 4) % 1;

    // Arrangement energy: Intro (0-4 bars), Groove (4-12), Breakdown (12-16), Drop (16-28), Outro (28+)
    const inBreakdown = barIdx >= 10 && barIdx < 14;
    const inIntro = barIdx < 4;
    const hasKick = !inBreakdown;
    const hasHats = !inIntro;
    const bassLevel = inBreakdown ? 0.25 : inIntro ? 0.5 : 0.95;

    let sampleL = 0;
    let sampleR = 0;

    // 1. Punchy 4-on-the-floor (or breakbeat for dnb) Kick Drum (Low Band -> Red/Amber)
    const triggerKick =
      opts.style === "dnb"
        ? sixteenthIdx === 0 || sixteenthIdx === 10
        : true;
    if (hasKick && triggerKick && beatPhase < 0.42) {
      const kTime = beatPhase * beatSec;
      const freq = 48 + 115 * Math.exp(-kTime * 34);
      const env = Math.exp(-kTime * 11);
      const kick = Math.sin(2 * Math.PI * freq * kTime) * env * 0.65;
      sampleL += kick;
      sampleR += kick;
    }

    // 2. Off-beat Sub & Mid Bassline
    const offbeat = Math.max(0, Math.sin(Math.PI * beatPhase));
    const noteShift = barIdx % 4 === 3 ? 1.122 : barIdx % 2 === 1 ? 0.891 : 1;
    const bassFreq = opts.rootHz * noteShift;
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.6 +
        Math.tanh(Math.sin(2 * Math.PI * bassFreq * 2 * t) * 2.2) * 0.28) *
      offbeat *
      0.38 *
      bassLevel;
    sampleL += bass;
    sampleR += bass;

    // 3. Stereo Synth Chord Stabs (Mid Band -> Green/Cyan)
    const stabTrigger = sixteenthIdx === 0 || sixteenthIdx === 3 || sixteenthIdx === 6 || sixteenthIdx === 12;
    if (stabTrigger) {
      const stabEnv = Math.exp(-sixteenthPhase * 4.5) * (inBreakdown ? 0.32 : 0.22);
      let chordL = 0;
      let chordR = 0;
      for (let c = 0; c < chordRatios.length; c++) {
        const cf = bassFreq * 4 * chordRatios[c];
        chordL += Math.sin(2 * Math.PI * cf * t + c * 0.4);
        chordR += Math.sin(2 * Math.PI * (cf * 1.003) * t + c * 0.9);
      }
      sampleL += (chordL / chordRatios.length) * stabEnv;
      sampleR += (chordR / chordRatios.length) * stabEnv;
    }

    // 4. Crisp Hi-Hats & Snare/Clap (High Band -> Blue/Violet)
    if (hasHats) {
      const isOffHat = sixteenthIdx % 4 === 2;
      const hatEnv = Math.exp(-sixteenthPhase * (isOffHat ? 10 : 24)) * (isOffHat ? 0.22 : 0.09);
      const n = nextNoise() * hatEnv;
      sampleL += n * 0.9;
      sampleR += n * 1.1;
    }
    if (!inIntro && !inBreakdown && beatIdx % 2 === 1 && beatPhase < 0.25) {
      const clapEnv = Math.exp(-beatPhase * 18) * 0.24;
      const cn = nextNoise() * clapEnv;
      sampleL += cn;
      sampleR += cn * 0.95;
    }

    left[i] = Math.max(-0.98, Math.min(0.98, sampleL));
    right[i] = Math.max(-0.98, Math.min(0.98, sampleR));
  }

  return encodeStereoWavBlobUrl(left, right, sr);
}

function encodeStereoWavBlobUrl(left: Float32Array, right: Float32Array, sampleRate: number): string {
  const numFrames = left.length;
  const dataBytes = numFrames * 4;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    view.setInt16(offset, Math.round(left[i] * 32767), true);
    view.setInt16(offset + 2, Math.round(right[i] * 32767), true);
    offset += 4;
  }

  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

export function createStandaloneDemoTracks(): DjTrack[] {
  return [
    {
      id: "demo-1",
      title: "Can't Stop (Club Mix)",
      artist: "Flixer Collective",
      album: "Midnight Protocol EP",
      genre: "Tech House",
      durationSeconds: 64,
      bpm: 128,
      musicalKey: "8A",
      coverUrl: makeCoverSvgDataUrl("CAN'T STOP", "Flixer Collective", "#7645d7", "#1e1b4b"),
      audioUrl: synthesizeDemoTrackWav({ bpm: 128, durationSec: 64, rootHz: 55, style: "house" }),
      isLocal: true,
    },
    {
      id: "demo-2",
      title: "Lost at Sea (Vern Remix)",
      artist: "Luna Horizon",
      album: "Deep Waves",
      genre: "Melodic Techno",
      durationSeconds: 64,
      bpm: 130,
      musicalKey: "3A",
      coverUrl: makeCoverSvgDataUrl("LOST AT SEA", "Luna Horizon", "#0891b2", "#1e1b4b"),
      audioUrl: synthesizeDemoTrackWav({ bpm: 130, durationSec: 64, rootHz: 61.74, style: "techno" }),
      isLocal: true,
    },
    {
      id: "demo-3",
      title: "Neon Groove (Extended)",
      artist: "Solstice & Kora",
      album: "Afterhours Vol. 4",
      genre: "Deep House",
      durationSeconds: 60,
      bpm: 124,
      musicalKey: "5A",
      coverUrl: makeCoverSvgDataUrl("NEON GROOVE", "Solstice & Kora", "#db2777", "#4c1d95"),
      audioUrl: synthesizeDemoTrackWav({ bpm: 124, durationSec: 60, rootHz: 51.91, style: "house" }),
      isLocal: true,
    },
    {
      id: "demo-4",
      title: "Velvet Horizon",
      artist: "Kaito Beats",
      album: "Tokyo Night Drive",
      genre: "Chill / Hip Hop",
      durationSeconds: 56,
      bpm: 94,
      musicalKey: "2A",
      coverUrl: makeCoverSvgDataUrl("VELVET", "Kaito Beats", "#d97706", "#311042"),
      audioUrl: synthesizeDemoTrackWav({ bpm: 94, durationSec: 56, rootHz: 49.0, style: "chill" }),
      isLocal: true,
    },
    {
      id: "demo-5",
      title: "Hyperdrive VIP",
      artist: "SubZero Syndicate",
      album: "Bassline Telemetry",
      genre: "Drum & Bass",
      durationSeconds: 52,
      bpm: 172,
      musicalKey: "11A",
      coverUrl: makeCoverSvgDataUrl("HYPERDRIVE", "SubZero Syndicate", "#059669", "#0f172a"),
      audioUrl: synthesizeDemoTrackWav({ bpm: 172, durationSec: 52, rootHz: 43.65, style: "dnb" }),
      isLocal: true,
    },
  ];
}
