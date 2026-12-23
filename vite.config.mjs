import { defineConfig } from 'vite'

export default defineConfig({
  assetsInclude: ['**/*.bin'],
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 16000000,
    modulePreload: false,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 6000,
  },
})
