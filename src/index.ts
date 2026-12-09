import "./styles/theme.css";

export { default as FlixerDjApp } from "./components/FlixerDjApp.vue";
export { DjAudioEngine } from "./audio/DjAudioEngine";
export { MidiController, MIDI_ACTIONS, createDefaultMidiBindings } from "./midi/MidiController";
export type { MidiActionId, MidiActionMeta, MidiBinding, MidiDeviceInfo } from "./midi/MidiController";
export { createStandaloneDemoTracks } from "./audio/DemoSynth";
export {
  analyzeAudioBuffer,
  computePhaseAlignedTime,
  computeQuantizedLoop,
  estimateBeatOffset,
  estimateBpm,
  snapToBeatMarker,
} from "./audio/WaveformAnalyzer";
export type {
  CrossfaderCurve,
  DeckId,
  DeckState,
  DjBroadcastAdapter,
  DjLibraryAdapter,
  DjPlaylist,
  DjStudioConfig,
  DjTrack,
  FxType,
  HotCue,
  LiveSessionInfo,
  LoopState,
  MixerState,
  NowPlayingPayload,
  ViewMode,
  WaveformPeaks,
} from "./types/dj";
