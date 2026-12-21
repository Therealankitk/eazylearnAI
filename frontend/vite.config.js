import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { build as esbuild } from 'esbuild';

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

// The PowerPoint viewer library (pptx-preview, which pulls in the whole echarts charting library) is bundled
// separately with esbuild into /vendor/, outside the main build: bundling it with the app needs more memory
// than Render's 384 MB build limit. The app loads it only when a PowerPoint file is opened.
const require = createRequire(import.meta.url);
const PPTX_VERSION = require('pptx-preview/package.json').version;
const PPTX_FILE = `pptx-preview-${PPTX_VERSION}.js`;
const bundlePptxPreview = (outfile) =>
  esbuild({
    entryPoints: [require.resolve('pptx-preview')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    write: !!outfile,
    outfile: outfile || PPTX_FILE,
    logLevel: 'error',
  });

function pptxPreviewVendor() {
  let outDir = 'dist';
  let devBundle;
  return {
    name: 'pptx-preview-vendor',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    config: () => ({ define: { __PPTX_PREVIEW_FILE__: JSON.stringify(PPTX_FILE) } }),
    configureServer(server) {
      server.middlewares.use(`/vendor/${PPTX_FILE}`, async (req, res, next) => {
        try {
          devBundle ??= bundlePptxPreview().then((r) => r.outputFiles[0].contents);
          res.setHeader('Content-Type', 'text/javascript');
          res.end(Buffer.from(await devBundle));
        } catch (err) {
          next(err);
        }
      });
    },
    async closeBundle() {
      await bundlePptxPreview(path.join(outDir, 'vendor', PPTX_FILE));
    },
  };
}

// In development the API is proxied so the browser sees a single origin
// (secure, httpOnly session cookies work without any CORS gymnastics).
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssets(), pptxPreviewVendor()],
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
