export interface Point {
  x: number;
  y: number;
}

export interface Waypoint extends Point {
  angle?: number; // Target orientation at this waypoint
}

export interface TrackConfig {
  id: string;
  name: string;
  theme: 'city' | 'desert' | 'forest';
  palette: {
    primary: string;
    secondary: string;
    background: string;
    curbColorA: string;
    curbColorB: string;
    roadColor: string;
    accent: string;
  };
  waypoints: Waypoint[];
  width: number;
  laps: number;
  difficultyMultiplier: number;
  description: string;
}

export interface Car {
  id: 'player' | 'opponent';
  name: string;
  color: string;
  accentColor: string;
  // Position
  x: number;
  y: number;
  // Physics
  angle: number; // in radians
  speed: number;
  velocityX: number;
  velocityY: number;
  angularVelocity: number;
  // Controls/Intent
  steersLeft: boolean;
  steersRight: boolean;
  accelerates: boolean;
  reverses: boolean;
  isDrifting: boolean;
  isUsingNitro: boolean;
  // Status
  nitroGauge: number; // 0 to 100
  lap: number;
  currentWaypointIndex: number;
  raceFinished: boolean;
  finishTime?: number;
  score: number;
  // Stats
  maxSpeed: number;
  accelRate: number;
  decelRate: number;
  turnSpeed: number;
  driftFactor: number; // slip coefficient
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
  life: number;
  maxLife: number;
  type: 'smoke' | 'spark' | 'dust' | 'rain' | 'neon_glow' | 'mist' | 'leaf';
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
  time: number;
}

export interface BoostPad {
  x: number;
  y: number;
  radius: number;
  active: boolean;
}

export interface Obstacle {
  x: number;
  y: number;
  radius: number;
  type: 'barrier' | 'rock' | 'cone' | 'tree';
}

export interface LeaderboardEntry {
  trackId: string;
  playerName: string;
  time: number; // in ms
  date: string;
  difficulty: 'easy' | 'medium' | 'hard';
}
