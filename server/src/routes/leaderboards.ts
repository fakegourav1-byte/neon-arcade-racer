import { Router, Response } from 'express';
import crypto from 'crypto';
import { pool } from '../db';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth';
import mysql from 'mysql2/promise';

const router = Router({ mergeParams: true });

// 1. GET /api/tracks/:trackId/leaderboard (Fetch top 10 scores)
router.get('/leaderboard', async (req: any, res: Response) => {
  const { trackId } = req.params;
  const { difficulty = 'medium', limit = '10' } = req.query;

  const parsedLimit = parseInt(limit as string, 10) || 10;

  try {
    // Join with profiles to get the username
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT 
        l.lap_time_ms as time, 
        l.difficulty, 
        l.record_date as date, 
        p.username as playerName
       FROM leaderboard_entries l
       JOIN profiles p ON l.user_id = p.user_id
       WHERE l.track_id = ? AND l.difficulty = ?
       ORDER BY l.lap_time_ms ASC
       LIMIT ?`,
      [trackId, difficulty, parsedLimit]
    );

    return res.json(rows);
  } catch (error: any) {
    console.error('Fetch leaderboards details error:', error);
    return res.status(500).json({ error: 'Internal server error encountered while querying leaderboards.' });
  }
});

// 2. POST /api/tracks/:trackId/records (Submit a completed race run with anti-cheat checks)
router.post('/records', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const { trackId } = req.params;
  const userId = req.user?.id;
  const { 
    difficulty = 'medium', 
    lapTimeMs, 
    driftPoints = 0, 
    maxSpeed = 0, 
    isVictory = false 
  } = req.body;

  if (!lapTimeMs || typeof lapTimeMs !== 'number') {
    return res.status(400).json({ error: 'Valid lapTimeMs is a required parameter.' });
  }

  try {
    // --- ANTI-CHEAT TELEMETRY CHECKS ---
    // A: Check if the track exists
    const [tracks] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id, difficulty_multiplier FROM tracks WHERE id = ?',
      [trackId]
    );
    const track = tracks[0];
    if (!track) {
      return res.status(404).json({ error: 'Selected track template not found.' });
    }

    // B: Physics threshold validations (normal max speed is ~12.0, boosted is ~17.4)
    if (maxSpeed > 25.0) {
      return res.status(400).json({ 
        error: 'Security failure: Speed vector exceeded standard physical thresholds.',
        flagged: true 
      });
    }

    // C: Temporal logic verification (a standard 3-lap run under 10 seconds is impossible)
    if (lapTimeMs < 10000) {
      return res.status(400).json({ 
        error: 'Security failure: Completed time exceeds fastest possible duration.',
        flagged: true 
      });
    }

    // --- PROGRESSION CALCULATOR ---
    // Calculate level progression parameters
    const xpEarned = Math.floor((isVictory ? 500 : 200) * Number(track.difficulty_multiplier) + (driftPoints * 0.05));

    // Save to historical Races database
    const raceId = crypto.randomUUID();
    const leaderboardId = crypto.randomUUID();

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Write race log
      await connection.query(
        `INSERT INTO races (id, user_id, track_id, bot_difficulty, final_time_ms, total_drift_points, max_speed_reached, is_victory)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [raceId, userId, trackId, difficulty, lapTimeMs, driftPoints, maxSpeed, isVictory]
      );

      // Write or Update Leaderboard personal best (ONLY if new score is LEAST/better!)
      await connection.query(
        `INSERT INTO leaderboard_entries (id, user_id, track_id, difficulty, lap_time_ms)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE lap_time_ms = LEAST(lap_time_ms, VALUES(lap_time_ms))`,
        [leaderboardId, userId, trackId, difficulty, lapTimeMs]
      );

      // Increment User Profile stats
      const firstPlaceIncrement = isVictory ? 1 : 0;
      await connection.query(
        `UPDATE profiles 
         SET xp = xp + ?, 
             total_drift_points = total_drift_points + ?, 
             races_played = races_played + 1,
             first_place_finishes = first_place_finishes + ?
         WHERE user_id = ?`,
        [xpEarned, driftPoints, firstPlaceIncrement, userId]
      );

      // Dynamically calculate level up based on fresh XP
      const [profileRows] = await connection.query<mysql.RowDataPacket[]>(
        'SELECT xp FROM profiles WHERE user_id = ?',
        [userId]
      );
      const newXp = profileRows[0]?.xp || 0;
      const calculatedLevel = Math.floor(newXp / 1000) + 1; // 1000 XP per level-up

      await connection.query(
        'UPDATE profiles SET level = ? WHERE user_id = ?',
        [calculatedLevel, userId]
      );

      await connection.commit();
    } catch (txError) {
      await connection.rollback();
      throw txError;
    } finally {
      connection.release();
    }

    // Return updated leaderboard to automatically sync frontend HUD/cards
    const [updatedLeaderboards] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT 
        l.lap_time_ms as time, 
        l.difficulty, 
        l.record_date as date, 
        p.username as playerName
       FROM leaderboard_entries l
       JOIN profiles p ON l.user_id = p.user_id
       WHERE l.track_id = ? AND l.difficulty = ?
       ORDER BY l.lap_time_ms ASC
       LIMIT 10`,
      [trackId, difficulty]
    );

    return res.json({
      message: 'Race record registered successfully.',
      xpEarned,
      leaderboard: updatedLeaderboards
    });

  } catch (error: any) {
    console.error('Submit race scores error:', error);
    return res.status(500).json({ error: 'Internal server error encountered while submitting score records.' });
  }
});

export default router;
