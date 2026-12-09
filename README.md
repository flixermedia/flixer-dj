<div align="center">

<img src="https://raw.githubusercontent.com/flixermedia/flixer/main/resources/logo/flixer-logo.png" alt="Flixer logo" width="112" />

# Flixer DJ

**In-browser DJ studio for your own media.**

[Flixer](https://github.com/flixermedia/flixer) · [Flixer Web](https://github.com/flixermedia/flixer-web) · [Documentation](https://docs.flixer.dev) · [Report an issue](https://github.com/flixermedia/flixer-dj/issues)

</div>

---

> [!WARNING]
> **Under active development.** Flixer components and integration contracts may change. Review release notes before upgrading production installations.

> [!NOTE]
> **Role in Flixer:** Standalone Vue 3, TypeScript, Web Audio API, and Web MIDI DJ library (`@flixermedia/dj`) used by [Flixer Web](https://github.com/flixermedia/flixer-web) to power live manual radio station broadcasts and user DJ studio sessions.

## Screenshots

### Pro 2-Deck & Dual Stacked Waveforms

![Flixer DJ Pro View](docs/screenshots/flixer-dj-pro.png)

### Classic Vinyl Turntables

![Flixer DJ Vinyl Turntables](docs/screenshots/flixer-dj-vinyl.png)

### Music Library & Playlist Crates

![Flixer DJ Library Crates](docs/screenshots/flixer-dj-crates.png)

## Features

- **Dual Performance Views:** Switch seamlessly between **Pro** (dual stacked beat-grid waveforms) and **Classic Turntables** (spinning vinyl platters with tonearm & cover art).
- **Beat-Grid Sync & Quantized Looping:** Automatic BPM detection, beat-marker snapping, phase-aligned **Sync**, and beat-quantized **Auto-Loop** (`1/4` to `16` beats) + manual `IN` / `OUT` / `EXIT` controls.
- **8 Hot Cues per Deck:** Musical section hot cues (`Intro`, `Groove`, `Buildup`, `Drop`) plus custom cue points with shift/right-click clear.
- **Channel Mixer, 3-Band EQ & FX:** High/Mid/Low EQ knobs, resonant Filter, Gain, Channel Volume faders, LED VU meters, Crossfader with selectable curves (`Equal Power`, `Linear`, `Cut`), and per-deck FX (`Echo`, `Reverb`, `Filter`, `Flanger`, `Bitcrush`).
- **8-Pad Sampler & Automix:** Built-in synthesized one-shot sampler pads, Automix auto-transitions, and live microphone input with talk-over routing.
- **Web MIDI & MIDI Learn:** Connect hardware DJ controllers via Web MIDI, load the built-in Pioneer DDJ / Generic 2-Deck preset, or map any fader, knob, button, or jog wheel with one-click **MIDI Learn**.
- **Drag-and-Drop & Flixer Library Integration:** Drag tracks directly from Flixer Music Libraries, Playlists, Albums, or local audio files onto either deck or waveform, and broadcast live over WebSocket (`GO LIVE`) to Flixer manual radio stations.

## Getting started

### Run standalone studio preview

Requires Node.js 18+ and npm:

```bash
git clone https://github.com/flixermedia/flixer-dj.git
cd flixer-dj
npm install
npm run dev
```

Open `http://localhost:5173` to launch the standalone studio with built-in demo synth tracks and local file drag-and-drop.

### Use as a library in Vue 3

```vue
<script setup lang="ts">
import { FlixerDjApp } from '@flixermedia/dj'
import '@flixermedia/dj/style.css'
</script>

<template>
  <FlixerDjApp
    station-name="Flixer DJ Studio"
    :library="libraryAdapter"
    :broadcast="broadcastAdapter"
    :can-broadcast="true"
  />
</template>
```

## Testing & Build

```bash
npm run build   # Type-check (vue-tsc) and build library + type declarations
npm test        # Run unit tests (Vitest)
```

## Ecosystem

Part of the [Flixer](https://github.com/flixermedia/flixer) platform. See the [ecosystem guide](https://docs.flixer.dev/ecosystem) for all services.

## Contributing

Bug reports, pull requests, and documentation improvements are welcome. Open an [issue](https://github.com/flixermedia/flixer-dj/issues) or submit a pull request.

## Licence

Check the applicable licence for this component before redistributing it.

---

<div align="center">

**Your media. Your server. Your rules.**

</div>
