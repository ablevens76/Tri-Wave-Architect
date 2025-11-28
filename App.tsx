
import React, { useState } from 'react';
import AOMSimulator from './components/AOMSimulator';
import Controls from './components/Controls';
import E8Visualizer from './components/E8Visualizer';
import Terminal from './components/Terminal';
import TernaryGates from './components/TernaryGates';
import { SimulationState, TritState } from './types';

const App: React.FC = () => {
  const [simState, setSimState] = useState<SimulationState>({
    soundFrequency: 45,
    lightIntensity: 80,
    phase: 0,
    currentTrit: TritState.NEUTRAL,
    wobbleFactor: 0.504
  });

  const handleStateChange = (updates: Partial<SimulationState>) => {
    setSimState(prev => ({ ...prev, ...updates }));
  };

  const handleControlChange = (key: keyof SimulationState, value: number) => {
    setSimState(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 p-4 md:p-8 flex items-center justify-center">
      <div className="max-w-7xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 h-[90vh]">
        
        {/* Left Column: Title & Simulation (7/12) */}
        <div className="lg:col-span-7 flex flex-col gap-4 h-full overflow-y-auto pr-2 scrollbar-thin">
          <header className="border-b border-slate-800 pb-2 flex-none">
            <h1 className="text-3xl md:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500 tracking-tight">
              TRI-WAVE ARCHITECT
            </h1>
            <p className="text-slate-500 mt-1 font-mono text-sm">
              PHONO-PHOTONIC SIMULATION PROTOTYPE // E8 LATTICE INTEGRATION
            </p>
          </header>

          {/* Core Simulator */}
          <section className="flex-none">
            <AOMSimulator 
                state={simState} 
                onStateChange={(updates) => handleStateChange(updates)} 
            />
          </section>

          {/* Controls */}
          <section className="flex-none">
             <Controls state={simState} onChange={handleControlChange} />
          </section>
          
          {/* Logic Gates */}
          <section className="flex-none">
            <TernaryGates inputA={simState.currentTrit} />
          </section>

          {/* Theoretical Graph */}
          <section className="flex-1 min-h-[200px] bg-slate-900/20 rounded-lg border border-slate-800/50 p-4 backdrop-blur-sm">
            <E8Visualizer />
          </section>
        </div>

        {/* Right Column: AI Terminal (5/12) */}
        <div className="lg:col-span-5 h-full min-h-[500px]">
          <Terminal simState={simState} />
        </div>
        
      </div>
    </div>
  );
};

export default App;
