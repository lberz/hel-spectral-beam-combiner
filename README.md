# HEL Spectral Beam Combiner (SBC) — Design Trades Lab

Interactive **pedagogical** web app for exploring design trades of a High Energy Laser (HEL) **spectral beam combiner** with many wavelength channels on a diffraction grating.

> **Approximate model only.** This is a teaching / design-intuition instrument. It does **not** predict military performance, system M², lethality, or hardware-qualified beam quality.

## Quick start

```bash
cd /workspace/hel-spectral-beam-combiner
npm install
npm run dev
```

Production-style local preview:

```bash
npm run build
npm run preview
```

Dev server (as used on this box):

```bash
npm run dev -- --host 0.0.0.0 --port 5173
```

Then open `http://localhost:5173/`.

## What you can explore

| View | Purpose |
|------|---------|
| **Spectral occupancy** | Per-channel lineshapes vs λ; red wash highlights overlap / crosstalk regions |
| **Combined spectrum** | Power-sum spectral density Σ Sᵢ(λ) |
| **Far-field / walk-off** | Channels mapped through grating angular dispersion + 1/e² angular spots |
| **Optical layout · spot size** (tab, `#layout`) | Top-down fiber array → transform lens → Littrow grating drawing; spot-size, F/pitch, MFD, power, linewidth controls with irradiance, footprint, divergence, λ-acceptance / M², and lens/pitch panels |
| **KPI panel** | Total power, spectral fill, max pairwise overlap, combined-beam proxy, centroid, gaps |
| **Presets** | Equal P/Δλ, power taper, narrow high-fill, wide low-crosstalk, one channel faulted |
| **Export** | Channel table (+ globals & KPIs) as JSON |

## Physics model (documented assumptions)

### Wavelength comb

- Default **N = 30** channels (UI allows **8–64**).
- Default band **1030–1080 nm** (near 1 µm ytterbium window), centers **evenly spaced**:
  \[
  \lambda_i = \lambda_{\min} + \frac{i-1}{N-1}(\lambda_{\max}-\lambda_{\min})
  \]
- Band edges and N are user-adjustable; **Redistribute evenly** re-spaces centers.

### Per-channel parameters

| Symbol | Meaning | Default |
|--------|---------|---------|
| λᵢ | Center wavelength (nm) | even comb |
| Pᵢ | Power (W) | 100 W |
| Δλᵢ | Spectral FWHM (nm) | 0.4 nm |
| shape | Gaussian / Lorentzian / sech² | Gaussian |
| θ_spot | Far-field **1/e² angular diameter** (µrad) | 50 µrad |

Global multipliers scale power, bandwidth, and spot size without editing each channel.

**Lineshapes** (peak = 1 at λᵢ; scaled so approximate area encodes P):

- **Gaussian:** \(\exp\!\big(-4\ln 2\,(\lambda-\lambda_0)^2 / \mathrm{FWHM}^2\big)\)
- **Lorentzian:** \(1 / \big(1 + 4(\lambda-\lambda_0)^2 / \mathrm{FWHM}^2\big)\)
- **sech²:** \(\mathrm{sech}^2\!\big(a(\lambda-\lambda_0)\big)\) with \(a = 2\,\mathrm{acosh}(\sqrt{2})/\mathrm{FWHM}\)

### Grating — Littrow configuration (approximate)

The mount is **Littrow / autocollimating** at a design wavelength λ_L:

  2 sin(θ_L) = m λ_L G   ⇒   θᵢ = θd = θ_L at λ_L

- G: groove density (lines/mm; λ in mm in the equation)
- λ_L: Littrow design wavelength (UI default = band center 1055 nm)
- θ_L: derived Littrow angle (AOI is read-only in the UI)
- m: diffraction order (1 or 2)

For other channel wavelengths the AOI stays fixed at θ_L(λ_L) and the diffracted angle follows

  sin(θᵢ) + sin(θd) = m λ G

so off-Littrow channels pick up angular walk-off. Dispersion at fixed AOI:

  dθd/dλ ≈ m G / cos(θd)

(At exact Littrow, θd = θ_L.)

### KPIs (proxies, not specs)

- **Total power** — Σ Pᵢ (enabled) × power scale  
- **Spectral fill** — fraction of the design band where combined density > 5% of peak  
- **Max pairwise overlap** — ∫ min(Sₐ,Sᵦ) / min(∫Sₐ,∫Sᵦ) over the wavelength grid  
- **Combined beam metric** — power-weighted RMS angular walk-off ÷ mean half-spot (σ/ω); ≫ 1 ⇒ dispersion dominates  
- **Power-weighted centroid** — Σ Pᵢλᵢ / Σ Pᵢ  
- **Gap stats / unused gap fraction** — spacing between sorted centers; unused ≈ 1 − (2.5 Σ Δλ)/band  

### Optical layout tab (approximate)

Fibers in the lens front focal plane, grating in the back focal plane (all channels overlap). Output fixed at θ_L, so fiber i sits at yᵢ = F·tan(θᵢ − θ_L) with sin θᵢ + sin θ_L = m λᵢ G.

- Spot on grating (1/e² diameter): D = 2·M²·λ·F/(π w0) = 2F·NA, w0 = MFD/2
- Footprint D/cos θ; suggested ruled length 2× worst footprint
- Peak irradiance on surface 2P cos θ/(π w²); threshold slider is an illustrative assumption
- Output divergence θ½ = w0/F = M²λ/(π w)
- λ acceptance Δλ = θ½ / (dθ/dλ)
- M²′ = M²·√(1 + (σ_smear/σ_beam)²), σ_smear = (dθ/dλ)·FWHM/2.355, σ_beam = θ½/2

Output geometry (mode switch on the tab):

- **In-plane δ (default):** θi − θd = δ exactly, from sin θi + sin θd = m λ_L G ⇒ sin θ₀ = mλ_L G / (2 cos(δ/2)), θi,d = θ₀ ± δ/2. Array uses dθi/dλ = mG/cos θi; linewidth smear uses dθd/dλ = mG/cos θd; input footprint D/cos θi, output width D·cos θd/cos θi.
- **Out-of-plane φ:** exact Littrow in-plane + conical tilt; output lifted 2φ·u; clear of the inputs at u ≈ w/φ = D/(2φ) (pick-off distance, with where-it-lands readout).
- **Exact Littrow:** output retraces into the fibers (feedback only, no extraction).

Numeric check: `node scripts/check-layout.ts`

## Stack

- Vite + React + TypeScript  
- Plotly.js (`plotly.js-dist-min` + `react-plotly.js`)  
- No backend — all physics runs in the browser  

## Project layout

```
src/
  App.tsx                 # shell, state, presets, export
  components/             # plots, KPIs, controls, channel editor
  lib/
    types.ts              # Channel, GlobalParams, KPIs
    physics.ts            # lineshapes, grating, KPIs
    presets.ts            # design presets
```

## License / use

For education and conceptual design discussion only. Do not treat numerical outputs as qualified HEL performance predictions.

## Live demo

https://lberz.github.io/hel-spectral-beam-combiner/
