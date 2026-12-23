import { defineConfig } from 'vite';
export default defineConfig({
  build: {
    target: 'es2022',
    // Rapier embeds its WebAssembly, so its chunk is large by design.
    chunkSizeWarningLimit: 4600,
    // Libraries get their own files: players keep them cached when only the game changes.
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'physics', test: /node_modules[\\/]@dimforge/ },
      { name: 'three', test: /node_modules[\\/]three/ },
    ] } } },
  },
});
