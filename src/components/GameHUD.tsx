import React from 'react';
import { Play, Pause, RotateCcw, Home, Gauge, Zap, Compass, CheckCircle } from 'lucide-react';
import { soundEngine } from '../audio';

interface GameHUDProps {
  speed: number;
  maxSpeed: number;
  lap: number;
  totalLaps: number;
  timer: number; // in ms
  nitroGauge: number;
  isPaused: boolean;
  onPauseToggle: () => void;
  onRestart: () => void;
  onExit: () => void;
  playerPos: '1st' | '2nd';
  driftPointsState?: number;
  activeDifficulty: string;
}

export function formatTime(ms: number): string {
  if (ms < 0) return '00:00.00';
  const min = Math.floor(ms / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  const cent = Math.floor((ms % 1000) / 10);
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}.${cent.toString().padStart(2, '0')}`;
}

export default function GameHUD({
  speed,
  maxSpeed,
  lap,
  totalLaps,
  timer,
  nitroGauge,
  isPaused,
  onPauseToggle,
  onRestart,
  onExit,
  playerPos,
  driftPointsState = 0,
  activeDifficulty
}: GameHUDProps) {

  // Percentage of speed
  const speedPercentage = Math.min(100, Math.floor((Math.abs(speed) / maxSpeed) * 100));
  const isSpeedHigh = speedPercentage > 85;

  return (
    <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 md:p-6 font-mono select-none z-20">
      
      {/* Top Section - Race Timer, Laps, and Pause Button */}
      <div id="hud-top-section" className="flex justify-between items-start w-full pointer-events-auto">
        {/* Left Side: Position indicator, Map Theme, Difficulty */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-3xl md:text-5xl font-extrabold tracking-tighter text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]">
              {playerPos}
            </span>
            <span className="text-[10px] md:text-xs font-bold text-gray-400 bg-slate-950/80 px-2.5 py-1 border border-slate-900 rounded-md">
              POS / 2ND CAR
            </span>
          </div>
          <div className="flex gap-1.5 mt-1">
            <span className="text-[9px] font-semibold text-pink-400 border border-pink-500/30 bg-pink-950/20 px-1.5 py-0.5 rounded-sm uppercase">
              {activeDifficulty} BOT
            </span>
          </div>
        </div>

        {/* Center: Live Timer and Lap Counter */}
        <div className="flex flex-col items-center bg-slate-950/75 border border-slate-900/60 backdrop-blur-md rounded-2xl px-5 py-3 shadow-[0_4px_20px_rgba(0,0,0,0.4)]">
          <span className="text-xs text-slate-500 tracking-wider font-semibold uppercase">Race Time</span>
          <span className="text-xl md:text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-300">
            {formatTime(timer)}
          </span>
          
          <div className="flex items-center gap-1.5 text-xs text-cyan-400 font-bold mt-1 uppercase">
            <CheckCircle className="w-3.5 h-3.5" /> 
            Lap {Math.min(lap, totalLaps)} / {totalLaps}
          </div>
        </div>

        {/* Right Side: Speed Settings, Pause Controls */}
        <div className="flex items-center gap-2">
          <button
            id="pause-button"
            onClick={() => {
              soundEngine.playUiClick();
              onPauseToggle();
            }}
            className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-900 text-white hover:text-cyan-400 hover:border-cyan-500/40 active:scale-95 cursor-pointer backdrop-blur-md transition-all shadow-[0_4px_12px_rgba(0,0,0,0.25)]"
          >
            {isPaused ? <Play className="w-5 h-5 fill-current" /> : <Pause className="w-5 h-5 fill-current" />}
          </button>
        </div>
      </div>

      {/* Middle/Left - Active Drift Alert HUD */}
      <div className="flex-grow flex items-center justify-start pointer-events-none">
        {driftPointsState > 0 && (
          <div className="bg-slate-950/85 border border-amber-500/30 text-amber-400 rounded-xl px-4 py-2.5 ml-2 shadow-[0_0_20px_rgba(245,158,11,0.15)] flex flex-col animate-bounce">
            <span className="text-[10px] tracking-widest text-[#9ca3af] uppercase font-bold">Sliding Drift Bonus</span>
            <span className="text-lg font-black italic tracking-wide">
              +{driftPointsState} PTS
            </span>
          </div>
        )}
      </div>

      {/* Bottom Section - Speedometer & Nitro System */}
      <div id="hud-bottom-section" className="w-full flex justify-between items-end pointer-events-auto">
        {/* Speedometer Left side indicator */}
        <div className="flex flex-col gap-2 bg-slate-950/75 border border-slate-900/60 backdrop-blur-md rounded-2xl p-4 w-44 md:w-56 shadow-[0_4px_25px_rgba(0,0,0,0.3)]">
          <div className="flex justify-between items-end">
            <span className="text-[11px] text-gray-500 font-semibold uppercase flex items-center gap-1">
              <Gauge className="w-3.5 h-3.5 text-cyan-500" /> Speed (MPH)
            </span>
            <span className={`text-xl md:text-2xl font-black italic ${isSpeedHigh ? 'text-pink-500 animate-pulse' : 'text-white'}`}>
              {Math.floor(Math.abs(speed) * 15)}
            </span>
          </div>
          {/* Custom Speed Progress Bar */}
          <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-75 ${
                isSpeedHigh ? 'bg-gradient-to-r from-violet-500 to-pink-500 shadow-[0_0_8px_rgba(236,72,153,0.5)]' : 'bg-cyan-500'
              }`}
              style={{ width: `${speedPercentage}%` }}
            />
          </div>
        </div>

        {/* Nitro System Right side indicator */}
        <div className="flex flex-col gap-2 bg-slate-950/75 border border-slate-900/60 backdrop-blur-md rounded-2xl p-4 w-44 md:w-56 shadow-[0_4px_25px_rgba(0,0,0,0.3)]">
          <div className="flex justify-between items-end">
            <span className="text-[11px] text-gray-500 font-semibold uppercase flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-yellow-500" /> NITRO TURBO
            </span>
            <span className={`text-xs font-bold leading-none px-2 py-0.5 rounded text-black ${
              nitroGauge >= 100 ? 'bg-amber-400 text-black animate-pulse' : 'text-yellow-400 bg-slate-900/60'
            }`}>
              {nitroGauge >= 100 ? 'READY' : `${Math.floor(nitroGauge)}%`}
            </span>
          </div>
          {/* Nitro gauge progress bar */}
          <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-150 ${
                nitroGauge >= 100 ? 'bg-gradient-to-r from-amber-400 to-orange-500 shadow-[0_0_10px_rgba(245,158,11,0.6)]' : 'bg-amber-400/80'
              }`}
              style={{ width: `${nitroGauge}%` }}
            />
          </div>
        </div>
      </div>

      {/* PAUSE MENU OVERLAY (Centered, blocking mouse but has pointer-events inside) */}
      {isPaused && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 pointer-events-auto flex flex-col justify-center items-center">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-sm w-full mx-4 shadow-[0_10px_40px_rgba(0,0,0,0.5)] flex flex-col gap-5 text-center">
            <div>
              <h3 className="text-3xl font-black tracking-wider text-cyan-400 uppercase">
                Race Paused
              </h3>
              <p className="text-xs text-gray-400 font-mono mt-1">
                Top-Down Arcade Racer
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <button
                id="resume-race-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onPauseToggle();
                }}
                className="w-full bg-cyan-500 hover:bg-cyan-400 text-black font-bold uppercase py-3.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current text-black" /> Resume Competition
              </button>

              <button
                id="restart-race-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onRestart();
                }}
                className="w-full bg-slate-950 border border-slate-800 hover:border-violet-500 text-white font-bold uppercase py-3.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Restart Match
              </button>

              <button
                id="exit-race-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onExit();
                }}
                className="w-full bg-slate-950 border border-slate-800 hover:border-pink-500 text-gray-300 hover:text-white font-bold uppercase py-3.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" /> Exit to Selection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
