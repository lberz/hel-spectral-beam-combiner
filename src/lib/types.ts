/** Spectral lineshape family for each channel. */
export type Lineshape = 'gaussian' | 'lorentzian' | 'sech2';

export interface Channel {
  id: number;
  /** Center wavelength (nm) */
  lambdaNm: number;
  /** Optical power (W) */
  powerW: number;
  /** Spectral FWHM (nm) */
  fwhmNm: number;
  shape: Lineshape;
  /** Far-field 1/e² angular diameter (µrad) */
  spotUrad: number;
  /** Soft enable — faulted channels keep λ but contribute zero power */
  enabled: boolean;
}

export interface GratingParams {
  /** Groove density (lines/mm) */
  grooveDensity: number;
  /**
   * Design / Littrow wavelength (nm). AOI is set so θᵢ = θd at this λ
   * (autocollimating Littrow mount for the band center).
   */
  littrowLambdaNm: number;
  /**
   * Angle of incidence (deg). In Littrow mode this is derived:
   * θ_L = asin(m λ G / 2) and equals θd at littrowLambdaNm.
   */
  aoiDeg: number;
  /** Diffraction order (typically +1) */
  order: number;
}

export interface GlobalParams {
  nChannels: number;
  /** Band start wavelength (nm) */
  lambdaMinNm: number;
  /** Band end wavelength (nm) */
  lambdaMaxNm: number;
  /** Global power scale multiplier */
  powerScale: number;
  /** Global bandwidth scale multiplier */
  bandwidthScale: number;
  /** Global spot-size scale multiplier */
  spotScale: number;
  grating: GratingParams;
}

export interface KPIs {
  totalPowerW: number;
  spectralFill: number;
  maxPairwiseOverlap: number;
  maxOverlapPair: [number, number] | null;
  /** Approx combined beam quality: σ_θ / θ_spot (dimensionless, lower better) */
  combinedBeamMetric: number;
  powerWeightedCentroidNm: number;
  meanGapNm: number;
  minGapNm: number;
  maxGapNm: number;
  unusedGapFraction: number;
  angularSpanMrad: number;
  dispersionUradPerNm: number;
}

export type PresetId =
  | 'equal'
  | 'powerTaper'
  | 'narrowHighFill'
  | 'wideLowCrosstalk'
  | 'oneFaulted';
