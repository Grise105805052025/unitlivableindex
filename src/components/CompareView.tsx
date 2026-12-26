import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  GalleryHorizontalEnd,
  LayoutList,
  Minus,
  Share2,
  X,
} from 'lucide-react';
import {
  computeLivableScorecard,
  type PillarWeights,
  type RentalEvaluation,
} from '../lib/scoring';
import { getCbdById } from '../lib/benchmarks';
import { getTierColorClasses } from './ScoreGauge';
import { CompareStoryDeck } from './CompareStoryDeck';

type CompareDisplayMode = 'standard' | 'story';
const COMPARE_MODE_STORAGE_KEY = 'livable_index_compare_mode_v1';

interface CompareViewProps {
  units: RentalEvaluation[];
  weights: PillarWeights;
  personaLabel: string;
  isActive?: boolean;
  onSelectUnit: (unit: RentalEvaluation) => void;
  onRemoveFromCompare: (id: string) => void;
  onGoToSaved: () => void;
  onShareComparison: () => void;
}

function getScoreBarFill(score: number | null): string {
  if (score === null) return 'fill-slate-300';
  if (score >= 80) return 'fill-[#0F766E]';
  if (score >= 65) return 'fill-amber-500';
  if (score >= 50) return 'fill-orange-500';
  return 'fill-red-600';
}

export const CompareView: React.FC<CompareViewProps> = ({
  units,
  weights,
  personaLabel,
  isActive = true,
  onSelectUnit,
  onRemoveFromCompare,
  onGoToSaved,
  onShareComparison,
}) => {
  const [displayMode, setDisplayMode] = useState<CompareDisplayMode>(() => {
    try {
      const saved = localStorage.getItem(COMPARE_MODE_STORAGE_KEY);
      return saved === 'story' ? 'story' : 'standard';
    } catch {
      return 'standard';
    }
  });

  const toggleDisplayMode = () => {
    setDisplayMode((prev) => {
      const next: CompareDisplayMode = prev === 'standard' ? 'story' : 'standard';
      try {
        localStorage.setItem(COMPARE_MODE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  if (units.length < 2) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-slate-900">Compare 2 to 3 Rentals Side by Side</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Select at least two saved or benchmark units from your shortlist to compare true PHP/sqm value, commute Traffic Tax, flood risk, and building sentiment under the <strong>{personaLabel}</strong> persona.
        </p>
        <button
          type="button"
          onClick={onGoToSaved}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59] whitespace-nowrap transition-colors"
        >
          <span>Choose Units to Compare</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const rows = units.map((unit) => ({
    unit,
    scorecard: computeLivableScorecard(unit, weights),
  }));

  const maxComposite = Math.max(...rows.map((r) => r.scorecard.livableIndex));
  const lowestPhpPerSqm = Math.min(...rows.map((r) => r.scorecard.pricePerSqm));
  const pillarKeys: Array<'S1' | 'S2' | 'S3' | 'S4' | 'S5'> = ['S1', 'S2', 'S3', 'S4', 'S5'];
  const isTwoUnitPortrait = rows.length === 2;

  return (
    <div className="space-y-4 pb-16 lg:pb-14">
      {/* Header & Responsive Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">Side-by-Side Comparison</h2>
          <p className="text-xs text-slate-500">
            Scored under <strong className="text-slate-700">{personaLabel}</strong> ·{' '}
            {displayMode === 'story'
              ? 'Story Mode — swipe or step through each category.'
              : 'Standard View — highlighted metrics mark the leader.'}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={onShareComparison}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-[#0F766E] text-xs font-semibold text-white hover:bg-[#115E59] whitespace-nowrap transition-colors"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Share</span>
            <span className="hidden sm:inline">Share Comparison</span>
          </button>
          <button
            type="button"
            onClick={onGoToSaved}
            className="min-h-[44px] inline-flex items-center justify-center px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors"
          >
            <span className="sm:hidden">Edit ({units.length}/3)</span>
            <span className="hidden sm:inline">Edit Selection ({units.length}/3)</span>
          </button>
        </div>
      </div>

      {displayMode === 'story' ? (
        <CompareStoryDeck
          rows={rows}
          personaLabel={personaLabel}
          isActive={isActive}
          onSelectUnit={onSelectUnit}
          onShareComparison={onShareComparison}
        />
      ) : (
        <>
      {/* MOBILE PORTRAIT VIEW (<768px): Zero horizontal scroll, 100% portrait width */}
      <div className="md:hidden space-y-4">
        {/* Unit Overview Summary Card */}
        <section
          aria-label="Compared units overview"
          className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
        >
          {isTwoUnitPortrait ? (
            <div className="grid grid-cols-2 divide-x divide-slate-200">
              {rows.map(({ unit, scorecard }) => {
                const isWinner = scorecard.livableIndex === maxComposite;
                const colors = getTierColorClasses(scorecard.tier);
                return (
                  <div
                    key={unit.id}
                    className={`p-3.5 flex flex-col justify-between gap-2.5 min-w-0 ${
                      isWinner ? 'bg-teal-50/35' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectUnit(unit)}
                        className="text-left min-w-0 group py-0.5"
                      >
                        <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] leading-snug line-clamp-2">
                          {unit.buildingName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {unit.barangay}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFromCompare(unit.id)}
                        aria-label={`Remove ${unit.buildingName} from comparison`}
                        className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 inline-flex items-center justify-center text-slate-400 hover:text-red-600 shrink-0 transition-colors"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
                          {scorecard.livableIndex}
                        </span>
                        <span className={`text-xs font-semibold ${colors.text}`}>
                          {scorecard.tier}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {isWinner && (
                          <span className="font-semibold text-[#0F766E]">Top Pick · </span>
                        )}
                        <span>{scorecard.availablePillarCount}/5 pillars</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {rows.map(({ unit, scorecard }) => {
                const isWinner = scorecard.livableIndex === maxComposite;
                const colors = getTierColorClasses(scorecard.tier);
                return (
                  <div
                    key={unit.id}
                    className={`px-4 py-3 flex items-center justify-between gap-2 ${
                      isWinner ? 'bg-teal-50/35' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectUnit(unit)}
                      className="text-left min-w-0 flex-1 py-1 group"
                    >
                      <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] truncate">
                        {unit.buildingName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {unit.barangay} · {scorecard.confidence} ({scorecard.availablePillarCount}/5)
                      </div>
                    </button>

                    <div className="text-right shrink-0">
                      <div className="flex items-baseline justify-end gap-1.5">
                        <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
                          {scorecard.livableIndex}
                        </span>
                        <span className={`text-xs font-semibold ${colors.text}`}>
                          {scorecard.tier}
                        </span>
                      </div>
                      {isWinner && (
                        <div className="text-[11px] font-semibold text-[#0F766E]">Top Pick</div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveFromCompare(unit.id)}
                      aria-label={`Remove ${unit.buildingName} from comparison`}
                      className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-slate-400 hover:text-red-600 shrink-0 transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Portrait Metric-by-Metric Breakdown */}
        <section
          aria-label="Metric comparison breakdown"
          className="bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-200"
        >
          {/* Monthly Rent & Rate */}
          <div>
            <div className="px-4 py-2 bg-slate-50/80 text-xs font-semibold text-slate-600">
              Monthly Rent & Rate
            </div>
            <div
              className={
                isTwoUnitPortrait
                  ? 'grid grid-cols-2 divide-x divide-slate-100'
                  : 'divide-y divide-slate-100'
              }
            >
              {rows.map(({ unit, scorecard }) => {
                const isBestRate = scorecard.pricePerSqm === lowestPhpPerSqm;
                return (
                  <div
                    key={unit.id}
                    className={`p-3.5 min-w-0 ${isBestRate ? 'bg-teal-50/45' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-medium text-slate-500 truncate">
                        {unit.buildingName}
                      </span>
                      {isBestRate && (
                        <span className="text-[11px] font-semibold text-[#0F766E] shrink-0">
                          Best rate
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-mono font-bold tabular-nums text-slate-900">
                      PHP {unit.monthlyRentPhp.toLocaleString()}/mo
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {unit.floorAreaSqm} sqm · PHP {scorecard.pricePerSqm.toLocaleString()}/sqm ({scorecard.priceRatio}x)
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5 Pillars (S1-S5) */}
          {pillarKeys.map((key) => {
            const scores = rows.map((r) => r.scorecard.pillars[key].score ?? -1);
            const best = Math.max(...scores);
            const title = rows[0].scorecard.pillars[key].shortTitle;
            return (
              <div key={key}>
                <div className="px-4 py-2 bg-slate-50/80 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    {key} · {title}
                  </span>
                </div>
                <div
                  className={
                    isTwoUnitPortrait
                      ? 'grid grid-cols-2 divide-x divide-slate-100'
                      : 'divide-y divide-slate-100'
                  }
                >
                  {rows.map(({ unit, scorecard }) => {
                    const p = scorecard.pillars[key];
                    const isBest = p.score !== null && p.score === best && best >= 0;
                    const barPct = p.score !== null ? Math.max(4, Math.min(100, p.score)) : 0;
                    return (
                      <div
                        key={unit.id}
                        className={`p-3.5 min-w-0 ${isBest ? 'bg-teal-50/45' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-medium text-slate-500 truncate">
                            {unit.buildingName}
                          </span>
                          {isBest && (
                            <span className="text-[11px] font-semibold text-[#0F766E] shrink-0">
                              Leader
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-base font-mono font-bold tabular-nums text-slate-900">
                            {p.score !== null ? `${p.score}/100` : 'Missing'}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                            wt {Math.round(p.effectiveWeight * 100)}%
                          </span>
                        </div>
                        <svg
                          className="h-1.5 w-full block rounded-full overflow-hidden mt-1.5"
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <rect x="0" y="0" width="100" height="6" rx="3" className="fill-slate-100" />
                          <rect
                            x="0"
                            y="0"
                            width={barPct}
                            height="6"
                            rx="3"
                            className={getScoreBarFill(p.score)}
                          />
                        </svg>
                        <div className="text-[11px] text-slate-500 mt-1.5 line-clamp-2 leading-snug">
                          {p.formulaNote}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Commute Traffic Tax */}
          <div>
            <div className="px-4 py-2 bg-slate-50/80 text-xs font-semibold text-slate-600">
              Commute Traffic Tax
            </div>
            <div
              className={
                isTwoUnitPortrait
                  ? 'grid grid-cols-2 divide-x divide-slate-100'
                  : 'divide-y divide-slate-100'
              }
            >
              {rows.map(({ unit, scorecard }) => {
                const cbd = getCbdById(unit.targetCbdId);
                return (
                  <div key={unit.id} className="p-3.5 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 truncate mb-1">
                      {unit.buildingName}
                    </div>
                    <div className="text-xs font-mono font-semibold tabular-nums text-slate-800">
                      {scorecard.trafficTaxMultiplier !== null
                        ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush to ${cbd.shortName}`
                        : 'Not measured'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Flood & Fault Profile */}
          <div>
            <div className="px-4 py-2 bg-slate-50/80 text-xs font-semibold text-slate-600">
              Flood & Fault Profile
            </div>
            <div
              className={
                isTwoUnitPortrait
                  ? 'grid grid-cols-2 divide-x divide-slate-100'
                  : 'divide-y divide-slate-100'
              }
            >
              {rows.map(({ unit }) => {
                const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
                const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
                return (
                  <div key={unit.id} className="p-3.5 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 truncate mb-1">
                      {unit.buildingName}
                    </div>
                    <div className="text-xs text-slate-700 capitalize leading-relaxed">
                      Flood: <strong>{flood}</strong>
                      <br className={isTwoUnitPortrait ? '' : 'hidden'} />
                      {!isTwoUnitPortrait && ' · '}
                      Fault: <strong>{fault.replace(/_/g, ' ')}</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 15-Min Walk Anchors */}
          <div>
            <div className="px-4 py-2 bg-slate-50/80 text-xs font-semibold text-slate-600">
              15-Min Walk Anchors
            </div>
            <div
              className={
                isTwoUnitPortrait
                  ? 'grid grid-cols-2 divide-x divide-slate-100'
                  : 'divide-y divide-slate-100'
              }
            >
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
                  <div key={unit.id} className="p-3.5 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 truncate mb-1.5">
                      {unit.buildingName}
                    </div>
                    <div className={isTwoUnitPortrait ? 'space-y-1 text-xs' : 'grid grid-cols-2 gap-1.5 text-xs'}>
                      {items.map((it) => (
                        <span
                          key={it.label}
                          className={`flex items-center gap-1.5 ${
                            it.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'
                          }`}
                        >
                          {it.ok ? (
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{it.label}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* DESKTOP & TABLET LANDSCAPE VIEW (>=768px): Full Multi-Column Matrix */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full min-w-[640px] text-left border-collapse">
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
              {rows.map(({ unit, scorecard }) => {
                const isBestRate = scorecard.pricePerSqm === lowestPhpPerSqm;
                return (
                  <td
                    key={unit.id}
                    className={`p-3.5 border-l border-slate-100 font-mono tabular-nums ${
                      isBestRate ? 'bg-teal-50/45' : ''
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        PHP {unit.monthlyRentPhp.toLocaleString()}/mo
                      </span>
                      {isBestRate && (
                        <span className="text-[11px] font-sans font-semibold text-[#0F766E]">
                          Best rate
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {unit.floorAreaSqm} sqm · PHP {scorecard.pricePerSqm.toLocaleString()}/sqm ({scorecard.priceRatio}x median)
                    </div>
                  </td>
                );
              })}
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
                            {isBest ? (
                              <span className="font-sans font-semibold text-[#0F766E]">Leader · </span>
                            ) : null}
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
        </>
      )}

      {/* Bottom-Right Floating Action Button to switch Standard <-> Story Mode */}
      {isActive &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            onClick={toggleDisplayMode}
            aria-label={
              displayMode === 'standard'
                ? 'Switch to Story Mode card deck'
                : 'Switch to Standard comparison view'
            }
            className="animate-fab-enter fixed right-4 bottom-20 lg:bottom-6 lg:right-6 z-30 min-h-[48px] inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 text-xs font-semibold text-white shadow-lg shadow-slate-900/20 hover:bg-slate-800 active:scale-[0.98] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2"
          >
            {displayMode === 'standard' ? (
              <>
                <GalleryHorizontalEnd className="w-4 h-4 shrink-0 text-teal-300" aria-hidden="true" />
                <span>Story Mode</span>
              </>
            ) : (
              <>
                <LayoutList className="w-4 h-4 shrink-0 text-teal-300" aria-hidden="true" />
                <span>Standard</span>
              </>
            )}
          </button>,
          document.body
        )}
    </div>
  );
};
