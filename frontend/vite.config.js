import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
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

// The PowerPoint and Word viewer libraries are bundled separately with esbuild into /vendor/, outside the
// main build: pptx-preview pulls in the whole echarts charting library, and bundling it with the app needs
// more memory than Render's 384 MB build limit. The app loads each one only when such a file is opened.
const require = createRequire(import.meta.url);
const versionOf = (pkg) => JSON.parse(fs.readFileSync(path.join(path.dirname(require.resolve(pkg)), '..', 'package.json'), 'utf8')).version;
const VENDOR = Object.fromEntries(['pptx-preview', 'docx-preview'].map((pkg) => [pkg, `${pkg}-${versionOf(pkg)}.js`]));
const bundleVendor = (pkg, outfile) =>
  esbuild({
    // Re-export the package's ES module build, so the app gets its named exports.
    stdin: { contents: `export * from '${pkg}';`, resolveDir: path.dirname(fileURLToPath(import.meta.url)), loader: 'js' },
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    write: !!outfile,
    outfile: outfile || VENDOR[pkg],
    logLevel: 'error',
  });

function viewerVendors() {
  let outDir = 'dist';
  const devBundles = {};
  return {
    name: 'viewer-vendors',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    config: () => ({ define: { __VENDOR_FILES__: JSON.stringify(VENDOR) } }),
    configureServer(server) {
      for (const [pkg, file] of Object.entries(VENDOR)) {
        server.middlewares.use(`/vendor/${file}`, async (req, res, next) => {
          try {
            devBundles[pkg] ??= bundleVendor(pkg).then((r) => r.outputFiles[0].contents);
            res.setHeader('Content-Type', 'text/javascript');
            res.end(Buffer.from(await devBundles[pkg]));
          } catch (err) {
            next(err);
          }
        });
      }
    },
    async closeBundle() {
      for (const [pkg, file] of Object.entries(VENDOR)) await bundleVendor(pkg, path.join(outDir, 'vendor', file));
    },
  };
}

// In development the API is proxied so the browser sees a single origin
// (secure, httpOnly session cookies work without any CORS gymnastics).
export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsAssets(), viewerVendors()],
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
