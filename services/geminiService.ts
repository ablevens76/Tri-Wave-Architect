import { GoogleGenAI } from "@google/genai";
import { GEMINI_MODEL, SYSTEM_INSTRUCTION } from '../constants';
import { SimulationState } from '../types';

let client: GoogleGenAI | null = null;

const getClient = () => {
  if (!client) {
    // API key must be provided via environment variable
    client = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }
  return client;
};

export const generateAnalysis = async (
  prompt: string,
  simState: SimulationState,
  history: string[]
): Promise<string> => {
  const ai = getClient();
  
  // Construct a context-aware prompt
  const context = `
    [Current System State]
    Sound Frequency: ${simState.soundFrequency} Hz
    Light Intensity: ${simState.lightIntensity}%
    Current Trit Output: ${simState.currentTrit}
    Wobble Factor: ${simState.wobbleFactor}
    
    [User Query]
    ${prompt}
  `;

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: context,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
        maxOutputTokens: 500,
      },
    });

    return response.text || "System anomaly. No response data.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Error: Neural link unstable. Unable to perform Look n Twist analysis.";
  }
};
