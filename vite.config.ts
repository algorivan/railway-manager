import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version?: string;
};

const basePath = process.env.VITE_BASE_PATH || '/';
const isNativeBuild =
  process.env.VITE_TARGET === 'android' || process.env.VITE_TARGET === 'desktop';

export default defineConfig({
  base: basePath,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version ?? '0.1.0'),
  },
  plugins: [
    react(),
    VitePWA({
      disable: isNativeBuild,
      registerType: 'prompt',
      injectRegister: null, // Managed cleanly by AppUpdatePrompt (skips inside native Capacitor)
            includeAssets: [
              'icons/favicon.png',
              'icons/apple-touch-icon.png',
              'icons/icon-192.png',
              'icons/icon-512.png',
              'icons/icon-maskable-512.png',
              'assets/trains/*.png',
              'assets/characters/*.png',
            ],
            manifest: {
              id: basePath,
              name: 'Sepur Simulator — Nusantara Rail Manager',
              short_name: 'Sepur Simulator',
              description:
                'Simulasi manajemen & dispatch kereta api Pulau Jawa: rakit rangkaian, atur GAPEKA, kelola depo & ekspansi jaringan.',
              lang: 'id',
              start_url: basePath,
              scope: basePath,
              display: 'standalone',
              orientation: 'any',
              theme_color: '#005a9c',
              background_color: '#005a9c',
              categories: ['games', 'simulation'],
              icons: [
                {
                  src: 'icons/icon-192.png',
                  sizes: '192x192',
                  type: 'image/png',
                  purpose: 'any',
                },
                {
                  src: 'icons/icon-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'any',
                },
                {
                  src: 'icons/icon-maskable-512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'maskable',
                },
              ],
            },
            workbox: {
              maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
              globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', 'assets/research/*.webp', 'assets/dining/*.webp'],
              cleanupOutdatedCaches: true,
              runtimeCaching: [
                {
                  urlPattern: ({ url }) => url.pathname.includes('/models/'),
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'sepur-models-3d-v1',
                    expiration: {
                      maxEntries: 32,
                      maxAgeSeconds: 60 * 60 * 24 * 30,
                    },
                  },
                },
                {
                  urlPattern: ({ url }) => url.pathname.includes('/audio/'),
                  handler: 'CacheFirst',
                  options: {
                    cacheName: 'sepur-audio-v1',
                    expiration: {
                      maxEntries: 40,
                      maxAgeSeconds: 60 * 60 * 24 * 30,
                    },
                  },
                },
                {
                  urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
                  handler: 'StaleWhileRevalidate',
                  options: {
                    cacheName: 'sepur-fonts-v1',
                    expiration: {
                      maxEntries: 12,
                      maxAgeSeconds: 60 * 60 * 24 * 365,
                    },
                  },
                },
              ],
            },
          }),
  ],
  clearScreen: false,
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
});
