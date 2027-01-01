const { app, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { startMockBackend } = require('./mockBackend');
const { openDatabase, getDb, closeDatabase } = require('../electron/main/database/connection');
const { taskRepository } = require('../electron/main/database/repositories/taskRepository');
const { enqueue } = require('../electron/main/ipc/taskHandlers');
const {
  registerWithCredentials,
  loginWithCredentials
} = require('../electron/main/auth/credentialsAuth');
const { restoreSession, logout } = require('../electron/main/auth/sessionManager');
const { initializeFromCloud } = require('../electron/main/auth/bootstrap');
const { runSync } = require('../electron/main/sync/syncEngine');
const { setAccessToken, getAccessToken } = require('../electron/main/auth/tokenStore');
const {
  getRefreshToken,
  saveRefreshToken,
  deleteRefreshToken,
  getActiveUserId,
  clearActiveUserId
} = require('../electron/main/security/credentialStore');
const { startGoogleOAuth } = require('../electron/main/auth/googleOAuth');

const results = [];

function pass(name, detail) {
  results.push({ name, ok: true });
  console.log(`PASS ${name}${detail ? ' — ' + detail : ''}`);
}

function fail(name, detail) {
  results.push({ name, ok: false });
  console.log(`FAIL ${name}${detail ? ' — ' + detail : ''}`);
}

function skip(name, detail) {
  results.push({ name, ok: true, skipped: true });
  console.log(`SKIP ${name}${detail ? ' — ' + detail : ''}`);
}

function expect(name, condition, detail) {
  if (condition) pass(name, detail);
  else fail(name, detail);
}

function pendingCount(userId) {
  return getDb().prepare(`SELECT COUNT(*) AS c FROM sync_outbox
      WHERE user_id=? AND status IN ('pending','failed')`).get(userId).c;
}

function userKey(user) {
  return String(user?._id || user?.id || '');
}

async function runGoogleFlow(mock) {
  const originalOpenExternal = shell.openExternal;
  shell.openExternal = async (url) => {
    try {
      const state = new URL(url).searchParams.get('state');
      const callbackResponse = await fetch(
        `${mock.baseUrl}/api/v1/auth/google/desktop-callback?code=e2e&state=${encodeURIComponent(state || '')}`,
        { redirect: 'manual' }
      );
      const location = callbackResponse.headers.get('location');
      if (location) await fetch(location, { redirect: 'follow' });
    } catch {
      // startGoogleOAuth still resolves through the local callback or times out.
    }
    return true;
  };

  try {
    return await Promise.race([
      startGoogleOAuth(),
      new Promise((resolve) => setTimeout(() => resolve({ ok: false, error: 'Google flow timed out' }), 20000))
    ]);
  } finally {
    shell.openExternal = originalOpenExternal;
  }
}

async function main() {
  const mock = await startMockBackend();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adhd-e2e-'));
  app.setPath('userData', tempDir);
  process.env.API_BASE_URL = mock.baseUrl;

  await openDatabase();

  const password = 'DesktopE2E!2345';
  const emailA = `e2e.a.${Date.now()}@example.com`;
  const emailB = `e2e.b.${Date.now()}@example.com`;

  try {
    const registeredA = await registerWithCredentials({ name: 'E2E A', email: emailA, password });
    expect('register A via desktop credentials', registeredA.ok, registeredA.error);
    const access = getAccessToken();
    const refresh = await getRefreshToken();
    expect('access token is kept in main-process memory', Boolean(access));
    expect('refresh token is stored in Credential Manager', Boolean(refresh));
    expect('access token is not returned to the renderer', !JSON.stringify(registeredA).includes(access || '__none__'));
    expect('refresh token is not returned to the renderer', !JSON.stringify(registeredA).includes(refresh || '__none__'));

    const userIdA = userKey(registeredA.user);
    expect('active user is A', String(await getActiveUserId()) === userIdA);

    const taskA = taskRepository.create(userIdA, { title: 'A-only task' });
    enqueue(userIdA, 'task', taskA.id, 'create', taskA);
    expect('A local task created', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));

    const syncA1 = await runSync();
    expect('initial sync succeeds', syncA1.state === 'synced' || syncA1.state === 'pending', JSON.stringify(syncA1));
    const storeA = mock.stores.get(userIdA);
    expect('A task pushed to cloud', Boolean(storeA && [...storeA.tasks.values()].some((task) => task.title === 'A-only task')));
    expect('A outbox drained', pendingCount(userIdA) === 0, `pending=${pendingCount(userIdA)}`);

    setAccessToken(null);
    const oldRefresh = refresh;
    const restored = await restoreSession();
    expect('restart restores session from refresh token', restored.authenticated === true, restored.reason);
    const newRefresh = await getRefreshToken();
    expect('refresh token rotated on restart', Boolean(newRefresh && newRefresh !== oldRefresh));
    expect('restart keeps local tasks', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));

    if (restored.authenticated) {
      const bootstrap = await initializeFromCloud();
      expect('restart bootstrap uses cloud data',
        bootstrap.status === 'imported' || bootstrap.status === 'already-initialized',
        bootstrap.status || bootstrap.error);
      const syncA2 = await runSync();
      expect('restart sync succeeds', syncA2.state === 'synced' || syncA2.state === 'pending', JSON.stringify(syncA2));
    }

    await saveRefreshToken('invalid-refresh-token');
    const revoked = await restoreSession();
    expect('invalid/expired refresh token is treated as revoked', revoked.revoked === true, revoked.reason);
    expect('invalid refresh token cleared from Credential Manager', (await getRefreshToken()) === null);
    expect('active user cleared after revocation', (await getActiveUserId()) === null);
    expect('local data retained after revocation', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));

    const relogin = await loginWithCredentials({ email: emailA, password });
    expect('re-login after revoked session succeeds', relogin.ok, relogin.error);
    expect('re-login uses the same account', String(await getActiveUserId()) === userIdA);
    expect('local tasks kept across re-login', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));
    const syncRelogin = await runSync();
    expect('sync after re-login succeeds', syncRelogin.state === 'synced' || syncRelogin.state === 'pending', JSON.stringify(syncRelogin));

    process.env.API_BASE_URL = 'http://127.0.0.1:1';
    const offline = await restoreSession();
    expect('offline startup detected without discarding local data',
      offline.offline === true && offline.authenticated === false && Boolean(offline.localUser),
      offline.reason);
    expect('offline local tasks accessible', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));

    process.env.API_BASE_URL = mock.baseUrl;
    const offlineRefresh = await getRefreshToken();
    setAccessToken(null);
    const recovered = await runSync();
    expect('online sync recovers after offline startup',
      recovered.state === 'synced' || recovered.state === 'pending', JSON.stringify(recovered));
    expect('refresh token rotated after offline recovery',
      Boolean(await getRefreshToken()) && (await getRefreshToken()) !== offlineRefresh);

    const registeredB = await registerWithCredentials({ name: 'E2E B', email: emailB, password });
    expect('register B via desktop credentials', registeredB.ok, registeredB.error);
    const userIdB = userKey(registeredB.user);
    expect('active user switched to B', String(await getActiveUserId()) === userIdB);
    expect('B local data does not contain A task', !taskRepository.getAll(userIdB).some((task) => task.title === 'A-only task'));
    expect('A local data preserved after switching to B', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));
    const storeB = mock.stores.get(userIdB);
    expect('B cloud does not contain A task', !storeB || ![...storeB.tasks.values()].some((task) => task.title === 'A-only task'));

    const taskB = taskRepository.create(userIdB, { title: 'B-only task' });
    enqueue(userIdB, 'task', taskB.id, 'create', taskB);
    const syncB = await runSync();
    expect('B sync succeeds', syncB.state === 'synced' || syncB.state === 'pending', JSON.stringify(syncB));
    const storeBAfter = mock.stores.get(userIdB);
    expect('B task pushed to B cloud', Boolean(storeBAfter && [...storeBAfter.tasks.values()].some((task) => task.title === 'B-only task')));
    const storeAAfter = mock.stores.get(userIdA);
    expect('A cloud does not contain B task', !storeAAfter || ![...storeAAfter.tasks.values()].some((task) => task.title === 'B-only task'));

    const cursorKeys = getDb().prepare("SELECT key FROM sync_state WHERE key LIKE 'cursor:%'").all().map((row) => row.key);
    expect('sync cursors are per user',
      cursorKeys.includes(`cursor:${userIdA}`) && cursorKeys.includes(`cursor:${userIdB}`) && !cursorKeys.includes('cursor'),
      cursorKeys.join(','));

    const loginA = await loginWithCredentials({ email: emailA, password });
    expect('switch back to A succeeds', loginA.ok, loginA.error);
    expect('active user is A again', String(await getActiveUserId()) === userIdA);
    expect('A task still local after switch-back', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));
    expect('B task not visible in A local queries', !taskRepository.getAll(userIdA).some((task) => task.title === 'B-only task'));
    const syncA3 = await runSync();
    expect('A sync after switch-back succeeds', syncA3.state === 'synced' || syncA3.state === 'pending', JSON.stringify(syncA3));
    expect('A outbox contains no B operations', pendingCount(userIdA) === 0, `pendingA=${pendingCount(userIdA)}`);
    expect('B outbox contains no A operations', pendingCount(userIdB) === 0, `pendingB=${pendingCount(userIdB)}`);

    await logout();
    expect('logout clears refresh token', (await getRefreshToken()) === null);
    expect('logout clears active user', (await getActiveUserId()) === null);
    const afterLogout = await restoreSession();
    expect('logout requires sign-in again',
      afterLogout.authenticated === false && afterLogout.revoked === false,
      afterLogout.reason);
    expect('local data retained after logout', taskRepository.getAll(userIdA).some((task) => task.title === 'A-only task'));

    await deleteRefreshToken().catch(() => {});
    await clearActiveUserId().catch(() => {});
    setAccessToken(null);
    const googleResult = await runGoogleFlow(mock);
    expect('Google desktop sign-in completes through start/handoff/token exchange',
      googleResult.ok === true, googleResult.error);
    if (googleResult.ok) {
      const googleId = userKey(googleResult.user);
      expect('Google session persisted and active',
        Boolean(await getRefreshToken()) && String(await getActiveUserId()) === googleId);
      const syncGoogle = await runSync();
      expect('Google account syncs', syncGoogle.state === 'synced' || syncGoogle.state === 'pending', JSON.stringify(syncGoogle));
    }
  } catch (error) {
    fail('unexpected test error', error.stack || error.message);
  } finally {
    await deleteRefreshToken().catch(() => {});
    await clearActiveUserId().catch(() => {});
    setAccessToken(null);
    try { closeDatabase(); } catch {}
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    await mock.close();
  }

  const failed = results.filter((entry) => !entry.ok && !entry.skipped);
  const skipped = results.filter((entry) => entry.skipped);
  console.log(`\n${results.length - failed.length - skipped.length} passed, ${failed.length} failed, ${skipped.length} skipped`);
  if (failed.length > 0) {
    console.log(`Failed: ${failed.map((entry) => entry.name).join('; ')}`);
    app.exit(1);
  } else {
    app.exit(0);
  }
}

app.whenReady().then(main).catch((error) => {
  console.error('E2E harness failed to start:', error);
  app.exit(1);
});