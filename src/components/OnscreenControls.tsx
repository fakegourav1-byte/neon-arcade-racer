import React from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Zap } from 'lucide-react';
import { soundEngine } from '../audio';

interface OnscreenControlsProps {
  onControlChange: (control: string, active: boolean) => void;
  nitroGauge: number;
}

export default function OnscreenControls({ onControlChange, nitroGauge }: OnscreenControlsProps) {
  // Safe interaction handler: handles both mouse down and touch starts
  const handleStart = (control: string, e: React.TouchEvent | React.MouseEvent) => {
    if (e.cancelable) {
      e.preventDefault();
    }
    soundEngine.playUiClick(); // Produce immediate responsive click sound
    onControlChange(control, true);
  };

  // Safe interaction handler: handles both mouse up, mouse leave, and touch ends
  const handleEnd = (control: string, e: React.TouchEvent | React.MouseEvent) => {
    if (e.cancelable) {
      e.preventDefault();
    }
    onControlChange(control, false);
  };

  return (
    <div id="onscreen-controls" className="absolute inset-x-0 bottom-0 pointer-events-none z-30 flex flex-col justify-end p-6 select-none md:hidden">
      
      {/* Interactive mobile overlay container */}
      <div className="w-full flex justify-between items-end gap-6 pointer-events-auto">
        
        {/* Left Side: Steering Controls */}
        <div className="flex gap-3 bg-slate-950/60 p-2.5 rounded-2xl border border-slate-900/40 backdrop-blur-md">
          <button
            onTouchStart={(e) => handleStart('left', e)}
            onTouchEnd={(e) => handleEnd('left', e)}
            onMouseDown={(e) => handleStart('left', e)}
            onMouseUp={(e) => handleEnd('left', e)}
            onMouseLeave={(e) => handleEnd('left', e)}
            className="w-16 h-16 active:bg-cyan-500 active:text-black rounded-xl border border-slate-800 bg-slate-950/90 text-white flex items-center justify-center transition-all shadow-lg text-lg select-none cursor-pointer"
            title="Steer Left"
          >
            <ArrowLeft className="w-7 h-7" />
          </button>

          <button
            onTouchStart={(e) => handleStart('right', e)}
            onTouchEnd={(e) => handleEnd('right', e)}
            onMouseDown={(e) => handleStart('right', e)}
            onMouseUp={(e) => handleEnd('right', e)}
            onMouseLeave={(e) => handleEnd('right', e)}
            className="w-16 h-16 active:bg-cyan-500 active:text-black rounded-xl border border-slate-800 bg-slate-950/90 text-white flex items-center justify-center transition-all shadow-lg text-lg select-none cursor-pointer"
            title="Steer Right"
          >
            <ArrowRight className="w-7 h-7" />
          </button>
        </div>

        {/* Right Side: Speed Pedals & Boost */}
        <div className="flex flex-col gap-3 items-end">
          {/* Nitro floating button */}
          {nitroGauge >= 100 && (
            <button
              onTouchStart={(e) => handleStart('nitro', e)}
              onTouchEnd={(e) => handleEnd('nitro', e)}
              onMouseDown={(e) => handleStart('nitro', e)}
              onMouseUp={(e) => handleEnd('nitro', e)}
              onMouseLeave={(e) => handleEnd('nitro', e)}
              className="w-14 h-14 bg-gradient-to-r from-amber-400 to-orange-500 active:from-white text-black active:text-black rounded-full flex items-center justify-center transition-all shadow-[0_0_15px_rgba(251,191,36,0.5)] border border-amber-300 animate-pulse select-none font-bold text-xs mr-2 cursor-pointer"
              title="Activate Nitro Boost"
            >
              <Zap className="w-6 h-6 text-black fill-current" />
            </button>
          )}

          <div className="flex gap-3 bg-slate-950/60 p-2.5 rounded-2xl border border-slate-900/40 backdrop-blur-md">
            <button
              onTouchStart={(e) => handleStart('reverse', e)}
              onTouchEnd={(e) => handleEnd('reverse', e)}
              onMouseDown={(e) => handleStart('reverse', e)}
              onMouseUp={(e) => handleEnd('reverse', e)}
              onMouseLeave={(e) => handleEnd('reverse', e)}
              className="w-14 h-14 active:bg-pink-500 active:text-black rounded-xl border border-slate-800 bg-slate-950/90 text-white flex items-center justify-center transition-all shadow-lg select-none cursor-pointer"
              title="Brake / Reverse"
            >
              <ArrowDown className="w-6 h-6" />
            </button>

            <button
              onTouchStart={(e) => handleStart('accelerate', e)}
              onTouchEnd={(e) => handleEnd('accelerate', e)}
              onMouseDown={(e) => handleStart('accelerate', e)}
              onMouseUp={(e) => handleEnd('accelerate', e)}
              onMouseLeave={(e) => handleEnd('accelerate', e)}
              className="w-16 h-16 active:bg-emerald-500 active:text-black rounded-xl border border-slate-800 bg-slate-950/90 text-white flex items-center justify-center transition-all shadow-lg select-none cursor-pointer"
              title="Accelerate Forward"
            >
              <ArrowUp className="w-8 h-8" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
