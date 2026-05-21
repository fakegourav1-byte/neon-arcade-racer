import { Router, Response } from 'express';
import crypto from 'crypto';
import { pool } from '../db';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth';
import mysql from 'mysql2/promise';

const router = Router();

// 1. READ ALL POSTS (GET /api/posts)
router.get('/', async (req: any, res: Response) => {
  const { tag, search } = req.query;

  try {
    let query = `
      SELECT p.id, p.title, p.content, p.tags, p.created_at, p.updated_at,
             prof.username as author
      FROM posts p
      JOIN profiles prof ON p.user_id = prof.user_id
    `;
    const params: any[] = [];
    const conditions: string[] = [];

    if (tag) {
      conditions.push('p.tags LIKE ?');
      params.push(`%${tag}%`);
    }

    if (search) {
      conditions.push('(p.title LIKE ? OR p.content LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY p.created_at DESC';

    const [rows] = await pool.query<mysql.RowDataPacket[]>(query, params);
    return res.json(rows);
  } catch (error: any) {
    console.error('Fetch posts CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching posts.' });
  }
});

// 2. READ ONE POST (GET /api/posts/:id)
router.get('/:id', async (req: any, res: Response) => {
  const { id } = req.params;

  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT p.id, p.title, p.content, p.tags, p.created_at, p.updated_at,
              prof.username as author, p.user_id as authorId
       FROM posts p
       JOIN profiles prof ON p.user_id = prof.user_id
       WHERE p.id = ?`,
      [id]
    );

    const post = rows[0];
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    return res.json(post);
  } catch (error: any) {
    console.error('Fetch single post CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while querying post.' });
  }
});

// 3. CREATE POST (POST /api/posts) - Secured with JWT
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.id;
  const { title, content, tags } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Post title and content are required.' });
  }

  try {
    const postId = crypto.randomUUID();

    await pool.query(
      `INSERT INTO posts (id, user_id, title, content, tags)
       VALUES (?, ?, ?, ?, ?)`,
      [postId, userId, title, content, tags || '']
    );

    // Fetch author name to return complete payload
    const [profiles] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT username FROM profiles WHERE user_id = ?',
      [userId]
    );
    const author = profiles[0]?.username || 'UNKNOWN';

    return res.status(201).json({
      message: 'Post successfully created on speedrun forum.',
      postId,
      title,
      content,
      tags: tags || '',
      author
    });
  } catch (error: any) {
    console.error('Create post CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while creating post.' });
  }
});

// 4. UPDATE POST (PUT /api/posts/:id) - Secured with JWT & Owner check
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const userId = req.user?.id;
  const { title, content, tags } = req.body;

  try {
    const [posts] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT user_id FROM posts WHERE id = ?',
      [id]
    );

    const post = posts[0];
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    // Owner check
    if (post.user_id !== userId) {
      return res.status(403).json({ error: 'Access Denied. You are not authorized to edit this post.' });
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (title) {
      updates.push('title = ?');
      params.push(title);
    }
    if (content) {
      updates.push('content = ?');
      params.push(content);
    }
    if (tags !== undefined) {
      updates.push('tags = ?');
      params.push(tags);
    }

    if (updates.length > 0) {
      params.push(id);
      await pool.query(
        `UPDATE posts SET ${updates.join(', ')} WHERE id = ?`,
        params
      );
    }

    return res.json({ message: 'Post successfully updated.' });
  } catch (error: any) {
    console.error('Update post CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while updating post.' });
  }
});

// 5. DELETE POST (DELETE /api/posts/:id) - Secured with JWT & Owner check
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const userId = req.user?.id;

  try {
    const [posts] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT user_id FROM posts WHERE id = ?',
      [id]
    );

    const post = posts[0];
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    // Owner check
    if (post.user_id !== userId) {
      return res.status(403).json({ error: 'Access Denied. You are not authorized to delete this post.' });
    }

    await pool.query(
      'DELETE FROM posts WHERE id = ?',
      [id]
    );

    return res.json({ message: 'Post successfully deleted from forum.' });
  } catch (error: any) {
    console.error('Delete post CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while deleting post.' });
  }
});

export default router;
