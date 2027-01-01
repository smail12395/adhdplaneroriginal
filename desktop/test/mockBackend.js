const http = require('http');
const crypto = require('crypto');

const newId = () => `u_${crypto.randomBytes(8).toString('hex')}`;
const newToken = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('base64url');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) reject(new Error('Request body too large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function startMockBackend() {
  const users = new Map();
  const refreshTokens = new Map();
  const accessTokens = new Map();
  const stores = new Map();
  const flows = new Map();
  const handoffs = new Map();

  function storeFor(userId) {
    if (!stores.has(userId)) stores.set(userId, { tasks: new Map(), ops: new Map() });
    return stores.get(userId);
  }

  function userDto(user) {
    return {
      _id: user.id,
      id: user.id,
      name: user.name,
      email: user.email,
      timeZone: user.timeZone || 'UTC',
      timeZoneMode: 'automatic',
      locale: user.locale,
      timeFormat: user.timeFormat,
      preferences: user.preferences || {},
      createdAt: user.createdAt
    };
  }

  function taskDto(task) {
    return {
      id: task.id,
      serverId: task.serverId || task.id,
      serverVersion: new Date(task.updatedAt).getTime(),
      userId: task.userId,
      title: task.title,
      color: task.color,
      description: task.description,
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate,
      estimatedMinutes: task.estimatedMinutes,
      actualMinutes: task.actualMinutes,
      energyRequired: task.energyRequired,
      category: task.category,
      projectId: task.projectId || null,
      parentTaskId: task.parentTaskId || null,
      scheduledStart: task.scheduledStart,
      scheduledEnd: task.scheduledEnd,
      recurrence: task.recurrence,
      seriesId: task.seriesId,
      occurrenceDate: task.occurrenceDate,
      skippedAt: task.skippedAt || null,
      completedAt: task.completedAt || null,
      deletedAt: task.deletedAt || null,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt
    };
  }

  function newTask(userId, id, payload, now) {
    return {
      id,
      serverId: `s_${crypto.randomBytes(8).toString('hex')}`,
      userId,
      title: payload.title || '',
      color: payload.color || null,
      description: payload.description || '',
      priority: payload.priority || 'medium',
      status: payload.status || 'todo',
      dueDate: payload.dueDate || null,
      estimatedMinutes: payload.estimatedMinutes ?? null,
      actualMinutes: payload.actualMinutes ?? null,
      energyRequired: payload.energyRequired || 'medium',
      category: payload.category || null,
      projectId: payload.projectId || null,
      parentTaskId: payload.parentTaskId || null,
      scheduledStart: payload.scheduledStart || null,
      scheduledEnd: payload.scheduledEnd || null,
      recurrence: payload.recurrence || null,
      seriesId: payload.seriesId || null,
      occurrenceDate: payload.occurrenceDate || null,
      skippedAt: payload.skippedAt || null,
      completedAt: payload.completedAt || null,
      deletedAt: null,
      createdAt: payload.createdAt || now.toISOString(),
      updatedAt: now.toISOString()
    };
  }

  function json(res, status, payload) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(payload));
  }

  async function authenticate(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    return accessTokens.get(header.slice(7)) || null;
  }

  function issueTokens(user) {
    const refresh = newToken();
    refreshTokens.set(refresh, { userId: user.id, revoked: false });
    const access = newToken();
    accessTokens.set(access, user.id);
    return { user: userDto(user), accessToken: access, refreshToken: refresh };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    const body = await readBody(req);

    try {
      if (path === '/api/v1/auth/register' || path === '/api/v1/auth/login'
        || path === '/api/v1/auth/refresh' || path === '/api/v1/auth/logout'
        || path === '/api/v1/auth/me'
        || path === '/api/v1/auth/google/desktop-start'
        || path === '/api/v1/auth/google/desktop-token') {
        if (path === '/api/v1/auth/register') {
          const { name, email, password } = body;
          if (!name || !email || !password) return json(res, 400, { error: 'Validation failed' });
          if (users.has(email)) return json(res, 409, { error: 'Email already exists' });
          const user = {
            id: newId(),
            name,
            email,
            password,
            timeZone: 'UTC',
            preferences: {},
            createdAt: new Date().toISOString()
          };
          users.set(email, user);
          return json(res, 201, { data: issueTokens(user) });
        }

        if (path === '/api/v1/auth/login') {
          const { email, password } = body;
          const user = users.get(email);
          if (!user || user.password !== password) {
            return json(res, 401, { error: 'Invalid email or password' });
          }
          return json(res, 200, { data: issueTokens(user) });
        }

        if (path === '/api/v1/auth/refresh') {
          const refreshToken = body.refreshToken
            || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
          const record = refreshToken ? refreshTokens.get(refreshToken) : null;
          if (!record || record.revoked) return json(res, 401, { error: 'Invalid refresh token' });
          record.revoked = true;
          const user = [...users.values()].find((candidate) => candidate.id === record.userId);
          if (!user) return json(res, 401, { error: 'Invalid refresh token' });
          return json(res, 200, { data: issueTokens(user) });
        }

        if (path === '/api/v1/auth/logout') {
          const refreshToken = body.refreshToken
            || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
          const record = refreshToken ? refreshTokens.get(refreshToken) : null;
          if (record) record.revoked = true;
          return json(res, 200, { data: { message: 'Logged out' } });
        }

        if (path === '/api/v1/auth/me') {
          const userId = await authenticate(req);
          const user = userId && [...users.values()].find((candidate) => candidate.id === userId);
          if (!user) return json(res, 401, { error: 'Access token is required' });
          return json(res, 200, { data: { user: userDto(user) } });
        }

        if (path === '/api/v1/auth/google/desktop-start') {
          const state = String(body.state || '');
          const callback = String(body.desktopCallback || '');
          if (!state || !callback) return json(res, 400, { error: 'Invalid desktop OAuth request' });
          flows.set(sha256(state), {
            state,
            codeVerifier: String(body.codeVerifier || ''),
            desktopCallback: callback,
            used: false
          });
          const authorizationUrl = `https://example.com/google?state=${encodeURIComponent(state)}`;
          return json(res, 200, { data: { authorizationUrl } });
        }

        if (path === '/api/v1/auth/google/desktop-token') {
          const handoff = String(body.handoff || '');
          const record = handoffs.get(handoff);
          if (!record || record.used) return json(res, 400, { error: 'Invalid or expired handoff' });
          record.used = true;
          const user = [...users.values()].find((candidate) => candidate.id === record.userId);
          if (!user) return json(res, 401, { error: 'Invalid handoff user' });
          return json(res, 200, { data: issueTokens(user) });
        }
      }

      if (path === '/api/v1/auth/google/desktop-callback') {
        const state = url.searchParams.get('state') || '';
        const flow = flows.get(sha256(state));
        if (!flow || flow.used) return json(res, 400, { error: 'Invalid or expired OAuth state' });
        flow.used = true;

        let user = users.get('google.e2e@example.com');
        if (!user) {
          user = {
            id: newId(),
            name: 'Google E2E',
            email: 'google.e2e@example.com',
            password: 'not-used',
            timeZone: 'UTC',
            preferences: {},
            createdAt: new Date().toISOString()
          };
          users.set(user.email, user);
        }

        const handoff = newToken();
        handoffs.set(handoff, { userId: user.id, used: false });
        res.writeHead(302, { Location: `${flow.desktopCallback}?handoff=${encodeURIComponent(handoff)}` });
        res.end();
        return;
      }

      if (path.startsWith('/api/v1/sync/')) {
        const userId = await authenticate(req);
        if (!userId) return json(res, 401, { error: 'Access token is required' });
        const store = storeFor(userId);

        if (path === '/api/v1/sync/bootstrap') {
          const tasks = [...store.tasks.values()]
            .filter((task) => !task.deletedAt)
            .map(taskDto);
          const deleted = [...store.tasks.values()]
            .filter((task) => task.deletedAt)
            .map((task) => ({
              id: task.id,
              deleted: true,
              deletedAt: task.deletedAt,
              serverVersion: new Date(task.updatedAt).getTime()
            }));
          const categories = [...new Set(tasks.map((task) => task.category).filter(Boolean))];
          const user = [...users.values()].find((candidate) => candidate.id === userId);
          return json(res, 200, {
            data: {
              user: userDto(user),
              tasks,
              categories,
              focusSessions: [],
              deleted,
              settings: { preferences: user.preferences || {}, timeZone: user.timeZone || 'UTC' },
              cursor: new Date().toISOString()
            }
          });
        }

        if (path === '/api/v1/sync/push') {
          const operations = body.operations || [];
          const results = [];
          for (const operation of operations) {
            const key = operation.idempotencyKey || operation.id;
            if (store.ops.has(key)) {
              results.push(store.ops.get(key));
              continue;
            }
            const id = String(operation.entityId || operation.payload?.id || '');
            const now = new Date();
            let result;
            if (String(operation.opType || '').toLowerCase() === 'delete') {
              const existing = store.tasks.get(id);
              if (existing) {
                existing.deletedAt = now.toISOString();
                existing.updatedAt = now.toISOString();
                result = {
                  id,
                  status: 'synced',
                  deleted: true,
                  serverVersion: now.getTime(),
                  task: taskDto(existing)
                };
              } else {
                result = { id, status: 'synced', deleted: true, serverVersion: 0 };
              }
            } else {
              const existing = store.tasks.get(id);
              const task = existing
                ? {
                    ...existing,
                    ...operation.payload,
                    id,
                    userId,
                    updatedAt: now.toISOString(),
                    serverId: existing.serverId
                  }
                : newTask(userId, id, operation.payload || {}, now);
              store.tasks.set(id, task);
              result = { id, status: 'synced', serverVersion: now.getTime(), task: taskDto(task) };
            }
            store.ops.set(key, result);
            results.push(result);
          }
          return json(res, 200, { data: { results, serverTime: new Date().toISOString() } });
        }

        if (path === '/api/v1/sync/pull') {
          const cursorParam = url.searchParams.get('cursor');
          const cursor = cursorParam ? new Date(cursorParam) : new Date(0);
          const all = [...store.tasks.values()];
          const tasks = all
            .filter((task) => !task.deletedAt && new Date(task.updatedAt) > cursor)
            .sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt))
            .map(taskDto);
          const deleted = all
            .filter((task) => task.deletedAt && new Date(task.deletedAt) > cursor)
            .sort((a, b) => new Date(a.deletedAt) - new Date(b.deletedAt))
            .map((task) => ({
              id: task.id,
              deleted: true,
              deletedAt: task.deletedAt,
              serverVersion: new Date(task.updatedAt).getTime()
            }));
          return json(res, 200, {
            data: {
              tasks,
              deleted,
              cursor: new Date().toISOString(),
              hasMore: false
            }
          });
        }

        if (path === '/api/v1/sync/status') {
          return json(res, 200, { data: { ok: true, userId, serverTime: new Date().toISOString() } });
        }
      }

      if (path === '/__mock/store') {
        const userId = url.searchParams.get('userId');
        const store = userId ? storeFor(userId) : null;
        return json(res, 200, {
          data: store
            ? {
                tasks: [...store.tasks.values()].map(taskDto),
                ops: [...store.ops.entries()].map(([key, value]) => ({ key, result: value }))
              }
            : null
        });
      }

      return json(res, 404, { error: `Route not found: ${req.method} ${path}` });
    } catch (error) {
      return json(res, 500, { error: error.message });
    }
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        users,
        stores,
        flows,
        handoffs,
        server,
        close: () => new Promise((done) => server.close(done))
      });
    });
  });
}

module.exports = { startMockBackend };