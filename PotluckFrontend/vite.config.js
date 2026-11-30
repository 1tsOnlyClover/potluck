import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve('public/build'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        miniMaker: resolve('js/mini-maker.js'),
        modeller: resolve('js/modeller.js'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
});
