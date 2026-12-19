import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  type TutorMode,
  AuthVerificationError,
  createRateLimiter,
  extractBearerToken,
  validateTutorPayload,
  verifyFirebaseIdToken,
} from './server/authAndRateLimit.ts';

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

const MODE_INSTRUCTIONS: Record<TutorMode, string> = {
  concept:
    'Provide a crystal-clear concept explanation structured with: Core Principle, Intuition, Key Formula/Rules, and one worked example. Keep it concise, accurate, and tailored to the student level.',
  'step-by-step':
    'Solve or break down the academic query step by step with numbered reasoning steps, explicit intermediate equations or logic, and a clear Final Answer or Takeaway.',
  doubt:
    'Directly address the student misconception or doubt. Clarify why the confusion occurs, contrast the incorrect vs correct reasoning, and verify understanding with one quick check question.',
  summary:
    'Generate a crisp revision summary sheet with: Essential Definitions, Core Laws/Formulas, Common Exam Pitfalls, and a 3-point rapid recall checklist.',
  practice:
    'Generate 3 targeted practice questions (1 MCQ with options A–D, 1 short-answer, 1 analytical/long-answer) with brief marking hints and answers in a clearly separated Answer Key section at the end.',
};

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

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
    const client = getGeminiClient();
    res.json({
      configured: Boolean(client),
      authRequired: true,
      model: client ? 'gemini-helium' : null,
      provider: 'Server-side Gemini API proxy',
      note: client
        ? 'Live AI Tutor endpoint is active and protected by Firebase Authentication.'
        : 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets to enable live AI responses.',
    });
  });

  app.post('/api/ai/tutor', async (req: Request, res: Response) => {
    // 1. Verify Firebase ID token & email verification BEFORE checking API config or calling Gemini
    let authenticatedUid: string;
    try {
      const token = extractBearerToken(req.headers.authorization);
      const verified = await verifyFirebaseIdToken(token, {
        projectId: FIREBASE_PROJECT_ID,
        requireEmailVerified: true,
      });
      authenticatedUid = verified.uid;
    } catch (err: unknown) {
      if (err instanceof AuthVerificationError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(401).json({
        error: 'Unable to verify student session. Please sign in again.',
        code: 'AUTH_VERIFICATION_FAILED',
      });
      return;
    }

    // 2. Enforce per-student rate limits (minute burst + hourly budget)
    const minCheck = tutorMinuteLimiter.check(`uid:${authenticatedUid}`);
    if (!minCheck.allowed) {
      res.setHeader('Retry-After', String(minCheck.retryAfterSec));
      res.status(429).json({
        error: `Too many AI Tutor requests. Please wait ${minCheck.retryAfterSec}s before sending another question.`,
        code: 'RATE_LIMITED_MINUTE',
      });
      return;
    }
    const hourCheck = tutorHourLimiter.check(`uid:${authenticatedUid}`);
    if (!hourCheck.allowed) {
      res.setHeader('Retry-After', String(hourCheck.retryAfterSec));
      res.status(429).json({
        error: 'Hourly AI Tutor limit reached for this account. Please try again later.',
        code: 'RATE_LIMITED_HOUR',
      });
      return;
    }

    // 3. Strictly validate request fields and length limits
    const validation = validateTutorPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error, code: validation.code });
      return;
    }
    const { prompt, mode, subject, chapter, grade, board, history } = validation.data;

    // 4. Verify server-side Gemini configuration
    const client = getGeminiClient();
    if (!client) {
      res.status(503).json({
        error: 'AI Tutor is not configured on this server yet. Add GEMINI_API_KEY in the Secrets panel to enable live responses.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    const systemInstruction = [
      'You are the STUDY X Academic Tutor, a rigorous, clear, encouraging educator for students across Classes 1–12 and competitive exams.',
      `Student context: ${grade} · ${board} · Subject: ${subject}${chapter ? ` · Chapter: ${chapter}` : ''}.`,
      MODE_INSTRUCTIONS[mode],
      'Use clean Markdown with short headings, bullet points, and clear plain-text or Unicode math notation. Never fabricate citations or claim external actions.',
    ].join('\n');

    const conversationContext =
      history.length > 0
        ? `Previous context:\n${history
            .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
            .join('\n')}\n\nCurrent student request:\n${prompt}`
        : prompt;

    try {
      const interaction = await client.interactions.create({
        model: 'gemini-helium',
        input: conversationContext,
        system_instruction: systemInstruction,
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'The AI service returned an empty response. Please try rephrasing your question.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      res.setHeader('X-RateLimit-Remaining', String(minCheck.remaining));
      res.json({
        reply,
        mode,
        model: 'gemini-helium',
        requestedByUid: authenticatedUid,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      const isAuth =
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('403') ||
        message.includes('401');
      const isQuota =
        message.includes('RESOURCE_EXHAUSTED') || message.includes('429');

      if (isAuth) {
        res.status(502).json({
          error: 'The server Gemini API key is invalid or lacks permission. Please verify it in Settings > Secrets.',
          code: 'API_KEY_ERROR',
        });
        return;
      }
      if (isQuota) {
        res.status(429).json({
          error: 'Rate limit or quota reached for the Gemini API key. Please wait a moment and try again.',
          code: 'QUOTA_EXCEEDED',
        });
        return;
      }

      // Log minimal non-PII diagnostic info (UID prefix only, never prompt text or tokens)
      console.error(`AI Tutor upstream error [uid:${authenticatedUid.slice(0, 8)}]:`, message.slice(0, 200));
      res.status(502).json({
        error: 'Unable to reach the AI Tutor service right now. Please try again shortly.',
        code: 'UPSTREAM_ERROR',
      });
    }
  });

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
