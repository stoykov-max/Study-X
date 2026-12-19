# STUDY X — Security Specification (Multi-Student Firestore Isolation)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document lives under `/users/{userId}` (or a subcollection of `/users/{userId}`). Only the authenticated, verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read or mutate data inside that subtree.
2. **Zero Cross-Account Listing**: `allow list` is explicitly forbidden on `/users` (no account scraping/enumeration). On subcollections under `/users/{userId}/*`, `allow list` verifies `request.auth.uid == userId && resource.data.ownerId == request.auth.uid`.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on update.
4. **No Shadow Fields**: Every create uses `hasAll([...]) && hasOnly([...])`. Every update uses `affectedKeys().hasOnly([...])` wrapped by the full `isValid[Entity](incoming())` helper.
5. **Bounded Arrays & String Lengths**: Strings enforce `.size()` bounds; arrays (`topics`, `reviews`, `subjectIds`) enforce strict maximum lengths (≤ 50 items) to prevent denial-of-wallet oversized writes.
6. **Valid Path IDs**: Every document ID path variable matches `^[a-zA-Z0-9_\-]+$` with length ≤ 128 on single-document operations (`get`, `create`, `update`, `delete`).
7. **PII Protection**: Student email addresses live strictly in `/users/{userId}` and are unreadable by any other user.
8. **AI Proxy Separation**: `GEMINI_API_KEY` remains strictly server-side inside `server.ts`. No secrets exist in frontend bundles or Firestore documents.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-user profile read**: Student B attempts `get /users/studentA`.
2. **Cross-user exam overwrite**: Student B attempts `update /users/studentA/examAttempts/att-1` changing `obtainedMarks`.
3. **Cross-user task creation**: Student B attempts `create /users/studentA/tasks/t-evil` with `ownerId: 'studentB'`.
4. **Owner spoofing on create**: Student A attempts `create /users/studentA/subjects/s-1` with `ownerId: 'studentB'`.
5. **Ghost / shadow field injection**: Student A attempts `create /users/studentA` with extra field `isAdmin: true`.
6. **Unverified email write**: Unverified user (`email_verified: false`) attempts `create /users/u1/tasks/t-1`.
7. **Global user enumeration**: Authenticated user attempts `list /users`.
8. **Client-forged timestamp**: Student A attempts `create /users/studentA/tasks/t-2` with `createdAt: '2020-01-01T00:00:00Z'`.
9. **Immutable ownerId tampering**: Student A attempts `update /users/studentA/chapters/ch-1` modifying `ownerId`.
10. **Oversized topic array poisoning**: Student A attempts `create /users/studentA/chapters/ch-big` with 500 topics.
11. **ID poisoning**: Student A attempts `create /users/studentA/tasks/<200-char-invalid$id>`.
12. **Unauthenticated read**: Signed-out caller attempts `get /users/studentA/subjects/phy`.
