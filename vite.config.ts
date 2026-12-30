import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version?: string;
};

const basePath = process.env.VITE_BASE_PATH || '/';
const isNativeBuild =
  process.env.VITE_TARGET === 'android' || process.env.VITE_TARGET === 'desktop';

/** Other websites open in the developer's browser must not reach the dev-only endpoints below. */
function isForeignRequest(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return false;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

/**
 * Local dev-only server proxy for POST /api/ai-advisor.
 * Reads DEEPSEEK_API_KEY strictly on the Node.js server side (never bundled to client JS).
 */
function sepurAiDevProxyPlugin(mode: string): Plugin {
  return {
    name: 'sepur-ai-dev-proxy',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '');
      const apiKey = (env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_API_KEY || '').trim();
      const model = (env.DEEPSEEK_MODEL || process.env.DEEPSEEK_MODEL || 'deepseek-flash').trim();
      const handbookPath = resolve(process.cwd(), 'docs/ai/SEPUR_AI_HANDBOOK.md');

      server.middlewares.use('/api/ai-advisor', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        if (isForeignRequest(req)) {
          res.statusCode = 403;
          res.end();
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          try {
            if (!apiKey) {
              res.statusCode = 503;
              res.end(
                JSON.stringify({
                  ok: false,
                  error: 'DEEPSEEK_API_KEY belum diset di .env.local (server-side).',
                })
              );
              return;
            }

            const body = JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}') as {
              advisorPreference?: string;
              message?: string;
              history?: Array<{ role: string; content: string }>;
              snapshot?: unknown;
            };

            const message = typeof body.message === 'string' ? body.message.trim().slice(0, 400) : '';
            if (!message) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: 'Pesan kosong.' }));
              return;
            }

            const handbook = readFileSync(handbookPath, 'utf-8').trim();
            const advisorPreference =
              body.advisorPreference === 'wibowo' ||
              body.advisorPreference === 'hendra' ||
              body.advisorPreference === 'rania'
                ? body.advisorPreference
                : 'auto';

            const history = Array.isArray(body.history)
              ? body.history
                  .filter(
                    (h) =>
                      h &&
                      (h.role === 'user' || h.role === 'assistant') &&
                      typeof h.content === 'string'
                  )
                  .slice(-6)
                  .map((h) => ({ role: h.role, content: h.content.slice(0, 500) }))
              : [];

            let snapshotJson = JSON.stringify(body.snapshot ?? {});
            if (snapshotJson.length > 18_000) snapshotJson = snapshotJson.slice(0, 18_000);

            const userContent = [
              `advisorPreference: ${advisorPreference}`,
              '<GAME_STATE_JSON>',
              snapshotJson,
              '</GAME_STATE_JSON>',
              '<PLAYER_MESSAGE>',
              message,
              '</PLAYER_MESSAGE>',
              'Ingat: kembalikan HANYA JSON valid {status, advisor, reply, actions}.',
            ].join('\n');

            const dsRes = await fetch('https://api.deepseek.com/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify({
                model,
                messages: [{ role: 'system', content: handbook }, ...history, { role: 'user', content: userContent }],
                response_format: { type: 'json_object' },
                temperature: 0.35,
                max_tokens: 900,
                effort: 'low',
              }),
            });

            if (!dsRes.ok) {
              const errText = await dsRes.text().catch(() => '');
              res.statusCode = 502;
              res.end(
                JSON.stringify({
                  ok: false,
                  error: `DeepSeek error ${dsRes.status}: ${errText.slice(0, 200)}`,
                })
              );
              return;
            }

            const dsJson = (await dsRes.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const rawContent = dsJson.choices?.[0]?.message?.content ?? '{}';
            res.statusCode = 200;
            res.end(JSON.stringify({ ok: true, rawContent }));
          } catch (err) {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                ok: false,
                error: err instanceof Error ? err.message : 'Proxy dev AI error',
              })
            );
          }
        });
      });
    },
  };
}

/**
 * Local dev-only endpoint for the SimCity-style Track & Emplasemen Editor:
 * - GET  /__dev/map-editor-status      -> { ok: true, devWritable: true }
 * - POST /__dev/save-map-overrides     -> validates & writes src/sim/mapOverrides.json atomically
 */
function sepurMapEditorDevPlugin(): Plugin {
  return {
    name: 'sepur-map-editor-dev-writer',
    configureServer(server) {
      const targetPath = resolve(process.cwd(), 'src/sim/mapOverrides.json');

      server.middlewares.use('/__dev/map-editor-status', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, devWritable: true, file: 'src/sim/mapOverrides.json' }));
      });

      server.middlewares.use('/__dev/save-map-overrides', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        if (isForeignRequest(req)) {
          res.statusCode = 403;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes <= 5 * 1024 * 1024) chunks.push(chunk);
        });
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (totalBytes > 5 * 1024 * 1024) {
            res.statusCode = 413;
            res.end(JSON.stringify({ ok: false, error: 'Payload terlalu besar (> 5 MB).' }));
            return;
          }
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
              version?: number;
              stations?: Record<string, unknown>;
              segments?: Record<string, unknown>;
            };
            if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: 'Format MapOverrideBundle tidak valid.' }));
              return;
            }
            const { writeFileSync } = await import('node:fs');
            writeFileSync(targetPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf-8');
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                ok: true,
                savedAt: new Date().toISOString(),
                file: 'src/sim/mapOverrides.json',
              })
            );
          } catch (err) {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                ok: false,
                error: err instanceof Error ? err.message : 'Gagal menulis mapOverrides.json.',
              })
            );
          }
        });
      });
    },
  };
}

/**
 * Puts the loading journey straight into index.html so players see it on the first paint,
 * before any JavaScript has downloaded. React removes it once the title screen is ready.
 */
function sepurBootShellPlugin(): Plugin {
  const read = (file: string) => readFileSync(resolve(process.cwd(), 'src/boot', file), 'utf-8');
  return {
    name: 'sepur-boot-shell',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const css = read('journey.css')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s*\n\s*/g, '');
        const scene = read('journeyScene.html').split('%BASE_URL%').join(basePath);
        const script = read('bootInline.js').replace(/\/\*[\s\S]*?\*\//g, '').trim();
        const shell =
          `<div id="boot-shell" class="jl">${scene}<div class="jl-panel">` +
          '<div class="jl-name">Indonesia Railway Manager</div>' +
          '<div class="jl-label" role="status">Menyiapkan permainan</div>' +
          '<div class="jl-slow">Butuh waktu lebih lama dari biasanya</div>' +
          '<button type="button" class="jl-retry">Muat ulang</button>' +
          `</div></div><script>${script}</script>`;
        // GitHub Pages cannot send headers, so the policy is a meta tag. Pixi and the 3D decoders need 'unsafe-eval';
        // the Google hosts serve the sign-in popup and analytics, and Cloudflare adds its visitor statistics on the live site.
        const csp = [
          `script-src 'self' 'sha256-${createHash('sha256').update(script).digest('base64')}' 'unsafe-eval' https://apis.google.com https://www.googletagmanager.com https://static.cloudflareinsights.com`,
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join('; ');
        const cspMeta =
          ctx.server || isNativeBuild ? '' : `<meta http-equiv="Content-Security-Policy" content="${csp}" />`;
        // The app's stylesheet would hold back the first paint, so it follows the shell
        const appCss = html.match(/[ \t]*<link rel="stylesheet"[^>]*href="[^"]*\/assets\/[^>]*>\n?/g) ?? [];
        return appCss
          .reduce((out, link) => out.replace(link, () => ''), html)
          .replace('<meta charset="UTF-8" />', (tag) => `${tag}${cspMeta}`)
          .replace('</head>', () => `<style>${css}</style></head>`)
          .replace('<!--boot-shell-->', () => `${shell}${appCss.join('').trim()}`);
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: basePath,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version ?? '0.1.0'),
  },
  plugins: [
    react(),
    sepurAiDevProxyPlugin(mode),
    sepurMapEditorDevPlugin(),
    sepurBootShellPlugin(),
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
      ],
      manifest: {
        id: basePath,
        name: 'Indonesia Railway Manager',
        short_name: 'Railway Manager',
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
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,svg,woff2}', 'icons/*.png'],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sepur-visual-assets-v2',
              expiration: {
                maxEntries: 280,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/models/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sepur-models-3d-v1',
              expiration: {
                // 144 rolling stock LOD files, the ultra files and station shells: a lower cap would evict them on every visit
                maxEntries: 240,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/audio/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sepur-audio-v2',
              expiration: {
                maxEntries: 60,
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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('pixi.js') || id.includes('@pixi')) return 'vendor-pixi';
            if (id.includes('/three/')) return 'vendor-three';
            if (id.includes('firebase') || id.includes('@firebase')) return 'vendor-firebase';
            if (id.includes('@sentry')) return 'vendor-sentry';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/scheduler/') ||
              id.includes('/zustand/')
            ) {
              return 'vendor-react';
            }
          }
          return undefined;
        },
      },
    },
  },
  clearScreen: false,
  server: {
    // Phones on the same network: pnpm dev --host
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
}));
