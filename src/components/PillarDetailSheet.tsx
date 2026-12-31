import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ExternalLink, Globe, Loader2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type {
  AffordabilityTier,
  Citation,
  CitationCategory,
  ComputedScorecard,
  FaultProximityTier,
  FieldOverrides,
  FireRiskTier,
  FloodRiskTier,
  IndoorSignalTier,
  PillarKey,
  PillarScoreResult,
  RentalEvaluation,
} from '../lib/scoring';
import { isSafeHttpUrl } from '../lib/listings';
import { getScoreTier } from '../lib/scoring';
import { getTierColorClasses } from './ScoreGauge';

interface PillarDetailSheetProps {
  pillarKey: PillarKey;
  evaluation: RentalEvaluation;
  scorecard: ComputedScorecard;
  onUpdateOverrides: (next: FieldOverrides) => void;
  onUpdateUnitFields: (
    patch: Partial<Pick<RentalEvaluation, 'monthlyRentPhp' | 'floorAreaSqm' | 'areaMedianPricePerSqm'>>
  ) => void;
  onDeepWebVerify?: () => void;
  isVerifying?: boolean;
  onClose: () => void;
}

type ImpactTone = 'positive' | 'caution' | 'negative' | 'neutral';

interface ImpactToken {
  label: string;
  tone: ImpactTone;
}

const FIBER_OPTIONS = ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber', 'Sky Fiber'];

const IMPACT_TONE_CLASSES: Record<ImpactTone, string> = {
  positive: 'bg-emerald-50 text-emerald-800',
  caution: 'bg-amber-50 text-amber-800',
  negative: 'bg-rose-50 text-rose-700',
  neutral: 'bg-slate-100 text-slate-600',
};

const CITATION_BADGE_META: Record<
  CitationCategory,
  { label: string; className: string }
> = {
  fire: { label: 'Fire', className: 'bg-rose-50 text-rose-700' },
  flood: { label: 'Flood', className: 'bg-sky-50 text-sky-700' },
  utility: { label: 'Utility', className: 'bg-amber-50 text-amber-800' },
  works: { label: 'Works', className: 'bg-slate-100 text-slate-700' },
  building: { label: 'Building', className: 'bg-teal-50 text-[#0F766E]' },
  record: { label: 'Record', className: 'bg-slate-100 text-slate-600' },
};

function parseCitationForDisplay(c: Citation): {
  category: CitationCategory | null;
  headline: string;
  metaLine: string | null;
} {
  let category: CitationCategory | null = c.category ?? null;
  let source = (c.source || '').trim();
  let publishedDate = (c.publishedDate || '').trim();
  let headline = (c.title || '').trim();

  // Backward-compatible parser for legacy "[Category · Source] Headline - Source" titles
  if (!category) {
    const legacyTag = headline.match(/^\[([^\]·]+?)(?:\s*·\s*([^\]]+))?\]\s*(.+)$/);
    if (legacyTag) {
      const [, rawCat, rawSrc, rest] = legacyTag;
      const catLower = rawCat.trim().toLowerCase();
      if (catLower.startsWith('fire') || catLower.startsWith('txtfire')) {
        category = 'fire';
        if (catLower.startsWith('txtfire') && !source) {
          source = 'TXTFIRE Archive';
          const dateMatch = rawCat.match(/(\d{4}-\d{2}-\d{2})/);
          if (dateMatch && !publishedDate) publishedDate = dateMatch[1];
        }
      } else if (catLower.startsWith('flood')) {
        category = 'flood';
      } else if (catLower.startsWith('utility')) {
        category = 'utility';
      } else if (catLower.startsWith('works')) {
        category = 'works';
      } else if (catLower.startsWith('building')) {
        category = 'building';
      }
      if (rawSrc && !source) {
        source = rawSrc.trim().replace(/^\(([A-Za-z0-9&.\-\s]{2,12})\)\s*/, '$1 ');
      }
      headline = rest.trim();
    }
  }

  // Strip duplicate trailing " - Publisher" if it matches source
  if (source) {
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    headline = headline.replace(new RegExp(`\\s*(?:-|–|—|\\|)\\s*${escaped}\\s*$`, 'i'), '').trim();
  }

  const metaParts = [source, publishedDate].filter(Boolean);
  return {
    category,
    headline: headline || c.title,
    metaLine: metaParts.length > 0 ? metaParts.join(' · ') : null,
  };
}

const GAUGE_BAR_CLASSES: Record<ImpactTone, string> = {
  neutral: 'bg-slate-300',
  positive: 'bg-emerald-500',
  caution: 'bg-amber-400',
  negative: 'bg-rose-400',
};

const GAUGE_THUMB_BORDER_CLASSES: Record<ImpactTone, string> = {
  neutral: 'border-slate-500',
  positive: 'border-emerald-600',
  caution: 'border-amber-500',
  negative: 'border-rose-500',
};

interface SteppedTierOption<T extends string | number | null> {
  id: T;
  label: string;
  sublabel?: string;
  tone: ImpactTone;
}

function SteppedTierBar<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<SteppedTierOption<T>>;
  value: T;
  onChange: (next: T) => void;
}) {
  const colsClass = options.length === 3 ? 'grid-cols-3' : 'grid-cols-4';
  return (
    <div role="radiogroup" aria-label={label} className={`grid ${colsClass} gap-1.5 pt-0.5`}>
      {options.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={String(item.id)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(item.id)}
            className="group flex flex-col items-center py-1 min-h-[48px] focus:outline-none cursor-pointer"
          >
            <div className="relative w-full h-5 flex items-center">
              <div
                className={`w-full h-2 rounded-full transition-opacity ${GAUGE_BAR_CLASSES[item.tone]} ${
                  active ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                }`}
              />
              {active && (
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full bg-white border-[3px] shadow-xs transition-transform group-focus-visible:ring-2 group-focus-visible:ring-offset-2 group-focus-visible:ring-[#0F766E] ${GAUGE_THUMB_BORDER_CLASSES[item.tone]}`}
                />
              )}
            </div>
            <span
              className={`mt-1.5 text-xs leading-tight text-center transition-colors ${
                active
                  ? 'font-bold text-slate-900'
                  : 'font-medium text-slate-500 group-hover:text-slate-800'
              }`}
            >
              {item.label}
            </span>
            {item.sublabel && (
              <span
                className={`text-[10px] font-mono tabular-nums leading-tight mt-0.5 ${
                  active ? 'text-slate-700 font-semibold' : 'text-slate-400'
                }`}
              >
                {item.sublabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function hasOverridesForPillar(pillarKey: PillarKey, ov: FieldOverrides): boolean {
  if (ov.excludePillars?.[pillarKey]) return true;
  if (pillarKey === 'S2') {
    return (
      ov.nearestTransitDistanceKm !== undefined ||
      ov.transitLinesWithin1km !== undefined ||
      ov.sakayRoutesWithinWalk !== undefined ||
      ov.sakayRoutesInBarangay !== undefined ||
      ov.sakayModesWithinWalk !== undefined ||
      ov.peakCommuteMinutes !== undefined ||
      ov.offPeakCommuteMinutes !== undefined
    );
  }
  if (pillarKey === 'S3') {
    return (
      ov.floodRiskTier !== undefined ||
      ov.faultProximityTier !== undefined ||
      ov.fireRiskTier !== undefined ||
      ov.fireSprinklerVerified !== undefined ||
      ov.narrowAlleyFireAccess !== undefined ||
      ov.utilityOutageClusters !== undefined ||
      ov.open247Within500m !== undefined
    );
  }
  if (pillarKey === 'S4') {
    return (
      ov.hasGrocery15Min !== undefined ||
      ov.hasPharmacy15Min !== undefined ||
      ov.hasConvenience15Min !== undefined ||
      ov.hasWaterStation15Min !== undefined ||
      ov.hasLaundry15Min !== undefined ||
      ov.hasLaundryWater15Min !== undefined ||
      ov.hasHospital2km !== undefined ||
      ov.hasUrgentClinic1km !== undefined ||
      ov.hasGym1km !== undefined ||
      ov.groceryAffordabilityTier !== undefined ||
      ov.deliveryHubsWithin2km !== undefined ||
      ov.hasParkWithin1km !== undefined ||
      ov.distanceToHighwayOrMrtMeters !== undefined
    );
  }
  if (pillarKey === 'S5') {
    return (
      ov.recencyWeightedRating !== undefined ||
      ov.reviewCount !== undefined ||
      ov.redFlagReviewPct !== undefined
    );
  }
  if (pillarKey === 'S6') {
    return ov.fiberProviders !== undefined || ov.indoorSignalTier !== undefined;
  }
  return false;
}

function buildImpactTokens(
  pillarKey: PillarKey,
  pillar: PillarScoreResult,
  isIncluded: boolean,
  activeFibers: string[],
  indoorSignalTier: IndoorSignalTier
): ImpactToken[] {
  if (!isIncluded) {
    return [{ label: 'Skipped · Weight shared by remaining pillars', tone: 'caution' }];
  }

  const d = pillar.details;
  const tokens: ImpactToken[] = [];

  if (pillarKey === 'S1') {
    const pricePerSqm = typeof d.pricePerSqm === 'number' ? d.pricePerSqm : 0;
    const ratio = typeof d.ratio === 'number' ? d.ratio : 1;
    if (pricePerSqm > 0) {
      tokens.push({ label: `₱${pricePerSqm.toLocaleString()}/sqm`, tone: 'neutral' });
      const pctDiff = Math.round((ratio - 1) * 100);
      if (pctDiff <= -5) {
        tokens.push({ label: `${Math.abs(pctDiff)}% below area median`, tone: 'positive' });
      } else if (pctDiff >= 5) {
        tokens.push({
          label: `${pctDiff}% above area median`,
          tone: pctDiff >= 15 ? 'negative' : 'caution',
        });
      } else {
        tokens.push({ label: 'Near area median', tone: 'neutral' });
      }
    }
    return tokens;
  }

  if (pillarKey === 'S2') {
    const dist = typeof d.transitDistKm === 'number' ? d.transitDistKm : null;
    const routesWalk = typeof d.routesWalk === 'number' ? d.routesWalk : null;
    const routesBrgy = typeof d.routesBrgy === 'number' ? d.routesBrgy : null;
    const taxK = typeof d.trafficTaxK === 'number' ? d.trafficTaxK : null;

    if (dist !== null) {
      tokens.push({
        label: dist < 1 ? `Transit ${Math.round(dist * 1000)}m` : `Transit ${dist.toFixed(1)} km`,
        tone: dist <= 0.5 ? 'positive' : dist <= 1.0 ? 'neutral' : 'caution',
      });
    }
    if (routesWalk !== null && routesBrgy !== null) {
      tokens.push({
        label: `${routesWalk}/${routesBrgy} local routes`,
        tone: routesWalk >= 8 ? 'positive' : routesWalk >= 3 ? 'neutral' : 'caution',
      });
    }
    if (taxK !== null) {
      tokens.push({
        label: `Rush hour ${taxK.toFixed(1)}×`,
        tone: taxK >= 2.0 ? 'negative' : taxK >= 1.5 ? 'caution' : 'positive',
      });
    }
    return tokens;
  }

  if (pillarKey === 'S3') {
    const floodPenalty = typeof d.floodPenalty === 'number' ? d.floodPenalty : 0;
    const faultPenalty = typeof d.faultPenalty === 'number' ? d.faultPenalty : 0;
    const firePenalty = typeof d.firePenalty === 'number' ? d.firePenalty : 0;
    const sprinklerMitigation =
      typeof d.fireSprinklerMitigation === 'number' ? d.fireSprinklerMitigation : 0;
    const narrowAlleyPenalty =
      typeof d.narrowAlleyPenalty === 'number' ? d.narrowAlleyPenalty : 0;
    const outagePenalty = typeof d.outagePenalty === 'number' ? d.outagePenalty : 0;
    const nightBonus = typeof d.nightBonus === 'number' ? d.nightBonus : 0;

    if (floodPenalty > 0) {
      tokens.push({
        label: `Flood -${floodPenalty}`,
        tone: floodPenalty >= 50 ? 'negative' : 'caution',
      });
    }
    if (faultPenalty > 0) {
      tokens.push({
        label: `Fault -${faultPenalty}`,
        tone: faultPenalty >= 30 ? 'negative' : 'caution',
      });
    }
    if (firePenalty > 0) {
      tokens.push({
        label: `Fire -${firePenalty}`,
        tone: firePenalty >= 25 ? 'negative' : 'caution',
      });
    }
    if (narrowAlleyPenalty > 0) {
      tokens.push({ label: `Narrow alley -${narrowAlleyPenalty}`, tone: 'negative' });
    }
    if (outagePenalty > 0) {
      tokens.push({ label: `Outages -${outagePenalty}`, tone: 'caution' });
    }
    if (sprinklerMitigation > 0) {
      tokens.push({ label: `Sprinklers +${sprinklerMitigation}`, tone: 'positive' });
    }
    if (nightBonus > 0) {
      tokens.push({ label: `24/7 area +${nightBonus}`, tone: 'positive' });
    }
    if (tokens.length === 0 && pillar.score !== null) {
      tokens.push({ label: 'No active hazard penalties', tone: 'positive' });
    }
    return tokens;
  }

  if (pillarKey === 'S4') {
    const anchorFlags = [
      Boolean(d.hasGrocery),
      Boolean(d.hasConvenience),
      Boolean(d.hasPharmacy),
      Boolean(d.hasHospital) || Boolean(d.hasUrgentClinic),
      Boolean(d.hasWater),
      Boolean(d.hasLaundry),
      Boolean(d.hasGym),
    ];
    const anchorCount = anchorFlags.filter(Boolean).length;
    const affordPts = typeof d.affordPts === 'number' ? d.affordPts : 9;
    const deliveryPts = typeof d.deliveryPts === 'number' ? d.deliveryPts : 0;
    const greenNoisePts = typeof d.greenNoisePts === 'number' ? d.greenNoisePts : 0;

    tokens.push({
      label: `${anchorCount}/7 daily anchors`,
      tone: anchorCount >= 5 ? 'positive' : anchorCount >= 3 ? 'caution' : 'negative',
    });
    tokens.push({
      label:
        affordPts >= 14 ? 'Budget errands' : affordPts >= 9 ? 'Mid-range errands' : 'Boutique area',
      tone: affordPts >= 14 ? 'positive' : 'neutral',
    });
    if (deliveryPts > 0) {
      tokens.push({ label: `Delivery +${deliveryPts}`, tone: 'positive' });
    }
    if (greenNoisePts > 0) {
      tokens.push({ label: `Park / Quiet +${greenNoisePts}`, tone: 'positive' });
    }
    return tokens;
  }

  if (pillarKey === 'S5') {
    const rating = typeof d.weightedRating === 'number' ? d.weightedRating : null;
    const count = typeof d.reviewCount === 'number' ? d.reviewCount : 0;
    const kPenalty = typeof d.kPenalty === 'number' ? d.kPenalty : 0;

    if (rating !== null && count > 0) {
      tokens.push({
        label: `${rating.toFixed(1)}★ (${count} reviews)`,
        tone: rating >= 4.2 ? 'positive' : rating >= 3.5 ? 'caution' : 'negative',
      });
      if (kPenalty > 0) {
        tokens.push({
          label: `Red flags -${kPenalty}`,
          tone: kPenalty >= 20 ? 'negative' : 'caution',
        });
      } else {
        tokens.push({ label: 'Low red flags', tone: 'positive' });
      }
    }
    return tokens;
  }

  if (pillarKey === 'S6') {
    const count = activeFibers.length;
    tokens.push({
      label: count === 1 ? '1 Fiber ISP' : `${count} Fiber ISPs`,
      tone: count >= 2 ? 'positive' : count === 1 ? 'caution' : 'negative',
    });
    if (indoorSignalTier === 'strong') {
      tokens.push({ label: '5G Strong', tone: 'positive' });
    } else if (indoorSignalTier === 'moderate') {
      tokens.push({ label: '5G Moderate', tone: 'caution' });
    } else if (indoorSignalTier === 'weak') {
      tokens.push({ label: '5G Weak', tone: 'negative' });
    } else {
      tokens.push({ label: '5G unchecked', tone: 'neutral' });
    }
    return tokens;
  }

  return tokens;
}

export const PillarDetailSheet: React.FC<PillarDetailSheetProps> = ({
  pillarKey,
  evaluation,
  scorecard,
  onUpdateOverrides,
  onUpdateUnitFields,
  onDeepWebVerify,
  isVerifying = false,
  onClose,
}) => {
  const pillar: PillarScoreResult = scorecard.pillars[pillarKey];
  const sig = evaluation.rawSignals;
  const ov = evaluation.overrides || {};
  const isExcluded = Boolean(ov.excludePillars?.[pillarKey]);
  const isIncluded = !isExcluded;
  const tier = getScoreTier(pillar.score);
  const colors = getTierColorClasses(tier);

  const [showFormula, setShowFormula] = useState(false);
  const [showTopFade, setShowTopFade] = useState(false);
  const [showBottomFade, setShowBottomFade] = useState(false);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  // Lock background page scroll so only the modal's single scrollbar is visible
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  // Track whether scrollable content extends above or below the viewport edges
  useEffect(() => {
    const el = scrollBodyRef.current;
    if (!el) return;

    const updateFade = () => {
      const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
      setShowTopFade(el.scrollTop > 4);
      setShowBottomFade(remaining > 8);
    };

    updateFade();
    el.addEventListener('scroll', updateFade, { passive: true });
    window.addEventListener('resize', updateFade);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateFade);
      observer.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', updateFade);
      window.removeEventListener('resize', updateFade);
      observer?.disconnect();
    };
  }, [pillarKey, showFormula, isExcluded, sig.hazardCitations.length]);

  const patchOverride = (partial: Partial<FieldOverrides>) => {
    onUpdateOverrides({ ...ov, ...partial });
  };

  const toggleIncludePillar = () => {
    patchOverride({
      excludePillars: {
        ...(ov.excludePillars || {}),
        [pillarKey]: isIncluded,
      },
    });
  };

  const resetPillarOverrides = () => {
    const nextExclude = { ...(ov.excludePillars || {}) };
    delete nextExclude[pillarKey];
    const next: FieldOverrides = {
      ...ov,
      excludePillars: Object.keys(nextExclude).length > 0 ? nextExclude : undefined,
    };
    if (pillarKey === 'S2') {
      delete next.nearestTransitDistanceKm;
      delete next.transitLinesWithin1km;
      delete next.sakayRoutesWithinWalk;
      delete next.sakayRoutesInBarangay;
      delete next.sakayModesWithinWalk;
      delete next.peakCommuteMinutes;
      delete next.offPeakCommuteMinutes;
    } else if (pillarKey === 'S3') {
      delete next.floodRiskTier;
      delete next.faultProximityTier;
      delete next.fireRiskTier;
      delete next.fireSprinklerVerified;
      delete next.narrowAlleyFireAccess;
      delete next.utilityOutageClusters;
      delete next.open247Within500m;
    } else if (pillarKey === 'S4') {
      delete next.hasGrocery15Min;
      delete next.hasPharmacy15Min;
      delete next.hasConvenience15Min;
      delete next.hasWaterStation15Min;
      delete next.hasLaundry15Min;
      delete next.hasLaundryWater15Min;
      delete next.hasHospital2km;
      delete next.hasUrgentClinic1km;
      delete next.hasGym1km;
      delete next.groceryAffordabilityTier;
      delete next.deliveryHubsWithin2km;
      delete next.hasParkWithin1km;
      delete next.distanceToHighwayOrMrtMeters;
    } else if (pillarKey === 'S5') {
      delete next.recencyWeightedRating;
      delete next.reviewCount;
      delete next.redFlagReviewPct;
    } else if (pillarKey === 'S6') {
      delete next.fiberProviders;
      delete next.indoorSignalTier;
    }
    onUpdateOverrides(next);
  };

  const activeFibers = ov.fiberProviders ?? sig.fiberProviders;
  const activeIndoorSignal: IndoorSignalTier =
    ov.indoorSignalTier ?? sig.indoorSignalTier ?? 'unknown';

  const toggleFiber = (provider: string) => {
    const exists = activeFibers.includes(provider);
    const updated = exists
      ? activeFibers.filter((p) => p !== provider)
      : [...activeFibers, provider];
    patchOverride({ fiberProviders: updated });
  };

  const hasPillarEdits = hasOverridesForPillar(pillarKey, ov);
  const impactTokens = buildImpactTokens(
    pillarKey,
    pillar,
    isIncluded,
    activeFibers,
    activeIndoorSignal
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${pillar.title} details`}
    >
      <div
        className="w-full sm:max-w-xl max-h-[90dvh] sm:max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Compact Header + Visual Score Impact Strip */}
        <div className="pt-2.5 pb-3.5 px-5 border-b border-slate-100 shrink-0 space-y-2">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />

          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-500">
              Pillar {pillar.key} ·{' '}
              {isIncluded ? (
                <span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {Math.round(pillar.effectiveWeight * 100)}%
                  </span>{' '}
                  of total score
                </span>
              ) : (
                <span className="text-amber-700 font-medium">Excluded from total score</span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pillar detail sheet"
              className="min-h-[44px] min-w-[44px] -mr-2 -my-1.5 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900 leading-snug">{pillar.title}</h2>
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className="text-2xl font-mono font-bold tabular-nums text-slate-900">
                {pillar.score !== null ? pillar.score : '—'}
              </span>
              <span className={`text-xs font-semibold ${colors.text}`}>{tier}</span>
            </div>
          </div>

          {impactTokens.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {impactTokens.map((token) => (
                <span
                  key={token.label}
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${IMPACT_TONE_CLASSES[token.tone]}`}
                >
                  {token.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Single-Scrollbar Body: Primary Controls First, Settings & Provenance Below */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          {/* Subtle Top Scroll-Fade Cue when scrolled below sticky header */}
          {showTopFade && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 bg-gradient-to-b from-white via-white/85 to-transparent"
            />
          )}
          <div
            ref={scrollBodyRef}
            className="overflow-y-auto overscroll-contain scrollbar-subtle px-5 py-4 space-y-5 flex-1"
          >
            {!isIncluded && (
              <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
                Skipped from your overall score — the remaining pillars automatically share this
                weight. Turn <strong>Include in overall score</strong> back on below anytime.
              </div>
            )}

            {/* Primary Editable Controls & Evidence (Immediately Visible Above the Fold) */}
            <div className={isIncluded ? 'space-y-5' : 'space-y-5 opacity-60 transition-opacity'}>
              {pillarKey === 'S1' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Monthly Rent
                      </span>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-xs font-mono font-semibold text-slate-400">
                          ₱
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={500}
                          value={evaluation.monthlyRentPhp}
                          onChange={(e) => {
                            const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (e.target.value !== String(next)) e.target.value = String(next);
                            onUpdateUnitFields({ monthlyRentPhp: next });
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-7 pr-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Floor Area
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={evaluation.floorAreaSqm}
                          onChange={(e) => {
                            const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (e.target.value !== String(next)) e.target.value = String(next);
                            onUpdateUnitFields({ floorAreaSqm: next });
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-11 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          sqm
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Area Median
                      </span>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-xs font-mono font-semibold text-slate-400">
                          ₱
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={20}
                          value={evaluation.areaMedianPricePerSqm}
                          onChange={(e) => {
                            const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (e.target.value !== String(next)) e.target.value = String(next);
                            onUpdateUnitFields({ areaMedianPricePerSqm: next });
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-7 pr-11 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[10px] font-mono text-slate-400">
                          /sqm
                        </span>
                      </div>
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Units right at the barangay median score{' '}
                    <span className="font-mono text-slate-700">75</span>; discounts scale smoothly
                    toward <span className="font-mono text-slate-700">100</span>, while overpriced
                    units decay toward <span className="font-mono text-slate-700">0</span>.
                  </p>
                </div>
              )}

              {pillarKey === 'S2' && (
                <div className="space-y-4">
                  {sig.nearestTransitName && (
                    <div className="text-xs text-slate-600 leading-relaxed">
                      Nearest hub detected:{' '}
                      <strong className="text-slate-900">{sig.nearestTransitName}</strong>
                      {sig.transitLineNames.length > 1 &&
                        ` · Also nearby: ${sig.transitLineNames.slice(1).join(', ')}`}
                    </div>
                  )}

                  {sig.sakayRouteNames && sig.sakayRouteNames.length > 0 && (
                    <div className="text-xs text-slate-600 bg-sky-50/70 rounded-xl p-3 border border-sky-200/70 space-y-1">
                      <div className="font-semibold text-slate-800">
                        Nearby Public Transit Routes (Sakay.ph)
                      </div>
                      <div className="text-slate-600 leading-relaxed">
                        {sig.sakayRouteNames.slice(0, 5).join(' · ')}
                      </div>
                    </div>
                  )}

                  {sig.chokepointSummary && (
                    <div className="text-xs text-slate-600 leading-relaxed">
                      <strong className="text-slate-800">Road & Traffic Note:</strong>{' '}
                      {sig.chokepointSummary}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Transit Walk
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={5}
                          step={0.05}
                          value={ov.nearestTransitDistanceKm ?? sig.nearestTransitDistanceKm ?? ''}
                          onChange={(e) =>
                            patchOverride({
                              nearestTransitDistanceKm:
                                e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-10 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          km
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Transit Modes
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={3}
                          step={1}
                          value={ov.sakayModesWithinWalk ?? sig.sakayModesWithinWalk ?? 1}
                          onChange={(e) =>
                            patchOverride({
                              sakayModesWithinWalk: Math.min(
                                3,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-10 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          /3
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Walk Routes
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={ov.sakayRoutesWithinWalk ?? sig.sakayRoutesWithinWalk ?? ''}
                        onChange={(e) =>
                          patchOverride({
                            sakayRoutesWithinWalk:
                              e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Barangay Routes
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={150}
                        step={1}
                        value={ov.sakayRoutesInBarangay ?? sig.sakayRoutesInBarangay ?? ''}
                        onChange={(e) =>
                          patchOverride({
                            sakayRoutesInBarangay:
                              e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Rush Commute
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={ov.peakCommuteMinutes ?? sig.peakCommuteMinutes ?? ''}
                          onChange={(e) =>
                            patchOverride({
                              peakCommuteMinutes:
                                e.target.value === '' ? null : Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-11 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          min
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Off-Peak
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={1}
                          max={180}
                          value={ov.offPeakCommuteMinutes ?? sig.offPeakCommuteMinutes ?? ''}
                          onChange={(e) =>
                            patchOverride({
                              offPeakCommuteMinutes:
                                e.target.value === '' ? null : Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-11 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          min
                        </span>
                      </div>
                    </label>
                  </div>

                  <p className="text-xs text-slate-500">
                    Fiber internet and indoor signal are scored separately under{' '}
                    <strong className="text-slate-700">S6 · Digital Connectivity</strong>.
                  </p>
                </div>
              )}

              {pillarKey === 'S3' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-800">
                        Flood Susceptibility (UP NOAH)
                      </div>
                      {ov.floodRiskTier !== undefined ? (
                        <span className="text-[11px] font-semibold text-[#0F766E]">Edited</span>
                      ) : sig.floodRiskTier !== 'unknown' ? (
                        <span className="text-[11px] font-medium text-slate-400">Auto</span>
                      ) : null}
                    </div>
                    <SteppedTierBar<FloodRiskTier>
                      label="Flood Susceptibility (UP NOAH)"
                      value={ov.floodRiskTier ?? sig.floodRiskTier}
                      onChange={(next) => patchOverride({ floodRiskTier: next })}
                      options={[
                        { id: 'unknown', label: 'Unknown', tone: 'neutral' },
                        { id: 'low', label: 'Low', sublabel: '-0', tone: 'positive' },
                        { id: 'medium', label: 'Medium', sublabel: '-25', tone: 'caution' },
                        { id: 'high', label: 'High', sublabel: '-50', tone: 'negative' },
                      ]}
                    />
                    {sig.floodSummary && (
                      <p className="text-xs text-slate-600 leading-relaxed">{sig.floodSummary}</p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                      <div className="text-xs font-semibold text-slate-800">
                        Active Fault Distance (PHIVOLCS)
                      </div>
                      <div className="flex items-baseline gap-2">
                        {typeof sig.faultDistanceMeters === 'number' && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {sig.faultDistanceMeters >= 1000
                              ? `${(sig.faultDistanceMeters / 1000).toFixed(2)} km away`
                              : `${sig.faultDistanceMeters} m away`}
                          </span>
                        )}
                        {ov.faultProximityTier !== undefined ? (
                          <span className="text-[11px] font-semibold text-[#0F766E]">Edited</span>
                        ) : sig.faultProximityTier !== 'unknown' ? (
                          <span className="text-[11px] font-medium text-slate-400">Auto</span>
                        ) : null}
                      </div>
                    </div>
                    <SteppedTierBar<FaultProximityTier>
                      label="Active Fault Distance (PHIVOLCS)"
                      value={ov.faultProximityTier ?? sig.faultProximityTier}
                      onChange={(next) => patchOverride({ faultProximityTier: next })}
                      options={[
                        { id: 'unknown', label: 'Unknown', tone: 'neutral' },
                        { id: 'gt_1km', label: '> 1 km', sublabel: '-0', tone: 'positive' },
                        { id: '200m_to_1km', label: '200m–1km', sublabel: '-15', tone: 'caution' },
                        { id: 'lt_200m', label: '< 200m', sublabel: '-30', tone: 'negative' },
                      ]}
                    />
                    {sig.faultSummary && (
                      <p className="text-xs text-slate-600 leading-relaxed">{sig.faultSummary}</p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-800">
                        Fire Risk History (Past 36 Months)
                      </div>
                      {ov.fireRiskTier !== undefined ? (
                        <span className="text-[11px] font-semibold text-[#0F766E]">Edited</span>
                      ) : (sig.fireRiskTier ?? 'unknown') !== 'unknown' ? (
                        <span className="text-[11px] font-medium text-slate-400">Auto</span>
                      ) : null}
                    </div>
                    <SteppedTierBar<FireRiskTier>
                      label="Fire Risk History (Past 36 Months)"
                      value={ov.fireRiskTier ?? sig.fireRiskTier ?? 'unknown'}
                      onChange={(next) => patchOverride({ fireRiskTier: next })}
                      options={[
                        { id: 'unknown', label: 'Unknown', tone: 'neutral' },
                        { id: 'low', label: 'Low', sublabel: '-0', tone: 'positive' },
                        { id: 'moderate', label: 'Moderate', sublabel: '-10', tone: 'caution' },
                        { id: 'high', label: 'High', sublabel: '-25', tone: 'negative' },
                      ]}
                    />
                    {sig.fireSummary && (
                      <p className="text-xs text-slate-600 leading-relaxed">{sig.fireSummary}</p>
                    )}
                    {ov.fireRiskTier === undefined &&
                      (sig.fireRiskTier === 'moderate' || sig.fireRiskTier === 'high') &&
                      sig.hazardCitations.some(
                        (c) => parseCitationForDisplay(c).category === 'fire'
                      ) && (
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Driven by matched fire headlines in Sources below — tap any tier above to
                          override if this does not affect the building.
                        </p>
                      )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          patchOverride({
                            fireSprinklerVerified: !(ov.fireSprinklerVerified ?? false),
                          })
                        }
                        className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer ${
                          ov.fireSprinklerVerified
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-semibold">Sprinklers & Clear Fire Exits</div>
                        <div className="text-[11px] opacity-80">
                          Ocular check · reduces fire penalty by up to 5 pts
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchOverride({
                            narrowAlleyFireAccess: !(ov.narrowAlleyFireAccess ?? false),
                          })
                        }
                        className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer ${
                          ov.narrowAlleyFireAccess
                            ? 'bg-rose-50 border-rose-300 text-rose-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-semibold">Narrow Alley (&lt; 4m truck access)</div>
                        <div className="text-[11px] opacity-80">Ocular hazard · -10 pts penalty</div>
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
                    {(() => {
                      const outageVal = ov.utilityOutageClusters ?? sig.utilityOutageClusters ?? 0;
                      const venuesVal = ov.open247Within500m ?? sig.open247Within500m;
                      return (
                        <>
                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                                Outage Clusters
                              </span>
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                -5 ea · max -15
                              </span>
                            </div>
                            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white shrink-0">
                              <button
                                type="button"
                                aria-label="Decrease outage clusters"
                                disabled={outageVal <= 0}
                                onClick={() =>
                                  patchOverride({
                                    utilityOutageClusters: Math.max(0, outageVal - 1),
                                  })
                                }
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 rounded-l-xl cursor-pointer transition-colors"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-8 text-center text-sm font-mono font-semibold tabular-nums text-slate-900">
                                {outageVal}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase outage clusters"
                                disabled={outageVal >= 4}
                                onClick={() =>
                                  patchOverride({
                                    utilityOutageClusters: Math.min(4, outageVal + 1),
                                  })
                                }
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 rounded-r-xl cursor-pointer transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                                24/7 Venues (500m)
                              </span>
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                +10 if 3+
                              </span>
                            </div>
                            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white shrink-0">
                              <button
                                type="button"
                                aria-label="Decrease 24/7 venues"
                                disabled={venuesVal <= 0}
                                onClick={() =>
                                  patchOverride({
                                    open247Within500m: Math.max(0, venuesVal - 1),
                                  })
                                }
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 rounded-l-xl cursor-pointer transition-colors"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-8 text-center text-sm font-mono font-semibold tabular-nums text-slate-900">
                                {venuesVal}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase 24/7 venues"
                                disabled={venuesVal >= 30}
                                onClick={() =>
                                  patchOverride({
                                    open247Within500m: Math.min(30, venuesVal + 1),
                                  })
                                }
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-35 rounded-r-xl cursor-pointer transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {sig.utilitySummary && (
                    <div className="text-xs text-slate-600 leading-relaxed space-y-1">
                      <div>
                        <strong className="text-slate-800">Power &amp; Water Note:</strong>{' '}
                        {sig.utilitySummary}
                      </div>
                      {ov.utilityOutageClusters === undefined &&
                        (sig.utilityOutageClusters ?? 0) > 0 &&
                        sig.hazardCitations.some(
                          (c) => parseCitationForDisplay(c).category === 'utility'
                        ) && (
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            Based on matched outage advisories in Sources below — adjust the
                            stepper above if this does not apply to the building.
                          </p>
                        )}
                    </div>
                  )}
                  {sig.constructionAdvisory && (
                    <div className="text-xs text-slate-600 leading-relaxed">
                      <strong className="text-slate-800">Nearby Construction Watch:</strong>{' '}
                      {sig.constructionAdvisory}
                    </div>
                  )}
                </div>
              )}

              {pillarKey === 'S4' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-800">
                      Walkable Daily & Health Anchors (up to 68 pts)
                    </div>
                    {(() => {
                      const hospitalActive = Boolean(ov.hasHospital2km ?? sig.hasHospital2km ?? false);

                      return (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(
                              [
                                {
                                  key: 'hasGrocery15Min',
                                  label: 'Grocery / Supermarket',
                                  pts: 18,
                                  val: ov.hasGrocery15Min ?? sig.hasGrocery15Min,
                                },
                                {
                                  key: 'hasConvenience15Min',
                                  label: '24/7 Convenience Store',
                                  pts: 14,
                                  val: ov.hasConvenience15Min ?? sig.hasConvenience15Min,
                                },
                                {
                                  key: 'hasPharmacy15Min',
                                  label: 'Pharmacy (<= 1 km)',
                                  pts: 10,
                                  val: ov.hasPharmacy15Min ?? sig.hasPharmacy15Min,
                                },
                                {
                                  key: 'hasHospital2km',
                                  label: 'Hospital (<= 2 km)',
                                  pts: 10,
                                  val: hospitalActive,
                                },
                                {
                                  key: 'hasUrgentClinic1km',
                                  label: 'Urgent Clinic (<= 1 km)',
                                  pts: 6,
                                  val: ov.hasUrgentClinic1km ?? sig.hasUrgentClinic1km ?? false,
                                },
                                {
                                  key: 'hasWaterStation15Min',
                                  label: 'Water Refilling Station',
                                  pts: 6,
                                  val:
                                    ov.hasWaterStation15Min ??
                                    sig.hasWaterStation15Min ??
                                    sig.hasLaundryWater15Min,
                                },
                                {
                                  key: 'hasLaundry15Min',
                                  label: 'Laundry / Self-Service',
                                  pts: 5,
                                  val:
                                    ov.hasLaundry15Min ??
                                    sig.hasLaundry15Min ??
                                    sig.hasLaundryWater15Min,
                                },
                                {
                                  key: 'hasGym1km',
                                  label: 'Gym (<= 1 km or Condo)',
                                  pts: 5,
                                  val: ov.hasGym1km ?? sig.hasGym1km ?? false,
                                },
                              ] as const
                            ).map((anchor) => {
                              const isCoveredFallback =
                                anchor.key === 'hasUrgentClinic1km' && hospitalActive;
                              return (
                                <button
                                  key={anchor.key}
                                  type="button"
                                  onClick={() => patchOverride({ [anchor.key]: !anchor.val })}
                                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    isCoveredFallback
                                      ? 'bg-slate-50/80 text-slate-400 border-slate-200/80'
                                      : anchor.val
                                        ? 'bg-emerald-50/60 text-slate-900 border-emerald-200'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                                        isCoveredFallback
                                          ? 'border-slate-300 bg-slate-100 text-slate-400'
                                          : anchor.val
                                            ? 'border-emerald-600 bg-emerald-600 text-white'
                                            : 'border-slate-300 bg-white'
                                      }`}
                                    >
                                      {anchor.val && (
                                        <Check className="w-3 h-3" aria-hidden="true" />
                                      )}
                                    </span>
                                    <span className="truncate">{anchor.label}</span>
                                  </span>
                                  <span
                                    className={`font-mono tabular-nums shrink-0 ${
                                      isCoveredFallback
                                        ? 'text-[10px] font-sans text-slate-400'
                                        : anchor.val
                                          ? 'font-semibold text-emerald-700'
                                          : 'text-slate-400'
                                    }`}
                                  >
                                    {isCoveredFallback
                                      ? 'Covered'
                                      : anchor.val
                                        ? `+${anchor.pts}`
                                        : '0'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Hospital &le;2 km awards +10 pts; if absent, an Urgent Clinic &le;1 km
                            awards +6 pts.
                          </p>
                        </>
                      );
                    })()}
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-800">
                      Grocery & Errand Affordability Tier
                    </div>
                    <SteppedTierBar<AffordabilityTier>
                      label="Grocery & Errand Affordability Tier"
                      value={ov.groceryAffordabilityTier ?? sig.groceryAffordabilityTier ?? 2}
                      onChange={(next) => patchOverride({ groceryAffordabilityTier: next })}
                      options={[
                        { id: 1 as AffordabilityTier, label: '₱ Budget', sublabel: '+14', tone: 'positive' },
                        { id: 2 as AffordabilityTier, label: '₱₱ Mid', sublabel: '+9', tone: 'caution' },
                        { id: 3 as AffordabilityTier, label: '₱₱₱ Boutique', sublabel: '+4', tone: 'negative' },
                      ]}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Delivery Hubs (2 km)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={ov.deliveryHubsWithin2km ?? sig.deliveryHubsWithin2km}
                        onChange={(e) =>
                          patchOverride({
                            deliveryHubsWithin2km: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Highway / MRT
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={5000}
                          value={
                            ov.distanceToHighwayOrMrtMeters ??
                            sig.distanceToHighwayOrMrtMeters ??
                            ''
                          }
                          onChange={(e) =>
                            patchOverride({
                              distanceToHighwayOrMrtMeters:
                                e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-9 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          m
                        </span>
                      </div>
                    </label>
                  </div>

                  {(() => {
                    const noiseDist =
                      ov.distanceToHighwayOrMrtMeters ?? sig.distanceToHighwayOrMrtMeters;
                    const earnedParkPts =
                      noiseDist === null || noiseDist === undefined || noiseDist > 200 ? 8 : 4;
                    const parkActive = Boolean(ov.hasParkWithin1km ?? sig.hasParkWithin1km);
                    return (
                      <button
                        type="button"
                        onClick={() => patchOverride({ hasParkWithin1km: !parkActive })}
                        className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          parkActive
                            ? 'bg-emerald-50/70 border-emerald-200 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <span
                            className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                              parkActive
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {parkActive && <Check className="w-3 h-3" aria-hidden="true" />}
                          </span>
                          <span>Park / Jogging Path (1 km)</span>
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums shrink-0 ${
                            parkActive ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {parkActive
                            ? earnedParkPts === 8
                              ? 'Yes · +8 pts'
                              : 'Yes · +4 pts (near road)'
                            : 'No'}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              )}

              {pillarKey === 'S5' && (
                <div className="space-y-4">
                  {sig.sentimentSummary && (
                    <p className="text-xs text-slate-600 leading-relaxed">{sig.sentimentSummary}</p>
                  )}

                  {(sig.airbnbDensityWarning || sig.riderFrictionWarning) && (
                    <div className="text-xs text-orange-800 bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-1">
                      {sig.airbnbDensityWarning && (
                        <div>
                          <strong>Staycation / Transient Crowds:</strong> Reviews mention Airbnb
                          turnover or lobby congestion.
                        </div>
                      )}
                      {sig.riderFrictionWarning && (
                        <div>
                          <strong>Delivery & Rider Friction:</strong> Reviews note strict lobby
                          drop-off or courier waits.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Rating
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={1}
                          max={5}
                          step={0.1}
                          value={
                            ov.recencyWeightedRating ??
                            sig.recencyWeightedRating ??
                            sig.googleRating ??
                            ''
                          }
                          onChange={(e) =>
                            patchOverride({
                              recencyWeightedRating:
                                e.target.value === ''
                                  ? null
                                  : Math.min(5, Math.max(1, Number(e.target.value))),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-8 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[11px] font-mono text-slate-400">
                          /5
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Reviews
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={10000}
                        value={ov.reviewCount ?? sig.reviewCount}
                        onChange={(e) =>
                          patchOverride({ reviewCount: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                        Red Flags
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ov.redFlagReviewPct ?? sig.redFlagReviewPct ?? 0}
                          onChange={(e) =>
                            patchOverride({
                              redFlagReviewPct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 pl-3 pr-7 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0F766E]"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[11px] font-mono text-slate-400">
                          %
                        </span>
                      </div>
                    </label>
                  </div>

                  {Object.keys(sig.redFlagBreakdown).length > 0 && (
                    <div className="text-xs text-slate-600">
                      <strong className="text-slate-800">Common Complaints:</strong>{' '}
                      {Object.entries(sig.redFlagBreakdown)
                        .map(([k, count]) => `${k} (${count})`)
                        .join(' · ')}
                    </div>
                  )}

                  {sig.greenFlagHighlights.length > 0 && (
                    <div className="text-xs text-emerald-800">
                      <strong>Resident Highlights:</strong> {sig.greenFlagHighlights.join(' · ')}
                    </div>
                  )}

                  {sig.sampleReviews.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-slate-100">
                      <div className="text-xs font-semibold text-slate-700">
                        Recent Google Reviews
                      </div>
                      <div className="space-y-2.5">
                        {sig.sampleReviews.map((rev, idx) => (
                          <div
                            key={idx}
                            className="pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0 space-y-1"
                          >
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span className="font-semibold text-slate-800">
                                {rev.author || 'Reviewer'}
                              </span>
                              <span className="font-mono tabular-nums">
                                {rev.rating}/5 · {rev.relativeTime || 'recent'}
                                {rev.publishedWithin12Months ? ' · 2× weight' : ''}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">{rev.text}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {isSafeHttpUrl(sig.googleMapsPlaceUri) && (
                    <a
                      href={sig.googleMapsPlaceUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Read all reviews on Google Maps</span>
                    </a>
                  )}
                </div>
              )}

              {pillarKey === 'S6' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-800">
                      Confirmed Fiber ISPs (0=0 pts · 1=40 · 2=75 · 3+=100)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {FIBER_OPTIONS.map((isp) => {
                        const checked = activeFibers.includes(isp);
                        return (
                          <button
                            key={isp}
                            type="button"
                            onClick={() => toggleFiber(isp)}
                            className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left flex items-center gap-2 transition-colors cursor-pointer ${
                              checked
                                ? 'bg-teal-50/70 text-slate-900 border-teal-200'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                            </span>
                            <span className="truncate">{isp}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-800">
                      Indoor Mobile / 5G Signal (Ocular Check)
                    </div>
                    <SteppedTierBar<IndoorSignalTier>
                      label="Indoor Mobile / 5G Signal"
                      value={activeIndoorSignal}
                      onChange={(next) => patchOverride({ indoorSignalTier: next })}
                      options={[
                        { id: 'unknown', label: 'Unchecked', tone: 'neutral' },
                        { id: 'weak', label: 'Weak', sublabel: '20', tone: 'negative' },
                        { id: 'moderate', label: 'Moderate', sublabel: '65', tone: 'caution' },
                        { id: 'strong', label: 'Strong', sublabel: '100', tone: 'positive' },
                      ]}
                    />
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Leave unchecked if you haven&apos;t visited yet — Fiber availability carries
                      100% of this score without penalty.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Secondary Hairline Section: Data Source & Verification (S3 & S6) */}
            {(pillarKey === 'S3' || pillarKey === 'S6') && (
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-800">
                      {sig.hazardDataSource === 'deep_web_verified'
                        ? 'Deep verified (Spatial + Live Web)'
                        : sig.hazardDataSource === 'deep_spatial_verified'
                          ? 'Spatial records + terrain & OSM'
                          : pillarKey === 'S3'
                            ? 'Spatial records + public PH news'
                            : 'Detected from condo registry & resident reviews'}
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {pillarKey === 'S3'
                        ? sig.hazardDataSource === 'deep_web_verified'
                          ? 'Combines PHIVOLCS fault geometry, UP NOAH flood baselines, terrain elevation, OpenStreetMap waterways & fire stations, and live web reports.'
                          : sig.hazardDataSource === 'deep_spatial_verified'
                            ? 'Combines PHIVOLCS fault geometry, UP NOAH flood baselines, terrain elevation, and OpenStreetMap proximity with automated PH news screening.'
                            : 'Combines deterministic spatial records (PHIVOLCS fault maps, UP NOAH flood baselines) with automated PH news screening — inspect Sources below or override any tier above.'
                        : sig.fiberSourceNote ||
                          'Detected from resident reviews and Metro Manila condo fiber records. Confirm open fiber slots with PMO.'}
                    </p>
                  </div>
                  {onDeepWebVerify && (
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={onDeepWebVerify}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      {isVerifying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Globe className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                      )}
                      <span>{isVerifying ? 'Verifying...' : 'Deep Verify'}</span>
                    </button>
                  )}
                </div>

                {pillarKey === 'S3' &&
                  (sig.siteElevationMeters != null ||
                    sig.nearestWaterway ||
                    sig.nearestFireStation) && (
                    <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 px-3.5 py-2.5 divide-y divide-slate-200/60 text-xs">
                      {sig.siteElevationMeters != null && (
                        <div className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                          <span className="text-slate-500 whitespace-nowrap">Site Elevation</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-800 text-right">
                            ~{Math.round(sig.siteElevationMeters)}m ASL
                            {typeof sig.basinDipMeters === 'number' && sig.basinDipMeters >= 4
                              ? ` (−${sig.basinDipMeters}m basin)`
                              : ''}
                          </span>
                        </div>
                      )}
                      {sig.nearestWaterway && (
                        <div className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                          <span className="text-slate-500 whitespace-nowrap">Nearest Waterway</span>
                          <span className="font-medium text-slate-800 text-right">
                            {sig.nearestWaterway.name}{' '}
                            <span className="font-mono tabular-nums text-slate-500">
                              · {sig.nearestWaterway.distanceMeters}m
                            </span>
                          </span>
                        </div>
                      )}
                      {sig.nearestFireStation && (
                        <div className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                          <span className="text-slate-500 whitespace-nowrap">Nearest Fire Station</span>
                          <span className="font-medium text-slate-800 text-right">
                            {sig.nearestFireStation.name}{' '}
                            <span className="font-mono tabular-nums text-slate-500">
                              ·{' '}
                              {sig.nearestFireStation.distanceMeters >= 1000
                                ? `${(sig.nearestFireStation.distanceMeters / 1000).toFixed(2)} km`
                                : `${sig.nearestFireStation.distanceMeters}m`}
                            </span>
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                {pillarKey === 'S3' && sig.hazardCitations.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-slate-700">Sources</div>
                    <div className="space-y-2.5">
                      {sig.hazardCitations
                        .filter((c) => isSafeHttpUrl(c.url))
                        .map((c) => {
                        const parsed = parseCitationForDisplay(c);
                        const badge = parsed.category
                          ? CITATION_BADGE_META[parsed.category]
                          : null;
                        return (
                          <a
                            key={c.url}
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start gap-2 text-xs leading-snug"
                          >
                            <ExternalLink
                              className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0F766E]"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="text-slate-800 group-hover:text-[#0F766E] group-hover:underline break-words leading-snug">
                                {badge && (
                                  <span
                                    className={`inline-flex items-center rounded px-1.5 py-0.5 mr-1.5 text-[10px] font-semibold align-baseline ${badge.className}`}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                                <span>{parsed.headline}</span>
                              </div>
                              {parsed.metaLine && (
                                <div className="text-[11px] text-slate-400 leading-tight">
                                  {parsed.metaLine}
                                </div>
                              )}
                            </div>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quiet Pillar Settings Section (Consistent across S1–S6) */}
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900">
                    Include in overall score
                  </div>
                  <div className="text-xs text-slate-500">
                    Turn off to skip this category without lowering your score.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isIncluded}
                  aria-label="Include in overall score"
                  onClick={toggleIncludePillar}
                  className="min-h-[44px] min-w-[52px] flex items-center justify-end shrink-0 cursor-pointer"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      isIncluded ? 'bg-[#0F766E]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        isIncluded ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowFormula((prev) => !prev)}
                  aria-expanded={showFormula}
                  className="min-h-[40px] w-full flex items-center justify-between gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <span>How this score is calculated</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      showFormula ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {showFormula && (
                  <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2.5 text-xs font-mono text-slate-600 leading-relaxed tabular-nums">
                    {pillar.formulaNote}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Subtle Bottom Scroll-Fade Cue */}
          {showBottomFade && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-white via-white/85 to-transparent"
            />
          )}
        </div>

        {/* Calmer Sticky Footer */}
        <div className="px-5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0">
          {hasPillarEdits ? (
            <button
              type="button"
              onClick={resetPillarOverrides}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset my edits</span>
            </button>
          ) : (
            <span className="text-xs text-slate-400">
              {pillarKey === 'S1'
                ? 'Updates live as you edit'
                : evaluation.isBenchmark
                  ? 'Sample benchmark data'
                  : pillarKey === 'S3'
                    ? sig.hazardDataSource === 'deep_web_verified'
                      ? 'Deep spatial + live web'
                      : 'Spatial records + public news'
                    : 'Using live map & area signals'}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#115E59] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
