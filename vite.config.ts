import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const crossOriginIsolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  // Keep asset URLs relative so GitHub Pages project sites work under /NeonBand/.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png', 'about.html', 'robots.txt'],
      manifest: {
        id: './',
        name: 'NeonBand Synthesizer',
        short_name: 'NeonBand',
        description: 'A web-based electronic synthesizer with offline export and sampling.',
        lang: 'zh-CN',
        start_url: './',
        scope: './',
        theme_color: '#0f0f14',
        background_color: '#0f0f14',
        display: 'standalone',
        categories: ['music', 'productivity'],
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Faust voices must also work after the first visit without a network.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,json,webmanifest,txt}'],
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    // Allow the generated hostnames used by the development preview.
    allowedHosts: true,
    headers: crossOriginIsolationHeaders,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
    headers: crossOriginIsolationHeaders,
  },
  build: {
    target: 'esnext',
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
  },
})
