<script setup lang="ts">
import { ChevronLeft, ChevronRight, Music2, Pause, Play, Repeat, Sparkles } from "lucide-vue-next";
import { computed, ref } from "vue";
import type { DeckId, DeckState, DjTrack, FxType, ViewMode } from "../types/dj";
import { draggedLibraryTrack, extractDroppedTracks, hasDraggableTrackOrFile } from "../utils/dragDrop";
import RotaryKnob from "./RotaryKnob.vue";

const props = defineProps<{
  deck: DeckState;
  viewMode: ViewMode;
}>();

const emit = defineEmits<{
  (e: "toggle-play", id: DeckId): void;
  (e: "cue", id: DeckId, pressed: boolean): void;
  (e: "sync", id: DeckId): void;
  (e: "hot-cue", id: DeckId, index: number, clear: boolean): void;
  (e: "auto-loop", id: DeckId, beats: number): void;
  (e: "loop-in", id: DeckId): void;
  (e: "loop-out", id: DeckId): void;
  (e: "loop-exit", id: DeckId): void;
  (e: "rate", id: DeckId, rate: number): void;
  (e: "nudge", id: DeckId, deltaSeconds: number): void;
  (e: "fx", id: DeckId, patch: Partial<{ enabled: boolean; type: FxType; wet: number; param: number }>): void;
  (e: "toggle-keylock", id: DeckId): void;
  (e: "drop-track", id: DeckId, track: DjTrack, importedFiles: DjTrack[]): void;
}>();

const isDragOverDeck = ref(false);

function onDeckDragOver(e: DragEvent) {
  if (!hasDraggableTrackOrFile(e)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  isDragOverDeck.value = true;
}

function onDeckDragLeave(e: DragEvent) {
  const el = e.currentTarget as HTMLElement | null;
  if (el && e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return;
  isDragOverDeck.value = false;
}

function onDeckDrop(e: DragEvent) {
  isDragOverDeck.value = false;
  const { track, importedFiles } = extractDroppedTracks(e);
  if (track) {
    emit("drop-track", props.deck.id, track, importedFiles);
  }
}

const activePadMode = ref<"cues" | "loops" | "bounce" | "fx">("cues");
const isDeckA = computed(() => props.deck.id === "A");
const accent = computed(() => (isDeckA.value ? "#f59e0b" : "#4bd9e8"));
const ringAccent = computed(() => (isDeckA.value ? "#a789ff" : "#4bd9e8"));

const defaultCueNames = ["Intro", "Groove", "Buildup", "Drop", "Break", "Bridge", "Drop 2", "Outro"];
const loopBeats = [0.25, 0.5, 1, 2, 4, 8, 16, 32];
const bounceBeats = [0.125, 0.25, 0.5, 1];
const fxPresets: { type: FxType; label: string; sub: string }[] = [
  { type: "echo", label: "Dub Echo", sub: "3/4 Beat" },
  { type: "reverb", label: "Hall Verb", sub: "Lush Wash" },
  { type: "flanger", label: "Jet Flanger", sub: "Sweep" },
  { type: "filter", label: "Reso Sweep", sub: "LPF/HPF" },
  { type: "bitcrush", label: "Lo-Fi Crush", sub: "12-Bit" },
];

const platterRotationDeg = computed(() => (props.deck.currentTime * 200) % 360);
const pitchPercent = computed(() => ((props.deck.playbackRate - 1) * 100).toFixed(1));
const isZeroPitch = computed(() => Math.abs(props.deck.playbackRate - 1) < 0.0015);

function formatTimeShort(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function stepLoopSize(dir: -1 | 1) {
  const sizes = [0.25, 0.5, 1, 2, 4, 8, 16, 32];
  const idx = sizes.indexOf(props.deck.loop.beats);
  const nextIdx = Math.max(0, Math.min(sizes.length - 1, (idx === -1 ? 4 : idx) + dir));
  const nextBeats = sizes[nextIdx];
  if (props.deck.loop.active) {
    emit("auto-loop", props.deck.id, nextBeats);
  } else {
    props.deck.loop.beats = nextBeats;
  }
}

function onPlatterPointerDown(e: PointerEvent) {
  if (!props.deck.track) return;
  const el = e.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let lastAngle = Math.atan2(e.clientY - cy, e.clientX - cx);

  const onMove = (ev: PointerEvent) => {
    const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx);
    let delta = angle - lastAngle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    lastAngle = angle;
    emit("nudge", props.deck.id, delta * 0.48);
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}
</script>

<template>
  <div
    class="fdj-panel rounded-lg p-2.5 flex flex-col justify-between gap-2.5 min-w-0 relative transition"
    :class="isDragOverDeck ? (isDeckA ? 'ring-2 ring-amber-400' : 'ring-2 ring-cyan-400') : ''"
    @dragover="onDeckDragOver"
    @dragleave="onDeckDragLeave"
    @drop.prevent="onDeckDrop"
  >
    <!-- Deck Drop Overlay -->
    <div
      v-if="isDragOverDeck"
      class="absolute inset-0 z-30 rounded-lg backdrop-blur-[2px] flex items-center justify-center pointer-events-none"
      :class="isDeckA ? 'bg-amber-500/15 border-2 border-dashed border-amber-400' : 'bg-cyan-500/15 border-2 border-dashed border-cyan-400'"
    >
      <div
        class="px-4 py-2 rounded-full bg-[#080811]/90 border text-xs font-extrabold tracking-wide shadow-xl"
        :class="isDeckA ? 'border-amber-400 text-amber-300' : 'border-cyan-400 text-cyan-300'"
      >
        DROP TO LOAD DECK {{ isDeckA ? "1" : "2" }}{{ draggedLibraryTrack ? ` — ${draggedLibraryTrack.title}` : "" }}
      </div>
    </div>
    <!-- MAIN DECK HARDWARE ROW (Symmetric mirror for Deck A vs Deck B, matching djay PRO 6!) -->
    <div
      class="flex items-stretch gap-2.5 flex-1 min-h-[208px]"
      :class="!isDeckA ? 'flex-row-reverse' : ''"
    >
      <!-- 1. OUTER PITCH / TEMPO HARDWARE STRIP -->
      <div class="fdj-well rounded-md px-1.5 py-2 w-[62px] shrink-0 flex flex-col items-center justify-between">
        <button
          type="button"
          class="w-full py-1 rounded text-[10px] font-black tracking-wider border transition cursor-pointer"
          :class="
            deck.sync
              ? 'bg-[#5366e7] border-[#a789ff] text-white shadow-[0_0_10px_rgba(118,69,215,0.6)]'
              : 'bg-[#171622] border-[#2e2b3f] text-[#9e99b8] hover:text-white'
          "
          @click="emit('sync', deck.id)"
        >
          SYNC
        </button>

        <div class="text-center leading-tight my-0.5">
          <div class="font-mono text-[12px] font-bold text-white tabular-nums">
            {{ deck.effectiveBpm.toFixed(1) }}
          </div>
          <div class="font-mono text-[9px] text-[#8e89a6] tabular-nums">
            {{ Number(pitchPercent) > 0 ? `+${pitchPercent}` : pitchPercent }}%
          </div>
        </div>

        <!-- Pitch Slider with zero LED -->
        <div class="relative flex items-center justify-center py-1">
          <div
            class="absolute right-0.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full transition"
            :class="isZeroPitch ? 'bg-emerald-400 shadow-[0_0_5px_#22c55e]' : 'bg-[#2a273b]'"
          />
          <div class="fdj-fader-slot px-2 py-0.5 rounded">
            <input
              type="range"
              class="fdj-fader-v h-[92px]"
              :min="1 - deck.pitchRange"
              :max="1 + deck.pitchRange"
              step="0.0005"
              :value="deck.playbackRate"
              @input="emit('rate', deck.id, Number(($event.target as HTMLInputElement).value))"
              @dblclick="emit('rate', deck.id, 1)"
            />
          </div>
        </div>

        <!-- Pitch Bend & Key Lock -->
        <div class="w-full flex flex-col gap-1">
          <div class="grid grid-cols-2 gap-1">
            <button
              type="button"
              class="py-0.5 rounded bg-[#181724] border border-[#2b283c] text-[10px] font-bold text-[#9e99b8] hover:text-white cursor-pointer"
              @click="emit('nudge', deck.id, -0.03)"
            >
              −
            </button>
            <button
              type="button"
              class="py-0.5 rounded bg-[#181724] border border-[#2b283c] text-[10px] font-bold text-[#9e99b8] hover:text-white cursor-pointer"
              @click="emit('nudge', deck.id, 0.03)"
            >
              +
            </button>
          </div>
          <button
            type="button"
            title="Key Lock (Master Tempo)"
            class="w-full py-0.5 rounded text-[9px] font-bold flex items-center justify-center gap-0.5 border cursor-pointer transition"
            :class="
              deck.keyLock
                ? 'border-emerald-400/60 text-emerald-300 bg-emerald-500/15'
                : 'border-[#2b283c] text-[#8e89a6]'
            "
            @click="emit('toggle-keylock', deck.id)"
          >
            <Music2 class="w-2.5 h-2.5" /> KEY
          </button>
        </div>
      </div>

      <!-- 2. PRO VIEW: 2x4 PERFORMANCE PAD MATRIX + INNER CIRCULAR JOG DISPLAY RING -->
      <template v-if="viewMode === 'pro'">
        <!-- Performance Pad Section -->
        <div class="flex-1 fdj-well rounded-md p-2 flex flex-col justify-between min-w-0">
          <!-- Mode Selector Strip -->
          <div class="grid grid-cols-4 gap-1 mb-1.5">
            <button
              v-for="tab in ([
                { id: 'cues', label: 'HOT CUE' },
                { id: 'loops', label: 'LOOP' },
                { id: 'bounce', label: 'BOUNCE' },
                { id: 'fx', label: 'FX' },
              ] as const)"
              :key="tab.id"
              type="button"
              class="py-1 rounded text-[9px] font-extrabold tracking-wider border transition cursor-pointer"
              :class="
                activePadMode === tab.id
                  ? 'bg-[#252238] border-[#6b6394] text-white shadow-inner'
                  : 'bg-[#12111b] border-[#222030] text-[#807b99] hover:text-white'
              "
              @click="activePadMode = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <!-- 2x4 Hot Cue Pads (djay PRO 6 style labeled pads) -->
          <div v-if="activePadMode === 'cues'" class="grid grid-cols-4 grid-rows-2 gap-1.5 flex-1">
            <button
              v-for="cue in deck.hotCues"
              :key="cue.index"
              type="button"
              class="rounded-md p-1.5 flex flex-col justify-between text-left border transition relative overflow-hidden cursor-pointer active:scale-[0.97]"
              :style="{
                background: cue.time !== null ? `linear-gradient(180deg, #1d1b2b 0%, ${cue.color}22 100%)` : '#14131e',
                borderColor: cue.time !== null ? `${cue.color}99` : '#262336',
                boxShadow: cue.time !== null ? `inset 0 -2px 0 ${cue.color}` : 'none',
              }"
              @click="emit('hot-cue', deck.id, cue.index, $event.shiftKey)"
              @contextmenu.prevent="emit('hot-cue', deck.id, cue.index, true)"
              :title="cue.time !== null ? 'Click to jump • Right-click or Shift+Click to clear' : 'Click to set Hot Cue'"
            >
              <span
                class="text-[10px] font-bold truncate leading-tight"
                :style="{ color: cue.time !== null ? '#ffffff' : '#65607d' }"
              >
                {{ cue.label || defaultCueNames[cue.index] }}
              </span>
              <span class="font-mono text-[9px] tabular-nums" :style="{ color: cue.time !== null ? cue.color : '#47435c' }">
                {{ cue.time !== null ? formatTimeShort(cue.time) : `PAD ${cue.index + 1}` }}
              </span>
            </button>
          </div>

          <!-- 2x4 Auto-Loop Pads -->
          <div v-else-if="activePadMode === 'loops'" class="grid grid-cols-4 grid-rows-2 gap-1.5 flex-1">
            <button
              v-for="b in loopBeats"
              :key="b"
              type="button"
              class="rounded-md flex flex-col items-center justify-center border transition cursor-pointer active:scale-95"
              :class="
                deck.loop.active && deck.loop.beats === b
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(75,217,232,0.3)]'
                  : 'bg-[#151420] border-[#262336] text-[#a5a0bf] hover:border-[#4b4669] hover:text-white'
              "
              @click="emit('auto-loop', deck.id, b)"
            >
              <span class="text-xs font-black font-mono">{{ b < 1 ? `1/${1 / b}` : b }}</span>
              <span class="text-[8px] uppercase tracking-wider opacity-70">Beats</span>
            </button>
          </div>

          <!-- Bounce Loop / Manual Loop Pads -->
          <div v-else-if="activePadMode === 'bounce'" class="grid grid-cols-4 grid-rows-2 gap-1.5 flex-1">
            <button
              v-for="b in bounceBeats"
              :key="b"
              type="button"
              class="rounded-md flex flex-col items-center justify-center border bg-[#161522] border-[#2d2942] hover:border-[#a789ff] text-[#c8c3e0] cursor-pointer active:bg-[#7645d7]/30"
              @pointerdown="emit('auto-loop', deck.id, b)"
              @pointerup="emit('loop-exit', deck.id)"
            >
              <span class="text-xs font-black font-mono">{{ b < 1 ? `1/${1 / b}` : b }}</span>
              <span class="text-[8px] uppercase text-[#a789ff]">Bounce</span>
            </button>
            <button
              type="button"
              class="rounded-md font-bold text-[10px] border bg-[#151420] border-[#282538] text-white hover:border-amber-400 cursor-pointer"
              @click="emit('loop-in', deck.id)"
            >
              LOOP IN
            </button>
            <button
              type="button"
              class="rounded-md font-bold text-[10px] border bg-[#151420] border-[#282538] text-white hover:border-amber-400 cursor-pointer"
              @click="emit('loop-out', deck.id)"
            >
              LOOP OUT
            </button>
            <button
              type="button"
              class="col-span-2 rounded-md font-bold text-[10px] border cursor-pointer"
              :class="
                deck.loop.active
                  ? 'bg-red-500/20 border-red-400 text-red-300'
                  : 'bg-[#151420] border-[#282538] text-[#8e89a6]'
              "
              @click="emit('loop-exit', deck.id)"
            >
              EXIT LOOP
            </button>
          </div>

          <!-- FX Rack Pads + Knobs -->
          <div v-else class="flex items-center justify-between gap-2 flex-1 px-1">
            <div class="grid grid-cols-2 gap-1.5 flex-1">
              <button
                v-for="fx in fxPresets.slice(0, 4)"
                :key="fx.type"
                type="button"
                class="rounded-md px-2 py-1.5 text-left border transition cursor-pointer"
                :class="
                  deck.fxEnabled && deck.fxType === fx.type
                    ? 'bg-[#7645d7]/30 border-[#a789ff] text-white shadow-[0_0_10px_rgba(167,137,255,0.3)]'
                    : 'bg-[#151420] border-[#282538] text-[#9e99b8] hover:text-white'
                "
                @click="
                  emit('fx', deck.id, {
                    type: fx.type,
                    enabled: deck.fxType === fx.type ? !deck.fxEnabled : true,
                  })
                "
              >
                <div class="text-[10px] font-bold flex items-center gap-1">
                  <Sparkles class="w-2.5 h-2.5 text-[#a789ff]" /> {{ fx.label }}
                </div>
                <div class="text-[8px] opacity-70">{{ fx.sub }}</div>
              </button>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <RotaryKnob
                :model-value="deck.fxWet"
                label="DRY/WET"
                :color="ringAccent"
                :size="38"
                @update:model-value="emit('fx', deck.id, { wet: $event })"
              />
              <RotaryKnob
                :model-value="deck.fxParam"
                label="PARAM"
                :color="ringAccent"
                :size="38"
                @update:model-value="emit('fx', deck.id, { param: $event })"
              />
            </div>
          </div>
        </div>

        <!-- Inner Circular Jog Display Ring (djay PRO 6 signature center wheel!) -->
        <div class="w-[144px] shrink-0 flex items-center justify-center">
          <div
            class="relative w-[138px] h-[138px] rounded-full cursor-grab active:cursor-grabbing flex items-center justify-center select-none"
            style="
              background: radial-gradient(circle at 32% 28%, #27243a 0%, #11101a 65%, #09080f 100%);
              box-shadow: 0 8px 24px rgba(0, 0, 0, 0.7), inset 0 1px 1px rgba(255, 255, 255, 0.12);
              border: 2px solid #2e2b40;
            "
            @pointerdown="onPlatterPointerDown"
          >
            <!-- Glowing Multi-Color Circular Progress Ring -->
            <svg viewBox="0 0 100 100" class="absolute inset-0 w-full h-full -rotate-90 pointer-events-none">
              <defs>
                <linearGradient :id="`jogGrad-${deck.id}`" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" :stop-color="isDeckA ? '#f59e0b' : '#4bd9e8'" />
                  <stop offset="100%" stop-color="#a789ff" />
                </linearGradient>
              </defs>
              <circle cx="50" cy="50" r="44" fill="none" stroke="#1b1929" stroke-width="4" />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                :stroke="`url(#jogGrad-${deck.id})`"
                stroke-width="4"
                stroke-linecap="round"
                :stroke-dasharray="276.46"
                :stroke-dashoffset="deck.duration > 0 ? 276.46 * (1 - deck.currentTime / deck.duration) : 200"
              />
            </svg>

            <!-- Rotating Position Pip Ring -->
            <div
              class="absolute inset-3 rounded-full pointer-events-none"
              :style="{ transform: `rotate(${platterRotationDeg}deg)` }"
            >
              <div
                class="w-2 h-2 rounded-full mx-auto"
                :style="{ backgroundColor: accent, boxShadow: `0 0 8px ${accent}` }"
              />
            </div>

            <!-- Digital Center Display -->
            <div class="w-[88px] h-[88px] rounded-full bg-[#0b0a12] border border-[#2c293e] flex flex-col items-center justify-center text-center px-1 shadow-inner">
              <span class="font-mono text-[17px] font-black text-white tracking-tight leading-none tabular-nums">
                {{ deck.effectiveBpm.toFixed(1) }}
              </span>
              <span
                class="mt-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold leading-none"
                :style="{ backgroundColor: `${ringAccent}22`, color: ringAccent }"
              >
                {{ deck.track?.musicalKey || `DECK ${isDeckA ? '1' : '2'}` }}
              </span>
              <span class="mt-1 text-[8px] font-mono text-[#7f7a99]">
                {{ Number(pitchPercent) >= 0 ? `+${pitchPercent}%` : `${pitchPercent}%` }}
              </span>
            </div>
          </div>
        </div>
      </template>

      <!-- 3. CLASSIC TURNTABLE VIEW (Photorealistic algoriddim djay vinyl platter + tonearm!) -->
      <div v-else class="flex-1 fdj-well rounded-md p-2 flex items-center justify-center relative overflow-hidden">
        <div class="relative flex items-center justify-center pr-7">
          <!-- Outer Brushed Aluminum Turntable Bezel + Strobe Dots -->
          <div
            class="relative w-[192px] h-[192px] rounded-full cursor-grab active:cursor-grabbing flex items-center justify-center shadow-[0_12px_30px_rgba(0,0,0,0.85)]"
            style="
              background: conic-gradient(from 0deg, #2d2b3a, #191822, #343144, #171620, #2d2b3a);
              border: 3px solid #3c394f;
            "
            @pointerdown="onPlatterPointerDown"
          >
            <!-- Strobe Rim Dots -->
            <div
              class="absolute inset-[3px] rounded-full border-2 border-dashed border-white/25 pointer-events-none"
              :style="{ transform: `rotate(${platterRotationDeg * 0.25}deg)` }"
            />

            <!-- Spinning Micro-Groove Vinyl Record -->
            <div
              class="fdj-vinyl-disc absolute inset-[9px] rounded-full shadow-inner flex items-center justify-center"
              :style="{ transform: `rotate(${platterRotationDeg}deg)` }"
            >
              <!-- Center Album Art Record Label -->
              <div
                class="w-[66px] h-[66px] rounded-full overflow-hidden border-2 flex items-center justify-center relative bg-[#1c1a28]"
                :style="{ borderColor: accent }"
              >
                <img v-if="deck.track?.coverUrl" :src="deck.track.coverUrl" alt="" class="w-full h-full object-cover" />
                <span v-else class="text-[9px] font-black tracking-widest text-white">FLIXER</span>
                <!-- Spindle Hole -->
                <div class="absolute w-2.5 h-2.5 rounded-full bg-[#d4d2df] border border-black/60 shadow" />
              </div>
            </div>

            <!-- Stationary Specular Anamorphic Light Reflection over Vinyl -->
            <div class="fdj-vinyl-sheen absolute inset-[9px] rounded-full pointer-events-none" />

            <!-- Stylus Target Light (Bottom-Left Red Glow like Classic djay!) -->
            <div
              class="absolute -bottom-1 left-4 w-4 h-2.5 rounded-sm bg-red-500/80 border border-red-300 shadow-[0_0_10px_#ef4444] pointer-events-none"
            />
          </div>

          <!-- Realistic S-Shaped Metallic Tonearm Assembly -->
          <div class="absolute -right-1 top-1 bottom-2 w-12 pointer-events-none flex flex-col items-center">
            <!-- Gimbal Base -->
            <div class="w-9 h-9 rounded-full bg-gradient-to-b from-[#3d3a50] to-[#1a1826] border border-[#5a5573] shadow-lg flex items-center justify-center">
              <div class="w-4 h-4 rounded-full bg-[#9e9ab5] border border-[#232033]" />
            </div>
            <!-- Pivoting Arm + Headshell -->
            <div
              class="origin-top transition-transform duration-500 -mt-4"
              :style="{ transform: deck.playing ? 'rotate(21deg)' : 'rotate(4deg)' }"
            >
              <!-- Counterweight -->
              <div class="w-3.5 h-4 bg-gradient-to-r from-[#6c6785] to-[#b5b1cc] rounded-xs mx-auto -mt-3 border border-black/40" />
              <!-- Chrome Arm Tube -->
              <div class="w-[3.5px] h-[126px] bg-gradient-to-r from-[#85809c] via-[#e4e2f0] to-[#68637d] mx-auto rounded-full shadow" />
              <!-- Headshell -->
              <div class="w-3 h-5 bg-[#242233] border border-[#8e89a6] rounded-xs mx-auto -mt-0.5 rotate-12 shadow-md" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- BOTTOM TRANSPORT ROW (Authentic djay Pro green Play button, CUE, Loop Stepper, FX toggle) -->
    <div
      class="flex items-center justify-between gap-2 pt-0.5"
      :class="!isDeckA ? 'flex-row-reverse' : ''"
    >
      <!-- Outer Corner Play & Cue -->
      <div class="flex items-center gap-1.5" :class="!isDeckA ? 'flex-row-reverse' : ''">
        <button
          type="button"
          class="h-9 px-4 rounded-md font-bold text-xs flex items-center justify-center gap-1.5 border transition cursor-pointer active:scale-95"
          :class="
            deck.playing
              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-[0_0_14px_rgba(34,197,94,0.35)]'
              : 'bg-[#171624] border-[#2e2b42] text-emerald-400 hover:border-emerald-400/70'
          "
          @click="emit('toggle-play', deck.id)"
        >
          <Pause v-if="deck.playing" class="w-4 h-4 fill-current" />
          <Play v-else class="w-4 h-4 fill-current" />
        </button>

        <button
          type="button"
          class="h-9 px-3.5 rounded-md font-extrabold text-[11px] tracking-wider border bg-[#171624] border-[#2e2b42] text-[#d5d1e8] hover:border-amber-400 hover:text-amber-300 active:bg-amber-500/20 transition cursor-pointer"
          @pointerdown="emit('cue', deck.id, true)"
          @pointerup="emit('cue', deck.id, false)"
          @pointerleave="emit('cue', deck.id, false)"
        >
          CUE
        </button>
      </div>

      <!-- Auto-Loop Stepper (< 4 >) matching djay Pro & Classic djay -->
      <div class="flex items-center bg-[#0b0a13] border border-[#262336] rounded-md overflow-hidden h-9">
        <button
          type="button"
          class="px-2 h-full text-[#9590aa] hover:text-white hover:bg-white/5 cursor-pointer"
          @click="stepLoopSize(-1)"
          title="Halve Loop Length"
        >
          <ChevronLeft class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          class="px-3 h-full text-[11px] font-extrabold font-mono flex items-center gap-1.5 border-x border-[#262336] cursor-pointer transition"
          :class="
            deck.loop.active
              ? 'bg-cyan-500/20 text-cyan-300'
              : 'text-[#d5d1e8] hover:bg-white/5'
          "
          @click="emit('auto-loop', deck.id, deck.loop.beats)"
          title="Toggle Auto-Loop"
        >
          <Repeat class="w-3 h-3" />
          {{ deck.loop.beats < 1 ? `1/${1 / deck.loop.beats}` : deck.loop.beats }}
        </button>
        <button
          type="button"
          class="px-2 h-full text-[#9590aa] hover:text-white hover:bg-white/5 cursor-pointer"
          @click="stepLoopSize(1)"
          title="Double Loop Length"
        >
          <ChevronRight class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
