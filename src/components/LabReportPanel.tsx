import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ChladniParams } from '../physics/chladni.ts';
import type { WindowType } from '../physics/fft.ts';
import { formatLabReportMarkdown, generateLabReport } from '../physics/presets.ts';
import type { WaveSystemConfig } from '../physics/waves.ts';
import { downloadTextFile } from '../utils/download.ts';

interface LabReportPanelProps {
  chladni: ChladniParams;
  wavelengthNm: number;
  octaveFold: number;
  wave: WaveSystemConfig;
  windowType: WindowType;
}

export const LabReportPanel: React.FC<LabReportPanelProps> = ({
  chladni,
  wavelengthNm,
  octaveFold,
  wave,
  windowType,
}) => {
  const [status, setStatus] = useState<string | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const flashStatus = (msg: string) => {
    setStatus(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatus(null), 2600);
  };

  const report = useMemo(
    () => generateLabReport(chladni, wavelengthNm, octaveFold, wave, windowType),
    [chladni, wavelengthNm, octaveFold, wave, windowType],
  );

  const markdown = useMemo(() => formatLabReportMarkdown(report), [report]);

  const handleDownloadJson = () => {
    downloadTextFile(
      'tri-wave-lab-report.json',
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8',
    );
    flashStatus('Downloaded tri-wave-lab-report.json');
  };

  const handleDownloadMd = () => {
    downloadTextFile('tri-wave-lab-report.md', markdown, 'text/markdown;charset=utf-8');
    flashStatus('Downloaded tri-wave-lab-report.md');
  };

  const handleCopyMd = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      flashStatus('Copied Markdown report to clipboard.');
    } catch {
      flashStatus('Clipboard unavailable — use Download Markdown instead.');
    }
  };

  return (
    <div className="grid-2">
      <section className="panel-card" aria-label="Deterministic Offline Physics Diagnostics">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-emerald" />
            Offline Physics Diagnostics Audit
          </h2>
          <span className="badge badge-pass">Zero Cloud / Zero API Key</span>
        </div>

        <div className="callout">
          In v1.0, the right-hand terminal required a paid Gemini API key embedded into client JS
          and prompted an LLM with ungrounded pseudoscientific terminology. In v2.0, it is replaced
          by a <strong>100% deterministic local physics auditor</strong> verifying energy
          conservation, Nyquist margin, Chladni degeneracy, interference state, and octave-folding
          transparency in real time.
        </div>

        <div className="check-list">
          {report.checks.map((c) => (
            <div key={c.id} className="check-item">
              <div className="check-item-top">
                <span className="check-title">
                  [{c.category}] {c.title}
                </span>
                <span
                  className={`badge ${
                    c.status === 'pass'
                      ? 'badge-pass'
                      : c.status === 'warn'
                        ? 'badge-warn'
                        : 'badge-info'
                  }`}
                >
                  {c.status.toUpperCase()}
                </span>
              </div>
              <span className="check-detail">{c.detail}</span>
            </div>
          ))}
        </div>

        <div className="btn-group">
          <button type="button" className="btn btn-primary btn-sm" onClick={handleDownloadJson}>
            Export JSON Report
          </button>
          <button type="button" className="btn btn-sm" onClick={handleDownloadMd}>
            Export Markdown Report
          </button>
          <button type="button" className="btn btn-sm" onClick={() => void handleCopyMd()}>
            Copy Markdown
          </button>
        </div>

        {status && (
          <div className="callout" role="status">
            {status}
          </div>
        )}
      </section>

      <aside className="panel-card" aria-label="Markdown Report Preview and Hidden Uses">
        <div className="panel-header">
          <h2 className="panel-title">
            <span className="dot dot-cyan" />
            Exportable Lab Snapshot
          </h2>
        </div>

        <pre
          className="formula-box"
          style={{
            margin: 0,
            maxHeight: 360,
            overflowY: 'auto',
            whiteSpace: 'pre-wrap',
            lineHeight: 1.45,
          }}
        >
          {markdown}
        </pre>

        <div className="callout">
          <strong>High-Leverage Workflows:</strong>
          <br />• <em>CNC / Laser Plotter Studio:</em> Export Chladni SVGs for speaker grilles,
          acoustic diffusers, or geometric art prints.
          <br />• <em>Psychoacoustics Calibration:</em> Render phase-accurate beat frequencies &amp;
          FM sidebands to lossless 16-bit stereo PCM WAV files.
          <br />• <em>DSP Classroom Lab:</em> Inspect Parseval conservation error, window leakage,
          and Setun-style balanced ternary arithmetic offline.
        </div>
      </aside>
    </div>
  );
};
