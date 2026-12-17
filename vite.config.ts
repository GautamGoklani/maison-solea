import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/postcss'
export default defineConfig({
  root: 'apps/web',
  css: { postcss: { plugins: [tailwind()] } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'validation', test: /[\\/]zod[\\/]/ },
            { name: 'animation', test: /[\\/](?:motion-dom|motion-utils|framer-motion)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5176,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:4176' },
  },
})
