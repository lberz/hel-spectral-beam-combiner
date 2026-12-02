import { useCallback, useMemo, useState } from 'react';
import type { Channel, GlobalParams, PresetId } from './lib/types';
import {
  DEFAULT_GLOBAL,
  computeKPIs,
  createEvenChannels,
  redistributeWavelengths,
} from './lib/physics';
import { PRESETS } from './lib/presets';
import GlobalControls from './components/GlobalControls';
import ChannelEditor from './components/ChannelEditor';
import KPIPanel from './components/KPIPanel';
import PresetBar from './components/PresetBar';
import SpectralOccupancyPlot from './components/SpectralOccupancyPlot';
import CombinedSpectrumPlot from './components/CombinedSpectrumPlot';
import FarFieldPlot from './components/FarFieldPlot';
import LayoutView from './components/LayoutView';
import './App.css';

function initChannels(params: GlobalParams): Channel[] {
  return createEvenChannels(params.nChannels, params.lambdaMinNm, params.lambdaMaxNm);
}

export default function App() {
  const [params, setParams] = useState<GlobalParams>(DEFAULT_GLOBAL);
  const [channels, setChannels] = useState<Channel[]>(() => initChannels(DEFAULT_GLOBAL));
  const [selectedId, setSelectedId] = useState<number | null>(1);
  const [activePreset, setActivePreset] = useState<PresetId | null>('equal');
  const [tab, setTab] = useState<'spectral' | 'layout'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#layout' ? 'layout' : 'spectral',
  );
  const selectTab = useCallback((t: 'spectral' | 'layout') => {
    setTab(t);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', t === 'layout' ? '#layout' : window.location.pathname);
    }
  }, []);

  const kpis = useMemo(() => computeKPIs(channels, params), [channels, params]);

  const handleParamsChange = useCallback((next: GlobalParams) => {
    setActivePreset(null);
    setParams(next);
    setChannels((prev) => {
      if (next.nChannels !== prev.length) {
        // Preserve what we can when N changes
        const created = createEvenChannels(
          next.nChannels,
          next.lambdaMinNm,
          next.lambdaMaxNm,
        );
        return created.map((c, i) => {
          const old = prev[Math.min(i, prev.length - 1)];
          if (!old) return c;
          return {
            ...c,
            powerW: old.powerW,
            fwhmNm: old.fwhmNm,
            shape: old.shape,
            spotUrad: old.spotUrad,
            enabled: i < prev.length ? prev[i].enabled : true,
          };
        });
      }
      // Band change → redistribute wavelengths
      if (
        next.lambdaMinNm !== params.lambdaMinNm ||
        next.lambdaMaxNm !== params.lambdaMaxNm
      ) {
        return redistributeWavelengths(prev, next.lambdaMinNm, next.lambdaMaxNm);
      }
      return prev;
    });
  }, [params.lambdaMinNm, params.lambdaMaxNm]);

  const handleChannelUpdate = useCallback((id: number, patch: Partial<Channel>) => {
    setActivePreset(null);
    setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const handleRedistribute = useCallback(() => {
    setActivePreset(null);
    setChannels((prev) =>
      redistributeWavelengths(prev, params.lambdaMinNm, params.lambdaMaxNm),
    );
  }, [params.lambdaMinNm, params.lambdaMaxNm]);

  const handlePreset = useCallback(
    (id: PresetId) => {
      const preset = PRESETS.find((p) => p.id === id);
      if (!preset) return;
      const result = preset.apply(channels, params);
      setParams(result.params);
      setChannels(result.channels);
      setSelectedId(result.channels[0]?.id ?? null);
      setActivePreset(id);
    },
    [channels, params],
  );

  const handleExport = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      assumptions: {
        bandDefaultNm: '1030–1080',
        spacing: 'evenly spaced centers',
        spotDefinition: '1/e² far-field angular diameter (µrad)',
        grating:
          'Littrow: θi=θd=θ_L at λ_L via 2 sin(θ_L)=m λ_L G; off-λ walk-off uses sin(θi)+sin(θd)=m λ G — approximate, pedagogical',
        disclaimer:
          'Not a performance prediction tool. No military or system-level claims.',
      },
      global: params,
      kpis,
      channels: channels.map((c) => ({
        id: c.id,
        lambda_nm: c.lambdaNm,
        power_W: c.powerW * params.powerScale,
        fwhm_nm: c.fwhmNm * params.bandwidthScale,
        shape: c.shape,
        spot_1e2_urad: c.spotUrad * params.spotScale,
        enabled: c.enabled,
        power_W_unscaled: c.powerW,
        fwhm_nm_unscaled: c.fwhmNm,
        spot_urad_unscaled: c.spotUrad,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hel-sbc-channels-N${channels.length}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [channels, params, kpis]);

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark" aria-hidden />
          <div>
            <h1>HEL Spectral Beam Combiner</h1>
            <p className="subtitle">
              Pedagogical N-channel SBC · <strong>Littrow</strong> grating mount · near 1&nbsp;µm
            </p>
          </div>
        </div>
        <div className="header-badge" title="Approximate physics model — lab teaching tool only.">
          APPROX MODEL · NO PERF CLAIMS
        </div>
      </header>

      <div className="tab-bar" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'spectral'}
          className={`tab-btn${tab === 'spectral' ? ' active' : ''}`}
          onClick={() => selectTab('spectral')}
        >
          Spectral trades
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'layout'}
          className={`tab-btn${tab === 'layout' ? ' active' : ''}`}
          onClick={() => selectTab('layout')}
        >
          Optical layout · spot size
        </button>
      </div>

      {tab === 'spectral' ? <PresetBar active={activePreset} onApply={handlePreset} /> : null}

      <div className={`app-body${tab === 'layout' ? ' layout-tab' : ''}`}>
        <aside className="sidebar">
          <GlobalControls params={params} onChange={handleParamsChange} />
          <ChannelEditor
            channels={channels}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onUpdate={handleChannelUpdate}
            onRedistribute={handleRedistribute}
            onExport={handleExport}
          />
          <div className="assumptions-box">
            <h3>Model assumptions</h3>
            <ul>
              <li>Default band 1030–1080 nm, evenly spaced λᵢ.</li>
              <li>Lineshapes: Gaussian / Lorentzian / sech² (peak-normalized, area→P).</li>
              <li>Spot = far-field 1/e² <em>angular diameter</em> (µrad).</li>
              <li>
                Grating: sin θ<sub>i</sub> + sin θ<sub>d</sub> = m λ G; dθ/dλ ≈ mG/cos θ<sub>d</sub>.
              </li>
              <li>Overlap & beam metrics are proxies — not system M² or lethality.</li>
            </ul>
          </div>
        </aside>

        <main className="main">
          {tab === 'layout' ? (
            <LayoutView channels={channels} params={params} />
          ) : (
          <>
          <KPIPanel kpis={kpis} />
          <div className="plots-grid">
            <div className="plot-card">
              <SpectralOccupancyPlot
                channels={channels}
                params={params}
                selectedId={selectedId}
              />
            </div>
            <div className="plot-card">
              <CombinedSpectrumPlot channels={channels} params={params} />
            </div>
            <div className="plot-card plot-card-wide">
              <FarFieldPlot
                channels={channels}
                params={params}
                selectedId={selectedId}
              />
            </div>
          </div>
          </>
          )}
        </main>
      </div>

      <footer className="app-footer">
        Teaching instrument for spectral beam combining trades · Vite + React + Plotly ·
        Live updates on every slider
      </footer>
    </div>
  );
}
