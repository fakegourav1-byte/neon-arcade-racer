import { Server, Socket } from 'socket.io';
import http from 'http';

interface PlayerSession {
  socketId: string;
  userId: string;
  username: string;
  color: string;
  accent: string;
  lobbyId?: string;
}

// In-Memory Queues: trackId -> PlayerSession[]
const matchmakingQueues: Record<string, PlayerSession[]> = {};

// In-Memory Lobbies: lobbyId -> Record<socketId, coordinates/telemetry>
const activeLobbies: Record<string, {
  trackId: string;
  players: Record<string, PlayerSession & {
    x?: number;
    y?: number;
    angle?: number;
    speed?: number;
    isDrifting?: boolean;
    isUsingNitro?: boolean;
  }>;
}> = {};

export function initializeSockets(server: http.Server): Server {
  const io = new Server(server, {
    cors: {
      origin: '*', // Allow development origins
      methods: ['GET', 'POST']
    }
  });

  console.log('Socket.io Sync Engine successfully attached to HTTP server.');

  io.on('connection', (socket: Socket) => {
    let currentSession: PlayerSession | null = null;

    // 1. Join Matchmaking Queue
    socket.on('join_matchmaking', (payload: {
      userId: string;
      username: string;
      trackId: string;
      color: string;
      accent: string;
    }) => {
      const { userId, username, trackId, color, accent } = payload;
      
      if (!userId || !trackId) return;

      currentSession = {
        socketId: socket.id,
        userId,
        username: username.toUpperCase(),
        color,
        accent
      };

      console.log(`Player "${username}" joined matchmaking queue for track: ${trackId}`);

      // Initialize queue if it does not exist
      if (!matchmakingQueues[trackId]) {
        matchmakingQueues[trackId] = [];
      }

      // Evict duplicate socket/user sessions to prevent queue exploits
      matchmakingQueues[trackId] = matchmakingQueues[trackId].filter(
        p => p.userId !== userId && p.socketId !== socket.id
      );

      // Add to queue
      matchmakingQueues[trackId].push(currentSession);

      // 2. Queue pairing check (Matches 2 players per lobby)
      if (matchmakingQueues[trackId].length >= 2) {
        const p1 = matchmakingQueues[trackId].shift()!;
        const p2 = matchmakingQueues[trackId].shift()!;

        const lobbyId = `lobby_${crypto.randomUUID()}`;
        p1.lobbyId = lobbyId;
        p2.lobbyId = lobbyId;

        // Establish active lobby
        activeLobbies[lobbyId] = {
          trackId,
          players: {
            [p1.socketId]: { ...p1 },
            [p2.socketId]: { ...p2 }
          }
        };

        // Add both sockets to the WebSocket Room
        const s1 = io.sockets.sockets.get(p1.socketId);
        const s2 = io.sockets.sockets.get(p2.socketId);

        if (s1) s1.join(lobbyId);
        if (s2) s2.join(lobbyId);

        console.log(`Match paired! Created lobby: ${lobbyId} for P1: ${p1.username} & P2: ${p2.username}`);

        // Notify clients to boot match
        io.to(lobbyId).emit('match_found', {
          lobbyId,
          trackId,
          players: [
            { userId: p1.userId, username: p1.username, color: p1.color, accent: p1.accent, socketId: p1.socketId },
            { userId: p2.userId, username: p2.username, color: p2.color, accent: p2.accent, socketId: p2.socketId }
          ]
        });
      }
    });

    // 3. Coordinate Sync Tick (`client_input_sync` received from clients)
    socket.on('client_input_sync', (data: {
      lobbyId: string;
      x: number;
      y: number;
      angle: number;
      speed: number;
      isDrifting: boolean;
      isUsingNitro: boolean;
    }) => {
      const { lobbyId, x, y, angle, speed, isDrifting, isUsingNitro } = data;
      
      const lobby = activeLobbies[lobbyId];
      if (!lobby || !lobby.players[socket.id]) return;

      // Update in-memory coordinates
      lobby.players[socket.id] = {
        ...lobby.players[socket.id],
        x,
        y,
        angle,
        speed,
        isDrifting,
        isUsingNitro
      };

      // Broadcast room changes (Except the sender socket itself to minimize network overlap)
      socket.to(lobbyId).emit('game_tick_broadcast', {
        timestamp: Date.now(),
        senderId: socket.id,
        x,
        y,
        angle,
        speed,
        isDrifting,
        isUsingNitro
      });
    });

    // 4. Collision Event Relay
    socket.on('collision_event', (data: { lobbyId: string; x: number; y: number; strength: number }) => {
      const { lobbyId, x, y, strength } = data;
      // Echo collision events to the rival to spawn synchronized neon sparks
      socket.to(lobbyId).emit('opponent_collision', { x, y, strength });
    });

    // 5. Leave Matchmaking queue manually
    socket.on('leave_matchmaking', (payload: { trackId: string }) => {
      const { trackId } = payload;
      if (trackId && matchmakingQueues[trackId]) {
        matchmakingQueues[trackId] = matchmakingQueues[trackId].filter(p => p.socketId !== socket.id);
        console.log(`Socket ${socket.id} removed from matchmaking queue.`);
      }
    });

    // 6. Handle Disconnection
    socket.on('disconnect', () => {
      console.log(`Socket connection closed: ${socket.id}`);

      // A: Clean matchmaking queues
      for (const trackId of Object.keys(matchmakingQueues)) {
        matchmakingQueues[trackId] = matchmakingQueues[trackId].filter(p => p.socketId !== socket.id);
      }

      // B: Clean active lobbies
      if (currentSession && currentSession.lobbyId) {
        const lobbyId = currentSession.lobbyId;
        const lobby = activeLobbies[lobbyId];
        
        if (lobby) {
          console.log(`Racer disconnected. Evicting lobby: ${lobbyId}`);
          
          // Notify other player in the room of disconnection
          socket.to(lobbyId).emit('opponent_disconnected', {
            message: 'Your competitive rival lost connection.'
          });

          // Delete lobby
          delete activeLobbies[lobbyId];
        }
      }
    });
  });

  return io;
}
