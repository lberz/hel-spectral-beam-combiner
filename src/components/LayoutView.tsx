import { useMemo, useState, type ReactNode } from 'react';
import type { Channel, GlobalParams } from '../lib/types';
import {
  DEFAULT_LAYOUT,
  bandColor,
  computeLayout,
  mfdForSpot,
  type HoldMode,
  type LayoutResult,
} from '../lib/layout';

interface Props {
  channels: Channel[];
  params: GlobalParams;
}

const DEG = Math.PI / 180;

function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1000) return n.toFixed(0);
  if (Math.abs(n) >= 100) return n.toFixed(Math.min(digits, 1));
  return n.toFixed(digits);
}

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

type Pt = [number, number];

/** Intersect line A→B (extended) with line through C along direction d. */
function intersect(a: Pt, b: Pt, c: Pt, d: Pt): Pt {
  const r: Pt = [b[0] - a[0], b[1] - a[1]];
  const den = r[0] * d[1] - r[1] * d[0];
  if (Math.abs(den) < 1e-12) return b;
  const t = ((c[0] - a[0]) * d[1] - (c[1] - a[1]) * d[0]) / den;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

function pts(list: Pt[]): string {
  return list.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

/* ------------------------------------------------------------------ */
/* Top-down layout                                                     */
/* ------------------------------------------------------------------ */

function LayoutSvg({
  r,
  lambdaMin,
  lambdaMax,
  trueScale,
}: {
  r: LayoutResult;
  lambdaMin: number;
  lambdaMax: number;
  trueScale: boolean;
}) {
  const W = 1000;
  const H = 480;
  const padL = 40;
  const padR = 120;
  const F = r.focalMm;
  const xMin = -0.1 * F;
  const xMax = 2.12 * F;
  const sx = (W - padL - padR) / (xMax - xMin);
  const yc = 250;
  const halfH = 160;
  const wG = r.wGratingMm;
  const yExtent =
    Math.max(...r.fibers.map((f) => Math.abs(f.yMm)), 0) + 1.15 * wG;
  const syFit = halfH / Math.max(yExtent, 1e-6);
  const sy = trueScale ? sx : syFit;
  const exag = sy / sx;

  const X = (x: number) => padL + (x - xMin) * sx;
  // Display long λ below the axis (yDisplay = −y)
  const Y = (y: number) => yc + y * sy;

  const th = r.thetaLDeg * DEG;
  const xg = X(2 * F);
  const gDir: Pt = [Math.sin(th), -Math.cos(th)]; // along grating, top end tilted right
  const gHalf = Math.min(200, (1.35 * wG * sy) / Math.max(Math.cos(th), 0.2));
  const gA: Pt = [xg - gHalf * gDir[0], yc - gHalf * gDir[1]];
  const gB: Pt = [xg + gHalf * gDir[0], yc + gHalf * gDir[1]];
  const normalLen = 90;
  const nEnd: Pt = [xg - normalLen * Math.cos(th), yc - normalLen * Math.sin(th)];

  const xl = X(F);
  const x0 = X(0);
  const lensHalf = Math.min(halfH + 10, (r.lensApertureMm / 2) * sy);

  const n = r.fibers.length;
  const highlight = new Set([0, Math.floor((n - 1) / 2), n - 1]);

  const beams = r.fibers.map((f, i) => {
    const col = bandColor(f.lambdaNm, lambdaMin, lambdaMax);
    const yf = Y(f.yMm);
    const top = Y(f.yMm - wG);
    const bot = Y(f.yMm + wG);
    const lensTop: Pt = [xl, top];
    const lensBot: Pt = [xl, bot];
    const gTop = intersect(lensTop, [xg, Y(-wG)], [xg, yc], gDir);
    const gBot = intersect(lensBot, [xg, Y(wG)], [xg, yc], gDir);
    const gChief = intersect([xl, yf], [xg, yc], [xg, yc], gDir);
    const hl = highlight.has(i);
    return (
      <g key={i}>
        <polygon
          points={pts([[x0, yf], lensTop, lensBot])}
          fill={col}
          fillOpacity={hl ? 0.22 : 0.035}
          stroke={hl ? col : 'none'}
          strokeOpacity={0.7}
          strokeWidth={0.8}
        />
        <polygon
          points={pts([lensTop, gTop, gBot, lensBot])}
          fill={col}
          fillOpacity={hl ? 0.16 : 0.03}
          stroke={hl ? col : 'none'}
          strokeOpacity={0.6}
          strokeWidth={0.8}
        />
        <polyline
          points={pts([[x0, yf], [xl, yf], gChief])}
          fill="none"
          stroke={col}
          strokeWidth={hl ? 1.4 : 0.7}
          strokeOpacity={hl ? 1 : 0.55}
        />
        <circle cx={x0} cy={yf} r={hl ? 2.6 : 1.6} fill={col} />
      </g>
    );
  });

  // Output: back along the axis to a pick-off above the input plane, then up.
  const xp = X(1.55 * F);
  const wPx = wG * sy;
  const outBand = (
    <g>
      <polygon
        points={pts([
          intersect([xp, yc - wPx], [xg, yc - wPx], [xg, yc], gDir),
          [xp + wPx, yc - wPx],
          [xp + wPx, 26],
          [xp - wPx, 26],
          [xp - wPx, yc + wPx],
          intersect([xp, yc + wPx], [xg, yc + wPx], [xg, yc], gDir),
        ])}
        fill="#ffffff"
        fillOpacity={0.1}
        stroke="#ffffff"
        strokeOpacity={0.75}
        strokeDasharray="5 3"
        strokeWidth={1}
      />
      <line
        x1={xp - wPx * 1.25}
        y1={yc + wPx * 1.25}
        x2={xp + wPx * 1.25}
        y2={yc - wPx * 1.25}
        stroke="#ffffff"
        strokeWidth={3}
        strokeDasharray="6 3"
        strokeOpacity={0.8}
      />
      <path d={`M ${xp - 8} 30 L ${xp} 14 L ${xp + 8} 30 Z`} fill="#ffffff" />
      <text x={xp - wPx - 8} y={34} className="lay-txt" fill="#ffffff" textAnchor="end">
        Combined output (all λ, one beam)
      </text>
      <text x={xp - wPx - 8} y={50} className="lay-txt-sm" textAnchor="end">
        D = {fmt(r.spotDiamMm, 1)} mm · θ½ = {fmt(r.divHalfRad * 1e6, 1)} µrad
      </text>
      <text x={xp + wPx + 6} y={64} className="lay-txt-sm">
        ↓ pick-off mirror, just above
      </text>
      <text x={xp + wPx + 6} y={77} className="lay-txt-sm">
        the input plane (Littrow returns
      </text>
      <text x={xp + wPx + 6} y={90} className="lay-txt-sm">
        the beam toward the lens)
      </text>
    </g>
  );

  const yArr0 = Y(Math.min(...r.fibers.map((f) => f.yMm)));
  const yArr1 = Y(Math.max(...r.fibers.map((f) => f.yMm)));
  const dimY = H - 12;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="layout-svg"
      role="img"
      aria-label="Top-down SBC layout: fiber array, transform lens, grating"
    >
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#7a8fa8" />
        </marker>
      </defs>
      {/* optical axis */}
      <line x1={padL - 20} y1={yc} x2={xg} y2={yc} stroke="#2a4060" strokeDasharray="3 4" />

      {beams}

      {/* fiber array block */}
      <rect
        x={x0 - 14}
        y={Math.min(yArr0, yArr1) - 8}
        width={14}
        height={Math.abs(yArr1 - yArr0) + 16}
        fill="#1a2838"
        stroke="#2a4060"
        rx={2}
      />
      <text x={x0 - 16} y={Math.min(yArr0, yArr1) - 16} className="lay-txt" textAnchor="start">
        Fiber array
      </text>
      <text x={x0 - 16} y={Math.max(yArr0, yArr1) + 24} className="lay-txt-sm">
        {n} fibers · p ≈ {fmt(r.pitchMm * 1000, 0)} µm · L = {fmt(r.arrayLengthMm, 1)} mm
      </text>
      <text x={x0 - 16} y={Math.max(yArr0, yArr1) + 38} className="lay-txt-sm">
        short λ ↑ · long λ ↓
      </text>

      {/* lens */}
      <path
        d={`M ${xl} ${yc - lensHalf} Q ${xl + 16} ${yc} ${xl} ${yc + lensHalf} Q ${xl - 16} ${yc} ${xl} ${yc - lensHalf} Z`}
        fill="rgba(91,156,255,0.18)"
        stroke="#5b9cff"
        strokeWidth={1.4}
      />
      <text x={xl} y={yc - lensHalf - 10} className="lay-txt" textAnchor="middle">
        Transform lens
      </text>
      <text x={xl} y={yc + lensHalf + 16} className="lay-txt-sm" textAnchor="middle">
        CA ≈ {fmt(r.lensApertureMm, 1)} mm
      </text>

      {/* grating */}
      <line x1={gA[0]} y1={gA[1]} x2={gB[0]} y2={gB[1]} stroke="#f0c14a" strokeWidth={4} />
      <line
        x1={xg}
        y1={yc}
        x2={nEnd[0]}
        y2={nEnd[1]}
        stroke="#f0c14a"
        strokeDasharray="3 3"
        strokeOpacity={0.7}
      />
      <text x={gB[0] + 6} y={gB[1] + 4} className="lay-txt" fill="#f0c14a">
        Grating
      </text>
      <text x={gB[0] + 6} y={gB[1] + 18} className="lay-txt-sm">
        {fmt(r.thetaLDeg, 2)}° Littrow
      </text>
      <text x={nEnd[0] - 4} y={nEnd[1] - 4} className="lay-txt-sm" textAnchor="end">
        normal
      </text>
      <text x={xg - 16} y={yc + wPx + 26} className="lay-txt-sm" textAnchor="end">
        spot D = {fmt(r.spotDiamMm, 1)} mm
      </text>
      <text x={xg - 16} y={yc + wPx + 40} className="lay-txt-sm" textAnchor="end">
        footprint {fmt(r.footprintMm, 1)} mm
      </text>

      {outBand}

      {/* F dimensions */}
      {[
        [x0, xl],
        [xl, xg],
      ].map(([a, b], i) => (
        <g key={i}>
          <line
            x1={a + 2}
            y1={dimY}
            x2={b - 2}
            y2={dimY}
            stroke="#7a8fa8"
            markerStart="url(#arr)"
            markerEnd="url(#arr)"
          />
          <text x={(a + b) / 2} y={dimY - 6} className="lay-txt-sm" textAnchor="middle">
            F = {fmt(F, 0)} mm
          </text>
        </g>
      ))}
      <text x={padL - 20} y={18} className="lay-txt-sm">
        Top view, dispersion plane ·{' '}
        {trueScale
          ? 'true 1:1 scale'
          : `transverse scale exaggerated ×${fmt(exag, 1)} (angles drawn schematically)`}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 1:1 grating footprint close-up                                       */
/* ------------------------------------------------------------------ */

function FootprintSvg({ r }: { r: LayoutResult }) {
  const W = 340;
  const H = 230;
  const cx = 220;
  const cy = 112;
  const s = 175 / Math.max(r.gratingLengthMm, 1e-6); // px per mm, isotropic
  const th = r.thetaLDeg * DEG;
  const d: Pt = [Math.sin(th), -Math.cos(th)];
  const halfLen = (r.gratingLengthMm / 2) * s;
  const w = r.wGratingMm * s;
  const fpHalf = w / Math.cos(th);
  const top = intersect([0, cy - w], [cx, cy - w], [cx, cy], d);
  const bot = intersect([0, cy + w], [cx, cy + w], [cx, cy], d);
  const off = 14;
  const nrm: Pt = [-Math.cos(th), -Math.sin(th)];
  const fA: Pt = [cx - fpHalf * d[0] - off * nrm[0], cy - fpHalf * d[1] - off * nrm[1]];
  const fB: Pt = [cx + fpHalf * d[0] - off * nrm[0], cy + fpHalf * d[1] - off * nrm[1]];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="footprint-svg" role="img" aria-label="Grating footprint at 1:1 scale">
      <polygon
        points={pts([[8, cy - w], top, bot, [8, cy + w]])}
        fill="rgba(61,214,198,0.2)"
        stroke="#3dd6c6"
        strokeWidth={1}
      />
      <line
        x1={cx - halfLen * d[0]}
        y1={cy - halfLen * d[1]}
        x2={cx + halfLen * d[0]}
        y2={cy + halfLen * d[1]}
        stroke="#f0c14a"
        strokeWidth={6}
        strokeOpacity={0.45}
      />
      <line
        x1={cx - fpHalf * d[0]}
        y1={cy - fpHalf * d[1]}
        x2={cx + fpHalf * d[0]}
        y2={cy + fpHalf * d[1]}
        stroke="#f0c14a"
        strokeWidth={3}
      />
      <line x1={fA[0]} y1={fA[1]} x2={fB[0]} y2={fB[1]} stroke="#d8e2ee" strokeWidth={1} />
      <text x={12} y={cy - w - 6} className="lay-txt-sm">
        beam D = {fmt(r.spotDiamMm, 1)} mm
      </text>
      <text x={W - 6} y={18} className="lay-txt-sm" textAnchor="end">
        1:1 scale · θ = {fmt(r.thetaLDeg, 1)}°
      </text>
      <text
        x={Math.min(fA[0], fB[0]) - 6}
        y={Math.max(fA[1], fB[1]) + 4}
        className="lay-txt-sm"
        fill="#f0c14a"
        textAnchor="end"
      >
        footprint {fmt(r.footprintMm, 1)} mm
      </text>
      <text x={W - 6} y={H - 22} className="lay-txt-sm" textAnchor="end">
        faint = suggested ruled length {fmt(r.gratingLengthMm, 0)} mm
      </text>
      <text x={W - 6} y={H - 8} className="lay-txt-sm" textAnchor="end">
        (2 × worst-case 1/e² footprint)
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Consequence cards                                                    */
/* ------------------------------------------------------------------ */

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

export default function LayoutView({ channels, params }: Props) {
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

  const r = useMemo(
    () =>
      computeLayout({
        lambdasNm: lambdas,
        lambdaLNm: g.littrowLambdaNm,
        grooveDensity: g.grooveDensity,
        order: g.order,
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
    [lambdas, g.littrowLambdaNm, g.grooveDensity, g.order, hold, pitchMm, focalMm, mfdUm, fiberM2, powerPerChW, linewidthNm, thresholdKWcm2, targetM2],
  );

  if (!r.ok) {
    return (
      <div className="lay-card warn">
        <h3>Layout unavailable</h3>
        <p>
          Need at least 2 enabled channels and a physical Littrow angle (m λ G / 2 &lt; 1).
        </p>
      </div>
    );
  }

  const irrWarn = r.thresholdFraction > 0.5;
  const m2Warn = r.combinedM2 > targetM2;
  const lwWarn = r.linewidthOverAcceptance > 1;

  const setSpot = (D: number) => {
    setMfdUm(Math.max(2, Math.min(200, mfdForSpot(D, r.focalMm, g.littrowLambdaNm, fiberM2))));
  };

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
        </div>

        <div className="controls-panel lay-controls">
          <h2 className="panel-title">Layout controls</h2>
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
                tip="F = p / (dθ/dλ · Δλ_channel). Fiber spacing fixes the lens."
                min={0.1}
                max={2}
                step={0.01}
                value={pitchMm}
                onChange={setPitchMm}
              />
            ) : (
              <Slider
                label={`Focal length F ${fmt(focalMm, 0)} mm → p = ${fmt(r.pitchMm * 1000, 0)} µm`}
                tip="Pitch p = F · dθ/dλ · Δλ_channel. Longer F spreads the channels apart."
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
            full combined power. Peak = 2P/(πw²), reduced by cos θ because the tilt spreads it. It
            falls as 1/D². The threshold is an <strong>assumption</strong> (HEL MLD gratings are
            discussed at ~100 kW/cm² CW); in practice heat from ppm-level absorption bends the
            grating and hurts beam quality well before it damages.
          </p>
        </Card>

        <Card title="2 · Footprint & grating size">
          <Stat k="Footprint at θ_L (1/e²)" v={`${fmt(r.footprintMm, 1)} × ${fmt(r.spotDiamMm, 1)} mm`} />
          <Stat k="Stretch factor 1/cos θ" v={`${fmt(1 / Math.cos(r.thetaLDeg * DEG), 3)}×`} />
          <Stat k="Worst channel footprint" v={`${fmt(r.footprintMaxMm, 1)} mm`} />
          <Stat k="Suggested ruled area" v={`${fmt(r.gratingLengthMm, 0)} × ${fmt(r.gratingHeightMm, 0)} mm`} />
          <FootprintSvg r={r} />
          <p>
            The round beam lands as an ellipse stretched by 1/cos θ along the dispersion direction.
            Size the grating at ~2× the 1/e² footprint so the Gaussian wings aren&apos;t clipped
            (clips ~0.03%). Bigger spot → bigger, costlier grating that must stay flat to a
            fraction of a wave across it.
          </p>
        </Card>

        <Card title="3 · Output divergence (far field)">
          <Stat k="Half-angle θ½ = w0/F = M²λ/(πw)" v={`${fmt(r.divHalfRad * 1e6, 1)} µrad`} />
          <Stat k="Full angle (1/e²)" v={`${fmt(2 * r.divHalfRad * 1e6, 1)} µrad`} />
          <Stat k="Rayleigh range of collimated beam" v={`${fmt(r.rayleighM, 0)} m`} />
          <p>
            The output beam is the size of the spot on the grating, so a bigger spot means a smaller
            divergence and a tighter far-field spot (θ ∝ 1/D). Equivalently θ½ = w0/F: the
            fiber&apos;s mode, imaged to infinity by the lens. This sets the reference every other
            angular error is compared to.
          </p>
        </Card>

        <Card title="4 · Spectral acceptance, linewidth & M²" warn={m2Warn || lwWarn}>
          <Stat
            k="λ acceptance Δλ = θ½ / (dθ/dλ)"
            v={`${fmt(r.acceptanceNm * 1000, 1)} pm`}
          />
          <Stat
            k="Linewidth ÷ acceptance"
            v={`${fmt(linewidthNm * 1000, 0)} pm → ${fmt(r.linewidthOverAcceptance, 2)}×`}
            warn={lwWarn}
          />
          <Stat
            k="Channel spacing ÷ acceptance"
            v={`${fmt(r.meanSpacingNm, 3)} nm → ${fmt(r.spacingOverAcceptance, 0)}×`}
          />
          <Stat k="Linewidth smear (FWHM)" v={`${fmt(r.smearFwhmRad * 1e6, 1)} µrad`} />
          <Stat
            k="Combined M² (dispersion axis)"
            v={`${fmt(fiberM2, 2)} × ${fmt(r.m2Factor, 3)} = ${fmt(r.combinedM2, 2)}`}
            warn={m2Warn}
          />
          <Stat k={`Max linewidth for M² ≤ ${fmt(targetM2, 2)}`} v={`${fmt(r.maxLinewidthNm * 1000, 1)} pm`} />
          <p>
            Each wavelength inside one channel leaves the grating at a slightly different angle
            (smear = dθ/dλ × linewidth). If that smear is comparable to the beam&apos;s own
            divergence, the combined beam gets fat in the far field. Estimate:{' '}
            <span className="mono">M²′ = M²·√(1 + (σ_smear/σ_beam)²)</span> with
            σ_smear = dθ/dλ·FWHM/2.355 and σ_beam = θ½/2 (second-moment, Gaussian line, grating at
            the waist; other axis unchanged). <strong>Bigger spot shrinks θ½, so the linewidth
            budget gets tighter.</strong> Channel spacing ≫ acceptance means neighbors don&apos;t
            cross-couple.
          </p>
        </Card>

        <Card title="5 · Lens, F & pitch tradeoff">
          <Stat k="Dispersion dθ/dλ" v={`${fmt(r.dispRadPerNm * 1e3, 3)} mrad/nm`} />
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
            Fiber position maps to angle: x = F·(dθ/dλ)·Δλ. Longer F spreads channels further apart
            (easier pitch) and grows the spot (D = 2F·NA), but needs a longer, bigger lens.
            With a uniform λ comb the exact pitch isn&apos;t quite uniform because dispersion
            changes across the band. Each fiber must sit within ~0.1·w0 of its spot, since a
            δx error tilts that channel by δx/F.
          </p>
        </Card>
      </div>

      <div className="assumptions-box lay-explainer">
        <h3>What happens to each beam, fiber → grating</h3>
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
            arrival angle is exactly what the grating needs to send it out at θ_L. All colors leave
            co-aligned, and in Littrow that is back toward the lens, so real layouts tilt the grating
            slightly out of plane and use a pick-off.
          </li>
        </ol>
        <h3>Spot size tradeoffs</h3>
        <ul>
          <li>
            <strong>Bigger spot → lower irradiance</strong> (∝ 1/D²), so the grating survives more power
            and heats less.
          </li>
          <li>
            <strong>Bigger spot → bigger grating and lens</strong>: footprint D/cos θ, and the flatness
            has to hold over a larger area.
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
