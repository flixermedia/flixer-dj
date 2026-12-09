<script setup lang="ts">
import { Cable, Disc3, Grid, Layers, Mic, MicOff, Radio, Volume2 } from "lucide-vue-next";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { DjAudioEngine } from "../audio/DjAudioEngine";
import { MidiController } from "../midi/MidiController";
import type { DeckId, DjBroadcastAdapter, DjLibraryAdapter, DjStudioConfig, DjTrack, ViewMode } from "../types/dj";
import CenterMixer from "./CenterMixer.vue";
import DeckHeaderBar from "./DeckHeaderBar.vue";
import DeckUnit from "./DeckUnit.vue";
import LibraryBrowser from "./LibraryBrowser.vue";
import MidiModal from "./MidiModal.vue";
import SamplerPanel from "./SamplerPanel.vue";
import WaveformDisplay from "./WaveformDisplay.vue";

const props = withDefaults(
  defineProps<{
    stationName?: string;
    library?: DjLibraryAdapter;
    broadcast?: DjBroadcastAdapter;
    initialTracks?: DjTrack[];
    initialCrateId?: string;
    canBroadcast?: boolean;
    studioConfig?: DjStudioConfig;
  }>(),
  {
    canBroadcast: true,
  },
);

const viewMode = ref<ViewMode>(props.studioConfig?.defaultViewMode ?? "pro");
const showSampler = ref(false);
const showMidiModal = ref(false);
const isLive = ref(false);
const isPreviewLive = ref(false);
const connectingLive = ref(false);
const liveError = ref<string | null>(null);
const liveSeconds = ref(0);
const droppedLocalTracks = ref<DjTrack[]>([]);
let liveTimer: number | undefined;

const engine = new DjAudioEngine({
  onDominantTrackChange: (payload) => {
    if (isLive.value && props.broadcast) {
      void props.broadcast.pushNowPlaying(payload).catch(() => undefined);
    }
  },
});

if (props.studioConfig?.defaultCrossfaderCurve) {
  engine.setCrossfaderCurve(props.studioConfig.defaultCrossfaderCurve);
}
if (typeof props.studioConfig?.defaultKeyLock === "boolean") {
  engine.decks.A.keyLock = props.studioConfig.defaultKeyLock;
  engine.decks.B.keyLock = props.studioConfig.defaultKeyLock;
}

const midi = new MidiController(engine);

async function handleLoad(deckId: DeckId, track: DjTrack) {
  liveError.value = null;
  try {
    let resolved = track;
    if (!track.isLocal && !track.audioUrl && props.library?.resolveAudioUrl) {
      const audioUrl = await props.library.resolveAudioUrl(track);
      resolved = { ...track, audioUrl };
    }
    try {
      await engine.loadTrack(deckId, resolved);
    } catch (decodeErr) {
      if (!track.isLocal && props.library?.resolveFallbackAudioUrl) {
        const fallbackUrl = await props.library.resolveFallbackAudioUrl(track);
        await engine.loadTrack(deckId, { ...track, audioUrl: fallbackUrl });
      } else {
        throw decodeErr;
      }
    }

    // Populate musical djay Pro 6 section Hot Cues anchored on exact bar/beat markers
    const deck = engine.decks[deckId];
    if (deck.duration > 16) {
      const beatSec = 60 / Math.max(30, deck.detectedBpm || 120);
      const barSec = beatSec * 4;
      const presetBars = [0, 4, 8, 12];
      const labels = ["Intro", "Groove", "Buildup", "Drop"];
      presetBars.forEach((bar, i) => {
        const t = (deck.beatOffset || 0) + bar * barSec;
        if (t < deck.duration - 1) {
          deck.hotCues[i].time = t;
          deck.hotCues[i].label = labels[i];
        }
      });
    }
  } catch (err) {
    liveError.value = err instanceof Error ? err.message : "Failed to load track";
  }
}

function handleDropTrack(deckId: DeckId, track: DjTrack, importedFiles: DjTrack[]) {
  if (importedFiles.length > 0) {
    droppedLocalTracks.value = [...importedFiles, ...droppedLocalTracks.value];
  }
  void handleLoad(deckId, track);
}

onMounted(async () => {
  void midi.connect();
  if (props.initialTracks && props.initialTracks.length >= 2) {
    await Promise.allSettled([
      handleLoad("A", props.initialTracks[0]),
      handleLoad("B", props.initialTracks[1]),
    ]);
  }
});

async function toggleGoLive() {
  liveError.value = null;
  if (isLive.value || isPreviewLive.value) {
    engine.stopLiveBroadcast();
    isLive.value = false;
    isPreviewLive.value = false;
    window.clearInterval(liveTimer);
    liveSeconds.value = 0;
    if (props.broadcast) {
      void props.broadcast.pushNowPlaying(null).catch(() => undefined);
    }
    return;
  }

  if (!props.broadcast) {
    // Standalone Studio Preview mode
    engine.ensureContext();
    isPreviewLive.value = true;
    liveSeconds.value = 0;
    liveTimer = window.setInterval(() => {
      liveSeconds.value += 1;
    }, 1000);
    return;
  }

  connectingLive.value = true;
  try {
    const session = await props.broadcast.startLiveSession();
    await engine.startLiveBroadcast(session.ingestWsUrl, session.audioBitrateKbps);
    isLive.value = true;
    liveSeconds.value = 0;
    liveTimer = window.setInterval(() => {
      liveSeconds.value += 1;
    }, 1000);
  } catch (err) {
    liveError.value = err instanceof Error ? err.message : "Failed to go live";
  } finally {
    connectingLive.value = false;
  }
}

function formatLiveTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

onBeforeUnmount(() => {
  window.clearInterval(liveTimer);
  midi.dispose();
  engine.dispose();
});
</script>

<template>
  <div class="flixer-dj-root h-screen w-full flex flex-col overflow-hidden bg-[#080811] text-[#f3f2f8]">
    <!-- TOP DJAY PRO STUDIO CHROME BAR -->
    <header class="h-10 px-3 bg-[#11101a] border-b border-[#262336] flex items-center justify-between gap-3 shrink-0">
      <!-- Left: View Mode Switcher & Sampler -->
      <div class="flex items-center gap-2">
        <div class="flex items-center bg-[#080810] border border-[#262336] rounded-md p-0.5">
          <button
            type="button"
            class="px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
            :class="viewMode === 'pro' ? 'bg-[#26233a] text-white shadow' : 'text-[#8e89a6] hover:text-white'"
            @click="viewMode = 'pro'"
          >
            <Layers class="w-3.5 h-3.5 text-[#a789ff]" /> Pro
          </button>
          <button
            type="button"
            class="px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
            :class="viewMode === 'vinyl' ? 'bg-[#26233a] text-white shadow' : 'text-[#8e89a6] hover:text-white'"
            @click="viewMode = 'vinyl'"
          >
            <Disc3 class="w-3.5 h-3.5 text-[#4bd9e8]" /> Turntables
          </button>
        </div>

        <button
          v-if="studioConfig?.allowSampler !== false"
          type="button"
          class="px-2.5 py-1 rounded-md text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition"
          :class="
            showSampler
              ? 'bg-[#26233a] border-[#a789ff]/60 text-[#a789ff]'
              : 'bg-[#080810] border-[#262336] text-[#8e89a6] hover:text-white'
          "
          @click="showSampler = !showSampler"
        >
          <Grid class="w-3 h-3" />
          <span class="hidden sm:inline">Sampler</span>
        </button>
      </div>

      <!-- Center: Flixer DJ Brand + Master Output Level -->
      <div class="flex items-center gap-3">
        <div class="flex items-center gap-1.5">
          <span class="text-sm font-black tracking-tight text-white">flixer</span>
          <span class="px-1.5 py-0.5 rounded bg-gradient-to-r from-[#7645d7] to-[#5366e7] text-[10px] font-black tracking-widest text-white">
            DJ PRO
          </span>
          <span
            v-if="stationName || broadcast?.stationName"
            class="text-[11px] font-medium text-[#8e89a6] hidden md:inline ml-1"
          >
            • {{ stationName || broadcast?.stationName }}
          </span>
        </div>

        <div class="hidden lg:flex items-center gap-2 pl-3 border-l border-[#262336]">
          <Volume2 class="w-3.5 h-3.5 text-[#8e89a6]" />
          <input
            type="range"
            min="0"
            max="1.5"
            step="0.01"
            :value="engine.mixer.masterVolume"
            class="w-20 accent-[#a789ff] cursor-pointer h-1"
            @input="engine.setMasterVolume(Number(($event.target as HTMLInputElement).value))"
          />
          <div class="flex flex-col gap-[2px] w-16">
            <div class="h-1 bg-[#07070e] rounded-full overflow-hidden">
              <div
                class="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500 transition-all duration-75"
                :style="{ width: `${Math.round(engine.mixer.masterVuLeft * 100)}%` }"
              />
            </div>
            <div class="h-1 bg-[#07070e] rounded-full overflow-hidden">
              <div
                class="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-red-500 transition-all duration-75"
                :style="{ width: `${Math.round(engine.mixer.masterVuRight * 100)}%` }"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Right: MIDI, Mic & Live Broadcast Button -->
      <div class="flex items-center gap-2">
        <button
          v-if="studioConfig?.allowMidi !== false"
          type="button"
          class="px-2.5 py-1 rounded-md text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition"
          :class="
            midi.state.connected
              ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
              : 'bg-[#080810] border-[#262336] text-[#8e89a6] hover:text-white'
          "
          title="Configure Hardware MIDI Controller & MIDI Learn"
          @click="showMidiModal = true"
        >
          <Cable class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">MIDI</span>
        </button>

        <button
          v-if="studioConfig?.allowMicrophone !== false"
          type="button"
          class="px-2.5 py-1 rounded-md text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition"
          :class="
            engine.mixer.micEnabled
              ? 'bg-red-500/20 border-red-500 text-red-300'
              : 'bg-[#080810] border-[#262336] text-[#8e89a6] hover:text-white'
          "
          @click="engine.toggleMic()"
        >
          <Mic v-if="engine.mixer.micEnabled" class="w-3.5 h-3.5" />
          <MicOff v-else class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Mic</span>
        </button>

        <button
          v-if="canBroadcast && broadcast"
          type="button"
          :disabled="connectingLive"
          class="px-3 py-1 rounded-md text-[11px] font-extrabold tracking-wider flex items-center gap-1.5 border transition cursor-pointer disabled:opacity-60"
          :class="
            isLive || isPreviewLive
              ? 'bg-red-600 border-red-400 text-white shadow-[0_0_14px_rgba(239,68,68,0.5)]'
              : 'bg-gradient-to-r from-[#7645d7] to-[#5366e7] border-[#a789ff] text-white hover:brightness-110'
          "
          @click="toggleGoLive"
        >
          <Radio class="w-3.5 h-3.5" />
          {{
            connectingLive
              ? "CONNECTING…"
              : isLive
                ? `ON AIR • ${formatLiveTime(liveSeconds)}`
                : isPreviewLive
                  ? `REC PREVIEW • ${formatLiveTime(liveSeconds)}`
                  : "GO LIVE"
          }}
        </button>
      </div>
    </header>

    <!-- Error Toast Banner -->
    <div
      v-if="liveError"
      class="bg-red-500/15 border-b border-red-500/40 px-4 py-1 text-xs text-red-300 flex items-center justify-between shrink-0"
    >
      <span>{{ liveError }}</span>
      <button type="button" class="underline cursor-pointer" @click="liveError = null">Dismiss</button>
    </div>

    <!-- FULL-WIDTH STACKED DUAL RGB WAVEFORMS (djay PRO 6) -->
    <WaveformDisplay
      :deck-a="engine.decks.A"
      :deck-b="engine.decks.B"
      @seek="(id, sec) => engine.seek(id, sec)"
      @drop-track="handleDropTrack"
    />

    <!-- DECK INFO STRIPS + MINI OVERVIEW WAVEFORMS + BEAT PHASE BRIDGE -->
    <DeckHeaderBar
      :deck-a="engine.decks.A"
      :deck-b="engine.decks.B"
      @seek="(id, sec) => engine.seek(id, sec)"
      @drop-track="handleDropTrack"
    />

    <!-- MAIN HARDWARE DECKS + CENTER MIXER -->
    <div class="p-2 bg-[#0b0a12] grid grid-cols-1 lg:grid-cols-[1fr_244px_1fr] gap-2 shrink-0">
      <DeckUnit
        :deck="engine.decks.A"
        :view-mode="viewMode"
        @toggle-play="(id) => engine.togglePlay(id)"
        @cue="(id, p) => engine.triggerCue(id, p)"
        @sync="(id) => engine.syncDeck(id)"
        @hot-cue="(id, i, c) => engine.triggerHotCue(id, i, c)"
        @auto-loop="(id, b) => engine.toggleAutoLoop(id, b)"
        @loop-in="(id) => engine.setLoopIn(id)"
        @loop-out="(id) => engine.setLoopOut(id)"
        @loop-exit="(id) => engine.exitLoop(id)"
        @rate="(id, r) => engine.setPlaybackRate(id, r)"
        @nudge="(id, d) => engine.nudge(id, d)"
        @fx="(id, patch) => engine.setFx(id, patch)"
        @toggle-keylock="(id) => (engine.decks[id].keyLock = !engine.decks[id].keyLock)"
        @drop-track="handleDropTrack"
      />

      <CenterMixer
        :deck-a="engine.decks.A"
        :deck-b="engine.decks.B"
        :mixer="engine.mixer"
        @gain="(id, v) => engine.setDeckGain(id, v)"
        @eq="(id, b, db) => engine.setDeckEq(id, b, db)"
        @kill="(id, b) => engine.toggleEqKill(id, b)"
        @filter="(id, v) => engine.setDeckFilter(id, v)"
        @fader="(id, v) => engine.setChannelFader(id, v)"
        @cue-hp="(id) => (engine.decks[id].headphoneCue = !engine.decks[id].headphoneCue)"
        @crossfader="(v) => engine.setCrossfader(v)"
        @curve="(c) => engine.setCrossfaderCurve(c)"
        @automix="() => engine.toggleAutomix()"
      />

      <DeckUnit
        :deck="engine.decks.B"
        :view-mode="viewMode"
        @toggle-play="(id) => engine.togglePlay(id)"
        @cue="(id, p) => engine.triggerCue(id, p)"
        @sync="(id) => engine.syncDeck(id)"
        @hot-cue="(id, i, c) => engine.triggerHotCue(id, i, c)"
        @auto-loop="(id, b) => engine.toggleAutoLoop(id, b)"
        @loop-in="(id) => engine.setLoopIn(id)"
        @loop-out="(id) => engine.setLoopOut(id)"
        @loop-exit="(id) => engine.exitLoop(id)"
        @rate="(id, r) => engine.setPlaybackRate(id, r)"
        @nudge="(id, d) => engine.nudge(id, d)"
        @fx="(id, patch) => engine.setFx(id, patch)"
        @toggle-keylock="(id) => (engine.decks[id].keyLock = !engine.decks[id].keyLock)"
        @drop-track="handleDropTrack"
      />
    </div>

    <!-- OPTIONAL 8-PAD SAMPLER STRIP -->
    <SamplerPanel v-if="showSampler && studioConfig?.allowSampler !== false" @trigger="(idx) => engine.triggerSamplePad(idx)" />

    <!-- BOTTOM MUSIC LIBRARY & PLAYLIST CRATES -->
    <LibraryBrowser
      :library="library"
      :initial-tracks="initialTracks"
      :extra-local-tracks="droppedLocalTracks"
      :initial-crate-id="initialCrateId"
      :loaded-deck-a-id="engine.decks.A.track?.id"
      :loaded-deck-b-id="engine.decks.B.track?.id"
      :automix-active="engine.mixer.automixActive"
      @load="handleLoad"
      @toggle-automix="engine.toggleAutomix()"
    />

    <!-- HARDWARE MIDI MODAL -->
    <MidiModal v-if="showMidiModal" :midi="midi" @close="showMidiModal = false" />
  </div>
</template>
