import type { ReactNode } from 'react';
import { bandColor, type LayoutOk } from '../lib/layout';

const DEG = Math.PI / 180;

import { fmt } from '../lib/format';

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

function niceLen(x: number): number {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / e;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e;
}

function Arrow({ tip, u, size = 12, fill = '#ffffff' }: { tip: Pt; u: Pt; size?: number; fill?: string }) {
  const len = Math.hypot(u[0], u[1]) || 1;
  const ux = u[0] / len;
  const uy = u[1] / len;
  const b: Pt = [tip[0] - ux * size, tip[1] - uy * size];
  const p: Pt = [-uy * size * 0.42, ux * size * 0.42];
  return <polygon points={pts([tip, [b[0] + p[0], b[1] + p[1]], [b[0] - p[0], b[1] - p[1]]])} fill={fill} />;
}

/* ------------------------------------------------------------------ */
/* Top-down layout. All geometry in physical mm (x along the axis from  */
/* the fibers, y transverse, positive DOWN), then mapped to pixels with */
/* one affine map, so the transverse stretch is applied consistently.   */
/* ------------------------------------------------------------------ */

export function LayoutSvg({
  r,
  lambdaMin,
  lambdaMax,
  trueScale,
}: {
  r: LayoutOk;
  lambdaMin: number;
  lambdaMax: number;
  trueScale: boolean;
}) {
  const W = 1000;
  const H = 500;
  const padL = 40;
  const padR = 50;
  const F = r.focalMm;
  const xMin = -0.1 * F;
  const xMax = 2.12 * F;
  const sx = (W - padL - padR) / (xMax - xMin);
  const yc = 270;
  const wG = r.wGratingMm;
  const fanExtent = Math.max(...r.fibers.map((f) => Math.abs(f.yMm)), 0) + 1.15 * wG;
  // In-plane: also fit the output's upper edge where it passes the lens plane
  const dRad = r.deltaDeg * DEG;
  const outExtent =
    r.mode === 'inplane' ? F * Math.tan(dRad) + r.wOutMm / Math.cos(dRad) : 0;
  const yExtent = Math.max(fanExtent, outExtent);
  const halfH = r.mode === 'inplane' ? 200 : 150;
  const sy = trueScale ? sx : Math.max(sx, halfH / Math.max(yExtent, 1e-6));
  const exag = sy / sx;
  const X = (x: number) => padL + (x - xMin) * sx;
  const Y = (y: number) => yc + y * sy;
  const P = (p: Pt): Pt => [X(p[0]), Y(p[1])];

  const thI = r.thetaIDeg * DEG;
  const C: Pt = [2 * F, 0]; // spot centre on the grating
  const gd: Pt = [Math.sin(thI), -Math.cos(thI)]; // along the grating (physical)
  const nrm: Pt = [-Math.cos(thI), -Math.sin(thI)]; // grating normal, toward the lens side
  const hMax = (185 / sy) / Math.max(Math.cos(thI), 0.2);
  const hG = Math.min(0.75 * r.footprintMaxMm, hMax);
  const gA = P([C[0] - hG * gd[0], C[1] - hG * gd[1]]);
  const gB = P([C[0] + hG * gd[0], C[1] + hG * gd[1]]);
  const nEnd = P([C[0] + 0.9 * hG * nrm[0], C[1] + 0.9 * hG * nrm[1]]);
  const Cp = P(C);

  const xl = F;
  const lensHalf = Math.min(165, (r.lensApertureMm / 2) * sy);

  const n = r.fibers.length;
  const highlight = new Set([0, Math.floor((n - 1) / 2), n - 1]);

  const beams = r.fibers.map((f, i) => {
    const col = bandColor(f.lambdaNm, lambdaMin, lambdaMax);
    const yf = f.yMm;
    const lt: Pt = [xl, yf - wG];
    const lb: Pt = [xl, yf + wG];
    const gTop = intersect(lt, [2 * F, -wG], C, gd);
    const gBot = intersect(lb, [2 * F, wG], C, gd);
    const hl = highlight.has(i);
    const chief = pts([P([0, yf]), P([xl, yf]), Cp]);
    return (
      <g key={i}>
        <polygon
          points={pts([P([0, yf]), P(lt), P(lb)])}
          fill={col}
          fillOpacity={hl ? 0.22 : 0.035}
          stroke={hl ? col : 'none'}
          strokeOpacity={0.7}
          strokeWidth={0.8}
        />
        <polygon
          points={pts([P(lt), P(gTop), P(gBot), P(lb)])}
          fill={col}
          fillOpacity={hl ? 0.16 : 0.03}
          stroke={hl ? col : 'none'}
          strokeOpacity={0.6}
          strokeWidth={0.8}
        />
        <polyline
          points={chief}
          fill="none"
          stroke={col}
          strokeWidth={hl ? 1.4 : 0.7}
          strokeOpacity={hl ? 1 : 0.55}
        />
        <circle cx={X(0)} cy={Y(yf)} r={hl ? 2.6 : 1.6} fill={col} />
      </g>
    );
  });

  /* ---------- the output ---------- */
  let output: ReactNode = null;
  if (r.mode === 'inplane') {
    const d = r.outDir;
    const fpHalf = r.footprintMm / 2;
    const e1: Pt = [C[0] + fpHalf * gd[0], C[1] + fpHalf * gd[1]];
    const e2: Pt = [C[0] - fpHalf * gd[0], C[1] - fpHalf * gd[1]];
    // run until the centre line leaves the frame (top or left)
    const tTop = (30 - Cp[1]) / (d[1] * sy);
    const tLeft = (padL - Cp[0]) / (d[0] * sx);
    const t = Math.min(tTop, tLeft);
    const end = (e: Pt): Pt => [e[0] + t * d[0], e[1] + t * d[1]];
    const tipPx = P([C[0] + t * d[0], C[1] + t * d[1]]);
    const uPx: Pt = [d[0] * sx, d[1] * sy];
        const labX = W - 14;
    const labY = 44;
    output = (
      <g>
        <polygon
          points={pts([P(e1), P(end(e1)), P(end(e2)), P(e2)])}
          fill="#ffffff"
          fillOpacity={0.14}
          stroke="#ffffff"
          strokeOpacity={0.8}
          strokeDasharray="5 3"
        />
        <line x1={Cp[0]} y1={Cp[1]} x2={tipPx[0]} y2={tipPx[1]} stroke="#ffffff" strokeWidth={1.2} strokeOpacity={0.9} />
        <Arrow tip={tipPx} u={uPx} />
        <text x={labX} y={labY} className="lay-txt" fill="#ffffff" textAnchor="end">
          Combined output · all {r.nChannels} λ, one beam
        </text>
        <text x={labX} y={labY + 15} className="lay-txt-sm" textAnchor="end">
          θd = {fmt(r.thetaDDeg, 1)}° · {fmt(r.deltaDeg, 1)}° off the input path
        </text>
        <text x={labX} y={labY + 28} className="lay-txt-sm" textAnchor="end">
          D = {fmt(r.outDiamMm, 1)} mm · θ½ = {fmt(r.divHalfOutRad * 1e6, 0)} µrad
        </text>
      </g>
    );
  } else if (r.mode === 'littrow') {
    output = (
      <g>
        {r.fibers.map((f, i) => {
          const hl = highlight.has(i);
          return (
            <polyline
              key={i}
              points={pts([Cp, P([xl, f.yMm]), P([0, f.yMm])])}
              fill="none"
              stroke="#ffffff"
              strokeOpacity={hl ? 0.9 : 0.25}
              strokeWidth={hl ? 1.2 : 0.6}
              strokeDasharray="4 3"
            />
          );
        })}
        {[0, Math.floor((n - 1) / 2), n - 1].map((i) => (
          <Arrow
            key={i}
            tip={[X(0) + 2, Y(r.fibers[i].yMm)]}
            u={[-1, 0]}
            size={9}
          />
        ))}
        <text x={X(0.28 * F)} y={52} className="lay-txt" fill="#ffffff">
          Exact Littrow: each channel retraces into its own fiber
        </text>
        <text x={X(0.28 * F)} y={68} className="lay-txt-sm" fill="#e87a7a">
          = feedback / external-cavity only · no extracted output
        </text>
      </g>
    );
  } else {
    // out-of-plane: in this top view the output sits on top of the inputs, lifted out of the page
    const uEnd = Math.min(r.zPickMm, 2 * F + 0.1 * F);
    const w = r.wOutMm;
    const x0 = 2 * F - uEnd;
    output = (
      <g>
        <polygon
          points={pts([P([x0, -w]), P([2 * F, -w]), P([2 * F, w]), P([x0, w])])}
          fill="#ffffff"
          fillOpacity={0.07}
          stroke="#ffffff"
          strokeOpacity={0.7}
          strokeDasharray="5 3"
        />
        <Arrow tip={[X(Math.max(x0, xMin)) + 2, Y(0)]} u={[-1, 0]} />
        <text x={X(0.28 * F)} y={52} className="lay-txt" fill="#ffffff">
          Output hides behind the inputs in this view (lifted 2φ = {fmt((r.liftAtLensMm / F) * 1e3, 0)} mrad out of the page)
        </text>
        <text x={X(0.28 * F)} y={68} className="lay-txt-sm">
          See the side view below for where it rises clear and the pick-off sits.
        </text>
      </g>
    );
  }

  const yArr0 = Y(Math.min(...r.fibers.map((f) => f.yMm)));
  const yArr1 = Y(Math.max(...r.fibers.map((f) => f.yMm)));
  const dimY = H - 12;
  const sbH = niceLen(Math.max(F / 5, 1e-6));
  const sbV = niceLen(Math.max(60 / sy, 1e-6));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="layout-svg"
      role="img"
      aria-label="Top-down SBC layout: fiber array, transform lens, grating, output beam"
    >
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#7a8fa8" />
        </marker>
      </defs>
      <line x1={padL - 20} y1={yc} x2={X(2 * F)} y2={yc} stroke="#2a4060" strokeDasharray="3 4" />

      {beams}
      {output}

      {/* fiber array block */}
      <rect
        x={X(0) - 14}
        y={Math.min(yArr0, yArr1) - 8}
        width={14}
        height={Math.abs(yArr1 - yArr0) + 16}
        fill="#1a2838"
        stroke="#2a4060"
        rx={2}
      />
      <text x={X(0) - 16} y={Math.min(yArr0, yArr1) - 16} className="lay-txt">
        Fiber array
      </text>
      <text x={X(0) - 16} y={Math.max(yArr0, yArr1) + 24} className="lay-txt-sm">
        {n} fibers · p ≈ {fmt(r.pitchMm * 1000, 0)} µm · L = {fmt(r.arrayLengthMm, 1)} mm
      </text>
      <text x={X(0) - 16} y={Math.max(yArr0, yArr1) + 38} className="lay-txt-sm">
        short λ ↑ · long λ ↓
      </text>

      {/* lens */}
      <path
        d={`M ${X(xl)} ${yc - lensHalf} Q ${X(xl) + 16} ${yc} ${X(xl)} ${yc + lensHalf} Q ${X(xl) - 16} ${yc} ${X(xl)} ${yc - lensHalf} Z`}
        fill="rgba(91,156,255,0.18)"
        stroke="#5b9cff"
        strokeWidth={1.4}
      />
      <text x={X(xl)} y={yc - lensHalf - 10} className="lay-txt" textAnchor="middle">
        Transform lens
      </text>
      <text x={X(xl)} y={yc + lensHalf + 16} className="lay-txt-sm" textAnchor="middle">
        CA ≈ {fmt(r.lensApertureMm, 1)} mm
      </text>

      {/* grating */}
      <line x1={gA[0]} y1={gA[1]} x2={gB[0]} y2={gB[1]} stroke="#f0c14a" strokeWidth={4} />
      <line x1={Cp[0]} y1={Cp[1]} x2={nEnd[0]} y2={nEnd[1]} stroke="#f0c14a" strokeDasharray="3 3" strokeOpacity={0.7} />
      <text x={Math.min(gB[0] + 6, W - 150)} y={gB[1] - 10} className="lay-txt" fill="#f0c14a">
        Grating
      </text>
      <text x={Math.min(gB[0] + 6, W - 150)} y={gB[1] + 3} className="lay-txt-sm">
        θi = {fmt(r.thetaIDeg, 2)}° · θd = {fmt(r.thetaDDeg, 2)}°
      </text>
      <text x={nEnd[0] - 4} y={nEnd[1] - 4} className="lay-txt-sm" textAnchor="end">
        normal
      </text>
      <text x={Cp[0] - 16} y={Y(wG) + 30} className="lay-txt-sm" textAnchor="end">
        spot D = {fmt(r.spotDiamMm, 1)} mm · footprint {fmt(r.footprintMm, 1)} mm
      </text>

      {/* F dimensions */}
      {[
        [X(0), X(xl)],
        [X(xl), X(2 * F)],
      ].map(([a, b], i) => (
        <g key={i}>
          <line x1={a + 2} y1={dimY} x2={b - 2} y2={dimY} stroke="#7a8fa8" markerStart="url(#arr)" markerEnd="url(#arr)" />
          <text x={(a + b) / 2} y={dimY - 6} className="lay-txt-sm" textAnchor="middle">
            F = {fmt(F, 0)} mm
          </text>
        </g>
      ))}

      {/* scale bars (L-shaped, top-left) */}
      <g>
        <line x1={padL - 20} y1={118} x2={padL - 20 + sbH * sx} y2={118} stroke="#d8e2ee" strokeWidth={2} />
        <text x={padL - 20 + sbH * sx + 6} y={122} className="lay-txt-sm">
          {fmt(sbH, 0)} mm along axis
        </text>
        <line x1={padL - 20} y1={118} x2={padL - 20} y2={118 - sbV * sy} stroke="#d8e2ee" strokeWidth={2} />
        <text x={padL - 14} y={118 - sbV * sy - 4} className="lay-txt-sm">
          {fmt(sbV, sbV < 1 ? 1 : 0)} mm transverse
        </text>
      </g>
      <text x={padL - 20} y={18} className="lay-txt-sm">
        Top view, dispersion plane ·{' '}
        {trueScale ? 'true 1:1 scale' : `transverse axis stretched ×${fmt(exag, 1)} (compare the scale bars)`}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* True-angle sketch at the grating (in-plane / Littrow)                */
/* ------------------------------------------------------------------ */

export function AnglesInset({ r }: { r: LayoutOk }) {
  const W = 380;
  const H = 235;
  const cx = 200;
  const cy = 175;
  const L = 135;
  const thI = r.thetaIDeg * DEG;
  const thD = r.thetaDDeg * DEG;
  const inA: Pt = [cx - L * Math.sin(thI), cy - L * Math.cos(thI)];
  const outB: Pt = [cx - L * Math.sin(thD), cy - L * Math.cos(thD)];
  const littrow = r.mode === 'littrow';
  const arc = (rad: number, th: number): string => {
    const p0: Pt = [cx, cy - rad];
    const p1: Pt = [cx - rad * Math.sin(th), cy - rad * Math.cos(th)];
    return `M ${p0[0]} ${p0[1]} A ${rad} ${rad} 0 0 0 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="angles-svg" role="img" aria-label="True angles at the grating">
      <line x1={cx - 150} y1={cy} x2={cx + 150} y2={cy} stroke="#f0c14a" strokeWidth={5} />
      <line x1={cx} y1={cy} x2={cx} y2={cy - L - 10} stroke="#f0c14a" strokeDasharray="3 3" strokeOpacity={0.7} />
      <text x={cx + 6} y={cy - L - 12} className="lay-txt-sm">
        grating normal
      </text>
      {/* incident (input path), arrow toward the grating */}
      <line x1={inA[0]} y1={inA[1]} x2={cx} y2={cy} stroke="#8fb8ff" strokeWidth={2} />
      <Arrow tip={[cx - 14 * Math.sin(thI), cy - 14 * Math.cos(thI)]} u={[Math.sin(thI), Math.cos(thI)]} size={10} fill="#8fb8ff" />
      <text x={8} y={Math.max(14, inA[1] - 8)} className="lay-txt-sm" fill="#8fb8ff">
        input (all channels)
      </text>
      {/* output */}
      <line
        x1={cx}
        y1={cy}
        x2={outB[0]}
        y2={outB[1]}
        stroke="#ffffff"
        strokeWidth={2.4}
        strokeDasharray={littrow ? '5 4' : undefined}
      />
      {!littrow ? (
        <Arrow tip={outB} u={[outB[0] - cx, outB[1] - cy]} size={11} />
      ) : null}
      <path d={arc(70, thI)} fill="none" stroke="#8fb8ff" strokeWidth={1} />
      <path d={arc(95, thD)} fill="none" stroke="#ffffff" strokeWidth={1} />
      <text x={cx - 70 * Math.sin(thI / 2) - 34} y={cy - 70 * Math.cos(thI / 2) + 4} className="lay-txt-sm" fill="#8fb8ff">
        θi
      </text>
      <text x={cx - 95 * Math.sin(thD / 2) + 6} y={cy - 95 * Math.cos(thD / 2) - 2} className="lay-txt-sm" fill="#ffffff">
        θd
      </text>
      <text x={cx + 12} y={cy + 24} className="lay-txt-sm">
        {littrow
          ? `θi = θd = ${fmt(r.thetaIDeg, 1)}°`
          : `θi = ${fmt(r.thetaIDeg, 1)}° · θd = ${fmt(r.thetaDDeg, 1)}°`}
      </text>
      <text x={cx + 12} y={cy + 38} className="lay-txt-sm">
        {littrow ? 'output retraces the input' : `δ = θi − θd = ${fmt(r.deltaDeg, 1)}°`}
      </text>
      <text x={8} y={H - 8} className="lay-txt-sm">
        true angles, not to length scale
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Side elevation for the out-of-plane (conical) option                 */
/* ------------------------------------------------------------------ */

export function SideView({ r }: { r: LayoutOk }) {
  const W = 1000;
  const H = 330;
  const F = r.focalMm;
  const w = r.wGratingMm;
  const phi = r.liftAtLensMm / (2 * F); // rad (φ)
  const U = Math.max(2.1 * F, 1.12 * Math.min(r.zPickMm, 6 * F));
  const xG = W - 60;
  const kh = (xG - 40) / U;
  const vMin = -1.4 * w;
  const vMax = 2 * phi * U + 1.5 * w;
  const kv = (H - 80) / (vMax - vMin);
  const px = (u: number) => xG - u * kh;
  const py = (v: number) => H - 36 - (v - vMin) * kv;
  const zp = r.zPickMm;
  const pickDrawn = zp <= U;
  const col = r.pickLocation === 'before-lens' ? '#3dd6c6' : r.pickLocation === 'after-lens' ? '#f0c14a' : '#e87a7a';
  const lensH = 1.7 * w;
  const centre = (u: number) => 2 * phi * u;
  const mirrorHalf = Math.max(14, w * kv * 1.1);
  const mc: Pt = [px(zp), py(centre(zp))];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="layout-svg" role="img" aria-label="Side elevation of out-of-plane output">
      <defs>
        <marker id="arr2" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#9fb2c8" />
        </marker>
      </defs>
      <text x={20} y={18} className="lay-txt-sm">
        Side view (elevation), light travels right → left after the grating · vertical stretched ×{fmt(kv / kh, 0)}
      </text>
      <line x1={px(U)} y1={py(0)} x2={xG} y2={py(0)} stroke="#2a4060" strokeDasharray="3 4" />
      {/* inputs */}
      <polygon
        points={pts([[px(2 * F), py(0)], [px(F), py(w)], [px(0), py(w)], [px(0), py(-w)], [px(F), py(-w)]])}
        fill="#5b9cff"
        fillOpacity={0.18}
        stroke="#8fb8ff"
        strokeOpacity={0.8}
      />
      <text x={px(1.5 * F)} y={py(-1.2 * w) + 14} className="lay-txt-sm" textAnchor="middle" fill="#8fb8ff">
        inputs (all λ, in the page plane)
      </text>
      {/* output band */}
      <polygon
        points={pts([[px(0), py(-w)], [px(U), py(centre(U) - w)], [px(U), py(centre(U) + w)], [px(0), py(w)]])}
        fill="#ffffff"
        fillOpacity={0.12}
        stroke="#ffffff"
        strokeOpacity={0.75}
        strokeDasharray="5 3"
      />
      <line x1={px(0)} y1={py(0)} x2={px(U)} y2={py(centre(U))} stroke="#ffffff" strokeWidth={1.2} />
      {/* fibers, lens, grating */}
      <rect x={px(2 * F) - 6} y={py(0) - 5} width={8} height={10} fill="#1a2838" stroke="#2a4060" />
      <text x={px(2 * F)} y={py(0) + 22} className="lay-txt-sm" textAnchor="middle">
        fibers
      </text>
      <path
        d={`M ${px(F)} ${py(lensH)} Q ${px(F) + 10} ${py(0)} ${px(F)} ${py(-lensH)} Q ${px(F) - 10} ${py(0)} ${px(F)} ${py(lensH)} Z`}
        fill="rgba(91,156,255,0.18)"
        stroke="#5b9cff"
      />
      <text x={px(F)} y={py(lensH) - 8} className="lay-txt-sm" textAnchor="middle">
        lens
      </text>
      <line x1={px(0)} y1={py(-1.6 * w)} x2={px(0)} y2={py(1.6 * w)} stroke="#f0c14a" strokeWidth={4} />
      <text x={px(0) + 8} y={py(1.6 * w) + 4} className="lay-txt-sm" fill="#f0c14a">
        grating
      </text>
      <text x={px(0) + 8} y={py(1.6 * w) + 17} className="lay-txt-sm" fill="#f0c14a">
        tilted φ
      </text>
      {/* lift dimension at the lens */}
      <line x1={px(F)} y1={py(0)} x2={px(F)} y2={py(centre(F))} stroke="#e8e8e8" markerStart="url(#arr2)" markerEnd="url(#arr2)" />
      <text x={px(F) + 6} y={py(centre(F) / 2) + 4} className="lay-txt-sm">
        2φF = {fmt(r.liftAtLensMm, 1)} mm
      </text>
      {/* pick-off */}
      {pickDrawn ? (
        <g>
          <line x1={px(zp)} y1={H - 30} x2={px(zp)} y2={py(centre(zp)) + mirrorHalf} stroke={col} strokeDasharray="3 3" strokeOpacity={0.7} />
          <line x1={mc[0] - mirrorHalf} y1={mc[1] + mirrorHalf} x2={mc[0] + mirrorHalf} y2={mc[1] - mirrorHalf} stroke={col} strokeWidth={4} />
          <polyline points={pts([mc, [mc[0], 34]])} fill="none" stroke="#ffffff" strokeWidth={1.6} />
          <Arrow tip={[mc[0], 30]} u={[0, -1]} />
          <text x={mc[0] + 10} y={44} className="lay-txt" fill="#ffffff">
            useful output → up
          </text>
        </g>
      ) : (
        <text x={W - 20} y={44} className="lay-txt" fill="#e87a7a" textAnchor="end">
          pick-off would sit at u = {fmt(zp, 0)} mm — off this picture
        </text>
      )}
      <line x1={px(0)} y1={H - 14} x2={pickDrawn ? px(zp) : px(U)} y2={H - 14} stroke={col} markerStart="url(#arr2)" markerEnd="url(#arr2)" />
      <text x={(px(0) + (pickDrawn ? px(zp) : px(U))) / 2} y={H - 18} className="lay-txt-sm" textAnchor="middle" fill={col}>
        u = {fmt(zp, 0)} mm from the grating (≈ D / 2φ = w / φ)
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 1:1 grating footprint close-up                                       */
/* ------------------------------------------------------------------ */

export function FootprintSvg({ r }: { r: LayoutOk }) {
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

