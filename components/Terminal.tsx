import React, { useState, useEffect, useRef } from 'react';
import { generateAnalysis } from '../services/geminiService';
import { ChatMessage, SimulationState } from '../types';

interface TerminalProps {
  simState: SimulationState;
}

const Terminal: React.FC<TerminalProps> = ({ simState }) => {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<ChatMessage[]>([
    {
      role: 'model',
      content: 'Initialization complete. Phono-Photonic bridge active. Ready for Look n Twist analysis.',
      timestamp: new Date(),
      isSystem: true
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setHistory(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const responseText = await generateAnalysis(
        input, 
        simState, 
        history.map(h => h.content)
    );

    const aiMsg: ChatMessage = {
      role: 'model',
      content: responseText,
      timestamp: new Date(),
    };

    setHistory(prev => [...prev, aiMsg]);
    setIsLoading(false);
  };

  const performQuickCheck = () => {
      setInput("Apply the Look n Twist method to current parameters. Is this noise or signal?");
      // Small timeout to allow state update then trigger send
      setTimeout(() => {
         const btn = document.getElementById('send-btn');
         if(btn) btn.click(); 
      }, 100);
  }

  return (
    <div className="flex flex-col h-full bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900 px-4 py-2 border-b border-slate-800 flex justify-between items-center">
        <h3 className="text-xs font-mono font-bold text-slate-300 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
          TERNARY_CORE_LINK
        </h3>
        <button 
            onClick={performQuickCheck}
            className="text-[10px] bg-slate-800 hover:bg-slate-700 text-cyan-400 px-2 py-1 rounded transition-colors border border-slate-700"
        >
            AUTO_DIAGNOSE
        </button>
      </div>

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-sm">
        {history.map((msg, idx) => (
          <div 
            key={idx} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div 
              className={`max-w-[85%] p-3 rounded-lg border ${
                msg.role === 'user' 
                  ? 'bg-slate-800/50 border-slate-700 text-slate-200' 
                  : 'bg-slate-900/80 border-cyan-900/30 text-cyan-100 shadow-[0_0_10px_rgba(6,182,212,0.05)]'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              <div className="mt-2 text-[10px] opacity-40 flex justify-between">
                <span>{msg.role === 'user' ? 'OPERATOR' : 'CORE_AI'}</span>
                <span>{msg.timestamp.toLocaleTimeString()}</span>
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start animate-pulse">
            <div className="bg-slate-900/80 border border-cyan-900/30 p-3 rounded-lg text-cyan-500 text-xs">
              Calculating Lattice Vectors...
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-3 bg-slate-900 border-t border-slate-800">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Query the lattice..."
            className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-slate-200 text-sm focus:outline-none focus:border-cyan-500 transition-colors placeholder-slate-600 font-mono"
          />
          <button
            id="send-btn"
            onClick={handleSend}
            disabled={isLoading}
            className="bg-cyan-900/30 hover:bg-cyan-900/50 text-cyan-400 border border-cyan-800/50 px-4 py-2 rounded transition-all disabled:opacity-50 text-sm font-bold tracking-wider"
          >
            EXEC
          </button>
        </div>
      </div>
    </div>
  );
};

export default Terminal;
