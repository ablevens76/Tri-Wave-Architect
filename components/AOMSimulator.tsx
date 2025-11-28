import React, { useEffect, useRef, useState } from 'react';
import { SimulationState, TritState } from '../types';

interface AOMSimulatorProps {
  state: SimulationState;
  onStateChange: (newState: Partial<SimulationState>) => void;
}

const AOMSimulator: React.FC<AOMSimulatorProps> = ({ state, onStateChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();

  // Physics loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      // Clear canvas
      ctx.fillStyle = '#020617'; // slate-950
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const w = canvas.width;
      const h = canvas.height;
      const midY = h / 2;

      // Update Phase
      const phaseSpeed = state.soundFrequency * 0.0005;
      const newPhase = (state.phase + phaseSpeed) % (Math.PI * 2);
      
      // Calculate Wave Parameters based on inputs
      // Frequency slider (0-100) maps to visual wavelength
      const wavelength = 200 - state.soundFrequency; 
      // Intensity slider (0-100) maps to amplitude
      const amplitude = (state.lightIntensity / 100) * (h / 3);

      // --- Draw The "Light" Beam (Carrier) ---
      // The light is the straight path that gets bent by sound
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.2)'; // Cyan-500 low opacity
      ctx.lineWidth = 4;
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.stroke();

      // --- Draw the Acousto-Optic Interaction (The Wave) ---
      ctx.beginPath();
      ctx.strokeStyle = '#06b6d4'; // Cyan-500
      ctx.lineWidth = 2;
      
      // We sample a specific point (the "Detector") to determine the Trit
      const detectorX = w * 0.75; 
      let detectorValue = 0;

      for (let x = 0; x < w; x++) {
        // Simple Sine wave logic for interference pattern
        const y = midY + Math.sin((x * 2 * Math.PI) / wavelength + newPhase) * amplitude;
        
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);

        if (Math.abs(x - detectorX) < 1) {
            detectorValue = y - midY;
        }
      }
      ctx.stroke();

      // --- Draw Detector ---
      ctx.beginPath();
      ctx.moveTo(detectorX, 0);
      ctx.lineTo(detectorX, h);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // --- Calculate Trit State ---
      // Threshold logic: If amplitude at detector is high +, low -, else 0
      // We normalize the value relative to max possible amplitude
      const normalizedVal = detectorValue / (h/3);
      
      let nextTrit = TritState.NEUTRAL;
      if (state.lightIntensity > 10) { // Light must be on
          if (normalizedVal > 0.3) nextTrit = TritState.POSITIVE;
          else if (normalizedVal < -0.3) nextTrit = TritState.NEGATIVE;
      }
      
      // Update parent state (but throttle strictly to avoid React render spam, 
      // in a real app we'd separate visual loop from logic state, here we just sync phase)
      // We only call onStateChange for phase to keep animation smooth
      // The trit calculation is visualized instantly but state update is handled below carefully
      
      // Visualizing the Trit State
      const indicatorY = detectorValue + midY;
      ctx.beginPath();
      ctx.arc(detectorX, midY + detectorValue, 8, 0, Math.PI * 2);
      ctx.fillStyle = nextTrit === 1 ? '#4ade80' : nextTrit === -1 ? '#f87171' : '#94a3b8';
      ctx.fill();

      // Call animation frame
      onStateChange({ phase: newPhase, currentTrit: nextTrit }); 
      animationRef.current = requestAnimationFrame(render);
    };

    animationRef.current = requestAnimationFrame(render);

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [state.soundFrequency, state.lightIntensity]); // Re-bind when controls change, but phase is ref-managed inside effect for smoothness

  return (
    <div className="relative w-full h-64 bg-slate-900 rounded-lg border border-slate-700 overflow-hidden shadow-[0_0_15px_rgba(6,182,212,0.1)]">
        <canvas 
            ref={canvasRef} 
            width={800} 
            height={256} 
            className="w-full h-full"
        />
        <div className="absolute top-4 left-4 bg-slate-950/80 p-2 rounded border border-slate-700 backdrop-blur-sm">
            <h3 className="text-cyan-400 text-xs uppercase tracking-widest font-bold mb-1">AOM Chamber</h3>
            <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Status:</span>
                <span className={`font-mono font-bold ${
                    state.currentTrit === 1 ? 'text-green-400' : 
                    state.currentTrit === -1 ? 'text-red-400' : 'text-slate-400'
                }`}>
                    {state.currentTrit === 1 ? '+1 (Constructive)' : 
                     state.currentTrit === -1 ? '-1 (Destructive)' : '0 (Null)'}
                </span>
            </div>
        </div>
    </div>
  );
};

export default AOMSimulator;
