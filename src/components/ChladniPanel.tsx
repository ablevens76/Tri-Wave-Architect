import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildChladniSvg,
  CHLADNI_PRESETS,
  chladniDisplacement,
  type ChladniParams,
  type ChladniSign,
  clampMode,
  createGrainField,
  createSeededRng,
  estimatePlateFrequencyHz,
  extractNodalSegments,
  isDegenerateZeroMode,
  PLATE_MATERIALS,
  type PlateMaterialId,
  stepGrainField,
} from '../physics/chladni.ts';
import { downloadTextFile } from '../utils/download.ts';

interface ChladniPanelProps {
  params: ChladniParams;
  onChange: (next: ChladniParams) => void;
  onSendFrequencyToOsc1: (freqHz: number) => void;
}

type ViewMode = 'hybrid' | 'grains' | 'field';

const GRAIN_COUNT = 2600;

export const ChladniPanel: React.FC<ChladniPanelProps> = ({
  params,
  onChange,
  onSendFrequencyToOsc1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const grainRef = useRef(createGrainField(GRAIN_COUNT, 1337));
  const rngRef = useRef(createSeededRng(2026));
  const heatmapRef = useRef<HTMLCanvasElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const [scatterTick, setScatterTick] = useState(0);

  const [viewMode, setViewMode] = useState<ViewMode>('hybrid');
  const [exciteRunning, setExciteRunning] = useState(true);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [meanNodeDist, setMeanNodeDist] = useState<number>(0);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const degenerate = isDegenerateZeroMode(params.n, params.m, params.sign);
  const estFreqHz = useMemo(
    () => estimatePlateFrequencyHz(params.n, params.m, params.material),
    [params.n, params.m, params.material],
  );
  const vectorSegmentCount = useMemo(
    () => extractNodalSegments(params.n, params.m, params.sign, 64).length,
    [params.n, params.m, params.sign],
  );

  // Precompute displacement heatmap offscreen whenever (n, m, sign) changes.
  useEffect(() => {
    const res = 220;
    const off = document.createElement('canvas');
    off.width = res;
    off.height = res;
    const ctx = off.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(res, res);
    const data = img.data;

    for (let iy = 0; iy < res; iy++) {
      const y = iy / (res - 1);
      for (let ix = 0; ix < res; ix++) {
        const x = ix / (res - 1);
        const z = chladniDisplacement(x, y, params.n, params.m, params.sign);
        const norm = z * 0.5; // [-1, 1]
        const absZ = Math.abs(norm);
        const nodalGlow = Math.exp(-(absZ * absZ) * 46);

        let r = 8;
        let g = 14;
        let b = 28;
        if (norm >= 0) {
          r += Math.round(norm * 24);
          g += Math.round(norm * 145);
          b += Math.round(norm * 195);
        } else {
          const p = -norm;
          r += Math.round(p * 190);
          g += Math.round(p * 95);
          b += Math.round(p * 28);
        }

        // Crisp luminous zero-line highlight
        r = Math.min(255, Math.round(r * (1 - nodalGlow * 0.45) + 165 * nodalGlow * 0.65));
        g = Math.min(255, Math.round(g * (1 - nodalGlow * 0.35) + 243 * nodalGlow * 0.75));
        b = Math.min(255, Math.round(b * (1 - nodalGlow * 0.3) + 252 * nodalGlow * 0.8));

        const idx = (iy * res + ix) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    heatmapRef.current = off;
  }, [params.n, params.m, params.sign]);

  // Main animation loop (grain migration + crisp DPR canvas draw).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let frameCount = 0;
    let disposed = false;
    const shouldAnimate = exciteRunning && !prefersReduced && viewMode !== 'field' && !degenerate;

    const renderFrame = () => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.round(rect.width * dpr));
      const h = Math.max(200, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      if (shouldAnimate) {
        const res = stepGrainField(grainRef.current, params.n, params.m, params.sign, rngRef.current);
        if (frameCount % 12 === 0) {
          setMeanNodeDist(res.meanAbsZ);
        }
      }

      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, w, h);

      const pad = Math.round(16 * dpr);
      const drawW = w - pad * 2;
      const drawH = h - pad * 2;

      if (heatmapRef.current && (viewMode === 'field' || viewMode === 'hybrid')) {
        ctx.save();
        ctx.globalAlpha = viewMode === 'field' ? 1 : 0.48;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(heatmapRef.current, pad, pad, drawW, drawH);
        ctx.restore();
      }

      if (viewMode === 'grains' || viewMode === 'hybrid') {
        const grains = grainRef.current;
        const grainSize = Math.max(1.2, 1.85 * dpr);
        ctx.fillStyle = viewMode === 'hybrid' ? 'rgba(248, 250, 252, 0.9)' : 'rgba(251, 191, 36, 0.92)';
        for (let i = 0; i < grains.count; i++) {
          const gx = pad + (grains.x[i] ?? 0.5) * drawW;
          const gy = pad + (grains.y[i] ?? 0.5) * drawH;
          ctx.fillRect(gx - grainSize * 0.5, gy - grainSize * 0.5, grainSize, grainSize);
        }
      }

      // Plate border frame
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.strokeRect(pad, pad, drawW, drawH);

      if (degenerate) {
        ctx.fillStyle = 'rgba(5, 8, 17, 0.72)';
        ctx.fillRect(pad, h * 0.42, drawW, h * 0.16);
        ctx.fillStyle = '#fcd34d';
        ctx.font = `600 ${Math.round(13 * dpr)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText('Z(x, y) ≡ 0 (Trivial zero mode: n = m with sign −)', w / 2, h / 2 + 4 * dpr);
      }

      frameCount++;
      if (shouldAnimate) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const observer = new ResizeObserver(() => {
      if (!shouldAnimate) renderFrame();
    });
    observer.observe(canvas);

    renderFrame();
    return () => {
      disposed = true;
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [params.n, params.m, params.sign, viewMode, exciteRunning, degenerate, scatterTick]);

  const handleScatter = () => {
    const nextSeed = (grainRef.current.seed + 7919) >>> 0;
    grainRef.current = createGrainField(GRAIN_COUNT, nextSeed);
    rngRef.current = createSeededRng(nextSeed + 17);
    setScatterTick((t) => t + 1);
  };

  const handleExportSvg = () => {
    const svg = buildChladniSvg(params, 720, 96);
    const signName = params.sign === 1 ? 'plus' : 'minus';
    downloadTextFile(`chladni-${params.n}x${params.m}-${signName}.svg`, svg, 'image/svg+xml;charset=utf-8');
    setExportStatus(`Exported chladni-${params.n}x${params.m}-${signName}.svg`);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setExportStatus(null), 2800);
  };

  const mat = PLATE_MATERIALS[params.material];
  const roundedPlateHz = Math.round(estFreqHz * 10) / 10;

  return (
    <div className="grid-2">
      <section className="panel-card" aria-label="2D Chladni Plate Simulation">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-cyan" />
            2D Chladni Square Plate Eigenmodes
          </h2>
          <div className="btn-group">
            {(['hybrid', 'grains', 'field'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn btn-sm ${viewMode === mode ? 'btn-primary' : ''}`}
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
              >
                {mode === 'hybrid' ? 'Hybrid' : mode === 'grains' ? 'Sand Grains' : 'Field Map'}
              </button>
            ))}
          </div>
        </div>

        <div className="canvas-frame canvas-square">
          <canvas
            ref={canvasRef}
            aria-label={`Chladni plate nodal pattern for mode (${params.n}, ${params.m}) sign ${params.sign === 1 ? 'plus' : 'minus'}`}
          />
        </div>

        <div className="btn-group" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="btn-group">
            <button
              type="button"
              className={`btn btn-sm ${exciteRunning ? 'btn-active' : ''}`}
              aria-pressed={exciteRunning}
              onClick={() => setExciteRunning((v) => !v)}
            >
              {exciteRunning ? 'Pause Vibration' : 'Excite Plate'}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleScatter}>
              Re-Scatter Sand
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSendFrequencyToOsc1(roundedPlateHz)}
              title="Set Wave Lab Oscillator 1 to estimated plate eigenfrequency"
            >
              Send {estFreqHz.toFixed(1)} Hz → Osc 1
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleExportSvg}
            disabled={degenerate}
          >
            Export Vector SVG
          </button>
        </div>

        {exportStatus && (
          <div className="callout" role="status">
            {exportStatus} — Marching Squares extracted clean laser-/plotter-ready paths.
          </div>
        )}
      </section>

      <aside className="panel-card" aria-label="Chladni Controls and Physics">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-amber" />
            Modal Controls &amp; Plate Scaling
          </h2>
          <span className={`badge ${degenerate ? 'badge-warn' : 'badge-pass'}`}>
            {degenerate ? 'Zero Mode' : `(${params.n}, ${params.m}) ${params.sign === 1 ? '+' : '−'}`}
          </span>
        </div>

        <div className="formula-box">
          Z(x,y) = cos({params.n}πx)cos({params.m}πy) {params.sign === 1 ? '+' : '−'} cos({params.m}πx)cos({params.n}πy) = 0
        </div>

        {degenerate && (
          <div className="callout callout-warn" role="alert">
            When n = m and sign is (−), both cosine products are identical and cancel to zero
            everywhere. Switch sign to (+) or pick distinct mode numbers.
          </div>
        )}

        <div className="control-group">
          <div className="control-row">
            <label className="control-label" htmlFor="chladni-n">
              Mode Index n
            </label>
            <span className="control-val">{params.n}</span>
          </div>
          <input
            id="chladni-n"
            type="range"
            min={1}
            max={12}
            step={1}
            value={params.n}
            onChange={(e) => onChange({ ...params, n: clampMode(Number(e.target.value)) })}
          />
        </div>

        <div className="control-group">
          <div className="control-row">
            <label className="control-label" htmlFor="chladni-m">
              Mode Index m
            </label>
            <span className="control-val">{params.m}</span>
          </div>
          <input
            id="chladni-m"
            type="range"
            min={1}
            max={12}
            step={1}
            value={params.m}
            onChange={(e) => onChange({ ...params, m: clampMode(Number(e.target.value)) })}
          />
        </div>

        <div className="control-group">
          <span className="control-label">Superposition Parity (Symmetry Sign)</span>
          <div className="btn-group">
            {([1, -1] as ChladniSign[]).map((s) => (
              <button
                key={s}
                type="button"
                className={`btn btn-sm ${params.sign === s ? 'btn-primary' : ''}`}
                aria-pressed={params.sign === s}
                onClick={() => onChange({ ...params, sign: s })}
              >
                {s === 1 ? '+ Symmetric (Z(x,y) = Z(y,x))' : '− Antisymmetric (Diag Node)'}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <label className="control-label" htmlFor="plate-material">
            Square Plate Material (Kirchhoff–Love Dispersion)
          </label>
          <select
            id="plate-material"
            value={params.material}
            onChange={(e) => onChange({ ...params, material: e.target.value as PlateMaterialId })}
          >
            {Object.values(PLATE_MATERIALS).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} ({(m.sideLengthM * 100).toFixed(0)} cm × {(m.thicknessM * 1000).toFixed(1)} mm)
              </option>
            ))}
          </select>
        </div>

        <div className="grid-equal" style={{ gap: 8 }}>
          <div className="metric-pill">
            <span className="metric-label">Est. Eigenfrequency</span>
            <span className="metric-value">{estFreqHz.toFixed(1)} Hz</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">SVG Nodal Segments</span>
            <span className="metric-value">{vectorSegmentCount}</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Young&apos;s Modulus E</span>
            <span className="metric-value">{(mat.youngsModulusPa / 1e9).toFixed(1)} GPa</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Grain Settling ⟨|Z|⟩</span>
            <span className="metric-value">{meanNodeDist.toFixed(3)}</span>
          </div>
        </div>

        <div className="control-group">
          <span className="control-label">Iconic Eigenmode Presets</span>
          <div className="btn-group">
            {CHLADNI_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="btn btn-sm"
                title={preset.description}
                onClick={() =>
                  onChange({ ...params, n: preset.n, m: preset.m, sign: preset.sign })
                }
              >
                {preset.label} ({preset.n},{preset.m}){preset.sign === 1 ? '+' : '−'}
              </button>
            ))}
          </div>
        </div>

        <div className="callout">
          <strong>Model Transparency:</strong> Exact free-edge square-plate modes couple bending
          axes through Poisson&apos;s ratio ν = {mat.poissonRatio.toFixed(2)}. This simulation uses
          the standard cosine superposition approximation, and exports exact zero-level iso-contours
          via saddle-disambiguated Marching Squares (ideal for laser etching, CNC speaker grilles,
          and pen plotters).
        </div>
      </aside>
    </div>
  );
};
