export type DeckId = "A" | "B";

export type ViewMode = "pro" | "vinyl";

export type CrossfaderCurve = "equal-power" | "linear" | "cut";

export type FxType = "echo" | "reverb" | "filter" | "flanger" | "bitcrush";

export interface DjTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  durationSeconds: number;
  bpm?: number | null;
  musicalKey?: string | null;
  coverUrl?: string | null;
  audioUrl: string;
  isLocal?: boolean;
}

export interface DjPlaylist {
  id: string;
  name: string;
  trackCount?: number;
}

export interface HotCue {
  index: number;
  time: number | null;
  color: string;
  label?: string;
}

export interface LoopState {
  active: boolean;
  start: number | null;
  end: number | null;
  beats: number;
}

export interface WaveformPeaks {
  /** Number of peak buckets (e.g. 1600) */
  length: number;
  /** Low-frequency energy [0..1] */
  low: Float32Array;
  /** Mid-frequency energy [0..1] */
  mid: Float32Array;
  /** High-frequency energy [0..1] */
  high: Float32Array;
  /** Overall RMS peak [0..1] */
  all: Float32Array;
}

export interface DeckState {
  id: DeckId;
  track: DjTrack | null;
  loading: boolean;
  playing: boolean;
  cueing: boolean;
  currentTime: number;
  duration: number;
  detectedBpm: number;
  beatOffset: number;
  effectiveBpm: number;
  playbackRate: number;
  pitchRange: number;
  keyLock: boolean;
  sync: boolean;
  slipMode: boolean;
  gain: number;
  eqHigh: number;
  eqMid: number;
  eqLow: number;
  killHigh: boolean;
  killMid: boolean;
  killLow: boolean;
  filter: number; // -1 (LPF) .. 0 (bypass) .. +1 (HPF)
  channelFader: number; // 0 .. 1
  headphoneCue: boolean;
  vuLevel: number; // 0 .. 1
  hotCues: HotCue[];
  loop: LoopState;
  fxEnabled: boolean;
  fxType: FxType;
  fxWet: number; // 0 .. 1
  fxParam: number; // 0 .. 1
  waveform: WaveformPeaks | null;
}

export interface MixerState {
  crossfader: number; // -1 (Deck A) .. 0 (Center) .. +1 (Deck B)
  crossfaderCurve: CrossfaderCurve;
  masterVolume: number; // 0 .. 1.5
  masterVuLeft: number;
  masterVuRight: number;
  micEnabled: boolean;
  micVolume: number;
  micDucking: boolean;
  automixActive: boolean;
}

export interface NowPlayingPayload {
  id?: string;
  title: string;
  artist?: string | null;
  album?: string | null;
  durationSeconds?: number | null;
  hasCover?: boolean;
}

export interface LiveSessionInfo {
  ingestWsUrl: string;
  stationId: string;
  stationName: string;
  audioBitrateKbps: number;
}

export interface DjLibraryAdapter {
  listPlaylists: () => Promise<DjPlaylist[]>;
  listTracks: (opts: { playlistId?: string; search?: string; limit?: number; offset?: number }) => Promise<{
    tracks: DjTrack[];
    total: number;
  }>;
  resolveAudioUrl?: (track: DjTrack) => Promise<string>;
  resolveFallbackAudioUrl?: (track: DjTrack) => Promise<string>;
}

export interface DjBroadcastAdapter {
  stationId: string;
  stationName: string;
  startLiveSession: () => Promise<LiveSessionInfo>;
  pushNowPlaying: (payload: NowPlayingPayload | null) => Promise<void>;
}

export interface DjStudioConfig {
  allowMicrophone?: boolean;
  allowMidi?: boolean;
  allowSampler?: boolean;
  allowDemoSynth?: boolean;
  defaultViewMode?: ViewMode;
  defaultCrossfaderCurve?: CrossfaderCurve;
  defaultQuantize?: boolean;
  defaultKeyLock?: boolean;
  broadcastBitrateKbps?: number;
}
