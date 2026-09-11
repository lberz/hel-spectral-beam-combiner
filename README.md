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

### Grating (approximate)

Grating equation:

\[
\sin\theta_i + \sin\theta_d = m\,\lambda\,G
\]

- \(G\): groove density in **lines/mm** (λ converted to mm)
- \(\theta_i\): angle of incidence (AOI, deg)
- \(m\): diffraction order (1 or 2 in the UI)

Angular dispersion (rad per unit λ), converted and shown as **µrad/nm**:

\[
\frac{\mathrm{d}\theta_d}{\mathrm{d}\lambda} \approx \frac{m\,G}{\cos\theta_d}
\]

Wavelength separation and linewidth therefore map to **angular walk-off** relative to individual far-field spots. All grating outputs are labeled **approximate**.

### KPIs (proxies, not specs)

- **Total power** — Σ Pᵢ (enabled) × power scale  
- **Spectral fill** — fraction of the design band where combined density > 5% of peak  
- **Max pairwise overlap** — ∫ min(Sₐ,Sᵦ) / min(∫Sₐ,∫Sᵦ) over the wavelength grid  
- **Combined beam metric** — power-weighted RMS angular walk-off ÷ mean half-spot (σ/ω); ≫ 1 ⇒ dispersion dominates  
- **Power-weighted centroid** — Σ Pᵢλᵢ / Σ Pᵢ  
- **Gap stats / unused gap fraction** — spacing between sorted centers; unused ≈ 1 − (2.5 Σ Δλ)/band  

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
