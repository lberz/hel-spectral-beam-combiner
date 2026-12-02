// Numeric sanity check for src/lib/layout.ts with the default design.
// Run: node scripts/check-layout.ts   (Node ≥ 22.6 strips TS types natively)
import { computeLayout, DEFAULT_LAYOUT, mfdForSpot } from '../src/lib/layout.ts';

const N = 30;
const lambdas = Array.from({ length: N }, (_, i) => 1030 + (i * 50) / (N - 1));
const base = { lambdasNm: lambdas, lambdaLNm: 1055, grooveDensity: 1000, order: 1 };
const r = computeLayout({ ...base, ...DEFAULT_LAYOUT });

let fails = 0;
function check(name: string, got: number, want: number, relTol = 1e-3) {
  const ok = Math.abs(got - want) <= relTol * Math.abs(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${got.toPrecision(6)} (expect ${want.toPrecision(6)})`);
}

// Independent hand calcs
const thL = Math.asin(1055e-6 * 1000 / 2);
const disp = 1000e-6 / Math.cos(thL); // rad/nm
const dl = 50 / 29;
const F = 0.5 / (disp * dl); // mm
const lam = 1055e-6; // mm
const w0 = 0.010; // mm
const wG = 1.1 * lam * F / (Math.PI * w0);
const P = 30 * 1000;
const I0 = 2 * P / (Math.PI * (wG / 10) ** 2);
const div = w0 / F;
const sigAdd = disp * 0.05 / 2.35482;
const ratio = sigAdd / (div / 2);

check('theta_L (deg)', r.thetaLDeg, thL * 180 / Math.PI);
check('dispersion (mrad/nm)', r.dispRadPerNm * 1e3, disp * 1e3);
check('F (mm)', r.focalMm, F);
check('mean pitch (mm)', r.pitchMm, 0.5);
check('spot 1/e2 diam (mm)', r.spotDiamMm, 2 * wG);
check('spot via 2·F·NA (mm)', 2 * r.focalMm * r.fiberNA, 2 * wG);
check('footprint (mm)', r.footprintMm, 2 * wG / Math.cos(thL));
check('peak surface W/cm2', r.peakSurfaceWcm2, I0 * Math.cos(thL));
check('divergence half-angle (urad)', r.divHalfRad * 1e6, div * 1e6);
check('div = M2 λ/(π w_g)', r.divHalfRad, 1.1 * lam / (Math.PI * wG));
check('acceptance (nm)', r.acceptanceNm, div / disp);
check('M2 combined', r.combinedM2, 1.1 * Math.sqrt(1 + ratio ** 2));
check('mfdForSpot round trip (um)', mfdForSpot(r.spotDiamMm, r.focalMm, 1055, 1.1), 20);
check('array length (mm, exact grating eq.)', r.arrayLengthMm, r.fibers[29].yMm - r.fibers[0].yMm);

console.log('\n--- Default derived numbers ---');
const out: Record<string, string> = {
  'θ_L': `${r.thetaLDeg.toFixed(3)}°`,
  'dθ/dλ': `${(r.dispRadPerNm * 1e3).toFixed(4)} mrad/nm`,
  'channel spacing': `${r.meanSpacingNm.toFixed(3)} nm`,
  'F (pitch held at 0.5 mm)': `${r.focalMm.toFixed(1)} mm`,
  'pitch min/max (exact)': `${(r.pitchMinMm * 1e3).toFixed(1)} / ${(r.pitchMaxMm * 1e3).toFixed(1)} µm`,
  'array length': `${r.arrayLengthMm.toFixed(2)} mm`,
  'nm per mm at fiber plane': `${r.nmPerMm.toFixed(3)}`,
  'field half-angle': `${r.fieldHalfAngleDeg.toFixed(3)}°`,
  'fiber NA (1/e² half-angle)': `${(r.fiberNA * 1e3).toFixed(2)} mrad`,
  'spot diameter on grating (1/e²)': `${r.spotDiamMm.toFixed(2)} mm`,
  'footprint at θ_L / worst': `${r.footprintMm.toFixed(2)} / ${r.footprintMaxMm.toFixed(2)} mm`,
  'suggested grating L × H': `${r.gratingLengthMm.toFixed(1)} × ${r.gratingHeightMm.toFixed(1)} mm`,
  'lens clear aperture': `${r.lensApertureMm.toFixed(1)} mm`,
  'total power': `${r.totalPowerW} W`,
  'peak irradiance (beam / grating surface)': `${(r.peakBeamWcm2 / 1e3).toFixed(1)} / ${(r.peakSurfaceWcm2 / 1e3).toFixed(1)} kW/cm²`,
  'fraction of 100 kW/cm² illustrative': `${(r.thresholdFraction * 100).toFixed(1)} %`,
  'min spot for threshold': `${r.minSpotForThresholdMm.toFixed(2)} mm`,
  'output divergence half-angle': `${(r.divHalfRad * 1e6).toFixed(1)} µrad`,
  'Rayleigh range': `${r.rayleighM.toFixed(0)} m`,
  'wavelength acceptance': `${(r.acceptanceNm * 1e3).toFixed(1)} pm`,
  'linewidth / acceptance': r.linewidthOverAcceptance.toFixed(2),
  'spacing / acceptance': r.spacingOverAcceptance.toFixed(1),
  'linewidth smear (FWHM)': `${(r.smearFwhmRad * 1e6).toFixed(1)} µrad`,
  'M² factor / combined': `${r.m2Factor.toFixed(3)} / ${r.combinedM2.toFixed(3)}`,
  'max linewidth for M² ≤ 1.3': `${(r.maxLinewidthNm * 1e3).toFixed(1)} pm`,
  'placement tolerance (0.1·div)': `${r.placementTolUm.toFixed(2)} µm`,
};
for (const [k, v] of Object.entries(out)) console.log(`${k.padEnd(42)} ${v}`);

// F = 250 mm hold-focal variant (Leo's quoted F)
const r2 = computeLayout({ ...base, ...DEFAULT_LAYOUT, hold: 'focal', focalMm: 250 });
console.log(`\nHold F=250 mm: pitch ${r2.pitchMm.toFixed(4)} mm, spot ${r2.spotDiamMm.toFixed(2)} mm, M² ${r2.combinedM2.toFixed(3)}`);

if (fails) {
  console.error(`\n${fails} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed.');
