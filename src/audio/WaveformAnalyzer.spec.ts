import { describe, expect, it } from "vitest";
import { DjAudioEngine } from "./DjAudioEngine";
import {
  computePhaseAlignedTime,
  computeQuantizedLoop,
  estimateBeatOffset,
  estimateBpm,
  snapToBeatMarker,
} from "./WaveformAnalyzer";

describe("WaveformAnalyzer & Beat Sync / Loop Quantization", () => {
  it("estimates BPM near 120 and detects non-zero beatgrid offset", () => {
    const sr = 44100;
    const duration = 20;
    const samples = new Float32Array(sr * duration);
    const interval = Math.floor(sr * 0.5); // 120 BPM = 0.5s beat period
    const offsetSec = 0.18;
    const offsetSamples = Math.floor(sr * offsetSec);

    for (let i = offsetSamples; i < samples.length; i += interval) {
      for (let j = 0; j < 400 && i + j < samples.length; j++) {
        samples[i + j] = Math.sin((j / 400) * Math.PI) * 0.9;
      }
    }

    const bpm = estimateBpm(samples, sr);
    expect(bpm).toBeGreaterThanOrEqual(118);
    expect(bpm).toBeLessThanOrEqual(122);

    const detectedOffset = estimateBeatOffset(samples, sr, 120);
    expect(Math.abs(detectedOffset - offsetSec)).toBeLessThan(0.025);
  });

  it("snaps loop start and end directly onto beatgrid markers", () => {
    const bpm = 120; // 0.5s per beat
    const beatOffset = 0.12; // beat markers at 0.12, 0.62, 1.12, 1.62, 2.12 ...

    // Triggered mid-beat at 1.31s while playing -> snaps to active beat marker 1.12s
    const playingLoop = computeQuantizedLoop({
      timeSec: 1.31,
      duration: 60,
      bpm,
      beatOffset,
      beats: 4,
      isPlaying: true,
    });
    expect(playingLoop.start).toBeCloseTo(1.12, 4);
    expect(playingLoop.end).toBeCloseTo(3.12, 4);

    // Triggered just before upcoming beat (1.58s is within 15% of 1.62s) -> snaps to 1.62s
    const anticipatoryLoop = computeQuantizedLoop({
      timeSec: 1.58,
      duration: 60,
      bpm,
      beatOffset,
      beats: 2,
      isPlaying: true,
    });
    expect(anticipatoryLoop.start).toBeCloseTo(1.62, 4);
    expect(anticipatoryLoop.end).toBeCloseTo(2.62, 4);

    // Paused snap -> nearest beat marker
    expect(snapToBeatMarker(1.49, bpm, beatOffset, "nearest")).toBeCloseTo(1.62, 4);
  });

  it("aligns follower beat phase to master beat phase when syncing two playing tracks", () => {
    const masterBpm = 128; // beatSec = 0.46875
    const followerBpm = 130; // beatSec = 0.461538...
    const masterBeatSec = 60 / masterBpm;
    const followerBeatSec = 60 / followerBpm;

    // Master is 35% into beat 10
    const masterTime = 0.05 + (10 + 0.35) * masterBeatSec;
    // Follower is currently 78% into beat 6
    const followerTime = 0.1 + (6 + 0.78) * followerBeatSec;

    const aligned = computePhaseAlignedTime({
      masterTime,
      masterBpm,
      masterBeatOffset: 0.05,
      followerTime,
      followerBpm,
      followerBeatOffset: 0.1,
      followerDuration: 120,
    });

    const followerPhaseAfter = (((aligned - 0.1) / followerBeatSec) % 1 + 1) % 1;
    expect(followerPhaseAfter).toBeCloseTo(0.35, 4);
  });

  it("syncs both decks to the exact same BPM and follows master tempo fader changes", () => {
    const engine = new DjAudioEngine();
    engine.decks.A.track = {
      id: "a",
      title: "Track A",
      artist: "Artist A",
      album: "",
      genre: "House",
      durationSeconds: 120,
      bpm: 94,
      audioUrl: "",
    };
    engine.decks.A.detectedBpm = 94;
    engine.decks.A.effectiveBpm = 94;
    engine.decks.A.duration = 120;

    engine.decks.B.track = {
      id: "b",
      title: "Track B",
      artist: "Artist B",
      album: "",
      genre: "Techno",
      durationSeconds: 120,
      bpm: 130,
      audioUrl: "",
    };
    engine.decks.B.detectedBpm = 130;
    engine.decks.B.effectiveBpm = 130;
    engine.decks.B.duration = 120;

    // Sync Deck A (94 BPM) to Deck B (130 BPM) -> auto-widens pitchRange and matches 130.0 BPM
    engine.syncDeck("A");
    expect(engine.decks.A.sync).toBe(true);
    expect(engine.decks.A.effectiveBpm).toBe(130.0);
    expect(engine.decks.A.pitchRange).toBeGreaterThanOrEqual(0.5);

    // Moving master Deck B tempo fader to +4% (135.2 BPM) keeps synced Deck A locked to 135.2 BPM
    engine.setPlaybackRate("B", 1.04, true);
    expect(engine.decks.B.effectiveBpm).toBe(135.2);
    expect(engine.decks.A.effectiveBpm).toBe(135.2);

    // Triggering auto-loop on Deck B at mid-beat 2.21s snaps loop.start onto exact beat marker
    engine.decks.B.currentTime = 2.21; // beat markers at 0, 0.4615, 0.9231, 1.3846, 1.84615, 2.3077
    engine.toggleAutoLoop("B", 4);
    expect(engine.decks.B.loop.active).toBe(true);
    expect(engine.decks.B.loop.start).toBeCloseTo(5 * (60 / 130), 4);
  });
});
