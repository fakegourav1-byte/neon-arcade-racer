import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const {
  DB_HOST = 'localhost',
  DB_PORT = '3306',
  DB_USER = 'root',
  DB_PASSWORD = '',
  DB_NAME = 'arcade_racer'
} = process.env;

// Connection Pool - lazy-loaded after DB creation
export let pool: mysql.Pool;

export async function initDb(): Promise<void> {
  // 1. First connect without a database to ensure the database exists
  const connection = await mysql.createConnection({
    host: DB_HOST,
    port: parseInt(DB_PORT, 10),
    user: DB_USER,
    password: DB_PASSWORD
  });

  console.log('Connected to MySQL server for initialization...');
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  await connection.end();

  // 2. Initialize the global Pool with the designated database name
  pool = mysql.createPool({
    host: DB_HOST,
    port: parseInt(DB_PORT, 10),
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });

  console.log(`Database pool established for "${DB_NAME}". Executing migrations...`);

  // 3. Create Tables in sequential order (respecting Foreign Keys)
  
  // Users Table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;
  `);

  // Profiles Table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS profiles (
      user_id VARCHAR(36) PRIMARY KEY,
      username VARCHAR(30) UNIQUE NOT NULL,
      vehicle_color VARCHAR(7) DEFAULT '#00e5ff',
      vehicle_accent VARCHAR(7) DEFAULT '#bf5af2',
      level INT DEFAULT 1,
      xp INT DEFAULT 0,
      total_drift_points BIGINT DEFAULT 0,
      races_played INT DEFAULT 0,
      first_place_finishes INT DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  // Tracks Table (JSON structures to store palette/waypoints configurations)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tracks (
      id VARCHAR(50) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      theme VARCHAR(20) NOT NULL,
      palette JSON NOT NULL,
      waypoints JSON NOT NULL,
      track_width INT NOT NULL DEFAULT 140,
      default_laps INT NOT NULL DEFAULT 3,
      difficulty_multiplier DECIMAL(3,2) NOT NULL DEFAULT 1.00,
      description TEXT,
      is_active BOOLEAN DEFAULT TRUE
    ) ENGINE=InnoDB;
  `);

  // Races History Table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS races (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36),
      track_id VARCHAR(50),
      bot_difficulty VARCHAR(10) NOT NULL,
      final_time_ms INT NOT NULL,
      total_drift_points INT DEFAULT 0,
      max_speed_reached DECIMAL(5,2),
      is_victory BOOLEAN DEFAULT FALSE,
      raced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  // Leaderboard Entries
  await pool.query(`
    CREATE TABLE IF NOT EXISTS leaderboard_entries (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      track_id VARCHAR(50) NOT NULL,
      difficulty VARCHAR(10) NOT NULL,
      lap_time_ms INT NOT NULL,
      record_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY unique_user_track_diff (user_id, track_id, difficulty),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  // --- NEW CRUD MIGRATIONS ---

  // Products Table (Cosmetics, vehicle tiers, nitro packs, customize items)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      description TEXT,
      price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      category VARCHAR(50) DEFAULT 'cosmetic',
      stock INT DEFAULT -1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;
  `);

  // Posts Table (Forum / speedrun discussions)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS posts (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      tags VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  console.log('MySQL schemas validated. Checking for seeds...');

  // 4. Seed Tracks if empty
  const [trackRows] = await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) as count FROM tracks');
  if (trackRows[0] && trackRows[0].count === 0) {
    console.log('No track templates discovered. Seeding standard circuits...');
    
    const initialTracks = [
      {
        id: 'city_night',
        name: 'City Night Circuit',
        theme: 'city',
        palette: {
          primary: '#bf5af2',
          secondary: '#0a84ff',
          background: '#040510',
          curbColorA: '#ff375f',
          curbColorB: '#ffffff',
          roadColor: '#12131e',
          accent: '#00e5ff'
        },
        waypoints: [
          { x: 400, y: 400 },
          { x: 1200, y: 400 },
          { x: 1800, y: 350 },
          { x: 2400, y: 500 },
          { x: 2600, y: 1000 },
          { x: 2200, y: 1400 },
          { x: 1500, y: 1200 },
          { x: 1300, y: 1600 },
          { x: 800, y: 1700 },
          { x: 400, y: 1200 }
        ],
        track_width: 140,
        default_laps: 3,
        difficulty_multiplier: 1.0,
        description: 'Neon skyline with slick, wet high-contrast streets. Rain slick curves require precise control.'
      },
      {
        id: 'desert_canyon',
        name: 'Desert Canyon Drift',
        theme: 'desert',
        palette: {
          primary: '#ff9500',
          secondary: '#ff453a',
          background: '#2c1610',
          curbColorA: '#ffffff',
          curbColorB: '#ff453a',
          roadColor: '#e0a96d',
          accent: '#ffe600'
        },
        waypoints: [
          { x: 500, y: 500 },
          { x: 1200, y: 600 },
          { x: 1400, y: 300 },
          { x: 2000, y: 400 },
          { x: 2500, y: 800 },
          { x: 2200, y: 1300 },
          { x: 1700, y: 1000 },
          { x: 1400, y: 1500 },
          { x: 900, y: 1200 },
          { x: 400, y: 1000 }
        ],
        track_width: 150,
        default_laps: 3,
        difficulty_multiplier: 1.2,
        description: 'Steep canyon roads filled with dust particles, glowing under a golden-hour sunset flare.'
      },
      {
        id: 'forest_drift',
        name: 'Forest Bridge Drift',
        theme: 'forest',
        palette: {
          primary: '#30d158',
          secondary: '#ffcc00',
          background: '#07180b',
          curbColorA: '#ffffff',
          curbColorB: '#30d158',
          roadColor: '#282f29',
          accent: '#64d2ff'
        },
        waypoints: [
          { x: 400, y: 500 },
          { x: 900, y: 350 },
          { x: 1300, y: 500 },
          { x: 1700, y: 400 },
          { x: 2200, y: 600 },
          { x: 2500, y: 1100 },
          { x: 2000, y: 1400 },
          { x: 1700, y: 1100 },
          { x: 1300, y: 1500 },
          { x: 900, y: 1200 },
          { x: 500, y: 1400 }
        ],
        track_width: 130,
        default_laps: 3,
        difficulty_multiplier: 1.5,
        description: 'Challenging organic turns with wooden bridge segments over streams, surrounded by dense trees and fog.'
      }
    ];

    for (const track of initialTracks) {
      await pool.query(`
        INSERT INTO tracks (id, name, theme, palette, waypoints, track_width, default_laps, difficulty_multiplier, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        track.id,
        track.name,
        track.theme,
        JSON.stringify(track.palette),
        JSON.stringify(track.waypoints),
        track.track_width,
        track.default_laps,
        track.difficulty_multiplier,
        track.description
      ]);
    }
    console.log('Dynamic track templates successfully seeded inside MySQL.');
  }

  // 5. Seed Products if empty
  const [productRows] = await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) as count FROM products');
  if (productRows[0] && productRows[0].count === 0) {
    console.log('No game products discovered. Seeding digital assets...');
    
    const initialProducts = [
      {
        name: 'Neon Sabre V-2 Sportscar',
        description: 'Aerodynamic supercar fitted with an obsidian carbon engine and a customized magenta exhaust stream.',
        price: 15000.00,
        category: 'vehicle',
        stock: -1
      },
      {
        name: 'Quantum Nitro Booster Pack',
        description: 'A canister of condensed dark-matter fuel, providing a 45% duration extension to your nitro burner.',
        price: 2500.00,
        category: 'nitro',
        stock: 500
      },
      {
        name: 'Chrono Drift Tires',
        description: 'Silicon composite grooved tires that increase your turning speed friction slip bounds.',
        price: 4200.00,
        category: 'tires',
        stock: -1
      },
      {
        name: 'Cyan Hex Plasma Underglow',
        description: 'Premium neon under-chassis light tube syncing with drift engine RPM levels.',
        price: 800.00,
        category: 'cosmetic',
        stock: -1
      }
    ];

    for (const prod of initialProducts) {
      await pool.query(`
        INSERT INTO products (id, name, description, price, category, stock)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [
        crypto.randomUUID(),
        prod.name,
        prod.description,
        prod.price,
        prod.category,
        prod.stock
      ]);
    }
    console.log('Digital gaming products successfully seeded inside MySQL.');
  }
}
