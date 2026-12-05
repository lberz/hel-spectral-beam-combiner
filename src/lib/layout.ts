/**
 * SBC optical layout model: fiber array → transform lens → grating.
 *
 * Geometry (paraxial lens, exact grating equation, top-down dispersion plane):
 *   - Fibers sit in the front focal plane of a transform lens of focal length F.
 *   - The grating sits in the back focal plane, so every collimated channel
 *     lands centred on the same spot.
 *   - The combined beam leaves along ONE fixed direction θd. Channel λᵢ must
 *     therefore arrive at θᵢ(λ) with  sin θᵢ(λ) = m λ G − sin θd,
 *     and fiber i sits at yᵢ = F · tan(θᵢ(λ) − θᵢ(λ_L)).
 *
 * Three ways to get the output out (OutputMode):
 *   'inplane'    θi − θd = δ exactly, with sin θi + sin θd = m λ_L G at λ_L.
 *                Output leaves in the same plane, δ away from the input path.
 *   'outofplane' exact Littrow in the dispersion plane + a conical tilt φ of
 *                the grating: output returns 2φ out of the page.
 *   'littrow'    exact Littrow (θi = θd): output retraces into the fibers.
 *
 * Gaussian beams with fiber beam quality M²:
 *   w0       = MFD / 2                    (fiber mode radius, 1/e²)
 *   θ_fiber  = M² λ / (π w0)              (fiber 1/e² half-angle ≈ "NA")
 *   w_g      = F · θ_fiber                (collimated 1/e² radius, ⟂ to beam)
 *   footprint= 2 w_g / cos θi             (along the grating)
 *   w_out    = w_g · cos θd / cos θi      (output radius, dispersion plane)
 *   θ_out    = M² λ / (π w_out)           (output half-angle, dispersion plane)
 *
 * Two different dispersions appear when θi ≠ θd:
 *   dθi/dλ at fixed output direction = m G / cos θi   (sets the fiber array)
 *   dθd/dλ at fixed input direction  = m G / cos θd   (linewidth smear)
 *
 * All formulas are approximate and pedagogical — not a performance prediction.
 */

export type HoldMode = 'pitch' | 'focal';
export type OutputMode = 'inplane' | 'outofplane' | 'littrow';

export interface LayoutInputs {
  /** Enabled channel centre wavelengths (nm), any order */
  lambdasNm: number[];
  /** Littrow design wavelength (nm) */
  lambdaLNm: number;
  /** Groove density (lines/mm) */
  grooveDensity: number;
  /** Diffraction order */
  order: number;
  /** How the output beam is separated from the inputs */
  mode: OutputMode;
  /** In-plane deviation angle δ = θi − θd (deg), 'inplane' mode */
  deltaDeg: number;
  /** Conical (out-of-plane) grating tilt φ (mrad), 'outofplane' mode */
  phiMrad: number;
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
  /** Fiber position in front focal plane (mm); negative = short-λ side (drawn up) */
  yMm: number;
}

export type PickLocation = 'before-lens' | 'after-lens' | 'beyond-array';

export interface LayoutFail {
  ok: false;
  error: string;
}

export interface LayoutOk {
  ok: true;
  mode: OutputMode;
  /** Incidence / diffraction angle at λ_L (deg) and their difference */
  thetaIDeg: number;
  thetaDDeg: number;
  deltaDeg: number;
  /** Retained name: = thetaIDeg (the Littrow angle when δ = 0) */
  thetaLDeg: number;
  /** dθi/dλ at fixed output = mG/cosθi (rad/nm): maps position → λ */
  dispRadPerNm: number;
  /** dθd/dλ at fixed input = mG/cosθd (rad/nm): linewidth smear */
  dispOutRadPerNm: number;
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
  /** 1/e² radius / diameter of each collimated input beam (mm) */
  wGratingMm: number;
  spotDiamMm: number;
  /** 1/e² footprint length along the grating (mm) at θi(λ_L) / worst channel */
  footprintMm: number;
  footprintMaxMm: number;
  gratingLengthMm: number;
  gratingHeightMm: number;
  lensApertureMm: number;
  nChannels: number;
  totalPowerW: number;
  peakBeamWcm2: number;
  peakSurfaceWcm2: number;
  thresholdFraction: number;
  minSpotForThresholdMm: number;
  /** Output beam 1/e² radius in the dispersion plane (mm); vertical = wGratingMm */
  wOutMm: number;
  outDiamMm: number;
  /** Output half-angle, dispersion plane (rad) = M²λ/(π w_out) */
  divHalfOutRad: number;
  /** Output half-angle, vertical plane (rad) = w0/F */
  divHalfRad: number;
  rayleighM: number;
  acceptanceNm: number;
  linewidthOverAcceptance: number;
  spacingOverAcceptance: number;
  smearFwhmRad: number;
  smearRatio: number;
  m2Factor: number;
  combinedM2: number;
  maxLinewidthNm: number;
  placementTolUm: number;

  /* ---- output extraction ---- */
  /** Output chief-ray direction in (x along axis from fibers → grating, y down) */
  outDir: [number, number];
  /** 'inplane': distance from grating (along axis) at which output and input fan no longer overlap (mm) */
  zSepMm: number;
  /** 'inplane': gap between output and input envelope at the lens plane (mm); >0 clears */
  gapAtLensMm: number;
  /** 'inplane': smallest δ (deg) giving gap ≥ 0 at the lens plane, or null */
  minDeltaDeg: number | null;
  /** 'outofplane': vertical lift of output centre at lens / fiber plane (mm) */
  liftAtLensMm: number;
  liftAtFibersMm: number;
  /** 'outofplane': pick-off distance from grating where output clears input (mm) ≈ w/φ = D/(2φ) */
  zPickMm: number;
  pickLocation: PickLocation;
  /** φ (mrad) needed for pick-off before the lens / before the fiber plane */
  phiMinLensMrad: number;
  phiMinArrayMrad: number;
  /** Conical shift of the Littrow wavelength ≈ λ φ²/2 (nm) */
  conicalShiftNm: number;
}

export type LayoutResult = LayoutFail | LayoutOk;

const FWHM_PER_SIGMA = 2 * Math.sqrt(2 * Math.LN2); // 2.3548
const DEG = Math.PI / 180;

/** Solve θi, θd (rad) from m λ G = sin θi + sin θd with θi − θd = δ. */
export function solveAngles(
  mlG: number,
  deltaRad: number,
): { thI: number; thD: number } | null {
  const s0 = mlG / (2 * Math.cos(deltaRad / 2));
  if (!Number.isFinite(s0) || Math.abs(s0) >= 1) return null;
  const th0 = Math.asin(s0);
  return { thI: th0 + deltaRad / 2, thD: th0 - deltaRad / 2 };
}

export function computeLayout(inp: LayoutInputs, skipMin = false): LayoutResult {
  const lambdas = [...inp.lambdasNm].sort((a, b) => a - b);
  const n = lambdas.length;
  if (n < 2) return { ok: false, error: 'Need at least 2 enabled channels.' };
  const m = inp.order;
  const Gmm = inp.grooveDensity; // lines/mm
  const mlG = m * inp.lambdaLNm * 1e-6 * Gmm; // = sin θi + sin θd at λ_L

  const deltaRad = inp.mode === 'inplane' ? inp.deltaDeg * DEG : 0;
  const ang = solveAngles(mlG, deltaRad);
  if (!ang) {
    const cap = inp.mode === 'inplane' ? 2 * Math.cos(deltaRad / 2) : 2;
    return {
      ok: false,
      error:
        `Geometry impossible: m·λ_L·G = ${mlG.toFixed(3)} but sin θi + sin θd can reach at most ` +
        `${cap.toFixed(3)}${inp.mode === 'inplane' ? ` for δ = ${inp.deltaDeg.toFixed(1)}°` : ''} — no real diffraction angle. ` +
        `Lower the groove density (max ≈ ${Math.floor((cap / (Math.abs(m) * inp.lambdaLNm * 1e-6)))} l/mm here), ` +
        (inp.mode === 'inplane' ? 'reduce δ, ' : '') +
        `or lower λ_L / order.`,
    };
  }
  const { thI: thI0, thD: thD0 } = ang;
  if (Math.abs(thI0) > 85 * DEG || Math.abs(thD0) > 85 * DEG) {
    return {
      ok: false,
      error:
        `Geometry impractical: θi = ${(thI0 / DEG).toFixed(1)}°, θd = ${(thD0 / DEG).toFixed(1)}° ` +
        `(too close to grazing). Lower the groove density or δ.`,
    };
  }
  const cosI = Math.cos(thI0);
  const cosD = Math.cos(thD0);
  const dispIn = (Math.abs(m) * Gmm * 1e-6) / cosI;
  const dispOut = (Math.abs(m) * Gmm * 1e-6) / cosD;
  const meanSpacingNm = (lambdas[n - 1] - lambdas[0]) / (n - 1);

  let focalMm: number;
  if (inp.hold === 'pitch') {
    focalMm = meanSpacingNm > 0 ? inp.pitchMm / (dispIn * meanSpacingNm) : inp.focalMm;
  } else {
    focalMm = inp.focalMm;
  }
  const pitchMm = focalMm * dispIn * meanSpacingNm;

  let bad = false;
  const fibers: FiberPos[] = lambdas.map((lam) => {
    const s = m * lam * 1e-6 * Gmm - Math.sin(thD0);
    if (Math.abs(s) >= 0.995) bad = true;
    const th = Math.asin(Math.max(-1, Math.min(1, s)));
    return { lambdaNm: lam, thetaInDeg: th / DEG, yMm: focalMm * Math.tan(th - thI0) };
  });
  if (bad) {
    return {
      ok: false,
      error: 'Some channels have no real incidence angle for this output direction — narrow the band or lower G.',
    };
  }
  let pitchMinMm = Infinity;
  let pitchMaxMm = 0;
  for (let i = 1; i < fibers.length; i++) {
    const d = fibers[i].yMm - fibers[i - 1].yMm;
    pitchMinMm = Math.min(pitchMinMm, d);
    pitchMaxMm = Math.max(pitchMaxMm, d);
  }
  const arrayLengthMm = fibers[n - 1].yMm - fibers[0].yMm;
  const fieldHalfAngleDeg = fibers.reduce(
    (mx, f) => Math.max(mx, Math.abs(f.thetaInDeg - thI0 / DEG)),
    0,
  );

  // Gaussian beam
  const lamMm = inp.lambdaLNm * 1e-6;
  const w0Mm = (inp.mfdUm / 2) * 1e-3;
  const fiberNA = (inp.fiberM2 * lamMm) / (Math.PI * w0Mm);
  const wG = focalMm * fiberNA;
  const spotDiamMm = 2 * wG;
  const footprintMm = spotDiamMm / cosI;
  const cosMin = fibers.reduce(
    (mn, f) => Math.min(mn, Math.cos(f.thetaInDeg * DEG)),
    cosI,
  );
  const footprintMaxMm = spotDiamMm / cosMin;
  const gratingLengthMm = 2 * footprintMaxMm;
  const gratingHeightMm = 2 * spotDiamMm;
  const lensApertureMm = arrayLengthMm + 2 * spotDiamMm;

  // Irradiance (incident beam spread over the tilted surface)
  const totalPowerW = n * inp.powerPerChW;
  const wCm = wG / 10;
  const peakBeamWcm2 = (2 * totalPowerW) / (Math.PI * wCm * wCm);
  const peakSurfaceWcm2 = peakBeamWcm2 * cosI;
  const thrW = inp.thresholdKWcm2 * 1e3;
  const thresholdFraction = peakSurfaceWcm2 / thrW;
  const minSpotForThresholdMm = 2 * 10 * Math.sqrt((2 * totalPowerW * cosI) / (Math.PI * thrW));

  // Output beam (anamorphic when θi ≠ θd)
  const wOutMm = (wG * cosD) / cosI;
  const divHalfRad = w0Mm / focalMm; // vertical plane = M²λ/(π w_g)
  const divHalfOutRad = divHalfRad * (cosI / cosD); // dispersion plane
  const rayleighM = (Math.PI * wG * wG) / (inp.fiberM2 * lamMm) / 1000;

  // Spectral acceptance: input-angle error / fiber-array dispersion
  const acceptanceNm = divHalfRad / dispIn;
  const linewidthOverAcceptance = inp.linewidthNm / acceptanceNm;
  const spacingOverAcceptance = meanSpacingNm / acceptanceNm;

  // Linewidth smear at the output (fixed input direction), dispersion plane:
  // σ_add = dispOut·FWHM/2.355 ; σ_beam = θ_out/2 ; M²' = M² √(1 + (σ_add/σ_beam)²)
  const smearFwhmRad = dispOut * inp.linewidthNm;
  const sigmaAdd = smearFwhmRad / FWHM_PER_SIGMA;
  const sigmaBeam = divHalfOutRad / 2;
  const smearRatio = sigmaAdd / sigmaBeam;
  const m2Factor = Math.sqrt(1 + smearRatio * smearRatio);
  const combinedM2 = inp.fiberM2 * m2Factor;
  const q = inp.targetM2 / inp.fiberM2;
  const maxLinewidthNm =
    q > 1 ? (Math.sqrt(q * q - 1) * sigmaBeam * FWHM_PER_SIGMA) / dispOut : 0;
  const placementTolUm = 0.1 * w0Mm * 1000;

  // ---- Output extraction geometry ----
  const dRad = deltaRad;
  const outDir: [number, number] = [-Math.cos(dRad), -Math.sin(dRad)];
  const upExtent = Math.max(0, -fibers[0].yMm); // fan edge on the side the output leaves
  let zSepMm = Infinity;
  let gapAtLensMm = Infinity;
  let minDeltaDeg: number | null = null;
  if (inp.mode === 'inplane' && dRad > 0) {
    const slope = Math.tan(dRad) - upExtent / focalMm;
    zSepMm = slope > 0 ? (wG + wOutMm / Math.cos(dRad)) / slope : Infinity;
    gapAtLensMm = focalMm * Math.tan(dRad) - wOutMm / Math.cos(dRad) - (upExtent + wG);
    if (!skipMin) {
      for (let d = 0.25; d <= 60; d += 0.25) {
        const t = computeLayout({ ...inp, deltaDeg: d }, true);
        if (t.ok && t.gapAtLensMm >= 0) {
          minDeltaDeg = d;
          break;
        }
      }
    }
  }
  const phi = inp.phiMrad * 1e-3;
  const liftAtLensMm = 2 * phi * focalMm;
  const liftAtFibersMm = 2 * phi * 2 * focalMm;
  // Output centre rises 2φu; inputs sit at 0 with radius w. Clear when 2φu ≥ w_in + w_out = 2w.
  const zPickMm = phi > 0 ? wG / phi : Infinity;
  const pickLocation: PickLocation =
    zPickMm <= focalMm ? 'before-lens' : zPickMm <= 2 * focalMm ? 'after-lens' : 'beyond-array';
  const phiMinLensMrad = (wG / focalMm) * 1e3;
  const phiMinArrayMrad = (wG / (2 * focalMm)) * 1e3;
  const conicalShiftNm = inp.lambdaLNm * phi * phi * 0.5;

  return {
    ok: true,
    mode: inp.mode,
    thetaIDeg: thI0 / DEG,
    thetaDDeg: thD0 / DEG,
    deltaDeg: (thI0 - thD0) / DEG,
    thetaLDeg: thI0 / DEG,
    dispRadPerNm: dispIn,
    dispOutRadPerNm: dispOut,
    meanSpacingNm,
    focalMm,
    pitchMm,
    pitchMinMm,
    pitchMaxMm,
    fibers,
    arrayLengthMm,
    nmPerMm: 1 / (focalMm * dispIn),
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
    wOutMm,
    outDiamMm: 2 * wOutMm,
    divHalfOutRad,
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
    outDir,
    zSepMm,
    gapAtLensMm,
    minDeltaDeg,
    liftAtLensMm,
    liftAtFibersMm,
    zPickMm,
    pickLocation,
    phiMinLensMrad,
    phiMinArrayMrad,
    conicalShiftNm,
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
  mode: 'inplane' as OutputMode,
  deltaDeg: 8,
  phiMrad: 10,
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
