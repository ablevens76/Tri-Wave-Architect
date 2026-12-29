import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TriWaveSynthEngine } from './audio/synthEngine.ts';
import { renderWaveSystemToWav } from './audio/wavEncoder.ts';
import { ChladniPanel } from './components/ChladniPanel.tsx';
import { LabReportPanel } from './components/LabReportPanel.tsx';
import { OpticsPanel } from './components/OpticsPanel.tsx';
import { TernaryPanel } from './components/TernaryPanel.tsx';
import { WaveLabPanel } from './components/WaveLabPanel.tsx';
import { type ChladniParams, estimatePlateFrequencyHz } from './physics/chladni.ts';
import type { WindowType } from './physics/fft.ts';
import { computeOpticalFold } from './physics/optics.ts';
import { WORKBENCH_PRESETS } from './physics/presets.ts';
import {
  computeInterferenceMetrics,
  createDefaultOscillators,
  type WaveSystemConfig,
} from './physics/waves.ts';
import { downloadBytesFile } from './utils/download.ts';

type TabId = 'chladni' | 'wave' | 'optics' | 'ternary' | 'report';

const TABS: readonly { readonly id: TabId; readonly label: string }[] = [
  { id: 'chladni', label: 'Chladni Eigenmodes' },
  { id: 'wave', label: 'Wave & FFT Lab' },
  { id: 'optics', label: 'Optics → Sound' },
  { id: 'ternary', label: 'Ternary Compute' },
  { id: 'report', label: 'Lab Diagnostics' },
];

export const App: React.FC = () => {
  const synthRef = useRef<TriWaveSynthEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    chladni: null,
    wave: null,
    optics: null,
    ternary: null,
    report: null,
  });

  const [activeTab, setActiveTab] = useState<TabId>('chladni');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(WORKBENCH_PRESETS[0]!.id);
  const [chladni, setChladni] = useState<ChladniParams>({
    n: 2,
    m: 3,
    sign: -1,
    material: 'brass',
  });
  const [wavelengthNm, setWavelengthNm] = useState<number>(532);
  const [octaveFold, setOctaveFold] = useState<number>(40);
  const [windowType, setWindowType] = useState<WindowType>('hann');
  const [wave, setWave] = useState<WaveSystemConfig>({
    mode: 'additive',
    fmIndex: 2.0,
    oscillators: createDefaultOscillators(),
  });

  const [audioEnabled, setAudioEnabled] = useState(false);
  const [masterVolume, setMasterVolume] = useState(0.5);
  const [wavDurationSec, setWavDurationSec] = useState(3);
  const [toast, setToast] = useState<string | null>(null);

  const optical = useMemo(
    () => computeOpticalFold(wavelengthNm, octaveFold),
    [wavelengthNm, octaveFold],
  );
  const interference = useMemo(() => computeInterferenceMetrics(wave), [wave]);
  const plateHz = useMemo(
    () => estimatePlateFrequencyHz(chladni.n, chladni.m, chladni.material),
    [chladni.n, chladni.m, chladni.material],
  );

  // Lifecycle for safe Web Audio engine and toast timer cleanup
  useEffect(() => {
    const engine = new TriWaveSynthEngine();
    synthRef.current = engine;
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      synthRef.current = null;
    };
  }, []);

  // Push live wave parameters to synth safely
  useEffect(() => {
    synthRef.current?.update(wave, masterVolume, !audioEnabled);
  }, [wave, masterVolume, audioEnabled]);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  };

  const handleToggleAudio = async () => {
    const engine = synthRef.current;
    if (!engine) return;
    if (!engine.isSupported()) {
      showToast('Web Audio API is unavailable in this browser.');
      return;
    }
    const next = !audioEnabled;
    const active = await engine.setEnabled(next, wave, masterVolume);
    setAudioEnabled(active);
    showToast(active ? 'Live Web Audio active (soft-clip + limiter engaged).' : 'Audio muted.');
  };

  const handlePanicMute = () => {
    synthRef.current?.panicMute();
    setAudioEnabled(false);
    showToast('Emergency mute engaged.');
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = WORKBENCH_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setChladni({ ...preset.chladni });
    setWavelengthNm(preset.wavelengthNm);
    setOctaveFold(preset.octaveFold);
    setWindowType(preset.windowType);
    setWave({
      mode: preset.wave.mode,
      fmIndex: preset.wave.fmIndex,
      oscillators: [
        { ...preset.wave.oscillators[0] },
        { ...preset.wave.oscillators[1] },
        { ...preset.wave.oscillators[2] },
      ],
    });
    showToast(`Loaded preset: ${preset.label}`);
  };

  const handleSendFrequencyToOsc1 = (freqHz: number) => {
    const clamped = Math.max(40, Math.min(1800, freqHz));
    setWave((prev) => ({
      ...prev,
      oscillators: [
        { ...prev.oscillators[0], enabled: true, frequencyHz: clamped },
        prev.oscillators[1],
        prev.oscillators[2],
      ],
    }));
    setActiveTab('wave');
    const note = clamped !== freqHz ? ` (clamped from ${freqHz.toFixed(1)} Hz to synth range)` : '';
    showToast(`Routed ${clamped.toFixed(1)} Hz to Wave Lab Osc 1${note}.`);
  };

  const handleExportWav = () => {
    const bytes = renderWaveSystemToWav(wave, {
      sampleRateHz: 44100,
      durationSec: wavDurationSec,
      channels: 2,
      targetPeak: 0.891,
      fadeMs: 18,
    });
    const modeTag = wave.mode === 'fm' ? 'fm' : 'add';
    const file = `tri-wave-${modeTag}-${Math.round(wave.oscillators[0].frequencyHz)}hz-${wavDurationSec}s.wav`;
    downloadBytesFile(file, bytes, 'audio/wav');
    showToast(`Exported ${file} (${(bytes.byteLength / 1024).toFixed(0)} KB stereo PCM).`);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === activeTab);
    let nextId: TabId | null = null;
    if (e.key === 'ArrowRight') {
      nextId = TABS[(idx + 1) % TABS.length]!.id;
    } else if (e.key === 'ArrowLeft') {
      nextId = TABS[(idx - 1 + TABS.length) % TABS.length]!.id;
    } else if (e.key === 'Home') {
      nextId = TABS[0]!.id;
    } else if (e.key === 'End') {
      nextId = TABS[TABS.length - 1]!.id;
    }
    if (nextId) {
      e.preventDefault();
      setActiveTab(nextId);
      tabRefs.current[nextId]?.focus();
    }
  };

  return (
    <div className="app-shell">
      {/* Header Bar */}
      <header className="app-header">
        <div className="brand">
          <img className="brand-mark" src="./favicon.svg" alt="" width={40} height={40} />
          <div>
            <h1>Tri-Wave Architect</h1>
            <p className="brand-sub">
              LIGHT · SOUND · COMPUTE // CHLADNI, FFT &amp; INTERFEROMETRY WORKBENCH
            </p>
          </div>
        </div>

        <div className="header-controls">
          <select
            aria-label="Load Workbench Preset"
            value={selectedPresetId}
            onChange={(e) => handleApplyPreset(e.target.value)}
          >
            {WORKBENCH_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                Preset: {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`btn ${audioEnabled ? 'btn-active' : 'btn-primary'}`}
            aria-pressed={audioEnabled}
            onClick={() => void handleToggleAudio()}
          >
            {audioEnabled ? 'Audio ON (Limiter)' : 'Enable Audio'}
          </button>

          <div className="vol-wrap">
            <label htmlFor="master-vol" className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              Vol
            </label>
            <input
              id="master-vol"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterVolume}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
            />
          </div>

          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={handlePanicMute}
            title="Immediately silence Web Audio output"
          >
            Mute
          </button>

          <select
            aria-label="WAV Export Duration"
            value={wavDurationSec}
            onChange={(e) => setWavDurationSec(Number(e.target.value))}
          >
            <option value={1}>1s WAV</option>
            <option value={3}>3s WAV</option>
            <option value={5}>5s WAV</option>
          </select>

          <button type="button" className="btn btn-sm" onClick={handleExportWav}>
            Export WAV
          </button>
        </div>
      </header>

      {/* Live Physics Telemetry Strip */}
      <section className="telemetry-strip" aria-label="Live Physics Telemetry">
        <div className="metric-pill">
          <span className="metric-label">Chladni Mode</span>
          <span className="metric-value">
            ({chladni.n},{chladni.m}){chladni.sign === 1 ? '+' : '−'} · {plateHz.toFixed(0)} Hz
          </span>
        </div>
        <div className="metric-pill">
          <span className="metric-label">Beat Frequency</span>
          <span className="metric-value">
            {interference.beatFrequencyHz !== null
              ? `${interference.beatFrequencyHz.toFixed(2)} Hz`
              : wave.mode === 'fm'
                ? `FM β=${wave.fmIndex.toFixed(1)}`
                : 'Single / Off'}
          </span>
        </div>
        <div className="metric-pill">
          <span className="metric-label">Coherence Ratio</span>
          <span className="metric-value">{(interference.coherenceRatio * 100).toFixed(1)}%</span>
        </div>
        <div className="metric-pill">
          <span className="metric-label">Optical Wavelength</span>
          <span className="metric-value">
            <span className="swatch-dot" style={{ backgroundColor: optical.srgb.hex }} />
            {optical.wavelengthNm.toFixed(1)} nm ({optical.opticalFrequencyThz.toFixed(0)} THz)
          </span>
        </div>
        <div className="metric-pill">
          <span className="metric-label">2⁻{optical.octaveFoldFactor} Folded Pitch</span>
          <span className="metric-value">
            {optical.foldedAudioHz.toFixed(1)} Hz ({optical.pitch.label})
          </span>
        </div>
        <div className="metric-pill">
          <span className="metric-label">Runtime Privacy</span>
          <span className="metric-value" style={{ color: 'var(--accent-emerald)', fontSize: '0.88rem' }}>
            100% Offline
          </span>
        </div>
      </section>

      {toast && (
        <div className="callout" role="status">
          {toast}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav
        className="tab-bar"
        role="tablist"
        aria-label="Workbench Modules"
        onKeyDown={handleTabKeyDown}
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el;
            }}
            role="tab"
            type="button"
            id={`tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className="tab-btn"
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Active Workbench Panel */}
      <main id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
        {activeTab === 'chladni' && (
          <ChladniPanel
            params={chladni}
            onChange={setChladni}
            onSendFrequencyToOsc1={handleSendFrequencyToOsc1}
          />
        )}
        {activeTab === 'wave' && (
          <WaveLabPanel
            wave={wave}
            windowType={windowType}
            onWaveChange={setWave}
            onWindowChange={setWindowType}
          />
        )}
        {activeTab === 'optics' && (
          <OpticsPanel
            wavelengthNm={wavelengthNm}
            octaveFold={octaveFold}
            onWavelengthChange={setWavelengthNm}
            onOctaveFoldChange={setOctaveFold}
            onSendFrequencyToOsc1={handleSendFrequencyToOsc1}
          />
        )}
        {activeTab === 'ternary' && <TernaryPanel wave={wave} />}
        {activeTab === 'report' && (
          <LabReportPanel
            chladni={chladni}
            wavelengthNm={wavelengthNm}
            octaveFold={octaveFold}
            wave={wave}
            windowType={windowType}
          />
        )}
      </main>

      <footer className="app-footer">
        <span>
          <strong>Tri-Wave Architect v2.0</strong> — MIT License · Created by{' '}
          <strong>Aaron Blevens (ablevens76)</strong> &amp; Google Antigravity
        </span>
        <span className="mono">
          Cooley–Tukey FFT · Marching Squares SVG · CIE 1931 sRGB · 16-bit PCM WAV
        </span>
      </footer>
    </div>
  );
};

export default App;
