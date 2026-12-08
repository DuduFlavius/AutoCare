import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decryptIncident, encryptIncident, encryptedVaultSchema} from '../src/lib/signature27-vault';

test('encrypted incident backups restore with the passphrase and matching account', async () => {
  const draft = {vehicleId: '', occurredAt: '2026-12-01T10:00', notes: 'QA incident', photos: []};
  const envelope = await encryptIncident(draft, 'isolated-passphrase', 'qa-owner');
  assert.ok(encryptedVaultSchema.safeParse(envelope).success);
  assert.ok(!JSON.stringify(envelope).includes(draft.notes));
  assert.deepEqual(await decryptIncident(envelope, 'isolated-passphrase', 'qa-owner'), draft);
  await assert.rejects(decryptIncident(envelope, 'incorrect-passphrase', 'qa-owner'));
  await assert.rejects(decryptIncident(envelope, 'isolated-passphrase', 'qa-other'));
});
