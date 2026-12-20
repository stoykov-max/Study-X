import crypto from 'node:crypto';

export type TutorMode =
  | 'concept'
  | 'step-by-step'
  | 'doubt'
  | 'summary'
  | 'practice';

export const ALLOWED_TUTOR_MODES: readonly TutorMode[] = [
  'concept',
  'step-by-step',
  'doubt',
  'summary',
  'practice',
];

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const MAX_JWT_LENGTH = 8192;
const CLOCK_SKEW_SECONDS = 60;

export class AuthVerificationError extends Error {
  public readonly status: 401 | 403;
  public readonly code: string;

  constructor(message: string, status: 401 | 403 = 401, code = 'INVALID_TOKEN') {
    super(message);
    this.name = 'AuthVerificationError';
    this.status = status;
    this.code = code;
  }
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  authTime: number;
}

export type CertFetcher = () => Promise<{ certs: Record<string, string>; maxAgeSeconds: number }>;

let certCache: { certs: Record<string, string>; expiresAtMs: number } | null = null;

function parseMaxAge(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  const parsed = match ? Number(match[1]) : 3600;
  if (!Number.isFinite(parsed) || parsed <= 0) return 300;
  return Math.min(parsed, 86400);
}

async function fetchGoogleSecureTokenCerts(): Promise<{
  certs: Record<string, string>;
  maxAgeSeconds: number;
}> {
  const response = await fetch(GOOGLE_CERTS_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new AuthVerificationError(
      'Unable to fetch authentication signing keys.',
      401,
      'CERT_FETCH_FAILED',
    );
  }
  const certs = (await response.json()) as Record<string, string>;
  if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
    throw new AuthVerificationError('Authentication signing keys unavailable.', 401, 'CERT_EMPTY');
  }
  return { certs, maxAgeSeconds: parseMaxAge(response.headers.get('cache-control')) };
}

async function getCertForKid(
  kid: string,
  fetchCerts: CertFetcher,
  nowMs: number,
  useCache: boolean,
): Promise<string | null> {
  if (useCache && certCache && certCache.expiresAtMs > nowMs && certCache.certs[kid]) {
    return certCache.certs[kid];
  }

  const fresh = await fetchCerts();
  if (useCache) {
    certCache = {
      certs: fresh.certs,
      expiresAtMs: nowMs + fresh.maxAgeSeconds * 1000,
    };
  }
  return fresh.certs[kid] ?? null;
}

function decodeBase64UrlJson<T>(segment: string): T {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Not a JSON object');
    }
    return parsed as T;
  } catch {
    throw new AuthVerificationError('Malformed authentication token.', 401, 'MALFORMED_TOKEN');
  }
}

export function extractBearerToken(header: string | string[] | undefined): string {
  const value = Array.isArray(header) ? header[0] : header;
  if (!value || typeof value !== 'string') {
    throw new AuthVerificationError(
      'Authentication required. Please sign in to use AI Tutor.',
      401,
      'AUTH_REQUIRED',
    );
  }
  const match = value.match(/^Bearer\s+(\S+)$/);
  if (!match || !match[1]) {
    throw new AuthVerificationError(
      'Invalid authorization header format.',
      401,
      'INVALID_AUTH_HEADER',
    );
  }
  return match[1];
}

export interface VerifyTokenOptions {
  projectId: string;
  requireEmailVerified?: boolean;
  fetchCerts?: CertFetcher;
  nowMs?: number;
}

export async function verifyFirebaseIdToken(
  token: string,
  options: VerifyTokenOptions,
): Promise<VerifiedFirebaseToken> {
  const {
    projectId,
    requireEmailVerified = true,
    fetchCerts = fetchGoogleSecureTokenCerts,
    nowMs = Date.now(),
  } = options;

  if (!projectId) {
    throw new AuthVerificationError(
      'Server authentication project ID is not configured.',
      401,
      'AUTH_CONFIG_MISSING',
    );
  }

  if (typeof token !== 'string' || token.length < 32 || token.length > MAX_JWT_LENGTH) {
    throw new AuthVerificationError('Invalid authentication token.', 401, 'INVALID_TOKEN');
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new AuthVerificationError('Malformed authentication token.', 401, 'MALFORMED_TOKEN');
  }

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown; typ?: unknown }>(headerSeg);
  if (header.alg !== 'RS256') {
    throw new AuthVerificationError(
      'Unsupported authentication token algorithm.',
      401,
      'INVALID_ALG',
    );
  }
  if (typeof header.kid !== 'string' || header.kid.length === 0 || header.kid.length > 128) {
    throw new AuthVerificationError('Authentication token missing key ID.', 401, 'MISSING_KID');
  }

  const useCache = fetchCerts === fetchGoogleSecureTokenCerts;
  const certPem = await getCertForKid(header.kid, fetchCerts, nowMs, useCache);
  if (!certPem) {
    throw new AuthVerificationError('Unknown authentication signing key.', 401, 'UNKNOWN_KID');
  }

  let signatureValid = false;
  try {
    const signature = Buffer.from(signatureSeg, 'base64url');
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerSeg}.${payloadSeg}`);
    verifier.end();
    signatureValid = verifier.verify(certPem, signature);
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    throw new AuthVerificationError('Authentication token signature is invalid.', 401, 'BAD_SIGNATURE');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadSeg);
  const nowSec = Math.floor(nowMs / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new AuthVerificationError('Authentication token audience mismatch.', 401, 'INVALID_AUD');
  }
  if (payload.iss !== expectedIssuer) {
    throw new AuthVerificationError('Authentication token issuer mismatch.', 401, 'INVALID_ISS');
  }
  if (typeof payload.sub !== 'string' || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    throw new AuthVerificationError('Authentication token missing subject ID.', 401, 'INVALID_SUB');
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new AuthVerificationError('Authentication session expired. Please refresh and try again.', 401, 'TOKEN_EXPIRED');
  }
  if (
    typeof payload.iat !== 'number' ||
    !Number.isFinite(payload.iat) ||
    payload.iat > nowSec + CLOCK_SKEW_SECONDS
  ) {
    throw new AuthVerificationError('Authentication token issued-at time is invalid.', 401, 'INVALID_IAT');
  }
  if (
    typeof payload.auth_time !== 'number' ||
    !Number.isFinite(payload.auth_time) ||
    payload.auth_time > nowSec + CLOCK_SKEW_SECONDS
  ) {
    throw new AuthVerificationError('Authentication time claim is invalid.', 401, 'INVALID_AUTH_TIME');
  }

  const emailVerified = payload.email_verified === true;
  if (requireEmailVerified && !emailVerified) {
    throw new AuthVerificationError(
      'Verify your student email address before using AI Tutor.',
      403,
      'EMAIL_NOT_VERIFIED',
    );
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified,
    authTime: payload.auth_time,
  };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  check: (key: string, nowMs?: number) => RateLimitResult;
  size: () => number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
}): RateLimiter {
  const { windowMs, maxRequests, maxTrackedKeys = 5000 } = options;
  if (!Number.isInteger(windowMs) || windowMs < 1 || !Number.isInteger(maxRequests) || maxRequests < 1
    || !Number.isInteger(maxTrackedKeys) || maxTrackedKeys < 1) {
    throw new Error('Rate limiter settings must be positive integers.');
  }
  const buckets = new Map<string, number[]>();

  const prune = (nowMs: number) => {
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) {
        buckets.delete(key);
      } else if (kept.length !== timestamps.length) {
        buckets.set(key, kept);
      }
    }
  };

  return {
    check(key: string, nowMs = Date.now()): RateLimitResult {
      if (buckets.size > 0 && (buckets.size >= maxTrackedKeys || Math.random() < 0.05)) {
        prune(nowMs);
      }
      const cutoff = nowMs - windowMs;
      const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

      // Fail closed for new identities instead of evicting active buckets under key-flood pressure.
      if (existing.length === 0 && !buckets.has(key) && buckets.size >= maxTrackedKeys) {
        const oldestActive = Math.min(...Array.from(buckets.values()).flat());
        const retryAfterSec = Math.max(1, Math.ceil((oldestActive + windowMs - nowMs) / 1000));
        return { allowed: false, remaining: 0, retryAfterSec };
      }

      if (existing.length >= maxRequests) {
        const oldest = existing[0] ?? nowMs;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
        buckets.set(key, existing);
        return { allowed: false, remaining: 0, retryAfterSec };
      }

      existing.push(nowMs);
      buckets.set(key, existing);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.length),
        retryAfterSec: 0,
      };
    },
    size() {
      return buckets.size;
    },
  };
}

export interface ValidatedTutorRequest {
  prompt: string;
  mode: TutorMode;
  subject: string;
  chapter: string;
  grade: string;
  board: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export type PayloadValidationResult =
  | { ok: true; data: ValidatedTutorRequest }
  | { ok: false; error: string; code: string };

function readOptionalBoundedString(
  raw: unknown,
  field: string,
  maxLen: number,
  fallback: string,
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: fallback };
  if (typeof raw !== 'string') return { ok: false, error: `${field} must be a string.` };
  const trimmed = raw.trim();
  if (trimmed.length > maxLen) {
    return { ok: false, error: `${field} exceeds the ${maxLen} character limit.` };
  }
  return { ok: true, value: trimmed || fallback };
}

export function validateTutorPayload(body: unknown): PayloadValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object.', code: 'INVALID_BODY' };
  }

  const record = body as Record<string, unknown>;
  const allowedFields = new Set(['prompt', 'mode', 'subject', 'chapter', 'grade', 'board', 'history']);
  const unknownFields = Object.keys(record).filter((field) => !allowedFields.has(field));
  if (unknownFields.length) {
    return { ok: false, error: `Unsupported request field: ${unknownFields[0]}.`, code: 'UNKNOWN_FIELD' };
  }
  if (typeof record.prompt !== 'string') {
    return { ok: false, error: 'Please enter a question or topic before sending.', code: 'INVALID_PROMPT' };
  }
  const prompt = record.prompt.trim();
  if (!prompt) {
    return { ok: false, error: 'Please enter a question or topic before sending.', code: 'EMPTY_PROMPT' };
  }
  if (prompt.length > 4000) {
    return { ok: false, error: 'Message exceeds the 4,000 character limit.', code: 'PROMPT_TOO_LONG' };
  }

  let mode: TutorMode = 'concept';
  if (record.mode !== undefined) {
    if (typeof record.mode !== 'string' || !ALLOWED_TUTOR_MODES.includes(record.mode as TutorMode)) {
      return { ok: false, error: 'Unsupported tutoring mode.', code: 'INVALID_MODE' };
    }
    mode = record.mode as TutorMode;
  }

  const subjectRes = readOptionalBoundedString(record.subject, 'Subject', 120, 'General Academics');
  if (!subjectRes.ok) return { ok: false, error: subjectRes.error, code: 'INVALID_SUBJECT' };

  const chapterRes = readOptionalBoundedString(record.chapter, 'Chapter', 160, '');
  if (!chapterRes.ok) return { ok: false, error: chapterRes.error, code: 'INVALID_CHAPTER' };

  const gradeRes = readOptionalBoundedString(record.grade, 'Grade', 60, 'Senior Secondary');
  if (!gradeRes.ok) return { ok: false, error: gradeRes.error, code: 'INVALID_GRADE' };

  const boardRes = readOptionalBoundedString(record.board, 'Board', 60, 'Universal');
  if (!boardRes.ok) return { ok: false, error: boardRes.error, code: 'INVALID_BOARD' };

  const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  if (record.history !== undefined) {
    if (!Array.isArray(record.history)) {
      return { ok: false, error: 'Conversation history must be an array.', code: 'INVALID_HISTORY' };
    }
    if (record.history.length > 12) {
      return { ok: false, error: 'Conversation history exceeds the maximum of 12 messages.', code: 'HISTORY_TOO_LARGE' };
    }
    let totalHistoryCharacters = 0;
    for (const [index, item] of record.history.entries()) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, error: 'Invalid conversation history entry.', code: 'INVALID_HISTORY_ITEM' };
      }
      const entry = item as Record<string, unknown>;
      const unknownHistoryFields = Object.keys(entry).filter((field) => field !== 'role' && field !== 'content');
      if (unknownHistoryFields.length) {
        return { ok: false, error: 'Unsupported conversation history field.', code: 'UNKNOWN_HISTORY_FIELD' };
      }
      if (entry.role !== 'user' && entry.role !== 'assistant') {
        return { ok: false, error: 'Invalid message role in conversation history.', code: 'INVALID_HISTORY_ROLE' };
      }
      if (typeof entry.content !== 'string') {
        return { ok: false, error: 'Conversation history message content must be text.', code: 'INVALID_HISTORY_CONTENT' };
      }
      const content = entry.content.trim();
      if (content.length > 4000) {
        return { ok: false, error: 'A conversation history message exceeds 4,000 characters.', code: 'HISTORY_ITEM_TOO_LONG' };
      }
      totalHistoryCharacters += content.length;
      if (totalHistoryCharacters > 12_000) {
        return { ok: false, error: 'Conversation history exceeds the 12,000 character total limit.', code: 'HISTORY_TOO_LARGE' };
      }
      if (index >= record.history.length - 6 && content.length > 0) {
        history.push({ role: entry.role, content: content.slice(0, 800) });
      }
    }
  }

  return {
    ok: true,
    data: {
      prompt,
      mode,
      subject: subjectRes.value,
      chapter: chapterRes.value,
      grade: gradeRes.value,
      board: boardRes.value,
      history,
    },
  };
}
