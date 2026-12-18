import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// The site is served from https://<account>.github.io/electricitygame/.
const BASE = '/electricitygame/';

export default defineConfig({
  base: BASE,
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      // The game decides when to switch to a new version: see src/state/offline.ts.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '50 Hz',
        short_name: '50 Hz',
        description: 'Run the electricity grid of a town: keep production equal to consumption.',
        display: 'standalone',
        background_color: '#0d1218',
        theme_color: '#0d1218',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
