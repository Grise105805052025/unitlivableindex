import React from 'react';
import { ArrowRight, Check, Minus } from 'lucide-react';
import {
  computeLivableScorecard,
  type PillarWeights,
  type RentalEvaluation,
} from '../lib/scoring';
import { getCbdById } from '../lib/benchmarks';
import { getTierColorClasses } from './ScoreGauge';

interface CompareViewProps {
  units: RentalEvaluation[];
  weights: PillarWeights;
  personaLabel: string;
  onSelectUnit: (unit: RentalEvaluation) => void;
  onRemoveFromCompare: (id: string) => void;
  onGoToSaved: () => void;
}

export const CompareView: React.FC<CompareViewProps> = ({
  units,
  weights,
  personaLabel,
  onSelectUnit,
  onRemoveFromCompare,
  onGoToSaved,
}) => {
  if (units.length < 2) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Compare 2 to 3 Rentals Side by Side</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Select at least two saved or benchmark units from your shortlist to compare true PHP/sqm value, commute Traffic Tax, flood risk, and building sentiment under the <strong>{personaLabel}</strong> persona.
        </p>
        <button
          type="button"
          onClick={onGoToSaved}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59]"
        >
          <span>Choose Units to Compare</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const rows = units.map((unit) => ({
    unit,
    scorecard: computeLivableScorecard(unit, weights),
  }));

  const maxComposite = Math.max(...rows.map((r) => r.scorecard.livableIndex));
  const pillarKeys: Array<'S1' | 'S2' | 'S3' | 'S4' | 'S5'> = ['S1', 'S2', 'S3', 'S4', 'S5'];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Side-by-Side Comparison</h2>
          <p className="text-xs text-slate-500">
            Scored under <strong className="text-slate-700">{personaLabel}</strong> · Highlighted cells mark the leader per metric.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToSaved}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Edit Selection ({units.length}/3)
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full min-w-[600px] text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="p-4 text-xs font-semibold text-slate-500 w-44">Metric</th>
              {rows.map(({ unit, scorecard }) => {
                const isWinner = scorecard.livableIndex === maxComposite;
                const colors = getTierColorClasses(scorecard.tier);
                return (
                  <th key={unit.id} className="p-4 align-top border-l border-slate-100">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectUnit(unit)}
                        className="text-left group min-w-0"
                      >
                        <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] transition-colors line-clamp-1">
                          {unit.buildingName}
                        </div>
                        <div className="text-xs text-slate-500 font-normal truncate">
                          {unit.barangay}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFromCompare(unit.id)}
                        className="text-[11px] font-medium text-slate-400 hover:text-red-600 shrink-0 px-1.5 py-0.5"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl font-mono font-bold tabular-nums text-slate-900">
                        {scorecard.livableIndex}
                      </span>
                      <span className={`text-xs font-semibold ${colors.text}`}>
                        {scorecard.tier}
                      </span>
                      {isWinner && (
                        <span className="text-[11px] font-semibold text-[#0F766E]">· Top Pick</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-normal mt-0.5">
                      Confidence: {scorecard.confidence} · {scorecard.availablePillarCount}/5 pillars
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            <tr>
              <td className="p-3.5 text-xs font-semibold text-slate-600">Monthly Rent & Rate</td>
              {rows.map(({ unit, scorecard }) => (
                <td key={unit.id} className="p-3.5 border-l border-slate-100 font-mono tabular-nums">
                  <div className="font-semibold text-slate-900">
                    PHP {unit.monthlyRentPhp.toLocaleString()}/mo
                  </div>
                  <div className="text-xs text-slate-500">
                    {unit.floorAreaSqm} sqm · PHP {scorecard.pricePerSqm.toLocaleString()}/sqm ({scorecard.priceRatio}x median)
                  </div>
                </td>
              ))}
            </tr>

            {pillarKeys.map((key) => {
              const scores = rows.map((r) => r.scorecard.pillars[key].score ?? -1);
              const best = Math.max(...scores);
              return (
                <tr key={key}>
                  <td className="p-3.5 text-xs font-semibold text-slate-600">
                    {key} · {rows[0].scorecard.pillars[key].shortTitle}
                  </td>
                  {rows.map(({ unit, scorecard }) => {
                    const p = scorecard.pillars[key];
                    const isBest = p.score !== null && p.score === best && best >= 0;
                    return (
                      <td
                        key={unit.id}
                        className={`p-3.5 border-l border-slate-100 ${
                          isBest ? 'bg-teal-50/45' : ''
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono font-bold tabular-nums text-slate-900">
                            {p.score !== null ? `${p.score}/100` : 'Missing'}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            wt {Math.round(p.effectiveWeight * 100)}%
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                          {p.formulaNote}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            <tr>
              <td className="p-3.5 text-xs font-semibold text-slate-600">Commute Traffic Tax</td>
              {rows.map(({ unit, scorecard }) => {
                const cbd = getCbdById(unit.targetCbdId);
                return (
                  <td key={unit.id} className="p-3.5 border-l border-slate-100 text-xs text-slate-700 font-mono tabular-nums">
                    {scorecard.trafficTaxMultiplier !== null
                      ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush multiplier to ${cbd.shortName}`
                      : 'Not measured'}
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="p-3.5 text-xs font-semibold text-slate-600">Flood & Fault Profile</td>
              {rows.map(({ unit }) => {
                const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
                const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
                return (
                  <td key={unit.id} className="p-3.5 border-l border-slate-100 text-xs text-slate-700 capitalize">
                    Flood: <strong>{flood}</strong> · Fault:{' '}
                    <strong>{fault.replace(/_/g, ' ')}</strong>
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="p-3.5 text-xs font-semibold text-slate-600">15-Min Walk Anchors</td>
              {rows.map(({ unit }) => {
                const g = unit.overrides?.hasGrocery15Min ?? unit.rawSignals.hasGrocery15Min;
                const p = unit.overrides?.hasPharmacy15Min ?? unit.rawSignals.hasPharmacy15Min;
                const c = unit.overrides?.hasConvenience15Min ?? unit.rawSignals.hasConvenience15Min;
                const l = unit.overrides?.hasLaundryWater15Min ?? unit.rawSignals.hasLaundryWater15Min;
                const items = [
                  { label: 'Grocery', ok: g },
                  { label: 'Pharmacy', ok: p },
                  { label: '24/7 Store', ok: c },
                  { label: 'Laundry', ok: l },
                ];
                return (
                  <td key={unit.id} className="p-3.5 border-l border-slate-100 text-xs">
                    <div className="grid grid-cols-2 gap-1">
                      {items.map((it) => (
                        <span
                          key={it.label}
                          className={`inline-flex items-center gap-1 ${
                            it.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {it.ok ? (
                            <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          {it.label}
                        </span>
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
