import React from 'react';
import { SimulationState } from '../types';

interface ControlsProps {
  state: SimulationState;
  onChange: (key: keyof SimulationState, value: number) => void;
}

const Controls: React.FC<ControlsProps> = ({ state, onChange }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 bg-slate-900/50 rounded-lg border border-slate-800">
      {/* Sound Control */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
            <label className="text-sm font-medium text-pink-400 uppercase tracking-wider">
                Phonon Frequency (Sound)
            </label>
            <span className="font-mono text-pink-400">{state.soundFrequency} Hz</span>
        </div>
        <input
          type="range"
          min="10"
          max="200"
          value={state.soundFrequency}
          onChange={(e) => onChange('soundFrequency', Number(e.target.value))}
          className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
        />
        <p className="text-xs text-slate-500">Modulates the refractive index of the crystal.</p>
      </div>

      {/* Light Control */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
            <label className="text-sm font-medium text-cyan-400 uppercase tracking-wider">
                Photon Intensity (Light)
            </label>
            <span className="font-mono text-cyan-400">{state.lightIntensity}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={state.lightIntensity}
          onChange={(e) => onChange('lightIntensity', Number(e.target.value))}
          className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
        />
        <p className="text-xs text-slate-500">Controls the amplitude of the input laser beam.</p>
      </div>
    </div>
  );
};

export default Controls;
