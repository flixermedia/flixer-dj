import { describe, expect, it } from "vitest";
import { DjAudioEngine } from "../audio/DjAudioEngine";
import { MidiController } from "./MidiController";

describe("MidiController", () => {
  it("dispatches default 2-deck CC & Note messages to DjAudioEngine", () => {
    const engine = new DjAudioEngine();
    const midi = new MidiController(engine);

    // Crossfader on Ch 7 (0xB6), CC 0x1F, value 127 -> +1.0 (Deck B)
    midi.handleMidiMessage(new Uint8Array([0xb6, 0x1f, 127]));
    expect(engine.mixer.crossfader).toBeCloseTo(1, 3);

    // Deck A Channel Fader on Ch 1 (0xB0), CC 0x13, value 64 -> ~0.504
    midi.handleMidiMessage(new Uint8Array([0xb0, 0x13, 64]));
    expect(engine.decks.A.channelFader).toBeCloseTo(64 / 127, 3);

    // Deck B EQ High on Ch 2 (0xB1), CC 0x07, value 0 -> -24 dB
    midi.handleMidiMessage(new Uint8Array([0xb1, 0x07, 0]));
    expect(engine.decks.B.eqHigh).toBe(-24);

    // Deck A Headphone Cue Note On Ch 1 (0x90), Note 0x54, Vel 127 -> toggles true
    midi.handleMidiMessage(new Uint8Array([0x90, 0x54, 127]));
    expect(engine.decks.A.headphoneCue).toBe(true);
  });

  it("supports MIDI Learn to bind custom hardware controls", () => {
    const engine = new DjAudioEngine();
    const midi = new MidiController(engine);

    midi.startLearn("mixer.crossfader");
    // User moves custom CC 42 on Channel 3 (0xB2)
    midi.handleMidiMessage(new Uint8Array([0xb2, 0x2a, 64]));

    const bound = midi.getBinding("mixer.crossfader");
    expect(bound).toMatchObject({
      actionId: "mixer.crossfader",
      type: "cc",
      channel: 2,
      number: 42,
      mode: "absolute",
    });

    // Moving CC 42 on Ch 3 to 0 now sets crossfader to -1
    midi.handleMidiMessage(new Uint8Array([0xb2, 0x2a, 0]));
    expect(engine.mixer.crossfader).toBe(-1);
  });
});
