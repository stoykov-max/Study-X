import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createRateLimiter,
  verifyFirebaseIdToken,
} from './server/authAndRateLimit.ts';
import { createTutorHandler } from './server/tutorRoute.ts';
import { geminiProvider } from './server/providers/geminiProvider.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function loadFirebaseProjectId(): string {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

// Per-student sliding-window limits: 15 requests/min and 60 requests/hour
const tutorMinuteLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15 });
const tutorHourLimiter = createRateLimiter({ windowMs: 3_600_000, maxRequests: 60 });

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api/ai/tutor', express.json({ limit: '64kb' }));
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const configured = geminiProvider.isConfigured();
    res.json({
      configured,
      authRequired: true,
      model: configured ? 'gemini-helium' : null,
      provider: 'Server-side Gemini API proxy',
      note: configured
        ? 'Live AI Tutor endpoint is active and protected by Firebase Authentication.'
        : 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets to enable live AI responses.',
    });
  });

  app.post('/api/ai/tutor', createTutorHandler({
    verifyToken: async (token) => {
      const verified = await verifyFirebaseIdToken(token, {
        projectId: FIREBASE_PROJECT_ID,
        requireEmailVerified: true,
      });
      return verified.uid;
    },
    minuteLimiter: tutorMinuteLimiter,
    hourLimiter: tutorHourLimiter,
    isConfigured: () => geminiProvider.isConfigured(),
    generate: (request) => geminiProvider.generate(request),
  }));

  // Handle malformed/oversized JSON bodies explicitly
  app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
    if (
      err &&
      typeof err === 'object' &&
      'type' in err &&
      (err as { type?: unknown }).type === 'entity.too.large'
    ) {
      res.status(413).json({
        error: 'Request payload is too large. Please shorten your message.',
        code: 'PAYLOAD_TOO_LARGE',
      });
      return;
    }
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({
        error: 'Malformed JSON request body.',
        code: 'INVALID_JSON',
      });
      return;
    }
    next(err);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STUDY X server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start STUDY X server:', err);
  process.exit(1);
});
