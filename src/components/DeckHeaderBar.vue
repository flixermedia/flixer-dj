<script setup lang="ts">
import { Disc3 } from "lucide-vue-next";
import { computed, ref } from "vue";
import type { DeckId, DeckState, DjTrack } from "../types/dj";
import { extractDroppedTracks, hasDraggableTrackOrFile } from "../utils/dragDrop";

const props = defineProps<{
  deckA: DeckState;
  deckB: DeckState;
}>();

const emit = defineEmits<{
  (e: "seek", deckId: DeckId, seconds: number): void;
  (e: "drop-track", deckId: DeckId, track: DjTrack, importedFiles: DjTrack[]): void;
}>();

const hoverHeader = ref<DeckId | null>(null);

function onHeaderDragOver(e: DragEvent, id: DeckId) {
  if (!hasDraggableTrackOrFile(e)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  hoverHeader.value = id;
}

function onHeaderDrop(e: DragEvent, id: DeckId) {
  hoverHeader.value = null;
  const { track, importedFiles } = extractDroppedTracks(e);
  if (track) emit("drop-track", id, track, importedFiles);
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function keyBadgeStyle(key?: string | null): Record<string, string> {
  if (!key) return { background: "#1f1d2b", color: "#9590aa", borderColor: "#2f2c40" };
  const num = parseInt(key, 10) || 1;
  const hues = [190, 220, 260, 290, 330, 15, 42, 75, 130, 160, 175, 205];
  const h = hues[num % hues.length];
  return {
    background: `hsla(${h}, 80%, 55%, 0.16)`,
    color: `hsl(${h}, 90%, 72%)`,
    borderColor: `hsla(${h}, 80%, 60%, 0.45)`,
  };
}

function overviewBars(deck: DeckState): { h: number; played: boolean }[] {
  const count = 88;
  const out: { h: number; played: boolean }[] = [];
  const peaks = deck.waveform;
  const ratio = deck.duration > 0 ? deck.currentTime / deck.duration : 0;
  for (let i = 0; i < count; i++) {
    const p = i / count;
    const idx = peaks ? Math.floor(p * peaks.length) : 0;
    const amp = peaks ? peaks.all[idx] || 0.08 : 0.08;
    out.push({ h: Math.max(14, Math.round(amp * 100)), played: p <= ratio });
  }
  return out;
}

const barsA = computed(() => overviewBars(props.deckA));
const barsB = computed(() => overviewBars(props.deckB));

const beatPhaseA = computed(() => {
  const beatSec = 60 / Math.max(30, props.deckA.detectedBpm || 120);
  const beats = (props.deckA.currentTime - (props.deckA.beatOffset || 0)) / beatSec;
  return ((Math.floor(beats) % 4) + 4) % 4;
});

const beatPhaseB = computed(() => {
  const beatSec = 60 / Math.max(30, props.deckB.detectedBpm || 120);
  const beats = (props.deckB.currentTime - (props.deckB.beatOffset || 0)) / beatSec;
  return ((Math.floor(beats) % 4) + 4) % 4;
});

function onOverviewClick(e: MouseEvent, deck: DeckState) {
  if (deck.duration <= 0) return;
  const el = e.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  emit("seek", deck.id, ratio * deck.duration);
}
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-[1fr_180px_1fr] gap-2 px-2.5 py-1.5 bg-[#0f0e18] border-b border-[#262336] shrink-0">
    <!-- DECK 1 HEADER + OVERVIEW -->
    <div
      class="flex items-center gap-2.5 min-w-0 rounded-md px-1 py-0.5 transition"
      :class="hoverHeader === 'A' ? 'ring-2 ring-amber-400 bg-amber-500/10' : ''"
      @dragover="onHeaderDragOver($event, 'A')"
      @dragleave="hoverHeader = null"
      @drop.prevent="onHeaderDrop($event, 'A')"
    >
      <div class="w-11 h-11 rounded-md overflow-hidden border border-[#35314a] bg-[#181624] shrink-0 flex items-center justify-center shadow-md">
        <img v-if="deckA.track?.coverUrl" :src="deckA.track.coverUrl" alt="" class="w-full h-full object-cover" />
        <Disc3 v-else class="w-5 h-5 text-[#6f698a]" />
      </div>

      <div class="flex-1 min-w-0 flex flex-col gap-1">
        <div class="flex items-baseline justify-between gap-2">
          <div class="min-w-0 flex items-baseline gap-2">
            <span class="text-[13px] font-bold text-white truncate">
              {{ deckA.loading ? "Analyzing..." : deckA.track?.title || "Deck 1 — Load Track" }}
            </span>
            <span class="text-[11px] text-[#8e89a6] truncate hidden sm:inline">
              {{ deckA.track?.artist || "" }}
            </span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span
              v-if="deckA.track?.musicalKey"
              class="px-1.5 py-0.5 rounded text-[10px] font-bold border leading-none"
              :style="keyBadgeStyle(deckA.track.musicalKey)"
            >
              {{ deckA.track.musicalKey }}
            </span>
            <div class="font-mono text-xs tabular-nums">
              <span class="text-white font-semibold">{{ formatTime(deckA.currentTime) }}</span>
              <span class="text-[#7c7794] text-[11px]"> / -{{ formatTime(Math.max(0, deckA.duration - deckA.currentTime)) }}</span>
            </div>
          </div>
        </div>

        <!-- Full-track mini overview strip -->
        <div
          class="h-4 rounded bg-[#080810] border border-[#232033] px-1 flex items-center gap-[1.5px] cursor-pointer relative overflow-hidden"
          @click="onOverviewClick($event, deckA)"
        >
          <div
            v-for="(bar, i) in barsA"
            :key="i"
            class="flex-1 rounded-[1px]"
            :style="{
              height: `${bar.h}%`,
              backgroundColor: bar.played ? '#f59e0b' : 'rgba(167, 137, 255, 0.28)',
            }"
          />
          <div
            v-if="deckA.loop.active && deckA.loop.start !== null && deckA.loop.end !== null && deckA.duration > 0"
            class="absolute top-0 bottom-0 bg-cyan-400/25 border-x border-cyan-400 pointer-events-none"
            :style="{
              left: `${(deckA.loop.start / deckA.duration) * 100}%`,
              width: `${Math.max(1, ((deckA.loop.end - deckA.loop.start) / deckA.duration) * 100)}%`,
            }"
          />
          <div
            v-if="deckA.duration > 0"
            class="absolute top-0 bottom-0 w-[2px] bg-white shadow"
            :style="{ left: `${(deckA.currentTime / deckA.duration) * 100}%` }"
          />
        </div>
      </div>
    </div>

    <!-- CENTER PHASE / BEATGRID BRIDGE (djay Pro 6) -->
    <div class="hidden lg:flex flex-col items-center justify-center gap-1 px-2 border-x border-[#232033]">
      <div class="text-[9px] font-bold uppercase tracking-widest text-[#8e89a6]">Beat Phase</div>
      <div class="grid grid-cols-4 gap-1 w-full max-w-[132px]">
        <div
          v-for="beat in 4"
          :key="`a-${beat}`"
          class="h-1.5 rounded-xs transition-colors duration-75"
          :class="deckA.playing && beatPhaseA === beat - 1 ? 'bg-amber-400 shadow-[0_0_6px_#f59e0b]' : 'bg-[#222030]'"
        />
      </div>
      <div class="grid grid-cols-4 gap-1 w-full max-w-[132px]">
        <div
          v-for="beat in 4"
          :key="`b-${beat}`"
          class="h-1.5 rounded-xs transition-colors duration-75"
          :class="deckB.playing && beatPhaseB === beat - 1 ? 'bg-cyan-400 shadow-[0_0_6px_#4bd9e8]' : 'bg-[#222030]'"
        />
      </div>
    </div>

    <!-- DECK 2 HEADER + OVERVIEW -->
    <div
      class="flex items-center gap-2.5 min-w-0 flex-row-reverse rounded-md px-1 py-0.5 transition"
      :class="hoverHeader === 'B' ? 'ring-2 ring-cyan-400 bg-cyan-500/10' : ''"
      @dragover="onHeaderDragOver($event, 'B')"
      @dragleave="hoverHeader = null"
      @drop.prevent="onHeaderDrop($event, 'B')"
    >
      <div class="w-11 h-11 rounded-md overflow-hidden border border-[#35314a] bg-[#181624] shrink-0 flex items-center justify-center shadow-md">
        <img v-if="deckB.track?.coverUrl" :src="deckB.track.coverUrl" alt="" class="w-full h-full object-cover" />
        <Disc3 v-else class="w-5 h-5 text-[#6f698a]" />
      </div>

      <div class="flex-1 min-w-0 flex flex-col gap-1">
        <div class="flex items-baseline justify-between gap-2">
          <div class="min-w-0 flex items-baseline gap-2">
            <span class="text-[13px] font-bold text-white truncate">
              {{ deckB.loading ? "Analyzing..." : deckB.track?.title || "Deck 2 — Load Track" }}
            </span>
            <span class="text-[11px] text-[#8e89a6] truncate hidden sm:inline">
              {{ deckB.track?.artist || "" }}
            </span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span
              v-if="deckB.track?.musicalKey"
              class="px-1.5 py-0.5 rounded text-[10px] font-bold border leading-none"
              :style="keyBadgeStyle(deckB.track.musicalKey)"
            >
              {{ deckB.track.musicalKey }}
            </span>
            <div class="font-mono text-xs tabular-nums">
              <span class="text-white font-semibold">{{ formatTime(deckB.currentTime) }}</span>
              <span class="text-[#7c7794] text-[11px]"> / -{{ formatTime(Math.max(0, deckB.duration - deckB.currentTime)) }}</span>
            </div>
          </div>
        </div>

        <div
          class="h-4 rounded bg-[#080810] border border-[#232033] px-1 flex items-center gap-[1.5px] cursor-pointer relative overflow-hidden"
          @click="onOverviewClick($event, deckB)"
        >
          <div
            v-for="(bar, i) in barsB"
            :key="i"
            class="flex-1 rounded-[1px]"
            :style="{
              height: `${bar.h}%`,
              backgroundColor: bar.played ? '#4bd9e8' : 'rgba(75, 217, 232, 0.25)',
            }"
          />
          <div
            v-if="deckB.loop.active && deckB.loop.start !== null && deckB.loop.end !== null && deckB.duration > 0"
            class="absolute top-0 bottom-0 bg-cyan-400/25 border-x border-cyan-400 pointer-events-none"
            :style="{
              left: `${(deckB.loop.start / deckB.duration) * 100}%`,
              width: `${Math.max(1, ((deckB.loop.end - deckB.loop.start) / deckB.duration) * 100)}%`,
            }"
          />
          <div
            v-if="deckB.duration > 0"
            class="absolute top-0 bottom-0 w-[2px] bg-white shadow"
            :style="{ left: `${(deckB.currentTime / deckB.duration) * 100}%` }"
          />
        </div>
      </div>
    </div>
  </div>
</template>
