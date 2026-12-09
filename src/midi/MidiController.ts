import { reactive } from "vue";
import type { DjAudioEngine } from "../audio/DjAudioEngine";
import type { DeckId } from "../types/dj";

export type MidiActionId =
  | "mixer.crossfader"
  | "mixer.masterVolume"
  | "mixer.automix"
  | "deckA.play"
  | "deckA.cue"
  | "deckA.sync"
  | "deckA.fader"
  | "deckA.gain"
  | "deckA.eqHigh"
  | "deckA.eqMid"
  | "deckA.eqLow"
  | "deckA.filter"
  | "deckA.pitch"
  | "deckA.jog"
  | "deckA.headphoneCue"
  | "deckA.loop4"
  | "deckA.loopIn"
  | "deckA.loopOut"
  | "deckA.loopExit"
  | "deckA.hotCue1"
  | "deckA.hotCue2"
  | "deckA.hotCue3"
  | "deckA.hotCue4"
  | "deckA.hotCue5"
  | "deckA.hotCue6"
  | "deckA.hotCue7"
  | "deckA.hotCue8"
  | "deckB.play"
  | "deckB.cue"
  | "deckB.sync"
  | "deckB.fader"
  | "deckB.gain"
  | "deckB.eqHigh"
  | "deckB.eqMid"
  | "deckB.eqLow"
  | "deckB.filter"
  | "deckB.pitch"
  | "deckB.jog"
  | "deckB.headphoneCue"
  | "deckB.loop4"
  | "deckB.loopIn"
  | "deckB.loopOut"
  | "deckB.loopExit"
  | "deckB.hotCue1"
  | "deckB.hotCue2"
  | "deckB.hotCue3"
  | "deckB.hotCue4"
  | "deckB.hotCue5"
  | "deckB.hotCue6"
  | "deckB.hotCue7"
  | "deckB.hotCue8";

export interface MidiActionMeta {
  id: MidiActionId;
  group: "Mixer" | "Deck 1" | "Deck 2";
  label: string;
  kind: "button" | "fader" | "jog";
}

export interface MidiBinding {
  actionId: MidiActionId;
  type: "note" | "cc";
  channel: number; // 0..15
  number: number;  // 0..127
  mode?: "absolute" | "relative" | "toggle";
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export const MIDI_ACTIONS: MidiActionMeta[] = [
  { id: "mixer.crossfader", group: "Mixer", label: "Crossfader", kind: "fader" },
  { id: "mixer.masterVolume", group: "Mixer", label: "Master Volume", kind: "fader" },
  { id: "mixer.automix", group: "Mixer", label: "Automix Toggle", kind: "button" },

  { id: "deckA.play", group: "Deck 1", label: "Play / Pause", kind: "button" },
  { id: "deckA.cue", group: "Deck 1", label: "Cue", kind: "button" },
  { id: "deckA.sync", group: "Deck 1", label: "Sync", kind: "button" },
  { id: "deckA.jog", group: "Deck 1", label: "Jog Wheel / Scratch", kind: "jog" },
  { id: "deckA.pitch", group: "Deck 1", label: "Tempo / Pitch Fader", kind: "fader" },
  { id: "deckA.fader", group: "Deck 1", label: "Channel Fader", kind: "fader" },
  { id: "deckA.gain", group: "Deck 1", label: "Trim / Gain", kind: "fader" },
  { id: "deckA.eqHigh", group: "Deck 1", label: "EQ High", kind: "fader" },
  { id: "deckA.eqMid", group: "Deck 1", label: "EQ Mid", kind: "fader" },
  { id: "deckA.eqLow", group: "Deck 1", label: "EQ Low", kind: "fader" },
  { id: "deckA.filter", group: "Deck 1", label: "Filter (LPF/HPF)", kind: "fader" },
  { id: "deckA.headphoneCue", group: "Deck 1", label: "Headphone Cue", kind: "button" },
  { id: "deckA.loop4", group: "Deck 1", label: "Auto-Loop 4 Beats", kind: "button" },
  { id: "deckA.loopIn", group: "Deck 1", label: "Loop In", kind: "button" },
  { id: "deckA.loopOut", group: "Deck 1", label: "Loop Out", kind: "button" },
  { id: "deckA.loopExit", group: "Deck 1", label: "Loop Exit", kind: "button" },
  { id: "deckA.hotCue1", group: "Deck 1", label: "Hot Cue 1", kind: "button" },
  { id: "deckA.hotCue2", group: "Deck 1", label: "Hot Cue 2", kind: "button" },
  { id: "deckA.hotCue3", group: "Deck 1", label: "Hot Cue 3", kind: "button" },
  { id: "deckA.hotCue4", group: "Deck 1", label: "Hot Cue 4", kind: "button" },
  { id: "deckA.hotCue5", group: "Deck 1", label: "Hot Cue 5", kind: "button" },
  { id: "deckA.hotCue6", group: "Deck 1", label: "Hot Cue 6", kind: "button" },
  { id: "deckA.hotCue7", group: "Deck 1", label: "Hot Cue 7", kind: "button" },
  { id: "deckA.hotCue8", group: "Deck 1", label: "Hot Cue 8", kind: "button" },

  { id: "deckB.play", group: "Deck 2", label: "Play / Pause", kind: "button" },
  { id: "deckB.cue", group: "Deck 2", label: "Cue", kind: "button" },
  { id: "deckB.sync", group: "Deck 2", label: "Sync", kind: "button" },
  { id: "deckB.jog", group: "Deck 2", label: "Jog Wheel / Scratch", kind: "jog" },
  { id: "deckB.pitch", group: "Deck 2", label: "Tempo / Pitch Fader", kind: "fader" },
  { id: "deckB.fader", group: "Deck 2", label: "Channel Fader", kind: "fader" },
  { id: "deckB.gain", group: "Deck 2", label: "Trim / Gain", kind: "fader" },
  { id: "deckB.eqHigh", group: "Deck 2", label: "EQ High", kind: "fader" },
  { id: "deckB.eqMid", group: "Deck 2", label: "EQ Mid", kind: "fader" },
  { id: "deckB.eqLow", group: "Deck 2", label: "EQ Low", kind: "fader" },
  { id: "deckB.filter", group: "Deck 2", label: "Filter (LPF/HPF)", kind: "fader" },
  { id: "deckB.headphoneCue", group: "Deck 2", label: "Headphone Cue", kind: "button" },
  { id: "deckB.loop4", group: "Deck 2", label: "Auto-Loop 4 Beats", kind: "button" },
  { id: "deckB.loopIn", group: "Deck 2", label: "Loop In", kind: "button" },
  { id: "deckB.loopOut", group: "Deck 2", label: "Loop Out", kind: "button" },
  { id: "deckB.loopExit", group: "Deck 2", label: "Loop Exit", kind: "button" },
  { id: "deckB.hotCue1", group: "Deck 2", label: "Hot Cue 1", kind: "button" },
  { id: "deckB.hotCue2", group: "Deck 2", label: "Hot Cue 2", kind: "button" },
  { id: "deckB.hotCue3", group: "Deck 2", label: "Hot Cue 3", kind: "button" },
  { id: "deckB.hotCue4", group: "Deck 2", label: "Hot Cue 4", kind: "button" },
  { id: "deckB.hotCue5", group: "Deck 2", label: "Hot Cue 5", kind: "button" },
  { id: "deckB.hotCue6", group: "Deck 2", label: "Hot Cue 6", kind: "button" },
  { id: "deckB.hotCue7", group: "Deck 2", label: "Hot Cue 7", kind: "button" },
  { id: "deckB.hotCue8", group: "Deck 2", label: "Hot Cue 8", kind: "button" },
];

const STORAGE_KEY = "flixer-dj:midi-mappings:v1";

/**
 * Standard 2-deck DJ controller preset (Pioneer DDJ / Numark / Hercules / Reloop style).
 * Ch 1 (0) = Deck 1, Ch 2 (1) = Deck 2, Ch 7 (6) = Mixer.
 */
export function createDefaultMidiBindings(): MidiBinding[] {
  const deckBindings = (prefix: "deckA" | "deckB", ch: number): MidiBinding[] => [
    { actionId: `${prefix}.play`, type: "note", channel: ch, number: 0x0b },
    { actionId: `${prefix}.cue`, type: "note", channel: ch, number: 0x0c },
    { actionId: `${prefix}.sync`, type: "note", channel: ch, number: 0x58 },
    { actionId: `${prefix}.headphoneCue`, type: "note", channel: ch, number: 0x54 },
    { actionId: `${prefix}.loop4`, type: "note", channel: ch, number: 0x14 },
    { actionId: `${prefix}.loopIn`, type: "note", channel: ch, number: 0x10 },
    { actionId: `${prefix}.loopOut`, type: "note", channel: ch, number: 0x11 },
    { actionId: `${prefix}.loopExit`, type: "note", channel: ch, number: 0x4d },
    { actionId: `${prefix}.fader`, type: "cc", channel: ch, number: 0x13, mode: "absolute" },
    { actionId: `${prefix}.gain`, type: "cc", channel: ch, number: 0x04, mode: "absolute" },
    { actionId: `${prefix}.eqHigh`, type: "cc", channel: ch, number: 0x07, mode: "absolute" },
    { actionId: `${prefix}.eqMid`, type: "cc", channel: ch, number: 0x0b, mode: "absolute" },
    { actionId: `${prefix}.eqLow`, type: "cc", channel: ch, number: 0x0f, mode: "absolute" },
    { actionId: `${prefix}.filter`, type: "cc", channel: ch, number: 0x17, mode: "absolute" },
    { actionId: `${prefix}.pitch`, type: "cc", channel: ch, number: 0x00, mode: "absolute" },
    { actionId: `${prefix}.jog`, type: "cc", channel: ch, number: 0x22, mode: "relative" },
    { actionId: `${prefix}.hotCue1`, type: "note", channel: ch, number: 0x00 },
    { actionId: `${prefix}.hotCue2`, type: "note", channel: ch, number: 0x01 },
    { actionId: `${prefix}.hotCue3`, type: "note", channel: ch, number: 0x02 },
    { actionId: `${prefix}.hotCue4`, type: "note", channel: ch, number: 0x03 },
    { actionId: `${prefix}.hotCue5`, type: "note", channel: ch, number: 0x04 },
    { actionId: `${prefix}.hotCue6`, type: "note", channel: ch, number: 0x05 },
    { actionId: `${prefix}.hotCue7`, type: "note", channel: ch, number: 0x06 },
    { actionId: `${prefix}.hotCue8`, type: "note", channel: ch, number: 0x07 },
  ];

  return [
    { actionId: "mixer.crossfader", type: "cc", channel: 6, number: 0x1f, mode: "absolute" },
    { actionId: "mixer.masterVolume", type: "cc", channel: 6, number: 0x08, mode: "absolute" },
    ...deckBindings("deckA", 0),
    ...deckBindings("deckB", 1),
  ];
}

export class MidiController {
  private engine: DjAudioEngine;
  private access: MIDIAccess | null = null;

  public readonly state = reactive({
    supported: typeof navigator !== "undefined" && typeof navigator.requestMIDIAccess === "function",
    connected: false,
    error: null as string | null,
    inputs: [] as MidiDeviceInfo[],
    outputs: [] as MidiDeviceInfo[],
    selectedInputId: "all",
    learningActionId: null as MidiActionId | null,
    lastMessage: "",
    bindings: [] as MidiBinding[],
  });

  constructor(engine: DjAudioEngine) {
    this.engine = engine;
    this.state.bindings = this.loadBindings();
  }

  private loadBindings(): MidiBinding[] {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as MidiBinding[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return createDefaultMidiBindings();
  }

  private saveBindings(): void {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state.bindings));
      }
    } catch {
      // Ignore storage errors
    }
  }

  public async connect(): Promise<void> {
    if (!this.state.supported) {
      this.state.error = "Web MIDI API is not supported in this browser (use Chrome, Edge, or Opera).";
      return;
    }
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.access = access;
      this.state.error = null;
      this.syncDevices();
      access.onstatechange = () => this.syncDevices();
    } catch (err) {
      this.state.error = err instanceof Error ? err.message : "MIDI permission denied.";
    }
  }

  private syncDevices(): void {
    if (!this.access) return;
    const inputs: MidiDeviceInfo[] = [];
    const outputs: MidiDeviceInfo[] = [];

    this.access.inputs.forEach((input) => {
      inputs.push({
        id: input.id,
        name: input.name || "MIDI Controller",
        manufacturer: input.manufacturer || "",
        state: input.state,
      });
      input.onmidimessage = (ev) => {
        if (this.state.selectedInputId !== "all" && input.id !== this.state.selectedInputId) return;
        if (ev.data) this.handleMidiMessage(ev.data);
      };
    });

    this.access.outputs.forEach((output) => {
      outputs.push({
        id: output.id,
        name: output.name || "MIDI Output",
        manufacturer: output.manufacturer || "",
        state: output.state,
      });
    });

    this.state.inputs = inputs;
    this.state.outputs = outputs;
    this.state.connected = inputs.some((d) => d.state === "connected");
  }

  public startLearn(actionId: MidiActionId): void {
    this.state.learningActionId = actionId;
  }

  public cancelLearn(): void {
    this.state.learningActionId = null;
  }

  public clearBinding(actionId: MidiActionId): void {
    this.state.bindings = this.state.bindings.filter((b) => b.actionId !== actionId);
    this.saveBindings();
  }

  public resetToDefault(): void {
    this.state.bindings = createDefaultMidiBindings();
    this.saveBindings();
  }

  public clearAllBindings(): void {
    this.state.bindings = [];
    this.saveBindings();
  }

  public getBinding(actionId: MidiActionId): MidiBinding | undefined {
    return this.state.bindings.find((b) => b.actionId === actionId);
  }

  public handleMidiMessage(data: Uint8Array): void {
    if (data.length < 2) return;
    const status = data[0];
    const msgType = status & 0xf0;
    const channel = status & 0x0f;
    const number = data[1] & 0x7f;
    const value = data.length > 2 ? data[2] & 0x7f : 0;

    let type: "note" | "cc" | null = null;
    let isNoteOff = false;
    if (msgType === 0x90) {
      type = "note";
      if (value === 0) isNoteOff = true;
    } else if (msgType === 0x80) {
      type = "note";
      isNoteOff = true;
    } else if (msgType === 0xb0) {
      type = "cc";
    }
    if (!type) return;

    this.state.lastMessage = `Ch ${channel + 1} • ${type === "note" ? "Note" : "CC"} 0x${number.toString(16).padStart(2, "0")} • Val ${value}`;

    // MIDI Learn capture
    if (this.state.learningActionId) {
      if (isNoteOff) return;
      const actionId = this.state.learningActionId;
      const meta = MIDI_ACTIONS.find((a) => a.id === actionId);
      const mode: MidiBinding["mode"] =
        meta?.kind === "jog" ? "relative" : type === "cc" ? "absolute" : "toggle";

      this.state.bindings = this.state.bindings.filter(
        (b) => b.actionId !== actionId && !(b.type === type && b.channel === channel && b.number === number),
      );
      this.state.bindings.push({ actionId, type, channel, number, mode });
      this.state.learningActionId = null;
      this.saveBindings();
      return;
    }

    const matches = this.state.bindings.filter((b) => b.type === type && b.channel === channel && b.number === number);
    for (const binding of matches) {
      this.dispatchAction(binding, value, isNoteOff);
    }
  }

  private dispatchAction(binding: MidiBinding, value: number, isNoteOff: boolean): void {
    const norm = value / 127;
    const id = binding.actionId;

    if (id === "mixer.crossfader") {
      this.engine.setCrossfader(norm * 2 - 1);
      return;
    }
    if (id === "mixer.masterVolume") {
      this.engine.setMasterVolume(norm * 1.5);
      return;
    }
    if (id === "mixer.automix") {
      if (!isNoteOff) this.engine.toggleAutomix();
      return;
    }

    const deckId: DeckId | null = id.startsWith("deckA.") ? "A" : id.startsWith("deckB.") ? "B" : null;
    if (!deckId) return;
    const sub = id.slice(6);

    switch (sub) {
      case "play":
        if (!isNoteOff) {
          this.engine.togglePlay(deckId);
          this.sendLed(binding, this.engine.decks[deckId].playing);
        }
        break;
      case "cue":
        this.engine.triggerCue(deckId, !isNoteOff);
        break;
      case "sync":
        if (!isNoteOff) {
          this.engine.syncDeck(deckId);
          this.sendLed(binding, this.engine.decks[deckId].sync);
        }
        break;
      case "headphoneCue":
        if (!isNoteOff) {
          this.engine.decks[deckId].headphoneCue = !this.engine.decks[deckId].headphoneCue;
          this.sendLed(binding, this.engine.decks[deckId].headphoneCue);
        }
        break;
      case "fader":
        this.engine.setChannelFader(deckId, norm);
        break;
      case "gain":
        this.engine.setDeckGain(deckId, norm * 2);
        break;
      case "eqHigh":
        this.engine.setDeckEq(deckId, "high", norm * 36 - 24);
        break;
      case "eqMid":
        this.engine.setDeckEq(deckId, "mid", norm * 36 - 24);
        break;
      case "eqLow":
        this.engine.setDeckEq(deckId, "low", norm * 36 - 24);
        break;
      case "filter":
        this.engine.setDeckFilter(deckId, norm * 2 - 1);
        break;
      case "pitch": {
        const range = this.engine.decks[deckId].pitchRange || 0.08;
        // Standard DJ pitch faders: top (0) = -range or +range; support center-detent 64 = 1.0
        const rate = 1 + (norm * 2 - 1) * range;
        this.engine.setPlaybackRate(deckId, rate, true);
        break;
      }
      case "jog": {
        // Relative MIDI encoder: 64-centered (65..127 = CW, 1..63 = CCW) or 2's complement (1..63 CW, 65..127 CCW)
        let delta = 0;
        if (value > 64) delta = value - 64;
        else if (value < 64 && value > 0) delta = value - 64;
        if (delta !== 0) {
          this.engine.nudge(deckId, delta * 0.015);
        }
        break;
      }
      case "loop4":
        if (!isNoteOff) this.engine.toggleAutoLoop(deckId, 4);
        break;
      case "loopIn":
        if (!isNoteOff) this.engine.setLoopIn(deckId);
        break;
      case "loopOut":
        if (!isNoteOff) this.engine.setLoopOut(deckId);
        break;
      case "loopExit":
        if (!isNoteOff) this.engine.exitLoop(deckId);
        break;
      default:
        if (sub.startsWith("hotCue") && !isNoteOff) {
          const idx = Number(sub.replace("hotCue", "")) - 1;
          if (Number.isInteger(idx) && idx >= 0 && idx < 8) {
            this.engine.triggerHotCue(deckId, idx, false);
          }
        }
        break;
    }
  }

  private sendLed(binding: MidiBinding, on: boolean): void {
    if (!this.access || binding.type !== "note") return;
    const msg = [0x90 | (binding.channel & 0x0f), binding.number & 0x7f, on ? 0x7f : 0x00];
    this.access.outputs.forEach((out) => {
      try {
        out.send(msg);
      } catch {
        // Ignore disconnected outputs
      }
    });
  }

  public dispose(): void {
    if (this.access) {
      this.access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      this.access.onstatechange = null;
    }
  }
}
