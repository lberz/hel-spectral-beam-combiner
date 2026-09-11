import type { Channel, Lineshape } from '../lib/types';

interface Props {
  channels: Channel[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onUpdate: (id: number, patch: Partial<Channel>) => void;
  onRedistribute: () => void;
  onExport: () => void;
}

const SHAPES: { id: Lineshape; label: string }[] = [
  { id: 'gaussian', label: 'Gaussian' },
  { id: 'lorentzian', label: 'Lorentzian' },
  { id: 'sech2', label: 'sech²' },
];

export default function ChannelEditor({
  channels,
  selectedId,
  onSelect,
  onUpdate,
  onRedistribute,
  onExport,
}: Props) {
  const ch = channels.find((c) => c.id === selectedId) ?? channels[0];
  if (!ch) return null;

  return (
    <div className="channel-panel">
      <h2 className="panel-title">Channel editor</h2>

      <div className="channel-select-row">
        <label title="Select a channel to edit power, bandwidth, shape, and spot size.">
          Channel
          <select
            value={ch.id}
            onChange={(e) => onSelect(Number(e.target.value))}
          >
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                Ch {c.id} — {c.lambdaNm.toFixed(2)} nm
                {!c.enabled ? ' (OFF)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="check-label" title="Disable to simulate a faulted emitter.">
          <input
            type="checkbox"
            checked={ch.enabled}
            onChange={(e) => onUpdate(ch.id, { enabled: e.target.checked })}
          />
          Enabled
        </label>
      </div>

      <div className="channel-meta">
        <span>
          λ<sub>c</sub> = <strong>{ch.lambdaNm.toFixed(3)}</strong> nm
        </span>
        <span className="muted">(set by band + redistribute)</span>
      </div>

      <label className="ctrl-row" title="Channel optical power in watts.">
        <span className="ctrl-label">
          Power = {ch.powerW.toFixed(1)} W
          <span className="ctrl-tip">Raise power to weight this channel in centroid & far-field.</span>
        </span>
        <input
          type="range"
          min={0}
          max={300}
          step={1}
          value={ch.powerW}
          onChange={(e) => onUpdate(ch.id, { powerW: Number(e.target.value) })}
        />
      </label>

      <label className="ctrl-row" title="Spectral FWHM in nm.">
        <span className="ctrl-label">
          Δλ FWHM = {ch.fwhmNm.toFixed(3)} nm
          <span className="ctrl-tip">Narrower lines cut crosstalk but leave unused spectral gaps.</span>
        </span>
        <input
          type="range"
          min={0.05}
          max={3}
          step={0.01}
          value={ch.fwhmNm}
          onChange={(e) => onUpdate(ch.id, { fwhmNm: Number(e.target.value) })}
        />
      </label>

      <label className="ctrl-row" title="Lineshape family.">
        <span className="ctrl-label">
          Shape
          <span className="ctrl-tip">Lorentzian tails overlap more; Gaussian is a common lab default.</span>
        </span>
        <select
          value={ch.shape}
          onChange={(e) => onUpdate(ch.id, { shape: e.target.value as Lineshape })}
        >
          {SHAPES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      <label className="ctrl-row" title="Far-field 1/e² angular diameter.">
        <span className="ctrl-label">
          Spot 1/e² = {ch.spotUrad.toFixed(1)} µrad
          <span className="ctrl-tip">Larger angular spots blur walk-off; smaller reveal channel striping.</span>
        </span>
        <input
          type="range"
          min={10}
          max={200}
          step={1}
          value={ch.spotUrad}
          onChange={(e) => onUpdate(ch.id, { spotUrad: Number(e.target.value) })}
        />
      </label>

      <div className="btn-row">
        <button
          type="button"
          className="btn"
          title="Re-space all channel centers evenly across λ min–max."
          onClick={onRedistribute}
        >
          Redistribute evenly
        </button>
        <button
          type="button"
          className="btn btn-accent"
          title="Download the channel table as JSON."
          onClick={onExport}
        >
          Export JSON
        </button>
      </div>
    </div>
  );
}
