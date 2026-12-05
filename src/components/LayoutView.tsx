import { useMemo, useState, type ReactNode } from 'react';
import type { Channel, GlobalParams } from '../lib/types';
import {
  DEFAULT_LAYOUT,
  computeLayout,
  mfdForSpot,
  type HoldMode,
  type LayoutInputs,
  type LayoutOk,
  type OutputMode,
} from '../lib/layout';
import { fmt } from '../lib/format';
import { AnglesInset, FootprintSvg, LayoutSvg, SideView } from './LayoutFigures';

interface Props {
  channels: Channel[];
  params: GlobalParams;
}

const DEG = Math.PI / 180;

function Slider({
  label,
  tip,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: ReactNode;
  tip: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="ctrl-row" title={tip}>
      <span className="ctrl-label">
        {label}
        <span className="ctrl-tip">{tip}</span>
      </span>
      <span className="ctrl-input">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={Math.min(max, Math.max(min, value))}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </span>
    </label>
  );
}

function Stat({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className={`lay-stat${warn ? ' warn' : ''}`}>
      <span className="lay-stat-k">{k}</span>
      <span className="lay-stat-v">{v}</span>
    </div>
  );
}

function Card({ title, warn, children }: { title: string; warn?: boolean; children: ReactNode }) {
  return (
    <div className={`lay-card${warn ? ' warn' : ''}`}>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

const MODE_LABEL: Record<OutputMode, string> = {
  inplane: 'In-plane δ',
  outofplane: 'Out-of-plane φ',
  littrow: 'Exact Littrow',
};

export default function LayoutView({ channels, params }: Props) {
  const [mode, setMode] = useState<OutputMode>(DEFAULT_LAYOUT.mode);
  const [deltaDeg, setDeltaDeg] = useState(DEFAULT_LAYOUT.deltaDeg);
  const [phiMrad, setPhiMrad] = useState(DEFAULT_LAYOUT.phiMrad);
  const [hold, setHold] = useState<HoldMode>(DEFAULT_LAYOUT.hold);
  const [pitchMm, setPitchMm] = useState(DEFAULT_LAYOUT.pitchMm);
  const [focalMm, setFocalMm] = useState(DEFAULT_LAYOUT.focalMm);
  const [mfdUm, setMfdUm] = useState(DEFAULT_LAYOUT.mfdUm);
  const [fiberM2, setFiberM2] = useState(DEFAULT_LAYOUT.fiberM2);
  const [powerPerChW, setPowerPerChW] = useState(DEFAULT_LAYOUT.powerPerChW);
  const [linewidthNm, setLinewidthNm] = useState(DEFAULT_LAYOUT.linewidthNm);
  const [thresholdKWcm2, setThreshold] = useState(DEFAULT_LAYOUT.thresholdKWcm2);
  const [targetM2, setTargetM2] = useState(DEFAULT_LAYOUT.targetM2);
  const [trueScale, setTrueScale] = useState(false);

  const g = params.grating;
  const lambdas = useMemo(
    () => channels.filter((c) => c.enabled).map((c) => c.lambdaNm),
    [channels],
  );

  const inputs: LayoutInputs = useMemo(
    () => ({
      lambdasNm: lambdas,
      lambdaLNm: g.littrowLambdaNm,
      grooveDensity: g.grooveDensity,
      order: g.order,
      mode,
      deltaDeg,
      phiMrad,
      hold,
      pitchMm,
      focalMm,
      mfdUm,
      fiberM2,
      powerPerChW,
      linewidthNm,
      thresholdKWcm2,
      targetM2,
    }),
    [lambdas, g.littrowLambdaNm, g.grooveDensity, g.order, mode, deltaDeg, phiMrad, hold, pitchMm, focalMm, mfdUm, fiberM2, powerPerChW, linewidthNm, thresholdKWcm2, targetM2],
  );

  const r = useMemo(() => computeLayout(inputs), [inputs]);
  // Same design at the original 1000 l/mm, for the "why does the array grow" card
  const ref = useMemo(
    () => computeLayout({ ...inputs, grooveDensity: 1000 }),
    [inputs],
  );

  const modeControls = (
    <fieldset>
      <legend>Output geometry</legend>
      <div className="lay-seg" role="radiogroup" aria-label="How the output leaves the grating">
        {(['inplane', 'outofplane', 'littrow'] as OutputMode[]).map((mm) => (
          <button
            key={mm}
            type="button"
            className={`preset-btn${mode === mm ? ' active' : ''}`}
            onClick={() => setMode(mm)}
          >
            {MODE_LABEL[mm]}
          </button>
        ))}
      </div>
      {mode === 'inplane' ? (
        <Slider
          label={`In-plane deviation δ = ${fmt(deltaDeg, 1)}°`}
          tip="θi − θd = δ, solved exactly from sin θi + sin θd = m λ_L G. Output leaves δ away from the input path, in the same plane."
          min={0.5}
          max={20}
          step={0.1}
          value={deltaDeg}
          onChange={setDeltaDeg}
        />
      ) : null}
      {mode === 'outofplane' ? (
        <Slider
          label={`Conical tilt φ = ${fmt(phiMrad, 1)} mrad`}
          tip="Grating tilted out of the dispersion plane by φ; output returns 2φ above the input plane."
          min={1}
          max={60}
          step={0.5}
          value={phiMrad}
          onChange={setPhiMrad}
        />
      ) : null}
      {mode === 'littrow' ? (
        <p className="ctrl-tip">
          θi = θd: the output retraces the input. Useful for feedback only; nothing is extracted.
        </p>
      ) : null}
      <p className="ctrl-tip">
        The sidebar&apos;s θ_L is the exact-Littrow angle for reference; this tab uses the θi / θd shown
        in the drawing.
      </p>
    </fieldset>
  );

  if (!r.ok) {
    return (
      <div className="layout-view">
        <div className="layout-top">
          <div className="lay-card warn">
            <h3>Layout unavailable</h3>
            <p>{r.error}</p>
          </div>
          <div className="controls-panel lay-controls">
            <h2 className="panel-title">Layout controls</h2>
            {modeControls}
          </div>
        </div>
      </div>
    );
  }

  const irrWarn = r.thresholdFraction > 0.5;
  const m2Warn = r.combinedM2 > targetM2;
  const lwWarn = r.linewidthOverAcceptance > 1;

  const setSpot = (D: number) => {
    setMfdUm(Math.max(2, Math.min(200, mfdForSpot(D, r.focalMm, g.littrowLambdaNm, fiberM2))));
  };

  const pickText =
    r.pickLocation === 'before-lens'
      ? 'between the grating and the lens'
      : r.pickLocation === 'after-lens'
        ? 'beyond the lens (the output first passes back through the transform lens)'
        : 'beyond the fiber plane (behind the array)';

  const extraction = <ExtractionCard r={r} pickText={pickText} />;
  const growth = <GrowthCard r={r} ref0={ref.ok ? ref : null} hold={hold} G={g.grooveDensity} />;

  return (
    <div className="layout-view">
      <div className="layout-top">
        <div className="lay-figure">
          <div className="lay-scroll">
            <LayoutSvg
              r={r}
              lambdaMin={params.lambdaMinNm}
              lambdaMax={params.lambdaMaxNm}
              trueScale={trueScale}
            />
          </div>
          <div className="lay-legend">
            <span>
              Colors = false-color λ ({params.lambdaMinNm}–{params.lambdaMaxNm} nm, IR is invisible).
              Bright envelopes: shortest, middle, longest channel; thin lines: chief rays of all{' '}
              {r.nChannels}.<span className="lay-mobile-hint"> Swipe sideways to pan the drawing.</span>
            </span>
            <label className="check-label">
              <input
                type="checkbox"
                checked={trueScale}
                onChange={(e) => setTrueScale(e.target.checked)}
              />
              True 1:1 scale
            </label>
          </div>
          {r.mode === 'outofplane' ? (
            <div className="lay-scroll">
              <SideView r={r} />
            </div>
          ) : (
            <div className="lay-inset-row">
              <AnglesInset r={r} />
              <p className="lay-inset-note">
                {r.mode === 'inplane' ? (
                  <>
                    At the grating the output is not on top of the input: it leaves{' '}
                    <strong>{fmt(r.deltaDeg, 1)}°</strong> away from the path the light arrived on, so after
                    a distance of <strong>{fmt(r.zSepMm, 0)} mm</strong> the two beams no longer overlap
                    ({r.gapAtLensMm >= 0 ? 'before the lens plane' : 'but only beyond the lens plane'}).
                    No pick-off mirror is needed, and nothing sits in the converging input fan.
                  </>
                ) : (
                  <>
                    Exact Littrow sends the output straight back along every input ray into its own
                    fiber. That is a feedback / external-cavity trick, not a way to get power out.
                    Switch to <em>In-plane δ</em> or <em>Out-of-plane φ</em> to extract the beam.
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        <div className="controls-panel lay-controls">
          <h2 className="panel-title">Layout controls</h2>
          {modeControls}
          <fieldset>
            <legend>Lens &amp; array</legend>
            <div className="lay-seg" role="radiogroup" aria-label="Hold pitch or focal length">
              <button
                type="button"
                className={`preset-btn${hold === 'pitch' ? ' active' : ''}`}
                onClick={() => setHold('pitch')}
              >
                Hold pitch
              </button>
              <button
                type="button"
                className={`preset-btn${hold === 'focal' ? ' active' : ''}`}
                onClick={() => {
                  setFocalMm(Math.round(r.focalMm));
                  setHold('focal');
                }}
              >
                Hold F
              </button>
            </div>
            {hold === 'pitch' ? (
              <Slider
                label={`Fiber pitch ${fmt(pitchMm, 3)} mm → F = ${fmt(r.focalMm, 0)} mm`}
                tip="F = p / (dθi/dλ · Δλ_channel). Fiber spacing fixes the lens."
                min={0.1}
                max={2}
                step={0.01}
                value={pitchMm}
                onChange={setPitchMm}
              />
            ) : (
              <Slider
                label={`Focal length F ${fmt(focalMm, 0)} mm → p = ${fmt(r.pitchMm * 1000, 0)} µm`}
                tip="Pitch p = F · dθi/dλ · Δλ_channel. Longer F spreads the channels apart."
                min={50}
                max={1500}
                step={1}
                value={focalMm}
                onChange={setFocalMm}
              />
            )}
          </fieldset>
          <fieldset>
            <legend>Spot size on grating</legend>
            <Slider
              label={`Spot D = ${fmt(r.spotDiamMm, 1)} mm (1/e²)`}
              tip="Direct control. Sets the fiber MFD that gives this spot at the current F: D = 2·M²·λ·F/(π·w0)."
              min={2}
              max={80}
              step={0.1}
              value={r.spotDiamMm}
              onChange={setSpot}
            />
            <Slider
              label={`Fiber MFD ${fmt(mfdUm, 1)} µm · NA(1/e²) ${fmt(r.fiberNA, 3)}`}
              tip="Mode-field diameter at the fiber tip/endcap. Smaller MFD → faster divergence → bigger spot on the grating."
              min={2}
              max={200}
              step={0.5}
              value={mfdUm}
              onChange={setMfdUm}
            />
            <Slider
              label={`Fiber M² ${fmt(fiberM2, 2)}`}
              tip="Per-fiber beam quality (assumption)."
              min={1}
              max={2}
              step={0.01}
              value={fiberM2}
              onChange={setFiberM2}
            />
          </fieldset>
          <fieldset>
            <legend>Power &amp; spectrum</legend>
            <Slider
              label={`Power / channel ${fmt(powerPerChW / 1000, 2)} kW → total ${fmt(r.totalPowerW / 1000, 1)} kW`}
              tip="Assumption for the irradiance panel (independent of the spectral tab's channel table)."
              min={100}
              max={5000}
              step={50}
              value={powerPerChW}
              onChange={setPowerPerChW}
            />
            <Slider
              label={`Linewidth ${fmt(linewidthNm * 1000, 0)} pm FWHM`}
              tip="Per-channel spectral width (Gaussian assumed). Design spec ≤ 50 pm."
              min={1}
              max={300}
              step={1}
              value={linewidthNm * 1000}
              onChange={(v) => setLinewidthNm(v / 1000)}
            />
            <Slider
              label={`Illustrative threshold ${fmt(thresholdKWcm2, 0)} kW/cm²`}
              tip="ASSUMPTION, not a spec. Order-of-magnitude CW level discussed for HEL MLD gratings."
              min={10}
              max={500}
              step={5}
              value={thresholdKWcm2}
              onChange={setThreshold}
            />
            <Slider
              label={`Combined M² target ${fmt(targetM2, 2)}`}
              tip="Requirement to compare against (design: ≤ 1.3)."
              min={1.05}
              max={2.5}
              step={0.01}
              value={targetM2}
              onChange={setTargetM2}
            />
          </fieldset>
        </div>
      </div>

      <div className="lay-cards">
        {extraction}
        {growth}

        <Card title="1 · Power density on the grating" warn={irrWarn}>
          <Stat k="Total power" v={`${fmt(r.totalPowerW / 1000, 1)} kW (${r.nChannels} × ${fmt(powerPerChW / 1000, 2)} kW)`} />
          <Stat k="Peak, beam cross-section" v={`${fmt(r.peakBeamWcm2 / 1000, 1)} kW/cm²`} />
          <Stat
            k="Peak on tilted grating surface"
            v={`${fmt(r.peakSurfaceWcm2 / 1000, 1)} kW/cm²`}
            warn={irrWarn}
          />
          <div className="lay-bar" aria-hidden>
            <div
              className="lay-bar-fill"
              style={{ width: `${Math.min(100, r.thresholdFraction * 100)}%` }}
            />
          </div>
          <Stat
            k={`vs ${fmt(thresholdKWcm2, 0)} kW/cm² (illustrative)`}
            v={`${fmt(r.thresholdFraction * 100, 0)} %`}
            warn={irrWarn}
          />
          <Stat k="Smallest spot at that level" v={`${fmt(r.minSpotForThresholdMm, 1)} mm`} />
          <p>
            All {r.nChannels} channels pile onto the <em>same</em> spot, so the grating sees the
            full combined power. Peak = 2P/(πw²), reduced by cos θi because the tilt spreads it. It
            falls as 1/D². The threshold is an <strong>assumption</strong> (HEL MLD gratings are
            discussed at ~100 kW/cm² CW); in practice heat from ppm-level absorption bends the
            grating and hurts beam quality well before it damages.
          </p>
        </Card>

        <Card title="2 · Footprint & grating size">
          <Stat k="Input footprint (1/e²), D / cos θi" v={`${fmt(r.footprintMm, 1)} × ${fmt(r.spotDiamMm, 1)} mm`} />
          <Stat k="Stretch factor 1/cos θi" v={`${fmt(1 / Math.cos(r.thetaIDeg * DEG), 3)}×`} />
          <Stat k="Worst channel footprint" v={`${fmt(r.footprintMaxMm, 1)} mm`} />
          <Stat k="Suggested ruled area" v={`${fmt(r.gratingLengthMm, 0)} × ${fmt(r.gratingHeightMm, 0)} mm`} />
          <FootprintSvg r={r} />
          <p>
            The round beam lands as an ellipse stretched by 1/cos θi along the dispersion direction.
            Size the grating at ~2× the 1/e² footprint so the Gaussian wings aren&apos;t clipped
            (clips ~0.03%). Bigger spot → bigger, costlier grating that must stay flat to a
            fraction of a wave across it.
          </p>
        </Card>

        <Card title="3 · Output beam & divergence (far field)">
          <Stat
            k="Output size, dispersion plane × vertical"
            v={`${fmt(r.outDiamMm, 1)} × ${fmt(r.spotDiamMm, 1)} mm`}
          />
          <Stat k="Half-angle, dispersion plane" v={`${fmt(r.divHalfOutRad * 1e6, 1)} µrad`} />
          <Stat k="Half-angle, vertical = w0/F" v={`${fmt(r.divHalfRad * 1e6, 1)} µrad`} />
          <Stat k="Rayleigh range (input-size beam)" v={`${fmt(r.rayleighM, 0)} m`} />
          <p>
            The output is the size of the spot on the grating, so a bigger spot means a smaller
            divergence and a tighter far-field spot (θ ∝ 1/D). With θi ≠ θd the grating also acts as
            an anamorphic expander: the output is D·cos θd/cos θi wide in the dispersion plane and its
            divergence shrinks by the inverse factor (M² unchanged). Out of plane, or in exact
            Littrow, the factor is exactly 1.
          </p>
        </Card>

        <Card title="4 · Spectral acceptance, linewidth & M²" warn={m2Warn || lwWarn}>
          <Stat k="λ acceptance Δλ = θ½ / (dθi/dλ)" v={`${fmt(r.acceptanceNm * 1000, 1)} pm`} />
          <Stat
            k="Linewidth ÷ acceptance"
            v={`${fmt(linewidthNm * 1000, 0)} pm → ${fmt(r.linewidthOverAcceptance, 2)}×`}
            warn={lwWarn}
          />
          <Stat
            k="Channel spacing ÷ acceptance"
            v={`${fmt(r.meanSpacingNm, 3)} nm → ${fmt(r.spacingOverAcceptance, 0)}×`}
          />
          <Stat k="Output smear (FWHM) = dθd/dλ · linewidth" v={`${fmt(r.smearFwhmRad * 1e6, 1)} µrad`} />
          <Stat
            k="Combined M² (dispersion axis)"
            v={`${fmt(fiberM2, 2)} × ${fmt(r.m2Factor, 3)} = ${fmt(r.combinedM2, 2)}`}
            warn={m2Warn}
          />
          <Stat k={`Max linewidth for M² ≤ ${fmt(targetM2, 2)}`} v={`${fmt(r.maxLinewidthNm * 1000, 1)} pm`} />
          <p>
            Each wavelength inside one channel leaves the grating at a slightly different angle
            (smear = dθd/dλ × linewidth, with dθd/dλ = mG/cos θd). If that smear is comparable to the
            output beam&apos;s own divergence, the combined beam gets fat in the far field. Estimate:{' '}
            <span className="mono">M²′ = M²·√(1 + (σ_smear/σ_beam)²)</span> with
            σ_smear = dθd/dλ·FWHM/2.355 and σ_beam = θ½/2 (second-moment, Gaussian line, grating at
            the waist; other axis unchanged). The ratio is the same whether you work at the input or
            the output side. <strong>Bigger spot shrinks θ½, so the linewidth budget gets
            tighter.</strong>
          </p>
        </Card>

        <Card title="5 · Lens, F & pitch tradeoff">
          <Stat k="Array dispersion dθi/dλ = mG/cos θi" v={`${fmt(r.dispRadPerNm * 1e3, 3)} mrad/nm`} />
          <Stat k="F" v={`${fmt(r.focalMm, 1)} mm`} />
          <Stat
            k="Mean pitch (exact min–max)"
            v={`${fmt(r.pitchMm * 1000, 0)} µm (${fmt(r.pitchMinMm * 1000, 0)}–${fmt(r.pitchMaxMm * 1000, 0)})`}
          />
          <Stat k="Array length" v={`${fmt(r.arrayLengthMm, 2)} mm`} />
          <Stat k="Wavelength per mm at fiber plane" v={`${fmt(r.nmPerMm, 2)} nm/mm`} />
          <Stat k="Field angle at lens" v={`±${fmt(r.fieldHalfAngleDeg, 2)}°`} />
          <Stat k="Lens clear aperture ≈ L + 2D" v={`${fmt(r.lensApertureMm, 1)} mm`} />
          <Stat k="Fiber placement tol. (0.1·θ½)" v={`±${fmt(r.placementTolUm, 1)} µm`} />
          <p>
            Fiber position maps to angle: x = F·(dθi/dλ)·Δλ. Longer F spreads channels further apart
            (easier pitch) and grows the spot (D = 2F·NA), but needs a longer, bigger lens. With a
            uniform λ comb the exact pitch isn&apos;t quite uniform because dispersion changes across
            the band. Each fiber must sit within ~0.1·w0 of its spot, since a δx error tilts that
            channel by δx/F.
          </p>
        </Card>
      </div>

      <div className="assumptions-box lay-explainer">
        <h3>What happens to each beam, fiber → grating → output</h3>
        <ol>
          <li>
            <strong>Leaves the fiber.</strong> Each fiber emits a Gaussian beam that spreads at its
            NA (θ = M²λ/πw0 ≈ {fmt(r.fiberNA * 1000, 1)} mrad for a {fmt(mfdUm, 0)} µm MFD).
          </li>
          <li>
            <strong>Hits the lens one focal length away.</strong> By then it has grown to D ≈
            2F·NA = {fmt(r.spotDiamMm, 1)} mm and the lens collimates it. Because the fiber is off
            axis by x, the collimated beam is tilted by x/F.
          </li>
          <li>
            <strong>Crosses one more F to the grating.</strong> Every tilted beam passes through the
            back focal point, so all {r.nChannels} land on the same spot, each arriving at its own
            angle.
          </li>
          <li>
            <strong>Diffracts into one beam.</strong> The fiber positions were chosen so each λ&apos;s
            arrival angle is exactly what the grating needs to send it out in one common direction.
            That common direction is set by the output-geometry mode: a few degrees beside the input
            path (in-plane), lifted out of the page (conical), or straight back into the fibers (exact
            Littrow, no output).
          </li>
        </ol>
        <h3>Spot size tradeoffs</h3>
        <ul>
          <li>
            <strong>Bigger spot → lower irradiance</strong> (∝ 1/D²), so the grating survives more power
            and heats less.
          </li>
          <li>
            <strong>Bigger spot → bigger grating and lens</strong>: footprint D/cos θi, and the flatness
            has to hold over a larger area. It also makes the output harder to separate from the input
            fan (larger δ or φ needed).
          </li>
          <li>
            <strong>Bigger spot → smaller divergence</strong>: a better far field, but a tighter linewidth
            budget, because the linewidth smear has to stay small compared with a smaller θ½.
          </li>
          <li>
            <strong>F links everything</strong>: at fixed pitch, F is set by dispersion, and the spot
            is then tuned with MFD or NA (or a beam expander).
          </li>
        </ul>
        <p className="lay-fine">
          Paraxial thin-lens model; grating at the back focal plane (beam waist); Gaussian beams;
          diffraction efficiency, polarization, aberrations and thermal lensing ignored. Uses the
          sidebar&apos;s G, order, λ_L, and the enabled channel wavelengths. Power, linewidth and
          threshold here are layout-tab assumptions, separate from the spectral tab.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ExtractionCard({ r, pickText }: { r: LayoutOk; pickText: string }) {
  if (r.mode === 'inplane') {
    const warn = r.gapAtLensMm < 0;
    return (
      <Card title="Extracting the output" warn={warn}>
        <Stat k="Mode" v="In-plane deviation δ" />
        <Stat k="θi → θd (δ = θi − θd)" v={`${fmt(r.thetaIDeg, 2)}° → ${fmt(r.thetaDDeg, 2)}° (${fmt(r.deltaDeg, 1)}°)`} />
        <Stat k="Output size, disp. plane" v={`${fmt(r.outDiamMm, 1)} mm (input D = ${fmt(r.spotDiamMm, 1)})`} />
        <Stat k="Clear of the input fan after" v={`${fmt(r.zSepMm, 0)} mm from grating`} warn={warn} />
        <Stat
          k="Gap at the lens plane"
          v={`${r.gapAtLensMm >= 0 ? '+' : ''}${fmt(r.gapAtLensMm, 1)} mm`}
          warn={warn}
        />
        <Stat k="Smallest δ that clears the lens" v={r.minDeltaDeg === null ? '—' : `${fmt(r.minDeltaDeg, 2)}°`} />
        <p>
          <strong>In-plane δ.</strong> Tilt the grating a few degrees away from exact Littrow. The
          diffracted beam then leaves at θd = θi − δ, beside the path the light came in on, as one
          collimated all-wavelength beam. The input fan and the output share the spot on the grating
          but separate quickly; once they are apart the output just flies past the lens, no mirror
          inside the converging fan. {warn ? (
            <strong> At this setting the output still clips the lens edge, so raise δ or shrink the spot.</strong>
          ) : null}{' '}
          Cost: each beam hits the grating off Littrow (efficiency and polarization need re-checking),
          and the output is stretched by cos θd/cos θi.
        </p>
      </Card>
    );
  }
  if (r.mode === 'outofplane') {
    const warn = r.pickLocation !== 'before-lens';
    return (
      <Card title="Extracting the output" warn={warn}>
        <Stat k="Mode" v="Out-of-plane (conical) tilt φ" />
        <Stat k="Output lift 2φ·u" v={`${fmt(r.liftAtLensMm, 1)} mm at lens · ${fmt(r.liftAtFibersMm, 1)} mm at fibers`} />
        <Stat k="Pick-off distance ≈ D/(2φ)" v={`${fmt(r.zPickMm, 0)} mm from grating`} warn={warn} />
        <Stat k="Lens / fibers are at" v={`${fmt(r.focalMm, 0)} / ${fmt(2 * r.focalMm, 0)} mm`} />
        <Stat k="φ needed to clear before lens" v={`≥ ${fmt(r.phiMinLensMrad, 1)} mrad`} />
        <Stat k="φ needed to clear by fiber plane" v={`≥ ${fmt(r.phiMinArrayMrad, 1)} mrad`} />
        <p>
          <strong>Out-of-plane φ.</strong> Stay at exact Littrow in the dispersion plane but tilt the
          grating about the dispersion axis by φ. Every channel is sent back 2φ above the input plane.
          The output clears the inputs when 2φu ≥ D, i.e. at u ≈ D/(2φ) = {fmt(r.zPickMm, 0)} mm:{' '}
          <strong>{pickText}</strong>.{' '}
          {r.pickLocation === 'before-lens'
            ? 'A small pick-off mirror there sits in clear space, with no optic in the output path.'
            : 'That means the output re-crosses the transform lens, which focuses it to a spot ≈ 2φF above the fiber plane — a tiny, intense focus and an extra lens in the HEL path. Increase φ (or shrink the spot) until the pick-off lands before the lens.'}{' '}
          The tilt also shifts the Littrow wavelength by ≈ λφ²/2 = {fmt(r.conicalShiftNm, 2)} nm
          (ignored here; fiber positions absorb it).
        </p>
      </Card>
    );
  }
  return (
    <Card title="Extracting the output" warn>
      <Stat k="Mode" v="Exact Littrow" />
      <Stat k="θi = θd" v={`${fmt(r.thetaIDeg, 2)}°`} />
      <Stat k="Extracted output" v="none" warn />
      <p>
        <strong>Exact Littrow.</strong> The diffracted beam goes back exactly along the incident
        beam, so each channel retraces into its own fiber: it is feedback / external-cavity
        operation, and there is no output port. It is a reference case that shows the dispersion
        equation cleanly. Use <em>In-plane δ</em> (default) or <em>Out-of-plane φ</em> to see how a
        real combiner gets the beam out.
      </p>
    </Card>
  );
}

function GrowthCard({
  r,
  ref0,
  hold,
  G,
}: {
  r: LayoutOk;
  ref0: LayoutOk | null;
  hold: HoldMode;
  G: number;
}) {
  return (
    <Card title="Why the array grows with groove density">
      <Stat k="Groove density G" v={`${fmt(G, 0)} l/mm`} />
      <Stat k="Array dispersion mG/cos θi" v={`${fmt(r.dispRadPerNm * 1e3, 3)} mrad/nm`} />
      <Stat k="Array length" v={`${fmt(r.arrayLengthMm, 2)} mm`} />
      <Stat k="F" v={`${fmt(r.focalMm, 0)} mm`} />
      <Stat k="Spot D" v={`${fmt(r.spotDiamMm, 1)} mm`} />
      {ref0 ? (
        <table className="lay-table">
          <thead>
            <tr>
              <th>same design</th>
              <th>1000 l/mm</th>
              <th>now</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>θi</td>
              <td>{fmt(ref0.thetaIDeg, 1)}°</td>
              <td>{fmt(r.thetaIDeg, 1)}°</td>
            </tr>
            <tr>
              <td>dispersion (mrad/nm)</td>
              <td>{fmt(ref0.dispRadPerNm * 1e3, 2)}</td>
              <td>{fmt(r.dispRadPerNm * 1e3, 2)}</td>
            </tr>
            <tr>
              <td>F (mm)</td>
              <td>{fmt(ref0.focalMm, 0)}</td>
              <td>{fmt(r.focalMm, 0)}</td>
            </tr>
            <tr>
              <td>array length (mm)</td>
              <td>{fmt(ref0.arrayLengthMm, 1)}</td>
              <td>{fmt(r.arrayLengthMm, 1)}</td>
            </tr>
            <tr>
              <td>spot D (mm)</td>
              <td>{fmt(ref0.spotDiamMm, 1)}</td>
              <td>{fmt(r.spotDiamMm, 1)}</td>
            </tr>
          </tbody>
        </table>
      ) : null}
      <p>
        Fiber position is angle times lens: <span className="mono">x = F·Δθ</span>, and the angle a
        channel needs is <span className="mono">Δθ = (mG/cos θi)·Δλ</span>. Raising G does two
        things: it raises mG, and it steepens θi (sin θ ≈ mλG/2), which <em>shrinks</em> cos θi, so
        the dispersion grows faster than G itself. At fixed F the same 50 nm band therefore spans
        more millimetres, so the array really does get longer.
      </p>
      <p>
        {hold === 'focal' ? (
          <>
            You are in <strong>Hold F</strong>, so this is the effect you see: array length ∝
            dispersion.
          </>
        ) : (
          <>
            You are in <strong>Hold pitch</strong>: the array length stays ≈ (N−1)·p = {fmt(r.pitchMm * (r.nChannels - 1), 1)}{' '}
            mm (exact positions drift a few % because dispersion isn&apos;t constant across the band),
            and F <em>shrinks</em> instead (F = p/(dispersion·Δλ)). With the MFD fixed, the spot
            D = 2F·NA shrinks with F too. The drawing is auto-zoomed to fit, so the array looks bigger
            on screen: check the scale bars.
          </>
        )}
      </p>
    </Card>
  );
}
