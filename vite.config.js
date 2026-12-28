import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  server: { watch: { ignored: ['**/qa/out/**', '**/*.log', '**/*.zip'] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
})
