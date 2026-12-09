<script setup lang="ts">
import { computed, ref } from "vue";

const props = withDefaults(
  defineProps<{
    modelValue: number;
    min?: number;
    max?: number;
    defaultValue?: number;
    label: string;
    color?: string;
    size?: number;
    bipolar?: boolean;
  }>(),
  {
    min: 0,
    max: 1,
    defaultValue: 0.5,
    color: "#a789ff",
    size: 40,
    bipolar: false,
  },
);

const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

const dragging = ref(false);

const norm = computed(() => {
  const span = props.max - props.min;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (props.modelValue - props.min) / span));
});

const angleDeg = computed(() => -135 + norm.value * 270);

const radius = 17.5;
const cx = 22;
const cy = 22;

function polarToCartesian(r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(startDeg: number, endDeg: number): string {
  const s = polarToCartesian(radius, startDeg);
  const e = polarToCartesian(radius, endDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  const sweep = endDeg >= startDeg ? 1 : 0;
  return `M ${s.x} ${s.y} A ${radius} ${radius} 0 ${large} ${sweep} ${e.x} ${e.y}`;
}

const trackArc = computed(() => describeArc(-135, 135));
const valueArc = computed(() => {
  if (props.bipolar) {
    const cur = angleDeg.value;
    if (Math.abs(cur) < 2) return "";
    return describeArc(0, cur);
  }
  if (norm.value <= 0.01) return "";
  return describeArc(-135, angleDeg.value);
});

function onPointerDown(e: PointerEvent) {
  e.preventDefault();
  dragging.value = true;
  const startY = e.clientY;
  const startVal = props.modelValue;
  const span = props.max - props.min;

  const onMove = (ev: PointerEvent) => {
    const dy = startY - ev.clientY;
    const next = Math.max(props.min, Math.min(props.max, startVal + (dy / 130) * span));
    emit("update:modelValue", next);
  };
  const onUp = () => {
    dragging.value = false;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function onWheel(e: WheelEvent) {
  e.preventDefault();
  const span = props.max - props.min;
  const delta = (-Math.sign(e.deltaY) * span) / 40;
  emit("update:modelValue", Math.max(props.min, Math.min(props.max, props.modelValue + delta)));
}

function onDblClick() {
  emit("update:modelValue", props.defaultValue);
}
</script>

<template>
  <div class="flex flex-col items-center gap-0.5 select-none">
    <div
      class="relative cursor-ns-resize flex items-center justify-center group"
      :style="{ width: `${size}px`, height: `${size}px` }"
      @pointerdown="onPointerDown"
      @wheel="onWheel"
      @dblclick="onDblClick"
    >
      <svg viewBox="0 0 44 44" class="w-full h-full drop-shadow">
        <defs>
          <radialGradient id="knobCap" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#3a3650" />
            <stop offset="65%" stop-color="#1b1928" />
            <stop offset="100%" stop-color="#0f0e17" />
          </radialGradient>
        </defs>
        <!-- Center detent tick -->
        <line v-if="bipolar" x1="22" y1="1" x2="22" y2="3.5" stroke="#5c567a" stroke-width="1.4" />
        <path :d="trackArc" fill="none" stroke="#232132" stroke-width="2.8" stroke-linecap="round" />
        <path
          v-if="valueArc"
          :d="valueArc"
          fill="none"
          :stroke="color"
          stroke-width="2.8"
          stroke-linecap="round"
        />
        <!-- Machined aluminum cap -->
        <circle cx="22" cy="22" r="13.2" fill="url(#knobCap)" stroke="#443f5e" stroke-width="1.1" />
        <circle cx="22" cy="22" r="10.2" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="0.8" />
        <g :transform="`rotate(${angleDeg} 22 22)`">
          <line x1="22" y1="19" x2="22" y2="10.2" stroke="#ffffff" stroke-width="2" stroke-linecap="round" />
        </g>
      </svg>
    </div>
    <span class="text-[9px] font-bold uppercase tracking-wider text-[#8e89a6] leading-none">{{ label }}</span>
  </div>
</template>
