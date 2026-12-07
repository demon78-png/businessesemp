import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSaveImportPayload } from './saveImportHelpers';

test('inspectSaveImportPayload extracts preview summary from valid v2 save', () => {
  const preview = inspectSaveImportPayload(
    JSON.stringify({
      version: 2,
      cash: 12500.5,
      lifetimeEarnings: 98000,
      prestigePoints: 3,
      businesses: {
        lemonade: { owned: 10 },
        coffee_shop: { owned: 4 },
      },
    })
  );

  assert.equal(preview.valid, true);
  assert.equal(preview.error, null);
  assert.equal(preview.versionLabel, 'v2 Save');
  assert.equal(preview.cash, 12500.5);
  assert.equal(preview.lifetimeEarnings, 98000);
  assert.equal(preview.prestigePoints, 3);
  assert.equal(preview.businessesOwned, 14);
});

test('inspectSaveImportPayload rejects invalid JSON or non-object payloads', () => {
  assert.equal(inspectSaveImportPayload('{broken').valid, false);
  assert.equal(inspectSaveImportPayload('[1,2,3]').valid, false);
  assert.equal(inspectSaveImportPayload('').valid, false);
});
