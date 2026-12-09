import { reactive } from "vue";
import type {
  CrossfaderCurve,
  DeckId,
  DeckState,
  DjTrack,
  FxType,
  HotCue,
  MixerState,
  NowPlayingPayload,
} from "../types/dj";
import {
  analyzeAudioBuffer,
  computePhaseAlignedTime,
  computeQuantizedLoop,
  snapToBeatMarker,
} from "./WaveformAnalyzer";

const HOT_CUE_COLORS = [
  "#4bd9e8",
  "#a789ff",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#3b82f6",
  "#14b8a6",
];

function createDefaultHotCues(): HotCue[] {
  return HOT_CUE_COLORS.map((color, index) => ({
    index,
    time: null,
    color,
  }));
}

function createDefaultDeckState(id: DeckId): DeckState {
  return {
    id,
    track: null,
    loading: false,
    playing: false,
    cueing: false,
    currentTime: 0,
    duration: 0,
    detectedBpm: 120,
    beatOffset: 0,
    effectiveBpm: 120,
    playbackRate: 1,
    pitchRange: 0.08,
    keyLock: true,
    sync: false,
    slipMode: false,
    gain: 1,
    eqHigh: 0,
    eqMid: 0,
    eqLow: 0,
    killHigh: false,
    killMid: false,
    killLow: false,
    filter: 0,
    channelFader: 1,
    headphoneCue: false,
    vuLevel: 0,
    hotCues: createDefaultHotCues(),
    loop: { active: false, start: null, end: null, beats: 4 },
    fxEnabled: false,
    fxType: "echo",
    fxWet: 0.35,
    fxParam: 0.5,
    waveform: null,
  };
}

interface DeckNodes {
  buffer: AudioBuffer | null;
  source: AudioBufferSourceNode | null;
  startedAtCtxTime: number;
  offsetAtStart: number;
  cuePoint: number;
  trimGain: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  filter: BiquadFilterNode;
  dryGain: GainNode;
  fxSend: GainNode;
  fxReturn: GainNode;
  echoDelay: DelayNode;
  echoFeedback: GainNode;
  reverbConvolver: ConvolverNode;
  reverbGain: GainNode;
  channelGain: GainNode;
  crossfadeGain: GainNode;
  analyser: AnalyserNode;
  analyserData: Uint8Array<ArrayBuffer>;
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private masterDataL: Uint8Array<ArrayBuffer> | null = null;
  private masterDataR: Uint8Array<ArrayBuffer> | null = null;
  private broadcastDest: MediaStreamAudioDestinationNode | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;

  private decksNodes: Record<DeckId, DeckNodes | null> = { A: null, B: null };
  private deckBuffers: Record<DeckId, AudioBuffer | null> = { A: null, B: null };
  private rafId: number | null = null;
  private automixTimer: number | null = null;
  private lastNowPlayingKey = "";
  private onDominantTrackChange?: (payload: NowPlayingPayload | null) => void;

  // Live broadcast WebSocket + MediaRecorder
  private liveWs: WebSocket | null = null;
  private mediaRecorder: MediaRecorder | null = null;

  public readonly decks = reactive<Record<DeckId, DeckState>>({
    A: createDefaultDeckState("A"),
    B: createDefaultDeckState("B"),
  });

  public readonly mixer = reactive<MixerState>({
    crossfader: 0,
    crossfaderCurve: "equal-power",
    masterVolume: 1,
    masterVuLeft: 0,
    masterVuRight: 0,
    micEnabled: false,
    micVolume: 0.85,
    micDucking: true,
    automixActive: false,
  });

  constructor(opts?: { onDominantTrackChange?: (payload: NowPlayingPayload | null) => void }) {
    this.onDominantTrackChange = opts?.onDominantTrackChange;
  }

  public ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.mixer.masterVolume;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 256;
    analyserR.fftSize = 256;

    const broadcastDest = ctx.createMediaStreamDestination();

    // Inaudible keep-alive source (-110 dB) so MediaRecorder emits continuous Opus/WebM packets
    // immediately on GO LIVE even while both decks are paused.
    const keepAlive = ctx.createConstantSource();
    keepAlive.offset.value = 0.000003;
    keepAlive.connect(broadcastDest);
    keepAlive.start();

    masterGain.connect(limiter);
    limiter.connect(ctx.destination);
    limiter.connect(broadcastDest);
    limiter.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    this.masterGain = masterGain;
    this.masterLimiter = limiter;
    this.masterAnalyserL = analyserL;
    this.masterAnalyserR = analyserR;
    this.masterDataL = new Uint8Array(analyserL.frequencyBinCount);
    this.masterDataR = new Uint8Array(analyserR.frequencyBinCount);
    this.broadcastDest = broadcastDest;

    this.decksNodes.A = this.createDeckNodes(ctx, masterGain);
    this.decksNodes.B = this.createDeckNodes(ctx, masterGain);
    this.decksNodes.A.buffer = this.deckBuffers.A;
    this.decksNodes.B.buffer = this.deckBuffers.B;
    this.applyCrossfader();
    this.startMeterLoop();
    return ctx;
  }

  private createImpulseResponse(ctx: AudioContext, duration = 1.6, decay = 2.4): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  private createDeckNodes(ctx: AudioContext, masterGain: GainNode): DeckNodes {
    const trimGain = ctx.createGain();
    const eqLow = ctx.createBiquadFilter();
    eqLow.type = "lowshelf";
    eqLow.frequency.value = 320;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = "peaking";
    eqMid.frequency.value = 1000;
    eqMid.Q.value = 0.85;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = "highshelf";
    eqHigh.frequency.value = 3200;

    const filter = ctx.createBiquadFilter();
    filter.type = "allpass";
    filter.frequency.value = 1000;
    filter.Q.value = 1.2;

    const dryGain = ctx.createGain();
    const fxSend = ctx.createGain();
    fxSend.gain.value = 0;
    const fxReturn = ctx.createGain();

    const echoDelay = ctx.createDelay(2.0);
    echoDelay.delayTime.value = 0.375;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.45;
    echoDelay.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoDelay.connect(fxReturn);

    const reverbConvolver = ctx.createConvolver();
    reverbConvolver.buffer = this.createImpulseResponse(ctx);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0;
    reverbConvolver.connect(reverbGain);
    reverbGain.connect(fxReturn);

    const channelGain = ctx.createGain();
    const crossfadeGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;

    trimGain.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(filter);

    filter.connect(dryGain);
    filter.connect(fxSend);
    fxSend.connect(echoDelay);
    fxSend.connect(reverbConvolver);

    dryGain.connect(channelGain);
    fxReturn.connect(channelGain);
    channelGain.connect(analyser);
    channelGain.connect(crossfadeGain);
    crossfadeGain.connect(masterGain);

    return {
      buffer: null,
      source: null,
      startedAtCtxTime: 0,
      offsetAtStart: 0,
      cuePoint: 0,
      trimGain,
      eqLow,
      eqMid,
      eqHigh,
      filter,
      dryGain,
      fxSend,
      fxReturn,
      echoDelay,
      echoFeedback,
      reverbConvolver,
      reverbGain,
      channelGain,
      crossfadeGain,
      analyser,
      analyserData: new Uint8Array(analyser.frequencyBinCount),
    };
  }

  public async loadTrack(deckId: DeckId, track: DjTrack): Promise<void> {
    const deck = this.decks[deckId];

    this.stopSource(deckId);
    deck.loading = true;
    deck.playing = false;
    deck.currentTime = 0;
    deck.track = track;
    deck.hotCues = createDefaultHotCues();
    deck.loop = { active: false, start: null, end: null, beats: 4 };

    try {
      const response = await fetch(track.audioUrl);
      if (!response.ok) throw new Error(`Failed to fetch track (${response.status})`);
      const arr = await response.arrayBuffer();
      const buffer = tryParseWavBuffer(arr) ?? (await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(arr));

      this.deckBuffers[deckId] = buffer;
      const nodes = this.decksNodes[deckId];
      if (nodes) {
        nodes.buffer = buffer;
        nodes.offsetAtStart = 0;
        nodes.cuePoint = 0;
      }

      const analysis = analyzeAudioBuffer(buffer, undefined, track.bpm);
      deck.duration = buffer.duration;
      deck.detectedBpm = analysis.bpm;
      deck.beatOffset = analysis.beatOffset;
      deck.pitchRange = 0.08;
      deck.playbackRate = 1;
      deck.effectiveBpm = deck.detectedBpm;
      deck.waveform = analysis.peaks;
      deck.loading = false;

      // If SYNC was already armed on this deck, immediately sync its BPM to the other deck
      const otherId: DeckId = deckId === "A" ? "B" : "A";
      if (deck.sync && this.decks[otherId].track) {
        this.applySyncFromMaster(otherId, deckId, { alignPhase: false });
      }
    } catch (err) {
      deck.loading = false;
      throw err;
    }
  }

  public play(deckId: DeckId): void {
    this.ensureContext();
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    if (!nodes?.buffer || deck.playing) return;

    const otherId: DeckId = deckId === "A" ? "B" : "A";
    const other = this.decks[otherId];

    // If the other deck is already playing and SYNC is active on this deck, match BPM & beat phase immediately on start!
    let startOffset = deck.currentTime;
    if (other.playing && other.track && deck.sync) {
      this.applySyncFromMaster(otherId, deckId, { alignPhase: false });
      startOffset = this.getPhaseAlignedFollowerTime(otherId, deckId, startOffset);
      deck.currentTime = startOffset;
    }

    this.startSource(deckId, startOffset);
    deck.playing = true;

    // If the other deck is playing and had SYNC armed waiting for this deck, sync the other deck to this deck now!
    if (other.playing && other.track && other.sync && !deck.sync) {
      this.applySyncFromMaster(deckId, otherId, { alignPhase: true });
    }

    this.evaluateNowPlaying();
  }

  public pause(deckId: DeckId): void {
    const deck = this.decks[deckId];
    if (!deck.playing) return;
    deck.currentTime = this.getLiveDeckTime(deckId);
    this.stopSource(deckId);
    deck.playing = false;
    this.evaluateNowPlaying();
  }

  public togglePlay(deckId: DeckId): void {
    if (this.decks[deckId].playing) {
      this.pause(deckId);
    } else {
      this.play(deckId);
    }
  }

  public seek(deckId: DeckId, seconds: number): void {
    const deck = this.decks[deckId];
    const buffer = this.deckBuffers[deckId];
    if (!buffer) return;

    const clamped = Math.max(0, Math.min(deck.duration, seconds));
    deck.currentTime = clamped;
    if (deck.playing) {
      this.startSource(deckId, clamped);
    }
  }

  public triggerCue(deckId: DeckId, pressed: boolean): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    if (!nodes?.buffer) return;

    if (pressed) {
      if (!deck.playing) {
        nodes.cuePoint = deck.currentTime;
        this.startSource(deckId, nodes.cuePoint);
        deck.playing = true;
        deck.cueing = true;
      } else {
        this.pause(deckId);
        this.seek(deckId, nodes.cuePoint);
      }
    } else if (deck.cueing) {
      deck.cueing = false;
      this.pause(deckId);
      this.seek(deckId, nodes.cuePoint);
    }
  }

  public triggerHotCue(deckId: DeckId, index: number, clear = false): void {
    const deck = this.decks[deckId];
    const cue = deck.hotCues[index];
    if (!cue) return;
    if (clear) {
      cue.time = null;
      return;
    }
    if (cue.time === null) {
      cue.time = this.getLiveDeckTime(deckId);
    } else {
      this.seek(deckId, cue.time);
      if (!deck.playing) this.play(deckId);
    }
  }

  public toggleAutoLoop(deckId: DeckId, beats: number): void {
    const deck = this.decks[deckId];
    if (!deck.track || deck.duration <= 0) return;

    // Clicking the active loop beat size exits the loop cleanly
    if (deck.loop.active && deck.loop.beats === beats) {
      this.exitLoop(deckId);
      return;
    }

    const now = this.getLiveDeckTime(deckId);
    const beatSec = 60 / Math.max(30, deck.detectedBpm || 120);

    // Resizing an already-active loop keeps loop.start anchored on its exact beat marker
    if (deck.loop.active && deck.loop.start !== null) {
      const start = deck.loop.start;
      const len = Math.max(0.03, beatSec * beats);
      const end = Math.min(deck.duration, start + len);
      deck.loop = { active: true, start, end, beats };
      if (deck.playing) {
        const loopSpan = Math.max(0.02, end - start);
        const nextPos = now >= start && now < end ? now : start + (((now - start) % loopSpan + loopSpan) % loopSpan);
        deck.currentTime = nextPos;
        this.startSource(deckId, nextPos);
      }
      return;
    }

    // Fresh loop activation: snap loop.start directly onto the beatgrid marker
    const { start, end } = computeQuantizedLoop({
      timeSec: now,
      duration: deck.duration,
      bpm: deck.detectedBpm,
      beatOffset: deck.beatOffset,
      beats,
      isPlaying: deck.playing,
    });

    deck.loop = { active: true, start, end, beats };

    if (!deck.playing) {
      deck.currentTime = start;
      return;
    }

    const otherId: DeckId = deckId === "A" ? "B" : "A";
    const other = this.decks[otherId];
    const phaseLockedWithOther = other.playing && (deck.sync || other.sync);

    if (phaseLockedWithOther) {
      // Preserve live beat phase with the other playing deck while engaging hardware loop at [start, end]
      const loopSpan = Math.max(0.02, end - start);
      const nextPos =
        now >= start && now < end ? now : start + ((((now - start) % loopSpan) + loopSpan) % loopSpan);
      deck.currentTime = nextPos;
      this.startSource(deckId, nextPos);
    } else {
      // Solo deck: jump immediately to the snapped beat marker so the loop starts right on the beat
      deck.currentTime = start;
      this.startSource(deckId, start);
    }
  }

  public setLoopIn(deckId: DeckId): void {
    const deck = this.decks[deckId];
    const now = this.getLiveDeckTime(deckId);
    deck.loop.start = snapToBeatMarker(now, deck.detectedBpm, deck.beatOffset, deck.playing ? "current" : "nearest");
    deck.loop.active = false;
    if (deck.playing) {
      this.startSource(deckId, now);
    }
  }

  public setLoopOut(deckId: DeckId): void {
    const deck = this.decks[deckId];
    const now = this.getLiveDeckTime(deckId);
    if (deck.loop.start === null) return;

    const beatSec = 60 / Math.max(30, deck.detectedBpm || 120);
    let snappedOut = snapToBeatMarker(now, deck.detectedBpm, deck.beatOffset, "nearest");
    if (snappedOut <= deck.loop.start + 0.04) {
      snappedOut = Math.min(deck.duration, deck.loop.start + beatSec);
    }
    const beats = Math.max(0.25, Math.round(((snappedOut - deck.loop.start) / beatSec) * 4) / 4);
    deck.loop.end = Math.min(deck.duration, deck.loop.start + beats * beatSec);
    deck.loop.beats = beats;
    deck.loop.active = true;

    if (deck.playing) {
      const nextPos = now >= deck.loop.start && now < deck.loop.end ? now : deck.loop.start;
      deck.currentTime = nextPos;
      this.startSource(deckId, nextPos);
    }
  }

  public exitLoop(deckId: DeckId): void {
    const deck = this.decks[deckId];
    if (!deck.loop.active) return;
    const now = this.getLiveDeckTime(deckId);
    deck.loop.active = false;
    deck.currentTime = now;
    if (deck.playing) {
      this.startSource(deckId, now);
    }
  }

  public setPlaybackRate(deckId: DeckId, rate: number, fromUser = true): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    const clamped = Math.max(0.25, Math.min(4.0, rate));

    // Auto-expand pitch fader range when rate exceeds current slider bounds
    const absOffset = Math.abs(clamped - 1);
    if (absOffset > deck.pitchRange) {
      deck.pitchRange = absOffset <= 0.16 ? 0.16 : absOffset <= 0.5 ? 0.5 : 1.0;
    }

    if (deck.playing && nodes?.source) {
      deck.currentTime = this.getLiveDeckTime(deckId);
      nodes.offsetAtStart = deck.currentTime;
      nodes.startedAtCtxTime = this.ctx?.currentTime ?? 0;
      nodes.source.playbackRate.setValueAtTime(clamped, nodes.startedAtCtxTime);
    }
    deck.playbackRate = clamped;
    deck.effectiveBpm = Math.round(deck.detectedBpm * clamped * 10) / 10;

    if (fromUser) {
      const otherId: DeckId = deckId === "A" ? "B" : "A";
      const other = this.decks[otherId];
      if (other.sync && other.track && other.detectedBpm > 0 && deck.detectedBpm > 0) {
        // Keep synced partner deck locked to the exact same BPM when master tempo moves
        const exactMasterBpm = deck.detectedBpm * clamped;
        this.setPlaybackRate(otherId, exactMasterBpm / other.detectedBpm, false);
      } else if (deck.sync && !other.sync) {
        // Manual pitch override on a follower deck disengages SYNC
        deck.sync = false;
      }
    }
  }

  public syncDeck(deckId: DeckId): void {
    const otherId: DeckId = deckId === "A" ? "B" : "A";
    const other = this.decks[otherId];
    const deck = this.decks[deckId];

    // Toggle SYNC off if already synced and BPMs already match
    const otherExactBpm = other.detectedBpm * other.playbackRate;
    const myExactBpm = deck.detectedBpm * deck.playbackRate;
    if (deck.sync && (!other.track || Math.abs(otherExactBpm - myExactBpm) < 0.05)) {
      deck.sync = false;
      return;
    }

    deck.sync = true;
    if (!other.track || !deck.track || deck.detectedBpm <= 0 || other.detectedBpm <= 0) return;

    this.applySyncFromMaster(otherId, deckId, {
      alignPhase: other.playing && deck.playing,
    });
  }

  private applySyncFromMaster(masterId: DeckId, followerId: DeckId, opts: { alignPhase: boolean }): void {
    const master = this.decks[masterId];
    const follower = this.decks[followerId];
    if (!master.track || !follower.track || master.detectedBpm <= 0 || follower.detectedBpm <= 0) return;

    const exactMasterBpm = master.detectedBpm * master.playbackRate;
    const targetRate = exactMasterBpm / follower.detectedBpm;
    this.setPlaybackRate(followerId, targetRate, false);

    if (opts.alignPhase && master.playing && follower.playing) {
      const followerNow = this.getLiveDeckTime(followerId);
      const aligned = this.getPhaseAlignedFollowerTime(masterId, followerId, followerNow);
      if (Math.abs(aligned - followerNow) > 0.006) {
        follower.currentTime = aligned;
        this.startSource(followerId, aligned);
      }
    }
  }

  private getPhaseAlignedFollowerTime(masterId: DeckId, followerId: DeckId, followerNow: number): number {
    const master = this.decks[masterId];
    const follower = this.decks[followerId];
    const masterTime = this.getLiveDeckTime(masterId);

    let aligned = computePhaseAlignedTime({
      masterTime,
      masterBpm: master.detectedBpm,
      masterBeatOffset: master.beatOffset,
      followerTime: followerNow,
      followerBpm: follower.detectedBpm,
      followerBeatOffset: follower.beatOffset,
      followerDuration: follower.duration,
    });

    // Keep phase-aligned jump inside an active loop if follower is looping
    if (
      follower.loop.active &&
      follower.loop.start !== null &&
      follower.loop.end !== null &&
      follower.loop.end > follower.loop.start + 0.02
    ) {
      const start = follower.loop.start;
      const span = follower.loop.end - start;
      aligned = start + ((((aligned - start) % span) + span) % span);
    }

    return aligned;
  }

  public nudge(deckId: DeckId, deltaSeconds: number): void {
    const now = this.getLiveDeckTime(deckId);
    this.seek(deckId, now + deltaSeconds);
  }

  public setDeckEq(deckId: DeckId, band: "high" | "mid" | "low", db: number): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    const clamped = Math.max(-24, Math.min(12, db));
    if (band === "high") {
      deck.eqHigh = clamped;
      if (nodes) nodes.eqHigh.gain.value = deck.killHigh ? -40 : clamped;
    } else if (band === "mid") {
      deck.eqMid = clamped;
      if (nodes) nodes.eqMid.gain.value = deck.killMid ? -40 : clamped;
    } else {
      deck.eqLow = clamped;
      if (nodes) nodes.eqLow.gain.value = deck.killLow ? -40 : clamped;
    }
  }

  public toggleEqKill(deckId: DeckId, band: "high" | "mid" | "low"): void {
    const deck = this.decks[deckId];
    if (band === "high") {
      deck.killHigh = !deck.killHigh;
      this.setDeckEq(deckId, "high", deck.eqHigh);
    } else if (band === "mid") {
      deck.killMid = !deck.killMid;
      this.setDeckEq(deckId, "mid", deck.eqMid);
    } else {
      deck.killLow = !deck.killLow;
      this.setDeckEq(deckId, "low", deck.eqLow);
    }
  }

  public setDeckGain(deckId: DeckId, gain: number): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    deck.gain = Math.max(0, Math.min(2, gain));
    if (nodes) nodes.trimGain.gain.value = deck.gain;
  }

  public setDeckFilter(deckId: DeckId, value: number): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    const v = Math.max(-1, Math.min(1, value));
    deck.filter = v;
    if (!nodes) return;

    if (Math.abs(v) < 0.04) {
      nodes.filter.type = "allpass";
      nodes.filter.Q.value = 1;
    } else if (v < 0) {
      nodes.filter.type = "lowpass";
      const norm = 1 + v; // 0..1
      nodes.filter.frequency.value = 180 * Math.pow(100, norm);
      nodes.filter.Q.value = 2.5;
    } else {
      nodes.filter.type = "highpass";
      nodes.filter.frequency.value = 40 * Math.pow(200, v);
      nodes.filter.Q.value = 2.5;
    }
  }

  public setChannelFader(deckId: DeckId, value: number): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    deck.channelFader = Math.max(0, Math.min(1, value));
    if (nodes) nodes.channelGain.gain.value = deck.channelFader;
    this.evaluateNowPlaying();
  }

  public setFx(deckId: DeckId, patch: Partial<{ enabled: boolean; type: FxType; wet: number; param: number }>): void {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    if (patch.enabled !== undefined) deck.fxEnabled = patch.enabled;
    if (patch.type !== undefined) deck.fxType = patch.type;
    if (patch.wet !== undefined) deck.fxWet = Math.max(0, Math.min(1, patch.wet));
    if (patch.param !== undefined) deck.fxParam = Math.max(0, Math.min(1, patch.param));

    if (!nodes) return;
    if (!deck.fxEnabled) {
      nodes.fxSend.gain.value = 0;
      nodes.reverbGain.gain.value = 0;
      nodes.echoFeedback.gain.value = 0;
      return;
    }

    nodes.fxSend.gain.value = deck.fxWet;
    if (deck.fxType === "echo") {
      nodes.echoDelay.delayTime.value = 0.12 + deck.fxParam * 0.65;
      nodes.echoFeedback.gain.value = 0.25 + deck.fxParam * 0.55;
      nodes.reverbGain.gain.value = 0;
    } else if (deck.fxType === "reverb") {
      nodes.reverbGain.gain.value = 0.6 + deck.fxParam * 0.6;
      nodes.echoFeedback.gain.value = 0;
    } else {
      nodes.echoDelay.delayTime.value = 0.03 + deck.fxParam * 0.15;
      nodes.echoFeedback.gain.value = 0.4;
      nodes.reverbGain.gain.value = 0.25;
    }
  }

  public setCrossfader(value: number): void {
    this.mixer.crossfader = Math.max(-1, Math.min(1, value));
    this.applyCrossfader();
    this.evaluateNowPlaying();
  }

  public setCrossfaderCurve(curve: CrossfaderCurve): void {
    this.mixer.crossfaderCurve = curve;
    this.applyCrossfader();
  }

  public setMasterVolume(value: number): void {
    this.mixer.masterVolume = Math.max(0, Math.min(1.5, value));
    if (this.masterGain) {
      this.masterGain.gain.value = this.mixer.masterVolume;
    }
  }

  public async toggleMic(): Promise<void> {
    const ctx = this.ensureContext();
    if (this.mixer.micEnabled) {
      this.micStream?.getTracks().forEach((t) => t.stop());
      this.micSource?.disconnect();
      this.micGain?.disconnect();
      this.micStream = null;
      this.micSource = null;
      this.micGain = null;
      this.mixer.micEnabled = false;
      this.applyMasterDucking(false);
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const src = ctx.createMediaStreamSource(stream);
    const gain = ctx.createGain();
    gain.gain.value = this.mixer.micVolume;
    src.connect(gain);
    if (this.masterLimiter) gain.connect(this.masterLimiter);

    this.micStream = stream;
    this.micSource = src;
    this.micGain = gain;
    this.mixer.micEnabled = true;
    this.applyMasterDucking(this.mixer.micDucking);
  }

  private applyMasterDucking(duck: boolean): void {
    if (!this.masterGain || !this.ctx) return;
    const target = duck ? this.mixer.masterVolume * 0.3 : this.mixer.masterVolume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  public triggerSamplePad(padIndex: number): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const presets = [
      { type: "sawtooth" as OscillatorType, f1: 440, f2: 880, dur: 0.45 }, // Airhorn-ish
      { type: "sine" as OscillatorType, f1: 150, f2: 45, dur: 0.35 },     // Sub drop
      { type: "triangle" as OscillatorType, f1: 800, f2: 200, dur: 0.25 }, // Laser
      { type: "square" as OscillatorType, f1: 220, f2: 220, dur: 0.15 },   // Perc
      { type: "sine" as OscillatorType, f1: 300, f2: 1200, dur: 0.6 },   // Riser
      { type: "triangle" as OscillatorType, f1: 523, f2: 659, dur: 0.3 },  // Chime
      { type: "sawtooth" as OscillatorType, f1: 110, f2: 55, dur: 0.5 },   // Bass hit
      { type: "sine" as OscillatorType, f1: 1000, f2: 1000, dur: 0.12 }, // Beep
    ];
    const p = presets[padIndex % presets.length];
    osc.type = p.type;
    osc.frequency.setValueAtTime(p.f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, p.f2), now + p.dur);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + p.dur + 0.02);
  }

  public toggleAutomix(): void {
    if (this.mixer.automixActive) {
      if (this.automixTimer !== null) window.clearInterval(this.automixTimer);
      this.automixTimer = null;
      this.mixer.automixActive = false;
      return;
    }
    this.mixer.automixActive = true;
    const target = this.mixer.crossfader <= 0 ? 1 : -1;
    const otherDeck: DeckId = target === 1 ? "B" : "A";
    if (!this.decks[otherDeck].playing && this.decks[otherDeck].track) {
      this.play(otherDeck);
    }
    const step = (target - this.mixer.crossfader) / 40;
    this.automixTimer = window.setInterval(() => {
      const next = this.mixer.crossfader + step;
      if ((step > 0 && next >= target) || (step < 0 && next <= target)) {
        this.setCrossfader(target);
        if (this.automixTimer !== null) window.clearInterval(this.automixTimer);
        this.automixTimer = null;
        this.mixer.automixActive = false;
      } else {
        this.setCrossfader(next);
      }
    }, 100);
  }

  public startLiveBroadcast(wsUrl: string, bitrateKbps = 192): Promise<void> {
    this.ensureContext();
    if (!this.broadcastDest) return Promise.reject(new Error("Audio destination unavailable"));

    return new Promise((resolve, reject) => {
      const resolvedUrl = wsUrl.startsWith("http://")
        ? wsUrl.replace("http://", "ws://")
        : wsUrl.startsWith("https://")
          ? wsUrl.replace("https://", "wss://")
          : wsUrl.startsWith("/")
            ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}${wsUrl}`
            : wsUrl;

      const ws = new WebSocket(resolvedUrl);
      ws.binaryType = "arraybuffer";
      this.liveWs = ws;

      ws.addEventListener("open", () => {
        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm";
        const recorder = new MediaRecorder(this.broadcastDest!.stream, {
          mimeType,
          audioBitsPerSecond: bitrateKbps * 1000,
        });
        this.mediaRecorder = recorder;
        recorder.addEventListener("dataavailable", (e) => {
          if (e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
            void e.data.arrayBuffer().then((buf) => {
              if (ws.readyState === WebSocket.OPEN) ws.send(buf);
            });
          }
        });
        recorder.start(250);
        this.evaluateNowPlaying(true);
        resolve();
      });

      ws.addEventListener("error", () => {
        reject(new Error("Failed to connect live audio stream to streamer"));
      });
    });
  }

  public stopLiveBroadcast(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      this.mediaRecorder.stop();
    }
    this.mediaRecorder = null;
    if (this.liveWs) {
      this.liveWs.close();
      this.liveWs = null;
    }
  }

  private applyCrossfader(): void {
    const x = (this.mixer.crossfader + 1) / 2; // 0 (A) .. 1 (B)
    let gainA = 1;
    let gainB = 1;

    if (this.mixer.crossfaderCurve === "equal-power") {
      gainA = Math.cos(x * Math.PI * 0.5);
      gainB = Math.sin(x * Math.PI * 0.5);
    } else if (this.mixer.crossfaderCurve === "linear") {
      gainA = 1 - x;
      gainB = x;
    } else {
      gainA = x > 0.95 ? 0 : 1;
      gainB = x < 0.05 ? 0 : 1;
    }

    if (this.decksNodes.A) this.decksNodes.A.crossfadeGain.gain.value = gainA;
    if (this.decksNodes.B) this.decksNodes.B.crossfadeGain.gain.value = gainB;
  }

  private startSource(deckId: DeckId, offsetSeconds: number): void {
    const ctx = this.ctx;
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    if (!ctx || !nodes?.buffer) return;

    this.stopSource(deckId);
    const src = ctx.createBufferSource();
    src.buffer = nodes.buffer;
    src.playbackRate.value = deck.playbackRate;

    // Sample-accurate Web Audio hardware looping locked to beatgrid markers
    if (
      deck.loop.active &&
      deck.loop.start !== null &&
      deck.loop.end !== null &&
      deck.loop.end > deck.loop.start + 0.015
    ) {
      src.loop = true;
      src.loopStart = Math.max(0, deck.loop.start);
      src.loopEnd = Math.min(nodes.buffer.duration, deck.loop.end);
    }

    src.connect(nodes.trimGain);

    const safeOffset = Math.max(0, Math.min(nodes.buffer.duration - 0.01, offsetSeconds));
    nodes.source = src;
    nodes.offsetAtStart = safeOffset;
    nodes.startedAtCtxTime = ctx.currentTime;

    src.onended = () => {
      if (nodes.source === src && deck.playing && !src.loop) {
        deck.playing = false;
        deck.currentTime = 0;
        nodes.source = null;
        this.evaluateNowPlaying();
      }
    };
    src.start(0, safeOffset);
  }

  private stopSource(deckId: DeckId): void {
    const nodes = this.decksNodes[deckId];
    if (nodes?.source) {
      const old = nodes.source;
      nodes.source = null;
      old.onended = null;
      try {
        old.stop();
      } catch {
        // Ignore already stopped
      }
      old.disconnect();
    }
  }

  private getLiveDeckTime(deckId: DeckId): number {
    const deck = this.decks[deckId];
    const nodes = this.decksNodes[deckId];
    if (!deck.playing || !this.ctx || !nodes) return deck.currentTime;
    const elapsed = (this.ctx.currentTime - nodes.startedAtCtxTime) * deck.playbackRate;
    const raw = nodes.offsetAtStart + Math.max(0, elapsed);

    if (
      deck.loop.active &&
      deck.loop.start !== null &&
      deck.loop.end !== null &&
      deck.loop.end > deck.loop.start + 0.015
    ) {
      if (raw >= deck.loop.start) {
        const span = deck.loop.end - deck.loop.start;
        return deck.loop.start + ((raw - deck.loop.start) % span);
      }
      return raw;
    }

    return Math.min(deck.duration, raw);
  }

  private startMeterLoop(): void {
    if (this.rafId !== null) return;
    const tick = () => {
      (["A", "B"] as DeckId[]).forEach((id) => {
        const deck = this.decks[id];
        const nodes = this.decksNodes[id];
        if (deck.playing && nodes) {
          deck.currentTime = this.getLiveDeckTime(id);
        }
        if (nodes) {
          nodes.analyser.getByteTimeDomainData(nodes.analyserData);
          deck.vuLevel = computePeak(nodes.analyserData);
        }
      });

      if (this.masterAnalyserL && this.masterDataL) {
        this.masterAnalyserL.getByteTimeDomainData(this.masterDataL);
        this.mixer.masterVuLeft = computePeak(this.masterDataL);
      }
      if (this.masterAnalyserR && this.masterDataR) {
        this.masterAnalyserR.getByteTimeDomainData(this.masterDataR);
        this.mixer.masterVuRight = computePeak(this.masterDataR);
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public evaluateNowPlaying(force = false): void {
    if (!this.onDominantTrackChange) return;
    const a = this.decks.A;
    const b = this.decks.B;
    const weightA = (a.playing && a.track ? a.channelFader : 0) * (1 - Math.max(0, this.mixer.crossfader));
    const weightB = (b.playing && b.track ? b.channelFader : 0) * (1 + Math.min(0, this.mixer.crossfader));

    const winner = weightA >= weightB ? (weightA > 0 ? a.track : null) : (weightB > 0 ? b.track : null);
    const key = winner ? `${winner.id}:${winner.title}:${winner.artist}` : "none";
    if (!force && key === this.lastNowPlayingKey) return;
    this.lastNowPlayingKey = key;

    this.onDominantTrackChange(
      winner
        ? {
            id: winner.isLocal ? undefined : winner.id,
            title: winner.title,
            artist: winner.artist,
            album: winner.album,
            durationSeconds: winner.durationSeconds,
            hasCover: Boolean(winner.coverUrl && !winner.isLocal),
          }
        : null,
    );
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.automixTimer !== null) clearInterval(this.automixTimer);
    this.stopLiveBroadcast();
    this.stopSource("A");
    this.stopSource("B");
    this.micStream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
  }
}

function computePeak(data: Uint8Array): number {
  let max = 0;
  for (let i = 0; i < data.length; i += 2) {
    const v = Math.abs(data[i] - 128) / 128;
    if (v > max) max = v;
  }
  return Math.min(1, max * 1.4);
}

/** Fast zero-latency 16-bit PCM WAV parser so WAV files decode instantaneously without waiting on browser audio threads. */
function tryParseWavBuffer(arr: ArrayBuffer): AudioBuffer | null {
  if (arr.byteLength < 44) return null;
  const v = new DataView(arr);
  if (v.getUint32(0, false) !== 0x52494646 || v.getUint32(8, false) !== 0x57415645) return null;
  const format = v.getUint16(20, true);
  const channels = v.getUint16(22, true);
  const sampleRate = v.getUint32(24, true);
  const bitsPerSample = v.getUint16(34, true);
  if (format !== 1 || bitsPerSample !== 16 || (channels !== 1 && channels !== 2)) return null;
  const dataBytes = v.getUint32(40, true);
  const frames = Math.min(Math.floor((arr.byteLength - 44) / (channels * 2)), Math.floor(dataBytes / (channels * 2)));
  if (frames <= 0) return null;

  const buf = new AudioBuffer({ length: frames, numberOfChannels: channels, sampleRate });
  const ch0 = buf.getChannelData(0);
  const ch1 = channels > 1 ? buf.getChannelData(1) : null;
  let off = 44;
  for (let i = 0; i < frames; i++) {
    ch0[i] = v.getInt16(off, true) / 32768;
    if (ch1) ch1[i] = v.getInt16(off + 2, true) / 32768;
    off += channels * 2;
  }
  return buf;
}
