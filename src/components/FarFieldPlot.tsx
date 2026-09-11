import { useMemo } from 'react';
import type { Data, Layout } from 'plotly.js';
import Plot from './PlotlyChart';
import type { Channel, GlobalParams } from '../lib/types';
import {
  angularDispersionUradPerNm,
  diffractionAngleDeg,
} from '../lib/physics';

interface Props {
  channels: Channel[];
  params: GlobalParams;
  selectedId: number | null;
}

/** Gaussian far-field intensity vs angle (1/e² diameter → σ = D/(2√2)). */
function gaussianAngleProfile(
  thetaUrad: number,
  centerUrad: number,
  diameterUrad: number,
): number {
  const sigma = diameterUrad / (2 * Math.SQRT2);
  if (sigma <= 0) return 0;
  const d = thetaUrad - centerUrad;
  return Math.exp(-(d * d) / (2 * sigma * sigma));
}

export default function FarFieldPlot({ channels, params, selectedId }: Props) {
  const { data, layout, note } = useMemo(() => {
    const { grating, spotScale, powerScale } = params;
    const lambdaC = (params.lambdaMinNm + params.lambdaMaxNm) / 2;
    const disp = angularDispersionUradPerNm(
      lambdaC,
      grating.grooveDensity,
      grating.aoiDeg,
      grating.order,
    );

    const th0 = diffractionAngleDeg(
      lambdaC,
      grating.grooveDensity,
      grating.aoiDeg,
      grating.order,
    );

    type Spot = {
      id: number;
      dThetaUrad: number;
      power: number;
      spot: number;
      enabled: boolean;
      lambdaNm: number;
    };

    const spots: Spot[] = [];
    for (const ch of channels) {
      const th = diffractionAngleDeg(
        ch.lambdaNm,
        grating.grooveDensity,
        grating.aoiDeg,
        grating.order,
      );
      if (th === null || th0 === null) continue;
      const dThetaUrad = ((th - th0) * Math.PI) / 180 * 1e6;
      spots.push({
        id: ch.id,
        dThetaUrad,
        power: ch.powerW * powerScale,
        spot: ch.spotUrad * spotScale,
        enabled: ch.enabled,
        lambdaNm: ch.lambdaNm,
      });
    }

    let thMin = -100;
    let thMax = 100;
    if (spots.length) {
      const extents = spots.flatMap((s) => [
        s.dThetaUrad - s.spot,
        s.dThetaUrad + s.spot,
      ]);
      thMin = Math.min(...extents) * 1.15;
      thMax = Math.max(...extents) * 1.15;
      if (thMin === thMax) {
        thMin -= 50;
        thMax += 50;
      }
    }

    const nPts = 600;
    const angles = Array.from({ length: nPts }, (_, i) =>
      thMin + ((thMax - thMin) * i) / (nPts - 1),
    );

    const combined = new Float64Array(nPts);
    const PALETTE = [
      '#5b9cff', '#3dd6c6', '#f0c14a', '#e87a7a', '#b794f6',
      '#68d391', '#fc8181', '#63b3ed', '#f6ad55', '#9f7aea',
    ];
    const traces: Data[] = [];

    spots.forEach((s, idx) => {
      const y = angles.map((a) => {
        const I = s.enabled
          ? s.power * gaussianAngleProfile(a, s.dThetaUrad, s.spot)
          : 0;
        return I;
      });
      for (let i = 0; i < nPts; i++) combined[i] += y[i];

      const isSel = s.id === selectedId;
      traces.push({
        x: angles,
        y,
        type: 'scatter',
        mode: 'lines',
        name: `Ch ${s.id}`,
        line: {
          width: isSel ? 2.2 : 1,
          color: s.enabled ? PALETTE[idx % PALETTE.length] : 'rgba(100,110,130,0.3)',
        },
        opacity: s.enabled ? (isSel ? 1 : 0.55) : 0.25,
        hovertemplate: `Ch ${s.id} (λ=${s.lambdaNm.toFixed(1)} nm)<br>Δθ=%{x:.1f} µrad<br>I∝%{y:.2f}<extra></extra>`,
      });
    });

    traces.push({
      x: angles,
      y: Array.from(combined),
      type: 'scatter',
      mode: 'lines',
      name: 'Combined',
      line: { color: '#e8ecf0', width: 2.4 },
      hovertemplate: 'combined<br>Δθ=%{x:.1f} µrad<br>I∝%{y:.2f}<extra></extra>',
    });

    // Markers at channel centers
    traces.push({
      x: spots.filter((s) => s.enabled).map((s) => s.dThetaUrad),
      y: spots.filter((s) => s.enabled).map((s) => s.power),
      type: 'scatter',
      mode: 'markers',
      name: 'centers',
      marker: { size: 7, color: '#f0c14a', symbol: 'line-ns-open', line: { width: 2 } },
      hovertemplate: 'Δθ=%{x:.1f} µrad<extra></extra>',
    });

    const layout: Partial<Layout> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: '#0d1520',
      font: { color: '#a8b8cc', size: 11, family: 'IBM Plex Sans, system-ui, sans-serif' },
      margin: { t: 36, r: 16, b: 48, l: 56 },
      title: {
        text: 'Far-field walk-off (approx.) — Δθ from band-center diffraction angle',
        font: { size: 13, color: '#d0dce8' },
      },
      xaxis: {
        title: { text: 'Δθ (µrad)' },
        gridcolor: '#1a2838',
        zeroline: true,
        zerolinecolor: '#2a3a4a',
      },
      yaxis: {
        title: { text: 'Relative intensity (arb.)' },
        gridcolor: '#1a2838',
        zeroline: false,
      },
      showlegend: false,
      hovermode: 'closest',
    };

    const note = `dθ/dλ ≈ ${disp.toFixed(1)} µrad/nm at ${lambdaC.toFixed(0)} nm (approximate grating model)`;

    return { data: traces, layout, note };
  }, [channels, params, selectedId]);

  return (
    <div className="plot-with-note">
      <Plot
        data={data}
        layout={layout}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%', height: '100%' }}
        useResizeHandler
      />
      <div className="plot-note">{note}</div>
    </div>
  );
}
