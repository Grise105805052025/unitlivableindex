import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Share2,
} from 'lucide-react';
import {
  type ComputedScorecard,
  type FaultProximityTier,
  type FireRiskTier,
  type FloodRiskTier,
  type PillarKey,
  type RentalEvaluation,
} from '../lib/scoring';
import { getCbdById } from '../lib/benchmarks';
import { getTierColorClasses } from './ScoreGauge';

export interface ComparedRow {
  unit: RentalEvaluation;
  scorecard: ComputedScorecard;
}

interface CompareStoryDeckProps {
  rows: ComparedRow[];
  personaLabel: string;
  isActive?: boolean;
  onSelectUnit: (unit: RentalEvaluation) => void;
  onShareComparison: () => void;
}

function getScoreBarFill(score: number | null): string {
  if (score === null) return 'fill-slate-300';
  if (score >= 80) return 'fill-[#0F766E]';
  if (score >= 65) return 'fill-amber-500';
  if (score >= 50) return 'fill-orange-500';
  return 'fill-red-600';
}

function formatWinnerHeadline(
  winners: ComparedRow[],
  verbPhrase: string,
  tiePhrase: string
): string {
  if (winners.length === 0) return tiePhrase;
  if (winners.length === 1) {
    return `${winners[0].unit.buildingName} ${verbPhrase}`;
  }
  return tiePhrase;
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

interface StorySlide {
  id: string;
  kicker: string;
  headline: string;
  subtitle: string;
  renderBody: () => React.ReactNode;
}

export const CompareStoryDeck: React.FC<CompareStoryDeckProps> = ({
  rows,
  personaLabel,
  isActive = true,
  onSelectUnit,
  onShareComparison,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const slides: StorySlide[] = useMemo(() => {
    const maxComposite = Math.max(...rows.map((r) => r.scorecard.livableIndex));
    const compositeWinners = rows.filter((r) => r.scorecard.livableIndex === maxComposite);
    const rankedOverall = [...rows].sort(
      (a, b) => b.scorecard.livableIndex - a.scorecard.livableIndex
    );
    const overallMargin =
      rankedOverall.length >= 2
        ? rankedOverall[0].scorecard.livableIndex - rankedOverall[1].scorecard.livableIndex
        : 0;

    const lowestPhpPerSqm = Math.min(...rows.map((r) => r.scorecard.pricePerSqm));
    const maxPhpPerSqm = Math.max(...rows.map((r) => r.scorecard.pricePerSqm));
    const rateWinners = rows.filter((r) => r.scorecard.pricePerSqm === lowestPhpPerSqm);

    const buildPillarSlide = (
      key: PillarKey,
      kicker: string,
      verbPhrase: string,
      tiePhrase: string,
      extraDetail?: (row: ComparedRow) => React.ReactNode
    ): StorySlide => {
      const validScores = rows
        .map((r) => r.scorecard.pillars[key].score)
        .filter((s): s is number => s !== null);
      const best = validScores.length > 0 ? Math.max(...validScores) : -1;
      const winners =
        best >= 0 ? rows.filter((r) => r.scorecard.pillars[key].score === best) : [];
      const sorted = [...rows].sort(
        (a, b) => (b.scorecard.pillars[key].score ?? -1) - (a.scorecard.pillars[key].score ?? -1)
      );

      return {
        id: key,
        kicker,
        headline:
          validScores.length === 0
            ? `No live ${rows[0].scorecard.pillars[key].shortTitle.toLowerCase()} data yet`
            : formatWinnerHeadline(winners, verbPhrase, tiePhrase),
        subtitle:
          best >= 0
            ? `Top score: ${best}/100 · Weighting reflects your ${personaLabel} persona.`
            : 'Open any unit to run live checks or add ocular overrides.',
        renderBody: () => (
          <div className="divide-y divide-slate-100">
            {sorted.map((row) => {
              const { unit, scorecard } = row;
              const p = scorecard.pillars[key];
              const isLeader = p.score !== null && p.score === best && best >= 0;
              const barPct = p.score !== null ? Math.max(4, Math.min(100, p.score)) : 0;
              return (
                <div
                  key={unit.id}
                  className={`py-3.5 first:pt-1 last:pb-1 px-3 -mx-3 rounded-xl ${
                    isLeader ? 'bg-teal-50/50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectUnit(unit)}
                      className="text-left min-w-0 group"
                    >
                      <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] leading-snug">
                        {unit.buildingName}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        {unit.barangay}
                        {p.status === 'overridden' ? ' · Field-verified' : ''}
                      </div>
                    </button>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-mono font-bold tabular-nums text-slate-900 leading-tight">
                        {p.score !== null ? `${p.score}` : '—'}
                        {p.score !== null && (
                          <span className="text-xs font-normal text-slate-400">/100</span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {isLeader && (
                          <span className="font-sans font-semibold text-[#0F766E]">Leader · </span>
                        )}
                        wt {Math.round(p.effectiveWeight * 100)}%
                      </div>
                    </div>
                  </div>

                  <svg
                    className="h-2 w-full block rounded-full overflow-hidden mt-2"
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <rect x="0" y="0" width="100" height="8" rx="4" className="fill-slate-100" />
                    <rect
                      x="0"
                      y="0"
                      width={barPct}
                      height="8"
                      rx="4"
                      className={getScoreBarFill(p.score)}
                    />
                  </svg>

                  <p className="text-xs text-slate-600 mt-1.5 leading-snug">{p.formulaNote}</p>
                  {extraDetail ? extraDetail(row) : null}
                </div>
              );
            })}
          </div>
        ),
      };
    };

    const overallSlide: StorySlide = {
      id: 'overall',
      kicker: 'Overall Verdict',
      headline: formatWinnerHeadline(
        compositeWinners,
        'takes the Top Pick',
        'Dead heat at the top'
      ),
      subtitle:
        compositeWinners.length === 1 && overallMargin > 0
          ? `Ahead by +${overallMargin} pts under your ${personaLabel} persona.`
          : `Scored side by side under your ${personaLabel} persona.`,
      renderBody: () => (
        <div className="space-y-4">
          {/* Spotlight Leader Callout */}
          <div className="rounded-2xl bg-slate-900 text-white p-4 sm:p-5">
            <div className="text-xs text-teal-300 font-semibold">
              {compositeWinners.length > 1 ? 'Tied Top Picks' : 'Top Pick'} · {personaLabel}
            </div>
            <div className="mt-1 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg sm:text-xl font-bold leading-snug text-balance">
                  {compositeWinners.map((w) => w.unit.buildingName).join(' & ')}
                </div>
                <div className="text-xs text-slate-300 leading-snug mt-0.5">
                  {compositeWinners[0].unit.barangay} · Confidence: {compositeWinners[0].scorecard.confidence}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-4xl font-mono font-extrabold tabular-nums leading-none text-white">
                  {maxComposite}
                </div>
                <div className="text-[11px] text-teal-300 font-semibold mt-1">
                  {compositeWinners[0].scorecard.tier} / 100
                </div>
              </div>
            </div>
          </div>

          {/* All Units Ranked */}
          <div className="divide-y divide-slate-100">
            {rankedOverall.map(({ unit, scorecard }, idx) => {
              const colors = getTierColorClasses(scorecard.tier);
              const isWinner = scorecard.livableIndex === maxComposite;
              const barPct = Math.max(4, Math.min(100, scorecard.livableIndex));
              return (
                <div key={unit.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectUnit(unit)}
                      className="text-left min-w-0 group flex-1"
                    >
                      <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] leading-snug">
                        {idx + 1}. {unit.buildingName}
                      </div>
                      <div className="text-xs text-slate-500 leading-snug mt-0.5">
                        ₱{unit.monthlyRentPhp.toLocaleString()}/mo · {unit.floorAreaSqm} sqm · {scorecard.availablePillarCount}/6 pillars
                      </div>
                    </button>
                    <div className="text-right shrink-0">
                      <span className="text-lg font-mono font-bold tabular-nums text-slate-900">
                        {scorecard.livableIndex}
                      </span>
                      <span className={`ml-1.5 text-xs font-semibold ${colors.text}`}>
                        {scorecard.tier}
                      </span>
                      {isWinner && (
                        <div className="text-[11px] font-semibold text-[#0F766E]">Top Pick</div>
                      )}
                    </div>
                  </div>
                  <svg
                    className="h-1.5 w-full block rounded-full overflow-hidden mt-2"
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
                      className={getScoreBarFill(scorecard.livableIndex)}
                    />
                  </svg>
                </div>
              );
            })}
          </div>
        </div>
      ),
    };

    const rentSlide: StorySlide = {
      id: 'rent',
      kicker: 'Rent & Price per Sqm',
      headline: formatWinnerHeadline(
        rateWinners,
        'offers the sharpest PHP/sqm',
        'Equal PHP/sqm value across units'
      ),
      subtitle:
        maxPhpPerSqm > lowestPhpPerSqm
          ? `Saves PHP ${(maxPhpPerSqm - lowestPhpPerSqm).toLocaleString()}/sqm vs the priciest option.`
          : 'Compare monthly rent, usable floor area, and neighborhood median ratios.',
      renderBody: () => {
        const sortedByRate = [...rows].sort(
          (a, b) => a.scorecard.pricePerSqm - b.scorecard.pricePerSqm
        );
        return (
          <div className="divide-y divide-slate-100">
            {sortedByRate.map(({ unit, scorecard }) => {
              const isBestRate = scorecard.pricePerSqm === lowestPhpPerSqm;
              const widthPct =
                maxPhpPerSqm > 0
                  ? Math.max(12, Math.round((scorecard.pricePerSqm / maxPhpPerSqm) * 100))
                  : 50;
              return (
                <div
                  key={unit.id}
                  className={`py-3.5 first:pt-1 last:pb-1 px-3 -mx-3 rounded-xl ${
                    isBestRate ? 'bg-teal-50/50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 leading-snug">
                        {unit.buildingName}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                        ₱{unit.monthlyRentPhp.toLocaleString()}/mo · {unit.floorAreaSqm} sqm
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className="text-base font-bold text-slate-900">
                        PHP {scorecard.pricePerSqm.toLocaleString()}
                        <span className="text-xs font-normal text-slate-500">/sqm</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {isBestRate && (
                          <span className="font-sans font-semibold text-[#0F766E]">
                            Best rate ·{' '}
                          </span>
                        )}
                        {scorecard.priceRatio}x median
                      </div>
                    </div>
                  </div>
                  <svg
                    className="h-2 w-full block rounded-full overflow-hidden mt-2"
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <rect x="0" y="0" width="100" height="8" rx="4" className="fill-slate-100" />
                    <rect
                      x="0"
                      y="0"
                      width={widthPct}
                      height="8"
                      rx="4"
                      className={isBestRate ? 'fill-[#0F766E]' : 'fill-slate-400'}
                    />
                  </svg>
                </div>
              );
            })}
          </div>
        );
      },
    };

    const s1Slide = buildPillarSlide(
      'S1',
      'Pillar S1 · Value for Money',
      'leads on Value for Money',
      'Tied on Value for Money'
    );

    const s2Slide = buildPillarSlide(
      'S2',
      'Pillar S2 · Mobility & Traffic Tax',
      'wins the daily commute',
      'Tied on Mobility & Commute',
      ({ unit, scorecard }) => {
        const cbd = getCbdById(unit.targetCbdId);
        const rWalk = unit.overrides?.sakayRoutesWithinWalk ?? unit.rawSignals.sakayRoutesWithinWalk;
        const rBrgy = unit.overrides?.sakayRoutesInBarangay ?? unit.rawSignals.sakayRoutesInBarangay;
        return (
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
            {scorecard.trafficTaxMultiplier !== null
              ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush multiplier to ${cbd.shortName}`
              : 'Traffic Tax not measured'}
            {typeof rWalk === 'number' && typeof rBrgy === 'number' && rBrgy > 0
              ? ` · ${rWalk}/${rBrgy} Sakay.ph routes`
              : ''}
          </div>
        );
      }
    );

    const s3Slide = buildPillarSlide(
      'S3',
      'Pillar S3 · Hazards & Resilience',
      'has the safest hazard profile',
      'Tied on Hazards & Resilience',
      ({ unit }) => {
        const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
        const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
        const fire = unit.overrides?.fireRiskTier ?? unit.rawSignals.fireRiskTier ?? 'unknown';
        return (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${getFloodDotClass(flood)}`} aria-hidden="true" />
              Flood: <strong className="text-slate-800">{formatFloodLabel(flood)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${getFaultDotClass(fault)}`} aria-hidden="true" />
              Fault: <strong className="text-slate-800">{formatFaultLabel(fault)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full shrink-0 ${getFireDotClass(fire)}`} aria-hidden="true" />
              Fire: <strong className="text-slate-800">{formatFireLabel(fire)}</strong>
            </span>
          </div>
        );
      }
    );

    const s4Slide = buildPillarSlide(
      'S4',
      'Pillar S4 · Walk & Daily Amenities',
      'is the most walkable',
      'Tied on Daily Walkability',
      ({ unit }) => {
        const anchors = [
          {
            label: 'Grocery',
            ok: unit.overrides?.hasGrocery15Min ?? unit.rawSignals.hasGrocery15Min,
          },
          {
            label: '24/7 Store',
            ok: unit.overrides?.hasConvenience15Min ?? unit.rawSignals.hasConvenience15Min,
          },
          {
            label: 'Pharmacy',
            ok: unit.overrides?.hasPharmacy15Min ?? unit.rawSignals.hasPharmacy15Min,
          },
          {
            label: 'Hospital',
            ok: Boolean(
              unit.overrides?.hasHospital2km ??
                unit.rawSignals.hasHospital2km ??
                unit.overrides?.hasUrgentClinic1km ??
                unit.rawSignals.hasUrgentClinic1km
            ),
          },
          {
            label: 'Water',
            ok:
              unit.overrides?.hasWaterStation15Min ??
              unit.rawSignals.hasWaterStation15Min ??
              unit.rawSignals.hasLaundryWater15Min,
          },
          {
            label: 'Laundry',
            ok:
              unit.overrides?.hasLaundry15Min ??
              unit.rawSignals.hasLaundry15Min ??
              unit.rawSignals.hasLaundryWater15Min,
          },
          {
            label: 'Gym',
            ok: Boolean(unit.overrides?.hasGym1km ?? unit.rawSignals.hasGym1km),
          },
        ];
        return (
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
            {anchors.map((a) => (
              <span
                key={a.label}
                className={`inline-flex items-center gap-1 ${
                  a.ok ? 'text-emerald-700 font-medium' : 'text-slate-400'
                }`}
              >
                {a.ok ? (
                  <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                {a.label}
              </span>
            ))}
          </div>
        );
      }
    );

    const s5Slide = buildPillarSlide(
      'S5',
      'Pillar S5 · Building Sentiment',
      'leads on resident sentiment',
      'Tied on Building Sentiment'
    );

    const s6Slide = buildPillarSlide(
      'S6',
      'Pillar S6 · Digital Connectivity',
      'has the strongest Fiber & signal',
      'Tied on Digital Connectivity',
      ({ unit }) => {
        const fibers = unit.overrides?.fiberProviders ?? unit.rawSignals.fiberProviders;
        const indoor = unit.overrides?.indoorSignalTier ?? unit.rawSignals.indoorSignalTier ?? 'unknown';
        return (
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
            {fibers.length > 0 ? fibers.join(' · ') : 'No confirmed Fiber ISPs'}
            {indoor !== 'unknown' ? ` · ${indoor} indoor 5G` : ''}
          </div>
        );
      }
    );

    const wrapUpSlide: StorySlide = {
      id: 'wrapup',
      kicker: 'Wrap-Up & Next Step',
      headline:
        compositeWinners.length === 1
          ? `Ready to inspect ${compositeWinners[0].unit.buildingName}?`
          : 'Ready to inspect your shortlist?',
      subtitle:
        'Open any condo to audit its evidence, log ocular field overrides, or share this comparison.',
      renderBody: () => (
        <div className="space-y-3">
          <div className="divide-y divide-slate-100">
            {rankedOverall.map(({ unit, scorecard }) => {
              const isWinner = scorecard.livableIndex === maxComposite;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => onSelectUnit(unit)}
                  className="w-full min-h-[56px] py-3 flex items-center justify-between gap-3 text-left group hover:bg-slate-50 px-3 -mx-3 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 group-hover:text-[#0F766E] leading-snug">
                      {unit.buildingName}
                    </div>
                    <div className="text-xs text-slate-500 leading-snug mt-0.5">
                      {scorecard.livableIndex}/100 ({scorecard.tier})
                      {isWinner ? ' · Top Pick' : ''} · Tap to open full audit
                    </div>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 text-slate-400 group-hover:text-[#0F766E] shrink-0"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onShareComparison}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] whitespace-nowrap transition-colors"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Share This Comparison</span>
          </button>
        </div>
      ),
    };

    return [
      overallSlide,
      rentSlide,
      s1Slide,
      s2Slide,
      s3Slide,
      s4Slide,
      s5Slide,
      s6Slide,
      wrapUpSlide,
    ];
  }, [rows, personaLabel, onSelectUnit, onShareComparison]);

  const scrollToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(slides.length - 1, index));
      setActiveIndex(clamped);
      const container = scrollerRef.current;
      if (!container) return;
      const slideWidth = container.clientWidth;
      container.scrollTo({
        left: clamped * slideWidth,
        behavior: 'smooth',
      });
    },
    [slides.length]
  );

  // Sync active slide when user swipes horizontally
  const handleScroll = useCallback(() => {
    const container = scrollerRef.current;
    if (!container || container.clientWidth === 0) return;
    const nextIndex = Math.round(container.scrollLeft / container.clientWidth);
    if (nextIndex !== activeIndex && nextIndex >= 0 && nextIndex < slides.length) {
      setActiveIndex(nextIndex);
    }
  }, [activeIndex, slides.length]);

  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  // Re-sync horizontal scroll position only when a kept-alive Compare tab becomes visible again
  useEffect(() => {
    if (!isActive) return;
    const raf = window.requestAnimationFrame(() => {
      const container = scrollerRef.current;
      if (!container || container.clientWidth === 0) return;
      container.scrollTo({
        left: activeIndexRef.current * container.clientWidth,
        behavior: 'auto',
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isActive]);

  // Support left/right keyboard navigation on desktop only when Compare tab is active
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        scrollToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        scrollToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, activeIndex, scrollToSlide]);

  const currentSlide = slides[activeIndex] || slides[0];

  return (
    <div className="space-y-3 max-w-2xl mx-auto">
      {/* Spotify-Wrapped-style Segmented Story Progress Bars */}
      <div
        role="tablist"
        aria-label="Comparison category slides"
        className="grid grid-cols-9 gap-1.5"
      >
        {slides.map((slide, idx) => {
          const isCurrent = idx === activeIndex;
          const isVisited = idx < activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-label={`Jump to ${slide.kicker}`}
              onClick={() => scrollToSlide(idx)}
              className="py-2 -my-1.5 flex items-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded"
            >
              <span
                className={`block h-1.5 w-full rounded-full transition-colors ${
                  isCurrent
                    ? 'bg-[#0F766E]'
                    : isVisited
                    ? 'bg-teal-300'
                    : 'bg-slate-200 group-hover:bg-slate-300'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Category Progress Readout + Previous/Next Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-slate-500 font-medium leading-snug">
          <span className="font-mono font-bold tabular-nums text-slate-900">
            {String(activeIndex + 1).padStart(2, '0')}
          </span>
          <span className="font-mono tabular-nums text-slate-400">
            /{String(slides.length).padStart(2, '0')}
          </span>
          <span className="mx-1.5 text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-slate-700 font-semibold">{currentSlide.kicker}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollToSlide(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous category"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollToSlide(activeIndex + 1)}
            disabled={activeIndex === slides.length - 1}
            aria-label="Next category"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Horizontal Scroll-Snap Card Deck */}
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth rounded-3xl no-scrollbar"
      >
        {slides.map((slide, idx) => (
          <article
            key={slide.id}
            aria-label={slide.kicker}
            className="w-full shrink-0 snap-center snap-always"
          >
            <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 min-h-[420px] flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <header className="space-y-1.5 border-b border-slate-100 pb-4">
                  <div className="text-xs font-semibold text-[#0F766E]">
                    {String(idx + 1).padStart(2, '0')} of {String(slides.length).padStart(2, '0')} · {slide.kicker}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-snug text-balance">
                    {slide.headline}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    {slide.subtitle}
                  </p>
                </header>

                <div>{slide.renderBody()}</div>
              </div>

              <footer className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  {idx < slides.length - 1
                    ? `Swipe left for ${slides[idx + 1].kicker}`
                    : 'End of comparison recap'}
                </span>
                {idx < slides.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => scrollToSlide(idx + 1)}
                    className="min-h-[44px] -my-2 inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:text-[#115E59] whitespace-nowrap"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => scrollToSlide(0)}
                    className="min-h-[44px] -my-2 inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
                  >
                    <span>Replay</span>
                  </button>
                )}
              </footer>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
