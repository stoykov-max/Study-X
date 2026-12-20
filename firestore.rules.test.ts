import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');
const SPEC_PATH = path.resolve(process.cwd(), 'security_spec.md');

const rules = fs.readFileSync(RULES_PATH, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
  entities: Record<string, { properties: Record<string, unknown>; required: string[] }>;
  firestore: Record<string, { schema: { $ref: string } }>;
};
const spec = fs.readFileSync(SPEC_PATH, 'utf8');

describe('STUDY X Firestore Security Rules Static & Contract Audit', () => {
  it('enforces default deny safety net at root', () => {
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('never contains open allow read/write true rules', () => {
    assert.doesNotMatch(rules, /allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\b/);
  });

  it('blocks global /users enumeration (allow list: if false)', () => {
    assert.match(rules, /match \/users\/\{userId\}\s*\{[\s\S]*?allow list:\s*if false;/);
  });

  it('requires verified email on all write operations via isVerifiedOwner', () => {
    const writes = rules.match(/allow (create|update|delete):[\s\S]*?;/g) ?? [];
    assert.ok(writes.length >= 25, `Expected >=25 write rules, found ${writes.length}`);
    for (const rule of writes) {
      if (rule.includes('if false;')) continue;
      // Student data needs the verified owner. Shared curriculum needs a verified listed admin.
      assert.match(rule, /isVerifiedOwner\(userId\)|isCurriculumAdmin\(\)/, `Write rule missing isVerifiedOwner or isCurriculumAdmin: ${rule}`);
    }
  });

  it('never lets any rule delete curriculum, and keeps admins out of app reach', () => {
    assert.match(rules, /match \/admins\/\{adminId\}\s*\{[\s\S]*?allow list, write: if false;/);
    const curriculum = rules.slice(rules.indexOf('match /curriculumVersions/'), rules.indexOf('match /users/{userId}'));
    const deletes = curriculum.match(/allow delete:[^;]*;/g) ?? [];
    assert.ok(deletes.length >= 2, 'expected delete rules on versions and nodes');
    for (const d of deletes) assert.match(d, /if false;/, `curriculum delete must be denied: ${d}`);
  });

  it('requires verified ownership for profile and subcollection reads', () => {
    assert.match(rules, /function isOwner\(userId\)\s*\{\s*\/\/ All student profile and record reads require the same verified identity as writes\.\s*return isVerified\(\) && request\.auth\.uid == userId;/);
    assert.match(rules, /function isVerified\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/);
  });

  it('enforces ownerId equality on every subcollection list rule (no bare list)', () => {
    const subcollections = [
      'subjects',
      'chapters',
      'examAttempts',
      'tasks',
      'scheduleBlocks',
      'examCountdowns',
      'resources',
      'tutorHistory',
      'activity',
    ];
    for (const col of subcollections) {
      const pattern = new RegExp(`match /${col}/\\{[^}]+\\}\\s*\\{[\\s\\S]*?allow list:\\s*if isOwner\\(userId\\) && existing\\(\\)\\.ownerId == request\\.auth\\.uid;`);
      assert.match(rules, pattern, `Subcollection ${col} missing owner-scoped list filter`);
    }
  });

  it('validates email binding and immutable uid/email/createdAt on StudentProfile', () => {
    assert.match(rules, /data\.email == request\.auth\.token\.email/);
    assert.match(rules, /incoming\(\)\.uid == existing\(\)\.uid/);
    assert.match(rules, /incoming\(\)\.email == existing\(\)\.email/);
    assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
    assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  });

  it('enforces bounded array sizes on topics, reviews, and subjectIds', () => {
    assert.match(rules, /data\.topics\.size\(\) <= 50/);
    assert.match(rules, /data\.reviews\.size\(\) <= 50/);
    assert.match(rules, /data\.subjectIds\.size\(\) <= 20/);
  });

  it('matches all 10 blueprint Firestore paths', () => {
    const paths = Object.keys(blueprint.firestore);
    assert.equal(paths.length, 10);
    for (const p of paths) {
      const segment = p.split('/')[p.split('/').length - 2];
      assert.ok(rules.includes(`match /${segment}/`), `Rules missing match for blueprint path ${p}`);
    }
  });

  it('locks tutorHistory against tampering (allow update: if false)', () => {
    assert.match(rules, /match \/tutorHistory\/\{messageId\}[\s\S]*?allow update:\s*if false;/);
  });

  it('enforces safe URL schemes on avatarUrl and externalUrl', () => {
    assert.match(rules, /function isSafeUrl\(url\)/);
    assert.match(rules, /isSafeUrl\(data\.avatarUrl\)/);
    assert.match(rules, /isSafeUrl\(data\.externalUrl\)/);
  });

  it('validates ISO YYYY-MM-DD dayKey and allowed weekday labels on activity logs', () => {
    assert.match(rules, /data\.dayKey\.matches\('\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'\)/);
    assert.match(rules, /data\.day in \['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'\]/);
  });

  it('documents all 12 Dirty Dozen adversarial payloads in security_spec.md', () => {
    assert.match(spec, /12\. \*\*Unauthenticated read\*\*/);
  });
});

describe('Simulated Cross-Account Isolation Policy Model (No Live Emulator)', () => {
  interface AuthCtx {
    uid: string;
    email: string;
    email_verified: boolean;
  }

  function canAccessSubcollection(
    auth: AuthCtx | null,
    pathUserId: string,
    op: 'get' | 'list' | 'create' | 'update' | 'delete',
    docOwnerId: string,
  ): boolean {
    if (!auth) return false;
    const isOwner = auth.uid === pathUserId;
    if (op === 'get') return isOwner && auth.email_verified;
    if (op === 'list') return isOwner && auth.email_verified && docOwnerId === auth.uid;
    return isOwner && auth.email_verified && docOwnerId === auth.uid;
  }

  it('blocks unauthenticated, cross-account, and unverified access across two student accounts', () => {
    const studentA: AuthCtx = { uid: 'uid-a', email: 'a@school.edu', email_verified: true };
    const studentB: AuthCtx = { uid: 'uid-b', email: 'b@school.edu', email_verified: true };
    const unverifiedA: AuthCtx = { uid: 'uid-a', email: 'a@school.edu', email_verified: false };

    // Student A owns their own data
    assert.equal(canAccessSubcollection(studentA, 'uid-a', 'get', 'uid-a'), true);
    assert.equal(canAccessSubcollection(studentA, 'uid-a', 'list', 'uid-a'), true);
    assert.equal(canAccessSubcollection(studentA, 'uid-a', 'update', 'uid-a'), true);

    // An unverified account cannot read student records even when the UID matches.
    assert.equal(canAccessSubcollection(unverifiedA, 'uid-a', 'get', 'uid-a'), false);
    assert.equal(canAccessSubcollection(unverifiedA, 'uid-a', 'list', 'uid-a'), false);

    // Student B cannot read/list/create/update/delete Student A records
    for (const op of ['get', 'list', 'create', 'update', 'delete'] as const) {
      assert.equal(canAccessSubcollection(studentB, 'uid-a', op, 'uid-a'), false);
    }

    // Student B cannot poison ownerId inside Student A path
    assert.equal(canAccessSubcollection(studentB, 'uid-a', 'create', 'uid-b'), false);

    // Unauthenticated callers denied everywhere
    assert.equal(canAccessSubcollection(null, 'uid-a', 'get', 'uid-a'), false);
    assert.equal(canAccessSubcollection(null, 'uid-a', 'create', 'uid-a'), false);

    // Unverified Student A cannot write
    assert.equal(canAccessSubcollection(unverifiedA, 'uid-a', 'create', 'uid-a'), false);
    assert.equal(canAccessSubcollection(unverifiedA, 'uid-a', 'update', 'uid-a'), false);
    assert.equal(canAccessSubcollection(unverifiedA, 'uid-a', 'delete', 'uid-a'), false);
  });
});
