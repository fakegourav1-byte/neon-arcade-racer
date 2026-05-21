import { TrackConfig, Point, BoostPad, Obstacle } from './types';

// Helper to interpolate points for smoother track curves and AI pathfinding
export function getInterpolatedTrackPoints(waypoints: Point[], segmentsPerLink = 15): Point[] {
  const points: Point[] = [];
  if (waypoints.length === 0) return points;

  // We loop to make the track continuous
  for (let i = 0; i < waypoints.length; i++) {
    const p0 = waypoints[i === 0 ? waypoints.length - 1 : i - 1];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % waypoints.length];
    const p3 = waypoints[(i + 2) % waypoints.length];

    for (let t = 0; t < segmentsPerLink; t++) {
      const u = t / segmentsPerLink;
      // Catmull-Rom Spline Interpolation for organic and smooth race track curve
      const x = 0.5 * (
        (2 * p1.x) +
        (-p0.x + p2.x) * u +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u * u +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u * u * u
      );
      const y = 0.5 * (
        (2 * p1.y) +
        (-p0.y + p2.y) * u +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u * u +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u * u * u
      );
      points.push({ x, y });
    }
  }
  return points;
}

// Generate scenery based on track type
export interface SceneryObject {
  x: number;
  y: number;
  type: string;
  size: number;
  color?: string;
  angle?: number;
  height?: number;
  pulseSpeed?: number;
}

export function generateScenery(track: TrackConfig, count = 120): SceneryObject[] {
  const scenery: SceneryObject[] = [];
  const minDistanceToPath = track.width + 40; // Avoid placing scenery directly on track

  // For collision against center path
  const densePath = getInterpolatedTrackPoints(track.waypoints, 10);

  function isTooCloseToTrack(x: number, y: number, minDist: number): boolean {
    let minDistSq = Infinity;
    for (const pt of densePath) {
      const dx = pt.x - x;
      const dy = pt.y - y;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDistSq) {
        minDistSq = distSq;
      }
    }
    return Math.sqrt(minDistSq) < minDist;
  }

  // Dimensions of world based on waypoint spreads
  const xs = track.waypoints.map(w => w.x);
  const ys = track.waypoints.map(w => w.y);
  const minX = Math.min(...xs) - 400;
  const maxX = Math.max(...xs) + 400;
  const minY = Math.min(...ys) - 400;
  const maxY = Math.max(...ys) + 400;

  const worldWidth = maxX - minX;
  const worldHeight = maxY - minY;

  // Let's seed specific elements based on themes
  if (track.theme === 'city') {
    // City Night Scenery: Skyscrapers, lamps, crowd hubs, signs
    for (let i = 0; i < count; i++) {
      const x = minX + Math.random() * worldWidth;
      const y = minY + Math.random() * worldHeight;

      if (!isTooCloseToTrack(x, y, minDistanceToPath)) {
        const typeRand = Math.random();
        if (typeRand < 0.35) {
          // Skyscraper
          scenery.push({
            x,
            y,
            type: 'building',
            size: 40 + Math.random() * 60,
            height: 100 + Math.random() * 150,
            color: `hsl(${220 + Math.random() * 40}, 75%, ${15 + Math.random() * 15}%)`,
            pulseSpeed: 0.05 + Math.random() * 0.05
          });
        } else if (typeRand < 0.65) {
          // Street light or billboard
          scenery.push({
            x,
            y,
            type: Math.random() < 0.3 ? 'billboard' : 'neon_sign',
            size: 30 + Math.random() * 20,
            color: Math.random() < 0.5 ? '#22ffcc' : '#ff0077',
            angle: Math.random() * Math.PI * 2
          });
        } else {
          // Crowd Stands
          scenery.push({
            x,
            y,
            type: 'stand',
            size: 60 + Math.random() * 40,
            angle: Math.random() * Math.PI * 2
          });
        }
      }
    }

    // Explicitly add streetlights close to the track edge for night ambiance
    for (let i = 0; i < densePath.length; i += 12) {
      const pt = densePath[i];
      const nextPt = densePath[(i + 1) % densePath.length];
      const dx = nextPt.x - pt.x;
      const dy = nextPt.y - pt.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len === 0) continue;
      // Perpendicular vector
      const nx = -dy / len;
      const ny = dx / len;

      // Left streetlight
      const lx = pt.x + nx * (track.width / 2 + 35);
      const ly = pt.y + ny * (track.width / 2 + 35);
      scenery.push({
        x: lx,
        y: ly,
        type: 'streetlight',
        size: 15,
        color: '#ffdd77'
      });

      // Right streetlight
      const rx = pt.x - nx * (track.width / 2 + 35);
      const ry = pt.y - ny * (track.width / 2 + 35);
      scenery.push({
        x: rx,
        y: ry,
        type: 'streetlight',
        size: 15,
        color: '#ffdd77'
      });
    }

  } else if (track.theme === 'desert') {
    // Desert Canyon: Rocky cliffs, arches, boulders, cacti, wood stands
    for (let i = 0; i < count; i++) {
      const x = minX + Math.random() * worldWidth;
      const y = minY + Math.random() * worldHeight;

      if (!isTooCloseToTrack(x, y, minDistanceToPath)) {
        const typeRand = Math.random();
        if (typeRand < 0.45) {
          // Canyon Rock Cliff
          scenery.push({
            x,
            y,
            type: 'canyon_rock',
            size: 60 + Math.random() * 100,
            angle: Math.random() * Math.PI * 2,
            color: `hsl(${15 + Math.random() * 15}, 65%, ${30 + Math.random() * 15}%)`
          });
        } else if (typeRand < 0.75) {
          // Cactus
          scenery.push({
            x,
            y,
            type: 'cactus',
            size: 15 + Math.random() * 20,
            angle: Math.random() * Math.PI * 2,
            color: `hsl(${95 + Math.random() * 20}, 45%, ${20 + Math.random() * 15}%)`
          });
        } else {
          // Wood Spectator stands
          scenery.push({
            x,
            y,
            type: 'wooden_stand',
            size: 50 + Math.random() * 30,
            angle: Math.random() * Math.PI * 2
          });
        }
      }
    }
    
    // Add canyon barriers
    for (let i = 0; i < densePath.length; i += 15) {
      if (Math.random() < 0.4) {
        const pt = densePath[i];
        const nextPt = densePath[(i + 1) % densePath.length];
        const dx = nextPt.x - pt.x;
        const dy = nextPt.y - pt.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len === 0) continue;
        const nx = -dy / len;
        const ny = dx / len;

        const side = Math.random() < 0.5 ? 1 : -1;
        const bx = pt.x + nx * side * (track.width / 2 + 30);
        const by = pt.y + ny * side * (track.width / 2 + 30);
        scenery.push({
          x: bx,
          y: by,
          type: 'canyon_rock_small',
          size: 25 + Math.random() * 20,
          color: `hsl(${20 + Math.random() * 10}, 60%, ${35 + Math.random() * 10}%)`
        });
      }
    }

  } else if (track.theme === 'forest') {
    // Forest Drift: Dense pine trees, wooden bridges, spectator tents, flowers
    for (let i = 0; i < count + 60; i++) { // higher density for forest
      const x = minX + Math.random() * worldWidth;
      const y = minY + Math.random() * worldHeight;

      if (!isTooCloseToTrack(x, y, minDistanceToPath)) {
        const typeRand = Math.random();
        if (typeRand < 0.6) {
          // Pine Tree / Forest Tree
          scenery.push({
            x,
            y,
            type: 'pine_tree',
            size: 35 + Math.random() * 45,
            color: `hsl(${110 + Math.random() * 30}, ${40 + Math.random() * 20}%, ${15 + Math.random() * 10}%)`
          });
        } else if (typeRand < 0.8) {
          // Stone pile/cliff
          scenery.push({
            x,
            y,
            type: 'moss_rock',
            size: 25 + Math.random() * 30,
            color: '#4e544f'
          });
        } else {
          // Campers, specators
          scenery.push({
            x,
            y,
            type: 'camping_tent',
            size: 25 + Math.random() * 15,
            angle: Math.random() * Math.PI * 2,
            color: Math.random() < 0.5 ? '#ff4444' : '#44bbff'
          });
        }
      }
    }

    // Populate lines of trees along the forest curves
    for (let i = 0; i < densePath.length; i += 8) {
      const pt = densePath[i];
      const nextPt = densePath[(i + 1) % densePath.length];
      const dx = nextPt.x - pt.x;
      const dy = nextPt.y - pt.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len === 0) continue;
      const nx = -dy / len;
      const ny = dx / len;

      // Add trees slightly out of boundaries to clear borders
      const side = Math.random() < 0.5 ? 1 : -1;
      const tx = pt.x + nx * side * (track.width / 2 + 40);
      const ty = pt.y + ny * side * (track.width / 2 + 40);
      scenery.push({
        x: tx,
        y: ty,
        type: 'pine_tree_small',
        size: 15 + Math.random() * 15,
        color: `hsl(${100 + Math.random() * 35}, 50%, ${12 + Math.random() * 8}%)`
      });
    }
  }

  // Always seed some audience groups near curves!
  // Curves can be identified where waypoints make larger heading shifts, 
  // but we can just pick random parts of the track and spawn audience groups
  return scenery;
}

export function generateBoostPads(track: TrackConfig): BoostPad[] {
  const boostPads: BoostPad[] = [];
  const densePath = getInterpolatedTrackPoints(track.waypoints, 10);
  
  // Place 3-4 boost pads around the track
  const frequency = Math.floor(densePath.length / 4);
  for (let i = 0; i < 4; i++) {
    const idx = (i * frequency + Math.floor(frequency / 2)) % densePath.length;
    boostPads.push({
      x: densePath[idx].x,
      y: densePath[idx].y,
      radius: track.width * 0.18,
      active: true
    });
  }
  return boostPads;
}

// 3 Track configurations
export const TRACKS: TrackConfig[] = [
  {
    id: 'city_night',
    name: 'City Night Circuit',
    theme: 'city',
    palette: {
      primary: '#bf5af2',     // Purple neon
      secondary: '#0a84ff',   // Blue neon
      background: '#040510',  // Dark night skyline
      curbColorA: '#ff375f',  // Hot pink curbs
      curbColorB: '#ffffff',  // White curbs
      roadColor: '#12131e',   // Damp dark road
      accent: '#00e5ff',      // Cyan glow
    },
    width: 140,
    laps: 3,
    difficultyMultiplier: 1.0,
    description: 'Neon skyline with slick, wet high-contrast streets. Rain slick curves require precise control.',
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
      { x: 400, y: 1200 },
    ],
  },
  {
    id: 'desert_canyon',
    name: 'Desert Canyon Drift',
    theme: 'desert',
    palette: {
      primary: '#ff9500',     // Sunset orange
      secondary: '#ff453a',   // Crimson sunset
      background: '#2c1610',  // Warm twilight canyon shadows
      curbColorA: '#ffffff',  // White stone curb
      curbColorB: '#ff453a',  // Warm Red curb
      roadColor: '#e0a96d',   // Sand packed road
      accent: '#ffe600',      // Hot sun yellow
    },
    width: 150,
    laps: 3,
    difficultyMultiplier: 1.2,
    description: 'Steep canyon roads filled with dust particles, glowing under a golden-hour sunset flare.',
    waypoints: [
      { x: 500, y: 500 },
      { x: 1200, y: 600 },
      { x: 1400, y: 300 },
      { x: 2000, y: 400 },
      { x: 2500, y: 800 },
      { x: 2200, y: 1300 },
      { x: 1700, y: 1000 }, // Chicane inside the canyon
      { x: 1400, y: 1500 },
      { x: 900, y: 1200 },
      { x: 400, y: 1000 },
    ],
  },
  {
    id: 'forest_drift',
    name: 'Forest Bridge Drift',
    theme: 'forest',
    palette: {
      primary: '#30d158',     // Emerald moss
      secondary: '#ffcc00',   // Warm lamp lights
      background: '#07180b',  // Dark mystical forest tree tops
      curbColorA: '#ffffff',  // White paint
      curbColorB: '#30d158',  // Emerald paint
      roadColor: '#282f29',   // Dark asphalt / pine needle composite
      accent: '#64d2ff',      // Fog glow
    },
    width: 130, // narrower, harder track
    laps: 3,
    difficultyMultiplier: 1.5,
    description: 'Challenging organic turns with wooden bridge segments over streams, surrounded by dense trees and fog.',
    waypoints: [
      { x: 400, y: 500 },
      { x: 900, y: 350 },
      { x: 1300, y: 500 },
      { x: 1700, y: 400 },  // winding mountain stretch
      { x: 2200, y: 600 },
      { x: 2500, y: 1100 },
      { x: 2000, y: 1400 },
      { x: 1700, y: 1100 },
      { x: 1300, y: 1500 }, // deep organic s-curve
      { x: 900, y: 1200 },
      { x: 500, y: 1400 },
    ],
  }
];
