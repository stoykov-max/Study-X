import type { Request, Response } from 'express';
import {
  type RateLimiter,
  type ValidatedTutorRequest,
  AuthVerificationError,
  extractBearerToken,
  validateTutorPayload,
} from './authAndRateLimit.ts';

export interface TutorRouteDependencies {
  verifyToken: (token: string) => Promise<string>;
  minuteLimiter: RateLimiter;
  hourLimiter: RateLimiter;
  isConfigured: () => boolean;
  generate: (request: ValidatedTutorRequest, uid: string) => Promise<string | null>;
}

function errorTextForClassification(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return '';
}

export function createTutorHandler(dependencies: TutorRouteDependencies) {
  return async (req: Request, res: Response): Promise<void> => {
    let uid: string;
    try {
      const token = extractBearerToken(req.headers.authorization);
      uid = await dependencies.verifyToken(token);
    } catch (error: unknown) {
      if (error instanceof AuthVerificationError) {
        res.status(error.status).json({ error: error.message, code: error.code });
      } else {
        res.status(401).json({
          error: 'Unable to verify student session. Please sign in again.',
          code: 'AUTH_VERIFICATION_FAILED',
        });
      }
      return;
    }

    const minuteCheck = dependencies.minuteLimiter.check(`uid:${uid}`);
    if (!minuteCheck.allowed) {
      res.setHeader('Retry-After', String(minuteCheck.retryAfterSec));
      res.status(429).json({
        error: `Too many AI Tutor requests. Please wait ${minuteCheck.retryAfterSec}s before sending another question.`,
        code: 'RATE_LIMITED_MINUTE',
      });
      return;
    }
    const hourCheck = dependencies.hourLimiter.check(`uid:${uid}`);
    if (!hourCheck.allowed) {
      res.setHeader('Retry-After', String(hourCheck.retryAfterSec));
      res.status(429).json({
        error: 'Hourly AI Tutor limit reached for this account. Please try again later.',
        code: 'RATE_LIMITED_HOUR',
      });
      return;
    }

    const validation = validateTutorPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error, code: validation.code });
      return;
    }
    if (!dependencies.isConfigured()) {
      res.status(503).json({
        error: 'AI Tutor is not configured on this server yet. Add GEMINI_API_KEY in the server secrets to enable live responses.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const reply = (await dependencies.generate(validation.data, uid))?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'The AI service returned an empty response. Please try rephrasing your question.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }
      res.setHeader('X-RateLimit-Remaining', String(minuteCheck.remaining));
      res.json({ reply, mode: validation.data.mode, model: 'gemini-helium', requestedByUid: uid, timestamp: new Date().toISOString() });
    } catch (error: unknown) {
      const message = errorTextForClassification(error);
      const isAuth = /API_KEY_INVALID|PERMISSION_DENIED|\b403\b|\b401\b/.test(message);
      const isQuota = /RESOURCE_EXHAUSTED|\b429\b/.test(message);
      if (isAuth) {
        res.status(502).json({
          error: 'The server Gemini API key is invalid or lacks permission. Verify the server-side key configuration.',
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

      // Do not log provider message bodies, prompt content, tokens, or student identifiers.
      console.error('AI Tutor upstream request failed (category=unclassified).');
      res.status(502).json({
        error: 'Unable to reach the AI Tutor service right now. Please try again shortly.',
        code: 'UPSTREAM_ERROR',
      });
    }
  };
}
