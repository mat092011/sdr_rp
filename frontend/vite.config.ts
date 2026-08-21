import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // The prerender script reads the manifest to inject each route's CSS and JS
    // chunks; the landing pages are lazy-loaded, so their stylesheet is not in the
    // template and the page would otherwise paint unstyled.
    manifest: !isSsrBuild,
    rollupOptions: {
      // Vendor splitting is a browser concern; in the SSR bundle those packages are
      // external, and naming them here is a build error.
      output: isSsrBuild
        ? {}
        : {
            manualChunks: {
              'react-vendor': ['react', 'react-dom', 'react-router-dom'],
              'auth': ['better-auth/react', 'better-auth/client/plugins'],
              'i18n': ['i18next', 'react-i18next', 'i18next-browser-languagedetector'],
              'query': ['@tanstack/react-query'],
              'charts': ['recharts'],
              'forms': ['react-hook-form', 'zod'],
            },
          },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
    },
  },
}));
