import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { pool } from '../db';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth';
import mysql from 'mysql2/promise';

const router = Router();

// 1. READ ALL USERS (GET /api/users)
router.get('/', async (req: any, res: Response) => {
  const { limit = '20', offset = '0' } = req.query;
  const parsedLimit = parseInt(limit as string, 10) || 20;
  const parsedOffset = parseInt(offset as string, 10) || 0;

  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT u.id, u.email, u.created_at,
              p.username, p.level, p.xp, p.vehicle_color, p.vehicle_accent, p.races_played
       FROM users u
       LEFT JOIN profiles p ON u.id = p.user_id
       ORDER BY p.level DESC, u.created_at DESC
       LIMIT ? OFFSET ?`,
      [parsedLimit, parsedOffset]
    );
    return res.json(rows);
  } catch (error: any) {
    console.error('Fetch users CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching users.' });
  }
});

// 2. READ ONE USER (GET /api/users/:id)
router.get('/:id', async (req: any, res: Response) => {
  const { id } = req.params;

  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT u.id, u.email, u.created_at,
              p.username, p.level, p.xp, p.vehicle_color, p.vehicle_accent, p.total_drift_points, p.races_played, p.first_place_finishes
       FROM users u
       LEFT JOIN profiles p ON u.id = p.user_id
       WHERE u.id = ?`,
      [id]
    );

    const user = rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json(user);
  } catch (error: any) {
    console.error('Fetch single user CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while querying user.' });
  }
});

// 3. CREATE USER (POST /api/users)
router.post('/', async (req: any, res: Response) => {
  const { email, username, password } = req.body;

  if (!email || !username || !password) {
    return res.status(400).json({ error: 'Email, username, and password are required.' });
  }

  try {
    const [existing] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Email address already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const userId = crypto.randomUUID();

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        'INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)',
        [userId, email, passwordHash]
      );

      await connection.query(
        'INSERT INTO profiles (user_id, username) VALUES (?, ?)',
        [userId, username.trim().toUpperCase()]
      );

      await connection.commit();
    } catch (txError) {
      await connection.rollback();
      throw txError;
    } finally {
      connection.release();
    }

    return res.status(201).json({
      message: 'User successfully created.',
      userId,
      email,
      username: username.toUpperCase()
    });
  } catch (error: any) {
    console.error('Create user CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while creating user.' });
  }
});

// 4. UPDATE USER (PUT /api/users/:id)
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const currentUserId = req.user?.id;
  const { username, vehicleColor, vehicleAccent, level, xp } = req.body;

  // Security check: standard user can only edit their own profile
  if (currentUserId !== id) {
    return res.status(403).json({ error: 'Access Denied. You can only update your own user profile.' });
  }

  try {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Update email on user table if passed
      if (req.body.email) {
        await connection.query(
          'UPDATE users SET email = ? WHERE id = ?',
          [req.body.email, id]
        );
      }

      // Build dynamic update profile fields
      const profileUpdates: string[] = [];
      const queryParams: any[] = [];

      if (username) {
        profileUpdates.push('username = ?');
        queryParams.push(username.trim().toUpperCase());
      }
      if (vehicleColor) {
        profileUpdates.push('vehicle_color = ?');
        queryParams.push(vehicleColor);
      }
      if (vehicleAccent) {
        profileUpdates.push('vehicle_accent = ?');
        queryParams.push(vehicleAccent);
      }
      if (level !== undefined) {
        profileUpdates.push('level = ?');
        queryParams.push(parseInt(level, 10));
      }
      if (xp !== undefined) {
        profileUpdates.push('xp = ?');
        queryParams.push(parseInt(xp, 10));
      }

      if (profileUpdates.length > 0) {
        queryParams.push(id);
        await connection.query(
          `UPDATE profiles SET ${profileUpdates.join(', ')} WHERE user_id = ?`,
          queryParams
        );
      }

      await connection.commit();
    } catch (txError) {
      await connection.rollback();
      throw txError;
    } finally {
      connection.release();
    }

    return res.json({ message: 'User profile successfully updated.' });
  } catch (error: any) {
    console.error('Update user CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while updating user.' });
  }
});

// 5. DELETE USER (DELETE /api/users/:id)
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const currentUserId = req.user?.id;

  // Security check: standard user can only delete their own account
  if (currentUserId !== id) {
    return res.status(403).json({ error: 'Access Denied. You can only delete your own account.' });
  }

  try {
    // Delete user cascades to profiles, races, and leaderboards due to ON DELETE CASCADE
    const [result]: any = await pool.query(
      'DELETE FROM users WHERE id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ message: 'User account successfully deleted.' });
  } catch (error: any) {
    console.error('Delete user CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while deleting user.' });
  }
});

export default router;
