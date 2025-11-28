import React from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { INITIAL_HARMONICS } from '../constants';

const E8Visualizer: React.FC = () => {
  return (
    <div className="h-full flex flex-col">
       <div className="flex justify-between items-end mb-4 px-2">
            <div>
                <h3 className="text-amber-400 text-xs uppercase tracking-widest font-bold">Lattice Harmonics</h3>
                <p className="text-xs text-slate-500 mt-1">Sequence: 3-6-9-12-9-7-3 (Wobble Factor 0.504)</p>
            </div>
            <div className="text-right">
                 <span className="text-[10px] text-slate-600 border border-slate-700 px-2 py-1 rounded">E8 PROJECTION</span>
            </div>
       </div>
      
      <div className="flex-1 min-h-[200px] w-full bg-slate-900/30 rounded border border-slate-800 p-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={INITIAL_HARMONICS}>
            <defs>
              <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#fbbf24" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis dataKey="step" stroke="#475569" tick={{fontSize: 10}} />
            <YAxis stroke="#475569" tick={{fontSize: 10}} />
            <Tooltip 
                contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }}
                itemStyle={{ color: '#fbbf24' }}
            />
            <Area 
                type="monotone" 
                dataKey="value" 
                stroke="#fbbf24" 
                fillOpacity={1} 
                fill="url(#colorValue)" 
                strokeWidth={2}
                animationDuration={2000}
            />
            <Area 
                type="basis" 
                dataKey="wobble" 
                stroke="#d946ef" 
                strokeDasharray="5 5" 
                fill="none" 
                strokeWidth={1} 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 text-[10px] text-slate-500 text-center">
        The dashed line represents the "Wobble" threshold where geometric pruning occurs.
      </div>
    </div>
  );
};

export default E8Visualizer;
