import { useMemo } from 'react';
import type { Data, Layout } from 'plotly.js';
import Plot from './PlotlyChart';
import type { Channel, GlobalParams } from '../lib/types';
import { buildLambdaGrid, channelSpectrum, lineshapeValue } from '../lib/physics';

interface Props {
  channels: Channel[];
  params: GlobalParams;
  selectedId: number | null;
}

const PALETTE = [
  '#5b9cff', '#3dd6c6', '#f0c14a', '#e87a7a', '#b794f6',
  '#68d391', '#fc8181', '#63b3ed', '#f6ad55', '#9f7aea',
];

export default function SpectralOccupancyPlot({ channels, params, selectedId }: Props) {
  const { data, layout } = useMemo(() => {
    const grid = buildLambdaGrid(params.lambdaMinNm, params.lambdaMaxNm, 900);
    const x = Array.from(grid);

    const spectra = channels.map((ch) =>
      channelSpectrum(ch, grid, params.powerScale, params.bandwidthScale),
    );

    // Overlap where ≥2 enabled channels exceed 5% of unit-peak lineshape
    const overlapY = new Float64Array(grid.length);
    for (let i = 0; i < grid.length; i++) {
      let count = 0;
      let sum = 0;
      for (let c = 0; c < channels.length; c++) {
        if (!channels[c].enabled) continue;
        const fwhm = Math.max(1e-6, channels[c].fwhmNm * params.bandwidthScale);
        const rel = lineshapeValue(grid[i], channels[c].lambdaNm, fwhm, channels[c].shape);
        if (rel > 0.05) count++;
        sum += spectra[c][i];
      }
      overlapY[i] = count >= 2 ? sum : 0;
    }

    const traces: Data[] = [
      {
        x,
        y: Array.from(overlapY),
        type: 'scatter',
        mode: 'lines',
        name: 'Overlap / crosstalk',
        fill: 'tozeroy',
        line: { width: 0 },
        fillcolor: 'rgba(232, 122, 122, 0.28)',
        hoverinfo: 'skip',
      },
    ];

    channels.forEach((ch, idx) => {
      const isSel = ch.id === selectedId;
      traces.push({
        x,
        y: Array.from(spectra[idx]),
        type: 'scatter',
        mode: 'lines',
        name: ch.enabled ? `Ch ${ch.id}` : `Ch ${ch.id} (off)`,
        line: {
          color: ch.enabled
            ? PALETTE[idx % PALETTE.length]
            : 'rgba(120,130,150,0.35)',
          width: isSel ? 2.4 : 1.1,
          dash: ch.enabled ? 'solid' : 'dot',
        },
        opacity: ch.enabled ? (isSel ? 1 : 0.75) : 0.4,
        hovertemplate: `Ch ${ch.id}<br>λ=%{x:.2f} nm<br>S=%{y:.3f} W/nm<extra></extra>`,
      });
    });

    const layout: Partial<Layout> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: '#0d1520',
      font: { color: '#a8b8cc', size: 11, family: 'IBM Plex Sans, system-ui, sans-serif' },
      margin: { t: 36, r: 16, b: 48, l: 56 },
      title: {
        text: 'Spectral occupancy (lineshapes) — red wash = overlap',
        font: { size: 13, color: '#d0dce8' },
      },
      xaxis: {
        title: { text: 'Wavelength (nm)' },
        gridcolor: '#1a2838',
        zeroline: false,
        range: [
          params.lambdaMinNm - (params.lambdaMaxNm - params.lambdaMinNm) * 0.05,
          params.lambdaMaxNm + (params.lambdaMaxNm - params.lambdaMinNm) * 0.05,
        ],
      },
      yaxis: {
        title: { text: 'Spectral density (W/nm)' },
        gridcolor: '#1a2838',
        zeroline: false,
      },
      showlegend: false,
      hovermode: 'closest',
    };

    return { data: traces, layout };
  }, [channels, params, selectedId]);

  return (
    <Plot
      data={data}
      layout={layout}
      config={{ displayModeBar: false, responsive: true }}
      style={{ width: '100%', height: '100%' }}
      useResizeHandler
    />
  );
}
