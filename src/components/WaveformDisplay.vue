<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { DeckId, DeckState, DjTrack } from "../types/dj";
import { draggedLibraryTrack, extractDroppedTracks, hasDraggableTrackOrFile } from "../utils/dragDrop";

const props = defineProps<{
  deckA: DeckState;
  deckB: DeckState;
}>();

const emit = defineEmits<{
  (e: "seek", deckId: DeckId, seconds: number): void;
  (e: "drop-track", deckId: DeckId, track: DjTrack, importedFiles: DjTrack[]): void;
}>();

const hoverDeck = ref<DeckId | null>(null);

function onDragOver(e: DragEvent) {
  if (!hasDraggableTrackOrFile(e)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  const container = containerRef.value;
  if (!container) return;
  const rect = container.getBoundingClientRect();
  hoverDeck.value = e.clientY - rect.top <= rect.height / 2 ? "A" : "B";
}

function onDragLeave(e: DragEvent) {
  const container = containerRef.value;
  if (container && e.relatedTarget instanceof Node && container.contains(e.relatedTarget)) return;
  hoverDeck.value = null;
}

function onDrop(e: DragEvent) {
  const targetDeck: DeckId = hoverDeck.value ?? "A";
  hoverDeck.value = null;
  const { track, importedFiles } = extractDroppedTracks(e);
  if (track) {
    emit("drop-track", targetDeck, track, importedFiles);
  }
}

const containerRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
let raf = 0;
let logicalW = 800;
let logicalH = 128;

function syncSize() {
  const container = containerRef.value;
  const canvas = canvasRef.value;
  if (!container || !canvas) return;
  const rect = container.getBoundingClientRect();
  const w = Math.max(200, Math.min(4096, Math.floor(rect.width)));
  const h = Math.max(80, Math.min(400, Math.floor(rect.height)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  logicalW = w;
  logicalH = h;
  const targetW = Math.floor(w * dpr);
  const targetH = Math.floor(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
}

function drawDeckWaveform(
  ctx: CanvasRenderingContext2D,
  deck: DeckState,
  y: number,
  height: number,
  width: number,
  palette: "warm" | "cool",
) {
  // Subtle dark lane gradient
  const bgGrad = ctx.createLinearGradient(0, y, 0, y + height);
  bgGrad.addColorStop(0, "#080810");
  bgGrad.addColorStop(0.5, "#0d0c18");
  bgGrad.addColorStop(1, "#080810");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, y, width, height);

  const midY = y + height / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, midY);
  ctx.lineTo(width, midY);
  ctx.stroke();

  if (!deck.waveform || deck.duration <= 0) {
    ctx.fillStyle = "rgba(167, 137, 255, 0.32)";
    ctx.font = "600 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`DECK ${deck.id === "A" ? "1" : "2"} — LOAD A TRACK FROM LIBRARY`, width / 2, midY + 4);
    return;
  }

  const peaks = deck.waveform;
  const windowSeconds = 11; // 11 wall-clock seconds so synced decks visually align beat-for-beat!
  const rate = Math.max(0.25, deck.playbackRate || 1);
  const trackWindowSeconds = windowSeconds * rate;
  const centerX = width / 2;
  const pxPerSec = width / trackWindowSeconds;
  const halfH = height * 0.45;

  // Beatgrid & Bar lines anchored at deck.beatOffset
  const beatSec = 60 / Math.max(30, deck.detectedBpm || 120);
  const beatOffset = deck.beatOffset || 0;
  const startSec = Math.max(0, deck.currentTime - trackWindowSeconds / 2);
  const endSec = Math.min(deck.duration, deck.currentTime + trackWindowSeconds / 2);
  const firstBeat = Math.floor((startSec - beatOffset) / beatSec);
  const lastBeat = Math.ceil((endSec - beatOffset) / beatSec);

  for (let b = firstBeat; b <= lastBeat; b++) {
    const t = beatOffset + b * beatSec;
    if (t < 0 || t > deck.duration) continue;
    const x = centerX + (t - deck.currentTime) * pxPerSec;
    const isBar = b % 4 === 0;
    ctx.strokeStyle = isBar ? "rgba(255, 255, 255, 0.28)" : "rgba(255, 255, 255, 0.09)";
    ctx.lineWidth = isBar ? 1.3 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + height);
    ctx.stroke();

    if (isBar && b >= 0) {
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.font = "600 9px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`${Math.floor(b / 4) + 1}`, x + 3, y + 10);
    }
  }

  // Active Loop region highlight (locked onto beat markers)
  if (deck.loop.active && deck.loop.start !== null && deck.loop.end !== null) {
    const lx1 = centerX + (deck.loop.start - deck.currentTime) * pxPerSec;
    const lx2 = centerX + (deck.loop.end - deck.currentTime) * pxPerSec;
    const lw = Math.max(2, lx2 - lx1);
    ctx.fillStyle = "rgba(75, 217, 232, 0.2)";
    ctx.fillRect(lx1, y, lw, height);
    ctx.strokeStyle = "#4bd9e8";
    ctx.lineWidth = 2;
    ctx.strokeRect(lx1, y + 1, lw, height - 2);

    // Loop IN / OUT marker pills on the beatgrid lines
    ctx.fillStyle = "#4bd9e8";
    ctx.fillRect(lx1, y, 26, 12);
    ctx.fillStyle = "#080811";
    ctx.font = "800 8px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`↻ ${deck.loop.beats < 1 ? `1/${1 / deck.loop.beats}` : deck.loop.beats}`, lx1 + 13, y + 9);
  }

  // High-density djay Pro 6 multi-layered frequency waveform (outer bass glow + mid body + crisp high core)
  const stepPx = 2;
  for (let x = 0; x < width; x += stepPx) {
    const t = deck.currentTime + (x - centerX) / pxPerSec;
    if (t < 0 || t > deck.duration) continue;
    const idx = Math.min(peaks.length - 1, Math.max(0, Math.floor((t / deck.duration) * peaks.length)));
    const amp = peaks.all[idx];
    const lo = peaks.low[idx];
    const md = peaks.mid[idx];
    const hi = peaks.high[idx];

    let outerColor: string;
    let midColor: string;
    let coreColor: string;

    if (palette === "warm") {
      // djay Pro 6 Deck 1 signature: golden-amber bass / violet-magenta mids / bright lavender highs
      const isVioletSection = hi > lo * 0.85;
      outerColor = isVioletSection ? "rgba(139, 92, 246, 0.88)" : "rgba(245, 158, 11, 0.9)";
      midColor = isVioletSection ? "rgba(167, 137, 255, 0.95)" : "rgba(251, 191, 36, 0.95)";
      coreColor = "rgba(255, 243, 214, 0.9)";
    } else {
      // djay Pro 6 Deck 2 signature: deep ocean blue-cyan bass / emerald-aqua mids / ice-cyan highs
      const isEmerald = md > lo * 0.9;
      outerColor = isEmerald ? "rgba(16, 185, 129, 0.85)" : "rgba(14, 165, 233, 0.9)";
      midColor = "rgba(75, 217, 232, 0.95)";
      coreColor = "rgba(224, 252, 255, 0.9)";
    }

    const hOuter = Math.max(1.5, amp * halfH);
    const hMid = Math.max(1, (md * 0.75 + amp * 0.35) * halfH * 0.72);
    const hCore = Math.max(0.8, hi * halfH * 0.38);

    ctx.fillStyle = outerColor;
    ctx.fillRect(x, midY - hOuter, 1.5, hOuter * 2);

    ctx.fillStyle = midColor;
    ctx.fillRect(x, midY - hMid, 1.5, hMid * 2);

    ctx.fillStyle = coreColor;
    ctx.fillRect(x, midY - hCore, 1.5, hCore * 2);
  }

  // Hot Cue Flags
  for (const cue of deck.hotCues) {
    if (cue.time === null) continue;
    const cx = centerX + (cue.time - deck.currentTime) * pxPerSec;
    if (cx < -20 || cx > width + 20) continue;
    ctx.fillStyle = cue.color;
    ctx.fillRect(cx - 1, y, 2, height);
    ctx.beginPath();
    ctx.roundRect(cx - 1, y + 2, 14, 12, 2);
    ctx.fill();
    ctx.fillStyle = "#080811";
    ctx.font = "800 9px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${cue.index + 1}`, cx + 6, y + 11);
  }
}

function render() {
  const canvas = canvasRef.value;
  if (canvas && canvas.width > 0 && canvas.height > 0) {
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const dpr = canvas.width / logicalW;
      ctx.save();
      ctx.scale(dpr, dpr);
      const w = logicalW;
      const h = logicalH;
      ctx.clearRect(0, 0, w, h);

      const laneH = (h - 2) / 2;
      drawDeckWaveform(ctx, props.deckA, 0, laneH, w, "warm");
      ctx.fillStyle = "#262336";
      ctx.fillRect(0, laneH, w, 2);
      drawDeckWaveform(ctx, props.deckB, laneH + 2, laneH, w, "cool");

      // Unified crisp white djay Pro 6 Center Playhead Needle spanning both lanes
      const cx = w / 2;
      ctx.shadowColor = "rgba(255, 255, 255, 0.7)";
      ctx.shadowBlur = 6;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Top & bottom playhead triangles
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(cx - 5, 0);
      ctx.lineTo(cx + 5, 0);
      ctx.lineTo(cx, 6);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx - 5, h);
      ctx.lineTo(cx + 5, h);
      ctx.lineTo(cx, h - 6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }
  raf = requestAnimationFrame(render);
}

function onClick(e: MouseEvent) {
  const container = containerRef.value;
  if (!container) return;
  const rect = container.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const laneH = (rect.height - 2) / 2;
  const deck = y <= laneH ? props.deckA : props.deckB;
  if (deck.duration <= 0) return;

  const windowSeconds = 11;
  const rate = Math.max(0.25, deck.playbackRate || 1);
  const offsetSec = ((x - rect.width / 2) / rect.width) * (windowSeconds * rate);
  emit("seek", deck.id, deck.currentTime + offsetSec);
}

let ro: ResizeObserver | null = null;

onMounted(() => {
  syncSize();
  if (typeof ResizeObserver !== "undefined" && containerRef.value) {
    ro = new ResizeObserver(() => syncSize());
    ro.observe(containerRef.value);
  }
  window.addEventListener("resize", syncSize);
  raf = requestAnimationFrame(render);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  ro?.disconnect();
  window.removeEventListener("resize", syncSize);
});
</script>

<template>
  <div
    ref="containerRef"
    class="w-full h-[126px] bg-[#07070e] border-b border-[#262336] relative overflow-hidden shrink-0"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <canvas ref="canvasRef" class="w-full h-full block cursor-ew-resize" @click="onClick" />

    <!-- Waveform Lane Drop Overlays -->
    <div
      v-if="hoverDeck === 'A'"
      class="absolute inset-x-0 top-0 h-1/2 bg-amber-500/20 border-2 border-dashed border-amber-400 flex items-center justify-center pointer-events-none z-20"
    >
      <span class="px-3 py-1 rounded-full bg-black/80 border border-amber-400 text-xs font-extrabold text-amber-300 shadow-lg">
        DROP ON WAVEFORM — LOAD DECK 1{{ draggedLibraryTrack ? `: ${draggedLibraryTrack.title}` : "" }}
      </span>
    </div>
    <div
      v-if="hoverDeck === 'B'"
      class="absolute inset-x-0 bottom-0 h-1/2 bg-cyan-500/20 border-2 border-dashed border-cyan-400 flex items-center justify-center pointer-events-none z-20"
    >
      <span class="px-3 py-1 rounded-full bg-black/80 border border-cyan-400 text-xs font-extrabold text-cyan-300 shadow-lg">
        DROP ON WAVEFORM — LOAD DECK 2{{ draggedLibraryTrack ? `: ${draggedLibraryTrack.title}` : "" }}
      </span>
    </div>
    <!-- Deck Badges -->
    <div class="absolute top-1.5 left-2 px-1.5 py-0.5 rounded bg-black/65 border border-amber-400/40 text-[9px] font-black text-amber-300 pointer-events-none">
      1
    </div>
    <div class="absolute top-[calc(50%+6px)] left-2 px-1.5 py-0.5 rounded bg-black/65 border border-cyan-400/40 text-[9px] font-black text-cyan-300 pointer-events-none">
      2
    </div>
  </div>
</template>
