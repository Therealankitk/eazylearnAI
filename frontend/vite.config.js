import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

// pdf.js (the phone/tablet PDF viewer) loads character maps, standard fonts and image decoders on demand.
// They are served from /pdfjs/ in development and copied into dist/pdfjs/ by the build.
const PDFJS_DIR = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const PDFJS_ASSETS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

function pdfjsAssets() {
  let outDir = 'dist';
  return {
    name: 'pdfjs-assets',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const [folder, ...rest] = decodeURIComponent((req.url || '').split('?')[0]).split('/').filter(Boolean);
        const file = path.join(PDFJS_DIR, folder || '', ...rest);
        if (!PDFJS_ASSETS.includes(folder) || !file.startsWith(path.join(PDFJS_DIR, folder)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return next();
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        else if (file.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript');
        fs.createReadStream(file).pipe(res);
      });
    },
    closeBundle() {
      for (const folder of PDFJS_ASSETS) {
        fs.cpSync(path.join(PDFJS_DIR, folder), path.join(outDir, 'pdfjs', folder), { recursive: true });
      }
    },
  };
}

// In development the API is proxied so the browser sees a single origin
// (secure, httpOnly session cookies work without any CORS gymnastics).
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssets()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY || 'http://localhost:8000', changeOrigin: false },
    },
  },
  preview: {
    proxy: {
      '/api': { target: process.env.VITE_API_PROXY || 'http://localhost:8000', changeOrigin: false },
    },
  },
});
