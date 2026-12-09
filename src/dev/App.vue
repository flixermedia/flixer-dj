<script setup lang="ts">
import { createStandaloneDemoTracks } from "../audio/DemoSynth";
import FlixerDjApp from "../components/FlixerDjApp.vue";

const demoTracks = createStandaloneDemoTracks();
</script>

<template>
  <FlixerDjApp station-name="Flixer Radio Live" :initial-tracks="demoTracks" />
</template>
