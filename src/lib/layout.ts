/**
 * SBC optical layout model: fiber array → transform lens → grating (Littrow).
 *
 * Geometry (paraxial, top-down, dispersion plane):
 *   - Fibers sit in the front focal plane of a transform lens of focal length F.
 *   - The grating sits in the back focal plane, so every collimated channel
 *     lands centred on the same spot (the "telecentric" SBC arrangement).
 *   - The combined beam leaves the grating at the Littrow angle θ_L (output
 *     angle fixed); channel λᵢ must arrive at θᵢ where
 *       sin θᵢ + sin θ_L = m λᵢ G
 *     so fiber i sits at yᵢ = F · tan(θᵢ − θ_L).
 *
 * Gaussian beams with fiber beam quality M²:
 *   w0       = MFD / 2                    (fiber mode radius, 1/e²)
 *   θ_fiber  = M² λ / (π w0)              (fiber 1/e² half-angle ≈ "NA")
 *   w_g      = F · θ_fiber = M² λ F/(π w0) (collimated 1/e² radius on grating)
 *   θ_out    = M² λ / (π w_g) = w0 / F    (output 1/e² half-angle divergence)
 *
 * All formulas are approximate and pedagogical — not a performance prediction.
 */

export type HoldMode = 'pitch' | 'focal';

export interface LayoutInputs {
  /** Enabled channel centre wavelengths (nm), any order */
  lambdasNm: number[];
  /** Littrow design wavelength (nm) */
  lambdaLNm: number;
  /** Groove density (lines/mm) */
  grooveDensity: number;
  /** Diffraction order */
  order: number;
  /** Keep pitch fixed (F derived) or keep F fixed (pitch derived) */
  hold: HoldMode;
  /** Nominal fiber pitch (mm) when hold = 'pitch' */
  pitchMm: number;
  /** Transform-lens focal length (mm) when hold = 'focal' */
  focalMm: number;
  /** Fiber mode-field diameter, 1/e² (µm) */
  mfdUm: number;
  /** Per-fiber beam quality */
  fiberM2: number;
  /** Power per channel (W) */
  powerPerChW: number;
  /** Per-channel spectral linewidth FWHM (nm), Gaussian lineshape assumed */
  linewidthNm: number;
  /** Illustrative CW threshold on grating surface (kW/cm²) — assumption */
  thresholdKWcm2: number;
  /** Combined M² target */
  targetM2: number;
}

export interface FiberPos {
  lambdaNm: number;
  /** Incidence angle on grating (deg) */
  thetaInDeg: number;
  /** Fiber position in front focal plane (mm), relative to lens axis */
  yMm: number;
}

export interface LayoutResult {
  ok: boolean;
  thetaLDeg: number;
  /** dθ/dλ at λ_L (rad/nm) */
  dispRadPerNm: number;
  meanSpacingNm: number;
  focalMm: number;
  pitchMm: number;
  pitchMinMm: number;
  pitchMaxMm: number;
  fibers: FiberPos[];
  arrayLengthMm: number;
  nmPerMm: number;
  fieldHalfAngleDeg: number;
  /** Fiber far-field 1/e² half-angle (rad) ≈ effective NA */
  fiberNA: number;
  /** 1/e² radius / diameter of each collimated beam on the grating (mm) */
  wGratingMm: number;
  spotDiamMm: number;
  /** 1/e² footprint length along dispersion on grating at θ_L (mm) */
  footprintMm: number;
  /** Worst-case footprint (largest incidence angle among channels) */
  footprintMaxMm: number;
  gratingLengthMm: number;
  gratingHeightMm: number;
  lensApertureMm: number;
  nChannels: number;
  totalPowerW: number;
  /** Peak irradiance on the beam cross-section (W/cm²) */
  peakBeamWcm2: number;
  /** Peak irradiance on the tilted grating surface (W/cm²) */
  peakSurfaceWcm2: number;
  /** Fraction of the illustrative threshold */
  thresholdFraction: number;
  /** Spot diameter where peak surface irradiance = threshold (mm) */
  minSpotForThresholdMm: number;
  /** Output 1/e² half-angle divergence (rad) */
  divHalfRad: number;
  /** Rayleigh range of the collimated beam (m) */
  rayleighM: number;
  /** Wavelength shift that walks the output by one divergence half-angle (nm) */
  acceptanceNm: number;
  linewidthOverAcceptance: number;
  spacingOverAcceptance: number;
  /** FWHM angular smear from linewidth × dispersion (rad) */
  smearFwhmRad: number;
  /** rms smear / rms beam divergence */
  smearRatio: number;
  /** M² degradation factor in the dispersion plane */
  m2Factor: number;
  combinedM2: number;
  /** Max linewidth (nm FWHM) that meets targetM2 */
  maxLinewidthNm: number;
  /** Fiber placement error giving 0.1 × divergence pointing error (µm) */
  placementTolUm: number;
}

const FWHM_PER_SIGMA = 2 * Math.sqrt(2 * Math.LN2); // 2.3548
const DEG = Math.PI / 180;

export function computeLayout(inp: LayoutInputs): LayoutResult {
  const lambdas = [...inp.lambdasNm].sort((a, b) => a - b);
  const n = lambdas.length;
  const m = inp.order;
  const Gmm = inp.grooveDensity; // lines/mm
  const sinL = (m * inp.lambdaLNm * 1e-6 * Gmm) / 2;
  const ok = Math.abs(sinL) < 1 && n >= 2;
  const thetaL = Math.asin(Math.max(-1, Math.min(1, sinL)));
  const cosL = Math.cos(thetaL);
  // dθ/dλ = m G / cos θ  (G in lines/mm → ×1e-6 for rad/nm)
  const disp = (Math.abs(m) * Gmm * 1e-6) / cosL;
  const meanSpacingNm = n >= 2 ? (lambdas[n - 1] - lambdas[0]) / (n - 1) : 0;

  let focalMm: number;
  if (inp.hold === 'pitch') {
    focalMm = meanSpacingNm > 0 ? inp.pitchMm / (disp * meanSpacingNm) : inp.focalMm;
  } else {
    focalMm = inp.focalMm;
  }
  const pitchMm = focalMm * disp * meanSpacingNm;

  const fibers: FiberPos[] = lambdas.map((lam) => {
    const s = m * lam * 1e-6 * Gmm - Math.sin(thetaL);
    const th = Math.asin(Math.max(-1, Math.min(1, s)));
    return { lambdaNm: lam, thetaInDeg: th / DEG, yMm: focalMm * Math.tan(th - thetaL) };
  });
  let pitchMinMm = Infinity;
  let pitchMaxMm = 0;
  for (let i = 1; i < fibers.length; i++) {
    const d = fibers[i].yMm - fibers[i - 1].yMm;
    pitchMinMm = Math.min(pitchMinMm, d);
    pitchMaxMm = Math.max(pitchMaxMm, d);
  }
  if (!Number.isFinite(pitchMinMm)) pitchMinMm = pitchMaxMm = pitchMm;
  const arrayLengthMm = n >= 2 ? fibers[n - 1].yMm - fibers[0].yMm : 0;
  const fieldHalfAngleDeg = fibers.reduce(
    (mx, f) => Math.max(mx, Math.abs(f.thetaInDeg - thetaL / DEG)),
    0,
  );

  // Gaussian beam
  const lamMm = inp.lambdaLNm * 1e-6;
  const w0Mm = (inp.mfdUm / 2) * 1e-3;
  const fiberNA = (inp.fiberM2 * lamMm) / (Math.PI * w0Mm);
  const wG = focalMm * fiberNA;
  const spotDiamMm = 2 * wG;
  const footprintMm = spotDiamMm / cosL;
  const cosMin = fibers.reduce((mn, f) => Math.min(mn, Math.cos(f.thetaInDeg * DEG)), cosL);
  const footprintMaxMm = spotDiamMm / cosMin;
  // Rule of thumb: clear aperture ≈ 2 × 1/e² size (clips ~3e-4 of a Gaussian)
  const gratingLengthMm = 2 * footprintMaxMm;
  const gratingHeightMm = 2 * spotDiamMm;
  const lensApertureMm = arrayLengthMm + 2 * spotDiamMm;

  // Irradiance
  const totalPowerW = n * inp.powerPerChW;
  const wCm = wG / 10;
  const peakBeamWcm2 = (2 * totalPowerW) / (Math.PI * wCm * wCm);
  const peakSurfaceWcm2 = peakBeamWcm2 * cosL;
  const thrW = inp.thresholdKWcm2 * 1e3;
  const thresholdFraction = peakSurfaceWcm2 / thrW;
  // 2 P cosθ/(π w²) = thr ⇒ w = sqrt(2 P cosθ / (π thr))
  const minSpotForThresholdMm = 2 * 10 * Math.sqrt((2 * totalPowerW * cosL) / (Math.PI * thrW));

  // Far field
  const divHalfRad = w0Mm / focalMm; // = M² λ /(π w_g)
  const rayleighM = (Math.PI * wG * wG) / (inp.fiberM2 * lamMm) / 1000;
  const acceptanceNm = divHalfRad / disp;
  const linewidthOverAcceptance = inp.linewidthNm / acceptanceNm;
  const spacingOverAcceptance = meanSpacingNm / acceptanceNm;

  // Linewidth smear → M² (second-moment, dispersion plane):
  // σ_add = disp·FWHM/2.355 ; σ_beam = θ_out/2 ; M²' = M² √(1 + (σ_add/σ_beam)²)
  const smearFwhmRad = disp * inp.linewidthNm;
  const sigmaAdd = smearFwhmRad / FWHM_PER_SIGMA;
  const sigmaBeam = divHalfRad / 2;
  const smearRatio = sigmaAdd / sigmaBeam;
  const m2Factor = Math.sqrt(1 + smearRatio * smearRatio);
  const combinedM2 = inp.fiberM2 * m2Factor;
  const q = inp.targetM2 / inp.fiberM2;
  const maxLinewidthNm =
    q > 1 ? (Math.sqrt(q * q - 1) * sigmaBeam * FWHM_PER_SIGMA) / disp : 0;
  const placementTolUm = 0.1 * w0Mm * 1000;

  return {
    ok,
    thetaLDeg: thetaL / DEG,
    dispRadPerNm: disp,
    meanSpacingNm,
    focalMm,
    pitchMm,
    pitchMinMm,
    pitchMaxMm,
    fibers,
    arrayLengthMm,
    nmPerMm: 1 / (focalMm * disp),
    fieldHalfAngleDeg,
    fiberNA,
    wGratingMm: wG,
    spotDiamMm,
    footprintMm,
    footprintMaxMm,
    gratingLengthMm,
    gratingHeightMm,
    lensApertureMm,
    nChannels: n,
    totalPowerW,
    peakBeamWcm2,
    peakSurfaceWcm2,
    thresholdFraction,
    minSpotForThresholdMm,
    divHalfRad,
    rayleighM,
    acceptanceNm,
    linewidthOverAcceptance,
    spacingOverAcceptance,
    smearFwhmRad,
    smearRatio,
    m2Factor,
    combinedM2,
    maxLinewidthNm,
    placementTolUm,
  };
}

/** MFD (µm) that gives a requested 1/e² spot diameter D (mm) on the grating. */
export function mfdForSpot(spotDiamMm: number, focalMm: number, lambdaNm: number, m2: number): number {
  // D = 2 M² λ F /(π w0) ⇒ w0 = 2 M² λ F /(π D); MFD = 2 w0
  const lamMm = lambdaNm * 1e-6;
  const w0Mm = (2 * m2 * lamMm * focalMm) / (Math.PI * spotDiamMm);
  return 2 * w0Mm * 1000;
}

export const DEFAULT_LAYOUT = {
  hold: 'pitch' as HoldMode,
  pitchMm: 0.5,
  focalMm: 250,
  mfdUm: 20,
  fiberM2: 1.1,
  powerPerChW: 1000,
  linewidthNm: 0.05,
  thresholdKWcm2: 100,
  targetM2: 1.3,
};

/** False-colour map for near-IR wavelengths across the band (blue→red). */
export function bandColor(lambdaNm: number, minNm: number, maxNm: number): string {
  const t = maxNm > minNm ? (lambdaNm - minNm) / (maxNm - minNm) : 0.5;
  const hue = 260 - 260 * Math.max(0, Math.min(1, t));
  return `hsl(${hue.toFixed(0)}, 90%, 60%)`;
}
