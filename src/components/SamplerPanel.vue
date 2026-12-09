<script setup lang="ts">
const emit = defineEmits<{
  (e: "trigger", index: number): void;
}>();

const pads = [
  { label: "AIRHORN", color: "#ef4444" },
  { label: "SUB DROP", color: "#7645d7" },
  { label: "LASER", color: "#4bd9e8" },
  { label: "PERC HIT", color: "#f59e0b" },
  { label: "RISER", color: "#a789ff" },
  { label: "CHIME", color: "#22c55e" },
  { label: "BASS HIT", color: "#5366e7" },
  { label: "CUE BEEP", color: "#ec4899" },
];
</script>

<template>
  <div class="bg-[var(--fdj-surface)] border-t border-[var(--fdj-border)] px-3 py-2 flex items-center gap-2 overflow-x-auto">
    <span class="text-[10px] font-bold uppercase tracking-widest text-[var(--fdj-muted)] mr-1 shrink-0">Sampler</span>
    <button
      v-for="(pad, idx) in pads"
      :key="pad.label"
      type="button"
      class="px-3 py-1.5 rounded text-[11px] font-bold tracking-wide border border-[var(--fdj-border)] bg-[var(--fdj-surface-2)] hover:brightness-125 active:scale-95 transition shrink-0 cursor-pointer"
      :style="{ borderBottomColor: pad.color, borderBottomWidth: '2px' }"
      @click="emit('trigger', idx)"
    >
      {{ pad.label }}
    </button>
  </div>
</template>
