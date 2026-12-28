import React from 'react';
import { ExternalLink, Globe, Loader2, RotateCcw, X } from 'lucide-react';
import type {
  AffordabilityTier,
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
import { getScoreTier } from '../lib/scoring';
import { getTierColorClasses } from './ScoreGauge';

interface PillarDetailSheetProps {
  pillarKey: PillarKey;
  evaluation: RentalEvaluation;
  scorecard: ComputedScorecard;
  onUpdateOverrides: (next: FieldOverrides) => void;
  onUpdateUnitFields: (patch: Partial<Pick<RentalEvaluation, 'monthlyRentPhp' | 'floorAreaSqm' | 'areaMedianPricePerSqm'>>) => void;
  onDeepWebVerify?: () => void;
  isVerifying?: boolean;
  onClose: () => void;
}

const FIBER_OPTIONS = ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber', 'Sky Fiber'];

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
  const tier = getScoreTier(pillar.score);
  const colors = getTierColorClasses(tier);

  const patchOverride = (partial: Partial<FieldOverrides>) => {
    onUpdateOverrides({ ...ov, ...partial });
  };

  const toggleExcludePillar = () => {
    patchOverride({
      excludePillars: {
        ...(ov.excludePillars || {}),
        [pillarKey]: !isExcluded,
      },
    });
  };

  const resetPillarOverrides = () => {
    const next: FieldOverrides = {
      ...ov,
      excludePillars: { ...(ov.excludePillars || {}), [pillarKey]: false },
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

  const toggleFiber = (provider: string) => {
    const exists = activeFibers.includes(provider);
    const updated = exists
      ? activeFibers.filter((p) => p !== provider)
      : [...activeFibers, provider];
    patchOverride({ fiberProviders: updated });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-3 px-5 border-b border-slate-100 shrink-0 space-y-1.5">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-2 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium text-slate-500">
              Pillar {pillar.key} · Effective weight{' '}
              <span className="font-mono tabular-nums text-slate-800">
                {Math.round(pillar.effectiveWeight * 100)}%
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pillar detail sheet"
              className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900 leading-snug">{pillar.title}</h2>
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className="text-xl font-mono font-bold tabular-nums text-slate-900">
                {pillar.score !== null ? pillar.score : '—'}
              </span>
              <span className={`text-xs font-semibold ${colors.text}`}>{tier}</span>
            </div>
          </div>
        </div>

        <div className="overflow-y-auto scrollbar-subtle px-5 py-4 space-y-5 flex-1">
          {/* Transparent formula breakdown */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1">
            <div className="text-xs font-semibold text-slate-700">Formula Breakdown</div>
            <p className="text-xs font-mono text-slate-600 leading-relaxed tabular-nums">
              {pillar.formulaNote}
            </p>
          </div>

          {/* Missing data re-normalization toggle */}
          <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100">
            <div>
              <div className="text-sm font-semibold text-slate-900">Exclude as Missing Data</div>
              <div className="text-xs text-slate-500">
                Dynamically re-normalizes remaining pillar weights instead of scoring 0.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isExcluded}
              onClick={toggleExcludePillar}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isExcluded
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isExcluded ? 'Excluded' : 'Included'}
            </button>
          </div>

          {/* Pillar-specific controls & evidence */}
          {pillarKey === 'S1' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Monthly Rent (PHP)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1000}
                    step={500}
                    value={evaluation.monthlyRentPhp}
                    onChange={(e) =>
                      onUpdateUnitFields({ monthlyRentPhp: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Floor Area (sqm)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={6}
                    step={1}
                    value={evaluation.floorAreaSqm}
                    onChange={(e) =>
                      onUpdateUnitFields({ floorAreaSqm: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Area Median (PHP/sqm)</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={100}
                    step={20}
                    value={evaluation.areaMedianPricePerSqm}
                    onChange={(e) =>
                      onUpdateUnitFields({
                        areaMedianPricePerSqm: Math.max(100, Number(e.target.value) || 100),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
              </div>
              <p className="text-xs text-slate-500">
                Units priced 30%+ below the barangay median score <span className="font-mono">100</span>; units 30%+ above median score <span className="font-mono">0</span>.
              </p>
            </div>
          )}

          {pillarKey === 'S2' && (
            <div className="space-y-4">
              {sig.nearestTransitName && (
                <div className="text-xs text-slate-600">
                  Nearest hub detected: <strong className="text-slate-900">{sig.nearestTransitName}</strong>
                  {sig.transitLineNames.length > 1 && ` · Also nearby: ${sig.transitLineNames.slice(1).join(', ')}`}
                </div>
              )}

              {(sig.sakayRouteNames && sig.sakayRouteNames.length > 0) && (
                <div className="text-xs text-slate-600 bg-sky-50/70 rounded-xl p-3 border border-sky-200/70 space-y-1">
                  <div className="font-semibold text-slate-800">
                    Sakay.ph Transit Route Coverage (GTFS)
                  </div>
                  <div className="text-slate-600 leading-relaxed">
                    Sample routes within walk: {sig.sakayRouteNames.slice(0, 5).join(' · ')}
                  </div>
                </div>
              )}

              {sig.chokepointSummary && (
                <div className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200/70">
                  <strong className="text-slate-800">Artery & Chokepoint Note:</strong> {sig.chokepointSummary}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Transit Walk Distance (km)</span>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    step={0.05}
                    value={ov.nearestTransitDistanceKm ?? sig.nearestTransitDistanceKm ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        nearestTransitDistanceKm: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Distinct Transit Modes (1–3)</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    step={1}
                    value={ov.sakayModesWithinWalk ?? sig.sakayModesWithinWalk ?? 1}
                    onChange={(e) =>
                      patchOverride({ sakayModesWithinWalk: Math.min(3, Math.max(0, Number(e.target.value) || 0)) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Routes Within Walk (Sakay.ph)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={ov.sakayRoutesWithinWalk ?? sig.sakayRoutesWithinWalk ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        sakayRoutesWithinWalk: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Total Barangay Routes</span>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    step={1}
                    value={ov.sakayRoutesInBarangay ?? sig.sakayRoutesInBarangay ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        sakayRoutesInBarangay: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Peak Rush Commute (min)</span>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={ov.peakCommuteMinutes ?? sig.peakCommuteMinutes ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        peakCommuteMinutes: e.target.value === '' ? null : Math.max(1, Number(e.target.value)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Off-Peak Commute (min)</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={ov.offPeakCommuteMinutes ?? sig.offPeakCommuteMinutes ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        offPeakCommuteMinutes: e.target.value === '' ? null : Math.max(1, Number(e.target.value)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
              </div>

              <p className="text-xs text-slate-500">
                Fiber ISP redundancy and mobile signal are now scored separately in Pillar <strong className="text-slate-700">S6 · Digital Connectivity</strong>.
              </p>
            </div>
          )}

          {pillarKey === 'S3' && (
            <div className="space-y-4">
              {onDeepWebVerify && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-800">
                      {sig.hazardDataSource === 'deep_web_verified'
                        ? 'Deep Web Verified'
                        : 'Direct PH Data (Zero Search Quota)'}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {sig.hazardDataSource === 'deep_web_verified'
                        ? 'Cross-checked via live web search alongside PHIVOLCS fault geometry and PH News RSS.'
                        : 'Computed from PHIVOLCS fault geometry, UP NOAH flood index, PH News RSS, and TXTFIRE logs.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isVerifying}
                    onClick={onDeepWebVerify}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-medium text-slate-700 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {isVerifying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{isVerifying ? 'Verifying...' : 'Deep Web Verify'}</span>
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">UP / Project NOAH Flood Susceptibility</div>
                <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(['low', 'medium', 'high', 'unknown'] as FloodRiskTier[]).map((level) => {
                    const current = ov.floodRiskTier ?? sig.floodRiskTier;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => patchOverride({ floodRiskTier: level })}
                        className={`min-h-[40px] rounded-lg text-xs font-medium capitalize transition-colors ${
                          current === level
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
                {sig.floodSummary && <p className="text-xs text-slate-600">{sig.floodSummary}</p>}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    PHIVOLCS Active Fault Distance
                  </div>
                  {typeof sig.faultDistanceMeters === 'number' && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      Computed trace:{' '}
                      {sig.faultDistanceMeters >= 1000
                        ? `${(sig.faultDistanceMeters / 1000).toFixed(2)} km`
                        : `${sig.faultDistanceMeters} m`}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { id: 'gt_1km', label: '> 1 km (-0)' },
                      { id: '200m_to_1km', label: '200m–1km (-15)' },
                      { id: 'lt_200m', label: '< 200m (-30)' },
                      { id: 'unknown', label: 'Unknown' },
                    ] as Array<{ id: FaultProximityTier; label: string }>
                  ).map((item) => {
                    const current = ov.faultProximityTier ?? sig.faultProximityTier;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => patchOverride({ faultProximityTier: item.id })}
                        className={`min-h-[40px] rounded-lg text-xs font-medium px-2 transition-colors ${
                          current === item.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                {sig.faultSummary && <p className="text-xs text-slate-600">{sig.faultSummary}</p>}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Fire Risk History (TXTFIRE.net & PH News · 36 mo)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { id: 'low', label: 'Low (-0)' },
                      { id: 'moderate', label: 'Moderate (-10)' },
                      { id: 'high', label: 'High (-25)' },
                      { id: 'unknown', label: 'Unknown' },
                    ] as Array<{ id: FireRiskTier; label: string }>
                  ).map((item) => {
                    const current = ov.fireRiskTier ?? sig.fireRiskTier ?? 'unknown';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => patchOverride({ fireRiskTier: item.id })}
                        className={`min-h-[40px] rounded-lg text-xs font-medium px-2 transition-colors ${
                          current === item.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                {sig.fireSummary && <p className="text-xs text-slate-600">{sig.fireSummary}</p>}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      patchOverride({ fireSprinklerVerified: !(ov.fireSprinklerVerified ?? false) })
                    }
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors ${
                      ov.fireSprinklerVerified
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold">Sprinklers & Clear Fire Exits</div>
                    <div className="text-[11px] opacity-80">
                      Ocular check · mitigates up to +5 of fire penalty
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patchOverride({ narrowAlleyFireAccess: !(ov.narrowAlleyFireAccess ?? false) })
                    }
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors ${
                      ov.narrowAlleyFireAccess
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold">Narrow Alley (&lt; 4m truck access)</div>
                    <div className="text-[11px] opacity-80">Ocular hazard · -10 pts penalty</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Utility Outage Clusters (-5 ea, max -15)</span>
                  <input
                    type="number"
                    min={0}
                    max={4}
                    value={ov.utilityOutageClusters ?? sig.utilityOutageClusters ?? 0}
                    onChange={(e) =>
                      patchOverride({
                        utilityOutageClusters: Math.min(4, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">24/7 Venues within 500m (+10 if 3+)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={ov.open247Within500m ?? sig.open247Within500m}
                    onChange={(e) =>
                      patchOverride({ open247Within500m: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
              </div>

              {sig.utilitySummary && (
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-800">Meralco / Water Note:</strong> {sig.utilitySummary}
                </div>
              )}
              {sig.constructionAdvisory && (
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-800">Development / Construction Watch:</strong> {sig.constructionAdvisory}
                </div>
              )}

              {sig.hazardCitations.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-700">Verification Sources</div>
                  <div className="space-y-1">
                    {sig.hazardCitations.map((c) => (
                      <a
                        key={c.url}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start gap-1.5 text-xs text-[#0F766E] hover:underline leading-snug"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="break-words">{c.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {pillarKey === 'S4' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Walkable Daily & Health Anchors (up to 68 pts)
                </div>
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
                        val: ov.hasHospital2km ?? sig.hasHospital2km ?? false,
                      },
                      {
                        key: 'hasUrgentClinic1km',
                        label: 'Urgent Clinic (<= 1 km, fallback)',
                        pts: 6,
                        val: ov.hasUrgentClinic1km ?? sig.hasUrgentClinic1km ?? false,
                      },
                      {
                        key: 'hasWaterStation15Min',
                        label: 'Water Refilling Station',
                        pts: 6,
                        val: ov.hasWaterStation15Min ?? sig.hasWaterStation15Min ?? sig.hasLaundryWater15Min,
                      },
                      {
                        key: 'hasLaundry15Min',
                        label: 'Laundry / Self-Service',
                        pts: 5,
                        val: ov.hasLaundry15Min ?? sig.hasLaundry15Min ?? sig.hasLaundryWater15Min,
                      },
                      {
                        key: 'hasGym1km',
                        label: 'Gym (<= 1 km or Condo Gym)',
                        pts: 5,
                        val: ov.hasGym1km ?? sig.hasGym1km ?? false,
                      },
                    ] as const
                  ).map((anchor) => (
                    <button
                      key={anchor.key}
                      type="button"
                      onClick={() => patchOverride({ [anchor.key]: !anchor.val })}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left flex items-center justify-between gap-2 transition-colors ${
                        anchor.val
                          ? 'bg-[#0F766E] text-white border-[#0F766E]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{anchor.label}</span>
                      <span className="font-mono tabular-nums shrink-0">
                        {anchor.val ? `+${anchor.pts}` : '0'}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Hospital &le;2 km awards +10 pts; if absent, an Urgent Clinic &le;1 km awards +6 pts.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Grocery & Errand Affordability Tier</div>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { tier: 1 as AffordabilityTier, label: '$ Budget (+14)' },
                      { tier: 2 as AffordabilityTier, label: '$$ Mid (+9)' },
                      { tier: 3 as AffordabilityTier, label: '$$$+ Boutique (+4)' },
                    ]
                  ).map((item) => {
                    const current = ov.groceryAffordabilityTier ?? sig.groceryAffordabilityTier ?? 2;
                    return (
                      <button
                        key={String(item.tier)}
                        type="button"
                        onClick={() => patchOverride({ groceryAffordabilityTier: item.tier })}
                        className={`min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                          current === item.tier
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Delivery Hubs within 2 km (+10/+5)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={ov.deliveryHubsWithin2km ?? sig.deliveryHubsWithin2km}
                    onChange={(e) =>
                      patchOverride({ deliveryHubsWithin2km: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Highway / MRT Distance (m)</span>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={ov.distanceToHighwayOrMrtMeters ?? sig.distanceToHighwayOrMrtMeters ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        distanceToHighwayOrMrtMeters: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => patchOverride({ hasParkWithin1km: !(ov.hasParkWithin1km ?? sig.hasParkWithin1km) })}
                className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-medium text-left transition-colors ${
                  ov.hasParkWithin1km ?? sig.hasParkWithin1km
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                Park / Jogging Path within 1 km (+8 with quiet buffer / +4):{' '}
                <strong>{(ov.hasParkWithin1km ?? sig.hasParkWithin1km) ? 'Yes' : 'No'}</strong>
              </button>
            </div>
          )}

          {pillarKey === 'S5' && (
            <div className="space-y-4">
              {sig.sentimentSummary && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-xl p-3">
                  {sig.sentimentSummary}
                </p>
              )}

              {(sig.airbnbDensityWarning || sig.riderFrictionWarning) && (
                <div className="text-xs text-orange-800 bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-1">
                  {sig.airbnbDensityWarning && (
                    <div><strong>Airbnb / Transient Density Flag:</strong> Reviews mention staycation crowds or lobby congestion.</div>
                  )}
                  {sig.riderFrictionWarning && (
                    <div><strong>Delivery & Rider Friction Flag:</strong> Reviews note strict lobby drop-off or courier waits.</div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Recency Rating (1–5)</span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    step={0.1}
                    value={ov.recencyWeightedRating ?? sig.recencyWeightedRating ?? sig.googleRating ?? ''}
                    onChange={(e) =>
                      patchOverride({
                        recencyWeightedRating: e.target.value === '' ? null : Math.min(5, Math.max(1, Number(e.target.value))),
                      })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Review Count</span>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={ov.reviewCount ?? sig.reviewCount}
                    onChange={(e) =>
                      patchOverride({ reviewCount: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">Red-Flag %</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={ov.redFlagReviewPct ?? sig.redFlagReviewPct ?? 0}
                    onChange={(e) =>
                      patchOverride({ redFlagReviewPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm font-mono tabular-nums"
                  />
                </label>
              </div>

              {Object.keys(sig.redFlagBreakdown).length > 0 && (
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-800">Matched Red-Flag Keywords:</strong>{' '}
                  {Object.entries(sig.redFlagBreakdown)
                    .map(([k, count]) => `${k} (${count})`)
                    .join(' · ')}
                </div>
              )}

              {sig.greenFlagHighlights.length > 0 && (
                <div className="text-xs text-emerald-800">
                  <strong>Green-Flag Signals:</strong> {sig.greenFlagHighlights.join(' · ')}
                </div>
              )}

              {sig.sampleReviews.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-700">Recent Google Reviews Sampled</div>
                  <div className="space-y-2">
                    {sig.sampleReviews.map((rev, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 p-3 space-y-1">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-800">{rev.author || 'Reviewer'}</span>
                          <span className="font-mono tabular-nums">
                            {rev.rating}/5 · {rev.relativeTime || 'recent'}
                            {rev.publishedWithin12Months ? ' · 2x weight' : ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{rev.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sig.googleMapsPlaceUri && (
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
            <div className="space-y-4">
              {onDeepWebVerify && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-800">
                      {sig.hazardDataSource === 'deep_web_verified'
                        ? 'Deep Web Verified'
                        : 'Direct PH Registry & Reviews'}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {sig.fiberSourceNote ||
                        'Detected from resident reviews and Metro Manila condo fiber registry. Confirm open fiber slots with PMO.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isVerifying}
                    onClick={onDeepWebVerify}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-medium text-slate-700 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {isVerifying ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{isVerifying ? 'Verifying...' : 'Deep Web Verify'}</span>
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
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
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium text-left transition-colors ${
                          checked
                            ? 'bg-[#0F766E] text-white border-[#0F766E]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {isp}
                      </button>
                    );
                  })}
                </div>
                {!onDeepWebVerify && sig.fiberSourceNote && (
                  <p className="text-xs text-slate-500">{sig.fiberSourceNote}</p>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Indoor Mobile / 5G Signal (Ocular Check · 30% of S6 when set)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { id: 'strong', label: 'Strong (100)' },
                      { id: 'moderate', label: 'Moderate (65)' },
                      { id: 'weak', label: 'Weak (20)' },
                      { id: 'unknown', label: 'Unchecked' },
                    ] as Array<{ id: IndoorSignalTier; label: string }>
                  ).map((item) => {
                    const current = ov.indoorSignalTier ?? sig.indoorSignalTier ?? 'unknown';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => patchOverride({ indoorSignalTier: item.id })}
                        className={`min-h-[40px] rounded-lg text-xs font-medium px-2 transition-colors ${
                          current === item.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-500">
                  When left unchecked, S6 dynamically uses 100% Fiber ISP Redundancy without penalizing the unit.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-3 shrink-0 pb-safe">
          <button
            type="button"
            onClick={resetPillarOverrides}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Verified Data</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#115E59] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
