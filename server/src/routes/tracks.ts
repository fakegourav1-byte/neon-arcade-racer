import { Router, Response } from 'express';
import { pool } from '../db';
import mysql from 'mysql2/promise';

const router = Router();

// GET /api/tracks
router.get('/', async (req: any, res: Response) => {
  try {
    const [tracks] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id, name, theme, palette, waypoints, track_width, default_laps, difficulty_multiplier, description FROM tracks WHERE is_active = TRUE'
    );
    
    // Note: mysql2 parses MySQL native JSON columns automatically.
    // If double-stringified in some old formats, we can manually check,
    // but standard mysql2 delivers them as parsed arrays/objects.
    return res.json(tracks);
  } catch (error: any) {
    console.error('Fetch tracks templates error:', error);
    return res.status(500).json({ error: 'Internal server error encountered while fetching track details.' });
  }
});

export default router;
