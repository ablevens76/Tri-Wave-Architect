# Upgrade Audit — `Tri-Wave-Architect`

**Repository:** `ablevens76/Tri-Wave-Architect`  
**Audit Date:** December 2026  
**Transformation:** v1.0 AI Studio prototype → v2.0 Offline Multimodal Wave Physics, Chladni Eigenmodes & Interferometry Workbench

---

## 1. Original Intent vs. Pre-Upgrade Reality

| Area | Original Intent | Pre-Upgrade Reality (Exact Citations) |
| :--- | :--- | :--- |
| **Core Concept** | "Phono-Photonic Ternary Computer simulator" bridging sound, light, and balanced ternary compute (`metadata.json`). | Visualized a single traveling sine wave (`components/AOMSimulator.tsx`) paired with an esoteric Gemini prompt (`constants.ts:14-26`). |
| **Runtime & Offline** | Local browser simulator (`README.md:11-20`). | Hard-failed offline: Tailwind loaded via `https://cdn.tailwindcss.com` (`index.html:7`), dependencies pulled via `https://aistudiocdn.com` importmap (`index.html:25-35`), remote GitHub banner URL (`README.md:2`). |
| **API-Key Wall & Security** | Interactive AI diagnostic terminal (`components/Terminal.tsx`). | Mandatory `GEMINI_API_KEY` inlined directly into client JS bundle via `vite.config.ts:13-16` (`define: { 'process.env.API_KEY': ... }`), exposing any configured secret in production! `services/geminiService.ts:18` also left `history` unused. |
| **Scientific Integrity** | Bridge acoustics, optics, and E8 frameworks. | Arbitrary sequence `[3, 6, 9, 12, 9, 7, 3]` multiplied by `"theoretical wobble coefficient" 0.504` (`constants.ts:3-10`) mislabeled `"E8 PROJECTION"` and `"geometric pruning"` (`components/E8Visualizer.tsx:14,55`). Fictional `"Look n Twist"` hypercube-noise quantum claims (`constants.ts:19-24`). |
| **Simulation Bugs** | Smooth interactive sine-wave AOM detector. | **Division by zero:** `const wavelength = 200 - state.soundFrequency` (`components/AOMSimulator.tsx:35`) yields `0` (`NaN` wave!) when slider reaches max `200` (`components/Controls.tsx:23`). **60fps React spam:** `onStateChange({ phase, currentTrit })` fired inside every `requestAnimationFrame` (`components/AOMSimulator.tsx:103`) with stale `state.phase` closure (`line 112`). Unused `indicatorY` (`line 96`). |
| **Fragile UI Patterns** | Quick diagnostic button & ternary gates. | `Terminal.tsx:57-64` used `setTimeout(() => document.getElementById('send-btn').click(), 100)` race condition and array-index keys. `TernaryGates.tsx:156` had redundant `type TernaryState = TritState`. `index.html:37` locked `overflow-hidden` on `<body>`, clipping smaller screens. |
| **Dependencies & DevX** | Lean React/Vite app. | Bloated unused `@google/genai` and `recharts` (used solely for a 7-point line chart!). Missing `@types/react`, `@types/react-dom`, `strict: true` (`tsconfig.json`), ESLint, unit tests, `LICENSE`, favicon, and CI workflow. Dev server bound to `0.0.0.0` (`vite.config.ts:10`). |

---

## 2. Round 1 — Transformation Built

1. **Zero-CDN, Zero-API-Key Architecture**: Removed `@google/genai`, `recharts`, CDN Tailwind, importmap, and `process.env.GEMINI_API_KEY` injection. Production runtime dependencies dropped to **only `react` and `react-dom`**. Dev/preview servers bound safely to `127.0.0.1`.
2. **Real Physics & DSP Core (`src/physics/`, `src/audio/`)**:
   - `chladni.ts`: 2D square-plate standing waves, Kirchhoff–Love dispersion across 4 real materials, trivial zero-mode guard (`n === m && sign === -1`), deterministic Mulberry32 sand-grain relaxation down $-\nabla(Z^2)$, saddle-disambiguated Marching Squares vector SVG exporter.
   - `waves.ts`: 3-oscillator additive + FM/phase modulation engine, beat frequency & envelope, phasor coherence ratio, Michelson fringe visibility, Carson bandwidth, crest factor, bounded rational Lissajous ratios.
   - `fft.ts`: Iterative Cooley–Tukey radix-2 FFT & IFFT, Hann/Hamming/Blackman/Rectangular windows, Parseval energy verification, log-magnitude parabolic sub-bin peak detection, Nyquist warnings.
   - `optics.ts`: Exact SI constants ($c, h, e$), Wyman–Sloan–Shirley (2013) CIE 1931 $2^\circ \to$ D65 linear sRGB $\to$ gamma conversion, transparent $2^{-k}$ octave folding, 12-TET note & cents deviation, air-vs-light wavelength ratio, explicit scientific honesty notice.
   - `ternary.ts`: Preserved and elevated the authentic balanced ternary logic core with a Schmitt-trigger hysteresis quantizer, Kleene/Łukasiewicz gates, Setun 1958 1-trit half-adder, and radix-3 signed integer round-trip codec.
   - `wavEncoder.ts`: Pure 44-byte RIFF/WAVE 16-bit little-endian signed PCM encoder with cosine fades, stereo beat panning, overflow clamping, and `-1 dBFS` peak normalization.
   - `synthEngine.ts`: Live Web Audio synthesizer with `tanh` soft-clipper, `DynamicsCompressorNode` brickwall limiter, master gain cap (`<= 0.35`), smooth ramping, and mute/panic control.
3. **Visual Polish & Governance**: Handcrafted `docs/assets/banner.svg`, `public/favicon.svg`, self-contained `src/styles/theme.css`, responsive accessible UI with keyboard tabs and `prefers-reduced-motion` support, `LICENSE` (MIT), `.github/workflows/ci.yml`, `README.md`, and 22+ unit tests via native Node 24 `node --test`.

---

## 3. Critique 1 & Round 2 Hardening Log

### Critique 1 Findings (Post-Round 1 Verification + Adversarial Review)
1. **Unit Test — Float64 ULP at 600 THz (`tests/optics.test.ts`, `src/physics/optics.ts`)**: `500 * 1e-9` division and an absolute `< 1e-3 Hz` check failed because IEEE-754 float64 1-ULP at `~6e14 Hz` is `~0.125 Hz`.
2. **Unit Test — `-0` vs `+0` Strict Equality (`tests/waves_ternary_wav.test.ts`)**: `tMul` correctly normalized `-0` to `+0`, triggering `Object.is(0, -0)` failure in `assert.equal(tMul(a, b), a * b)`.
3. **Missing CSS Class (`src/components/WaveLabPanel.tsx`, `src/styles/theme.css`)**: The paused scope button referenced `.btn-warn`, which was undefined in `theme.css`.
4. **Hysteresis Demo Accuracy (`src/components/TernaryPanel.tsx`)**: Hardcoding `prev = 0` inside `quantizeSchmittTrit` prevented users from seeing true path-dependent latching hysteresis when scrubbing across the deadband.
5. **Idle RAF Loop Waste (`src/components/ChladniPanel.tsx`)**: Animation loop kept repainting 60 fps even when paused, in static `field` mode, in degenerate zero modes, or under `prefers-reduced-motion`.
6. **Canvas Resize Reactivity (`src/components/WaveLabPanel.tsx`)**: FFT canvas did not re-render on viewport resize without a parameter change.
7. **Toast Timer Race Conditions (`src/App.tsx`, `ChladniPanel.tsx`, `LabReportPanel.tsx`)**: Rapid actions queued overlapping `setTimeout` callbacks that prematurely dismissed newer notifications or leaked across unmount.
8. **WAI-ARIA Tab Focus (`src/App.tsx`)**: Arrow-key tab changes updated state without moving focus to the active tab element; added `Home`/`End` support.
9. **Route Clamp Transparency (`ChladniPanel.tsx`, `OpticsPanel.tsx`, `App.tsx`)**: Pre-clamped routed frequencies masked when high-order plate eigenmodes exceeded the `1800 Hz` synth slider range.
10. **Bonus Optics Precision Visualization (`src/components/OpticsPanel.tsx`)**: Added a dynamically computed CIE 1931 `(x, y)` spectral locus horseshoe SVG showing the dashed sRGB gamut triangle, D65 white point, and live spectral marker.

### Round 2 Fixes Applied
- Fixed optical frequency numerator to exact integer `(SPEED_OF_LIGHT_M_S * 1e9) / wNm` and switched test to relative tolerance `< 1e-14`.
- Fixed ternary test assertion to `(a * b) || 0`.
- Defined `.btn-warn` and hover styles in `src/styles/theme.css`.
- Replaced single-point ternary probe with a sequential path-dependent Schmitt-trigger pass across `0–20 ms` + inline waveform/trit transition SVG.
- Added `ResizeObserver` to both static Chladni redraws (eliminating idle RAF loops!) and the FFT spectrum canvas.
- Replaced bare `window.setTimeout` calls with cleared `useRef` timers and unmount cleanup across `App.tsx`, `ChladniPanel.tsx`, and `LabReportPanel.tsx`.
- Implemented WAI-ARIA roving tabindex focus management (`ArrowLeft`, `ArrowRight`, `Home`, `End`) in `App.tsx`.
- Forwarded unclamped rounded Hz to `handleSendFrequencyToOsc1` so users receive an explicit clamp notice when applicable.
- Added live dynamic CIE 1931 `(x, y)` horseshoe SVG inside `OpticsPanel.tsx`.
- Added an offline Lab Report generator unit test covering Parseval check, degenerate zero-mode warning, and Markdown formatting.

### Tracked Maintenance Notes (Non-Blocking)
- `npm install` notes `eslint@9.39.5` is end-of-support upstream; kept on ESLint 9 for peer compatibility with `eslint-plugin-react-hooks@5.2.0` until a future coordinated ESLint 10 upgrade.
- Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, external script tags, API keys, or cloud calls remain anywhere in the built bundle.
