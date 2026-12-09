<script setup lang="ts">
import { ChevronLeft, ChevronRight, Headphones } from "lucide-vue-next";
import type { CrossfaderCurve, DeckId, DeckState, MixerState } from "../types/dj";
import LedVuMeter from "./LedVuMeter.vue";
import RotaryKnob from "./RotaryKnob.vue";

defineProps<{
  deckA: DeckState;
  deckB: DeckState;
  mixer: MixerState;
}>();

const emit = defineEmits<{
  (e: "gain", id: DeckId, val: number): void;
  (e: "eq", id: DeckId, band: "high" | "mid" | "low", db: number): void;
  (e: "kill", id: DeckId, band: "high" | "mid" | "low"): void;
  (e: "filter", id: DeckId, val: number): void;
  (e: "fader", id: DeckId, val: number): void;
  (e: "cue-hp", id: DeckId): void;
  (e: "crossfader", val: number): void;
  (e: "curve", curve: CrossfaderCurve): void;
  (e: "automix"): void;
}>();
</script>

<template>
  <div class="fdj-panel rounded-lg p-2.5 flex flex-col justify-between gap-2 w-full lg:w-[244px] shrink-0">
    <!-- EQ & FILTER KNOB MATRIX -->
    <div class="fdj-well rounded-md px-2 py-2 grid grid-cols-2 gap-2">
      <div
        v-for="deck in [deckA, deckB]"
        :key="deck.id"
        class="flex flex-col items-center gap-1.5"
      >
        <div class="flex items-center gap-1.5">
          <RotaryKnob
            :model-value="deck.eqHigh"
            :min="-24"
            :max="12"
            :default-value="0"
            bipolar
            label="HIGH"
            :color="deck.killHigh ? '#ef4444' : deck.id === 'A' ? '#f59e0b' : '#4bd9e8'"
            :size="34"
            @update:model-value="emit('eq', deck.id, 'high', $event)"
          />
          <RotaryKnob
            :model-value="deck.gain"
            :min="0"
            :max="2"
            :default-value="1"
            label="GAIN"
            color="#a789ff"
            :size="30"
            @update:model-value="emit('gain', deck.id, $event)"
          />
        </div>

        <div class="flex items-center gap-1.5">
          <RotaryKnob
            :model-value="deck.eqMid"
            :min="-24"
            :max="12"
            :default-value="0"
            bipolar
            label="MID"
            :color="deck.killMid ? '#ef4444' : deck.id === 'A' ? '#f59e0b' : '#4bd9e8'"
            :size="34"
            @update:model-value="emit('eq', deck.id, 'mid', $event)"
          />
          <RotaryKnob
            :model-value="deck.eqLow"
            :min="-24"
            :max="12"
            :default-value="0"
            bipolar
            label="LOW"
            :color="deck.killLow ? '#ef4444' : deck.id === 'A' ? '#f59e0b' : '#4bd9e8'"
            :size="34"
            @update:model-value="emit('eq', deck.id, 'low', $event)"
          />
        </div>
      </div>
    </div>

    <!-- CHANNEL FADERS + DUAL SEGMENTED LED VU METERS + FILTER KNOBS -->
    <div class="fdj-well rounded-md px-3 py-2 flex items-center justify-between gap-2">
      <!-- Deck 1 Filter + Fader -->
      <div class="flex flex-col items-center gap-1.5">
        <div class="fdj-fader-slot px-2 py-0.5 rounded">
          <input
            type="range"
            class="fdj-fader-v h-[78px]"
            min="0"
            max="1"
            step="0.01"
            :value="deckA.channelFader"
            @input="emit('fader', 'A', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
        <div class="flex items-center gap-1.5">
          <RotaryKnob
            :model-value="deckA.filter"
            :min="-1"
            :max="1"
            :default-value="0"
            bipolar
            label="FILTER"
            color="#f59e0b"
            :size="32"
            @update:model-value="emit('filter', 'A', $event)"
          />
          <button
            type="button"
            class="p-1.5 rounded border cursor-pointer transition"
            :class="
              deckA.headphoneCue
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-[#151420] border-[#2b283c] text-[#807b99] hover:text-white'
            "
            title="Headphone Cue Deck 1"
            @click="emit('cue-hp', 'A')"
          >
            <Headphones class="w-3 h-3" />
          </button>
        </div>
      </div>

      <!-- Center Dual 16-Segment LED VU Meters (djay Pro 6 center bridge!) -->
      <div class="flex items-center gap-1.5 self-start pt-0.5">
        <LedVuMeter :level="deckA.vuLevel" :segments="15" accent="cyan" />
        <LedVuMeter :level="deckB.vuLevel" :segments="15" accent="purple" />
      </div>

      <!-- Deck 2 Filter + Fader -->
      <div class="flex flex-col items-center gap-1.5">
        <div class="fdj-fader-slot px-2 py-0.5 rounded">
          <input
            type="range"
            class="fdj-fader-v h-[78px]"
            min="0"
            max="1"
            step="0.01"
            :value="deckB.channelFader"
            @input="emit('fader', 'B', Number(($event.target as HTMLInputElement).value))"
          />
        </div>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="p-1.5 rounded border cursor-pointer transition"
            :class="
              deckB.headphoneCue
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                : 'bg-[#151420] border-[#2b283c] text-[#807b99] hover:text-white'
            "
            title="Headphone Cue Deck 2"
            @click="emit('cue-hp', 'B')"
          >
            <Headphones class="w-3 h-3" />
          </button>
          <RotaryKnob
            :model-value="deckB.filter"
            :min="-1"
            :max="1"
            :default-value="0"
            bipolar
            label="FILTER"
            color="#4bd9e8"
            :size="32"
            @update:model-value="emit('filter', 'B', $event)"
          />
        </div>
      </div>
    </div>

    <!-- PRECISION HARDWARE CROSSFADER -->
    <div class="fdj-well rounded-md px-2.5 py-2 flex items-center gap-1.5">
      <button
        type="button"
        class="p-1 rounded text-[#8e89a6] hover:text-amber-300 cursor-pointer"
        title="Fade to Deck 1"
        @click="emit('crossfader', -1)"
      >
        <ChevronLeft class="w-3.5 h-3.5" />
      </button>
      <div class="fdj-crossfader-slot flex-1 py-1.5 px-1 rounded flex items-center">
        <input
          type="range"
          class="fdj-crossfader w-full"
          min="-1"
          max="1"
          step="0.01"
          :value="mixer.crossfader"
          @input="emit('crossfader', Number(($event.target as HTMLInputElement).value))"
          @dblclick="emit('crossfader', 0)"
        />
      </div>
      <button
        type="button"
        class="p-1 rounded text-[#8e89a6] hover:text-cyan-300 cursor-pointer"
        title="Fade to Deck 2"
        @click="emit('crossfader', 1)"
      >
        <ChevronRight class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
