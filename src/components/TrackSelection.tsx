import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Trophy, Shield, Volume2, VolumeX, Flame, Grid, Compass, Zap, HelpCircle } from 'lucide-react';
import { TrackConfig, LeaderboardEntry } from '../types';
import { TRACKS } from '../tracks';
import { soundEngine } from '../audio';

interface TrackSelectionProps {
  onStartGame: (config: {
    track: TrackConfig;
    difficulty: 'easy' | 'medium' | 'hard';
    playerColor: string;
    playerAccent: string;
  }) => void;
  tracks: TrackConfig[];
  highScores: LeaderboardEntry[];
  isMuted: boolean;
  onToggleMute: () => void;
  currentUser: string | null;
  userLevel: number;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const CAR_OPTIONS = [
  { name: 'Red Venom', color: '#ff3b30', accent: '#ff9500', desc: 'Slick grip, rapid throttle response' },
  { name: 'Neon Cyber', color: '#00e5ff', accent: '#bf5af2', desc: 'Balanced drifting & stability' },
  { name: 'Golden Comet', color: '#ffcc00', accent: '#ffffff', desc: 'Maximum top-speed, nitro focus' },
  { name: 'Emerald Drift', color: '#30d158', accent: '#a4ff30', desc: 'Heavy drift slip, high recoverability' },
];

export default function TrackSelection({
  onStartGame,
  tracks,
  highScores,
  isMuted,
  onToggleMute,
  currentUser,
  userLevel,
  onOpenAuth,
  onLogout,
}: TrackSelectionProps) {
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [selectedCarIndex, setSelectedCarIndex] = useState(1);

  const selectedTrack = tracks[selectedTrackIndex] || TRACKS[0];

  const handleStart = () => {
    onStartGame({
      track: selectedTrack,
      difficulty,
      playerColor: CAR_OPTIONS[selectedCarIndex].color,
      playerAccent: CAR_OPTIONS[selectedCarIndex].accent,
    });
  };

  return (
    <div id="track-selection-container" className="min-h-screen bg-[#040510] text-[#f2f2f7] flex flex-col justify-between items-center p-4 md:p-8 relative overflow-hidden font-sans">
      {/* Absolute back-glowing orbs */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full bg-violet-600/10 blur-[130px]" />
      <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] rounded-full bg-cyan-600/10 blur-[130px]" />

      {/* Header Container */}
      <div className="w-full max-w-6xl flex justify-between items-center mb-6 z-10 flex-wrap gap-4">
        <div className="flex flex-col">
          <h1 className="text-3xl md:text-5xl font-mono font-extrabold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-pink-500 to-amber-400 uppercase">
            ARCADE NEON RACER
          </h1>
          <p className="text-xs md:text-sm text-gray-400 font-mono tracking-wide mt-1">
            2D Top-Down Aesthetic Drifter // Web Audio Engine
          </p>
        </div>

        <div className="flex items-center gap-3.5">
          {currentUser ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 flex items-center gap-3 font-mono">
              <div className="flex flex-col text-right">
                <span className="text-xs text-cyan-400 font-bold uppercase">{currentUser}</span>
                <span className="text-[10px] text-gray-500">LVL {userLevel} DRIVER</span>
              </div>
              <button
                id="logout-button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onLogout();
                }}
                className="bg-pink-600/10 hover:bg-pink-600/20 text-pink-400 border border-pink-500/20 text-[10px] uppercase font-bold px-2.5 py-1 rounded-lg cursor-pointer"
              >
                Log Out
              </button>
            </div>
          ) : (
            <button
              id="open-auth-btn"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenAuth();
              }}
              className="bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-mono font-bold text-xs uppercase px-4 py-2.5 rounded-xl border border-cyan-400/20 hover:shadow-[0_0_15px_rgba(6,182,212,0.25)] transition-all cursor-pointer"
            >
              Online Profile
            </button>
          )}

          <button
            id="toggle-mute-button"
            onClick={() => {
              soundEngine.playUiClick();
              onToggleMute();
            }}
            className="p-3 rounded-full bg-slate-900 border border-slate-800 hover:border-violet-500 hover:text-cyan-400 transition-colors cursor-pointer"
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Main Multi-grid Card Setup */}
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 z-10 flex-grow">
        
        {/* Left Column: Track Selector (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-2xl p-6 flex flex-col flex-grow">
            <h2 className="text-lg font-mono tracking-widest text-cyan-400 mb-4 flex items-center gap-2">
              <Compass className="w-4 h-4" /> SELECT TRACK
            </h2>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              {tracks.map((track, idx) => (
                <button
                  id={`track-card-${track.id}`}
                  key={track.id}
                  onClick={() => {
                    setSelectedTrackIndex(idx);
                    soundEngine.playUiClick();
                  }}
                  className={`relative p-4 rounded-xl text-left border overflow-hidden cursor-pointer transition-all duration-300 flex flex-col justify-between h-36 ${
                    selectedTrackIndex === idx
                      ? 'border-cyan-500 bg-slate-900 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                      : 'border-slate-800 bg-slate-900/40 hover:border-slate-700'
                  }`}
                >
                  {/* Subtle track themes */}
                  <div
                    className="absolute top-0 right-0 w-16 h-16 rounded-full opacity-10 blur-xl"
                    style={{ backgroundColor: track.palette.primary }}
                  />
                  <div>
                    <span
                      className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: `${track.palette.primary}20`,
                        color: track.palette.primary,
                      }}
                    >
                      {track.theme}
                    </span>
                    <h3 className="font-bold text-sm tracking-tight text-white mt-2 leading-tight">
                      {track.name}
                    </h3>
                  </div>

                  <div className="text-[10px] font-mono text-gray-400 flex justify-between items-center w-full border-t border-slate-800/60 pt-2">
                    <span>LAPS: {track.laps}</span>
                    <span style={{ color: track.palette.primary }}>
                      DIFFICULTY: {track.difficultyMultiplier}x
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Selected Track Details Preview */}
            <div className="flex-grow flex flex-col justify-between bg-slate-950/60 border border-slate-900 rounded-xl p-5">
              <div>
                <h3 className="text-xl font-bold font-mono tracking-tight text-white mb-2">
                  {selectedTrack.name}
                </h3>
                <p className="text-sm text-gray-300 leading-relaxed mb-4">
                  {selectedTrack.description}
                </p>

                {/* Grid stats */}
                <div id="track-stats-grid" className="grid grid-cols-3 gap-4 font-mono text-xs border-t border-slate-900 pt-4">
                  <div>
                    <span className="text-gray-500 block">ROAD STYLE</span>
                    <span className="text-white uppercase font-bold text-xs" style={{ color: selectedTrack.palette.primary }}>
                      {selectedTrack.theme === 'city' ? 'WET ASPHALT' : selectedTrack.theme === 'desert' ? 'SANDY SOIL' : '桥 LOG BRIDGE'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">LAPS</span>
                    <span className="text-white font-bold">{selectedTrack.laps} Laps</span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">ACCENT COLOR</span>
                    <span className="flex items-center gap-1.5 font-bold">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selectedTrack.palette.primary }} />
                      {selectedTrack.palette.primary}
                    </span>
                  </div>
                </div>
              </div>

              {/* Show Leaderboard times for the track */}
              <div className="mt-4 pt-4 border-t border-slate-900 font-mono">
                <h4 className="text-[10px] tracking-widest font-bold text-gray-500 uppercase mb-2 flex items-center gap-1">
                  <Trophy className="w-3" /> Best Track Times
                </h4>
                <div className="space-y-1">
                  {highScores.some((e) => e.trackId === selectedTrack.id) ? (
                    highScores
                      .filter((e) => e.trackId === selectedTrack.id)
                      .slice(0, 2)
                      .map((score, i) => (
                        <div key={i} className="flex justify-between items-center text-xs text-gray-400 py-1 border-b border-slate-900/30">
                          <span className="text-white text-xs">{score.playerName}</span>
                          <span className="text-cyan-400 flex items-center gap-2">
                            <span className="text-[10px] text-gray-600 uppercase px-1 rounded bg-slate-900 text-[10px] inline-block">{score.difficulty}</span>
                            {(score.time / 1000).toFixed(2)}s
                          </span>
                        </div>
                      ))
                  ) : (
                    <span className="text-xs text-gray-600 italic">No runs recorded on this map yet. Record a score!</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Difficulty, Car Selector, Start Button (5 Cols) */}
        <div id="race-setup-column" className="lg:col-span-5 flex flex-col gap-6">
          {/* Difficulty Selection */}
          <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 flex flex-col">
            <h2 className="text-lg font-mono tracking-widest text-pink-500 mb-3.5 flex items-center gap-2">
              <Shield className="w-4 h-4" /> BOT DIFFICULTY
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {(['easy', 'medium', 'hard'] as const).map((diff) => (
                <button
                  id={`diff-${diff}`}
                  key={diff}
                  onClick={() => {
                    setDifficulty(diff);
                    soundEngine.playUiClick();
                  }}
                  className={`p-2.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider border cursor-pointer transition-all duration-200 ${
                    difficulty === diff
                      ? diff === 'easy'
                        ? 'border-emerald-500 bg-emerald-950/30 text-emerald-400'
                        : diff === 'medium'
                        ? 'border-cyan-500 bg-cyan-950/30 text-cyan-400'
                        : 'border-pink-500 bg-pink-950/30 text-pink-400 shadow-[0_0_10px_rgba(244,63,94,0.1)]'
                      : 'border-slate-800 bg-slate-900/40 hover:border-slate-700 text-gray-400'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {/* Car Color Selection */}
          <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 flex flex-col flex-grow">
            <h2 className="text-lg font-mono tracking-widest text-amber-500 mb-4 flex items-center gap-2">
              <Flame className="w-4 h-4" /> SELECT CAR MODEL
            </h2>
            
            <div className="grid grid-cols-1 gap-2.5 flex-grow">
              {CAR_OPTIONS.map((car, idx) => (
                <button
                  id={`car-option-${idx}`}
                  key={car.name}
                  onClick={() => {
                    setSelectedCarIndex(idx);
                    soundEngine.playUiClick();
                  }}
                  className={`p-3 rounded-xl border flex items-center gap-3.5 text-left cursor-pointer transition-all duration-200 ${
                    selectedCarIndex === idx
                      ? 'border-amber-400 bg-slate-900/90 shadow-[0_0_12px_rgba(251,191,36,0.12)]'
                      : 'border-slate-800 bg-slate-900/20 hover:border-slate-800'
                  }`}
                >
                  {/* Decorative Car Sketch Circle */}
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center relative flex-shrink-0"
                    style={{ backgroundColor: `${car.color}20` }}
                  >
                    {/* Simulated car drawing */}
                    <div
                      className="w-2.5 h-6 rounded"
                      style={{ backgroundColor: car.color, boxShadow: `0 0 10px ${car.accent}` }}
                    />
                    {/* Car tires */}
                    <div className="absolute top-1 left-1.5 w-1 h-1.5 bg-black rounded-sm" />
                    <div className="absolute top-1 right-1.5 w-1 h-1.5 bg-black rounded-sm" />
                    <div className="absolute bottom-1 left-1.5 w-1 h-1.5 bg-black rounded-sm" />
                    <div className="absolute bottom-1 right-1.5 w-1 h-1.5 bg-black rounded-sm" />
                  </div>

                  <div className="flex-grow">
                    <span className="font-mono text-sm font-bold text-white block">
                      {car.name}
                    </span>
                    <span className="text-[10px] text-gray-400 leading-tight block">
                      {car.desc}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* START RACE BUTTON */}
          <button
            id="start-race-button"
            onClick={() => {
              soundEngine.playUiClick();
              handleStart();
            }}
            className="w-full bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-500 font-mono font-bold uppercase tracking-widest text-white text-lg py-5 px-6 rounded-2xl hover:shadow-[0_0_35px_rgba(236,72,153,0.35)] active:scale-[0.98] transition-all cursor-pointer select-none text-center flex items-center justify-center gap-3.5 relative overflow-hidden"
          >
            {/* Gloss shine effect */}
            <div className="absolute top-0 -inset-full h-full w-1/2 block transform -skew-x-20 bg-gradient-to-r from-transparent via-white/10 to-transparent group-hover:left-full transition-all duration-1000" />
            <Zap className="w-5 h-5 animate-pulse text-yellow-300" /> START RACE NOW
          </button>
        </div>
      </div>

      {/* Footer Instructions Overlay */}
      <div id="control-guidelines" className="w-full max-w-6xl mt-6 px-4 py-3 rounded-xl bg-slate-950/50 border border-slate-900 font-mono text-xs text-gray-500 flex flex-col md:flex-row gap-4 md:justify-between items-center z-10">
        <div className="flex items-center gap-1.5 text-gray-400">
          <HelpCircle className="w-4 h-4 text-cyan-500" /> CONTROLS:
          <span className="text-white px-2 py-0.5 rounded bg-slate-900">WASD / ARROW KEYS</span> to Steer
          <span className="text-white px-2 py-0.5 rounded bg-slate-900">SPACEBAR</span> to activate NITRO
        </div>
        <div className="text-[10px] text-center md:text-right">
          PRACTICE DRIFTING: Accelerate fully, then make a hard turn to trigger sliding and charge your Nitro Boost meter!
        </div>
      </div>
    </div>
  );
}
