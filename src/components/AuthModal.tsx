import React, { useState } from 'react';
import { X, LogIn, UserPlus, Mail, Lock, User, AlertTriangle } from 'lucide-react';
import { apiService } from '../api';
import { soundEngine } from '../audio';

interface AuthModalProps {
  onClose: () => void;
  onAuthSuccess: (username: string) => void;
}

export default function AuthModal({ onClose, onAuthSuccess }: AuthModalProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    soundEngine.playUiClick();

    try {
      if (isLogin) {
        const data = await apiService.login(email, password);
        onAuthSuccess(data.user.username);
      } else {
        const data = await apiService.register(email, username, password);
        onAuthSuccess(data.user.username);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="auth-modal-overlay" className="fixed inset-0 bg-[#040510]/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
      {/* Neo glow backdrop decoration */}
      <div className="absolute w-[300px] h-[300px] rounded-full bg-pink-500/10 blur-[80px] pointer-events-none" />
      <div className="absolute w-[300px] h-[300px] rounded-full bg-cyan-500/10 blur-[80px] pointer-events-none" />

      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-[0_15px_50px_rgba(0,0,0,0.5)] relative z-10 font-sans">
        
        {/* Close Button */}
        <button
          id="close-auth-btn"
          onClick={() => {
            soundEngine.playUiClick();
            onClose();
          }}
          className="absolute top-4 right-4 p-2 rounded-full bg-slate-950 border border-slate-900 hover:border-pink-500 hover:text-pink-400 text-gray-400 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="text-center mb-6">
          <h2 className="text-3xl font-black font-mono tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-pink-500 to-amber-300 uppercase">
            {isLogin ? 'RACER LOGIN' : 'SIGN UP DRIVER'}
          </h2>
          <p className="text-xs text-gray-400 font-mono mt-1.5">
            {isLogin ? 'Access online leaderboards & statistics' : 'Create an account to join competitive seasons'}
          </p>
        </div>

        {/* Error Notification Alert */}
        {error && (
          <div className="bg-pink-950/20 border border-pink-800/80 rounded-xl p-3 mb-4 text-xs font-mono text-pink-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-pink-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form Inputs */}
        <form onSubmit={handleSubmit} className="space-y-4">
          
          {/* Email input */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold text-gray-500 uppercase tracking-widest block">
              Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                id="auth-email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="driver@neonracer.com"
                className="w-full bg-[#040510] border border-slate-800 focus:border-cyan-500 rounded-xl pl-11 pr-4 py-2.5 text-white text-sm outline-none font-mono tracking-wide"
              />
            </div>
          </div>

          {/* Username Input (ONLY during Registration) */}
          {!isLogin && (
            <div className="space-y-1">
              <label className="text-[10px] font-mono font-bold text-gray-500 uppercase tracking-widest block">
                Racer Username
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  id="auth-username-input"
                  type="text"
                  required
                  maxLength={15}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="TOKYO_DRIFTER"
                  className="w-full bg-[#040510] border border-slate-800 focus:border-cyan-500 rounded-xl pl-11 pr-4 py-2.5 text-white text-sm outline-none font-mono uppercase tracking-wider"
                />
              </div>
            </div>
          )}

          {/* Password Input */}
          <div className="space-y-1">
            <label className="text-[10px] font-mono font-bold text-gray-500 uppercase tracking-widest block">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                id="auth-password-input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-[#040510] border border-slate-800 focus:border-cyan-500 rounded-xl pl-11 pr-4 py-2.5 text-white text-sm outline-none font-mono tracking-wide"
              />
            </div>
          </div>

          {/* Submit Action */}
          <button
            id="auth-submit-btn"
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-pink-500 via-purple-600 to-cyan-500 text-white font-mono font-bold uppercase tracking-widest py-3.5 rounded-xl cursor-pointer active:scale-98 transition-all flex items-center justify-center gap-2 hover:shadow-[0_0_15px_rgba(236,72,153,0.25)]"
          >
            {loading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : isLogin ? (
              <>
                <LogIn className="w-4 h-4" /> IGNITE ENGINES
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" /> CREATE ACCOUNT
              </>
            )}
          </button>
        </form>

        {/* Toggle Mode */}
        <div className="mt-5 border-t border-slate-800/60 pt-4 text-center font-mono text-xs">
          <span className="text-gray-500">
            {isLogin ? "New to the neon tracks? " : "Already registered? "}
          </span>
          <button
            id="toggle-auth-mode-btn"
            onClick={() => {
              soundEngine.playUiClick();
              setIsLogin(!isLogin);
              setError('');
            }}
            className="text-cyan-400 hover:text-cyan-300 font-bold underline cursor-pointer"
          >
            {isLogin ? 'Sign Up' : 'Log In'}
          </button>
        </div>

      </div>
    </div>
  );
}
