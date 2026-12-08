import { Router } from 'express';
import { pool } from '../db';
import { isValidPostgresTrackId } from '../utils/validateTrackId';
import {
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/requireAuth';

const router = Router();

router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const name = req.body?.name;

  if (typeof name !== 'string' || !name.trim() || name.trim().length > 255) {
    res.status(400).json({
      error: 'Playlist name must be between 1 and 255 characters',
    });
    return;
  }

  const userId = req.auth?.userId;

  if (!userId) {
    res.status(401).json({
      error: 'Authentication required',
    });
    return;
  }

  try {
    const result = await pool.query(
      `
      INSERT INTO playlists (user_id, name)
      VALUES ($1, $2)
      RETURNING
        id::text AS "id",
        user_id::text AS "userId",
        name,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      `,
      [userId, name.trim()]
    );

    res.status(201).json({
      playlist: result.rows[0],
    });
  } catch (error) {
    console.error('Failed to create playlist:', error);

    res.status(500).json({
      error: 'Internal server error',
    });
  }
});

 router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
   const userId = req.auth?.userId;

   if (!userId) {
     res.status(401).json({
       error: 'Authentication required',
     });
     return;
   }

   try {
     const result = await pool.query(
       `
       SELECT
         id::text AS "id",
         user_id::text AS "userId",
         name,
         created_at AS "createdAt",
         updated_at AS "updatedAt"
       FROM playlists
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       `,
       [userId]
     );

     res.status(200).json({
       playlists: result.rows,
       count: result.rows.length,
     });
   } catch (error) {
     console.error('Failed to retrieve playlists:', error);

     res.status(500).json({
       error: 'Internal server error',
     });
   }
 });

router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const playlistId = req.params.id;
  const userId = req.auth?.userId;

  if (
    typeof playlistId !== 'string' ||
    !/^[1-9]\d*$/.test(playlistId) ||
    BigInt(playlistId) > 9223372036854775807n
  ) {
    res.status(400).json({ error: 'Invalid playlist ID' });
    return;
  }

  if (!userId) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const result = await pool.query(
      `
      SELECT
        id::text AS "id",
        user_id::text AS "userId",
        name,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM playlists
      WHERE id = $1 AND user_id = $2
      `,
      [playlistId, userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Playlist not found' });
      return;
    }

    const tracks = await pool.query(
      `
      SELECT
        t.id::text AS "id",
        t.title,
        t.duration_ms AS "durationMs",
        pt.added_at AS "addedAt"
      FROM playlist_tracks pt
      JOIN tracks t ON t.id = pt.track_id
      WHERE pt.playlist_id = $1
      ORDER BY pt.added_at ASC, t.id ASC
      `,
      [playlistId]
    );

    res.status(200).json({
      playlist: {
        ...result.rows[0],
        tracks: tracks.rows,
      },
    });
  } catch (error) {
    console.error('Failed to retrieve playlist:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/tracks', requireAuth, async (req: AuthenticatedRequest, res) => {
  const playlistId = req.params.id;
  const trackId = req.body?.trackId;
  const userId = req.auth?.userId;
  if (!userId) { res.status(401).json({ error: 'Authentication required' }); return; }
  if (!isValidPostgresTrackId(playlistId) || !isValidPostgresTrackId(trackId)) {
    res.status(400).json({ error: 'Invalid playlist or track ID' }); return;
  }
  try {
    const result = await pool.query(`
      WITH owned AS (SELECT id FROM playlists WHERE id = $1 AND user_id = $2),
      song AS (SELECT id FROM tracks WHERE id = $3),
      inserted AS (
        INSERT INTO playlist_tracks (playlist_id, track_id)
        SELECT owned.id, song.id FROM owned CROSS JOIN song
        ON CONFLICT (playlist_id, track_id) DO NOTHING RETURNING track_id
      )
      SELECT EXISTS (SELECT 1 FROM owned) AS owned,
             EXISTS (SELECT 1 FROM song) AS found,
             EXISTS (SELECT 1 FROM inserted) AS changed
    `, [playlistId, userId, trackId]);
    const row = result.rows[0];
    if (!row.owned) { res.status(404).json({ error: 'Playlist not found' }); return; }
    if (!row.found) { res.status(404).json({ error: 'Track not found' }); return; }
    res.status(row.changed ? 201 : 200).json({ added: row.changed });
  } catch (error) {
    console.error('Failed to add playlist track:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id/tracks/:trackId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { id: playlistId, trackId } = req.params;
  const userId = req.auth?.userId;
  if (!userId) { res.status(401).json({ error: 'Authentication required' }); return; }
  if (!isValidPostgresTrackId(playlistId) || !isValidPostgresTrackId(trackId)) {
    res.status(400).json({ error: 'Invalid playlist or track ID' }); return;
  }
  try {
    const result = await pool.query(`
      WITH owned AS (SELECT id FROM playlists WHERE id = $1 AND user_id = $2),
      removed AS (
        DELETE FROM playlist_tracks WHERE playlist_id IN (SELECT id FROM owned)
        AND track_id = $3 RETURNING track_id
      )
      SELECT EXISTS (SELECT 1 FROM owned) AS owned,
             EXISTS (SELECT 1 FROM removed) AS changed
    `, [playlistId, userId, trackId]);
    const row = result.rows[0];
    if (!row.owned) { res.status(404).json({ error: 'Playlist not found' }); return; }
    res.status(200).json({ removed: row.changed });
  } catch (error) {
    console.error('Failed to remove playlist track:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
