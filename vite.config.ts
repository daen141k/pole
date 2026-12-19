import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  publicDir: 'lab',
  server: { port: 4620, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.work/**'] } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/three/build/three.core.')) return 'core'
          if (id.includes('/three/build/three.module.')) return 'renderer'
        },
      },
    },
  },
})
