import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [tailwindcss()],
    oxc: {
        jsx: { runtime: 'automatic', importSource: 'preact' },
    },
    build: {
        assetsInlineLimit: 0,
    },
    server: {
        proxy: {
            '/api': { target: 'http://127.0.0.1:8080', ws: true },
            '/up': 'http://127.0.0.1:8080',
        },
    },
});
