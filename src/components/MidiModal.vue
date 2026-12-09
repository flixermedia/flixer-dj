<script setup lang="ts">
import { Cable, RotateCcw, Trash2, X } from "lucide-vue-next";
import { computed, ref } from "vue";
import { MIDI_ACTIONS, type MidiActionId, type MidiController } from "../midi/MidiController";

const props = defineProps<{
  midi: MidiController;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();

const activeGroup = ref<"Mixer" | "Deck 1" | "Deck 2">("Deck 1");

const filteredActions = computed(() => MIDI_ACTIONS.filter((a) => a.group === activeGroup.value));

function formatBinding(actionId: MidiActionId): string {
  const b = props.midi.getBinding(actionId);
  if (!b) return "Unmapped";
  return `Ch ${b.channel + 1} • ${b.type === "note" ? "Note" : "CC"} 0x${b.number.toString(16).padStart(2, "0")}`;
}
</script>

<template>
  <div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4" @click.self="emit('close')">
    <div class="w-full max-w-2xl bg-[#11101b] border border-[#2d2940] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
      <!-- Header -->
      <div class="px-4 py-3 bg-[#171624] border-b border-[#292735] flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <Cable class="w-4 h-4 text-[#4bd9e8]" />
          <h2 class="text-sm font-bold text-white">Hardware MIDI Controllers & MIDI Learn</h2>
          <span
            class="px-2 py-0.5 rounded-full text-[10px] font-bold"
            :class="midi.state.connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-[#8e89a6]'"
          >
            {{ midi.state.connected ? `${midi.state.inputs.length} Connected` : "No Device" }}
          </span>
        </div>
        <button type="button" class="p-1 rounded text-[#8e89a6] hover:text-white cursor-pointer" @click="emit('close')">
          <X class="w-4 h-4" />
        </button>
      </div>

      <!-- Device & Monitor Bar -->
      <div class="px-4 py-3 border-b border-[#232033] bg-[#0c0b14] space-y-2.5">
        <div v-if="!midi.state.supported" class="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2">
          Web MIDI API is not available in this browser. Use Chrome, Edge, or Opera over HTTPS/localhost.
        </div>
        <div v-else-if="midi.state.error" class="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded px-3 py-2">
          {{ midi.state.error }}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <label class="text-xs text-[#8e89a6]">Input Device:</label>
            <select
              v-model="midi.state.selectedInputId"
              class="bg-[#161522] border border-[#2c293f] rounded px-2.5 py-1 text-xs text-white"
            >
              <option value="all">All Connected MIDI Devices ({{ midi.state.inputs.length }})</option>
              <option v-for="dev in midi.state.inputs" :key="dev.id" :value="dev.id">
                {{ dev.name }}
              </option>
            </select>
            <button
              type="button"
              class="px-2.5 py-1 rounded text-xs font-semibold bg-[#7645d7]/25 border border-[#a789ff]/40 text-[#a789ff] hover:text-white cursor-pointer"
              @click="midi.connect()"
            >
              Scan Devices
            </button>
          </div>

          <div class="font-mono text-[11px] text-[#4bd9e8] bg-[#080810] border border-[#232033] rounded px-2.5 py-1 min-w-[180px] text-center">
            {{ midi.state.lastMessage || "Move any control…" }}
          </div>
        </div>
      </div>

      <!-- Group Tabs & Preset Actions -->
      <div class="px-4 py-2 border-b border-[#232033] flex items-center justify-between gap-2 bg-[#141320]">
        <div class="flex items-center gap-1">
          <button
            v-for="grp in (['Deck 1', 'Deck 2', 'Mixer'] as const)"
            :key="grp"
            type="button"
            class="px-3 py-1 rounded text-xs font-bold cursor-pointer transition"
            :class="activeGroup === grp ? 'bg-[#7645d7] text-white' : 'text-[#8e89a6] hover:text-white'"
            @click="activeGroup = grp"
          >
            {{ grp }}
          </button>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="px-2.5 py-1 rounded text-[11px] font-semibold border border-[#2c293f] text-[#b4afd1] hover:text-white flex items-center gap-1 cursor-pointer"
            @click="midi.resetToDefault()"
          >
            <RotateCcw class="w-3 h-3" /> Default Mapping
          </button>
          <button
            type="button"
            class="px-2.5 py-1 rounded text-[11px] font-semibold border border-[#2c293f] text-red-300 hover:bg-red-500/15 flex items-center gap-1 cursor-pointer"
            @click="midi.clearAllBindings()"
          >
            <Trash2 class="w-3 h-3" /> Clear All
          </button>
        </div>
      </div>

      <!-- Mapping Table -->
      <div class="flex-1 overflow-y-auto divide-y divide-[#1e1c2c]">
        <div
          v-for="action in filteredActions"
          :key="action.id"
          class="px-4 py-2 flex items-center justify-between gap-3 hover:bg-white/5"
        >
          <div>
            <div class="text-xs font-semibold text-white">{{ action.label }}</div>
            <div class="text-[10px] font-mono text-[#8e89a6]">{{ formatBinding(action.id) }}</div>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              class="px-3 py-1 rounded text-[11px] font-bold border transition cursor-pointer"
              :class="
                midi.state.learningActionId === action.id
                  ? 'bg-amber-500 border-amber-300 text-black animate-pulse'
                  : 'bg-[#1a1828] border-[#312d45] text-[#d5d1e8] hover:border-[#4bd9e8]'
              "
              @click="
                midi.state.learningActionId === action.id ? midi.cancelLearn() : midi.startLearn(action.id)
              "
            >
              {{ midi.state.learningActionId === action.id ? "Listening…" : "Learn" }}
            </button>
            <button
              v-if="midi.getBinding(action.id)"
              type="button"
              class="p-1.5 rounded border border-[#2c293f] text-[#8e89a6] hover:text-red-400 cursor-pointer"
              title="Unbind"
              @click="midi.clearBinding(action.id)"
            >
              <X class="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
