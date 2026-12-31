import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Building2,
  ClipboardPaste,
  ExternalLink,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  TrendingDown,
  X,
} from 'lucide-react';
import { METRO_MANILA_CBDS } from '../lib/benchmarks';
import {
  applyDiscoverDisplayOrder,
  buildBaselineMedianInfo,
  buildExternalPortalSearchUrls,
  computeBuildingPreviewKey,
  computeS1Preview,
  computeWeightedPreviewScore,
  DIRECT_ZERO_QUOTA_PORTALS,
  FURNISHING_LABELS,
  getSeverePillarWarnings,
  isSafeHttpUrl,
  OPT_IN_WEB_INDEX_PORTALS,
  PORTAL_LABELS,
  sortDiscoverItems,
  UNIT_TYPE_LABELS,
  type BarangayMedianInfo,
  type BuildingPreviewProfile,
  type DiscoverCompletenessState,
  type DiscoveredListing,
  type DiscoverListingsResponse,
  type DiscoverSortKey,
  type ListingPortal,
  type S1Preview,
  type UnitType,
} from '../lib/listings';
import {
  computeLivableScorecard,
  type CbdId,
  type ComputedScorecard,
  type PillarKey,
  type PillarWeights,
  type RentalEvaluation,
} from '../lib/scoring';
import { AreaAutocompleteInput } from './AreaAutocompleteInput';
import { DiscoveryHighlightsCarousel } from './DiscoveryHighlightsCarousel';
import { FlipScoreBadge, PillarCoverageStrip } from './FlipScoreBadge';
import { PasteListingSheet, type ListingHandoffPayload } from './PasteListingSheet';

export interface CompleteEvaluationEntry {
  listingId?: string;
  buildingKey: string;
  evaluation: RentalEvaluation;
}

interface DiscoverViewProps {
  defaultCbdId: CbdId;
  activeWeights: PillarWeights;
  resolvingListingId: string | null;
  completeEvaluations: CompleteEvaluationEntry[];
  refreshedPreviews: Record<string, BuildingPreviewProfile>;
  isActive?: boolean;
  onCbdChange: (cbdId: CbdId) => void;
  onScoreListing: (payload: ListingHandoffPayload, listingId?: string) => Promise<void>;
  onOpenCompleteEvaluation?: (
    matchedEval: RentalEvaluation,
    payload: ListingHandoffPayload,
    listingId?: string
  ) => void;
  onJumpToManualEvaluate: () => void;
}

const QUICK_AREAS = [
  'Salcedo Village, Makati',
  'BGC, Taguig',
  'Kapitolyo, Pasig',
  'Greenfield, Mandaluyong',
  'Katipunan, Quezon City',
  'Alabang, Muntinlupa',
];

const DIRECT_PORTAL_OPTIONS: Array<{ id: ListingPortal; label: string }> =
  DIRECT_ZERO_QUOTA_PORTALS.map((id) => ({ id, label: PORTAL_LABELS[id] }));

const OPT_IN_PORTAL_OPTIONS: Array<{ id: ListingPortal; label: string }> =
  OPT_IN_WEB_INDEX_PORTALS.map((id) => ({ id, label: PORTAL_LABELS[id] }));

function formatRelativeAge(isoString: string): string {
  const diffMs = Math.max(0, Date.now() - Date.parse(isoString));
  const mins = Math.round(diffMs / 60000);
  if (mins < 5) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

interface ResolvedDiscoverCardModel {
  listing: DiscoveredListing;
  buildingKey: string;
  localMedianRate: number;
  localMedianLabel: string;
  localMedianSampleSize: number;
  localMedianConfidence: 'verified' | 'preliminary' | 'baseline';
  s1: S1Preview | null;
  completeness: DiscoverCompletenessState;
  effectiveScore: number | null;
  coveredCount: number;
  pillars: Record<PillarKey, number | null>;
  completeScorecard: ComputedScorecard | null;
  matchedEval: RentalEvaluation | null;
  priceDropPhp: number | null;
  pricePerSqm: number | null;
}

interface DiscoverListingCardProps {
  model: ResolvedDiscoverCardModel;
  isResolvingThis: boolean;
  anyResolving: boolean;
  revealGeneration: number;
  onVisibilityChange: (buildingKey: string, isVisible: boolean) => void;
  onScoreClick: (model: ResolvedDiscoverCardModel) => void;
}

function DiscoverListingCard({
  model,
  isResolvingThis,
  anyResolving,
  revealGeneration,
  onVisibilityChange,
  onScoreClick,
}: DiscoverListingCardProps) {
  const { listing, buildingKey, s1, completeness, effectiveScore, coveredCount, pillars, priceDropPhp } =
    model;
  const cardRef = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      onVisibilityChange(buildingKey, true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const visible = Boolean(entry?.isIntersecting);
        setIsVisible(visible);
        onVisibilityChange(buildingKey, visible);
      },
      { rootMargin: '80px 0px', threshold: 0.06 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      onVisibilityChange(buildingKey, false);
    };
  }, [buildingKey, onVisibilityChange]);

  const isComplete = completeness === 'complete';
  const severeWarnings = isComplete ? getSeverePillarWarnings(pillars, 40) : [];
  const isStrongCleanComplete =
    isComplete && (effectiveScore ?? 0) >= 80 && severeWarnings.length === 0;
  const furnishingText = FURNISHING_LABELS[listing.furnishing];
  const shortMedianArea = model.localMedianLabel.split(',')[0].trim() || 'local';
  const locationSubtitle =
    listing.city &&
    !/^metro\s+manila$/i.test(listing.city) &&
    !listing.barangay.toLowerCase().includes(listing.city.toLowerCase())
      ? `${listing.barangay}, ${listing.city}`
      : listing.barangay;

  return (
    <article
      ref={cardRef}
      className={`rounded-2xl overflow-hidden flex flex-col justify-between transition-colors ${
        isStrongCleanComplete
          ? 'bg-white border border-teal-200/90 shadow-xs hover:border-teal-300'
          : 'bg-white border border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Top Identity + Animated Score Readout Band */}
      <div className="flex-1 flex flex-col">
        <div
          className={`p-4 sm:p-5 pb-3 space-y-2.5 ${
            isStrongCleanComplete
              ? 'bg-teal-50/25 border-b border-teal-100/70'
              : isComplete
                ? 'bg-slate-50/60 border-b border-slate-100'
                : ''
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                {listing.buildingName}
              </h2>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {[locationSubtitle, UNIT_TYPE_LABELS[listing.unitType], furnishingText]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <FlipScoreBadge
              score={effectiveScore}
              completeness={completeness}
              coveredCount={coveredCount}
              isVisible={isVisible}
              revealGeneration={revealGeneration}
            />
          </div>

          <PillarCoverageStrip completeness={completeness} pillars={pillars} />

          {severeWarnings.length > 0 && (
            <div className="flex items-start gap-1.5 pt-0.5 text-[11px] font-medium text-rose-700 leading-snug">
              <AlertTriangle
                className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600"
                aria-hidden="true"
              />
              <span>
                Watch out:{' '}
                {severeWarnings
                  .slice(0, 2)
                  .map((w) => `${w.label} (${w.key} ${w.score})`)
                  .join(' · ')}
              </span>
            </div>
          )}
        </div>

        {/* Body: Listing Title, Rent, Local S1 Verdict & Highlights */}
        <div className="px-4 sm:px-5 py-3 space-y-2">
          {listing.title.toLowerCase() !== listing.buildingName.toLowerCase() && (
            <p className="text-xs text-slate-600 leading-snug">{listing.title}</p>
          )}

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-base sm:text-lg font-mono font-bold tabular-nums text-slate-900">
              {listing.monthlyRentPhp
                ? `₱${listing.monthlyRentPhp.toLocaleString()}/mo`
                : 'Rent not listed'}
            </span>
            {priceDropPhp && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>−₱{priceDropPhp.toLocaleString()}</span>
              </span>
            )}
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {listing.floorAreaSqm ? `${listing.floorAreaSqm} sqm` : 'Area not listed'}
              {s1 ? ` · ₱${s1.pricePerSqm.toLocaleString()}/sqm` : ''}
            </span>
          </div>

          {s1 ? (
            <div className="text-xs text-slate-600 leading-snug">
              <span
                className={`font-semibold ${
                  s1.ratio <= 0.94
                    ? 'text-emerald-700'
                    : s1.ratio <= 1.07
                      ? 'text-amber-700'
                      : 'text-orange-700'
                }`}
              >
                {s1.verdict}
              </span>
              {' · '}
              {s1.pctDiff === 0
                ? `At ${shortMedianArea} median`
                : s1.pctDiff < 0
                  ? `${Math.abs(s1.pctDiff)}% below ${shortMedianArea} median`
                  : `${s1.pctDiff}% above ${shortMedianArea} median`}
              <span className="text-slate-400 font-mono tabular-nums">
                {' '}
                (₱{s1.areaMedian.toLocaleString()}/sqm)
              </span>
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              Enter sqm on tap to include Value for Money (S1)
            </div>
          )}

          {listing.highlights.length > 0 && (
            <div className="text-xs text-slate-500 leading-relaxed">
              {listing.highlights.join(' · ')}
            </div>
          )}
        </div>
      </div>

      {/* Footer: Source Verification Links + Score Livability / View Scorecard CTA */}
      <div className="px-4 sm:px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          {listing.sources.length > 1 && (
            <span className="font-semibold text-[#0F766E]">
              {listing.sources.length} portals merged
            </span>
          )}
          {listing.sources.map((src, idx) =>
            isSafeHttpUrl(src.url) ? (
              <a
                key={`${src.portal}_${idx}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#0F766E] hover:underline"
              >
                <span>{src.label}</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            ) : (
              <span key={`${src.portal}_${idx}`} className="font-medium text-slate-600">
                {src.label}
              </span>
            )
          )}
          <span>{formatRelativeAge(listing.observedAt)}</span>
        </div>

        <button
          type="button"
          disabled={anyResolving}
          onClick={() => onScoreClick(model)}
          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50 transition-colors shrink-0 cursor-pointer ${
            isComplete
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
          }`}
        >
          {isResolvingThis ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Locating...</span>
            </>
          ) : (
            <>
              <span>{isComplete ? 'View Scorecard' : 'Score Livability'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </article>
  );
}

export function DiscoverView({
  defaultCbdId,
  activeWeights,
  resolvingListingId,
  completeEvaluations,
  refreshedPreviews,
  isActive = true,
  onCbdChange,
  onScoreListing,
  onOpenCompleteEvaluation,
  onJumpToManualEvaluate,
}: DiscoverViewProps) {
  const [locationInput, setLocationInput] = useState('');
  const [maxBudgetStr, setMaxBudgetStr] = useState('30000');
  const [unitType, setUnitType] = useState<UnitType | 'any'>('any');
  const [selectedPortals, setSelectedPortals] = useState<ListingPortal[]>([
    ...DIRECT_ZERO_QUOTA_PORTALS,
  ]);
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<DiscoverSortKey>('highest_score');

  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<DiscoverListingsResponse | null>(null);
  const [liveMedian, setLiveMedian] = useState<BarangayMedianInfo>(() =>
    buildBaselineMedianInfo('Metro Manila', defaultCbdId)
  );

  // Progressive free-tier preview hydration state
  const [previewMap, setPreviewMap] = useState<Record<string, BuildingPreviewProfile>>({});
  const [hydratingKeys, setHydratingKeys] = useState<Set<string>>(() => new Set());
  const [failedKeys, setFailedKeys] = useState<Set<string>>(() => new Set());
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(() => new Set());
  const [revealGeneration, setRevealGeneration] = useState(0);

  // Anti-jump scroll safeguard when user scrolled down while preview batches resolve
  const [pinnedOrderIds, setPinnedOrderIds] = useState<string[] | null>(null);
  const [hasPendingResort, setHasPendingResort] = useState(false);

  const searchEpochRef = useRef(0);
  const hydratingRef = useRef<Set<string>>(new Set());
  const inFlightBatchesRef = useRef(0);

  const [showPasteSheet, setShowPasteSheet] = useState(false);
  const [pendingConfirmModel, setPendingConfirmModel] = useState<ResolvedDiscoverCardModel | null>(
    null
  );
  const [confirmRent, setConfirmRent] = useState<number>(20000);
  const [confirmSqm, setConfirmSqm] = useState<number>(28);

  // Auto-dismiss local modals when user navigates away from Discover tab
  useEffect(() => {
    if (!isActive) {
      setShowPasteSheet(false);
      setPendingConfirmModel(null);
    }
  }, [isActive]);

  // Merge any Evaluate-refreshed building preview updates into local previewMap
  useEffect(() => {
    const keys = Object.keys(refreshedPreviews);
    if (keys.length === 0) return;
    setPreviewMap((prev) => ({ ...prev, ...refreshedPreviews }));
  }, [refreshedPreviews]);

  // Zero-API-cost barangay median lookup whenever location or CBD changes
  useEffect(() => {
    const trimmed = locationInput.trim();
    if (trimmed.length < 2) {
      setLiveMedian(buildBaselineMedianInfo('Metro Manila', defaultCbdId));
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      fetch(
        `/api/market/barangay-median?location=${encodeURIComponent(trimmed)}&cbd=${encodeURIComponent(defaultCbdId)}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data: BarangayMedianInfo | null) => {
          if (active && data) setLiveMedian(data);
        })
        .catch(() => {
          if (active) setLiveMedian(buildBaselineMedianInfo(trimmed, defaultCbdId));
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [locationInput, defaultCbdId]);

  const activeMedian = searchResult?.barangayMedian || liveMedian;

  const togglePortal = (portal: ListingPortal) => {
    setSelectedPortals((prev) => {
      if (prev.includes(portal)) {
        return prev.length > 1 ? prev.filter((p) => p !== portal) : prev;
      }
      return [...prev, portal];
    });
  };

  const handleCardVisibilityChange = useCallback((buildingKey: string, isVisible: boolean) => {
    setVisibleKeys((prev) => {
      const has = prev.has(buildingKey);
      if (isVisible && has) return prev;
      if (!isVisible && !has) return prev;
      const next = new Set(prev);
      if (isVisible) next.add(buildingKey);
      else next.delete(buildingKey);
      return next;
    });
  }, []);

  const runDiscovery = async (overrideLocation?: string, forceRefresh = false) => {
    const loc = (overrideLocation ?? locationInput).trim();
    if (loc.length < 2) {
      setSearchError('Enter a Metro Manila neighborhood or city (e.g., Kapitolyo, BGC, Makati).');
      return;
    }
    if (overrideLocation) setLocationInput(overrideLocation);
    setSearchError(null);
    setLoading(true);
    setPinnedOrderIds(null);
    setHasPendingResort(false);
    searchEpochRef.current += 1;
    const currentEpoch = searchEpochRef.current;

    const parsedBudget = maxBudgetStr.trim() ? Number(maxBudgetStr) : null;
    const validBudget =
      parsedBudget && !Number.isNaN(parsedBudget) && parsedBudget >= 3000 ? parsedBudget : null;

    try {
      const resp = await fetch('/api/listings/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location: loc,
          maxBudgetPhp: validBudget,
          unitType,
          portals: selectedPortals,
          targetCbdId: defaultCbdId,
          forceRefresh,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (currentEpoch !== searchEpochRef.current) return;

      if (data?.barangayMedian) {
        setLiveMedian(data.barangayMedian);
      }

      if (!resp.ok) {
        setSearchError(
          data?.error ||
            'Could not fetch live portal listings right now. Try pasting a listing or scoring a building directly.'
        );
        setLoading(false);
        return;
      }

      const typed = data as DiscoverListingsResponse;
      // Seed previewMap with any already-warm 30-day cached building previews attached by server
      const seededPreviews: Record<string, BuildingPreviewProfile> = {};
      if (!forceRefresh) {
        for (const item of typed.listings || []) {
          if (item.previewProfile) {
            seededPreviews[item.previewProfile.buildingKey] = item.previewProfile;
          }
        }
      }

      hydratingRef.current = new Set();
      setHydratingKeys(new Set());
      setFailedKeys(new Set());
      setPreviewMap((prev) =>
        forceRefresh ? { ...refreshedPreviews } : { ...prev, ...seededPreviews, ...refreshedPreviews }
      );
      setSearchResult(typed);
      setRevealGeneration((g) => g + 1);
    } catch (err) {
      if (currentEpoch !== searchEpochRef.current) return;
      setSearchError(
        err instanceof Error ? err.message : 'Network error while searching rental portals.'
      );
    } finally {
      if (currentEpoch === searchEpochRef.current) {
        setLoading(false);
      }
    }
  };

  // Lookup complete (6/6) evaluations by listingId or canonical buildingKey
  const completeEvalLookup = useMemo(() => {
    const byListingId = new Map<string, RentalEvaluation>();
    const byBuildingKey = new Map<string, RentalEvaluation>();
    for (const entry of completeEvaluations) {
      if (entry.listingId && !byListingId.has(entry.listingId)) {
        byListingId.set(entry.listingId, entry.evaluation);
      }
      if (entry.buildingKey && !byBuildingKey.has(entry.buildingKey)) {
        byBuildingKey.set(entry.buildingKey, entry.evaluation);
      }
    }
    return { byListingId, byBuildingKey };
  }, [completeEvaluations]);

  // Viewport-first progressive preview hydration queue (4-6 unique buildings per batch)
  useEffect(() => {
    if (!searchResult || searchResult.listings.length === 0) return;
    if (inFlightBatchesRef.current >= 1) return;

    // Collect unique uncached buildings from current search results
    const uniqueCandidates = new Map<
      string,
      { buildingName: string; barangay: string; city: string; isVisible: boolean }
    >();

    for (const item of searchResult.listings) {
      const bKey =
        item.buildingKey || computeBuildingPreviewKey(item.buildingName, item.city || item.barangay);
      if (previewMap[bKey]) continue;
      if (hydratingRef.current.has(bKey)) continue;
      if (failedKeys.has(bKey)) continue;
      if (completeEvalLookup.byListingId.has(item.id) || completeEvalLookup.byBuildingKey.has(bKey)) {
        continue;
      }

      const existing = uniqueCandidates.get(bKey);
      const isVis = visibleKeys.has(bKey);
      if (!existing || (isVis && !existing.isVisible)) {
        uniqueCandidates.set(bKey, {
          buildingName: item.buildingName,
          barangay: item.barangay,
          city: item.city,
          isVisible: isVis,
        });
      }
    }

    if (uniqueCandidates.size === 0) return;

    // Prioritize visible cards first, then quietly hydrate remaining off-screen cards in small batches
    const ordered = Array.from(uniqueCandidates.entries()).sort((a, b) => {
      if (a[1].isVisible === b[1].isVisible) return 0;
      return a[1].isVisible ? -1 : 1;
    });
    const batch = ordered.slice(0, 5);
    if (batch.length === 0) return;

    const batchKeys = batch.map(([k]) => k);
    const epoch = searchEpochRef.current;

    inFlightBatchesRef.current += 1;
    batchKeys.forEach((k) => hydratingRef.current.add(k));
    setHydratingKeys(new Set(hydratingRef.current));

    // If the user has scrolled past the top while hydrating under Highest Score sort, lock visual order to avoid jarring jumps
    const shouldPinOrder =
      typeof window !== 'undefined' && window.scrollY > 360 && sortBy === 'highest_score';

    fetch('/api/listings/previews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: batch.map(([, meta]) => ({
          buildingName: meta.buildingName,
          barangay: meta.barangay,
          city: meta.city,
        })),
      }),
    })
      .then(async (resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return (await resp.json()) as { previews?: Record<string, BuildingPreviewProfile> };
      })
      .then((data) => {
        if (epoch !== searchEpochRef.current) return;
        const returned = data.previews || {};
        if (Object.keys(returned).length > 0) {
          if (shouldPinOrder) {
            setHasPendingResort(true);
          }
          setPreviewMap((prev) => ({ ...prev, ...returned }));
        }
        // Mark any requested key that did not come back as failed for this session
        const missing = batchKeys.filter((k) => !returned[k]);
        if (missing.length > 0) {
          setFailedKeys((prev) => {
            const next = new Set(prev);
            missing.forEach((k) => next.add(k));
            return next;
          });
        }
      })
      .catch(() => {
        if (epoch !== searchEpochRef.current) return;
        setFailedKeys((prev) => {
          const next = new Set(prev);
          batchKeys.forEach((k) => next.add(k));
          return next;
        });
      })
      .finally(() => {
        inFlightBatchesRef.current = Math.max(0, inFlightBatchesRef.current - 1);
        batchKeys.forEach((k) => hydratingRef.current.delete(k));
        if (epoch === searchEpochRef.current) {
          setHydratingKeys(new Set(hydratingRef.current));
        }
      });
  }, [searchResult, previewMap, visibleKeys, failedKeys, completeEvalLookup, sortBy]);

  // Build fully resolved card view-models with per-listing local medians, 4/6 previews, and 6/6 complete matches
  const resolvedModels = useMemo<ResolvedDiscoverCardModel[]>(() => {
    const items = searchResult?.listings || [];
    return items.map((listing) => {
      const buildingKey =
        listing.buildingKey ||
        computeBuildingPreviewKey(
          listing.buildingName,
          `${listing.barangay || ''} ${listing.city || ''}`.trim()
        );

      const localMedianRate = listing.localMedianPhpPerSqm ?? activeMedian.medianPhpPerSqm;
      const localMedianLabel =
        listing.localMedianArea || listing.barangay || listing.city || activeMedian.displayArea;
      const localMedianSampleSize = listing.localMedianSampleSize ?? activeMedian.sampleSize;
      const localMedianConfidence = listing.localMedianConfidence ?? activeMedian.confidence;

      const s1 = computeS1Preview(listing.monthlyRentPhp, listing.floorAreaSqm, localMedianRate);
      const priceDropPhp =
        listing.previousRentPhp &&
        listing.monthlyRentPhp &&
        listing.previousRentPhp > listing.monthlyRentPhp
          ? listing.previousRentPhp - listing.monthlyRentPhp
          : null;
      const pricePerSqm =
        listing.monthlyRentPhp && listing.floorAreaSqm && listing.floorAreaSqm > 0
          ? Math.round(listing.monthlyRentPhp / listing.floorAreaSqm)
          : null;

      // Check if this listing has a Complete (6/6) evaluation from current session or Saved shortlist
      const matchedEval =
        completeEvalLookup.byListingId.get(listing.id) ||
        completeEvalLookup.byBuildingKey.get(buildingKey) ||
        null;

      if (matchedEval) {
        // Compute live 6-pillar scorecard using the listing's rent/sqm if available + active weights
        const evalForListing: RentalEvaluation =
          listing.monthlyRentPhp && listing.floorAreaSqm
            ? {
                ...matchedEval,
                monthlyRentPhp: listing.monthlyRentPhp,
                floorAreaSqm: listing.floorAreaSqm,
                areaMedianPricePerSqm: localMedianRate,
              }
            : matchedEval;
        const sc = computeLivableScorecard(evalForListing, activeWeights);
        const pillars: Record<PillarKey, number | null> = {
          S1: sc.pillars.S1.score,
          S2: sc.pillars.S2.score,
          S3: sc.pillars.S3.score,
          S4: sc.pillars.S4.score,
          S5: sc.pillars.S5.score,
          S6: sc.pillars.S6.score,
        };

        return {
          listing,
          buildingKey,
          localMedianRate,
          localMedianLabel,
          localMedianSampleSize,
          localMedianConfidence,
          s1,
          completeness: 'complete',
          effectiveScore: sc.livableIndex,
          coveredCount: sc.availablePillarCount,
          pillars,
          completeScorecard: sc,
          matchedEval,
          priceDropPhp,
          pricePerSqm,
        };
      }

      const preview = previewMap[buildingKey] || listing.previewProfile || null;
      const weighted = computeWeightedPreviewScore({
        s1Score: s1?.estimatedS1Score ?? null,
        preview,
        weights: activeWeights,
      });

      const isHydratingThis = hydratingKeys.has(buildingKey);
      const isPendingHydration = !preview && !failedKeys.has(buildingKey);

      let completeness: DiscoverCompletenessState;
      if (preview && weighted.score !== null) {
        completeness = 'estimated';
      } else if (isHydratingThis || isPendingHydration) {
        completeness = 'calculating';
      } else if (weighted.score !== null) {
        completeness = 'estimated';
      } else {
        completeness = 'incomplete';
      }

      return {
        listing,
        buildingKey,
        localMedianRate,
        localMedianLabel,
        localMedianSampleSize,
        localMedianConfidence,
        s1,
        completeness,
        effectiveScore: weighted.score,
        coveredCount: weighted.coveredCount,
        pillars: weighted.pillars,
        completeScorecard: null,
        matchedEval: null,
        priceDropPhp,
        pricePerSqm,
      };
    });
  }, [
    searchResult,
    activeMedian,
    completeEvalLookup,
    activeWeights,
    previewMap,
    hydratingKeys,
    failedKeys,
  ]);

  // Apply sorting (Complete-first on Highest Score default; pure price/value order on explicit price sorts)
  const freshSortedModels = useMemo(() => {
    const wrapped = resolvedModels.map((m) => ({
      listing: m,
      completeness: m.completeness,
      effectiveScore: m.effectiveScore,
      s1Score: m.s1?.estimatedS1Score ?? null,
      monthlyRentPhp: m.listing.monthlyRentPhp,
      pricePerSqm: m.pricePerSqm,
      priceDropPhp: m.priceDropPhp,
    }));
    return sortDiscoverItems(wrapped, sortBy).map((w) => w.listing);
  }, [resolvedModels, sortBy]);

  // Clear stale scroll pin whenever the user's completed evaluations set changes
  const completeEvalSignature = useMemo(
    () =>
      completeEvaluations
        .map((e) => `${e.listingId || ''}:${e.buildingKey}:${e.evaluation.updatedAt || ''}`)
        .sort()
        .join('|'),
    [completeEvaluations]
  );

  useEffect(() => {
    setPinnedOrderIds(null);
    setHasPendingResort(false);
  }, [completeEvalSignature]);

  // Capture pinned order ONLY for non-complete cards if scrolled down while background batches finish
  useEffect(() => {
    if (hasPendingResort && !pinnedOrderIds && freshSortedModels.length > 0) {
      setPinnedOrderIds(
        freshSortedModels
          .filter((m) => m.completeness !== 'complete')
          .map((m) => m.listing.id)
      );
    }
  }, [hasPendingResort, pinnedOrderIds, freshSortedModels]);

  // Complete (6/6) cards ALWAYS stay strictly live-sorted; only Estimated/Calculating cards respect scroll pins
  const displayedModels = useMemo(() => {
    const keyed = freshSortedModels.map((m) => ({
      id: m.listing.id,
      completeness: m.completeness,
      model: m,
    }));
    return applyDiscoverDisplayOrder(keyed, pinnedOrderIds, sortBy).map((k) => k.model);
  }, [freshSortedModels, pinnedOrderIds, sortBy]);

  const completeModels = useMemo(
    () => displayedModels.filter((m) => m.completeness === 'complete'),
    [displayedModels]
  );
  const nonCompleteModels = useMemo(
    () => displayedModels.filter((m) => m.completeness !== 'complete'),
    [displayedModels]
  );
  const showGroupedSections =
    sortBy === 'highest_score' && completeModels.length > 0 && nonCompleteModels.length > 0;

  const activeEstimatingCount = useMemo(
    () => resolvedModels.filter((m) => m.completeness === 'calculating').length,
    [resolvedModels]
  );

  const handleCardScoreClick = (model: ResolvedDiscoverCardModel) => {
    const { listing } = model;
    if (!listing.monthlyRentPhp || !listing.floorAreaSqm) {
      setConfirmRent(listing.monthlyRentPhp || 20000);
      setConfirmSqm(listing.floorAreaSqm || 28);
      setPendingConfirmModel(model);
      return;
    }

    const primarySource = listing.sources[0];
    const payload: ListingHandoffPayload = {
      buildingName: listing.buildingName,
      barangay: listing.barangay,
      city: listing.city,
      monthlyRentPhp: listing.monthlyRentPhp,
      floorAreaSqm: listing.floorAreaSqm,
      unitType: listing.unitType,
      targetCbdId: defaultCbdId,
      sourcePortal: primarySource?.portal || 'other',
      sourceListingUrl: primarySource?.url || null,
      areaMedianPhpPerSqm: model.localMedianRate,
      medianSampleSize: model.localMedianSampleSize,
      medianConfidence: model.localMedianConfidence,
    };

    if (model.completeness === 'complete' && model.matchedEval && onOpenCompleteEvaluation) {
      onOpenCompleteEvaluation(model.matchedEval, payload, listing.id);
      return;
    }

    void onScoreListing(payload, listing.id);
  };

  return (
    <div className="space-y-5">
      {/* Location-First Discovery Hero Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Find &amp; Score Metro Manila Rentals
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Search live PH portals with instant 4-of-6 livability previews, then tap any unit for a full 6-pillar audit.
            </p>
          </div>
          <div className="flex items-baseline justify-between sm:block sm:text-right rounded-xl bg-slate-50 sm:bg-transparent px-3 py-2 sm:p-0 border border-slate-100 sm:border-0 shrink-0">
            {!searchResult && locationInput.trim().length < 2 ? (
              <>
                <div className="text-[11px] font-medium text-slate-500">
                  Metro Manila Typical
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                  ₱850–₱1,200/sqm
                  <span className="font-sans font-normal text-[11px] text-slate-500 ml-1.5 hidden sm:inline">
                    · Select area for local median
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="text-[11px] font-medium text-slate-500">
                  30d Median · {activeMedian.displayArea.split(',')[0]}
                </div>
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                  ₱{activeMedian.medianPhpPerSqm.toLocaleString()}/sqm
                  <span className="font-sans font-normal text-[11px] text-slate-500 ml-1.5">
                    {activeMedian.confidence === 'verified'
                      ? `· ${activeMedian.sampleSize} listings`
                      : activeMedian.confidence === 'preliminary'
                        ? `· Prelim (${activeMedian.sampleSize})`
                        : '· Baseline'}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Main Search Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runDiscovery();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <AreaAutocompleteInput
            value={locationInput}
            disabled={loading}
            onChange={setLocationInput}
            onSelectArea={(area) => {
              void runDiscovery(area);
            }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                showFilters
                  ? 'border-[#0F766E] bg-teal-50 text-[#0F766E]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              <span>Filters</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Searching...</span>
                </>
              ) : (
                <span>Find Rentals</span>
              )}
            </button>
          </div>
        </form>

        {/* Collapsible Filter Controls */}
        {showFilters && (
          <div className="pt-3 pb-1 border-t border-slate-100 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Max Monthly Rent
                </span>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-xs font-mono font-semibold text-slate-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={3000}
                    step={1000}
                    value={maxBudgetStr}
                    onChange={(e) => setMaxBudgetStr(e.target.value)}
                    placeholder="Any budget"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 pl-7 pr-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Unit Type
                </span>
                <select
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value as UnitType | 'any')}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="any">Any Condo / Apartment</option>
                  <option value="studio">Studio</option>
                  <option value="1br">1 Bedroom (1BR)</option>
                  <option value="2br">2 Bedroom (2BR)</option>
                  <option value="3br_plus">3BR+</option>
                  <option value="house">House / Townhouse</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Target Work CBD
                </span>
                <select
                  value={defaultCbdId}
                  onChange={(e) => onCbdChange(e.target.value as CbdId)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                >
                  {METRO_MANILA_CBDS.map((cbd) => (
                    <option key={cbd.id} value={cbd.id}>
                      {cbd.shortName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Direct Live Portals (zero search quota) */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Direct Live Portals
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {DIRECT_PORTAL_OPTIONS.map((p) => {
                  const active = selectedPortals.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePortal(p.id)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Opt-In Web-Indexed Portals + Client-Browser Open & Paste Shortcuts */}
            <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Opt-In Web-Indexed Portals
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {OPT_IN_PORTAL_OPTIONS.map((p) => {
                    const active = selectedPortals.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePortal(p.id)}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Browse &amp; Paste Directly
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {buildExternalPortalSearchUrls(
                    locationInput.trim() || 'Metro Manila',
                    maxBudgetStr.trim() && Number(maxBudgetStr) >= 3000
                      ? Number(maxBudgetStr)
                      : null
                  ).map((shortcut) => (
                    <a
                      key={shortcut.portal}
                      href={shortcut.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>{shortcut.label}</span>
                      <ExternalLink className="w-3 h-3 text-slate-500" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quick Metro Manila Areas (label cleanly above chips) + Facebook Paste / Manual Building Shortcuts */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-end justify-between gap-3.5">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Popular Areas
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_AREAS.map((area) => {
                const isSelected =
                  locationInput.trim().length > 0 &&
                  locationInput.trim().toLowerCase() === area.toLowerCase();
                return (
                  <button
                    key={area}
                    type="button"
                    disabled={loading}
                    onClick={() => void runDiscovery(area)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {area.split(',')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPasteSheet(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span>Paste FB Listing</span>
            </button>
            <button
              type="button"
              onClick={onJumpToManualEvaluate}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-200/80 bg-teal-50/50 px-3.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50 whitespace-nowrap cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Score a Building</span>
            </button>
          </div>
        </div>
      </section>

      {/* Error / Quota Alert with Instant Fallbacks */}
      {searchError && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs sm:text-sm text-amber-950 space-y-3"
        >
          <p className="leading-relaxed">{searchError}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runDiscovery()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Portal Search</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPasteSheet(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/60 cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Paste FB Listing</span>
            </button>
            <button
              type="button"
              onClick={onJumpToManualEvaluate}
              className="min-h-[44px] inline-flex items-center rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/60 cursor-pointer"
            >
              Score a Building
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton State */}
      {loading && (
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 text-xs font-medium text-teal-900 bg-teal-50/80 border border-teal-200/70 rounded-xl px-4 py-3">
            <Loader2 className="w-4 h-4 animate-spin text-[#0F766E] shrink-0" aria-hidden="true" />
            <span>
              Searching {selectedPortals.map((p) => PORTAL_LABELS[p]).join(', ')} for rentals in{' '}
              <strong>{locationInput}</strong>...
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 animate-pulse"
              >
                <div className="h-3 w-32 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="h-4 w-1/2 bg-slate-100 rounded" />
                <div className="h-10 w-full bg-slate-100 rounded-xl mt-2" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Results Feed */}
      {!loading && searchResult && (
        <section className="space-y-4">
          {searchResult.warning && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900">
              {searchResult.warning}
            </div>
          )}

          {/* Results Toolbar: Provenance + Freshness + Anti-Jump Re-sort + Sort */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
              <span>
                <strong className="text-slate-900">
                  {displayedModels.length} listing{displayedModels.length === 1 ? '' : 's'}
                </strong>{' '}
                in {searchResult.queryLocation} ·{' '}
                {searchResult.cached
                  ? `Cached ${formatRelativeAge(searchResult.cachedAt)}`
                  : 'Live search'}
                {searchResult.isSoftStale ? ' · May have moved' : ''}
                {activeEstimatingCount > 0
                  ? ` · Estimating ${activeEstimatingCount} remaining`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => void runDiscovery(searchResult.queryLocation, true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 rounded-xl font-semibold text-[#0F766E] hover:bg-teal-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>

            {displayedModels.length > 1 && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as DiscoverSortKey);
                    setPinnedOrderIds(null);
                    setHasPendingResort(false);
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="highest_score">Highest Score (Complete First)</option>
                  <option value="best_value">Best Value (Local S1)</option>
                  <option value="lowest_rent">Lowest Monthly Rent</option>
                  <option value="lowest_sqm">Lowest ₱/sqm</option>
                  <option value="price_drops">Price Drops First</option>
                </select>
              </div>
            )}
          </div>

          {/* Sticky visible re-sort cue whenever background Estimated previews finish while scrolled down */}
          {hasPendingResort && sortBy === 'highest_score' && (
            <div className="sticky top-16 z-20 flex justify-center pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  setPinnedOrderIds(null);
                  setHasPendingResort(false);
                }}
                className="pointer-events-auto min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 text-xs font-semibold text-white shadow-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Estimated scores updated · Re-sort</span>
              </button>
            </div>
          )}

          {displayedModels.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
              <div className="text-sm font-bold text-slate-900">
                No indexed listings matched those exact filters
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Try broadening your neighborhood name or raising the budget cap—or paste any listing directly from Facebook Marketplace.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPasteSheet(true)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Paste FB Listing</span>
                </button>
                <button
                  type="button"
                  onClick={onJumpToManualEvaluate}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <span>Score a Building</span>
                </button>
              </div>
            </div>
          ) : showGroupedSections ? (
            <div className="space-y-6">
              {/* Section 1: Complete 6/6 Evaluations pinned first on top */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2 border-b border-teal-200/80 pb-2">
                  <h3 className="text-xs font-semibold text-[#0F766E]">
                    Complete Evaluations ({completeModels.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    All 6 pillars verified · sorted highest first
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {completeModels.map((model) => (
                    <DiscoverListingCard
                      key={model.listing.id}
                      model={model}
                      isResolvingThis={resolvingListingId === model.listing.id}
                      anyResolving={Boolean(resolvingListingId)}
                      revealGeneration={revealGeneration}
                      onVisibilityChange={handleCardVisibilityChange}
                      onScoreClick={handleCardScoreClick}
                    />
                  ))}
                </div>
              </div>

              {/* Section 2: Estimated 4/6 Free Previews below */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
                  <h3 className="text-xs font-semibold text-slate-700">
                    Estimated Previews ({nonCompleteModels.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    4 of 6 free pillars · tap any card for S4 Amenities &amp; S5 Reviews
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {nonCompleteModels.map((model) => (
                    <DiscoverListingCard
                      key={model.listing.id}
                      model={model}
                      isResolvingThis={resolvingListingId === model.listing.id}
                      anyResolving={Boolean(resolvingListingId)}
                      revealGeneration={revealGeneration}
                      onVisibilityChange={handleCardVisibilityChange}
                      onScoreClick={handleCardScoreClick}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedModels.map((model) => (
                <DiscoverListingCard
                  key={model.listing.id}
                  model={model}
                  isResolvingThis={resolvingListingId === model.listing.id}
                  anyResolving={Boolean(resolvingListingId)}
                  revealGeneration={revealGeneration}
                  onVisibilityChange={handleCardVisibilityChange}
                  onScoreClick={handleCardScoreClick}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Zero-State Compact Highlights Carousel before First Search */}
      {!loading && !searchResult && !searchError && (
        <DiscoveryHighlightsCarousel isActive={isActive} />
      )}

      {/* Paste Facebook / External Listing Bottom Sheet */}
      {showPasteSheet && (
        <PasteListingSheet
          targetCbdId={defaultCbdId}
          resolving={Boolean(resolvingListingId)}
          onClose={() => setShowPasteSheet(false)}
          onSubmitForScoring={async (payload) => {
            await onScoreListing(payload, 'paste_import');
            setShowPasteSheet(false);
          }}
        />
      )}

      {/* Quick Confirmation Modal when a discovered listing is missing rent or sqm */}
      {pendingConfirmModel && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => setPendingConfirmModel(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Confirm Missing Unit Details
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {pendingConfirmModel.listing.buildingName} did not list both rent and floor area on the portal. Confirm them so Pillar S1 is accurate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirmModel(null)}
                aria-label="Close unit details dialog"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Monthly Rent (₱)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={500}
                  value={confirmRent}
                  onChange={(e) => {
                    const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    if (e.target.value !== String(next)) e.target.value = String(next);
                    setConfirmRent(next);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Floor Area (sqm)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={confirmSqm}
                  onChange={(e) => {
                    const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    if (e.target.value !== String(next)) e.target.value = String(next);
                    setConfirmSqm(next);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
            </div>

            {(confirmRent <= 0 || confirmSqm <= 0) && (
              <p className="text-xs text-amber-700">
                Enter a monthly rent and floor area greater than 0 to calculate Value for Money.
              </p>
            )}

            <button
              type="button"
              disabled={Boolean(resolvingListingId) || confirmRent <= 0 || confirmSqm <= 0}
              onClick={() => {
                const targetModel = pendingConfirmModel;
                const target = targetModel.listing;
                const primarySource = target.sources[0];
                const payload: ListingHandoffPayload = {
                  buildingName: target.buildingName,
                  barangay: target.barangay,
                  city: target.city,
                  monthlyRentPhp: confirmRent,
                  floorAreaSqm: confirmSqm,
                  unitType: target.unitType,
                  targetCbdId: defaultCbdId,
                  sourcePortal: primarySource?.portal || 'other',
                  sourceListingUrl: primarySource?.url || null,
                  areaMedianPhpPerSqm: targetModel.localMedianRate,
                  medianSampleSize: targetModel.localMedianSampleSize,
                  medianConfidence: targetModel.localMedianConfidence,
                };
                setPendingConfirmModel(null);
                if (
                  targetModel.completeness === 'complete' &&
                  targetModel.matchedEval &&
                  onOpenCompleteEvaluation
                ) {
                  onOpenCompleteEvaluation(targetModel.matchedEval, payload, target.id);
                } else {
                  void onScoreListing(payload, target.id);
                }
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Locate &amp; Score Livability</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
