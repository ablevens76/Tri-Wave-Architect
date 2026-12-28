import React, { useMemo, useState } from 'react';
import {
  balancedTernaryToInt,
  describeTrit,
  formatTrit,
  intToBalancedTernary,
  quantizeSchmittTrit,
  tAnd,
  tCons,
  tHalfAdder,
  tMul,
  tNot,
  tOr,
  type Trit,
  TRIT_VALUES,
} from '../physics/ternary.ts';
import { evaluateWaveSystem, type WaveSystemConfig } from '../physics/waves.ts';

interface TernaryPanelProps {
  wave: WaveSystemConfig;
}

function tritClass(t: Trit): string {
  if (t === 1) return 'trit-pos';
  if (t === -1) return 'trit-neg';
  return 'trit-zero';
}

const TritOrb: React.FC<{ value: Trit; small?: boolean }> = ({ value, small }) => (
  <span className={`trit-orb ${small ? 'trit-orb-sm' : ''} ${tritClass(value)}`}>
    {formatTrit(value)}
  </span>
);

export const TernaryPanel: React.FC<TernaryPanelProps> = ({ wave }) => {
  const [sampleMs, setSampleMs] = useState(2.5);
  const [threshold, setThreshold] = useState(0.35);
  const [hysteresis, setHysteresis] = useState(0.08);
  const [manualA, setManualA] = useState<Trit>(1);
  const [useWaveForA, setUseWaveForA] = useState(true);
  const [inputB, setInputB] = useState<Trit>(0);
  const [decimalInput, setDecimalInput] = useState(19);

  // Compute sequential path-dependent Schmitt-trigger quantization from 0 -> 20 ms
  // so hysteresis latching across +/- threshold is genuinely visible and accurate.
  const schmittTrace = useMemo(() => {
    const steps = 400;
    const maxMs = 20;
    const maxAmp = Math.max(
      1,
      wave.oscillators.reduce((acc, o) => acc + (o.enabled ? o.amplitude : 0), 0),
    );
    let prev: Trit = 0;
    const samples: number[] = [];
    const trits: Trit[] = [];
    for (let i = 0; i <= steps; i++) {
      const tMs = (i / steps) * maxMs;
      const raw = evaluateWaveSystem(wave, tMs / 1000);
      const norm = Math.max(-1, Math.min(1, raw / maxAmp));
      prev = quantizeSchmittTrit(norm, prev, threshold, hysteresis);
      samples.push(norm);
      trits.push(prev);
    }
    const probeIdx = Math.max(0, Math.min(steps, Math.round((sampleMs / maxMs) * steps)));
    return {
      samples,
      trits,
      waveSample: samples[probeIdx] ?? 0,
      quantizedTrit: trits[probeIdx] ?? 0,
      probeIdx,
      steps,
    };
  }, [wave, sampleMs, threshold, hysteresis]);

  const { waveSample, quantizedTrit } = schmittTrace;

  const wavePathSvg = useMemo(
    () =>
      schmittTrace.samples
        .map((y, i) => `${i === 0 ? 'M' : 'L'}${((i / schmittTrace.steps) * 400).toFixed(1)},${(38 - y * 30).toFixed(1)}`)
        .join(''),
    [schmittTrace],
  );

  const tritPathSvg = useMemo(
    () =>
      schmittTrace.trits
        .map((t, i) => `${i === 0 ? 'M' : 'L'}${((i / schmittTrace.steps) * 400).toFixed(1)},${(38 - t * 24).toFixed(1)}`)
        .join(''),
    [schmittTrace],
  );

  const inputA: Trit = useWaveForA ? quantizedTrit : manualA;
  const halfAdd = tHalfAdder(inputA, inputB);

  const safeDecimal = Number.isFinite(decimalInput)
    ? Math.max(-9841, Math.min(9841, Math.round(decimalInput)))
    : 0;
  const encodedTrits = useMemo(() => intToBalancedTernary(safeDecimal), [safeDecimal]);
  const roundTrip = balancedTernaryToInt(encodedTrits);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="grid-2">
        <section className="panel-card" aria-label="Schmitt Trigger Balanced Ternary Quantizer">
          <div className="panel-header">
            <h2 className="panel-title">
              <span className="dot dot-emerald" />
              Interference → Balanced Ternary Quantizer
            </h2>
            <span className="badge badge-info">{describeTrit(quantizedTrit)}</span>
          </div>

          <div className="callout">
            Honoring the original <strong>Tri-Wave</strong> concept without pseudoscience: optical
            and acoustic interferometers genuinely produce signed states (<strong>+1</strong>{' '}
            constructive, <strong>0</strong> null band, <strong>−1</strong> destructive). A{' '}
            <strong>Schmitt-trigger hysteresis quantizer</strong> prevents boundary chatter when
            converting continuous wave amplitude into balanced ternary trits (used historically in
            the 1958 <em>Setun</em> computer).
          </div>

          <div className="control-group">
            <div className="control-row">
              <label htmlFor="tern-sample" className="control-label">
                Probe Time t along Wave Superposition (ms)
              </label>
              <span className="control-val">
                {sampleMs.toFixed(2)} ms → norm y = {waveSample.toFixed(3)}
              </span>
            </div>
            <input
              id="tern-sample"
              type="range"
              min={0}
              max={20}
              step={0.05}
              value={sampleMs}
              onChange={(e) => setSampleMs(Number(e.target.value))}
            />
          </div>

          <div className="grid-equal" style={{ gap: 12 }}>
            <div className="control-group">
              <div className="control-row">
                <label htmlFor="tern-th" className="control-label">Threshold ±τ</label>
                <span className="control-val">{threshold.toFixed(2)}</span>
              </div>
              <input
                id="tern-th"
                type="range"
                min={0.1}
                max={0.85}
                step={0.01}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
              />
            </div>

            <div className="control-group">
              <div className="control-row">
                <label htmlFor="tern-hyst" className="control-label">Hysteresis Band</label>
                <span className="control-val">{hysteresis.toFixed(2)}</span>
              </div>
              <input
                id="tern-hyst"
                type="range"
                min={0}
                max={0.25}
                step={0.01}
                value={hysteresis}
                onChange={(e) => setHysteresis(Number(e.target.value))}
              />
            </div>
          </div>

          {/* Visual Schmitt-trigger waveform + quantized trit trace */}
          <svg
            viewBox="0 0 400 76"
            width="100%"
            style={{
              background: '#050811',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              height: 82,
            }}
            role="img"
            aria-label="Normalized wave superposition and path-dependent Schmitt trigger balanced ternary output across 20 ms"
          >
            <line x1="0" y1={38 - threshold * 30} x2="400" y2={38 - threshold * 30} stroke="#34d399" strokeDasharray="3 3" strokeWidth="0.9" opacity="0.65" />
            <line x1="0" y1={38 + threshold * 30} x2="400" y2={38 + threshold * 30} stroke="#fb7185" strokeDasharray="3 3" strokeWidth="0.9" opacity="0.65" />
            <line x1="0" y1="38" x2="400" y2="38" stroke="#334155" strokeWidth="0.8" />
            <path d={wavePathSvg} fill="none" stroke="rgba(34,211,238,0.55)" strokeWidth="1.4" />
            <path d={tritPathSvg} fill="none" stroke="#fbbf24" strokeWidth="1.8" />
            <line
              x1={(schmittTrace.probeIdx / schmittTrace.steps) * 400}
              y1="0"
              x2={(schmittTrace.probeIdx / schmittTrace.steps) * 400}
              y2="76"
              stroke="#e2e8f0"
              strokeWidth="1.2"
              opacity="0.8"
            />
          </svg>
          <div className="control-row mono" style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
            <span>Cyan: normalized wave y(t)</span>
            <span>Amber: latched trit {'{−1, 0, +1}'} (0–20 ms)</span>
          </div>

          <div className="grid-equal" style={{ gap: 12 }}>
            <div className="osc-card">
              <div className="control-row">
                <span className="control-label" style={{ fontWeight: 700 }}>Input A</span>
                <button
                  type="button"
                  className={`btn btn-sm ${useWaveForA ? 'btn-primary' : ''}`}
                  aria-pressed={useWaveForA}
                  onClick={() => setUseWaveForA((v) => !v)}
                >
                  {useWaveForA ? 'Wave Probe' : 'Manual'}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                <TritOrb value={inputA} />
                {!useWaveForA && (
                  <div className="btn-group">
                    {TRIT_VALUES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`btn btn-sm ${manualA === t ? 'btn-primary' : ''}`}
                        aria-pressed={manualA === t}
                        onClick={() => setManualA(t)}
                      >
                        {formatTrit(t)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="osc-card">
              <div className="control-row">
                <span className="control-label" style={{ fontWeight: 700 }}>Input B (Manual)</span>
                <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {'{-1, 0, +1}'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                <TritOrb value={inputB} />
                <div className="btn-group">
                  {TRIT_VALUES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`btn btn-sm ${inputB === t ? 'btn-primary' : ''}`}
                      aria-pressed={inputB === t}
                      onClick={() => setInputB(t)}
                    >
                      {formatTrit(t)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="panel-card" aria-label="Balanced Ternary Logic Gates and Half Adder">
          <div className="panel-header">
            <h2 className="panel-title">
              <span className="dot dot-violet" />
              Kleene / Setun Logic Gates &amp; Half-Adder
            </h2>
          </div>

          <div className="grid-3" style={{ gap: 10 }}>
            {[
              { name: 'NOT A', desc: '−A', val: tNot(inputA) },
              { name: 'AND (MIN)', desc: 'min(A, B)', val: tAnd(inputA, inputB) },
              { name: 'OR (MAX)', desc: 'max(A, B)', val: tOr(inputA, inputB) },
              { name: 'MUL (XNOR)', desc: 'A × B', val: tMul(inputA, inputB) },
              { name: 'CONSENSUS', desc: 'A if A=B else 0', val: tCons(inputA, inputB) },
              {
                name: 'HALF-ADD',
                desc: `3(${formatTrit(halfAdd.carry)})+${formatTrit(halfAdd.sum)}=${inputA + inputB}`,
                val: halfAdd.sum,
                carry: halfAdd.carry,
              },
            ].map((gate) => (
              <div key={gate.name} className="osc-card" style={{ alignItems: 'center', textAlign: 'center' }}>
                <span className="metric-label">{gate.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <TritOrb value={gate.val} small />
                  {'carry' in gate && gate.carry !== undefined && (
                    <>
                      <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>C:</span>
                      <TritOrb value={gate.carry} small />
                    </>
                  )}
                </div>
                <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  {gate.desc}
                </span>
              </div>
            ))}
          </div>

          {/* Decimal <-> Balanced Ternary Encoder */}
          <div className="osc-card">
            <div className="control-row">
              <label htmlFor="dec-to-trit" className="control-label" style={{ fontWeight: 700 }}>
                Signed Integer → Balanced Ternary (Radix 3)
              </label>
              <input
                id="dec-to-trit"
                type="number"
                min={-9841}
                max={9841}
                value={safeDecimal}
                onChange={(e) => setDecimalInput(Number(e.target.value))}
                style={{ width: 96 }}
              />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              {encodedTrits.map((t, idx) => (
                <div key={`${idx}-${t}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <TritOrb value={t} small />
                  <span className="mono" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                    3<sup>{encodedTrits.length - 1 - idx}</sup>
                  </span>
                </div>
              ))}
            </div>
            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              Compact string: <strong>{encodedTrits.map(formatTrit).join('')}</strong> · Round-trip check ={' '}
              <strong>{roundTrip}</strong>
            </span>
          </div>
        </section>
      </div>

      {/* Half-Adder & Multiplication Reference Truth Tables */}
      <section className="panel-card" aria-label="Balanced Ternary Truth Tables">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-amber" />
            Exhaustive 9-State Balanced Ternary Verification Matrix
          </h2>
        </div>
        <div className="grid-equal">
          <table className="data-table">
            <thead>
              <tr>
                <th>A \ B (MIN / AND)</th>
                {TRIT_VALUES.map((b) => (
                  <th key={b}>{formatTrit(b)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRIT_VALUES.map((a) => (
                <tr key={a}>
                  <th>{formatTrit(a)}</th>
                  {TRIT_VALUES.map((b) => (
                    <td key={b}>{formatTrit(tAnd(a, b))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          <table className="data-table">
            <thead>
              <tr>
                <th>A \ B (Half-Add C,S)</th>
                {TRIT_VALUES.map((b) => (
                  <th key={b}>{formatTrit(b)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TRIT_VALUES.map((a) => (
                <tr key={a}>
                  <th>{formatTrit(a)}</th>
                  {TRIT_VALUES.map((b) => {
                    const ha = tHalfAdder(a, b);
                    return (
                      <td key={b}>
                        ({formatTrit(ha.carry)}, {formatTrit(ha.sum)})
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
