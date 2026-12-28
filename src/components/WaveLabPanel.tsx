import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeSpectrum, type WindowType } from '../physics/fft.ts';
import {
  beatEnvelopeAmplitude,
  computeCarsonBandwidth,
  computeInterferenceMetrics,
  computeWaveformStats,
  evaluateOscillator,
  evaluateWaveSystem,
  sampleWaveSystem,
  type SynthesisMode,
  type WaveOscillator,
  type WaveSystemConfig,
} from '../physics/waves.ts';

interface WaveLabPanelProps {
  wave: WaveSystemConfig;
  windowType: WindowType;
  onWaveChange: (next: WaveSystemConfig) => void;
  onWindowChange: (next: WindowType) => void;
}

const FFT_SAMPLE_RATE = 8192;
const FFT_SIZE = 2048;

export const WaveLabPanel: React.FC<WaveLabPanelProps> = ({
  wave,
  windowType,
  onWaveChange,
  onWindowChange,
}) => {
  const scopeCanvasRef = useRef<HTMLCanvasElement>(null);
  const lissajousCanvasRef = useRef<HTMLCanvasElement>(null);
  const fftCanvasRef = useRef<HTMLCanvasElement>(null);
  const phaseTimeRef = useRef(0);

  const [paused, setPaused] = useState(false);
  const [timeWindowMs, setTimeWindowMs] = useState(25);
  const [showEnvelope, setShowEnvelope] = useState(true);
  const [maxPlotHz, setMaxPlotHz] = useState(2000);

  const metrics = useMemo(() => computeInterferenceMetrics(wave), [wave]);
  const fftSamples = useMemo(() => sampleWaveSystem(wave, FFT_SIZE, FFT_SAMPLE_RATE, 0), [wave]);
  const stats = useMemo(() => computeWaveformStats(fftSamples), [fftSamples]);
  const spectrum = useMemo(
    () => computeSpectrum(fftSamples, FFT_SAMPLE_RATE, windowType, 6),
    [fftSamples, windowType],
  );
  const carson = useMemo(
    () =>
      computeCarsonBandwidth(
        wave.oscillators[0].frequencyHz,
        wave.oscillators[1].frequencyHz,
        wave.fmIndex,
      ),
    [wave.oscillators, wave.fmIndex],
  );

  // Real-time Oscilloscope + Lissajous Phase Portrait loop (ref-driven, zero React state spam).
  useEffect(() => {
    const scopeCanvas = scopeCanvasRef.current;
    const lissCanvas = lissajousCanvasRef.current;
    if (!scopeCanvas || !lissCanvas) return;
    const sCtx = scopeCanvas.getContext('2d');
    const lCtx = lissCanvas.getContext('2d');
    if (!sCtx || !lCtx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const draw = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!paused && !prefersReduced) {
        // Gentle slow-motion visual phase advance (keeps beating readable).
        phaseTimeRef.current += dtSec * 0.04;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // --- OSCILLOSCOPE ---
      const sRect = scopeCanvas.getBoundingClientRect();
      const sw = Math.max(220, Math.round(sRect.width * dpr));
      const sh = Math.max(120, Math.round(sRect.height * dpr));
      if (scopeCanvas.width !== sw || scopeCanvas.height !== sh) {
        scopeCanvas.width = sw;
        scopeCanvas.height = sh;
      }

      sCtx.fillStyle = '#050811';
      sCtx.fillRect(0, 0, sw, sh);

      // Grid lines
      sCtx.strokeStyle = 'rgba(30, 41, 59, 0.75)';
      sCtx.lineWidth = Math.max(1, dpr * 0.75);
      for (let i = 1; i < 4; i++) {
        const y = (sh * i) / 4;
        sCtx.beginPath();
        sCtx.moveTo(0, y);
        sCtx.lineTo(sw, y);
        sCtx.stroke();
      }
      for (let i = 1; i < 8; i++) {
        const x = (sw * i) / 8;
        sCtx.beginPath();
        sCtx.moveTo(x, 0);
        sCtx.lineTo(x, sh);
        sCtx.stroke();
      }

      const midY = sh * 0.5;
      const winSec = timeWindowMs / 1000;
      const t0 = phaseTimeRef.current;
      const maxScale = Math.max(1.2, wave.oscillators.reduce((acc, o) => acc + (o.enabled ? o.amplitude : 0), 0));
      const yScale = (sh * 0.42) / (wave.mode === 'fm' ? Math.max(1, wave.oscillators[0].amplitude + (wave.oscillators[2].enabled ? wave.oscillators[2].amplitude : 0)) : maxScale);

      // Draw individual oscillators subtly in additive mode
      const pointCount = Math.min(sw, 640);
      if (wave.mode === 'additive') {
        for (const osc of wave.oscillators) {
          if (!osc.enabled || osc.amplitude <= 0) continue;
          sCtx.save();
          sCtx.strokeStyle = osc.color;
          sCtx.globalAlpha = 0.34;
          sCtx.lineWidth = 1.2 * dpr;
          sCtx.beginPath();
          for (let i = 0; i <= pointCount; i++) {
            const frac = i / pointCount;
            const x = frac * sw;
            const y = midY - evaluateOscillator(osc, t0 + frac * winSec) * yScale;
            if (i === 0) sCtx.moveTo(x, y);
            else sCtx.lineTo(x, y);
          }
          sCtx.stroke();
          sCtx.restore();
        }
      }

      // Draw beat envelope for additive pair
      if (showEnvelope && wave.mode === 'additive' && wave.oscillators[0].enabled && wave.oscillators[1].enabled) {
        sCtx.save();
        sCtx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
        sCtx.lineWidth = 1.4 * dpr;
        sCtx.setLineDash([5 * dpr, 4 * dpr]);
        for (const sign of [1, -1]) {
          sCtx.beginPath();
          for (let i = 0; i <= pointCount; i++) {
            const frac = i / pointCount;
            const env = beatEnvelopeAmplitude(wave.oscillators[0], wave.oscillators[1], t0 + frac * winSec);
            const y = midY - sign * env * yScale;
            if (i === 0) sCtx.moveTo(frac * sw, y);
            else sCtx.lineTo(frac * sw, y);
          }
          sCtx.stroke();
        }
        sCtx.restore();
      }

      // Draw resultant superposition trace
      sCtx.save();
      sCtx.strokeStyle = '#67e8f9';
      sCtx.lineWidth = 2.2 * dpr;
      sCtx.shadowColor = 'rgba(34, 211, 238, 0.45)';
      sCtx.shadowBlur = 6 * dpr;
      sCtx.beginPath();
      for (let i = 0; i <= pointCount; i++) {
        const frac = i / pointCount;
        const val = evaluateWaveSystem(wave, t0 + frac * winSec);
        const y = midY - val * yScale;
        if (i === 0) sCtx.moveTo(frac * sw, y);
        else sCtx.lineTo(frac * sw, y);
      }
      sCtx.stroke();
      sCtx.restore();

      // Axis annotation
      sCtx.fillStyle = '#94a3b8';
      sCtx.font = `500 ${Math.round(10 * dpr)}px ui-monospace, monospace`;
      sCtx.fillText(`0 ms`, 8 * dpr, sh - 8 * dpr);
      sCtx.textAlign = 'right';
      sCtx.fillText(`${timeWindowMs} ms window`, sw - 8 * dpr, sh - 8 * dpr);
      sCtx.textAlign = 'left';

      // --- LISSAJOUS PHASE PORTRAIT (x = osc1, y = osc2) ---
      const lRect = lissCanvas.getBoundingClientRect();
      const lw = Math.max(180, Math.round(lRect.width * dpr));
      const lh = Math.max(140, Math.round(lRect.height * dpr));
      if (lissCanvas.width !== lw || lissCanvas.height !== lh) {
        lissCanvas.width = lw;
        lissCanvas.height = lh;
      }

      lCtx.fillStyle = '#050811';
      lCtx.fillRect(0, 0, lw, lh);

      const cx = lw / 2;
      const cy = lh / 2;
      const radius = Math.min(lw, lh) * 0.4;

      // Crosshair axes
      lCtx.strokeStyle = 'rgba(51, 65, 85, 0.65)';
      lCtx.lineWidth = Math.max(1, dpr * 0.75);
      lCtx.beginPath();
      lCtx.moveTo(0, cy);
      lCtx.lineTo(lw, cy);
      lCtx.moveTo(cx, 0);
      lCtx.lineTo(cx, lh);
      lCtx.stroke();

      const o1 = wave.oscillators[0];
      const o2 = wave.oscillators[1];
      const spanSec = 0.06;
      const steps = 680;
      const a1 = Math.max(0.15, o1.amplitude);
      const a2 = Math.max(0.15, o2.amplitude);

      lCtx.save();
      lCtx.strokeStyle = '#a78bfa';
      lCtx.lineWidth = 1.9 * dpr;
      lCtx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = t0 + (i / steps) * spanSec;
        const vx = o1.enabled ? evaluateOscillator(o1, t) / a1 : 0;
        const vy = o2.enabled ? evaluateOscillator(o2, t) / a2 : 0;
        const px = cx + vx * radius;
        const py = cy - vy * radius;
        if (i === 0) lCtx.moveTo(px, py);
        else lCtx.lineTo(px, py);
      }
      lCtx.stroke();
      lCtx.restore();

      // Current tracer dot
      const curX = cx + (o1.enabled ? evaluateOscillator(o1, t0 + spanSec) / a1 : 0) * radius;
      const curY = cy - (o2.enabled ? evaluateOscillator(o2, t0 + spanSec) / a2 : 0) * radius;
      lCtx.fillStyle = '#34d399';
      lCtx.beginPath();
      lCtx.arc(curX, curY, 4 * dpr, 0, Math.PI * 2);
      lCtx.fill();

      lCtx.fillStyle = '#94a3b8';
      lCtx.font = `600 ${Math.round(10 * dpr)}px ui-monospace, monospace`;
      lCtx.fillText(`Ratio ${metrics.lissajousRatioLabel}`, 8 * dpr, 16 * dpr);

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [wave, paused, timeWindowMs, showEnvelope, metrics.lissajousRatioLabel]);

  // FFT Spectrum Canvas (static deterministic redraw when spectrum or plot range changes).
  useEffect(() => {
    const canvas = fftCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawFft = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.round(rect.width * dpr));
      const h = Math.max(120, Math.round(rect.height * dpr));
      canvas.width = w;
      canvas.height = h;

      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, w, h);

      const padL = 42 * dpr;
      const padR = 14 * dpr;
      const padT = 14 * dpr;
      const padB = 26 * dpr;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const minDb = -90;
      const maxDb = 6;

      // Horizontal dB grid
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.8)';
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 ${Math.round(9.5 * dpr)}px ui-monospace, monospace`;
      ctx.lineWidth = Math.max(1, dpr * 0.75);
      for (const db of [0, -24, -48, -72]) {
        const y = padT + ((maxDb - db) / (maxDb - minDb)) * plotH;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.textAlign = 'right';
        ctx.fillText(`${db} dB`, padL - 6 * dpr, y + 3 * dpr);
      }

      // Frequency ticks
      const tickCount = 5;
      ctx.textAlign = 'center';
      for (let i = 0; i <= tickCount; i++) {
        const f = (maxPlotHz * i) / tickCount;
        const x = padL + (i / tickCount) * plotW;
        ctx.fillText(`${Math.round(f)}`, x, h - 8 * dpr);
      }

      // Spectrum filled path
      const bins = spectrum.frequenciesHz.length;
      ctx.beginPath();
      let started = false;
      for (let k = 0; k < bins; k++) {
        const f = spectrum.frequenciesHz[k] ?? 0;
        if (f > maxPlotHz) break;
        const db = Math.max(minDb, Math.min(maxDb, spectrum.dbfs[k] ?? minDb));
        const x = padL + (f / maxPlotHz) * plotW;
        const y = padT + ((maxDb - db) / (maxDb - minDb)) * plotH;
        if (!started) {
          ctx.moveTo(x, padT + plotH);
          ctx.lineTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      if (started) {
        ctx.lineTo(padL + plotW, padT + plotH);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        grad.addColorStop(0, 'rgba(34, 211, 238, 0.42)');
        grad.addColorStop(1, 'rgba(34, 211, 238, 0.03)');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.6 * dpr;
        ctx.beginPath();
        for (let k = 0; k < bins; k++) {
          const f = spectrum.frequenciesHz[k] ?? 0;
          if (f > maxPlotHz) break;
          const db = Math.max(minDb, Math.min(maxDb, spectrum.dbfs[k] ?? minDb));
          const x = padL + (f / maxPlotHz) * plotW;
          const y = padT + ((maxDb - db) / (maxDb - minDb)) * plotH;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Highlight parabolic peak markers
      for (const p of spectrum.peaks.slice(0, 4)) {
        if (p.frequencyHz > maxPlotHz) continue;
        const x = padL + (p.frequencyHz / maxPlotHz) * plotW;
        const db = Math.max(minDb, Math.min(maxDb, p.dbfs));
        const y = padT + ((maxDb - db) / (maxDb - minDb)) * plotH;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(x, y, 3.2 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = x > w - 65 * dpr ? 'right' : 'left';
        ctx.fillText(
          `${p.frequencyHz.toFixed(1)}Hz`,
          x + (x > w - 65 * dpr ? -5 * dpr : 5 * dpr),
          Math.max(padT + 10 * dpr, y - 5 * dpr),
        );
      }
    };

    const observer = new ResizeObserver(drawFft);
    observer.observe(canvas);
    drawFft();
    return () => observer.disconnect();
  }, [spectrum, maxPlotHz]);

  const updateOsc = (index: 0 | 1 | 2, patch: Partial<WaveOscillator>) => {
    const next = [...wave.oscillators] as [WaveOscillator, WaveOscillator, WaveOscillator];
    next[index] = { ...next[index], ...patch };
    onWaveChange({ ...wave, oscillators: next });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Oscillators Control Deck */}
      <section className="panel-card" aria-label="Three-Oscillator Controls">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-cyan" />
            Coupled Wave Oscillators
          </h2>
          <div className="btn-group" style={{ alignItems: 'center' }}>
            {(['additive', 'fm'] as SynthesisMode[]).map((m) => (
              <button
                key={m}
                type="button"
                className={`btn btn-sm ${wave.mode === m ? 'btn-primary' : ''}`}
                aria-pressed={wave.mode === m}
                onClick={() => onWaveChange({ ...wave, mode: m })}
              >
                {m === 'additive' ? 'Additive Superposition' : 'FM / Phase Modulation'}
              </button>
            ))}
            <button
              type="button"
              className={`btn btn-sm ${paused ? 'btn-warn' : ''}`}
              aria-pressed={paused}
              onClick={() => setPaused((v) => !v)}
            >
              {paused ? 'Resume Scope' : 'Freeze Scope'}
            </button>
          </div>
        </div>

        {wave.mode === 'fm' && (
          <div className="callout">
            <strong>FM Mode Active:</strong> Osc 2 modulates Osc 1&apos;s instantaneous phase with
            modulation index β = <strong>{wave.fmIndex.toFixed(2)}</strong>. Carson&apos;s rule
            bandwidth ≈ <strong>{carson.carsonBandwidthHz.toFixed(1)} Hz</strong> around{' '}
            {wave.oscillators[0].frequencyHz.toFixed(1)} Hz.
            <div className="control-group" style={{ marginTop: 8 }}>
              <div className="control-row">
                <label htmlFor="fm-index" className="control-label">
                  Modulation Index β (rad)
                </label>
                <span className="control-val">{wave.fmIndex.toFixed(2)}</span>
              </div>
              <input
                id="fm-index"
                type="range"
                min={0}
                max={8}
                step={0.05}
                value={wave.fmIndex}
                onChange={(e) => onWaveChange({ ...wave, fmIndex: Number(e.target.value) })}
              />
            </div>
          </div>
        )}

        <div className="grid-3">
          {wave.oscillators.map((osc, idx) => {
            const safeIdx = idx as 0 | 1 | 2;
            return (
              <div key={osc.id} className={`osc-card ${osc.enabled ? '' : 'disabled'}`}>
                <div className="control-row">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.8rem' }}>
                    <span className="dot" style={{ background: osc.color }} />
                    {osc.label}
                  </span>
                  <button
                    type="button"
                    className={`btn btn-sm ${osc.enabled ? 'btn-active' : ''}`}
                    aria-pressed={osc.enabled}
                    onClick={() => updateOsc(safeIdx, { enabled: !osc.enabled })}
                  >
                    {osc.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="control-group">
                  <div className="control-row">
                    <label htmlFor={`osc-${osc.id}-freq`} className="control-label">Frequency</label>
                    <span className="control-val">{osc.frequencyHz.toFixed(1)} Hz</span>
                  </div>
                  <input
                    id={`osc-${osc.id}-freq`}
                    type="range"
                    min={40}
                    max={1800}
                    step={0.5}
                    value={osc.frequencyHz}
                    onChange={(e) => updateOsc(safeIdx, { frequencyHz: Number(e.target.value) })}
                  />
                </div>

                <div className="control-group">
                  <div className="control-row">
                    <label htmlFor={`osc-${osc.id}-amp`} className="control-label">Amplitude</label>
                    <span className="control-val">{osc.amplitude.toFixed(2)}</span>
                  </div>
                  <input
                    id={`osc-${osc.id}-amp`}
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={osc.amplitude}
                    onChange={(e) => updateOsc(safeIdx, { amplitude: Number(e.target.value) })}
                  />
                </div>

                <div className="control-group">
                  <div className="control-row">
                    <label htmlFor={`osc-${osc.id}-phase`} className="control-label">Phase φ</label>
                    <span className="control-val">{osc.phaseDeg.toFixed(0)}°</span>
                  </div>
                  <input
                    id={`osc-${osc.id}-phase`}
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={osc.phaseDeg}
                    onChange={(e) => updateOsc(safeIdx, { phaseDeg: Number(e.target.value) })}
                  />
                </div>

                <div className="control-group">
                  <div className="control-row">
                    <label htmlFor={`osc-${osc.id}-damp`} className="control-label">Damping γ</label>
                    <span className="control-val">{osc.dampingPerSec.toFixed(1)} s⁻¹</span>
                  </div>
                  <input
                    id={`osc-${osc.id}-damp`}
                    type="range"
                    min={0}
                    max={8}
                    step={0.1}
                    value={osc.dampingPerSec}
                    onChange={(e) => updateOsc(safeIdx, { dampingPerSec: Number(e.target.value) })}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Scope + Lissajous Row */}
      <div className="grid-2">
        <section className="panel-card" aria-label="Waveform Superposition Oscilloscope">
          <div className="panel-header">
            <h2 className="panel-title">
              <span className="dot dot-cyan" />
              Superposition Scope &amp; Beat Envelope
            </h2>
            <div className="btn-group" style={{ alignItems: 'center' }}>
              <label className="control-label" htmlFor="scope-win" style={{ fontSize: '0.72rem' }}>
                Span
              </label>
              <select
                id="scope-win"
                value={timeWindowMs}
                onChange={(e) => setTimeWindowMs(Number(e.target.value))}
              >
                <option value={10}>10 ms</option>
                <option value={25}>25 ms</option>
                <option value={60}>60 ms</option>
                <option value={250}>250 ms (Beats)</option>
              </select>
              <button
                type="button"
                className={`btn btn-sm ${showEnvelope ? 'btn-primary' : ''}`}
                aria-pressed={showEnvelope}
                onClick={() => setShowEnvelope((v) => !v)}
              >
                Envelope
              </button>
            </div>
          </div>

          <div className="canvas-frame canvas-scope">
            <canvas ref={scopeCanvasRef} aria-label="Time-domain wave superposition oscilloscope" />
          </div>

          <div className="grid-3" style={{ gap: 8 }}>
            <div className="metric-pill">
              <span className="metric-label">Beat f_beat</span>
              <span className="metric-value">
                {metrics.beatFrequencyHz !== null ? `${metrics.beatFrequencyHz.toFixed(2)} Hz` : '—'}
              </span>
            </div>
            <div className="metric-pill">
              <span className="metric-label">Phasor Coherence</span>
              <span className="metric-value">{(metrics.coherenceRatio * 100).toFixed(1)}%</span>
            </div>
            <div className="metric-pill">
              <span className="metric-label">Michelson Visibility</span>
              <span className="metric-value">
                {metrics.michelsonVisibility !== null ? metrics.michelsonVisibility.toFixed(3) : '—'}
              </span>
            </div>
          </div>
        </section>

        <section className="panel-card" aria-label="Lissajous Phase Portrait">
          <div className="panel-header">
            <h2 className="panel-title">
              <span className="dot dot-violet" />
              Lissajous Portrait (Osc 1 vs 2)
            </h2>
            <span className="badge badge-info">{metrics.lissajousRatioLabel}</span>
          </div>
          <div className="canvas-frame canvas-lissajous">
            <canvas ref={lissajousCanvasRef} aria-label="Lissajous phase portrait plotting oscillator 1 against oscillator 2" />
          </div>
          <div className="grid-equal" style={{ gap: 8 }}>
            <div className="metric-pill">
              <span className="metric-label">RMS / Peak</span>
              <span className="metric-value" style={{ fontSize: '0.88rem' }}>
                {stats.rms.toFixed(3)} / {stats.peak.toFixed(3)}
              </span>
            </div>
            <div className="metric-pill">
              <span className="metric-label">Crest Factor</span>
              <span className="metric-value" style={{ fontSize: '0.88rem' }}>
                {stats.crestFactor.toFixed(3)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* FFT Spectrum Analyzer */}
      <section className="panel-card" aria-label="Cooley-Tukey Radix-2 FFT Analyzer">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-amber" />
            Radix-2 Cooley–Tukey FFT Spectrum (N={FFT_SIZE}, fs={FFT_SAMPLE_RATE} Hz)
          </h2>
          <div className="btn-group" style={{ alignItems: 'center' }}>
            <span className={`badge ${spectrum.parsevalRelativeError < 1e-10 ? 'badge-pass' : 'badge-warn'}`}>
              Parseval err: {spectrum.parsevalRelativeError.toExponential(1)}
            </span>
            <select
              aria-label="FFT Window Function"
              value={windowType}
              onChange={(e) => onWindowChange(e.target.value as WindowType)}
            >
              <option value="hann">Hann Window</option>
              <option value="hamming">Hamming Window</option>
              <option value="blackman">Blackman Window</option>
              <option value="rectangular">Rectangular (No Window)</option>
            </select>
            <select
              aria-label="Spectrum Frequency Range"
              value={maxPlotHz}
              onChange={(e) => setMaxPlotHz(Number(e.target.value))}
            >
              <option value={1000}>0 – 1 kHz</option>
              <option value={2000}>0 – 2 kHz</option>
              <option value={4096}>0 – Nyquist (4.096 kHz)</option>
            </select>
          </div>
        </div>

        <div className="canvas-frame canvas-fft">
          <canvas ref={fftCanvasRef} aria-label="FFT magnitude spectrum analyzer plot" />
        </div>

        {spectrum.nyquistWarning && (
          <div className="callout callout-warn" role="alert">
            Detected frequency peak approaches Nyquist ({FFT_SAMPLE_RATE / 2} Hz). Higher harmonics
            may alias back into lower frequency bins.
          </div>
        )}

        <div className="btn-group">
          {spectrum.peaks.length === 0 ? (
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              No active spectral peaks above threshold.
            </span>
          ) : (
            spectrum.peaks.map((p) => (
              <span key={p.bin} className="badge">
                {p.frequencyHz.toFixed(2)} Hz · {p.dbfs.toFixed(1)} dBFS
              </span>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
