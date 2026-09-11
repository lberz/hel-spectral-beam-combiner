import { useMemo } from 'react';
import type { Data, Layout } from 'plotly.js';
import Plot from './PlotlyChart';
import type { Channel, GlobalParams } from '../lib/types';
import { buildLambdaGrid, channelSpectrum } from '../lib/physics';

interface Props {
  channels: Channel[];
  params: GlobalParams;
}

export default function CombinedSpectrumPlot({ channels, params }: Props) {
  const { data, layout } = useMemo(() => {
    const grid = buildLambdaGrid(params.lambdaMinNm, params.lambdaMaxNm, 1000);
    const x = Array.from(grid);
    const combined = new Float64Array(grid.length);
    for (const ch of channels) {
      const s = channelSpectrum(ch, grid, params.powerScale, params.bandwidthScale);
      for (let i = 0; i < grid.length; i++) combined[i] += s[i];
    }

    const traces: Data[] = [
      {
        x,
        y: Array.from(combined),
        type: 'scatter',
        mode: 'lines',
        name: 'Σ channels',
        fill: 'tozeroy',
        line: { color: '#3dd6c6', width: 2 },
        fillcolor: 'rgba(61, 214, 198, 0.18)',
        hovertemplate: 'λ=%{x:.2f} nm<br>ΣS=%{y:.3f} W/nm<extra></extra>',
      },
    ];

    // Mark channel centers
    const centers = channels.filter((c) => c.enabled);
    traces.push({
      x: centers.map((c) => c.lambdaNm),
      y: centers.map((c) => {
        const idx = Math.round(
          ((c.lambdaNm - grid[0]) / (grid[grid.length - 1] - grid[0])) * (grid.length - 1),
        );
        return combined[Math.max(0, Math.min(grid.length - 1, idx))];
      }),
      type: 'scatter',
      mode: 'markers',
      name: 'λᵢ',
      marker: { color: '#f0c14a', size: 5, symbol: 'diamond' },
      hovertemplate: 'center %{x:.2f} nm<extra></extra>',
    });

    const layout: Partial<Layout> = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: '#0d1520',
      font: { color: '#a8b8cc', size: 11, family: 'IBM Plex Sans, system-ui, sans-serif' },
      margin: { t: 36, r: 16, b: 48, l: 56 },
      title: {
        text: 'Combined spectrum (power-sum density)',
        font: { size: 13, color: '#d0dce8' },
      },
      xaxis: {
        title: { text: 'Wavelength (nm)' },
        gridcolor: '#1a2838',
        zeroline: false,
      },
      yaxis: {
        title: { text: 'Σ S(λ) (W/nm)' },
        gridcolor: '#1a2838',
        zeroline: false,
      },
      showlegend: false,
      hovermode: 'x',
    };

    return { data: traces, layout };
  }, [channels, params]);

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
