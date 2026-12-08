import { Router } from 'express';
import { pool } from '../db';
import { AuthenticatedRequest, requireAuth } from '../middleware/requireAuth';
import { updateUserProfile } from '../services/authDatabase';

const router = Router();

// Same limits as POST /api/auth/register so a profile can never be saved
// in a shape that registration would have rejected.
const MAX_USERNAME_LENGTH = 50;
const MAX_EMAIL_LENGTH = 255;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_PROFILE_FIELDS = new Set(['username', 'email']);

// Public profile fields only. password_hash is never selected.
const PROFILE_SELECT = `
  SELECT
    id::text AS id,
    username,
    email,
    created_at AS "createdAt"
  FROM users WHERE id = $1::bigint
`;

// Logout: revoke the session that authenticated this request.
// Once revoked_at is set, requireAuth rejects the token with 401.
router.post('/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1::bigint', [
      req.auth?.sessionId,
    ]);
    res.status(204).end();
  } catch (error) {
    console.error('Failed to log out:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Protected route: returns the authenticated user's profile.
// SW Sprint 6 (Account Management): now also returns email and createdAt
// so the frontend Account page can display the full profile.
router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await pool.query(PROFILE_SELECT, [req.auth?.userId]);
    res.status(200).json({ user: result.rows[0] });
  } catch (error) {
    console.error('Failed to load current user:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// SW Sprint 6 (Account Management): update the signed-in user's own profile.
// The user is always taken from the session, never from the request body,
// so one user can never edit another user's account.
router.patch('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body;

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: 'Invalid profile data' });
    return;
  }

  // Reject unknown fields (role_id, is_active, password_hash, ...) instead of
  // silently ignoring them, so privilege fields can never be smuggled in.
  const keys = Object.keys(body);
  if (keys.length === 0 || keys.some((key) => !ALLOWED_PROFILE_FIELDS.has(key))) {
    res.status(400).json({ error: 'Invalid profile data' });
    return;
  }

  const changes: { username?: string; email?: string } = {};

  if (body.username !== undefined) {
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    if (!username || username.length > MAX_USERNAME_LENGTH) {
      res.status(400).json({ error: 'Username must be between 1 and 50 characters' });
      return;
    }
    changes.username = username;
  }

  if (body.email !== undefined) {
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address' });
      return;
    }
    changes.email = email;
  }

  const userId = req.auth?.userId;
  if (!userId) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    // Reuses the SW-234 database helper written by the previous team.
    const updated = await updateUserProfile(userId, changes);
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const result = await pool.query(PROFILE_SELECT, [userId]);
    res.status(200).json({ user: result.rows[0] });
  } catch (error) {
    // 23505 = unique violation: the new username or email belongs to someone else.
    // Same message for both so the response does not reveal which one is taken.
    if ((error as { code?: string }).code === '23505') {
      res.status(409).json({ error: 'Username or email already in use' });
      return;
    }

    console.error('Failed to update profile:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
