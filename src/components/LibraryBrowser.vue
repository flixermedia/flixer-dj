<script setup lang="ts">
import { Check, Disc3, FileMusic, LayoutGrid, List, ListMusic, Music, Search, Upload, Wand2 } from "lucide-vue-next";
import { computed, onMounted, ref, watch } from "vue";
import type { DeckId, DjLibraryAdapter, DjPlaylist, DjTrack } from "../types/dj";
import {
  createLocalTrackFromFile,
  draggedLibraryTrack,
  endTrackDrag,
  isAudioFile,
  startTrackDrag,
} from "../utils/dragDrop";

const props = defineProps<{
  library?: DjLibraryAdapter;
  initialTracks?: DjTrack[];
  extraLocalTracks?: DjTrack[];
  initialCrateId?: string;
  loadedDeckAId?: string;
  loadedDeckBId?: string;
  automixActive?: boolean;
}>();

const emit = defineEmits<{
  (e: "load", deckId: DeckId, track: DjTrack): void;
  (e: "toggle-automix"): void;
}>();

const playlists = ref<DjPlaylist[]>([]);
const activePlaylistId = ref<string>(props.initialCrateId ?? "");
const activeGenreFilter = ref<string>("");
const browserMode = ref<"table" | "grid">("table");
const search = ref("");
const remoteTracks = ref<DjTrack[]>([]);
const localTracks = ref<DjTrack[]>([...(props.initialTracks ?? [])]);
const loading = ref(false);
const dragOver = ref(false);

let searchTimer: number | undefined;

const allLocalTracks = computed(() => [...(props.extraLocalTracks ?? []), ...localTracks.value]);

const genresList = computed(() => {
  const set = new Set<string>();
  for (const t of [...allLocalTracks.value, ...remoteTracks.value]) {
    if (t.genre) set.add(t.genre);
  }
  return [...set];
});

const displayedTracks = computed(() => {
  let all = props.library ? [...allLocalTracks.value, ...remoteTracks.value] : allLocalTracks.value;
  if (activeGenreFilter.value) {
    all = all.filter((t) => t.genre.toLowerCase() === activeGenreFilter.value.toLowerCase());
  }
  if (!props.library && search.value.trim()) {
    const q = search.value.trim().toLowerCase();
    all = all.filter((t) => `${t.title} ${t.artist} ${t.album} ${t.genre}`.toLowerCase().includes(q));
  }
  return all;
});

async function fetchTracks() {
  if (!props.library) return;
  loading.value = true;
  try {
    const res = await props.library.listTracks({
      playlistId: activePlaylistId.value || undefined,
      search: search.value.trim() || undefined,
      limit: 150,
      offset: 0,
    });
    remoteTracks.value = res.tracks;
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  if (props.library) {
    try {
      playlists.value = await props.library.listPlaylists();
    } catch {
      playlists.value = [];
    }
    await fetchTracks();
  }
});

watch(activePlaylistId, () => {
  activeGenreFilter.value = "";
  void fetchTracks();
});

watch(search, () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    void fetchTracks();
  }, 200);
});

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "--:--";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function keyBadgeStyle(key?: string | null): Record<string, string> {
  if (!key) return { background: "#1b1926", color: "#8e89a6" };
  const num = parseInt(key, 10) || 1;
  const hues = [190, 220, 260, 290, 330, 15, 42, 75, 130, 160, 175, 205];
  const h = hues[num % hues.length];
  return {
    background: `hsla(${h}, 80%, 55%, 0.16)`,
    color: `hsl(${h}, 90%, 72%)`,
  };
}

function handleLocalFiles(files: FileList | null) {
  if (!files) return;
  for (const file of Array.from(files)) {
    if (!isAudioFile(file)) continue;
    localTracks.value.unshift(createLocalTrackFromFile(file));
  }
}

function onLibraryDragOver(e: DragEvent) {
  if (draggedLibraryTrack.value) return;
  if (e.dataTransfer?.types.includes("Files")) {
    e.preventDefault();
    dragOver.value = true;
  }
}

function onDrop(e: DragEvent) {
  dragOver.value = false;
  if (draggedLibraryTrack.value) return;
  handleLocalFiles(e.dataTransfer?.files ?? null);
}
</script>

<template>
  <div
    class="flex-1 min-h-[210px] bg-[#0c0b14] border-t border-[#262336] flex overflow-hidden relative"
    @dragover="onLibraryDragOver"
    @dragleave="dragOver = false"
    @drop.prevent="onDrop"
  >
    <!-- Drag & Drop Overlay -->
    <div
      v-if="dragOver"
      class="absolute inset-0 z-30 bg-[#7645d7]/30 backdrop-blur-xs border-2 border-dashed border-[#a789ff] flex items-center justify-center pointer-events-none"
    >
      <div class="text-sm font-bold text-white flex items-center gap-2">
        <Upload class="w-5 h-5" /> Drop audio files (MP3, WAV, FLAC, M4A) to mix immediately
      </div>
    </div>

    <!-- LEFT SIDEBAR: SOURCES & PLAYLISTS (djay Pro 6 layout) -->
    <aside class="w-48 sm:w-56 border-r border-[#232033] bg-[#090811] flex flex-col shrink-0">
      <div class="px-3 py-2 border-b border-[#232033] flex items-center justify-between">
        <span class="text-[10px] font-extrabold uppercase tracking-widest text-[#8e89a6]">Playlists</span>
        <label class="cursor-pointer text-[#a789ff] hover:text-white flex items-center gap-1 text-[10px] font-bold transition">
          <Upload class="w-3 h-3" /> Import
          <input
            type="file"
            accept="audio/*"
            multiple
            class="hidden"
            @change="handleLocalFiles(($event.target as HTMLInputElement).files)"
          />
        </label>
      </div>

      <div class="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        <button
          type="button"
          class="w-full text-left px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-2 cursor-pointer transition"
          :class="
            activePlaylistId === '' && activeGenreFilter === ''
              ? 'bg-[#7645d7]/25 text-white border border-[#a789ff]/40'
              : 'text-[#8e89a6] hover:text-white hover:bg-white/5 border border-transparent'
          "
          @click="
            activePlaylistId = '';
            activeGenreFilter = '';
          "
        >
          <FileMusic class="w-3.5 h-3.5 text-[#a789ff] shrink-0" />
          <span class="truncate">All Music</span>
        </button>

        <!-- Genre crates -->
        <button
          v-for="g in genresList"
          :key="g"
          type="button"
          class="w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 cursor-pointer transition"
          :class="
            activeGenreFilter === g
              ? 'bg-[#5366e7]/25 text-white border border-[#4bd9e8]/40'
              : 'text-[#8e89a6] hover:text-white hover:bg-white/5 border border-transparent'
          "
          @click="
            activePlaylistId = '';
            activeGenreFilter = g;
          "
        >
          <Disc3 class="w-3.5 h-3.5 text-[#4bd9e8] shrink-0" />
          <span class="truncate">{{ g }}</span>
        </button>

        <!-- Flixer Playlists -->
        <button
          v-for="pl in playlists"
          :key="pl.id"
          type="button"
          class="w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition"
          :class="
            activePlaylistId === pl.id
              ? 'bg-[#7645d7]/25 text-white border border-[#a789ff]/40'
              : 'text-[#8e89a6] hover:text-white hover:bg-white/5 border border-transparent'
          "
          @click="activePlaylistId = pl.id"
        >
          <span class="flex items-center gap-2 min-w-0">
            <ListMusic class="w-3.5 h-3.5 shrink-0" />
            <span class="truncate">{{ pl.name }}</span>
          </span>
          <span v-if="pl.trackCount !== undefined" class="text-[10px] opacity-60">{{ pl.trackCount }}</span>
        </button>
      </div>
    </aside>

    <!-- MAIN TRACK COLLECTION AREA -->
    <div class="flex-1 flex flex-col min-w-0">
      <!-- Collection Toolbar -->
      <div class="h-10 px-3 border-b border-[#232033] bg-[#11101b] flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2">
          <span class="text-xs font-bold text-white">
            {{ activeGenreFilter || "Collection" }}
          </span>
          <span class="text-[11px] text-[#8e89a6]">
            {{ loading ? "Loading…" : `${displayedTracks.length} songs` }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <!-- Automix Toggle (like Beatport DJ / djay Pro) -->
          <button
            type="button"
            class="px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer transition"
            :class="
              automixActive
                ? 'bg-[#7645d7] border-[#a789ff] text-white shadow-[0_0_10px_rgba(118,69,215,0.5)]'
                : 'bg-[#181725] border-[#2c293f] text-[#9e99b8] hover:text-white'
            "
            @click="emit('toggle-automix')"
          >
            <Wand2 class="w-3 h-3" /> Automix
          </button>

          <!-- View Switcher: Table List vs Album Artwork Grid -->
          <div class="flex items-center bg-[#090811] border border-[#262336] rounded-md p-0.5">
            <button
              type="button"
              class="p-1 rounded cursor-pointer transition"
              :class="browserMode === 'table' ? 'bg-[#252238] text-white' : 'text-[#807b99] hover:text-white'"
              title="Track Table View"
              @click="browserMode = 'table'"
            >
              <List class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              class="p-1 rounded cursor-pointer transition"
              :class="browserMode === 'grid' ? 'bg-[#252238] text-white' : 'text-[#807b99] hover:text-white'"
              title="Album Artwork Crate View"
              @click="browserMode = 'grid'"
            >
              <LayoutGrid class="w-3.5 h-3.5" />
            </button>
          </div>

          <!-- Search Input -->
          <div class="relative w-44 sm:w-60">
            <Search class="w-3.5 h-3.5 text-[#807b99] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              v-model="search"
              type="text"
              placeholder="Search in Library…"
              class="w-full bg-[#080810] border border-[#282538] rounded-md pl-8 pr-2.5 py-1 text-xs text-white placeholder:text-[#6f6a87] focus:outline-none focus:border-[#a789ff]"
            />
          </div>
        </div>
      </div>

      <!-- MODE A: CLASSIC DJ TABLE VIEW (djay Pro 6 / Classic djay) -->
      <div v-if="browserMode === 'table'" class="flex-1 overflow-y-auto">
        <table class="w-full text-left border-collapse text-xs">
          <thead class="sticky top-0 bg-[#12111d] text-[10px] font-bold uppercase tracking-wider text-[#807b99] border-b border-[#232033] z-10">
            <tr>
              <th class="py-1.5 pl-3 pr-2 w-24">Deck</th>
              <th class="py-1.5 px-2">Title</th>
              <th class="py-1.5 px-2 hidden sm:table-cell">Artist</th>
              <th class="py-1.5 px-2 hidden md:table-cell">Album</th>
              <th class="py-1.5 px-2 hidden lg:table-cell">Genre</th>
              <th class="py-1.5 px-2 text-right w-16">Time</th>
              <th class="py-1.5 px-2 text-right w-16">BPM</th>
              <th class="py-1.5 pr-3 pl-2 text-center w-14">Key</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#1c1a29]">
            <tr
              v-for="track in displayedTracks"
              :key="track.id"
              draggable="true"
              class="hover:bg-[#1a1829] transition group cursor-grab active:cursor-grabbing"
              :class="track.id === loadedDeckAId || track.id === loadedDeckBId ? 'bg-[#161524]' : ''"
              @dragstart="startTrackDrag($event, track)"
              @dragend="endTrackDrag"
              @dblclick="emit('load', 'A', track)"
            >
              <td class="py-1.5 pl-3 pr-2">
                <div class="flex items-center gap-1">
                  <button
                    type="button"
                    class="w-6 h-6 rounded text-[10px] font-black border transition cursor-pointer flex items-center justify-center"
                    :class="
                      track.id === loadedDeckAId
                        ? 'bg-amber-400 border-amber-300 text-black'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-300 hover:bg-amber-400 hover:text-black'
                    "
                    title="Load into Deck 1"
                    @click="emit('load', 'A', track)"
                  >
                    <Check v-if="track.id === loadedDeckAId" class="w-3 h-3" />
                    <span v-else>1</span>
                  </button>
                  <button
                    type="button"
                    class="w-6 h-6 rounded text-[10px] font-black border transition cursor-pointer flex items-center justify-center"
                    :class="
                      track.id === loadedDeckBId
                        ? 'bg-cyan-400 border-cyan-300 text-black'
                        : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300 hover:bg-cyan-400 hover:text-black'
                    "
                    title="Load into Deck 2"
                    @click="emit('load', 'B', track)"
                  >
                    <Check v-if="track.id === loadedDeckBId" class="w-3 h-3" />
                    <span v-else>2</span>
                  </button>
                </div>
              </td>
              <td class="py-1.5 px-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-7 h-7 rounded overflow-hidden bg-[#1c1a28] border border-[#2c293e] shrink-0 flex items-center justify-center">
                    <img v-if="track.coverUrl" :src="track.coverUrl" alt="" class="w-full h-full object-cover" />
                    <Music v-else class="w-3.5 h-3.5 text-[#807b99]" />
                  </div>
                  <span class="font-semibold text-white truncate max-w-[220px] sm:max-w-[300px]">{{ track.title }}</span>
                </div>
              </td>
              <td class="py-1.5 px-2 text-[#b4afd1] truncate max-w-[160px] hidden sm:table-cell">{{ track.artist }}</td>
              <td class="py-1.5 px-2 text-[#807b99] truncate max-w-[160px] hidden md:table-cell">{{ track.album }}</td>
              <td class="py-1.5 px-2 text-[#807b99] hidden lg:table-cell">{{ track.genre || "—" }}</td>
              <td class="py-1.5 px-2 text-right font-mono text-[#9590aa] tabular-nums">{{ formatDuration(track.durationSeconds) }}</td>
              <td class="py-1.5 px-2 text-right font-mono font-bold text-white tabular-nums">{{ track.bpm ? Math.round(track.bpm) : "—" }}</td>
              <td class="py-1.5 pr-3 pl-2 text-center">
                <span
                  v-if="track.musicalKey"
                  class="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold"
                  :style="keyBadgeStyle(track.musicalKey)"
                >
                  {{ track.musicalKey }}
                </span>
                <span v-else class="text-[#65607d]">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- MODE B: ALBUM ARTWORK CRATE GRID VIEW (Spotify | djay Image 3 style!) -->
      <div v-else class="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
        <div
          v-for="track in displayedTracks"
          :key="track.id"
          draggable="true"
          class="group bg-[#141320] border border-[#262336] hover:border-[#a789ff]/60 rounded-lg p-2 flex flex-col gap-2 transition cursor-grab active:cursor-grabbing"
          @dragstart="startTrackDrag($event, track)"
          @dragend="endTrackDrag"
        >
          <div class="relative aspect-square rounded-md overflow-hidden bg-[#1c1a2a] flex items-center justify-center">
            <img v-if="track.coverUrl" :src="track.coverUrl" alt="" class="w-full h-full object-cover" />
            <Music v-else class="w-8 h-8 text-[#6f6a87]" />
            <div class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
              <button
                type="button"
                class="px-2.5 py-1 rounded bg-amber-400 text-black font-black text-xs cursor-pointer"
                @click="emit('load', 'A', track)"
              >
                Deck 1
              </button>
              <button
                type="button"
                class="px-2.5 py-1 rounded bg-cyan-400 text-black font-black text-xs cursor-pointer"
                @click="emit('load', 'B', track)"
              >
                Deck 2
              </button>
            </div>
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">{{ track.title }}</div>
            <div class="flex items-center justify-between text-[10px] text-[#8e89a6] mt-0.5">
              <span class="truncate">{{ track.artist }}</span>
              <span v-if="track.bpm" class="font-mono text-[#a789ff] shrink-0 ml-1">{{ Math.round(track.bpm) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
