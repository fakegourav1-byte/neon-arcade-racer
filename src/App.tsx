import React, { useState, useEffect, useRef } from 'react';
import { TrackConfig, Car, Particle, SkidMark, LeaderboardEntry, Point } from './types';
import { TRACKS, getInterpolatedTrackPoints, generateScenery, generateBoostPads, SceneryObject } from './tracks';
import { soundEngine } from './audio';
import TrackSelection from './components/TrackSelection';
import GameHUD from './components/GameHUD';
import OnscreenControls from './components/OnscreenControls';
import Leaderboard from './components/Leaderboard';
import AuthModal from './components/AuthModal';
import { apiService } from './api';

// Physics & Tuning Constants
const FRICTION = 0.98;         // Standard forward dampening
const OFF_ROAD_FRICTION = 0.91; // High drag on turf
const DRIFT_FRICTION = 0.96;    // Slide grip reduction
const TURN_DECAY = 0.94;        // Rotational inertia

export default function App() {
  // Screens & Selection State
  const [gameState, setGameState] = useState<'menu' | 'countdown' | 'racing' | 'finished'>('menu');
  const [isMuted, setIsMuted] = useState(false);
  const [selectedTrack, setSelectedTrack] = useState<TrackConfig>(TRACKS[0]);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [playerColor, setPlayerColor] = useState('#00e5ff');
  const [playerAccent, setPlayerAccent] = useState('#bf5af2');

  // Dynamic tracks array loaded from Express
  const [tracksList, setTracksList] = useState<TrackConfig[]>(TRACKS);

  // Authentication & online user details state
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [userLevel, setUserLevel] = useState<number>(1);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  
  // Game metrics for HUD
  const [hudSpeed, setHudSpeed] = useState(0);
  const [hudLap, setHudLap] = useState(1);
  const [hudTimer, setHudTimer] = useState(0);
  const [hudNitro, setHudNitro] = useState(0);
  const [hudPosition, setHudPosition] = useState<'1st' | '2nd'>('2nd');
  const [isPaused, setIsPaused] = useState(false);
  const [countdownNum, setCountdownNum] = useState<number | string>(3);
  const [driftPoints, setDriftPoints] = useState(0);

  // Leaderboard statistics persisted locally
  const [highScores, setHighScores] = useState<LeaderboardEntry[]>([]);
  const [finalPlayerTime, setFinalPlayerTime] = useState<number | undefined>(undefined);
  const [finalOpponentTime, setFinalOpponentTime] = useState<number | undefined>(undefined);

  // Canvas and Engine Refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameLoopRef = useRef<number | null>(null);

  // Keyboard control tracking states
  const controlsRef = useRef({
    accelerate: false,
    reverse: false,
    left: false,
    right: false,
    nitro: false
  });

  // Track scenery cache to keep static layouts stable during runtime
  const sceneryCacheRef = useRef<SceneryObject[]>([]);
  const boostPadsRef = useRef<{ x: number; y: number; radius: number; active: boolean }[]>([]);

  // Physics entity states managed within refs for frame-rate-independent loops
  const playerCarRef = useRef<Car>({
    id: 'player',
    name: 'Player 1',
    color: '#00e5ff',
    accentColor: '#bf5af2',
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    velocityX: 0,
    velocityY: 0,
    angularVelocity: 0,
    steersLeft: false,
    steersRight: false,
    accelerates: false,
    reverses: false,
    isDrifting: false,
    isUsingNitro: false,
    nitroGauge: 0,
    lap: 1,
    currentWaypointIndex: 0,
    raceFinished: false,
    score: 0,
    maxSpeed: 12.0,
    accelRate: 0.16,
    decelRate: 0.08,
    turnSpeed: 0.065,
    driftFactor: 0.94,
  });

  const opponentCarRef = useRef<Car>({
    id: 'opponent',
    name: 'AI Rival',
    color: '#ffcc00',
    accentColor: '#ff9500',
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    velocityX: 0,
    velocityY: 0,
    angularVelocity: 0,
    steersLeft: false,
    steersRight: false,
    accelerates: false,
    reverses: false,
    isDrifting: false,
    isUsingNitro: false,
    nitroGauge: 30,
    lap: 1,
    currentWaypointIndex: 0,
    raceFinished: false,
    score: 0,
    maxSpeed: 10.8, // Configured based on difficulty later
    accelRate: 0.13,
    decelRate: 0.08,
    turnSpeed: 0.058,
    driftFactor: 0.95,
  });

  // Sound, camera & graphics assets accumulated over time
  const skidMarksRef = useRef<SkidMark[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const nextParticleIdRef = useRef(0);
  
  // Timer metadata
  const raceStartTimeRef = useRef<number>(0);
  const totalElapsedTimeRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);
  const pauseTimeSumRef = useRef<number>(0);
  const pauseStartRef = useRef<number>(0);

  // 1. Fetch Dynamic Tracks on boot
  useEffect(() => {
    apiService.getTracks()
      .then(data => {
        if (data && data.length > 0) {
          setTracksList(data);
          setSelectedTrack(data[0]);
        }
      })
      .catch(err => {
        console.warn("Express server offline, falling back to local static circuits configuration:", err.message);
      });
  }, []);

  // 2. Perform Auto-Login token verification check on startup
  useEffect(() => {
    const token = localStorage.getItem('neon_racer_jwt');
    if (token) {
      apiService.getProfile()
        .then(profile => {
          setCurrentUser(profile.username);
          setUserLevel(profile.level);
          if (profile.vehicle_color && profile.vehicle_accent) {
            setPlayerColor(profile.vehicle_color);
            setPlayerAccent(profile.vehicle_accent);
          }
        })
        .catch(err => {
          console.warn("Cached session expired or server is offline, continuing as guest racer.");
          localStorage.removeItem('neon_racer_jwt');
        });
    }
  }, []);

  // 3. Fetch Leaderboard entries from server (falling back to localStorage if offline)
  useEffect(() => {
    let active = true;
    apiService.getLeaderboard(selectedTrack.id, difficulty)
      .then(scores => {
        if (active) {
          setHighScores(scores);
        }
      })
      .catch(err => {
        console.warn("Could not retrieve online rankings, checking local cache:", err.message);
        if (active) {
          const rawScores = localStorage.getItem('neon_racer_highscores');
          if (rawScores) {
            try {
              setHighScores(JSON.parse(rawScores));
            } catch (e) {
              console.error('Failed reading high scores', e);
            }
          } else {
            const defaultScores: LeaderboardEntry[] = [
              { trackId: 'city_night', playerName: 'TOKYO_DRIFT_KING', time: 76400, date: '2026-05-18', difficulty: 'hard' },
              { trackId: 'city_night', playerName: 'CYBER_RACER', time: 82100, date: '2026-05-20', difficulty: 'medium' },
              { trackId: 'desert_canyon', playerName: 'SAND_STORM_99', time: 87500, date: '2026-05-19', difficulty: 'hard' },
              { trackId: 'forest_drift', playerName: 'GREEN_MOSS_WIZ', time: 94800, date: '2026-05-21', difficulty: 'hard' },
            ];
            localStorage.setItem('neon_racer_highscores', JSON.stringify(defaultScores));
            setHighScores(defaultScores);
          }
        }
      });
    return () => { active = false; };
  }, [selectedTrack.id, difficulty]);

  // Listeners for controlling racing buttons
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') controlsRef.current.accelerate = true;
      if (key === 'arrowdown' || key === 's') controlsRef.current.reverse = true;
      if (key === 'arrowleft' || key === 'a') controlsRef.current.left = true;
      if (key === 'arrowright' || key === 'd') controlsRef.current.right = true;
      if (key === ' ' || key === 'spacebar') {
        controlsRef.current.nitro = true;
        e.preventDefault(); // Stop space window jumping
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') controlsRef.current.accelerate = false;
      if (key === 'arrowdown' || key === 's') controlsRef.current.reverse = false;
      if (key === 'arrowleft' || key === 'a') controlsRef.current.left = false;
      if (key === 'arrowright' || key === 'd') controlsRef.current.right = false;
      if (key === ' ' || key === 'spacebar') controlsRef.current.nitro = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Handle Audio Context resume/setup on human click
  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    soundEngine.setMute(nextMute);
  };

  // Helper: Trigger procedural particle burst
  const spawnParticleBurst = (
    x: number,
    y: number,
    color: string,
    count: number,
    type: Particle['type'],
    strength = 3
  ) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * strength + 0.5;
      particlesRef.current.push({
        id: nextParticleIdRef.current++,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        alpha: 1.0,
        size: Math.random() * 3.5 + 1.5,
        life: 0,
        maxLife: Math.random() * 25 + 15,
        type
      });
    }
  };

  // Helper check if car is on road center and how far off-road it is
  const getCarOffRoadFactor = (x: number, y: number, track: TrackConfig): { distance: number; offRoad: boolean } => {
    const densePath = getInterpolatedTrackPoints(track.waypoints, 12);
    let minDistSq = Infinity;
    
    // Quick search for closest centerline waypoint
    for (const pt of densePath) {
      const dx = pt.x - x;
      const dy = pt.y - y;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDistSq) {
        minDistSq = distSq;
      }
    }

    const currentDistance = Math.sqrt(minDistSq);
    const halfWidth = track.width /  2;
    // Factor is off-road once it crosses the curved asphalt boundary
    return {
      distance: currentDistance,
      offRoad: currentDistance > halfWidth
    };
  };

  // Start a new session
  const handleStartGame = (config: {
    track: TrackConfig;
    difficulty: 'easy' | 'medium' | 'hard';
    playerColor: string;
    playerAccent: string;
  }) => {
    // Sound engine bootstrap
    soundEngine.init();
    soundEngine.setMute(isMuted);

    setSelectedTrack(config.track);
    setDifficulty(config.difficulty);
    setPlayerColor(config.playerColor);
    setPlayerAccent(config.playerAccent);

    // Persist vehicle customizations to server database if logged in
    if (currentUser) {
      apiService.saveCosmetics(config.playerColor, config.playerAccent)
        .catch(err => console.warn("Failed to persist customized vehicle cosmetics to server:", err.message));
    }

    // Dynamic scale bot stats
    let aiMaxSpeed = 10.2;
    let aiAccel = 0.12;
    if (config.difficulty === 'easy') {
      aiMaxSpeed = 9.0;
      aiAccel = 0.09;
    } else if (config.difficulty === 'hard') {
      aiMaxSpeed = 11.5;
      aiAccel = 0.16;
    }

    // Initialize car configurations at starting line
    // Find initial angle from waypoint 0 to waypoint 1
    const w0 = config.track.waypoints[0];
    const w1 = config.track.waypoints[1];
    const startAngle = Math.atan2(w1.y - w0.y, w1.x - w0.x);

    // Perpendicular vector for side-by-side positioning
    const perpAngle = startAngle + Math.PI / 2;
    const offset = 28;

    playerCarRef.current = {
      id: 'player',
      name: 'Player 1',
      color: config.playerColor,
      accentColor: config.playerAccent,
      x: w0.x + Math.cos(perpAngle) * offset,
      y: w0.y + Math.sin(perpAngle) * offset,
      angle: startAngle,
      speed: 0,
      velocityX: 0,
      velocityY: 0,
      angularVelocity: 0,
      steersLeft: false,
      steersRight: false,
      accelerates: false,
      reverses: false,
      isDrifting: false,
      isUsingNitro: false,
      nitroGauge: 0,
      lap: 1,
      currentWaypointIndex: 1,
      raceFinished: false,
      score: 0,
      maxSpeed: 12.0,
      accelRate: 0.16,
      decelRate: 0.09,
      turnSpeed: 0.065,
      driftFactor: 0.94,
    };

    opponentCarRef.current = {
      id: 'opponent',
      name: 'CPU Rival',
      color: '#ffcc00',
      accentColor: '#ff9500',
      x: w0.x - Math.cos(perpAngle) * offset,
      y: w0.y - Math.sin(perpAngle) * offset,
      angle: startAngle,
      speed: 0,
      velocityX: 0,
      velocityY: 0,
      angularVelocity: 0,
      steersLeft: false,
      steersRight: false,
      accelerates: false,
      reverses: false,
      isDrifting: false,
      isUsingNitro: false,
      nitroGauge: 25,
      lap: 1,
      currentWaypointIndex: 1,
      raceFinished: false,
      score: 0,
      maxSpeed: aiMaxSpeed,
      accelRate: aiAccel,
      decelRate: 0.08,
      turnSpeed: 0.058,
      driftFactor: 0.95,
    };

    // Resets gameplay caches
    skidMarksRef.current = [];
    particlesRef.current = [];
    sceneryCacheRef.current = generateScenery(config.track);
    boostPadsRef.current = generateBoostPads(config.track);

    setIsPaused(false);
    setGameState('countdown');
    setCountdownNum(3);
    setDriftPoints(0);
    setFinalPlayerTime(undefined);
    setFinalOpponentTime(undefined);

    // Audio cue sequences
    soundEngine.stopMusic();
    soundEngine.playCountdownBeep(false);

    // Trigger sequential counting overlays
    let i = 2;
    const interval = setInterval(() => {
      if (i > 0) {
        setCountdownNum(i);
        soundEngine.playCountdownBeep(false);
        i--;
      } else if (i === 0) {
        setCountdownNum('GO!');
        soundEngine.playCountdownBeep(true);
        // Begin race timing
        raceStartTimeRef.current = Date.now();
        pauseTimeSumRef.current = 0;
        lastFrameTimeRef.current = Date.now();
        setGameState('racing');
        soundEngine.startMusic(config.track.id);
        i--;
      } else {
        clearInterval(interval);
      }
    }, 1000);
  };

  // Safe Add High Score to Express backend database or localStorage
  const handleAddHighScore = async (playerName: string, time: number) => {
    const isVictory = finalOpponentTime ? time < finalOpponentTime : true;
    const maxSpeed = playerCarRef.current.speed > 0 ? playerCarRef.current.speed : 12.0;

    const newEntry: LeaderboardEntry = {
      trackId: selectedTrack.id,
      playerName: playerName || 'RACER',
      time,
      date: new Date().toISOString().split('T')[0],
      difficulty,
    };

    if (currentUser) {
      try {
        const result = await apiService.submitRecord(selectedTrack.id, {
          difficulty,
          lapTimeMs: time,
          driftPoints: driftPoints,
          maxSpeed: maxSpeed,
          isVictory,
        });

        // Sync fresh profile stats (level & XP)
        const profile = await apiService.getProfile();
        setUserLevel(profile.level);
        if (profile.vehicle_color && profile.vehicle_accent) {
          setPlayerColor(profile.vehicle_color);
          setPlayerAccent(profile.vehicle_accent);
        }

        // Sync leaderboard high scores
        setHighScores(result.leaderboard);
      } catch (err: any) {
        console.warn("API score submission failed, saving to local storage fallback:", err.message);
        const nextScores = [...highScores, newEntry].sort((a, b) => a.time - b.time);
        setHighScores(nextScores);
        localStorage.setItem('neon_racer_highscores', JSON.stringify(nextScores));
      }
    } else {
      const nextScores = [...highScores, newEntry].sort((a, b) => a.time - b.time);
      setHighScores(nextScores);
      localStorage.setItem('neon_racer_highscores', JSON.stringify(nextScores));
    }
  };

  // Toggle pause controls safely stopping/resuming synthesizers
  const handlePauseToggle = () => {
    if (gameState !== 'racing') return;

    if (!isPaused) {
      pauseStartRef.current = Date.now();
      setIsPaused(true);
      soundEngine.stopMusic();
    } else {
      pauseTimeSumRef.current += Date.now() - pauseStartRef.current;
      setIsPaused(false);
      lastFrameTimeRef.current = Date.now();
      soundEngine.startMusic(selectedTrack.id);
    }
  };

  // Main Canvas Real-time Animation Frame Hook
  useEffect(() => {
    if (gameState !== 'racing' && gameState !== 'finished' && gameState !== 'countdown') return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let localDriftAccumulator = 0;

    const gameLoop = () => {
      if (isPaused) {
        gameLoopRef.current = requestAnimationFrame(gameLoop);
        return;
      }

      const now = Date.now();
      // compute delta time for ultra-smooth rendering consistency
      const dt = Math.min(0.032, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      if (gameState === 'racing') {
        totalElapsedTimeRef.current = now - raceStartTimeRef.current - pauseTimeSumRef.current;
        setHudTimer(totalElapsedTimeRef.current);
      }

      // --- 1. HUMAN PLAYER CONTROLS & PHYSICS ENGINE ---
      const player = playerCarRef.current;
      const keys = controlsRef.current;

      // Map control intent
      player.accelerates = keys.accelerate;
      player.reverses = keys.reverse;
      player.steersLeft = keys.left;
      player.steersRight = keys.right;

      // Handle Nitro Trigger limits
      if (keys.nitro && player.nitroGauge >= 15 && !player.isUsingNitro) {
        player.isUsingNitro = true;
        soundEngine.playBoostSwoosh();
      }
      if (!keys.nitro || player.nitroGauge <= 0) {
        player.isUsingNitro = false;
      }

      // Determine track limits & friction multipliers
      const playerFactor = getCarOffRoadFactor(player.x, player.y, selectedTrack);
      const isPlayerOffRoad = playerFactor.offRoad;

      // Car Physics Parameter modifications matching Off-Road penalties
      let activeMaxSpeed = player.isUsingNitro ? player.maxSpeed * 1.45 : player.maxSpeed;
      if (isPlayerOffRoad) {
        activeMaxSpeed = player.maxSpeed * 0.45; // Slower crawling
      }

      // Accelerations
      if (player.accelerates && !player.raceFinished) {
        player.speed += player.isUsingNitro ? player.accelRate * 1.9 : player.accelRate;
      } else if (player.reverses && !player.raceFinished) {
        player.speed -= player.decelRate * 1.5;
      } else {
        // Coasting deceleration
        player.speed *= FRICTION;
      }

      // Bound speed limits
      if (player.speed > activeMaxSpeed) player.speed -= 0.12;
      if (player.speed < -player.maxSpeed * 0.3) player.speed = -player.maxSpeed * 0.3;

      // Compute Steering Rotation Mechanics
      const forwardMoveDir = player.speed >= 0 ? 1 : -1;
      const activeTurnSpeed = player.turnSpeed * (Math.min(player.speed, 3.5) / 3.5) * forwardMoveDir;

      if (player.steersLeft && !player.raceFinished) {
        player.angularVelocity -= activeTurnSpeed;
      } else if (player.steersRight && !player.raceFinished) {
        player.angularVelocity += activeTurnSpeed;
      }

      // Integrate angular velocities
      player.angle += player.angularVelocity;
      player.angularVelocity *= TURN_DECAY;

      // Real 2D Drifting/Slide Formula!
      // Convert angular rates to directional vectors with lateral slip factors.
      const rawTargetX = Math.cos(player.angle) * player.speed;
      const rawTargetY = Math.sin(player.angle) * player.speed;

      // Interpolate real velocities using slip multiplier
      const currentSlip = isPlayerOffRoad ? 0.35 : (keys.left || keys.right ? player.driftFactor : 0.98);
      player.velocityX = player.velocityX * currentSlip + rawTargetX * (1 - currentSlip);
      player.velocityY = player.velocityY * currentSlip + rawTargetY * (1 - currentSlip);

      // Slide Drift angle metric
      const velocityAngle = Math.atan2(player.velocityY, player.velocityX);
      const angleDifference = Math.abs(velocityAngle - player.angle);
      const calculatedSlip = Math.sin(angleDifference) * Math.abs(player.speed);
      
      player.isDrifting = Math.abs(player.speed) > 3.0 && calculatedSlip > 1.25 && !isPlayerOffRoad;

      // Update position coordinates
      if (!player.raceFinished) {
        player.x += player.velocityX;
        player.y += player.velocityY;
      }

      // Speedometer feedback
      setHudSpeed(player.speed);

      // --- DRIFT SMOKE & NITROS ACCUMULATION GRAPHICS ---
      if (player.isDrifting) {
        // Accumulate nitros when drifting nicely!
        player.nitroGauge = Math.min(100, player.nitroGauge + dt * 15);
        setHudNitro(player.nitroGauge);

        localDriftAccumulator += Math.floor(calculatedSlip * 1.5);
        setDriftPoints(localDriftAccumulator);

        // Procedural white tire screech marks
        const wheelOffsetL_x = player.x + Math.cos(player.angle + Math.PI / 2) * 12;
        const wheelOffsetL_y = player.y + Math.sin(player.angle + Math.PI / 2) * 12;
        const wheelOffsetR_x = player.x - Math.cos(player.angle + Math.PI / 2) * 12;
        const wheelOffsetR_y = player.y - Math.sin(player.angle + Math.PI / 2) * 12;

        skidMarksRef.current.push({
          x1: wheelOffsetL_x - player.velocityX,
          y1: wheelOffsetL_y - player.velocityY,
          x2: wheelOffsetL_x,
          y2: wheelOffsetL_y,
          alpha: 0.65,
          time: now
        });
        skidMarksRef.current.push({
          x1: wheelOffsetR_x - player.velocityX,
          y1: wheelOffsetR_y - player.velocityY,
          x2: wheelOffsetR_x,
          y2: wheelOffsetR_y,
          alpha: 0.65,
          time: now
        });

        // Add grey-tint particles for perfect high fidelity smoke drifts!
        spawnParticleBurst(player.x, player.y, 'rgba(230,230,240,0.3)', 2, 'smoke', 1.5);
      } else {
        if (localDriftAccumulator > 0) {
          // Score added!
          localDriftAccumulator = 0;
          setTimeout(() => setDriftPoints(0), 1200);
        }
      }

      // Decrement Nitro over active use
      if (player.isUsingNitro) {
        player.nitroGauge = Math.max(0, player.nitroGauge - dt * 40);
        setHudNitro(player.nitroGauge);
        // Neon particles trailing behind tail pipe
        const exhaustX = player.x - Math.cos(player.angle) * 22;
        const exhaustY = player.y - Math.sin(player.angle) * 22;
        spawnParticleBurst(exhaustX, exhaustY, player.accentColor, 3, 'neon_glow', 4.5);
      }

      // Off-road particle kick-off details (dust/sand/leaves)
      if (isPlayerOffRoad && Math.abs(player.speed) > 1.2) {
        const leafColor = selectedTrack.theme === 'forest' ? '#1e3a1e' : selectedTrack.theme === 'desert' ? '#c29b6e' : '#22223b';
        const pType = selectedTrack.theme === 'forest' ? 'leaf' : selectedTrack.theme === 'desert' ? 'dust' : 'smoke';
        spawnParticleBurst(player.x, player.y, leafColor, 1, pType, 2.0);
      }


      // --- 2. COMPETITIVE PATHFINDING AI RIVAL RENDER ---
      const bot = opponentCarRef.current;
      const botFactor = getCarOffRoadFactor(bot.x, bot.y, selectedTrack);
      const isBotOffRoad = botFactor.offRoad;

      // AI targets track waypoints in order
      const targetWaypoint = selectedTrack.waypoints[bot.currentWaypointIndex];
      const dxToWaypoint = targetWaypoint.x - bot.x;
      const dyToWaypoint = targetWaypoint.y - bot.y;
      const distToWaypoint = Math.sqrt(dxToWaypoint * dxToWaypoint + dyToWaypoint * dyToWaypoint);

      // Once close enough to current target waypoint, select next
      if (distToWaypoint < 180) {
        bot.currentWaypointIndex = (bot.currentWaypointIndex + 1) % selectedTrack.waypoints.length;
      }

      // Target steer angle
      const targetAngle = Math.atan2(dyToWaypoint, dxToWaypoint);
      
      // Calculate angular error
      let angleError = targetAngle - bot.angle;
      // Normalizing error within -PI to PI
      while (angleError < -Math.PI) angleError += Math.PI * 2;
      while (angleError > Math.PI) angleError -= Math.PI * 2;

      // Apply steering intent
      const isCorneringHard = Math.abs(angleError) > 0.45;
      
      if (angleError < -0.05) {
        bot.angularVelocity -= bot.turnSpeed * 0.95;
      } else if (angleError > 0.05) {
        bot.angularVelocity += bot.turnSpeed * 0.95;
      }

      bot.angle += bot.angularVelocity;
      bot.angularVelocity *= TURN_DECAY;

      // Bot speed variation and acceleration logic
      let botTargetSpeed = isBotOffRoad ? bot.maxSpeed * 0.5 : bot.maxSpeed;
      if (isCorneringHard) {
        botTargetSpeed *= 0.72; // Slow down logic on steep hairpin turns to avoid spinning off
      }

      // Randomly deploy Nitro on straight segments for fierce competitiveness
      if (Math.abs(angleError) < 0.1 && distToWaypoint > 380 && bot.nitroGauge >= 100 && !bot.isUsingNitro && !bot.raceFinished) {
        bot.isUsingNitro = true;
        bot.nitroGauge = 100; // Reset
      }

      if (bot.isUsingNitro) {
        botTargetSpeed = bot.maxSpeed * 1.35;
        bot.nitroGauge -= dt * 45;
        if (bot.nitroGauge <= 0) {
          bot.isUsingNitro = false;
          bot.nitroGauge = 0;
        }
        // Exhaust flash particles
        const exhaustX = bot.x - Math.cos(bot.angle) * 22;
        const exhaustY = bot.y - Math.sin(bot.angle) * 22;
        spawnParticleBurst(exhaustX, exhaustY, bot.accentColor, 1, 'neon_glow', 3);
      } else {
        // regenerate nitro slowly
        bot.nitroGauge = Math.min(100, bot.nitroGauge + dt * 6);
      }

      // Steer-dependant propulsion
      if (bot.speed < botTargetSpeed && !bot.raceFinished) {
        bot.speed += bot.accelRate;
      } else {
        bot.speed *= FRICTION;
      }

      const botTargetX = Math.cos(bot.angle) * bot.speed;
      const botTargetY = Math.sin(bot.angle) * bot.speed;
      const botSlip = isBotOffRoad ? 0.35 : (isCorneringHard ? bot.driftFactor : 0.98);
      bot.velocityX = bot.velocityX * botSlip + botTargetX * (1 - botSlip);
      bot.velocityY = bot.velocityY * botSlip + botTargetY * (1 - botSlip);

      if (!bot.raceFinished) {
        bot.x += bot.velocityX;
        bot.y += bot.velocityY;
      }


      // --- 3. HARD COLLISION DETECTION (CAR-TO-CAR & CAR-TO-WALL) ---
      
      // A: Car to Car solid box collisions
      const spaceDx = player.x - bot.x;
      const spaceDy = player.y - bot.y;
      const spaceDist = Math.sqrt(spaceDx * spaceDx + spaceDy * spaceDy);
      const minSpacing = 32; // Overlap boundary radius

      if (spaceDist < minSpacing) {
        // Trigger realistic kinetic pushback vector
        const overlapStrength = minSpacing - spaceDist;
        const pushX = (spaceDx / spaceDist) * overlapStrength * 0.55;
        const pushY = (spaceDy / spaceDist) * overlapStrength * 0.55;

        // Reposition physical locations
        if (!player.raceFinished) {
          player.x += pushX;
          player.y += pushY;
        }
        if (!bot.raceFinished) {
          bot.x -= pushX;
          bot.y -= pushY;
        }

        // Swap velocity momentum
        const tempVx = player.velocityX;
        const tempVy = player.velocityY;
        player.velocityX = bot.velocityX * 0.75;
        player.velocityY = bot.velocityY * 0.75;
        bot.velocityX = tempVx * 0.75;
        bot.velocityY = tempVy * 0.75;

        // Shed speeds slightly
        player.speed *= 0.5;
        bot.speed *= 0.5;

        // Spark explosion graphics + crunch beep sounds
        const impactAvgX = (player.x + bot.x) / 2;
        const impactAvgY = (player.y + bot.y) / 2;
        spawnParticleBurst(impactAvgX, impactAvgY, '#ffffff', 8, 'spark', 5.0);
        spawnParticleBurst(impactAvgX, impactAvgY, '#ffe600', 6, 'neon_glow', 4.0);
        soundEngine.playCollisionSound(0.9);
      }

      // B: Hard Outer Walls Barrier bounce
      const maxDistanceAllowed = selectedTrack.width / 2 + 15;
      if (playerFactor.distance > maxDistanceAllowed) {
        // Push the player back forcefully
        const prevDist = playerFactor.distance;
        // Direction to track centerline can be inferred by searching closest waypoint
        // Find closest point on path
        const wIdx = player.currentWaypointIndex;
        const prevWIdx = wIdx === 0 ? selectedTrack.waypoints.length - 1 : wIdx - 1;
        const pLineStart = selectedTrack.waypoints[prevWIdx];
        const pLineEnd = selectedTrack.waypoints[wIdx];
        
        // Push back towards average track line
        const pushAngle = Math.atan2((pLineStart.y + pLineEnd.y)/2 - player.y, (pLineStart.x + pLineEnd.x)/2 - player.x);
        player.x += Math.cos(pushAngle) * 12;
        player.y += Math.sin(pushAngle) * 12;

        player.speed = -player.speed * 0.35; // bounce reverse
        player.velocityX = -player.velocityX * 0.4;
        player.velocityY = -player.velocityY * 0.4;
        
        spawnParticleBurst(player.x, player.y, '#ff3b30', 10, 'spark', 4.0);
        soundEngine.playCollisionSound(0.65);
      }

      if (botFactor.distance > maxDistanceAllowed) {
        const nextWaypoint = selectedTrack.waypoints[bot.currentWaypointIndex];
        const pushAngle = Math.atan2(nextWaypoint.y - bot.y, nextWaypoint.x - bot.x);
        bot.x += Math.cos(pushAngle) * 12;
        bot.y += Math.sin(pushAngle) * 12;
        bot.speed = bot.speed * 0.4;
      }


      // --- 4. CHECKPOINTS, LAPS & FINISH WIN TRIGGERS ---
      
      // Determine lap advance via waypoint index progression (waypoint index 0 represents starting/finish line)
      // Check current progress of waypoints
      const checkW0 = selectedTrack.waypoints[0];
      const checkDist = Math.sqrt((player.x - checkW0.x)**2 + (player.y - checkW0.y)**2);

      // Simple proximity waypoint increment tracking for both cars
      const playerTargetW = selectedTrack.waypoints[player.currentWaypointIndex];
      const pDistW = Math.sqrt((player.x - playerTargetW.x)**2 + (player.y - playerTargetW.y)**2);
      
      const botTargetW = selectedTrack.waypoints[bot.currentWaypointIndex];
      const bDistW = Math.sqrt((bot.x - botTargetW.x)**2 + (bot.y - botTargetW.y)**2);

      // Distance checking to waypoint to rotate checks
      if (pDistW < 180) {
        const totalWps = selectedTrack.waypoints.length;
        const nextIdx = (player.currentWaypointIndex + 1) % totalWps;
        
        // LAP COMPLETION TRIGGER ON WAYPOINT WRAPAROUND
        if (player.currentWaypointIndex === 0 && nextIdx === 1) {
          // Verify they completed the track sequence
          if (player.lap < selectedTrack.laps) {
            player.lap++;
            setHudLap(player.lap);
            soundEngine.playCrowdCheer(0.18);
            // Spawn congratulations visual sparkles
            spawnParticleBurst(player.x, player.y, '#30d158', 15, 'neon_glow', 4.5);
          } else if (!player.raceFinished) {
            // Player cross finish line!
            player.raceFinished = true;
            player.finishTime = totalElapsedTimeRef.current;
            setFinalPlayerTime(totalElapsedTimeRef.current);
            soundEngine.playCrowdCheer(0.4);
            // Check if BOTH are done
            if (bot.raceFinished) {
              setGameState('finished');
            }
          }
        }
        player.currentWaypointIndex = nextIdx;
      }

      if (bDistW < 185) {
        const totalWps = selectedTrack.waypoints.length;
        const nextIdx = (bot.currentWaypointIndex + 1) % totalWps;

        if (bot.currentWaypointIndex === 0 && nextIdx === 1) {
          if (bot.lap < selectedTrack.laps) {
            bot.lap++;
          } else if (!bot.raceFinished) {
            bot.raceFinished = true;
            bot.finishTime = totalElapsedTimeRef.current;
            setFinalOpponentTime(totalElapsedTimeRef.current);
            if (player.raceFinished) {
              setGameState('finished');
            }
          }
        }
        bot.currentWaypointIndex = nextIdx;
      }

      // Finish state check fallback
      if (player.raceFinished && bot.raceFinished && gameState === 'racing') {
        setGameState('finished');
      }

      // Determine who is in 1st vs 2nd
      const computeStanding = () => {
        if (player.lap !== bot.lap) {
          return player.lap > bot.lap ? '1st' : '2nd';
        }
        // If same lap, check waypoint progress index
        if (player.currentWaypointIndex !== bot.currentWaypointIndex) {
          // Note: waypoints wrap so index 0 is start/finish, higher waypoint means more track eaten
          return player.currentWaypointIndex > bot.currentWaypointIndex ? '1st' : '2nd';
        }
        // If same waypoint, check distance remaining to target
        return pDistW < bDistW ? '1st' : '2nd';
      };
      setHudPosition(computeStanding());


      // --- 5. BOOST PADS TOUCH CHECK ---
      
      for (const pad of boostPadsRef.current) {
        if (pad.active) {
          // Play car boost trigger overlap
          const pDx = player.x - pad.x;
          const pDy = player.y - pad.y;
          if (Math.sqrt(pDx*pDx + pDy*pDy) < pad.radius + 15) {
            player.nitroGauge = 100; // recharge
            player.isUsingNitro = true;
            soundEngine.playBoostSwoosh();
            spawnParticleBurst(pad.x, pad.y, '#00ffff', 20, 'neon_glow', 6.0);
            
            // disable pad temporarily
            pad.active = false;
            setTimeout(() => { pad.active = true; }, 7000);
          }

          // Bot boost trigger overlap
          const bDx = bot.x - pad.x;
          const bDy = bot.y - pad.y;
          if (Math.sqrt(bDx*bDx + bDy*bDy) < pad.radius + 15) {
            bot.nitroGauge = 100;
            bot.isUsingNitro = true;
            spawnParticleBurst(pad.x, pad.y, '#ffcc00', 12, 'neon_glow', 5.0);
            
            pad.active = false;
            setTimeout(() => { pad.active = true; }, 7000);
          }
        }
      }


      // --- 6. LIVE SOUND ENGINE TELEMETRY UPDATES ---
      soundEngine.updatePlayerEngine(Math.abs(player.speed) / player.maxSpeed);
      soundEngine.updateOpponentEngine(Math.abs(bot.speed) / bot.maxSpeed);
      soundEngine.updateDriftVolume(player.isDrifting, Math.abs(player.speed));


      // --- 7. CAMERA INTERPOLATED FOLLOW AND RENDERING ---
      
      // Auto resize canvas boundaries smoothly
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
      }

      // Clear layout drawing context
      ctx.fillStyle = selectedTrack.palette.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Apply road-grid style
      ctx.save();
      ctx.fillStyle = "rgba(0, 255, 255, 0.035)";
      
      // LERP Camera coordinate smoothly focused on human player
      const cameraX = player.x - canvas.width / 2;
      const cameraY = player.y - canvas.height / 2;

      ctx.translate(-cameraX, -cameraY);

      // A: Draw the Grid backing
      const gridSpacing = 60;
      const startX = Math.floor(cameraX / gridSpacing) * gridSpacing;
      const startY = Math.floor(cameraY / gridSpacing) * gridSpacing;
      
      ctx.strokeStyle = "rgba(255, 255, 255, 0.02)";
      ctx.lineWidth = 1;
      for (let x = startX - 300; x < startX + canvas.width + 300; x += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(x, cameraY - 100);
        ctx.lineTo(x, cameraY + canvas.height + 100);
        ctx.stroke();
      }
      for (let y = startY - 300; y < startY + canvas.height + 300; y += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(cameraX - 100, y);
        ctx.lineTo(cameraX + canvas.width + 100, y);
        ctx.stroke();
      }

      // B: Draw Skid Marks
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 4.5;
      for (const mark of skidMarksRef.current) {
        ctx.beginPath();
        ctx.moveTo(mark.x1, mark.y1);
        ctx.lineTo(mark.x2, mark.y2);
        ctx.stroke();
      }
      // Prune old skids to optimize CPU graphics over time
      if (skidMarksRef.current.length > 500) {
        skidMarksRef.current.shift();
      }

      // C: Draw Interactive Custom Checkpoints & Curves
      const densePath = getInterpolatedTrackPoints(selectedTrack.waypoints, 15);
      
      // DRAW OUTER ASPHALT CONTOUR
      ctx.beginPath();
      ctx.lineWidth = selectedTrack.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = selectedTrack.palette.roadColor;
      for (let i = 0; i <= densePath.length; i++) {
        const pt = densePath[i % densePath.length];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // DRAW DUAL NEON EDGE STRIPED CURBS
      ctx.beginPath();
      ctx.lineWidth = selectedTrack.width + 10;
      ctx.strokeStyle = selectedTrack.palette.curbColorA;
      // Curb A Pattern segmenting
      ctx.save();
      ctx.setLineDash([20, 20]);
      for (let i = 0; i <= densePath.length; i++) {
        const pt = densePath[i % densePath.length];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.lineWidth = selectedTrack.width + 10;
      ctx.strokeStyle = selectedTrack.palette.curbColorB;
      // Curb B Pattern segmenting opposite phase
      ctx.save();
      ctx.setLineDash([20, 20]);
      ctx.lineDashOffset = 20;
      for (let i = 0; i <= densePath.length; i++) {
        const pt = densePath[i % densePath.length];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();

      // Re-stroke internal asphalt to cleanly mask Curbs
      ctx.beginPath();
      ctx.lineWidth = selectedTrack.width - 4;
      ctx.strokeStyle = selectedTrack.palette.roadColor;
      for (let i = 0; i <= densePath.length; i++) {
        const pt = densePath[i % densePath.length];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // DRAW DASHED CENTER ROUTE DIVIDERS
      ctx.beginPath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.save();
      ctx.setLineDash([15, 15]);
      for (let i = 0; i <= densePath.length; i++) {
        const pt = densePath[i % densePath.length];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();

      // DRAW DETAILED CHECKERED START/FINISH LINE OVERLAY
      const s0 = selectedTrack.waypoints[0];
      const s1 = selectedTrack.waypoints[1];
      const sAngle = Math.atan2(s1.y - s0.y, s1.x - s0.x);
      
      ctx.save();
      ctx.translate(s0.x, s0.y);
      ctx.rotate(sAngle + Math.PI / 2); // perpendicular crossing
      
      const finishWidth = selectedTrack.width - 4;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-finishWidth/2, -8, finishWidth, 16);

      // Checkered pattern squares
      ctx.fillStyle = '#000000';
      const squareSize = 12;
      for (let xOffset = -finishWidth/2; xOffset < finishWidth/2; xOffset += squareSize * 2) {
        ctx.fillRect(xOffset, -8, squareSize, 8);
        ctx.fillRect(xOffset + squareSize, 0, squareSize, 8);
      }
      ctx.restore();


      // D: Draw ACTIVE Boost Pads Glowings
      for (const pad of boostPadsRef.current) {
        ctx.save();
        ctx.fillStyle = pad.active ? 'rgba(0, 245, 255, 0.18)' : 'rgba(50, 50, 50, 0.15)';
        ctx.strokeStyle = pad.active ? '#00f5ff' : '#444444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        // Inner core animation
        if (pad.active) {
          ctx.font = 'bold 12px monospace';
          ctx.fillStyle = '#00f5ff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('▲ BOOST ▲', pad.x, pad.y);
        }
        ctx.restore();
      }

      // E: Draw Static Scenery Obstacles and Objects
      for (const obj of sceneryCacheRef.current) {
        ctx.save();
        
        if (obj.type === 'building') {
          // Draw neat glass skyscraper 3D shadow blocks
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.fillRect(obj.x - obj.size/2 + 20, obj.y - obj.size/2 + 20, obj.size, obj.size);

          ctx.fillStyle = obj.color || '#1e1b4b';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          ctx.fillRect(obj.x - obj.size/2, obj.y - obj.size/2, obj.size, obj.size);
          ctx.strokeRect(obj.x - obj.size/2, obj.y - obj.size/2, obj.size, obj.size);

          // Glowing building windows grid!
          ctx.fillStyle = 'rgba(255, 255, 110, 0.72)';
          const colsCount = 4;
          const rowsCount = 4;
          const wWidth = obj.size / (colsCount * 2);
          const wHeight = obj.size / (rowsCount * 2);

          for (let c = 0; c < colsCount; c++) {
            for (let r = 0; r < rowsCount; r++) {
              if (Math.random() < 0.6) { // select windows random glow
                ctx.fillRect(
                  obj.x - obj.size/2 + wWidth * (c*2 + 0.5),
                  obj.y - obj.size/2 + wHeight * (r*2 + 0.5),
                  wWidth,
                  wHeight
                );
              }
            }
          }

        } else if (obj.type === 'neon_sign' || obj.type === 'billboard') {
          ctx.fillStyle = '#111122';
          ctx.strokeStyle = obj.color || '#ff00ff';
          ctx.lineWidth = 2;
          ctx.fillRect(obj.x - 20, obj.y - 12, 40, 24);
          ctx.strokeRect(obj.x - 20, obj.y - 12, 40, 24);
          
          ctx.fillStyle = obj.color || '#ff00ff';
          ctx.font = 'bold 8px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('NEON', obj.x, obj.y + 3);

        } else if (obj.type === 'pine_tree' || obj.type === 'pine_tree_small') {
          // Forest trees
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; // Shadow
          ctx.beginPath();
          ctx.arc(obj.x + 8, obj.y + 8, obj.size * 0.9, 0, Math.PI*2);
          ctx.fill();

          ctx.fillStyle = obj.color || '#0f5132';
          ctx.beginPath();
          ctx.arc(obj.x, obj.y, obj.size, 0, Math.PI*2);
          ctx.fill();

          // Inner highlight branches
          ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.beginPath();
          ctx.arc(obj.x - obj.size * 0.2, obj.y - obj.size * 0.2, obj.size * 0.65, 0, Math.PI*2);
          ctx.fill();

        } else if (obj.type === 'canyon_rock' || obj.type === 'canyon_rock_small') {
          // Canyon warm boulders
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.arc(obj.x + 10, obj.y + 10, obj.size * 0.85, 0, Math.PI*2);
          ctx.fill();

          ctx.fillStyle = obj.color || '#8c3a10';
          ctx.beginPath();
          ctx.arc(obj.x, obj.y, obj.size, 0, Math.PI*2);
          ctx.fill();

        } else if (obj.type === 'streetlight') {
          // Glow halo
          ctx.fillStyle = 'rgba(255, 221, 119, 0.08)';
          ctx.beginPath();
          ctx.arc(obj.x, obj.y, 45, 0, Math.PI*2);
          ctx.fill();

          ctx.fillStyle = '#ffdd77';
          ctx.beginPath();
          ctx.arc(obj.x, obj.y, 4, 0, Math.PI*2);
          ctx.fill();
        }

        ctx.restore();
      }

      // F: Draw Moving Particles
      for (const p of particlesRef.current) {
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI*2);
        ctx.fill();
        ctx.restore();

        // Update physics
        p.x += p.vx;
        p.y += p.vy;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
        p.life++;
      }
      // Prune dead particles
      particlesRef.current = particlesRef.current.filter(p => p.life < p.maxLife);


      // G: Render COMPETITOR AI CAR (Yellow)
      ctx.save();
      ctx.translate(bot.x, bot.y);
      ctx.rotate(bot.angle);

      // Car shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-12, -22, 24, 44);

      // Chassis block
      ctx.fillStyle = bot.color;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      
      // Draw stylized racing car contours
      ctx.beginPath();
      ctx.roundRect(-10, -20, 20, 40, [4, 4, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Windshield glass
      ctx.fillStyle = '#111122';
      ctx.fillRect(-7, -4, 14, 10);
      
      // Glowing neon light strips
      ctx.fillStyle = bot.accentColor;
      ctx.fillRect(-8, -19, 3, 4);
      ctx.fillRect(5, -19, 3, 4);

      // Exhaust boost flares back fires
      if (bot.isUsingNitro) {
        ctx.fillStyle = '#ff3c00';
        ctx.beginPath();
        ctx.moveTo(-4, 20);
        ctx.lineTo(0, 36);
        ctx.lineTo(4, 20);
        ctx.fill();
      } else {
        // Red taillights
        ctx.fillStyle = '#ff3b30';
        ctx.fillRect(-8, 18, 4, 2);
        ctx.fillRect(4, 18, 4, 2);
      }
      ctx.restore();


      // H: Render HUMAN PLAYER CAR (Red / Customizable)
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.angle);

      // Car shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-12 + 4, -22 + 4, 24, 44);

      // Custom neon-border glow overlay according to P1 custom style
      ctx.shadowColor = player.color;
      ctx.shadowBlur = player.isUsingNitro ? 20 : 10;

      // Chassis block
      ctx.fillStyle = player.color;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.8;

      ctx.beginPath();
      ctx.roundRect(-10, -20, 20, 40, [5, 5, 5, 5]);
      ctx.fill();
      ctx.stroke();

      // Clear Shadow effects
      ctx.shadowBlur = 0;

      // Windshield canopy
      ctx.fillStyle = '#0b0c14';
      ctx.fillRect(-7, -4, 14, 11);
      
      // Racing decals (central stripes)
      ctx.fillStyle = player.accentColor;
      ctx.fillRect(-2, -20, 4, 8);

      // High beams headlights
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 12;
      ctx.fillRect(-8, -20, 3.5, 3);
      ctx.fillRect(4.5, -20, 3.5, 3);
      ctx.shadowBlur = 0;

      // Rear boost flame
      if (player.isUsingNitro) {
        ctx.fillStyle = '#00f5ff';
        ctx.shadowColor = '#00f5ff';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.moveTo(-5, 20);
        ctx.lineTo(0, 38);
        ctx.lineTo(5, 20);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        // Taillights (glow red if reversing/braking)
        ctx.fillStyle = player.reverses ? '#ff0537' : '#aa1122';
        ctx.fillRect(-8, 18, 4, 3);
        ctx.fillRect(4, 18, 4, 3);
      }
      ctx.restore();

      ctx.restore(); // end translations

      // Schedule next draw frame
      gameLoopRef.current = requestAnimationFrame(gameLoop);
    };

    gameLoopRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, [gameState, selectedTrack, isPaused, difficulty]);

  // Handle responsive game restart
  const handleRestart = () => {
    handleStartGame({
      track: selectedTrack,
      difficulty,
      playerColor,
      playerAccent,
    });
  };

  const handleExit = () => {
    soundEngine.stopMusic();
    setGameState('menu');
  };

  // UI layout rendering based on current screens
  return (
    <div
      id="ai-studio-racer-root"
      className={`w-full bg-[#040510] text-[#f2f2f7] relative select-none ${
        gameState === 'menu'
          ? 'min-h-screen overflow-y-auto'
          : 'h-screen h-full overflow-hidden fixed inset-0 touch-none'
      }`}
    >
      
      {/* 1. Track Selection / Main Menu */}
      {gameState === 'menu' && (
        <TrackSelection
          onStartGame={handleStartGame}
          tracks={tracksList}
          highScores={highScores}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          currentUser={currentUser}
          userLevel={userLevel}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          onLogout={() => {
            localStorage.removeItem('neon_racer_jwt');
            setCurrentUser(null);
            setUserLevel(1);
            setPlayerColor('#00e5ff');
            setPlayerAccent('#bf5af2');
          }}
        />
      )}

      {/* 2. Interactive Canvas Layer (Render gameplay/track) */}
      {(gameState === 'racing' || gameState === 'countdown' || gameState === 'finished') && (
        <div id="canvas-gameplay-container" className="w-full h-full relative">
          
          {/* Main 2D Canvas */}
          <canvas
            ref={canvasRef}
            className="w-full h-full block cursor-crosshair"
          />

          {/* HUD Layer Overlay */}
          <GameHUD
            speed={hudSpeed}
            maxSpeed={playerCarRef.current.maxSpeed}
            lap={hudLap}
            totalLaps={selectedTrack.laps}
            timer={hudTimer}
            nitroGauge={hudNitro}
            isPaused={isPaused}
            onPauseToggle={handlePauseToggle}
            onRestart={handleRestart}
            onExit={handleExit}
            playerPos={hudPosition}
            driftPointsState={driftPoints}
            activeDifficulty={difficulty}
          />

          {/* On-screen controls for mobile/tablet responsive touch */}
          <OnscreenControls
            onControlChange={(control, active) => {
              if (control === 'left') controlsRef.current.left = active;
              if (control === 'right') controlsRef.current.right = active;
              if (control === 'accelerate') controlsRef.current.accelerate = active;
              if (control === 'reverse') controlsRef.current.reverse = active;
              if (control === 'nitro') controlsRef.current.nitro = active;
            }}
            nitroGauge={hudNitro}
          />

          {/* Countdown Cinematic Overlay */}
          {gameState === 'countdown' && (
            <div className="absolute inset-0 bg-black/45 backdrop-blur-sm flex items-center justify-center z-50 pointer-events-none">
              <div className="text-center">
                <span className="text-sm font-mono tracking-widest text-cyan-400 block uppercase font-bold mb-2">
                  Prepare Engines
                </span>
                <span className="text-[120px] md:text-[180px] font-black italic text-white drop-shadow-[0_0_40px_rgba(6,182,212,0.8)] animate-ping select-none">
                  {countdownNum}
                </span>
              </div>
            </div>
          )}

          {/* Leaderboard Outcome Match overlay */}
          {gameState === 'finished' && (
            <Leaderboard
              track={selectedTrack}
              difficulty={difficulty}
              playerTime={finalPlayerTime}
              opponentTime={finalOpponentTime}
              highScores={highScores}
              onAddScore={handleAddHighScore}
              onRestart={handleRestart}
              onExit={handleExit}
            />
          )}

          {/* Track selection tiny vertical label tag (matches template mode indicator) */}
          <div className="absolute top-1/2 left-4 -translate-y-1/2 pointer-events-none hidden sm:block">
            <div className="text-[10px] vertical-rl rotate-180 text-cyan-400 uppercase tracking-[0.5em] font-mono font-bold py-4 border-y border-cyan-400/40 select-none">
              {selectedTrack.name}
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal Overlay */}
      {isAuthModalOpen && (
        <AuthModal
          onClose={() => setIsAuthModalOpen(false)}
          onAuthSuccess={async (username) => {
            setCurrentUser(username);
            try {
              const profile = await apiService.getProfile();
              setUserLevel(profile.level);
              if (profile.vehicle_color && profile.vehicle_accent) {
                setPlayerColor(profile.vehicle_color);
                setPlayerAccent(profile.vehicle_accent);
              }
            } catch (err) {
              console.error("Failed to load authenticated profile details:", err);
            }
          }}
        />
      )}
    </div>
  );
}
