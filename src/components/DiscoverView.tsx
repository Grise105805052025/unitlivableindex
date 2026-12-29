import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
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
  buildBaselineMedianInfo,
  buildExternalPortalSearchUrls,
  computeS1Preview,
  DIRECT_ZERO_QUOTA_PORTALS,
  FURNISHING_LABELS,
  OPT_IN_WEB_INDEX_PORTALS,
  PORTAL_LABELS,
  UNIT_TYPE_LABELS,
  type BarangayMedianInfo,
  type DiscoveredListing,
  type DiscoverListingsResponse,
  type ListingPortal,
  type UnitType,
} from '../lib/listings';
import type { CbdId } from '../lib/scoring';
import { AreaAutocompleteInput } from './AreaAutocompleteInput';
import { DiscoveryHighlightsCarousel } from './DiscoveryHighlightsCarousel';
import { PasteListingSheet, type ListingHandoffPayload } from './PasteListingSheet';

interface DiscoverViewProps {
  defaultCbdId: CbdId;
  resolvingListingId: string | null;
  isActive?: boolean;
  onCbdChange: (cbdId: CbdId) => void;
  onScoreListing: (payload: ListingHandoffPayload, listingId?: string) => Promise<void>;
  onJumpToManualEvaluate: () => void;
}

type SortKey = 'best_value' | 'lowest_rent' | 'lowest_sqm' | 'price_drops';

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

export function DiscoverView({
  defaultCbdId,
  resolvingListingId,
  isActive = true,
  onCbdChange,
  onScoreListing,
  onJumpToManualEvaluate,
}: DiscoverViewProps) {
  const [locationInput, setLocationInput] = useState('');
  const [maxBudgetStr, setMaxBudgetStr] = useState('30000');
  const [unitType, setUnitType] = useState<UnitType | 'any'>('any');
  const [selectedPortals, setSelectedPortals] = useState<ListingPortal[]>([
    ...DIRECT_ZERO_QUOTA_PORTALS,
  ]);
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('best_value');

  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<DiscoverListingsResponse | null>(null);
  const [liveMedian, setLiveMedian] = useState<BarangayMedianInfo>(() =>
    buildBaselineMedianInfo('Metro Manila', defaultCbdId)
  );

  const [showPasteSheet, setShowPasteSheet] = useState(false);
  const [pendingConfirmListing, setPendingConfirmListing] = useState<DiscoveredListing | null>(null);
  const [confirmRent, setConfirmRent] = useState<number>(20000);
  const [confirmSqm, setConfirmSqm] = useState<number>(28);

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

  const runDiscovery = async (overrideLocation?: string, forceRefresh = false) => {
    const loc = (overrideLocation ?? locationInput).trim();
    if (loc.length < 2) {
      setSearchError('Enter a Metro Manila neighborhood or city (e.g., Kapitolyo, BGC, Makati).');
      return;
    }
    if (overrideLocation) setLocationInput(overrideLocation);
    setSearchError(null);
    setLoading(true);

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

      setSearchResult(data as DiscoverListingsResponse);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Network error while searching rental portals.'
      );
    } finally {
      setLoading(false);
    }
  };

  const sortedListings = useMemo(() => {
    const items = searchResult?.listings ? [...searchResult.listings] : [];
    const medianRate = activeMedian.medianPhpPerSqm;

    return items.sort((a, b) => {
      if (sortBy === 'lowest_rent') {
        return (a.monthlyRentPhp ?? 9999999) - (b.monthlyRentPhp ?? 9999999);
      }
      if (sortBy === 'lowest_sqm') {
        const ra =
          a.monthlyRentPhp && a.floorAreaSqm ? a.monthlyRentPhp / a.floorAreaSqm : 9999999;
        const rb =
          b.monthlyRentPhp && b.floorAreaSqm ? b.monthlyRentPhp / b.floorAreaSqm : 9999999;
        return ra - rb;
      }
      if (sortBy === 'price_drops') {
        const dropA = a.previousRentPhp && a.monthlyRentPhp ? a.previousRentPhp - a.monthlyRentPhp : -1;
        const dropB = b.previousRentPhp && b.monthlyRentPhp ? b.previousRentPhp - b.monthlyRentPhp : -1;
        return dropB - dropA;
      }
      // best_value: highest estimated S1 first
      const s1a = computeS1Preview(a.monthlyRentPhp, a.floorAreaSqm, medianRate)?.estimatedS1Score ?? -1;
      const s1b = computeS1Preview(b.monthlyRentPhp, b.floorAreaSqm, medianRate)?.estimatedS1Score ?? -1;
      return s1b - s1a;
    });
  }, [searchResult, sortBy, activeMedian.medianPhpPerSqm]);

  const handleCardScoreClick = (listing: DiscoveredListing) => {
    if (!listing.monthlyRentPhp || !listing.floorAreaSqm) {
      setConfirmRent(listing.monthlyRentPhp || 20000);
      setConfirmSqm(listing.floorAreaSqm || 28);
      setPendingConfirmListing(listing);
      return;
    }

    const primarySource = listing.sources[0];
    void onScoreListing(
      {
        buildingName: listing.buildingName,
        barangay: listing.barangay,
        city: listing.city,
        monthlyRentPhp: listing.monthlyRentPhp,
        floorAreaSqm: listing.floorAreaSqm,
        unitType: listing.unitType,
        targetCbdId: defaultCbdId,
        sourcePortal: primarySource?.portal || 'other',
        sourceListingUrl: primarySource?.url || null,
        areaMedianPhpPerSqm: activeMedian.medianPhpPerSqm,
        medianSampleSize: activeMedian.sampleSize,
        medianConfidence: activeMedian.confidence,
      },
      listing.id
    );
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
              Search live PH portals or paste a Facebook listing, then audit any unit with a 0–100 UN?T Score.
            </p>
          </div>
          <div className="flex items-baseline justify-between sm:block sm:text-right rounded-xl bg-slate-50 sm:bg-transparent px-3 py-2 sm:p-0 border border-slate-100 sm:border-0 shrink-0">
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
              className={`min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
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
              className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap"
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
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Max Monthly Rent (₱)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={3000}
                  step={1000}
                  value={maxBudgetStr}
                  onChange={(e) => setMaxBudgetStr(e.target.value)}
                  placeholder="Any budget"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                />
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
                      {cbd.name}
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
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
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
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-3.5">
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
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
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
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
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
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPasteSheet(true)}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
              <span>Paste Facebook Listing</span>
            </button>
            <button
              type="button"
              onClick={onJumpToManualEvaluate}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Score a Specific Building</span>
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
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Portal Search</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPasteSheet(true)}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/60"
            >
              <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Paste Facebook / Portal Post</span>
            </button>
            <button
              type="button"
              onClick={onJumpToManualEvaluate}
              className="min-h-[36px] inline-flex items-center rounded-lg border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/60"
            >
              Evaluate Building Directly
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

          {/* Results Toolbar: Provenance + Freshness + Sort */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              <strong className="text-slate-900">
                {sortedListings.length} listing{sortedListings.length === 1 ? '' : 's'}
              </strong>{' '}
              in {searchResult.queryLocation} ·{' '}
              {searchResult.cached
                ? `Cached ${formatRelativeAge(searchResult.cachedAt)}`
                : 'Live search'}{' '}
              {searchResult.isSoftStale ? '· May have moved' : ''}
              <button
                type="button"
                onClick={() => void runDiscovery(searchResult.queryLocation, true)}
                className="ml-2 inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>

            {sortedListings.length > 1 && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="best_value">Best Value (Est. S1)</option>
                  <option value="lowest_rent">Lowest Monthly Rent</option>
                  <option value="lowest_sqm">Lowest PHP/sqm</option>
                  <option value="price_drops">Price Drops First</option>
                </select>
              </div>
            )}
          </div>

          {sortedListings.length === 0 ? (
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
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Paste Facebook Listing</span>
                </button>
                <button
                  type="button"
                  onClick={onJumpToManualEvaluate}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Evaluate a Building Directly</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sortedListings.map((listing) => {
                const s1 = computeS1Preview(
                  listing.monthlyRentPhp,
                  listing.floorAreaSqm,
                  activeMedian.medianPhpPerSqm
                );
                const priceDrop =
                  listing.previousRentPhp &&
                  listing.monthlyRentPhp &&
                  listing.previousRentPhp > listing.monthlyRentPhp
                    ? listing.previousRentPhp - listing.monthlyRentPhp
                    : null;
                const isResolvingThis = resolvingListingId === listing.id;
                const furnishingText = FURNISHING_LABELS[listing.furnishing];

                return (
                  <article
                    key={listing.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="text-base font-bold text-slate-900 leading-snug">
                            {listing.buildingName}
                          </h2>

                          {s1 && (
                            <div className="flex items-baseline gap-1 shrink-0">
                              <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                                S1
                              </span>
                              <span
                                className={`text-lg font-mono font-bold tabular-nums leading-none ${
                                  s1.estimatedS1Score >= 75
                                    ? 'text-emerald-700'
                                    : s1.estimatedS1Score >= 50
                                      ? 'text-amber-700'
                                      : 'text-orange-700'
                                }`}
                              >
                                {s1.estimatedS1Score}
                              </span>
                            </div>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {[
                            listing.barangay +
                              (listing.city && !listing.barangay.toLowerCase().includes(listing.city.toLowerCase())
                                ? `, ${listing.city}`
                                : ''),
                            UNIT_TYPE_LABELS[listing.unitType],
                            furnishingText,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>

                        {listing.title.toLowerCase() !== listing.buildingName.toLowerCase() && (
                          <p className="text-xs text-slate-600 leading-snug">
                            {listing.title}
                          </p>
                        )}
                      </div>

                      {/* Rent, Floor Area & Instant S1 Value Readout */}
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-base sm:text-lg font-mono font-bold tabular-nums text-slate-900">
                          {listing.monthlyRentPhp
                            ? `PHP ${listing.monthlyRentPhp.toLocaleString()}/mo`
                            : 'Rent not listed'}
                        </span>
                        {priceDrop && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>−PHP {priceDrop.toLocaleString()}</span>
                          </span>
                        )}
                        <span className="text-xs font-mono tabular-nums text-slate-600">
                          {listing.floorAreaSqm ? `${listing.floorAreaSqm} sqm` : 'Area not listed'}
                          {s1 ? ` · PHP ${s1.pricePerSqm.toLocaleString()}/sqm` : ''}
                        </span>
                      </div>

                      {s1 ? (
                        <div className="text-xs text-slate-600">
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
                            ? 'At area median'
                            : s1.pctDiff < 0
                              ? `${Math.abs(s1.pctDiff)}% below median`
                              : `${s1.pctDiff}% above median`}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          Enter sqm on tap to compute Value for Money (S1)
                        </div>
                      )}

                      {listing.highlights.length > 0 && (
                        <div className="text-xs text-slate-500">
                          {listing.highlights.join(' · ')}
                        </div>
                      )}
                    </div>

                    {/* Footer: Source Verification Links + Score Livability CTA */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        {listing.sources.length > 1 && (
                          <span className="font-semibold text-[#0F766E]">
                            {listing.sources.length} portals merged
                          </span>
                        )}
                        {listing.sources.map((src, idx) =>
                          src.url ? (
                            <a
                              key={`${src.portal}_${idx}`}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-[#0F766E] hover:underline"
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
                        <span>· {formatRelativeAge(listing.observedAt)}</span>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(resolvingListingId)}
                        onClick={() => handleCardScoreClick(listing)}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors shrink-0"
                      >
                        {isResolvingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            <span>Locating...</span>
                          </>
                        ) : (
                          <>
                            <span>Score Livability</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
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
      {pendingConfirmListing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
          onClick={() => setPendingConfirmListing(null)}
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
                  {pendingConfirmListing.buildingName} did not list both rent and floor area on the portal. Confirm them so Pillar S1 is accurate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirmListing(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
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
                  min={1000}
                  step={500}
                  value={confirmRent}
                  onChange={(e) => setConfirmRent(Math.max(1000, Number(e.target.value) || 1000))}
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
                  min={6}
                  step={1}
                  value={confirmSqm}
                  onChange={(e) => setConfirmSqm(Math.max(6, Number(e.target.value) || 6))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={Boolean(resolvingListingId)}
              onClick={() => {
                const target = pendingConfirmListing;
                const primarySource = target.sources[0];
                setPendingConfirmListing(null);
                void onScoreListing(
                  {
                    buildingName: target.buildingName,
                    barangay: target.barangay,
                    city: target.city,
                    monthlyRentPhp: confirmRent,
                    floorAreaSqm: confirmSqm,
                    unitType: target.unitType,
                    targetCbdId: defaultCbdId,
                    sourcePortal: primarySource?.portal || 'other',
                    sourceListingUrl: primarySource?.url || null,
                    areaMedianPhpPerSqm: activeMedian.medianPhpPerSqm,
                    medianSampleSize: activeMedian.sampleSize,
                    medianConfidence: activeMedian.confidence,
                  },
                  target.id
                );
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59]"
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
