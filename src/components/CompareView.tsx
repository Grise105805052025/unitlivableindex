import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Car,
  Check,
  GalleryHorizontalEnd,
  LayoutList,
  Minus,
  Share2,
  Star,
  X,
} from 'lucide-react';
import {
  computeLivableScorecard,
  type FaultProximityTier,
  type FireRiskTier,
  type FloodRiskTier,
  type PillarKey,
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

function formatFloodLabel(tier: FloodRiskTier): string {
  if (tier === 'low') return 'Low';
  if (tier === 'medium') return 'Moderate';
  if (tier === 'high') return 'High';
  return 'Unchecked';
}

function formatFaultLabel(tier: FaultProximityTier): string {
  if (tier === 'gt_1km') return '> 1 km';
  if (tier === '200m_to_1km') return '200m–1km';
  if (tier === 'lt_200m') return '< 200m';
  return 'Unchecked';
}

function getFloodDotClass(tier: FloodRiskTier): string {
  if (tier === 'low') return 'bg-emerald-500';
  if (tier === 'medium') return 'bg-amber-500';
  if (tier === 'high') return 'bg-red-500';
  return 'bg-slate-300';
}

function getFaultDotClass(tier: FaultProximityTier): string {
  if (tier === 'gt_1km') return 'bg-emerald-500';
  if (tier === '200m_to_1km') return 'bg-amber-500';
  if (tier === 'lt_200m') return 'bg-red-500';
  return 'bg-slate-300';
}

function getTrafficDotClass(mult: number | null): string {
  if (mult === null) return 'bg-slate-300';
  if (mult <= 1.4) return 'bg-emerald-500';
  if (mult <= 1.8) return 'bg-amber-500';
  return 'bg-red-500';
}

function formatFireLabel(tier?: FireRiskTier): string {
  if (tier === 'low') return 'Low';
  if (tier === 'moderate') return 'Moderate';
  if (tier === 'high') return 'High';
  return 'Unchecked';
}

function getFireDotClass(tier?: FireRiskTier): string {
  if (tier === 'low') return 'bg-emerald-500';
  if (tier === 'moderate') return 'bg-amber-500';
  if (tier === 'high') return 'bg-red-500';
  return 'bg-slate-300';
}

function getWalkAnchors(unit: RentalEvaluation) {
  const sig = unit.rawSignals;
  const ov = unit.overrides || {};
  return [
    { label: 'Grocery', ok: ov.hasGrocery15Min ?? sig.hasGrocery15Min },
    { label: '24/7 Store', ok: ov.hasConvenience15Min ?? sig.hasConvenience15Min },
    { label: 'Pharmacy', ok: ov.hasPharmacy15Min ?? sig.hasPharmacy15Min },
    {
      label: 'Hospital',
      ok: Boolean(ov.hasHospital2km ?? sig.hasHospital2km ?? ov.hasUrgentClinic1km ?? sig.hasUrgentClinic1km),
    },
    { label: 'Water', ok: ov.hasWaterStation15Min ?? sig.hasWaterStation15Min ?? sig.hasLaundryWater15Min },
    { label: 'Laundry', ok: ov.hasLaundry15Min ?? sig.hasLaundry15Min ?? sig.hasLaundryWater15Min },
    { label: 'Gym', ok: Boolean(ov.hasGym1km ?? sig.hasGym1km) },
  ];
}

function renderCompactPillarCue(
  key: PillarKey,
  unit: RentalEvaluation,
  scorecard: ReturnType<typeof computeLivableScorecard>
): React.ReactNode {
  const sig = unit.rawSignals;
  const ov = unit.overrides || {};

  if (key === 'S1') {
    return (
      <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-1.5 leading-snug">
        ₱{scorecard.pricePerSqm.toLocaleString()}/sqm · {scorecard.priceRatio}x median
      </div>
    );
  }
  if (key === 'S2') {
    const rush = scorecard.trafficTaxMultiplier;
    const rWalk = ov.sakayRoutesWithinWalk ?? sig.sakayRoutesWithinWalk;
    const rBrgy = ov.sakayRoutesInBarangay ?? sig.sakayRoutesInBarangay;
    return (
      <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 leading-snug">
        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getTrafficDotClass(rush)}`} />
          {rush !== null ? `${rush.toFixed(2)}x rush` : 'No rush data'}
        </span>
        {typeof rWalk === 'number' && typeof rBrgy === 'number' && rBrgy > 0 ? (
          <span className="font-mono tabular-nums">{rWalk}/{rBrgy} routes</span>
        ) : null}
      </div>
    );
  }
  if (key === 'S3') {
    const flood = ov.floodRiskTier ?? sig.floodRiskTier;
    const fault = ov.faultProximityTier ?? sig.faultProximityTier;
    const fire = ov.fireRiskTier ?? sig.fireRiskTier ?? 'unknown';
    return (
      <div className="text-[11px] text-slate-600 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-snug">
        <span className="inline-flex items-center gap-1">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getFloodDotClass(flood)}`} />
          {formatFloodLabel(flood)}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getFaultDotClass(fault)}`} />
          {formatFaultLabel(fault)}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getFireDotClass(fire)}`} />
          Fire: {formatFireLabel(fire)}
        </span>
      </div>
    );
  }
  if (key === 'S4') {
    const anchors = getWalkAnchors(unit);
    const count = anchors.filter((a) => a.ok).length;
    return (
      <div className="text-[11px] text-slate-600 mt-1.5 leading-snug">
        <span className="font-mono font-semibold tabular-nums text-slate-800">{count}/{anchors.length}</span> walkable anchors
      </div>
    );
  }
  if (key === 'S6') {
    const fibers = ov.fiberProviders ?? sig.fiberProviders;
    const indoor = ov.indoorSignalTier ?? sig.indoorSignalTier ?? 'unknown';
    return (
      <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-1.5 leading-snug">
        {fibers.length} Fiber ISP{fibers.length === 1 ? '' : 's'}
        {indoor !== 'unknown' ? ` · ${indoor} 5G` : ''}
      </div>
    );
  }
  const rating = ov.recencyWeightedRating ?? sig.recencyWeightedRating ?? sig.googleRating;
  const reviews = ov.reviewCount ?? sig.reviewCount;
  return (
    <div className="text-[11px] text-slate-600 mt-1.5 inline-flex items-center gap-1 leading-snug">
      <Star className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" aria-hidden="true" />
      <span className="font-mono tabular-nums">
        {rating !== null ? rating.toFixed(1) : '—'} ({reviews})
      </span>
    </div>
  );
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
  const pillarKeys: PillarKey[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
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
              {rows.map(({ unit, scorecard }, idx) => {
                const isWinner = scorecard.livableIndex === maxComposite;
                const colors = getTierColorClasses(scorecard.tier);
                return (
                  <div
                    key={unit.id}
                    className={`p-3.5 flex flex-col justify-between gap-2.5 min-w-0 ${
                      isWinner ? 'bg-teal-50/35' : ''
                    }`}
                  >
                    {/* Decoupled top utility strip so condo name gets 100% column width */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1 -mt-1.5 -mr-1.5">
                        <span
                          className={`text-[11px] font-semibold ${
                            isWinner ? 'text-[#0F766E]' : 'text-slate-400'
                          }`}
                        >
                          {isWinner ? 'Top Pick' : `Option ${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveFromCompare(unit.id)}
                          aria-label={`Remove ${unit.buildingName} from comparison`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 shrink-0 transition-colors"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectUnit(unit)}
                        className="w-full text-left group"
                      >
                        <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] leading-snug">
                          {unit.buildingName}
                        </div>
                        <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                          {unit.barangay}
                        </div>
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
                        {scorecard.availablePillarCount}/6 pillars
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
                    className={`px-4 py-3 flex items-start justify-between gap-2.5 ${
                      isWinner ? 'bg-teal-50/35' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectUnit(unit)}
                      className="text-left min-w-0 flex-1 py-0.5 group"
                    >
                      <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] leading-snug">
                        {unit.buildingName}
                      </div>
                      <div className="text-xs text-slate-500 leading-snug mt-0.5">
                        {unit.barangay} · {scorecard.confidence} ({scorecard.availablePillarCount}/6)
                      </div>
                    </button>

                    <div className="text-right shrink-0 pt-0.5">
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
                      className="min-h-[44px] min-w-[44px] -mt-1 -mr-2 inline-flex items-center justify-center text-slate-400 hover:text-red-600 shrink-0 transition-colors"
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
                    <div className="flex items-start justify-between gap-1.5 mb-1">
                      <span className="text-[11px] font-medium text-slate-500 leading-snug">
                        {unit.buildingName}
                      </span>
                      {isBestRate && (
                        <span className="text-[11px] font-semibold text-[#0F766E] shrink-0">
                          Best
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-mono font-bold tabular-nums text-slate-900">
                      ₱{unit.monthlyRentPhp.toLocaleString()}/mo
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5 leading-snug">
                      {unit.floorAreaSqm} sqm · ₱{scorecard.pricePerSqm.toLocaleString()}/sqm ({scorecard.priceRatio}x)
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
                        <div className="flex items-start justify-between gap-1.5 mb-1">
                          <span className="text-[11px] font-medium text-slate-500 leading-snug">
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
                            {Math.round(p.effectiveWeight * 100)}% wt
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
                        {renderCompactPillarCue(key, unit, scorecard)}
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
                    <div className="text-[11px] font-medium text-slate-500 leading-snug mb-1">
                      {unit.buildingName}
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold tabular-nums text-slate-800 leading-snug">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${getTrafficDotClass(scorecard.trafficTaxMultiplier)}`}
                        aria-hidden="true"
                      />
                      <span>
                        {scorecard.trafficTaxMultiplier !== null
                          ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush to ${cbd.shortName}`
                          : 'Not measured'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Flood, Fault & Fire Profile */}
          <div>
            <div className="px-4 py-2 bg-slate-50/80 text-xs font-semibold text-slate-600">
              Flood, Fault & Fire Profile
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
                const fire = unit.overrides?.fireRiskTier ?? unit.rawSignals.fireRiskTier ?? 'unknown';
                return (
                  <div key={unit.id} className="p-3.5 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 leading-snug mb-1.5">
                      {unit.buildingName}
                    </div>
                    <div className={isTwoUnitPortrait ? 'space-y-1 text-xs text-slate-700' : 'flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700'}>
                      <div className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getFloodDotClass(flood)}`} aria-hidden="true" />
                        <span>Flood: <strong>{formatFloodLabel(flood)}</strong></span>
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getFaultDotClass(fault)}`} aria-hidden="true" />
                        <span>Fault: <strong>{formatFaultLabel(fault)}</strong></span>
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getFireDotClass(fire)}`} aria-hidden="true" />
                        <span>Fire: <strong>{formatFireLabel(fire)}</strong></span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Walkable Essentials */}
          <div>
            <div className="px-4 py-2 bg-slate-50/80 text-xs font-semibold text-slate-600">
              Walkable Daily & Health Anchors
            </div>
            <div
              className={
                isTwoUnitPortrait
                  ? 'grid grid-cols-2 divide-x divide-slate-100'
                  : 'divide-y divide-slate-100'
              }
            >
              {rows.map(({ unit }) => {
                const items = getWalkAnchors(unit);
                return (
                  <div key={unit.id} className="p-3.5 min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 leading-snug mb-1.5">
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
      <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-x-auto scrollbar-subtle">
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
                        <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] transition-colors leading-snug">
                          {unit.buildingName}
                        </div>
                        <div className="text-xs text-slate-500 font-normal leading-snug mt-0.5">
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
                      Confidence: {scorecard.confidence} · {scorecard.availablePillarCount}/6 pillars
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
                        ₱{unit.monthlyRentPhp.toLocaleString()}/mo
                      </span>
                      {isBestRate && (
                        <span className="text-[11px] font-sans font-semibold text-[#0F766E]">
                          Best rate
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {unit.floorAreaSqm} sqm · ₱{scorecard.pricePerSqm.toLocaleString()}/sqm ({scorecard.priceRatio}x median)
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
                    const barPct = p.score !== null ? Math.max(4, Math.min(100, p.score)) : 0;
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
                        {renderCompactPillarCue(key, unit, scorecard)}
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
                    <span className="inline-flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${getTrafficDotClass(scorecard.trafficTaxMultiplier)}`}
                        aria-hidden="true"
                      />
                      <span>
                        {scorecard.trafficTaxMultiplier !== null
                          ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush to ${cbd.shortName}`
                          : 'Not measured'}
                      </span>
                    </span>
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="p-3.5 text-xs font-semibold text-slate-600">Flood, Fault & Fire</td>
              {rows.map(({ unit }) => {
                const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
                const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
                const fire = unit.overrides?.fireRiskTier ?? unit.rawSignals.fireRiskTier ?? 'unknown';
                return (
                  <td key={unit.id} className="p-3.5 border-l border-slate-100 text-xs text-slate-700">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getFloodDotClass(flood)}`} aria-hidden="true" />
                        Flood: <strong>{formatFloodLabel(flood)}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getFaultDotClass(fault)}`} aria-hidden="true" />
                        Fault: <strong>{formatFaultLabel(fault)}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${getFireDotClass(fire)}`} aria-hidden="true" />
                        Fire: <strong>{formatFireLabel(fire)}</strong>
                      </span>
                    </div>
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="p-3.5 text-xs font-semibold text-slate-600">Walkable Anchors</td>
              {rows.map(({ unit }) => {
                const items = getWalkAnchors(unit);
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
