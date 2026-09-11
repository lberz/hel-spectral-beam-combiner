import { PRESETS } from '../lib/presets';
import type { PresetId } from '../lib/types';

interface Props {
  active: PresetId | null;
  onApply: (id: PresetId) => void;
}

export default function PresetBar({ active, onApply }: Props) {
  return (
    <div className="preset-bar">
      <span className="preset-label">Presets</span>
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`preset-btn${active === p.id ? ' active' : ''}`}
          title={p.tooltip}
          onClick={() => onApply(p.id)}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
