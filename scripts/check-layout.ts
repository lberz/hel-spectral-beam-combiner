// Numeric sanity check for src/lib/layout.ts.
// Run: node scripts/check-layout.ts   (Node ≥ 22.6 strips TS types natively)
import { computeLayout, DEFAULT_LAYOUT, mfdForSpot, solveAngles } from '../src/lib/layout.ts';
import type { LayoutInputs, LayoutOk } from '../src/lib/layout.ts';

const N = 30;
const lambdas = Array.from({ length: N }, (_, i) => 1030 + (i * 50) / (N - 1));
const base = { lambdasNm: lambdas, lambdaLNm: 1055, grooveDensity: 1000, order: 1 };
const mk = (over: Partial<LayoutInputs> = {}): LayoutInputs => ({ ...base, ...DEFAULT_LAYOUT, ...over });
function ok(over: Partial<LayoutInputs> = {}): LayoutOk {
  const r = computeLayout(mk(over));
  if (!r.ok) throw new Error('unexpected failure: ' + r.error);
  return r;
}

let fails = 0;
function check(name: string, got: number, want: number, relTol = 1e-3) {
  const pass = Math.abs(got - want) <= relTol * Math.max(Math.abs(want), 1e-12);
  if (!pass) fails++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${got.toPrecision(6)} (expect ${want.toPrecision(6)})`);
}
function truth(name: string, v: boolean) {
  if (!v) fails++;
  console.log(`${v ? 'PASS' : 'FAIL'}  ${name}`);
}
const DEG = Math.PI / 180;

/* ---------- A. exact Littrow (δ = 0) reproduces the earlier numbers ---------- */
console.log('--- A. Exact Littrow, hand calc ---');
const r = ok({ mode: 'littrow' });
const thL = Math.asin((1055e-6 * 1000) / 2);
const disp = 1000e-6 / Math.cos(thL); // rad/nm
const dl = 50 / 29;
const F = 0.5 / (disp * dl); // mm
const lam = 1055e-6; // mm
const w0 = 0.010; // mm
const wG = (1.1 * lam * F) / (Math.PI * w0);
const I0 = (2 * 30 * 1000) / (Math.PI * (wG / 10) ** 2);
const div = w0 / F;
const sigAdd = (disp * 0.05) / 2.35482;
const ratio = sigAdd / (div / 2);
check('θ_L (deg)', r.thetaIDeg, (thL * 180) / Math.PI);
check('θi = θd', r.thetaDDeg, r.thetaIDeg, 1e-9);
check('F (mm)', r.focalMm, F);
check('spot 1/e2 diam (mm)', r.spotDiamMm, 2 * wG);
check('spot via 2·F·NA (mm)', 2 * r.focalMm * r.fiberNA, 2 * wG);
check('footprint (mm)', r.footprintMm, (2 * wG) / Math.cos(thL));
check('peak surface W/cm2', r.peakSurfaceWcm2, I0 * Math.cos(thL));
check('divergence half-angle (urad)', r.divHalfRad * 1e6, div * 1e6);
check('output half-angle = vertical at Littrow', r.divHalfOutRad, r.divHalfRad, 1e-9);
check('acceptance (nm)', r.acceptanceNm, div / disp);
check('M2 combined', r.combinedM2, 1.1 * Math.sqrt(1 + ratio ** 2));
check('mfdForSpot round trip (um)', mfdForSpot(r.spotDiamMm, r.focalMm, 1055, 1.1), 20);

/* ---------- B. in-plane deviation ---------- */
console.log('\n--- B. In-plane δ = 8° ---');
const ip = ok({ mode: 'inplane', deltaDeg: 8 });
const S = 1055e-6 * 1000; // m λ G at λ_L
check('θi − θd = δ (deg)', ip.thetaIDeg - ip.thetaDDeg, 8, 1e-9);
check('sin θi + sin θd = m λ_L G', Math.sin(ip.thetaIDeg * DEG) + Math.sin(ip.thetaDDeg * DEG), S, 1e-9);
check('θ0 = (θi+θd)/2 : sinθ0 = S/(2cos(δ/2))', Math.sin(((ip.thetaIDeg + ip.thetaDDeg) / 2) * DEG), S / (2 * Math.cos(4 * DEG)), 1e-9);
const cI = Math.cos(ip.thetaIDeg * DEG);
const cD = Math.cos(ip.thetaDDeg * DEG);
check('array dispersion mG/cosθi (rad/nm)', ip.dispRadPerNm, 1000e-6 / cI);
check('output dispersion mG/cosθd (rad/nm)', ip.dispOutRadPerNm, 1000e-6 / cD);
check('F at 0.5 mm pitch', ip.focalMm, 0.5 / ((1000e-6 / cI) * dl));
const wGi = (1.1 * lam * ip.focalMm) / (Math.PI * w0);
check('spot D = 2·M²λF/(π w0)', ip.spotDiamMm, 2 * wGi);
check('input footprint = D/cosθi', ip.footprintMm, (2 * wGi) / cI);
check('output width = footprint·cosθd', ip.outDiamMm, ((2 * wGi) / cI) * cD);
check('output divergence = (w0/F)·cosθi/cosθd', ip.divHalfOutRad, (w0 / ip.focalMm) * (cI / cD));
// M² invariant under which side you evaluate it
const sigIn = (1000e-6 / cI) * 0.05 / 2.35482 / (w0 / ip.focalMm / 2);
check('M² via input-side quantities', ip.combinedM2, 1.1 * Math.sqrt(1 + sigIn ** 2));
check('peak surface W/cm2 uses cosθi', ip.peakSurfaceWcm2, ((2 * 30000) / (Math.PI * (wGi / 10) ** 2)) * cI);
// fibre positions: every channel hits the same output angle θd
let worst = 0;
for (const f of ip.fibers) {
  const thIn = f.thetaInDeg * DEG;
  const sOut = 1e-6 * f.lambdaNm * 1000 - Math.sin(thIn); // sin θd(λ)
  worst = Math.max(worst, Math.abs(sOut - Math.sin(ip.thetaDDeg * DEG)));
}
check('all channels exit at common θd (max |Δ sin|)', worst + 1, 1, 1e-9);
// separation geometry
const up = Math.max(0, -ip.fibers[0].yMm);
const slope = Math.tan(8 * DEG) - up / ip.focalMm;
check('z_sep = (w + w_out/cosδ)/(tanδ − up/F)', ip.zSepMm, (ip.wGratingMm + ip.wOutMm / Math.cos(8 * DEG)) / slope);
check('gap at lens plane', ip.gapAtLensMm, ip.focalMm * Math.tan(8 * DEG) - ip.wOutMm / Math.cos(8 * DEG) - (up + ip.wGratingMm));
truth('δ = 8° clears the lens (gap > 0)', ip.gapAtLensMm > 0);
truth('z_sep ≤ F at δ = 8°', ip.zSepMm <= ip.focalMm);
truth('min δ (deg) found and < 8', ip.minDeltaDeg !== null && ip.minDeltaDeg < 8);
const ip3 = ok({ mode: 'inplane', deltaDeg: 3 });
truth('δ = 3° does NOT clear the lens', ip3.gapAtLensMm < 0 && ip3.zSepMm > ip3.focalMm);
const direct = solveAngles(S, 8 * DEG)!;
check('solveAngles δ', (direct.thI - direct.thD) / DEG, 8, 1e-9);

/* ---------- C. out-of-plane ---------- */
console.log('\n--- C. Out-of-plane φ = 10 mrad ---');
const oop = ok({ mode: 'outofplane', phiMrad: 10 });
check('in-plane angles are Littrow', oop.thetaIDeg, r.thetaIDeg, 1e-9);
check('lift at lens 2φF (mm)', oop.liftAtLensMm, 2 * 0.01 * oop.focalMm);
check('pick-off distance = w/φ = D/(2φ) (mm)', oop.zPickMm, oop.wGratingMm / 0.01);
check('2φ·z_pick = D (output centre − input centre = 2w)', 2 * 0.01 * oop.zPickMm, oop.spotDiamMm);
truth('10 mrad lands beyond the fiber plane', oop.pickLocation === 'beyond-array');
check('φ needed for pick-off before lens = NA (mrad)', oop.phiMinLensMrad, oop.fiberNA * 1e3);
const big = ok({ mode: 'outofplane', phiMrad: 60 });
truth('60 mrad lands between grating and lens', big.pickLocation === 'before-lens');
const mid = ok({ mode: 'outofplane', phiMrad: 25 });
truth('25 mrad lands beyond lens, before fibers', mid.pickLocation === 'after-lens');

/* ---------- D. groove density ---------- */
console.log('\n--- D. Groove density sweep (hold pitch 0.5 mm) ---');
const g1000 = ok({ mode: 'littrow' });
const g1690 = ok({ mode: 'littrow', grooveDensity: 1690 });
check('1690 l/mm Littrow θ (deg)', g1690.thetaIDeg, 63.06, 1e-3);
check('dispersion ∝ G/cosθ (ratio)', g1690.dispRadPerNm / g1000.dispRadPerNm, (1690 / 1000) * (Math.cos(g1000.thetaIDeg * DEG) / Math.cos(g1690.thetaIDeg * DEG)));
check('hold pitch: mean pitch × 29 = array length target (mm)', g1690.pitchMm * 29, 0.5 * 29);
check('hold pitch: F shrinks by the dispersion ratio', g1690.focalMm, g1000.focalMm / (g1690.dispRadPerNm / g1000.dispRadPerNm));
const hf1 = ok({ mode: 'littrow', hold: 'focal', focalMm: 250 });
const hf2 = ok({ mode: 'littrow', hold: 'focal', focalMm: 250, grooveDensity: 1690 });
truth('hold F: array length grows with G', hf2.arrayLengthMm > hf1.arrayLengthMm);
check('hold F: array length ratio = dispersion ratio (≈)', hf2.arrayLengthMm / hf1.arrayLengthMm, hf2.dispRadPerNm / hf1.dispRadPerNm, 0.03);

/* ---------- E. impossible geometry ---------- */
console.log('\n--- E. Impossible geometry ---');
const bad1 = computeLayout(mk({ grooveDensity: 2000, mode: 'littrow' }));
truth('2000 l/mm Littrow @1055 nm flagged impossible', !bad1.ok);
const bad2 = computeLayout(mk({ grooveDensity: 1890, mode: 'inplane', deltaDeg: 20 }));
truth('1890 l/mm with δ = 20° flagged impossible', !bad2.ok);
if (!bad1.ok) console.log('   message:', bad1.error);

/* ---------- Printout ---------- */
console.log('\n--- Default (in-plane δ = 8°, hold pitch 0.5 mm) ---');
const d = ok();
const out: Record<string, string> = {
  'θi / θd / δ': `${d.thetaIDeg.toFixed(3)}° / ${d.thetaDDeg.toFixed(3)}° / ${(d.thetaIDeg - d.thetaDDeg).toFixed(3)}°`,
  'dispersion (array, mG/cosθi)': `${(d.dispRadPerNm * 1e3).toFixed(4)} mrad/nm`,
  'dispersion (output, mG/cosθd)': `${(d.dispOutRadPerNm * 1e3).toFixed(4)} mrad/nm`,
  'F @ 0.5 mm pitch': `${d.focalMm.toFixed(1)} mm`,
  'array length': `${d.arrayLengthMm.toFixed(2)} mm`,
  'spot D (input)': `${d.spotDiamMm.toFixed(2)} mm`,
  'input footprint': `${d.footprintMm.toFixed(2)} mm`,
  'output width (dispersion plane)': `${d.outDiamMm.toFixed(2)} mm`,
  'peak irradiance on surface': `${(d.peakSurfaceWcm2 / 1e3).toFixed(1)} kW/cm²`,
  'divergence half-angle (disp. / vert.)': `${(d.divHalfOutRad * 1e6).toFixed(1)} / ${(d.divHalfRad * 1e6).toFixed(1)} µrad`,
  'λ acceptance': `${(d.acceptanceNm * 1e3).toFixed(1)} pm`,
  'combined M²': d.combinedM2.toFixed(3),
  'z_sep (clear of input fan)': `${d.zSepMm.toFixed(0)} mm (F = ${d.focalMm.toFixed(0)})`,
  'gap at lens plane': `${d.gapAtLensMm.toFixed(1)} mm`,
  'min δ to clear lens': `${d.minDeltaDeg} °`,
};
for (const [k, v] of Object.entries(out)) console.log(`${k.padEnd(42)} ${v}`);
console.log('\n--- Out-of-plane defaults (φ = 10 mrad) ---');
console.log(`pick-off distance ${oop.zPickMm.toFixed(0)} mm (lens ${oop.focalMm.toFixed(0)}, fibers ${(2 * oop.focalMm).toFixed(0)}) → ${oop.pickLocation}`);
console.log(`lift at lens ${oop.liftAtLensMm.toFixed(2)} mm, at fibers ${oop.liftAtFibersMm.toFixed(2)} mm; φ_min(before lens) ${oop.phiMinLensMrad.toFixed(1)} mrad; Littrow shift ${oop.conicalShiftNm.toFixed(3)} nm`);

if (fails) {
  console.error(`\n${fails} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed.');
