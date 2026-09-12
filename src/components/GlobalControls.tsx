import type { ReactNode } from 'react';
import type { GlobalParams } from '../lib/types';
import { withLittrowAoi } from '../lib/physics';

interface Props {
  params: GlobalParams;
  onChange: (next: GlobalParams) => void;
}

function Row({
  label,
  tip,
  children,
}: {
  label: string;
  tip: string;
  children: ReactNode;
}) {
  return (
    <label className="ctrl-row" title={tip}>
      <span className="ctrl-label">
        {label}
        <span className="ctrl-tip">{tip}</span>
      </span>
      <span className="ctrl-input">{children}</span>
    </label>
  );
}

export default function GlobalControls({ params, onChange }: Props) {
  const g = params.grating;
  const set = (patch: Partial<GlobalParams>) => onChange({ ...params, ...patch });
  const setG = (patch: Partial<typeof g>) => {
    // Keep mount in Littrow: any G / m / λ_L change retunes AOI so θᵢ = θd at λ_L.
    const next = withLittrowAoi({ ...g, ...patch });
    onChange({ ...params, grating: next });
  };

  return (
    <div className="controls-panel">
      <h2 className="panel-title">Global controls</h2>

      <fieldset>
        <legend>Array</legend>
        <Row label={`N = ${params.nChannels}`} tip="Number of wavelength channels (8–64).">
          <input
            type="range"
            min={8}
            max={64}
            step={1}
            value={params.nChannels}
            onChange={(e) => set({ nChannels: Number(e.target.value) })}
          />
        </Row>
        <Row
          label={`λ min ${params.lambdaMinNm.toFixed(0)} nm`}
          tip="Short-wavelength edge of the evenly spaced comb."
        >
          <input
            type="range"
            min={1000}
            max={1060}
            step={1}
            value={params.lambdaMinNm}
            onChange={(e) => {
              const v = Number(e.target.value);
              set({ lambdaMinNm: Math.min(v, params.lambdaMaxNm - 5) });
            }}
          />
        </Row>
        <Row
          label={`λ max ${params.lambdaMaxNm.toFixed(0)} nm`}
          tip="Long-wavelength edge — wider span increases walk-off for fixed G."
        >
          <input
            type="range"
            min={1040}
            max={1120}
            step={1}
            value={params.lambdaMaxNm}
            onChange={(e) => {
              const v = Number(e.target.value);
              set({ lambdaMaxNm: Math.max(v, params.lambdaMinNm + 5) });
            }}
          />
        </Row>
      </fieldset>

      <fieldset>
        <legend>Grating · Littrow</legend>
        <Row
          label={`G = ${g.grooveDensity} /mm`}
          tip="Higher groove density → steeper angular dispersion → more walk-off off Littrow."
        >
          <input
            type="range"
            min={300}
            max={1800}
            step={10}
            value={g.grooveDensity}
            onChange={(e) => setG({ grooveDensity: Number(e.target.value) })}
          />
        </Row>
        <Row
          label={`λ_L = ${g.littrowLambdaNm.toFixed(0)} nm`}
          tip="Littrow design wavelength — AOI is set so θᵢ = θd at λ_L (autocollimating)."
        >
          <input
            type="range"
            min={1000}
            max={1120}
            step={1}
            value={g.littrowLambdaNm}
            onChange={(e) => setG({ littrowLambdaNm: Number(e.target.value) })}
          />
        </Row>
        <Row
          label={`θ_L = ${g.aoiDeg.toFixed(2)}° (AOI=θd)`}
          tip="Derived Littrow angle: 2 sin(θ_L) = m λ_L G. Read-only — retune via G, m, or λ_L."
        >
          <input type="range" min={0} max={90} step={0.01} value={g.aoiDeg} disabled />
        </Row>
        <Row label={`Order m = ${g.order}`} tip="Diffraction order (usually +1 for SBC demos).">
          <input
            type="range"
            min={1}
            max={2}
            step={1}
            value={g.order}
            onChange={(e) => setG({ order: Number(e.target.value) })}
          />
        </Row>
      </fieldset>

      <fieldset>
        <legend>Global scales</legend>
        <Row
          label={`Power ×${params.powerScale.toFixed(2)}`}
          tip="Scales all channel powers together — KPIs track total power."
        >
          <input
            type="range"
            min={0.1}
            max={3}
            step={0.05}
            value={params.powerScale}
            onChange={(e) => set({ powerScale: Number(e.target.value) })}
          />
        </Row>
        <Row
          label={`Bandwidth ×${params.bandwidthScale.toFixed(2)}`}
          tip="Widen Δλ to trade fill vs crosstalk without editing each channel."
        >
          <input
            type="range"
            min={0.25}
            max={4}
            step={0.05}
            value={params.bandwidthScale}
            onChange={(e) => set({ bandwidthScale: Number(e.target.value) })}
          />
        </Row>
        <Row
          label={`Spot ×${params.spotScale.toFixed(2)}`}
          tip="Scales far-field 1/e² angular diameters — larger spots mask walk-off."
        >
          <input
            type="range"
            min={0.25}
            max={4}
            step={0.05}
            value={params.spotScale}
            onChange={(e) => set({ spotScale: Number(e.target.value) })}
          />
        </Row>
      </fieldset>
    </div>
  );
}
