# STUDY X — Multi-Student Testing Procedure (10+ Concurrent Accounts)

This guide validates independent authentication, strict per-student Cloud Firestore isolation, backend security-rule enforcement, and simultaneous access across **at least 10 student accounts**.

## Architecture Overview
- **Authentication**: Firebase Authentication (Google Sign-In works immediately; enable **Email/Password** in Firebase Console under *Authentication → Sign-in method* for credential-based student registration).
- **Database**: Cloud Firestore (`ai-studio-studyxmasterbuil-2fb89adc-91de-487e-913e-d79dcabed0a6`) in project `artful-balm-96t0w`.
- **Per-Student Data Partitioning**:
  - `/users/{uid}` — Student profile, email, board, grade, goals, theme preference
  - `/users/{uid}/subjects/{subjectId}`
  - `/users/{uid}/chapters/{chapterId}`
  - `/users/{uid}/examAttempts/{attemptId}`
  - `/users/{uid}/tasks/{taskId}`
  - `/users/{uid}/scheduleBlocks/{blockId}`
  - `/users/{uid}/examCountdowns/{countdownId}`
  - `/users/{uid}/resources/{resourceId}`
  - `/users/{uid}/tutorHistory/{messageId}` (immutable; update denied)
  - `/users/{uid}/activity/{dayKey}`
- **Scalability**: Subcollections are partitioned by `uid` with bounded queries (`limit(...)`) and `where('ownerId', '==', uid)`. Zero global student arrays or shared state exist, so scaling from 10 to thousands of students requires no schema redesign.

---

## Step 1 — Pre-Test Setup (One Time)
1. Open the Firebase Console for project **`artful-balm-96t0w`**.
2. Go to **Authentication → Sign-in method**.
3. Confirm **Google** is enabled and enable **Email/Password** (click *Enable* → *Save*).
4. Keep **Email Verification** in mind: `firestore.rules` requires `request.auth.token.email_verified == true` for all write operations. Use real/accessible inboxes (or `+` aliases on one inbox, e.g., `yourname+student1@gmail.com` … `yourname+student10@gmail.com`) so you can click each verification link.

---

## Step 2 — Register 10 Separate Test Student Accounts
1. Open STUDY X in your browser.
2. Click **Create Account**.
3. Register 10 unique accounts using distinct emails and passwords:
   - `student1`: `alias+student1@example.com` (Class 10 · CBSE)
   - `student2`: `alias+student2@example.com` (Class 12 · CBSE)
   - `student3`: `alias+student3@example.com` (Class 12 · JEE Main / Advanced)
   - `student4`: `alias+student4@example.com` (Class 12 · NEET UG)
   - `student5`: `alias+student5@example.com` (Class 11 · ICSE)
   - `student6`: `alias+student6@example.com` (Class 9 · State Board)
   - `student7`: `alias+student7@example.com` (Class 8 · IGCSE)
   - `student8`: `alias+student8@example.com` (Class 11 · IB Diploma)
   - `student9`: `alias+student9@example.com` (Class 12 · CBSE)
   - `student10`: `alias+student10@example.com` (Competitive Aspirant · JEE Main / Advanced)
4. Click the verification link sent to each inbox, then click **I've Verified — Continue** on the verification gate.
5. Verify each account lands on its own empty **Dashboard** (no other student's data visible) and click **Load Starter Curriculum** or add subjects manually.
6. Confirm in **Settings** that each student displays a distinct **Student UID** and email address.

---

## Step 3 — Verify Individual Dashboards & Data Isolation
1. Sign in as **Student 1** (`uid_1`):
   - Update **Profile** name/board/daily goal and save.
   - Change theme to **Light Slate**.
   - In **Academic Audit**, mark 2 topics as **Mastered**.
   - In **Examination Arena**, complete a short mock test and confirm the attempt appears in **Past Attempts**.
   - In **Study Planner**, create a unique task titled `"Student 1 Exclusive Task"`.
2. Click **Log Out**.
3. Sign in as **Student 2** (`uid_2`):
   - Confirm theme, name, board, and daily goal remain Student 2's own (NOT Student 1's).
   - Confirm **Academic Audit** does NOT reflect Student 1's mastered topics.
   - Confirm **Examination Arena → Past Attempts** does NOT show Student 1's attempt.
   - Confirm **Study Planner** does NOT contain `"Student 1 Exclusive Task"`.
4. Repeat spot checks across Students 3–10.

---

## Step 4 — Verify Simultaneous Multi-Student Usage
1. Open at least **10 independent browser contexts** (different browser profiles, incognito windows, separate browsers, or Playwright isolated contexts).
2. Sign each window into a different student account (`student1` through `student10`).
3. Simultaneously across multiple windows:
   - Update a topic status in **Academic Audit** in Window 1 and Window 4.
   - Submit a mock exam in Window 2 and Window 7.
   - Add a task in Window 3 and Window 9.
   - Send an AI Tutor prompt in Window 5 and Window 10.
4. Refresh all windows and confirm each student retains **only** their own updates with zero cross-talk or overwritten fields.

---

## Step 5 — Verify Backend Security Rule Enforcement (Not Just Frontend)
Open browser DevTools console on **Student 2**'s signed-in tab (or run against the Firestore Rules Playground in Firebase Console) and test the following **must-fail** operations (every one must return `PERMISSION_DENIED`):

1. **Cross-user profile read**: `GET /users/<student1_uid>` as Student 2 → `PERMISSION_DENIED`.
2. **Cross-user exam overwrite**: `UPDATE /users/<student1_uid>/examAttempts/<attId>` as Student 2 → `PERMISSION_DENIED`.
3. **Cross-user task creation**: `CREATE /users/<student1_uid>/tasks/evil-task` as Student 2 → `PERMISSION_DENIED`.
4. **Global user enumeration**: `LIST /users` as any signed-in student → `PERMISSION_DENIED`.
5. **Owner spoofing**: `CREATE /users/<student2_uid>/subjects/s-bad` with `ownerId: "<student1_uid>"` → `PERMISSION_DENIED`.
6. **Shadow field injection**: `CREATE /users/<student2_uid>` with `isAdmin: true` → `PERMISSION_DENIED`.
7. **Unverified email write**: Attempt writing any doc while `email_verified == false` → `PERMISSION_DENIED`.
8. **Client-forged timestamp**: `CREATE /users/<student2_uid>/tasks/t-bad` with a past static `createdAt` → `PERMISSION_DENIED`.
9. **Tutor history tampering**: `UPDATE /users/<student2_uid>/tutorHistory/<msgId>` → `PERMISSION_DENIED`.
10. **Unauthenticated read**: Signed-out `GET /users/<student1_uid>/subjects/phy` → `PERMISSION_DENIED`.

---

## Automated Checks Included in Repository
Run these commands from the project root:
```bash
# Static security-rule syntax & lint check
npx eslint firestore.rules

# Firestore rules contract & Dirty Dozen coverage audit
npx --yes tsx --test firestore.rules.test.ts

# Core academic math, scoring, and validation unit tests
npx --yes tsx --test src/utils/academicMath.test.ts
```
