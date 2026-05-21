import { TrackConfig, LeaderboardEntry } from './types';

const API_BASE_URL = 'http://localhost:5000/api';

// Helper to retrieve the saved JWT token
function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('neon_racer_jwt');
  return token
    ? {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    : {
        'Content-Type': 'application/json'
      };
}

export interface UserProfile {
  username: string;
  email: string;
  level: number;
  xp: number;
  total_drift_points: number;
  races_played: number;
  first_place_finishes: number;
  vehicle_color: string;
  vehicle_accent: string;
}

export const apiService = {
  // 1. Fetch Dynamic Tracks
  async getTracks(): Promise<TrackConfig[]> {
    const response = await fetch(`${API_BASE_URL}/tracks`);
    if (!response.ok) {
      throw new Error('Failed to retrieve tracks from database.');
    }
    const data = await response.json();
    return data.map((track: any) => ({
      id: track.id,
      name: track.name,
      theme: track.theme,
      palette: typeof track.palette === 'string' ? JSON.parse(track.palette) : track.palette,
      waypoints: typeof track.waypoints === 'string' ? JSON.parse(track.waypoints) : track.waypoints,
      width: track.track_width !== undefined ? Number(track.track_width) : Number(track.width),
      laps: track.default_laps !== undefined ? Number(track.default_laps) : Number(track.laps),
      difficultyMultiplier: track.difficulty_multiplier !== undefined ? Number(track.difficulty_multiplier) : Number(track.difficultyMultiplier),
      description: track.description
    }));
  },

  // 2. Fetch Leaderboard High Scores
  async getLeaderboard(trackId: string, difficulty: 'easy' | 'medium' | 'hard'): Promise<LeaderboardEntry[]> {
    const response = await fetch(`${API_BASE_URL}/tracks/${trackId}/leaderboard?difficulty=${difficulty}`);
    if (!response.ok) {
      throw new Error('Failed to retrieve leaderboard rankings.');
    }
    return response.json();
  },

  // 3. Submit a finished race score
  async submitRecord(
    trackId: string,
    payload: {
      difficulty: 'easy' | 'medium' | 'hard';
      lapTimeMs: number;
      driftPoints: number;
      maxSpeed: number;
      isVictory: boolean;
    }
  ): Promise<{ message: string; xpEarned: number; leaderboard: LeaderboardEntry[] }> {
    const response = await fetch(`${API_BASE_URL}/tracks/${trackId}/records`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to register completed score record.');
    }
    return response.json();
  },

  // 4. Register a new user
  async register(email: string, username: string, password: string): Promise<{ token: string; user: { id: string; username: string } }> {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, username, password })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed registration.');
    }

    const data = await response.json();
    localStorage.setItem('neon_racer_jwt', data.token);
    return data;
  },

  // 5. Login user
  async login(email: string, password: string): Promise<{ token: string; user: { id: string; username: string } }> {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed login.');
    }

    const data = await response.json();
    localStorage.setItem('neon_racer_jwt', data.token);
    return data;
  },

  // 6. Fetch logged user details
  async getProfile(): Promise<UserProfile> {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: getAuthHeaders()
    });

    if (!response.ok) {
      throw new Error('Failed to retrieve user profile.');
    }
    return response.json();
  },

  // 7. Save custom neon cosmetics
  async saveCosmetics(vehicleColor: string, vehicleAccent: string): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/auth/customize`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ vehicleColor, vehicleAccent })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to update vehicle color tags.');
    }
    return response.json();
  }
};
