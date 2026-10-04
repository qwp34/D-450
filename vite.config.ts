import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Phaser 번들 자체가 1MB를 넘어서 기본 경고가 항상 뜨므로 한도를 올려둔다.
    chunkSizeWarningLimit: 1600,
  },
});
