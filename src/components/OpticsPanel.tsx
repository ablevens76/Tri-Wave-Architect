import React, { useMemo } from 'react';
import {
  cie1931ColorMatch,
  clampOctaveFold,
  clampWavelengthNm,
  computeOpticalFold,
  MAX_VISIBLE_NM,
  MIN_VISIBLE_NM,
  SPECTRAL_LANDMARKS,
  wavelengthToSrgb,
} from '../physics/optics.ts';

interface OpticsPanelProps {
  wavelengthNm: number;
  octaveFold: number;
  onWavelengthChange: (nm: number) => void;
  onOctaveFoldChange: (k: number) => void;
  onSendFrequencyToOsc1: (freqHz: number) => void;
}

export const OpticsPanel: React.FC<OpticsPanelProps> = ({
  wavelengthNm,
  octaveFold,
  onWavelengthChange,
  onOctaveFoldChange,
  onSendFrequencyToOsc1,
}) => {
  const result = useMemo(
    () => computeOpticalFold(wavelengthNm, octaveFold),
    [wavelengthNm, octaveFold],
  );

  // Build accurate CSS gradient directly from our CIE 1931 -> sRGB engine.
  const spectrumGradient = useMemo(() => {
    const stops: string[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const nm = MIN_VISIBLE_NM + ((MAX_VISIBLE_NM - MIN_VISIBLE_NM) * i) / steps;
      const pct = ((i / steps) * 100).toFixed(1);
      stops.push(`${wavelengthToSrgb(nm).hex} ${pct}%`);
    }
    return `linear-gradient(90deg, ${stops.join(', ')})`;
  }, []);

  const markerPct =
    ((result.wavelengthNm - MIN_VISIBLE_NM) / (MAX_VISIBLE_NM - MIN_VISIBLE_NM)) * 100;

  // Compute CIE 1931 spectral locus path dynamically from our Wyman (2013) engine.
  const locusPath = useMemo(() => {
    const pts: string[] = [];
    for (let nm = MIN_VISIBLE_NM; nm <= MAX_VISIBLE_NM; nm += 5) {
      const { x, y } = cie1931ColorMatch(nm);
      const sx = (26 + x * 200).toFixed(1);
      const sy = (176 - y * 176).toFixed(1);
      pts.push(`${nm === MIN_VISIBLE_NM ? 'M' : 'L'}${sx},${sy}`);
    }
    return `${pts.join(' ')} Z`;
  }, []);

  const handleBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const nm = MIN_VISIBLE_NM + frac * (MAX_VISIBLE_NM - MIN_VISIBLE_NM);
    onWavelengthChange(Math.round(nm * 10) / 10);
  };

  const centsStr = `${result.pitch.centsOffset >= 0 ? '+' : ''}${result.pitch.centsOffset.toFixed(1)} ¢`;
  const roundedAudioHz = Math.round(result.foldedAudioHz * 10) / 10;

  return (
    <div className="grid-2">
      <section className="panel-card" aria-label="Optical Spectrum and Octave Folding">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-cyan" />
            Visible Spectrum → Acoustic Octave-Folding Bridge
          </h2>
          <span className="badge badge-info">
            {result.spectralBandLabel} · {result.srgb.hex}
          </span>
        </div>

        <div
          className="spectrum-bar-wrap"
          style={{ background: spectrumGradient }}
          onClick={handleBarClick}
          role="presentation"
          title="Click anywhere along the visible spectrum to select wavelength"
        >
          <div className="spectrum-marker" style={{ left: `${markerPct}%` }} />
        </div>

        <div className="control-row" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          <span className="mono">380 nm (788.9 THz)</span>
          <span className="mono">Click bar or drag slider</span>
          <span className="mono">750 nm (399.7 THz)</span>
        </div>

        <div className="control-group">
          <div className="control-row">
            <label htmlFor="opt-lambda" className="control-label">
              Electromagnetic Wavelength λ (nm)
            </label>
            <span className="control-val">{result.wavelengthNm.toFixed(1)} nm</span>
          </div>
          <input
            id="opt-lambda"
            type="range"
            min={MIN_VISIBLE_NM}
            max={MAX_VISIBLE_NM}
            step={0.5}
            value={result.wavelengthNm}
            onChange={(e) => onWavelengthChange(clampWavelengthNm(Number(e.target.value)))}
          />
        </div>

        <div className="control-group">
          <div className="control-row">
            <label htmlFor="opt-fold" className="control-label">
              Octave-Downscaling Factor k (f_audio = ν · 2⁻ᵏ)
            </label>
            <span className="control-val">
              k = {result.octaveFoldFactor} (÷ {result.scaleDivisor.toExponential(3)})
            </span>
          </div>
          <input
            id="opt-fold"
            type="range"
            min={38}
            max={42}
            step={1}
            value={result.octaveFoldFactor}
            onChange={(e) => onOctaveFoldChange(clampOctaveFold(Number(e.target.value)))}
          />
        </div>

        <div className="formula-box">
          ν = c / λ = {result.opticalFrequencyThz.toFixed(3)} THz &nbsp;→&nbsp; ν · 2^(-{result.octaveFoldFactor}) ={' '}
          {result.foldedAudioHz.toFixed(2)} Hz ({result.pitch.label}, {centsStr})
        </div>

        <div className="btn-group">
          {SPECTRAL_LANDMARKS.map((mark) => (
            <button
              key={mark.label}
              type="button"
              className={`btn btn-sm ${Math.abs(result.wavelengthNm - mark.wavelengthNm) < 0.8 ? 'btn-primary' : ''}`}
              onClick={() => onWavelengthChange(mark.wavelengthNm)}
            >
              <span
                className="swatch-dot"
                style={{ backgroundColor: wavelengthToSrgb(mark.wavelengthNm).hex }}
              />
              {mark.label}
            </button>
          ))}
        </div>

        <div className="btn-group">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSendFrequencyToOsc1(roundedAudioHz)}
          >
            Route {result.foldedAudioHz.toFixed(1)} Hz → Wave Lab Osc 1
          </button>
        </div>

        <div className="callout">
          <strong>Scientific Honesty Note:</strong> Visible light consists of transverse
          electromagnetic photons traveling at <em>c</em> = 299,792,458 m/s in vacuum. Audible sound
          consists of longitudinal mechanical pressure waves traveling at ~343.2 m/s in 20 °C air.
          Multiplying by 2<sup>−{result.octaveFoldFactor}</sup> is a transparent mathematical
          sonification mapping — <em>not</em> a physical equivalence, resonance cure, or healing
          frequency.
        </div>
      </section>

      <aside className="panel-card" aria-label="Optical Telemetry and CIE 1931 Coordinates">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-violet" />
            Exact Physical Readout
          </h2>
        </div>

        <div
          style={{
            height: 76,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-strong)',
            background: `linear-gradient(135deg, ${result.srgb.hex}, #050811 180%)`,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            padding: '10px 14px',
          }}
        >
          <span
            className="mono"
            style={{
              fontWeight: 700,
              fontSize: '0.9rem',
              background: 'rgba(5, 8, 17, 0.72)',
              padding: '2px 8px',
              borderRadius: 6,
            }}
          >
            {result.wavelengthNm.toFixed(1)} nm · {result.srgb.hex}
          </span>
          <span
            className="mono"
            style={{
              fontSize: '0.78rem',
              background: 'rgba(5, 8, 17, 0.72)',
              padding: '2px 8px',
              borderRadius: 6,
            }}
          >
            RGB({result.srgb.r}, {result.srgb.g}, {result.srgb.b})
          </span>
        </div>

        <div className="grid-equal" style={{ gap: 8 }}>
          <div className="metric-pill">
            <span className="metric-label">Optical Freq ν</span>
            <span className="metric-value">{result.opticalFrequencyThz.toFixed(2)} THz</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Photon Energy hν</span>
            <span className="metric-value">{result.photonEnergyEv.toFixed(3)} eV</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Wavenumber 1/λ</span>
            <span className="metric-value">{Math.round(result.wavenumberCmInv)} cm⁻¹</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Folded Audio Pitch</span>
            <span className="metric-value">
              {result.foldedAudioHz.toFixed(1)} Hz ({result.pitch.label})
            </span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">12-TET Deviation</span>
            <span className="metric-value">{centsStr}</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Air Acoustic λ</span>
            <span className="metric-value">{result.acousticWavelengthAirM.toFixed(3)} m</span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">CIE 1931 (x, y)</span>
            <span className="metric-value" style={{ fontSize: '0.88rem' }}>
              ({result.cie.x.toFixed(3)}, {result.cie.y.toFixed(3)})
            </span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">λ_air / λ_light Ratio</span>
            <span className="metric-value" style={{ fontSize: '0.88rem' }}>
              {result.wavelengthRatioAirToLight.toExponential(2)}×
            </span>
          </div>
        </div>

        <div className="callout">
          Color swatch computed using <strong>Wyman, Sloan &amp; Shirley (2013)</strong> analytic
          multi-lobe Gaussian fits to CIE 1931 2° color-matching functions (𝑥̄, 𝑦̄, 𝑧̄) → D65 linear
          sRGB → IEC 61966-2-1 gamma companding. Because pure monochromatic spectral colors lie
          outside the sRGB gamut triangle, out-of-gamut negative lobes are clipped cleanly prior to
          display normalization.
        </div>

        {/* Live CIE 1931 (x, y) Spectral Locus & sRGB Gamut Triangle */}
        <svg
          viewBox="0 0 216 196"
          width="100%"
          style={{
            background: '#050811',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            maxHeight: 200,
          }}
          role="img"
          aria-label={`CIE 1931 chromaticity diagram showing wavelength ${result.wavelengthNm.toFixed(1)} nm at x=${result.cie.x.toFixed(3)}, y=${result.cie.y.toFixed(3)}`}
        >
          {/* Grid */}
          {[0.2, 0.4, 0.6, 0.8].map((g) => (
            <g key={g} stroke="#1e293b" strokeWidth="0.8">
              <line x1={26 + g * 200} y1={10} x2={26 + g * 200} y2={176} />
              <line x1={26} y1={176 - g * 176} x2={206} y2={176 - g * 176} />
            </g>
          ))}
          {/* Spectral horseshoe */}
          <path d={locusPath} fill="rgba(34,211,238,0.08)" stroke="#64748b" strokeWidth="1.4" />
          {/* Standard sRGB gamut triangle (R:0.64,0.33 G:0.30,0.60 B:0.15,0.06) */}
          <polygon
            points={`${26 + 0.64 * 200},${176 - 0.33 * 176} ${26 + 0.3 * 200},${176 - 0.6 * 176} ${26 + 0.15 * 200},${176 - 0.06 * 176}`}
            fill="rgba(255,255,255,0.04)"
            stroke="#38bdf8"
            strokeWidth="1.1"
            strokeDasharray="3 3"
          />
          {/* D65 White point */}
          <circle cx={26 + 0.3127 * 200} cy={176 - 0.329 * 176} r="2.8" fill="#e2e8f0" />
          <text x={26 + 0.3127 * 200 + 5} y={176 - 0.329 * 176 + 3} fill="#94a3b8" fontSize="8" fontFamily="ui-monospace, monospace">
            D65
          </text>
          {/* Current spectral marker */}
          <circle
            cx={26 + result.cie.x * 200}
            cy={176 - result.cie.y * 176}
            r="5.5"
            fill={result.srgb.hex}
            stroke="#ffffff"
            strokeWidth="1.8"
          />
          <text x="108" y="191" textAnchor="middle" fill="#64748b" fontSize="8.5" fontFamily="ui-monospace, monospace">
            CIE 1931 x (dashed = sRGB gamut)
          </text>
        </svg>
      </aside>
    </div>
  );
};
