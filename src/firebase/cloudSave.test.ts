import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialState } from '../game/engine.ts';
import { buyBusiness, performClick } from '../game/engine.ts';
import {
  assessCloudSaveSync,
  buildCloudSavePayload,
  computeCloudSyncFingerprint,
  parseAndValidateCloudSave,
  sanitizeUsernameBase,
  stripUndefinedForFirestore,
} from './cloudSaveHelpers.ts';

test('stripUndefinedForFirestore removes undefined properties and non-finite numbers', () => {
  const dirty = {
    a: 100,
    b: undefined,
    c: Number.NaN,
    nested: {
      ok: 'yes',
      gone: undefined,
      arr: [1, undefined, Number.POSITIVE_INFINITY, 'hi'],
    },
  };
  const cleaned = stripUndefinedForFirestore(dirty) as Record<string, unknown>;
  assert.equal('b' in cleaned, false);
  assert.equal(cleaned.c, 0);
  const nested = cleaned.nested as Record<string, unknown>;
  assert.equal('gone' in nested, false);
  assert.deepEqual(nested.arr, [1, 0, 'hi']);
});

test('buildCloudSavePayload & parseAndValidateCloudSave roundtrip full GameState safely', () => {
  let state = createInitialState(1_700_000_000_000);
  state = performClick(state).state;
  const bizRes = buyBusiness(state, 'food_coffee_cart', 1);
  if (bizRes.ok) {
    state = bizRes.state;
  }

  const payload = buildCloudSavePayload({
    ownerId: 'uid_test_player',
    state,
    nextRevision: 3,
    clientSavedAt: 1_700_000_100_000,
  });

  assert.equal(payload.ownerId, 'uid_test_player');
  assert.equal(payload.revision, 3);
  assert.equal(payload.schemaVersion, 2);
  assert.equal(payload.state.version, 2);
  assert.equal(payload.state.totalClicks, 1);

  const parsed = parseAndValidateCloudSave(payload, 1_700_000_200_000);
  assert.ok(parsed);
  assert.equal(parsed.revision, 3);
  assert.equal(parsed.state.totalClicks, 1);
  assert.equal(
    computeCloudSyncFingerprint(parsed.state),
    computeCloudSyncFingerprint(state)
  );
});

test('parseAndValidateCloudSave rejects invalid or corrupt cloud documents', () => {
  assert.equal(parseAndValidateCloudSave(null), null);
  assert.equal(parseAndValidateCloudSave({ ownerId: '', revision: 1, state: {} }), null);
  assert.equal(parseAndValidateCloudSave({ ownerId: 'u1', revision: 0, state: {} }), null);
  assert.equal(parseAndValidateCloudSave({ ownerId: 'u1', revision: 2 }), null);
});

test('assessCloudSaveSync protects newer cloud revisions from stale local overwrites', () => {
  const base = createInitialState(1_700_000_000_000);
  const progressed = { ...base, cash: 5000, lifetimeEarnings: 5000, totalClicks: 10, lastSavedAt: 1_700_000_050_000 };
  const cloudPayload = buildCloudSavePayload({
    ownerId: 'u1',
    state: progressed,
    nextRevision: 4,
    clientSavedAt: 1_700_000_050_000,
  });
  const cloudSnap = parseAndValidateCloudSave(cloudPayload)!;

  // Empty new device automatically pulls cloud
  assert.equal(assessCloudSaveSync(base, cloudSnap, null), 'pull_cloud');

  // Matching device stays in_sync without duplicate write
  assert.equal(assessCloudSaveSync(progressed, cloudSnap, 4), 'in_sync');

  // Device with local edits on top of matching revision pushes cleanly
  const localAhead = { ...progressed, cash: 7500, totalClicks: 15 };
  assert.equal(assessCloudSaveSync(localAhead, cloudSnap, 4), 'push_local');

  // Stale device whose lastKnownCloudRevision (2) is behind cloud (4) triggers conflict instead of overwrite
  assert.equal(assessCloudSaveSync(localAhead, cloudSnap, 2), 'conflict');
});

test('sanitizeUsernameBase builds Firestore-rule compliant handles', () => {
  const clean = sanitizeUsernameBase('Alex Mercer!@#', 'abc123');
  assert.match(clean, /^[a-zA-Z0-9_-]{3,24}$/);

  const fallback = sanitizeUsernameBase('!!', 'uid987654');
  assert.match(fallback, /^[a-zA-Z0-9_-]{3,24}$/);
});

test('firestore.rules enforces Eight-Pillar invariants against security_spec', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('match /private/{docId}'));
  assert.ok(rulesText.includes('incoming().revision == existing().revision + 1'));
  assert.ok(rulesText.includes('request.time'));
  assert.ok(rulesText.includes('existsAfter(/databases/$(database)/documents/alliances/$(allianceId)/members/$(request.auth.uid))'));
});
