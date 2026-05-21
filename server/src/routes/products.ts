import { Router, Response } from 'express';
import crypto from 'crypto';
import { pool } from '../db';
import mysql from 'mysql2/promise';

const router = Router();

// 1. READ ALL PRODUCTS (GET /api/products)
router.get('/', async (req: any, res: Response) => {
  const { category, search } = req.query;

  try {
    let query = 'SELECT id, name, description, price, category, stock, created_at FROM products';
    const params: any[] = [];
    const conditions: string[] = [];

    if (category) {
      conditions.push('category = ?');
      params.push(category);
    }

    if (search) {
      conditions.push('name LIKE ?');
      params.push(`%${search}%`);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY price ASC';

    const [rows] = await pool.query<mysql.RowDataPacket[]>(query, params);
    return res.json(rows);
  } catch (error: any) {
    console.error('Fetch products CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while fetching products.' });
  }
});

// 2. READ ONE PRODUCT (GET /api/products/:id)
router.get('/:id', async (req: any, res: Response) => {
  const { id } = req.params;

  try {
    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id, name, description, price, category, stock, created_at FROM products WHERE id = ?',
      [id]
    );

    const product = rows[0];
    if (!product) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    return res.json(product);
  } catch (error: any) {
    console.error('Fetch single product CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while querying product.' });
  }
});

// 3. CREATE PRODUCT (POST /api/products)
router.post('/', async (req: any, res: Response) => {
  const { name, description, price, category, stock = -1 } = req.body;

  if (!name || price === undefined) {
    return res.status(400).json({ error: 'Product name and price are required parameters.' });
  }

  const parsedPrice = parseFloat(price);
  if (isNaN(parsedPrice) || parsedPrice < 0) {
    return res.status(400).json({ error: 'Price must be a positive decimal number.' });
  }

  try {
    const productId = crypto.randomUUID();

    await pool.query(
      `INSERT INTO products (id, name, description, price, category, stock)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [productId, name, description, parsedPrice, category || 'cosmetic', parseInt(stock, 10)]
    );

    return res.status(201).json({
      message: 'Product successfully registered inside catalog.',
      productId,
      name,
      price: parsedPrice,
      category: category || 'cosmetic',
      stock
    });
  } catch (error: any) {
    console.error('Create product CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while registering product.' });
  }
});

// 4. UPDATE PRODUCT (PUT /api/products/:id)
router.put('/:id', async (req: any, res: Response) => {
  const { id } = req.params;
  const { name, description, price, category, stock } = req.body;

  try {
    const [existing] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id FROM products WHERE id = ?',
      [id]
    );
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (name) {
      updates.push('name = ?');
      params.push(name);
    }
    if (description !== undefined) {
      updates.push('description = ?');
      params.push(description);
    }
    if (price !== undefined) {
      const parsedPrice = parseFloat(price);
      if (isNaN(parsedPrice) || parsedPrice < 0) {
        return res.status(400).json({ error: 'Price must be a positive decimal number.' });
      }
      updates.push('price = ?');
      params.push(parsedPrice);
    }
    if (category) {
      updates.push('category = ?');
      params.push(category);
    }
    if (stock !== undefined) {
      updates.push('stock = ?');
      params.push(parseInt(stock, 10));
    }

    if (updates.length > 0) {
      params.push(id);
      await pool.query(
        `UPDATE products SET ${updates.join(', ')} WHERE id = ?`,
        params
      );
    }

    return res.json({ message: 'Product specifications updated successfully.' });
  } catch (error: any) {
    console.error('Update product CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while updating product specs.' });
  }
});

// 5. DELETE PRODUCT (DELETE /api/products/:id)
router.delete('/:id', async (req: any, res: Response) => {
  const { id } = req.params;

  try {
    const [result]: any = await pool.query(
      'DELETE FROM products WHERE id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    return res.json({ message: 'Product successfully deleted from catalog.' });
  } catch (error: any) {
    console.error('Delete product CRUD error:', error);
    return res.status(500).json({ error: 'Internal server error while deleting product.' });
  }
});

export default router;
