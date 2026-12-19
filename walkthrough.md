# Security Summary

Phase 2 hardened the STUDY X backend API, Cloud Firestore rules, data persistence layer, analytics calculations, and account management flows without redesigning the application or removing existing features.

### Key Protections Added
- **Authenticated AI Tutor Endpoint (`POST /api/ai/tutor`)**: The server now requires a Firebase Authentication `Bearer` ID token, verifies its RS256 cryptographic signature against Google's public x509 signing certificates (cached using `Cache-Control: max-age`), validates `aud`, `iss`, `sub`, `exp`, `iat`, and `auth_time`, and requires `email_verified === true` (`401` for missing/invalid/expired tokens, `403` for unverified accounts).
- **Per-Student Rate Limiting & Payload Controls**: Added sliding-window rate limits keyed strictly by authenticated `uid` (15 requests/min, 60 requests/hour) returning `429` with `Retry-After`, a `64kb` JSON body limit on `/api/ai/tutor`, strict field/length/enum validation (`prompt <= 4000`, `subject <= 120`, `chapter <= 160`, `history <= 12` entries supplied with latest 6 kept and trimmed), explicit `400`/`413` JSON error handling, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `x-powered-by` disabled.
- **API Key Isolation**: `GEMINI_API_KEY` remains strictly server-side (`server.ts`) and is checked only after authentication, rate limiting, and payload validation succeed. Upstream error logs record only an 8-character UID prefix and truncated error message — never prompt text or tokens.
- **Firestore Rules Hardening (`/firestore.rules`)**: Verified ownership enforcement across `/users/{userId}` and all 9 subcollections, added `isSafeUrl()` restricting `avatarUrl` and `externalUrl` to empty, relative `/`, or `http(s)://` URLs, and enforced ISO `YYYY-MM-DD` `dayKey` format and allowed weekday labels (`Mon`–`Sun`) on `activity` logs. Re-deployed to project `artful-balm-96t0w` (database `ai-studio-studyxmasterbuil-2fb89adc-91de-487e-913e-d79dcabed0a6`).
- **Legacy Storage Removed**: Deleted `/src/lib/storage/localStorageRepository.ts`, removed the obsolete `'localStorage'` backend type and sync repository interface from `/src/lib/storage/types.ts`, removed unused `INITIAL_WEEKLY_ACTIVITY` and `createSeedStoreData()` mock helpers from `/src/data/seedData.ts`, and updated stale local-storage copy in `AiTutorPage.tsx` and `ResourcesPage.tsx`. Confirmed zero `localStorage`/`sessionStorage`/`GEMINI_API_KEY` matches remain in `src/`.
- **Real Study-Hour, Streak, and Exam Analytics**: Implemented date-keyed activity persistence (`upsertActivityDayDoc` + `limit(90)` chronological watch), real current-week series (`buildWeeklyActivitySeries`), real consecutive-day streak computation (`calculateStudyStreak`), an inline **Log Study Session** form on the Dashboard, automatic `topicsCompleted` increments when a topic transitions to `Studied`/`Mastered`, and honest nullable `avgScore` (`—` / `No graded tests`) when a subject has zero graded attempts.
- **Secure Password Reset & Error Handling**: Added `sendPasswordResetEmail` in `AuthContext.tsx` with non-enumerating confirmation copy for `auth/user-not-found`, additional auth error mappings (`auth/user-disabled`, `auth/missing-email`, `auth/requires-recent-login`, `auth/invalid-login-credential`), and a dedicated **Reset your password** flow in `AuthPage.tsx`.

## PoC Verification

### 1. Automated Unit & Static Contract Tests
Command:
```bash
npx eslint firestore.rules && npx --yes tsx --test server/authAndRateLimit.test.ts src/utils/academicMath.test.ts firestore.rules.test.ts
```
Result: **Exit 0 — 30/30 tests passed (5 suites, 0 failed)**:
- `server/authAndRateLimit.test.ts`: Real RSA-2048 JWT verification tests (valid token accepted, missing/malformed Bearer rejected, `email_verified: false` -> `403`, `alg: 'none'`, unknown `kid`, wrong signing key, wrong `aud`, wrong `iss`, expired token, future `iat`, empty `sub` -> `401`), per-UID rate-limiter isolation (`studentA` throttled does not affect `studentB`, resets after window), and payload validation bounds.
- `src/utils/academicMath.test.ts`: Syllabus weighting, exam scoring with negative marking & subjective pending review, prioritization, `buildWeeklyActivitySeries` multi-week exclusion, `calculateStudyStreak` (empty, consecutive ending today, ongoing ending yesterday, gap breaks streak, zero-effort days ignored), and nullable `avgScore` when no graded exams exist.
- `firestore.rules.test.ts`: Default-deny root, no open `allow: if true`, `/users` list blocked, `isVerifiedOwner` on all writes, owner-scoped `list` filters on all 9 subcollections, immutable `uid`/`email`/`createdAt`, bounded arrays, `tutorHistory` update denied, `isSafeUrl` check, ISO `dayKey` format check, plus an in-process simulated cross-account isolation model across two student accounts.

### 2. Live HTTP Endpoint Security Checks (`http://localhost:3000`)
- `GET /api/ai/status` -> `200 OK` (`authRequired: true`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, no API key returned).
- `POST /api/ai/tutor` (no `Authorization` header) -> `401` (`AUTH_REQUIRED`).
- `POST /api/ai/tutor` (forged Bearer token) -> `401` (`MALFORMED_TOKEN`).
- `POST /api/ai/tutor` (`Basic` auth scheme) -> `401` (`INVALID_AUTH_HEADER`).
- `POST /api/ai/tutor` (70KB JSON body) -> `413` (`PAYLOAD_TOO_LARGE`).
- `POST /api/ai/tutor` (malformed JSON) -> `400` (`INVALID_JSON`).

### 3. Build, Type Check, Rules Deploy & Browser Check
- `npx eslint firestore.rules`: **0 errors**.
- `deploy_firebase`: Updated `/firestore.rules` deployed successfully to `artful-balm-96t0w`.
- `compile_applet` (`vite build`): **Succeeded**.
- `lint_applet` (`tsc --noEmit`): **Succeeded**.
- Playwright check on `http://localhost:3000` (`1440x900` desktop & `390x844` mobile): Sign In, Forgot password reset mode, invalid-email alert (`Enter a valid student email address.`), Back to Sign In — **0 console errors, 0 warnings**.

### 4. Remaining Limitations (Disclosed Honestly)
- **Live multi-account end-to-end verification (2–10 real students)**: Not executed automatically in this sandbox because real verified Firebase user credentials cannot be provisioned headlessly here, and `Email/Password` sign-in must be enabled in Firebase Console (`Authentication -> Sign-in method`) for multi-student email accounts.
- **Firebase Emulator Suite execution**: `java` is not installed in this container, so Firestore rules were tested via `@firebase/eslint-plugin-security-rules`, static contract assertions, and an in-process policy simulation — not against a live Firestore Rules Emulator instance. Run the live emulator or two-account tests manually before public rollout.
- **In-memory rate limiter**: Per-UID rate limits live in server memory; they reset on process restart and are not shared across multiple horizontal server instances (use Redis/distributed store before multi-instance production scaling).
- **ID token revocation**: Token verification validates RS256 signatures and claims without checking Firebase revocation lists (revocation checks require IAM credentials outside Starter Tier).
- **Dependency audit**: Only `bun.lock` is present (no `package-lock.json`); `npm audit` was not run against a lockfile.
- **Static question bank & subjective grading**: Examination Arena uses a curated 12-question bank with manual self-assessment for short/long answers; Resources store metadata/notes only (no Cloud Storage PDF uploads).
