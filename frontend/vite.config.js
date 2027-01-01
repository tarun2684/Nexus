import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg'],
            manifest: {
                name: 'Nexus', short_name: 'Nexus',
                description: 'Level up your real life with quests, streaks, and friends.',
                theme_color: '#33332f', background_color: '#1a1a2e',
                display: 'standalone', orientation: 'portrait',
                icons: [
                    { src: '/icons/nexus-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
                    { src: '/icons/nexus-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
                    { src: '/icons/nexus-maskable.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
                ],
            },
            workbox: {
                navigateFallback: '/index.html',
                runtimeCaching: [
                    { urlPattern: function (_a) {
                            var url = _a.url;
                            return url.pathname.startsWith('/api/');
                        }, handler: 'NetworkFirst', options: { cacheName: 'nexus-api', networkTimeoutSeconds: 3, expiration: { maxEntries: 80, maxAgeSeconds: 300 } } },
                    { urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.+/i, handler: 'CacheFirst', options: { cacheName: 'nexus-fonts', expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } } },
                ],
            },
        }),
    ],
    server: {
        port: 3000,
        proxy: {
            '/api': {
                target: 'http://localhost:8000',
                changeOrigin: true,
                rewrite: function (path) { return path.replace(/^\/api/, ''); }
            }
        }
    }
});
