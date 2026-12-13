import env from './config/env.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import errorHandler from './middleware/errorHandler.js';
import { originGuard, apiLimiter } from './middleware/security.js';
import { resumePendingDocuments } from './services/documentProcessor.js';
import { isAIConfigured } from './utils/ai/gemini.js';
import { findSoffice } from './utils/extractors/libreoffice.js';

import authRoute from './routes/authRoute.js';
import folderRoute from './routes/folderRoute.js';
import documentRoute from './routes/documentRoute.js';
import flashcardRoute from './routes/flashcardRoute.js';
import aiRoute from './routes/aiRoute.js';
import quizRoute from './routes/quizRoute.js';
import progressRoute from './routes/progressRoute.js';
import supportRoute from './routes/supportRoute.js';
import adminRoute from './routes/adminRoute.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

if (env.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
        'img-src': ["'self'", 'data:', 'blob:'],
        'frame-src': ["'self'", 'blob:'],
        'object-src': ["'self'"],
        'connect-src': ["'self'"],
        // HTTPS redirects are the hosting platform's job; upgrading here breaks plain-HTTP local runs.
        'upgrade-insecure-requests': null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, cb) => cb(null, !origin || env.clientUrls.includes(origin.replace(/\/$/, ''))),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type'],
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    success: dbUp,
    status: dbUp ? 'ok' : 'degraded',
    database: dbUp ? 'connected' : 'disconnected',
    ai: isAIConfigured() ? 'configured' : 'missing GEMINI_API_KEY',
    uptime: Math.round(process.uptime()),
  });
});

app.use('/api', apiLimiter, originGuard);
app.use('/api/auth', authRoute);
app.use('/api/folders', folderRoute);
app.use('/api/documents', documentRoute);
app.use('/api/flashcards', flashcardRoute);
app.use('/api/ai', aiRoute);
app.use('/api/quizzes', quizRoute);
app.use('/api/progress', progressRoute);
app.use('/api/support', supportRoute);
app.use('/api/admin', adminRoute);

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'Route not found', statusCode: 404 });
});

// In production the built frontend is served by this same server (single origin).
const clientDist = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(path.join(clientDist, 'index.html'))) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.use(errorHandler);

const start = async () => {
  await connectDB();
  const server = app.listen(env.port, () => {
    console.log(`[server] EazyLearn AI API running in ${env.nodeEnv} mode on http://localhost:${env.port}`);
    if (!isAIConfigured()) console.warn('[server] GEMINI_API_KEY is missing — AI features are disabled until you add it to backend/.env');
  });

  findSoffice().then((bin) =>
    console.log(bin ? `[server] LibreOffice found (${bin}) — legacy .doc/.ppt supported` : '[server] LibreOffice not found — legacy .doc/.ppt uploads disabled (.docx/.pptx work)')
  );
  resumePendingDocuments().catch((err) => console.error('[process] resume failed:', err.message));

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down…`);
    server.close(() => mongoose.connection.close(false).finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

process.on('unhandledRejection', (err) => {
  console.error('[server] Unhandled rejection:', err);
});

start();
