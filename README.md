<div align="center">
  <img src="./docs/assets/banner.svg" alt="Tri-Wave Architect Banner" width="100%" />
  <p>
    <img src="https://img.shields.io/badge/Offline-100%25_Local-34d399?style=flat-square" alt="100% Offline" />
    <img src="https://img.shields.io/badge/API_Keys-None_Required-22d3ee?style=flat-square" alt="No API Keys Required" />
    <img src="https://img.shields.io/badge/TypeScript-Strict_5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript Strict" />
    <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square" alt="MIT License" />
  </p>
  <p><strong>An interactive, 100% offline multimodal wave physics workbench unifying 2D Chladni eigenmodes, optical-to-acoustic octave folding, radix-2 FFT interferometry, Web Audio synthesis, and balanced ternary logic.</strong></p>
</div>

---

## Why v2.0 Exists

`Tri-Wave Architect` started as a Google AI Studio prototype exploring a creative *"Light · Sound · Compute"* concept. During our v2.0 engineering and scientific audit, we stripped away every dead API-key dependency, external CDN script, division-by-zero bug, and ungrounded esoteric label (`0.504 wobble`, fictional `E8 projection`, `"Look n Twist"` LLM prompts) — rebuilding the entire app around **real acoustics, classical optics, DSP mathematics, and balanced ternary computing**, running **100% locally in your browser with zero cloud APIs**.

## Core Capabilities

- **2D Chladni Plate Eigenmode Simulator (`src/physics/chladni.ts`)**
  - Evaluates free-edge square-plate standing waves: $Z_{n,m}(x, y) = \cos(n\pi x)\cos(m\pi y) \pm \cos(m\pi x)\cos(n\pi y)$ with interactive mode indices $(n, m) \in [1, 12]$ and symmetry parity.
  - Real Kirchhoff–Love material dispersion scaling across Brass, Aluminum, Spring Steel, and Cast Acrylic.
  - Deterministic sand-grain relaxation down $-\nabla(Z^2)$ toward nodal zero lines, alongside continuous displacement field mapping.
  - **Saddle-disambiguated Marching Squares** vector contour exporter producing laser-cutter / pen-plotter-ready `<svg>` files.
- **3-Oscillator Wave Superposition, Beats & Lissajous Lab (`src/physics/waves.ts`)**
  - Coupled oscillators with independent frequency, amplitude, phase, damping, and toggleable **Additive** or **FM / Phase Modulation** synthesis modes.
  - Live analytical readouts: beat frequency $f_{\text{beat}} = |f_1 - f_2|$, carrier mean frequency, phasor coherence ratio, **Michelson fringe visibility** $V = \frac{I_{\max}-I_{\min}}{I_{\max}+I_{\min}}$, crest factor, Carson's FM bandwidth, and rational Lissajous ratio tracking.
- **Cooley–Tukey Radix-2 FFT Spectrum Analyzer (`src/physics/fft.ts`)**
  - Pure TypeScript iterative in-place bit-reversal FFT & inverse FFT with Hann, Hamming, Blackman, and Rectangular windows.
  - **Live Parseval's Theorem Verification** comparing $\sum |x[n]|^2$ against $\frac{1}{N}\sum |X[k]|^2$ in real time.
  - Log-magnitude **parabolic sub-bin peak interpolation** and Nyquist aliasing warnings.
- **Transparent Light → Sound Octave-Folding Bridge (`src/physics/optics.ts`)**
  - Exact CODATA SI constants ($c = 299{,}792{,}458\text{ m/s}$, $h = 6.62607015\times 10^{-34}\text{ J}\cdot\text{s}$, $e = 1.602176634\times 10^{-19}\text{ C}$).
  - Analytic **Wyman, Sloan & Shirley (2013)** CIE 1931 $2^\circ$ color-matching approximation $\to$ D65 linear sRGB $\to$ IEC 61966-2-1 gamma companding.
  - Interactive octave-downscaling factor $2^{-k}$ ($k=40$ maps $380\text{–}750\text{ nm} \approx 400\text{–}789\text{ THz}$ to $363.5\text{–}717.5\text{ Hz}$), nearest 12-TET pitch + cents deviation, and acoustic wavelength ratio in 20 °C air.
- **Schmitt-Trigger Balanced Ternary Logic Lab (`src/physics/ternary.ts`)**
  - Rehabilitates the original repo's balanced ternary idea honestly: maps wave interference amplitude through a hysteresis **Schmitt-trigger quantizer** into $\{-1, 0, +1\}$.
  - Interactive Kleene/Łukasiewicz gates (`NOT`, `MIN/AND`, `MAX/OR`, `MUL`, `CONS`), a **Setun (1958) 1-trit half-adder**, signed integer $\leftrightarrow$ radix-3 balanced ternary encoder, and exhaustive 9-state verification tables.
- **Safe Web Audio Synth & 16-bit PCM WAV Export (`src/audio/`)**
  - Live additive + FM synthesizer protected by a `tanh` soft-clipper, brickwall `DynamicsCompressorNode` limiter, master gain cap (`<= 0.35`), smooth parameter ramping, and instant Mute/Panic control (starts muted by default).
  - Spec-compliant **44-byte RIFF/WAVE 16-bit little-endian PCM encoder** with smooth cosine boundary fades, stereo beat panning, and `-1 dBFS` peak normalization.
- **Deterministic Offline Physics Lab Report (`src/physics/presets.ts`)**
  - Replaces the old API-key-gated LLM console with a reproducible local diagnostic audit exportable as JSON or Markdown.

## Architecture

```mermaid
flowchart LR
  subgraph UI["React 19 Workbench (Zero CDN, DPR Canvas)"]
    C["ChladniPanel"]
    W["WaveLabPanel"]
    O["OpticsPanel"]
    T["TernaryPanel"]
    R["LabReportPanel"]
  end

  subgraph Core["Pure Physics & DSP Engines (Zero DOM)"]
    PC["chladni.ts<br/>Eigenmodes + Marching Squares"]
    PW["waves.ts<br/>3-Osc Superposition + FM"]
    PF["fft.ts<br/>Radix-2 FFT + Parseval"]
    PO["optics.ts<br/>CIE 1931 + 2^-k Fold"]
    PT["ternary.ts<br/>Schmitt + Setun Logic"]
    PP["presets.ts<br/>Presets + Diagnostics"]
  end

  subgraph Audio["Audio & Export"]
    AS["synthEngine.ts<br/>Web Audio + Limiter"]
    AW["wavEncoder.ts<br/>16-bit PCM RIFF/WAVE"]
  end

  C --> PC
  W --> PW
  W --> PF
  O --> PO
  O -- "Route Hz" --> PW
  C -- "Route f(n,m)" --> PW
  T --> PT
  T --> PW
  R --> PP
  PP --> PC & PW & PF & PO
  UI --> AS
  UI --> AW --> PW
```

## Quickstart

**Prerequisites:** Node.js **24+** (for native `node --test` TypeScript execution) and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (`http://127.0.0.1:5173`). No `.env` file or API keys are needed.

### Verification Commands

```bash
npm test          # Run unit tests via native Node 24 test runner
npm run typecheck # Strict TypeScript type checking (tsc --noEmit)
npm run lint      # ESLint across src/ and tests/
npm run build     # Build optimized offline bundle to dist/
```

## Scientific Notes & Transparency

1. **Chladni Free-Plate Approximation**: Exact free-boundary square-plate eigenvalues include Poisson-ratio edge coupling. The $\cos(n\pi x)\cos(m\pi y) \pm \cos(m\pi x)\cos(n\pi y) = 0$ superposition is the classic degenerate-mode cosine model, and Kirchhoff–Love dispersion gives an engineering frequency estimate. Degenerate zero modes ($n = m, s = -1$) are detected and handled explicitly.
2. **Light vs. Sound Distinction**: Electromagnetic waves (transverse photons at $c$ in vacuum) and acoustic waves (longitudinal pressure waves at $\sim 343.2\text{ m/s}$ in dry air) are *distinct physical phenomena*. Octave folding ($\nu \cdot 2^{-k}$) is strictly a mathematical sonification mapping — **never** a healing, medical, or metaphysical equivalence claim.
3. **Spectral Gamut**: Monochromatic spectral wavelengths lie outside the sRGB gamut triangle. The Wyman–Sloan–Shirley (2013) analytic CIE 1931 approximation maps them cleanly to D65 linear sRGB with negative-lobe clipping and max-channel normalization for accurate perceptual swatches.

## High-Leverage & Unexpected Uses

- **CNC / Laser-Cutter Generative Pattern Studio**: Export clean Marching Squares Chladni SVGs for acoustic speaker grilles, tabletop inlays, decorative acoustic diffusers, or pen-plotter art.
- **Audio Calibration & Psychoacoustics Lab**: Generate exact phase-controlled beat-frequency sweeps, stereo binaural beats, and FM sideband reference files as lossless 16-bit PCM WAV downloads offline.
- **DSP & Physics Classroom Companion**: Demonstrate Parseval energy conservation across window functions, Nyquist aliasing limits, Michelson interference visibility, and 1958 *Setun*-style balanced ternary arithmetic live with zero installs or accounts.
- **Accessible Spectral Sonification Prototype**: Build transparent, reproducible wavelength-to-pitch mappings for spectroscopy outreach or sensory substitution research.

## Project Structure

```text
Tri-Wave-Architect/
├── .github/workflows/ci.yml    # Automated CI: test, typecheck, lint, build
├── docs/
│   ├── UPGRADE_AUDIT.md        # Forensic audit + Round 1 → Critique → Round 2 log
│   └── assets/banner.svg       # Custom handcrafted SVG hero banner
├── public/favicon.svg          # Custom SVG favicon
├── src/
│   ├── audio/                  # Safe Web Audio synth & pure PCM RIFF/WAVE encoder
│   ├── components/             # 5 modular interactive workbench panels
│   ├── physics/                # Zero-DOM pure physics, FFT, optics & ternary engines
│   ├── styles/theme.css        # Self-contained offline dark-instrument design system
│   ├── utils/download.ts       # Ephemeral Blob download helper
│   ├── App.tsx                 # Workbench shell, presets, keyboard tabs & telemetry
│   └── main.tsx                # React 19 entrypoint
└── tests/                      # Native node --test mathematical verification suite
```

## Credits & License

- Built and upgraded by **Aaron Blevens (`ablevens76`)** & **Google Antigravity**.
- Released under the [MIT License](./LICENSE).
