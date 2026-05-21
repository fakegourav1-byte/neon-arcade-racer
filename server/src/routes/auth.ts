import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { pool } from '../db';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth';
import mysql from 'mysql2/promise';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_neon_racer_jwt_token_key_99';

// 1. POST /register
router.post('/register', async (req: any, res: Response) => {
  const { email, username, password } = req.body;

  if (!email || !username || !password) {
    return res.status(400).json({ error: 'Email, username, and password are required parameters.' });
  }

  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'Username must be between 3 and 20 characters.' });
  }

  try {
    // Check if email or username is already taken
    const [existingUsers] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );
    if (existingUsers.length > 0) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const [existingProfiles] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT user_id FROM profiles WHERE username = ?',
      [username]
    );
    if (existingProfiles.length > 0) {
      return res.status(409).json({ error: 'This username is already taken.' });
    }

    // Hash password and create User UUID
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const userId = crypto.randomUUID();

    // Start transaction to secure both records write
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

    // Generate token
    const token = jwt.sign({ id: userId, email }, JWT_SECRET, { expiresIn: '7d' });

    return res.status(201).json({
      token,
      user: {
        id: userId,
        email,
        username: username.trim().toUpperCase()
      }
    });
  } catch (error: any) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Internal server error encountered during registration.' });
  }
});

// 2. POST /login
router.post('/login', async (req: any, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required parameters.' });
  }

  try {
    const [users] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    const user = users[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password credentials.' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password credentials.' });
    }

    // Fetch Profile
    const [profiles] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT username FROM profiles WHERE user_id = ?',
      [user.id]
    );
    const profile = profiles[0];

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        username: profile?.username || 'UNKNOWN RACER'
      }
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error encountered during authentication.' });
  }
});

// 3. GET /me (Retrieve active user details and progression stats)
router.get('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;

  try {
    const [profiles] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT username, vehicle_color, vehicle_accent, level, xp, total_drift_points, races_played, first_place_finishes FROM profiles WHERE user_id = ?',
      [userId]
    );

    const profile = profiles[0];
    if (!profile) {
      return res.status(404).json({ error: 'Racer profile details not found.' });
    }

    return res.json({
      email: req.user?.email,
      ...profile
    });
  } catch (error: any) {
    console.error('Fetch profile details error:', error);
    return res.status(500).json({ error: 'Internal server error encountered while fetching profiles.' });
  }
});

// 4. PUT /customize (Update customized neon cosmetics variables)
router.put('/customize', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  const { vehicleColor, vehicleAccent } = req.body;

  if (!vehicleColor || !vehicleAccent) {
    return res.status(400).json({ error: 'Both vehicleColor and vehicleAccent hex tags are required.' });
  }

  // Regex validation for hex colors
  const hexRegex = /^#[0-9A-F]{6}$/i;
  if (!hexRegex.test(vehicleColor) || !hexRegex.test(vehicleAccent)) {
    return res.status(400).json({ error: 'Invalid hex color value format. Must match e.g. #ff0077' });
  }

  try {
    await pool.query(
      'UPDATE profiles SET vehicle_color = ?, vehicle_accent = ? WHERE user_id = ?',
      [vehicleColor, vehicleAccent, userId]
    );

    return res.json({ message: 'Cosmetics successfully saved.' });
  } catch (error: any) {
    console.error('Customize error:', error);
    return res.status(500).json({ error: 'Internal server error while customizing colors.' });
  }
});

export default router;
