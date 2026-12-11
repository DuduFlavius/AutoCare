import assert from 'node:assert/strict';
import test from 'node:test';
import { nativePushCredentials } from '../src/lib/native-push';
import productionFirebase from '../mobile/firebase/google-services.production.json';

const fakeAccount = (project: string) => JSON.stringify({
  project_id: project, client_email: 'test@example.invalid', private_key: 'fixture',
});

test('Preview FCM requires separate credentials matching the configured QA project', () => {
  const account = fakeAccount('qa-project');
  const production = productionFirebase.project_info.project_id;
  assert.equal(nativePushCredentials({ NODE_ENV: 'test', VERCEL_ENV: 'preview', AUTOCARE_FIREBASE_SERVICE_ACCOUNT: fakeAccount(production) }), undefined);
  assert.equal(nativePushCredentials({
    NODE_ENV: 'test', VERCEL_ENV: 'preview', AUTOCARE_FIREBASE_QA_PROJECT_ID: 'qa-project', AUTOCARE_FIREBASE_QA_SERVICE_ACCOUNT: fakeAccount('another-project'),
  }), undefined);
  assert.equal(nativePushCredentials({
    NODE_ENV: 'test', VERCEL_ENV: 'preview', AUTOCARE_FIREBASE_QA_PROJECT_ID: production, AUTOCARE_FIREBASE_QA_SERVICE_ACCOUNT: fakeAccount(production),
  }), undefined);
  assert.equal(nativePushCredentials({
    NODE_ENV: 'test', VERCEL_ENV: 'preview', AUTOCARE_FIREBASE_QA_PROJECT_ID: 'qa-project', AUTOCARE_FIREBASE_QA_SERVICE_ACCOUNT: account,
  }), account);
  assert.equal(nativePushCredentials({
    NODE_ENV: 'test', VERCEL_ENV: 'production', AUTOCARE_FIREBASE_SERVICE_ACCOUNT: 'production-fixture', AUTOCARE_FIREBASE_QA_SERVICE_ACCOUNT: account,
  }), 'production-fixture');
});
