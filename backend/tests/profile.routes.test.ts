import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { generateToken } from '../src/utils/session';

// Sprint 6 Account Management: GET/PATCH /api/session/me. The database is mocked.
const { mockQuery } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
}));

vi.mock('../src/db', () => ({
  pool: {
    query: mockQuery,
  },
}));

const TOKEN = generateToken();
const AUTH = { Authorization: `Bearer ${TOKEN}` };
const CREATED_AT = '2026-11-01T18:30:00.000Z';

// In-memory stand-in for the signed-in user's row.
let profile: { id: string; username: string; email: string; createdAt: string };
let updateError: { code?: string } | null;
let updateRowCount: number;

function mockDatabase() {
  mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (/FROM sessions s/.test(sql)) {
      return { rows: [{ sessionId: '9', userId: '7' }] };
    }
    if (/UPDATE users/.test(sql)) {
      if (updateError) throw updateError;
      const [, username, email] = params as [string, string | null, string | null];
      profile = {
        ...profile,
        username: username ?? profile.username,
        email: email ?? profile.email,
      };
      return { rows: [], rowCount: updateRowCount };
    }
    if (/FROM users WHERE id/.test(sql)) {
      return { rows: [{ ...profile }] };
    }
    return { rows: [] };
  });
}

function updateCalls() {
  return mockQuery.mock.calls.filter(([sql]) => /UPDATE users/.test(sql));
}

beforeEach(() => {
  mockQuery.mockReset();
  profile = { id: '7', username: 'tanu', email: 'tanu@example.com', createdAt: CREATED_AT };
  updateError = null;
  updateRowCount = 1;
  mockDatabase();
});

describe('GET /api/session/me (View Profile)', () => {
  it('returns the public profile fields, including email and member-since date', async () => {
    const res = await request(app).get('/api/session/me').set(AUTH);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: { id: '7', username: 'tanu', email: 'tanu@example.com', createdAt: CREATED_AT },
    });
  });

  it('never selects the password hash', async () => {
    await request(app).get('/api/session/me').set(AUTH);

    const profileSql = mockQuery.mock.calls.map(([sql]) => sql).find((sql) => /FROM users WHERE id/.test(sql));
    expect(profileSql).toBeDefined();
    expect(profileSql).not.toMatch(/password_hash/);
  });
});

describe('PATCH /api/session/me (Update Information)', () => {
  it('rejects requests without a session and never touches the users table', async () => {
    const res = await request(app).patch('/api/session/me').send({ username: 'new-name' });

    expect(res.status).toBe(401);
    expect(updateCalls()).toHaveLength(0);
  });

  it('updates the username and returns the refreshed profile', async () => {
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ username: '  newname  ' });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: '7',
      username: 'newname',
      email: 'tanu@example.com',
      createdAt: CREATED_AT,
    });
    // Trimmed username, email left unchanged (null => COALESCE keeps the old value).
    expect(updateCalls()[0][1]).toEqual(['7', 'newname', null]);
  });

  it('updates the email and username together', async () => {
    const res = await request(app)
      .patch('/api/session/me')
      .set(AUTH)
      .send({ username: 'tanu2', email: 'new@example.com' });

    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('tanu2');
    expect(res.body.user.email).toBe('new@example.com');
  });

  it('rejects an attempt to target another user by id in the body', async () => {
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ id: '1', username: 'hijack' });

    // The user always comes from the session; an id field is an unknown field.
    expect(res.status).toBe(400);
    expect(updateCalls()).toHaveLength(0);
  });

  it.each([
    ['an empty body', {}],
    ['a privilege field', { role_id: '1' }],
    ['an activation field', { is_active: true }],
    ['a password field', { password_hash: 'x' }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await request(app).patch('/api/session/me').set(AUTH).send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid profile data' });
    expect(updateCalls()).toHaveLength(0);
  });

  it.each([
    ['blank', '   '],
    ['too long', 'a'.repeat(51)],
    ['not a string', 42],
  ])('rejects a %s username', async (_label, username) => {
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ username });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Username must be between 1 and 50 characters' });
    expect(updateCalls()).toHaveLength(0);
  });

  it.each([
    ['missing an @', 'not-an-email'],
    ['blank', ''],
    ['too long', `${'a'.repeat(250)}@example.com`],
  ])('rejects an email that is %s', async (_label, email) => {
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ email });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Enter a valid email address' });
    expect(updateCalls()).toHaveLength(0);
  });

  it('returns 409 when the username or email belongs to another account', async () => {
    updateError = { code: '23505' };
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ email: 'taken@example.com' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Username or email already in use' });
  });

  it('returns 404 if the user row no longer exists', async () => {
    updateRowCount = 0;
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ username: 'ghost' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'User not found' });
  });

  it('returns a generic 500 without leaking database details', async () => {
    updateError = { code: 'XX000' };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).patch('/api/session/me').set(AUTH).send({ username: 'boom' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
  });
});
