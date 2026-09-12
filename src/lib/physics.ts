import type { Channel, GlobalParams, GratingParams, KPIs, Lineshape } from './types';

const LN2 = Math.log(2);
const SECH2_FWHM_FACTOR = 2 * Math.acosh(Math.SQRT2); // ≈ 1.762747

/** Normalized lineshape peaking at 1.0 at λ0. */
export function lineshapeValue(
  lambdaNm: number,
  lambda0: number,
  fwhmNm: number,
  shape: Lineshape,
): number {
  if (fwhmNm <= 0) return lambdaNm === lambda0 ? 1 : 0;
  const x = lambdaNm - lambda0;
  switch (shape) {
    case 'gaussian': {
      // FWHM = 2√(2 ln 2) σ → I ∝ exp(-4 ln2 (x/FWHM)²)
      return Math.exp((-4 * LN2 * x * x) / (fwhmNm * fwhmNm));
    }
    case 'lorentzian': {
      const t = (2 * x) / fwhmNm;
      return 1 / (1 + t * t);
    }
    case 'sech2': {
      // sech²(a x) has FWHM = 2 acosh(√2) / a
      const a = SECH2_FWHM_FACTOR / fwhmNm;
      const s = 1 / Math.cosh(a * x);
      return s * s;
    }
  }
}

/** Spectral density S(λ) in W/nm (peak-normalized so ∫≈P for pedagogical use). */
export function channelSpectrum(
  ch: Channel,
  lambdaGrid: Float64Array,
  powerScale: number,
  bandwidthScale: number,
): Float64Array {
  const out = new Float64Array(lambdaGrid.length);
  if (!ch.enabled) return out;
  const fwhm = Math.max(1e-6, ch.fwhmNm * bandwidthScale);
  const P = ch.powerW * powerScale;
  // Approximate integral of unit-peak lineshape ≈ k * FWHM
  // Gaussian ∫ ≈ FWHM * √(π/(4 ln2)) ; Lorentzian diverges — use truncated norm
  const unitArea = approximateUnitArea(ch.shape, fwhm);
  const scale = unitArea > 0 ? P / unitArea : 0;
  for (let i = 0; i < lambdaGrid.length; i++) {
    out[i] = scale * lineshapeValue(lambdaGrid[i], ch.lambdaNm, fwhm, ch.shape);
  }
  return out;
}

function approximateUnitArea(shape: Lineshape, fwhm: number): number {
  switch (shape) {
    case 'gaussian':
      return fwhm * Math.sqrt(Math.PI / (4 * LN2));
    case 'lorentzian':
      // Truncated Lorentzian over ±20 FWHM window ≈ (π/2)*FWHM * (2/π atan(40)) ≈ 0.984 * (π FWHM / 2)
      return (Math.PI * fwhm) / 2;
    case 'sech2': {
      // ∫ sech²(a x) dx = (2/a) ; a = SECH2_FWHM_FACTOR / FWHM
      return (2 * fwhm) / SECH2_FWHM_FACTOR;
    }
  }
}

/**
 * Littrow angle (deg) for wavelength λ (nm).
 * Autocollimating condition θᵢ = θd = θ_L:
 *   2 sin(θ_L) = m λ G   (λ in mm, G in lines/mm)
 * Returns null if |m λ G / 2| > 1 (not physical).
 */
export function littrowAngleDeg(
  lambdaNm: number,
  grooveDensity: number,
  order: number,
): number | null {
  const lambdaMm = lambdaNm * 1e-6; // nm → mm
  const arg = (order * lambdaMm * grooveDensity) / 2;
  if (Math.abs(arg) > 1) return null;
  return (Math.asin(arg) * 180) / Math.PI;
}

/**
 * Sync grating AOI to Littrow at grating.littrowLambdaNm.
 * Keeps θᵢ = θd at the design wavelength; other λ walk off via θd(λ).
 */
export function withLittrowAoi(grating: GratingParams): GratingParams {
  const th = littrowAngleDeg(
    grating.littrowLambdaNm,
    grating.grooveDensity,
    grating.order,
  );
  return { ...grating, aoiDeg: th ?? grating.aoiDeg };
}

/**
 * Diffraction angle θd (deg) for wavelength λ (nm) at fixed AOI.
 * Grating equation: sin(θi) + sin(θd) = m λ G
 * In this app AOI is the Littrow angle at littrowLambdaNm, so at that λ, θd = θᵢ.
 * Returns null if |RHS| > 1 (evanescent / not diffracted).
 */
export function diffractionAngleDeg(
  lambdaNm: number,
  grooveDensity: number,
  aoiDeg: number,
  order: number,
): number | null {
  const lambdaMm = lambdaNm * 1e-6; // nm → mm
  const rhs = order * lambdaMm * grooveDensity - Math.sin((aoiDeg * Math.PI) / 180);
  if (Math.abs(rhs) > 1) return null;
  return (Math.asin(rhs) * 180) / Math.PI;
}

/**
 * Approximate angular dispersion dθd/dλ at λ0 (µrad/nm) for fixed AOI.
 * dθd/dλ = m G / cos(θd). At exact Littrow (θd = θᵢ = θ_L) this is m G / cos(θ_L).
 */
export function angularDispersionUradPerNm(
  lambdaNm: number,
  grooveDensity: number,
  aoiDeg: number,
  order: number,
): number {
  const th = diffractionAngleDeg(lambdaNm, grooveDensity, aoiDeg, order);
  if (th === null) return 0;
  const cosTd = Math.cos((th * Math.PI) / 180);
  if (Math.abs(cosTd) < 1e-9) return 0;
  return (Math.abs(order) * grooveDensity) / Math.abs(cosTd);
}

export function buildLambdaGrid(
  lambdaMinNm: number,
  lambdaMaxNm: number,
  points = 1200,
): Float64Array {
  const pad = (lambdaMaxNm - lambdaMinNm) * 0.08;
  const lo = lambdaMinNm - pad;
  const hi = lambdaMaxNm + pad;
  const grid = new Float64Array(points);
  for (let i = 0; i < points; i++) {
    grid[i] = lo + ((hi - lo) * i) / (points - 1);
  }
  return grid;
}

export function createEvenChannels(
  n: number,
  lambdaMinNm: number,
  lambdaMaxNm: number,
  defaults?: Partial<Pick<Channel, 'powerW' | 'fwhmNm' | 'shape' | 'spotUrad'>>,
): Channel[] {
  const powerW = defaults?.powerW ?? 100;
  const fwhmNm = defaults?.fwhmNm ?? 0.4;
  const shape = defaults?.shape ?? 'gaussian';
  const spotUrad = defaults?.spotUrad ?? 50;
  const channels: Channel[] = [];
  for (let i = 0; i < n; i++) {
    const lambdaNm =
      n === 1
        ? (lambdaMinNm + lambdaMaxNm) / 2
        : lambdaMinNm + ((lambdaMaxNm - lambdaMinNm) * i) / (n - 1);
    channels.push({
      id: i + 1,
      lambdaNm,
      powerW,
      fwhmNm,
      shape,
      spotUrad,
      enabled: true,
    });
  }
  return channels;
}

/** Redistribute λ evenly across current band; keep other props. */
export function redistributeWavelengths(
  channels: Channel[],
  lambdaMinNm: number,
  lambdaMaxNm: number,
): Channel[] {
  const n = channels.length;
  return channels.map((ch, i) => ({
    ...ch,
    lambdaNm:
      n === 1
        ? (lambdaMinNm + lambdaMaxNm) / 2
        : lambdaMinNm + ((lambdaMaxNm - lambdaMinNm) * i) / (n - 1),
  }));
}

function trapz(y: Float64Array, dx: number): number {
  if (y.length < 2) return 0;
  let s = 0.5 * (y[0] + y[y.length - 1]);
  for (let i = 1; i < y.length - 1; i++) s += y[i];
  return s * dx;
}

/** Pairwise spectral overlap ∈ [0,1]: ∫ min(Si,Sj) / √(∫Si ∫Sj) style Jaccard-ish. */
export function pairwiseOverlap(
  a: Float64Array,
  b: Float64Array,
  dx: number,
): number {
  const minArr = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) minArr[i] = Math.min(a[i], b[i]);
  const inter = trapz(minArr, dx);
  const ia = trapz(a, dx);
  const ib = trapz(b, dx);
  const denom = Math.min(ia, ib);
  if (denom <= 0) return 0;
  return Math.min(1, inter / denom);
}

export function computeKPIs(
  channels: Channel[],
  params: GlobalParams,
): KPIs {
  const { lambdaMinNm, lambdaMaxNm, powerScale, bandwidthScale, spotScale, grating } =
    params;
  const active = channels.filter((c) => c.enabled);
  const totalPowerW = active.reduce((s, c) => s + c.powerW * powerScale, 0);

  const grid = buildLambdaGrid(lambdaMinNm, lambdaMaxNm, 800);
  const dx = grid.length > 1 ? grid[1] - grid[0] : 1;
  const spectra = channels.map((ch) =>
    channelSpectrum(ch, grid, powerScale, bandwidthScale),
  );

  // Combined spectrum
  const combined = new Float64Array(grid.length);
  for (const s of spectra) {
    for (let i = 0; i < grid.length; i++) combined[i] += s[i];
  }

  // Spectral fill: fraction of band where combined > 5% of peak
  let peak = 0;
  for (let i = 0; i < combined.length; i++) if (combined[i] > peak) peak = combined[i];
  const thresh = peak * 0.05;
  let filled = 0;
  let inBand = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] >= lambdaMinNm && grid[i] <= lambdaMaxNm) {
      inBand++;
      if (combined[i] >= thresh) filled++;
    }
  }
  const spectralFill = inBand > 0 ? filled / inBand : 0;

  // Max pairwise overlap among enabled
  let maxPairwiseOverlap = 0;
  let maxOverlapPair: [number, number] | null = null;
  const enabledIdx = channels
    .map((c, i) => (c.enabled ? i : -1))
    .filter((i) => i >= 0);
  for (let a = 0; a < enabledIdx.length; a++) {
    for (let b = a + 1; b < enabledIdx.length; b++) {
      const ia = enabledIdx[a];
      const ib = enabledIdx[b];
      const o = pairwiseOverlap(spectra[ia], spectra[ib], dx);
      if (o > maxPairwiseOverlap) {
        maxPairwiseOverlap = o;
        maxOverlapPair = [channels[ia].id, channels[ib].id];
      }
    }
  }

  // Gaps between sorted enabled λ
  const sorted = [...active].sort((a, b) => a.lambdaNm - b.lambdaNm);
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push(sorted[i].lambdaNm - sorted[i - 1].lambdaNm);
  }
  const meanGapNm = gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : 0;
  const minGapNm = gaps.length ? Math.min(...gaps) : 0;
  const maxGapNm = gaps.length ? Math.max(...gaps) : 0;

  // Unused gap: gaps larger than mean FWHM * 3 considered "unused"
  const meanFwhm =
    active.length > 0
      ? active.reduce((s, c) => s + c.fwhmNm * bandwidthScale, 0) / active.length
      : 0.4;
  const band = lambdaMaxNm - lambdaMinNm;
  const occupiedApprox = active.reduce(
    (s, c) => s + 2.5 * c.fwhmNm * bandwidthScale,
    0,
  );
  const unusedGapFraction =
    band > 0 ? Math.max(0, Math.min(1, 1 - occupiedApprox / band)) : 0;

  // Power-weighted centroid
  let pwSum = 0;
  let pSum = 0;
  for (const c of active) {
    const p = c.powerW * powerScale;
    pwSum += p * c.lambdaNm;
    pSum += p;
  }
  const powerWeightedCentroidNm = pSum > 0 ? pwSum / pSum : (lambdaMinNm + lambdaMaxNm) / 2;

  // Dispersion at band center
  const lambdaC = (lambdaMinNm + lambdaMaxNm) / 2;
  const dispersionUradPerNm = angularDispersionUradPerNm(
    lambdaC,
    grating.grooveDensity,
    grating.aoiDeg,
    grating.order,
  );

  // Angular positions & combined beam metric
  const angles: { th: number; p: number; spot: number }[] = [];
  for (const c of active) {
    const th = diffractionAngleDeg(
      c.lambdaNm,
      grating.grooveDensity,
      grating.aoiDeg,
      grating.order,
    );
    if (th !== null) {
      angles.push({
        th,
        p: c.powerW * powerScale,
        spot: c.spotUrad * spotScale,
      });
    }
  }

  let angularSpanMrad = 0;
  let combinedBeamMetric = 0;
  if (angles.length > 0) {
    const ths = angles.map((a) => a.th);
    angularSpanMrad = ((Math.max(...ths) - Math.min(...ths)) * Math.PI) / 180 * 1000;

    // Power-weighted mean angle (deg)
    const wSum = angles.reduce((s, a) => s + a.p, 0);
    const meanTh =
      wSum > 0 ? angles.reduce((s, a) => s + a.p * a.th, 0) / wSum : angles[0].th;
    // RMS angular walk-off in µrad relative to mean
    let varSum = 0;
    for (const a of angles) {
      const dUrad = ((a.th - meanTh) * Math.PI) / 180 * 1e6;
      varSum += a.p * dUrad * dUrad;
    }
    const sigmaUrad = wSum > 0 ? Math.sqrt(varSum / wSum) : 0;
    const meanSpot =
      wSum > 0 ? angles.reduce((s, a) => s + a.p * a.spot, 0) / wSum : 50;
    // Metric ≈ σ_walk / (spot/2) — >1 means walk-off dominates individual spots
    combinedBeamMetric = meanSpot > 0 ? sigmaUrad / (meanSpot / 2) : 0;
  }

  void meanFwhm;

  return {
    totalPowerW,
    spectralFill,
    maxPairwiseOverlap,
    maxOverlapPair,
    combinedBeamMetric,
    powerWeightedCentroidNm,
    meanGapNm,
    minGapNm,
    maxGapNm,
    unusedGapFraction,
    angularSpanMrad,
    dispersionUradPerNm,
  };
}

const _defaultGrating = withLittrowAoi({
  grooveDensity: 1000,
  littrowLambdaNm: 1055,
  aoiDeg: 0,
  order: 1,
});

export const DEFAULT_GLOBAL: GlobalParams = {
  nChannels: 30,
  lambdaMinNm: 1030,
  lambdaMaxNm: 1080,
  powerScale: 1,
  bandwidthScale: 1,
  spotScale: 1,
  grating: _defaultGrating,
};
