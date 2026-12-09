import { ref } from "vue";
import type { DjTrack } from "../types/dj";

export const DJ_TRACK_MIME = "application/x-flixer-dj-track";

/** Shared reactive drag state so drop zones can preview the dragged track during dragover. */
export const draggedLibraryTrack = ref<DjTrack | null>(null);

export function startTrackDrag(e: DragEvent, track: DjTrack): void {
  draggedLibraryTrack.value = track;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = "copy";
    const json = JSON.stringify(track);
    e.dataTransfer.setData(DJ_TRACK_MIME, json);
    e.dataTransfer.setData("text/plain", json);
  }
}

export function endTrackDrag(): void {
  draggedLibraryTrack.value = null;
}

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || /\.(mp3|wav|flac|m4a|ogg|aac|opus|webm)$/i.test(file.name);
}

export function createLocalTrackFromFile(file: File): DjTrack {
  const url = URL.createObjectURL(file);
  const cleanName = file.name.replace(/\.[^.]+$/, "");
  return {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanName,
    artist: "Local Audio",
    album: "Imported File",
    genre: "Local",
    durationSeconds: 0,
    audioUrl: url,
    isLocal: true,
  };
}

export function hasDraggableTrackOrFile(e: DragEvent): boolean {
  if (draggedLibraryTrack.value) return true;
  const types = e.dataTransfer?.types;
  if (!types) return false;
  return types.includes(DJ_TRACK_MIME) || types.includes("Files");
}

/** Extracts either a library DjTrack or one or more dropped OS audio files from a Drop event. */
export function extractDroppedTracks(e: DragEvent): {
  track: DjTrack | null;
  importedFiles: DjTrack[];
} {
  const current = draggedLibraryTrack.value;
  draggedLibraryTrack.value = null;

  if (current) {
    return { track: current, importedFiles: [] };
  }

  const raw = e.dataTransfer?.getData(DJ_TRACK_MIME);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DjTrack;
      if (parsed && typeof parsed.id === "string" && typeof parsed.title === "string") {
        return { track: parsed, importedFiles: [] };
      }
    } catch {
      // Fall through to file check
    }
  }

  const files = e.dataTransfer?.files;
  const importedFiles: DjTrack[] = [];
  if (files && files.length > 0) {
    for (const file of Array.from(files)) {
      if (isAudioFile(file)) {
        importedFiles.push(createLocalTrackFromFile(file));
      }
    }
  }
  return {
    track: importedFiles[0] ?? null,
    importedFiles,
  };
}
