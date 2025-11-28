export enum TritState {
  POSITIVE = 1,
  NEUTRAL = 0,
  NEGATIVE = -1,
}

export interface SimulationState {
  soundFrequency: number; // Hz representation (simulated)
  lightIntensity: number; // 0-100%
  phase: number;
  currentTrit: TritState;
  wobbleFactor: number; // The 0.504 coefficient
}

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
  timestamp: Date;
  isSystem?: boolean;
}

export interface HarmonicDataPoint {
  step: number;
  value: number;
  wobble: number;
}
