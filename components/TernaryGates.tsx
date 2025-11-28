
import React, { useState } from 'react';
import { TritState } from '../types';

interface TernaryGatesProps {
  inputA: TritState;
}

const TernaryGates: React.FC<TernaryGatesProps> = ({ inputA }) => {
  const [inputB, setInputB] = useState<TernaryState>(TritState.NEUTRAL);

  // Balanced Ternary Logic Implementation
  const ternaryNot = (t: TritState): TritState => {
    return (t * -1) as TritState;
  };

  const ternaryAnd = (a: TritState, b: TritState): TritState => {
    // In ternary logic, AND is often equivalent to MIN(a, b)
    return Math.min(a, b) as TritState;
  };

  const ternaryOr = (a: TritState, b: TritState): TritState => {
    // In ternary logic, OR is often equivalent to MAX(a, b)
    return Math.max(a, b) as TritState;
  };

  // Helper for color coding
  const getTritColor = (t: TritState) => {
    if (t === TritState.POSITIVE) return 'bg-green-500 shadow-[0_0_10px_rgba(74,222,128,0.6)]';
    if (t === TritState.NEGATIVE) return 'bg-red-500 shadow-[0_0_10px_rgba(248,113,113,0.6)]';
    return 'bg-slate-500/50';
  };

  const getTritLabel = (t: TritState) => {
    if (t === TritState.POSITIVE) return '+';
    if (t === TritState.NEGATIVE) return '-';
    return '0';
  };

  // Visualization Component for a Single Trit
  const TritDisplay = ({ val, label, size = 'md' }: { val: TritState, label?: string, size?: 'sm'|'md'|'lg' }) => (
    <div className="flex flex-col items-center gap-1">
      <div 
        className={`rounded-full flex items-center justify-center font-bold text-slate-950 transition-all duration-300 border border-slate-700
          ${getTritColor(val)}
          ${size === 'lg' ? 'w-12 h-12 text-xl' : size === 'md' ? 'w-8 h-8 text-sm' : 'w-6 h-6 text-xs'}
        `}
      >
        {getTritLabel(val)}
      </div>
      {label && <span className="text-[10px] text-slate-400 font-mono uppercase">{label}</span>}
    </div>
  );

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-4 flex flex-col gap-4">
      <h3 className="text-purple-400 text-xs uppercase tracking-widest font-bold flex items-center gap-2">
        <span className="w-1.5 h-1.5 bg-purple-500 rounded-full"></span>
        Logic Gate Processor
      </h3>

      <div className="grid grid-cols-12 gap-4">
        
        {/* INPUTS COLUMN */}
        <div className="col-span-4 flex flex-col gap-4 border-r border-slate-800/50 pr-4">
          
          {/* Input A (Live) */}
          <div className="bg-slate-950/50 p-2 rounded border border-slate-800">
            <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] text-cyan-400 font-bold">INPUT A (LIVE)</span>
                <span className="text-[10px] text-slate-500">AOM</span>
            </div>
            <div className="flex justify-center">
                <TritDisplay val={inputA} size="lg" />
            </div>
          </div>

          {/* Input B (Manual) */}
          <div className="bg-slate-950/50 p-2 rounded border border-slate-800">
            <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] text-pink-400 font-bold">INPUT B (SET)</span>
                <span className="text-[10px] text-slate-500">MANUAL</span>
            </div>
            <div className="flex justify-center gap-2">
                {[TritState.NEGATIVE, TritState.NEUTRAL, TritState.POSITIVE].map((t) => (
                    <button
                        key={t}
                        onClick={() => setInputB(t)}
                        className={`w-8 h-8 rounded border transition-all ${
                            inputB === t 
                                ? 'border-pink-500 bg-pink-500/20 text-pink-400 font-bold shadow-[0_0_10px_rgba(236,72,153,0.3)]' 
                                : 'border-slate-700 bg-slate-900 text-slate-500 hover:border-slate-600'
                        }`}
                    >
                        {getTritLabel(t)}
                    </button>
                ))}
            </div>
          </div>
        </div>

        {/* GATES COLUMN */}
        <div className="col-span-8 grid grid-cols-1 md:grid-cols-3 gap-2">
            
            {/* NOT Gate */}
            <div className="bg-slate-800/30 rounded border border-slate-700/50 p-2 flex flex-col items-center justify-between relative overflow-hidden group">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-yellow-500/50 to-transparent opacity-50"></div>
                <span className="text-[10px] text-slate-400 font-mono mb-2">NOT A</span>
                <div className="flex items-center gap-2">
                    <TritDisplay val={inputA} size="sm" />
                    <span className="text-slate-600">→</span>
                    <TritDisplay val={ternaryNot(inputA)} size="md" label="OUT" />
                </div>
                <div className="mt-2 text-[9px] text-slate-600 font-mono">INVERT(-A)</div>
            </div>

            {/* AND Gate */}
            <div className="bg-slate-800/30 rounded border border-slate-700/50 p-2 flex flex-col items-center justify-between relative overflow-hidden">
                 <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-blue-500/50 to-transparent opacity-50"></div>
                <span className="text-[10px] text-slate-400 font-mono mb-2">AND (MIN)</span>
                <div className="flex items-center gap-1">
                    <div className="flex flex-col gap-1">
                         <TritDisplay val={inputA} size="sm" />
                         <TritDisplay val={inputB} size="sm" />
                    </div>
                    <span className="text-slate-600">→</span>
                    <TritDisplay val={ternaryAnd(inputA, inputB)} size="md" label="OUT" />
                </div>
                <div className="mt-2 text-[9px] text-slate-600 font-mono">MIN(A, B)</div>
            </div>

            {/* OR Gate */}
            <div className="bg-slate-800/30 rounded border border-slate-700/50 p-2 flex flex-col items-center justify-between relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-orange-500/50 to-transparent opacity-50"></div>
                <span className="text-[10px] text-slate-400 font-mono mb-2">OR (MAX)</span>
                <div className="flex items-center gap-1">
                    <div className="flex flex-col gap-1">
                         <TritDisplay val={inputA} size="sm" />
                         <TritDisplay val={inputB} size="sm" />
                    </div>
                    <span className="text-slate-600">→</span>
                    <TritDisplay val={ternaryOr(inputA, inputB)} size="md" label="OUT" />
                </div>
                <div className="mt-2 text-[9px] text-slate-600 font-mono">MAX(A, B)</div>
            </div>

        </div>
      </div>
    </div>
  );
};

export default TernaryGates;
// Helper type import needed since we use TritState
// We just reuse the import at the top
type TernaryState = TritState;
