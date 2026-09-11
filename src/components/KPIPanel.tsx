import type { KPIs } from '../lib/types';

interface Props {
  kpis: KPIs;
}

function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1000) return n.toFixed(0);
  if (Math.abs(n) >= 100) return n.toFixed(1);
  return n.toFixed(digits);
}

interface CardProps {
  label: string;
  value: string;
  unit?: string;
  tip: string;
  warn?: boolean;
}

function Card({ label, value, unit, tip, warn }: CardProps) {
  return (
    <div className={`kpi-card${warn ? ' warn' : ''}`} title={tip}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">
        {value}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </div>
      <div className="kpi-tip">{tip}</div>
    </div>
  );
}

export default function KPIPanel({ kpis }: Props) {
  const overlapWarn = kpis.maxPairwiseOverlap > 0.15;
  const beamWarn = kpis.combinedBeamMetric > 1.5;

  return (
    <div className="kpi-panel">
      <h2 className="panel-title">Design KPIs</h2>
      <div className="kpi-grid">
        <Card
          label="Total power"
          value={fmt(kpis.totalPowerW, 1)}
          unit="W"
          tip="Sum of enabled channel powers × global power scale."
        />
        <Card
          label="Spectral fill"
          value={fmt(kpis.spectralFill * 100, 1)}
          unit="%"
          tip="Fraction of the design band where combined density exceeds 5% of peak."
        />
        <Card
          label="Max pairwise overlap"
          value={fmt(kpis.maxPairwiseOverlap * 100, 1)}
          unit="%"
          tip={
            kpis.maxOverlapPair
              ? `Worst channel-pair crosstalk proxy (Ch ${kpis.maxOverlapPair[0]}–${kpis.maxOverlapPair[1]}).`
              : 'Worst channel-pair spectral overlap (crosstalk proxy).'
          }
          warn={overlapWarn}
        />
        <Card
          label="Combined beam metric"
          value={fmt(kpis.combinedBeamMetric, 2)}
          unit="σ/ω"
          tip="Approx. RMS angular walk-off ÷ mean half-spot; ≫1 means dispersion dominates beam quality."
          warn={beamWarn}
        />
        <Card
          label="Power-weighted centroid"
          value={fmt(kpis.powerWeightedCentroidNm, 2)}
          unit="nm"
          tip="Σ Pᵢλᵢ / Σ Pᵢ — useful for aiming and thermal-band centering."
        />
        <Card
          label="Mean / min gap"
          value={`${fmt(kpis.meanGapNm, 2)} / ${fmt(kpis.minGapNm, 2)}`}
          unit="nm"
          tip="Channel-center spacing statistics after sorting by wavelength."
        />
        <Card
          label="Unused gap fraction"
          value={fmt(kpis.unusedGapFraction * 100, 1)}
          unit="%"
          tip="Pedagogical unused-band estimate: 1 − (≈2.5·ΣΔλ)/band."
        />
        <Card
          label="Angular span"
          value={fmt(kpis.angularSpanMrad, 2)}
          unit="mrad"
          tip="Diffraction-angle span across enabled channels (approx. grating model)."
        />
        <Card
          label="Dispersion @ center"
          value={fmt(kpis.dispersionUradPerNm, 1)}
          unit="µrad/nm"
          tip="Approximate dθ/dλ = mG/cos(θd) at band center — maps Δλ to walk-off."
        />
      </div>
    </div>
  );
}
