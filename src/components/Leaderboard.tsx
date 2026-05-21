import React, { useState } from 'react';
import { Trophy, Timer, Award, RotateCcw, Home, Plus } from 'lucide-react';
import { LeaderboardEntry, TrackConfig } from '../types';
import { formatTime } from './GameHUD';
import { soundEngine } from '../audio';

interface LeaderboardProps {
  track: TrackConfig;
  difficulty: 'easy' | 'medium' | 'hard';
  playerTime?: number; // active if completed
  opponentTime?: number;
  highScores: LeaderboardEntry[];
  onAddScore: (playerName: string, time: number) => void;
  onRestart: () => void;
  onExit: () => void;
}

export default function Leaderboard({
  track,
  difficulty,
  playerTime,
  opponentTime,
  highScores,
  onAddScore,
  onRestart,
  onExit,
}: LeaderboardProps) {
  const [playerName, setPlayerName] = useState('RACER 1');
  const [scoreSubmitted, setScoreSubmitted] = useState(false);

  // Determine if player won
  const playerWon = playerTime && opponentTime ? playerTime < opponentTime : playerTime !== undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim() || !playerTime) return;
    soundEngine.playUiClick();
    onAddScore(playerName.trim().toUpperCase(), playerTime);
    setScoreSubmitted(true);
  };

  const currentTrackScores = highScores
    .filter((score) => score.trackId === track.id)
    .sort((a, b) => a.time - b.time)
    .slice(0, 5);

  return (
    <div id="leaderboard-container" className="fixed inset-0 bg-[#040510]/95 backdrop-blur-md z-40 flex items-center justify-center p-4 overflow-y-auto font-sans">
      
      {/* Visual neon glowing rings */}
      <div className="absolute top-[20%] left-1/2 -translate-x-1/2 w-[450px] h-[450px] rounded-full bg-violet-500/10 blur-[90px] pointer-events-none" />

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-lg w-full shadow-[0_15px_60px_rgba(0,0,0,0.6)] z-10 my-8">
        {/* Race outcome visual hero */}
        <div className="text-center mb-6">
          <span className="text-[10px] tracking-widest text-[#9ca3af] uppercase font-mono font-bold block mb-1">
            {track.name} // {difficulty} bot
          </span>

          {playerWon ? (
            <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-orange-500 uppercase flex items-center justify-center gap-2 drop-shadow-md">
              🏆 VICTORY!
            </h2>
          ) : (
            <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-pink-600 uppercase flex items-center justify-center gap-2 drop-shadow-md">
              🥈 2nd PLACE
            </h2>
          )}
          <p className="text-xs text-gray-400 font-mono mt-2">
            {playerWon ? 'You out-drifted the rival AI!' : 'The rival AI crossed the finish line first.'}
          </p>
        </div>

        {/* Live Race Times Comparer card */}
        <div className="grid grid-cols-2 gap-4 bg-slate-950/80 border border-slate-900 rounded-2xl p-4 mb-6 text-center font-mono">
          <div className="border-r border-slate-900">
            <span className="text-xs text-gray-500 font-bold block uppercase mb-1">Your Time</span>
            <span className="text-lg md:text-xl font-extrabold text-[#30d158] flex items-center justify-center gap-1">
              <Timer className="w-4 h-4 text-[#30d158]/70" /> {playerTime ? formatTime(playerTime) : 'DNF'}
            </span>
          </div>

          <div>
            <span className="text-xs text-gray-500 font-bold block uppercase mb-1">Opponent Time</span>
            <span className="text-lg md:text-xl font-extrabold text-pink-500 flex items-center justify-center gap-1">
              <Timer className="w-4 h-4 text-pink-500/70" /> {opponentTime ? formatTime(opponentTime) : 'DNF'}
            </span>
          </div>
        </div>

        {/* Record Score Section */}
        {playerTime && !scoreSubmitted && (
          <form onSubmit={handleSubmit} className="bg-slate-950/40 border border-slate-800 rounded-2xl p-4 mb-6">
            <label className="text-xs font-mono font-bold text-cyan-400 block mb-2 uppercase tracking-wider">
              Record Your Time
            </label>
            <div className="flex gap-2">
              <input
                id="player-name-input"
                type="text"
                maxLength={10}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.slice(0, 10))}
                className="flex-grow bg-[#040510] border border-slate-800 focus:border-cyan-500 rounded-xl px-4 py-2 text-white text-sm font-mono tracking-wider outline-none"
                placeholder="ENTER RACER NAME"
                required
              />
              <button
                id="submit-score-button"
                type="submit"
                className="bg-cyan-500 hover:bg-cyan-400 text-black font-mono font-bold uppercase text-xs px-5 py-2.5 rounded-xl cursor-pointer active:scale-95 transition-all flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Save
              </button>
            </div>
          </form>
        )}

        {/* High scores details panel */}
        <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-5 mb-8 font-mono">
          <h3 className="text-xs tracking-wider text-slate-500 font-bold uppercase mb-3 flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-amber-400" /> TOP SPECTATORS RECORD
          </h3>

          <div className="space-y-2">
            {currentTrackScores.length > 0 ? (
              currentTrackScores.map((score, index) => (
                <div
                  key={index}
                  className={`flex justify-between items-center text-xs py-2 border-b border-slate-900/50 ${
                    index === 0 ? 'text-amber-400 font-bold' : 'text-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 font-bold block w-4">{index + 1}.</span>
                    <span className="uppercase">{score.playerName}</span>
                    <span className="text-[9px] text-gray-500 px-1 rounded bg-slate-905 bg-slate-900 uppercase">
                      {score.difficulty}
                    </span>
                  </div>
                  <span className="font-bold">{formatTime(score.time)}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-gray-500 py-2 italic">Be the first to set a record on this map!</p>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 gap-3.5">
          <button
            id="restart-match-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onRestart();
            }}
            className="w-full bg-slate-950 border border-slate-800 hover:border-violet-500 font-mono font-bold uppercase text-sm py-3.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 text-white"
          >
            <RotateCcw className="w-4 h-4" /> Run Again
          </button>

          <button
            id="exit-match-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onExit();
            }}
            className="w-full bg-[#bf5af2] hover:bg-violet-500 text-white font-mono font-bold uppercase text-sm py-3.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4" /> Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
