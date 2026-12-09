<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    level: number; // 0..1
    segments?: number;
    accent?: "cyan" | "purple";
  }>(),
  {
    segments: 16,
    accent: "cyan",
  },
);

function segmentColor(index: number, total: number): string {
  const ratio = (index + 1) / total;
  if (ratio > 0.88) return "#ef4444";
  if (ratio > 0.72) return "#f59e0b";
  return props.accent === "cyan" ? "#22c55e" : "#22c55e";
}

function isLit(index: number, total: number): boolean {
  const threshold = (index + 0.4) / total;
  return props.level >= threshold;
}
</script>

<template>
  <div class="flex flex-col-reverse gap-[2px] p-[3px] rounded bg-[#07070c] border border-[#222030]">
    <div
      v-for="i in segments"
      :key="i"
      class="w-2.5 h-[4px] rounded-[1px] transition-opacity duration-75"
      :style="{
        backgroundColor: isLit(i - 1, segments) ? segmentColor(i - 1, segments) : '#191824',
        boxShadow: isLit(i - 1, segments) ? `0 0 5px ${segmentColor(i - 1, segments)}88` : 'none',
      }"
    />
  </div>
</template>
