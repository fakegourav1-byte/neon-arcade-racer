import express from 'express';
import cors from 'cors';
import http from 'http';
import dotenv from 'dotenv';
import { initDb } from './db';
import authRouter from './routes/auth';
import tracksRouter from './routes/tracks';
import leaderboardRouter from './routes/leaderboards';
import usersRouter from './routes/users';
import productsRouter from './routes/products';
import postsRouter from './routes/posts';
import { initializeSockets } from './socket';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// 1. Middleware Chain
app.use(cors({
  origin: '*', // Allow all client connections in dev
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Logger middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Neon Arcade Racer server is burning rubber!' });
});

// 2. API Routes
app.use('/api/auth', authRouter);
app.use('/api/tracks', tracksRouter);
app.use('/api/tracks/:trackId', leaderboardRouter); // Mount merged params sub-router
app.use('/api/users', usersRouter);
app.use('/api/products', productsRouter);
app.use('/api/posts', postsRouter);

// 3. Setup HTTP & WebSocket Server
const server = http.createServer(app);
initializeSockets(server);

// 4. Initializer Boot
async function startServer() {
  try {
    console.log('Starting Neon Arcade Racer server setup...');
    
    // Connect and seed MySQL
    await initDb();
    
    // Bind port
    server.listen(PORT, () => {
      console.log(`
======================================================
  🏎️  NEON ARCADE RACER SERVER STARTED SUCCESSFULLY  🏎️
  
  🌐 REST API URL : http://localhost:${PORT}
  🔌 WEBSOCKET WS  : ws://localhost:${PORT}
  💚 HEALTH ENDPOINT: http://localhost:${PORT}/health
======================================================
      `);
    });
  } catch (error) {
    console.error('CRITICAL FATAL: Server failed to start:', error);
    process.exit(1);
  }
}

startServer();
