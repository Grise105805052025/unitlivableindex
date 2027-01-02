import fs from 'fs';
import path from 'path';
import { estimateAreaMedianRate } from '../src/lib/benchmarks.ts';
import {
  computeBuildingPreviewKey,
  normalizeBarangayKey,
  sanitizeListingTitleAndLocation,
  type BarangayMedianInfo,
  type BuildingPreviewProfile,
  type DiscoveredListing,
  type ListingPortal,
  type UnitType,
} from '../src/lib/listings.ts';
import type {
  CbdId,
  Citation,
  FaultProximityTier,
  FireRiskTier,
  FloodRiskTier,
  IndoorSignalTier,
} from '../src/lib/scoring.ts';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const STORE_PATH = path.join(CACHE_DIR, 'market-store.json');

export const ACTIVE_FEED_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours
export const ACTIVE_FEED_SOFT_STALE_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MARKET_LEDGER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const HAZARD_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const BUILDING_GEO_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (ODbL OSM / centroid only)
export const BUILDING_PREVIEW_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days (non-Google pillars only)
export const HAZARD_FILTER_VERSION = 2;

// Plausible Metro Manila long-term rental PHP/sqm guardrails to drop broker typos ("PHP 1/mo")
const MIN_VALID_PHP_PER_SQM = 150;
const MAX_VALID_PHP_PER_SQM = 3000;
const MIN_VERIFIED_SAMPLE_SIZE = 8;
const MIN_PRELIMINARY_SAMPLE_SIZE = 3;
const MAX_PRICE_OBSERVATIONS = 2000;

function getOwnRecord<T>(map: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

function pruneMapToMaxSize<T>(map: Record<string, T>, maxEntries: number): void {
  const keys = Object.keys(map);
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  for (let i = 0; i < excess; i++) {
    delete map[keys[i]];
  }
}

export interface PriceObservationRecord {
  dedupeKey: string;
  barangayKey: string;
  displayArea: string;
  buildingName: string;
  unitType: UnitType;
  monthlyRentPhp: number;
  previousRentPhp: number | null;
  priceChangedAt: string | null;
  floorAreaSqm: number;
  pricePerSqm: number;
  observedAt: string;
  expiresAt: string;
}

export interface DiscoveryCacheRecord {
  queryKey: string;
  queryLocation: string;
  sourcesQueried: ListingPortal[];
  listings: DiscoveredListing[];
  cachedAt: string;
  expiresAt: string;
}

export interface HazardProfileCacheRecord {
  locationKey: string;
  floodRiskTier: FloodRiskTier;
  floodSummary: string;
  faultProximityTier: FaultProximityTier;
  faultDistanceMeters?: number | null;
  faultSummary: string;
  fireRiskTier?: FireRiskTier;
  fireSummary?: string;
  fireIncidentCount36m?: number | null;
  utilityOutageClusters: number;
  utilitySummary: string;
  fiberProviders: string[];
  fiberChecked: boolean;
  fiberSourceNote?: string;
  indoorSignalTier?: IndoorSignalTier;
  chokepointSummary: string;
  constructionAdvisory: string;
  sentimentSummary: string | null;
  hazardCitations: Citation[];
  dataSourceMode?: 'direct_ph' | 'deep_spatial_verified' | 'deep_web_verified';
  siteElevationMeters?: number | null;
  basinDipMeters?: number | null;
  nearestWaterway?: { name: string; distanceMeters: number } | null;
  nearestFireStation?: { name: string; distanceMeters: number } | null;
  updatedAt: string;
  expiresAt: string;
  filterVersion?: number;
}

export interface BuildingGeoCacheRecord {
  buildingKey: string;
  lat: number;
  lng: number;
  displayLabel: string;
  source: 'osm_photon' | 'osm_nominatim' | 'barangay_centroid';
  updatedAt: string;
  expiresAt: string;
}

interface PersistedStoreShape {
  discoveryCache: Record<string, DiscoveryCacheRecord>;
  priceObservations: Record<string, PriceObservationRecord>;
  hazardProfiles: Record<string, HazardProfileCacheRecord>;
  buildingGeos: Record<string, BuildingGeoCacheRecord>;
  buildingPreviews: Record<string, BuildingPreviewProfile>;
}

let store: PersistedStoreShape = {
  discoveryCache: {},
  priceObservations: {},
  hazardProfiles: {},
  buildingGeos: {},
  buildingPreviews: {},
};

let initialized = false;

function ensureLoaded(): void {
  if (initialized) return;
  initialized = true;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedStoreShape>;
      store = {
        discoveryCache: parsed.discoveryCache || {},
        priceObservations: parsed.priceObservations || {},
        hazardProfiles: parsed.hazardProfiles || {},
        buildingGeos: parsed.buildingGeos || {},
        buildingPreviews: parsed.buildingPreviews || {},
      };
    }
  } catch (err) {
    console.warn('[marketStore] Could not read persisted cache; starting fresh:', err instanceof Error ? err.message : String(err));
  }
  pruneExpiredRecords();
}

function persistToDisk(): void {
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[marketStore] Failed to write cache file:', err instanceof Error ? err.message : String(err));
  }
}

export function pruneExpiredRecords(): void {
  const now = Date.now();
  let changed = false;

  for (const [k, rec] of Object.entries(store.discoveryCache)) {
    if (Date.parse(rec.expiresAt) <= now) {
      delete store.discoveryCache[k];
      changed = true;
    }
  }

  for (const [k, rec] of Object.entries(store.priceObservations)) {
    if (Date.parse(rec.expiresAt) <= now) {
      delete store.priceObservations[k];
      changed = true;
    }
  }

  for (const [k, rec] of Object.entries(store.hazardProfiles)) {
    if (Date.parse(rec.expiresAt) <= now) {
      delete store.hazardProfiles[k];
      changed = true;
    }
  }

  for (const [k, rec] of Object.entries(store.buildingGeos)) {
    if (Date.parse(rec.expiresAt) <= now) {
      delete store.buildingGeos[k];
      changed = true;
    }
  }

  for (const [k, rec] of Object.entries(store.buildingPreviews)) {
    if (Date.parse(rec.expiresAt) <= now) {
      delete store.buildingPreviews[k];
      changed = true;
    }
  }

  if (changed) persistToDisk();
}

export function buildDiscoveryQueryKey(
  location: string,
  maxBudgetPhp: number | null,
  unitType: string,
  portals: ListingPortal[]
): string {
  const loc = normalizeBarangayKey(location);
  const budget = maxBudgetPhp ? Math.round(maxBudgetPhp / 1000) * 1000 : 'any';
  const sortedPortals = [...portals].sort().join(',');
  return `disc:${loc}:${budget}:${unitType || 'any'}:${sortedPortals}`;
}

export function getCachedDiscovery(queryKey: string): {
  record: DiscoveryCacheRecord;
  isSoftStale: boolean;
} | null {
  ensureLoaded();
  const rec = getOwnRecord(store.discoveryCache, queryKey);
  if (!rec) return null;
  const now = Date.now();
  if (Date.parse(rec.expiresAt) <= now) {
    delete store.discoveryCache[queryKey];
    persistToDisk();
    return null;
  }
  const ageMs = now - Date.parse(rec.cachedAt);
  return {
    record: rec,
    isSoftStale: ageMs >= ACTIVE_FEED_SOFT_STALE_MS,
  };
}

/**
 * Reconcile discovered listings against the 30-day price observation ledger:
 * - Detects price changes on matching dedupeKeys (recording previousRentPhp & priceChangedAt)
 * - Upserts valid long-term residential observations (filtering bedspaces & PHP/sqm outliers)
 * - Saves the 48-hour active discovery feed snapshot
 */
export function recordDiscoveryResults(
  queryKey: string,
  queryLocation: string,
  sourcesQueried: ListingPortal[],
  incomingListings: DiscoveredListing[]
): {
  reconciledListings: DiscoveredListing[];
  record: DiscoveryCacheRecord;
} {
  ensureLoaded();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const feedExpiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();
  const ledgerExpiresIso = new Date(now + MARKET_LEDGER_TTL_MS).toISOString();

  const reconciledListings: DiscoveredListing[] = incomingListings.map((item) => {
    const existingObs = getOwnRecord(store.priceObservations, item.dedupeKey);
    let previousRentPhp = item.previousRentPhp ?? null;
    let priceChangedAt = item.priceChangedAt ?? null;

    if (
      existingObs &&
      item.monthlyRentPhp &&
      existingObs.monthlyRentPhp !== item.monthlyRentPhp
    ) {
      previousRentPhp = existingObs.monthlyRentPhp;
      priceChangedAt = nowIso;
    } else if (existingObs && existingObs.previousRentPhp) {
      previousRentPhp = existingObs.previousRentPhp;
      priceChangedAt = existingObs.priceChangedAt;
    }

    // Record valid long-term condo/apartment/house observations in 30-day rolling ledger
    if (
      item.monthlyRentPhp &&
      item.floorAreaSqm &&
      item.floorAreaSqm > 0 &&
      item.unitType !== 'bedspace'
    ) {
      const phpPerSqm = Math.round(item.monthlyRentPhp / item.floorAreaSqm);
      if (phpPerSqm >= MIN_VALID_PHP_PER_SQM && phpPerSqm <= MAX_VALID_PHP_PER_SQM) {
        const areaText = item.barangay || item.city || queryLocation;
        store.priceObservations[item.dedupeKey] = {
          dedupeKey: item.dedupeKey,
          barangayKey: normalizeBarangayKey(areaText),
          displayArea: areaText,
          buildingName: item.buildingName,
          unitType: item.unitType,
          monthlyRentPhp: item.monthlyRentPhp,
          previousRentPhp,
          priceChangedAt,
          floorAreaSqm: item.floorAreaSqm,
          pricePerSqm: phpPerSqm,
          observedAt: nowIso,
          expiresAt: ledgerExpiresIso,
        };
      }
    }

    return {
      ...item,
      previousRentPhp,
      priceChangedAt,
      observedAt: nowIso,
      expiresAt: feedExpiresIso,
    };
  });

  // Bound cache sizes cleanly
  pruneMapToMaxSize(store.priceObservations, MAX_PRICE_OBSERVATIONS);
  pruneMapToMaxSize(store.discoveryCache, 60);

  const record: DiscoveryCacheRecord = {
    queryKey,
    queryLocation,
    sourcesQueried,
    listings: reconciledListings,
    cachedAt: nowIso,
    expiresAt: feedExpiresIso,
  };
  store.discoveryCache[queryKey] = record;
  persistToDisk();

  return { reconciledListings, record };
}

export function recordSinglePasteObservation(obs: {
  dedupeKey: string;
  barangay: string;
  buildingName: string;
  unitType: UnitType;
  monthlyRentPhp: number | null;
  floorAreaSqm: number | null;
}): void {
  ensureLoaded();
  if (
    !obs.monthlyRentPhp ||
    !obs.floorAreaSqm ||
    obs.floorAreaSqm <= 0 ||
    obs.unitType === 'bedspace'
  ) {
    return;
  }
  const phpPerSqm = Math.round(obs.monthlyRentPhp / obs.floorAreaSqm);
  if (phpPerSqm < MIN_VALID_PHP_PER_SQM || phpPerSqm > MAX_VALID_PHP_PER_SQM) {
    return;
  }
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const existing = getOwnRecord(store.priceObservations, obs.dedupeKey);
  const previousRentPhp =
    existing && existing.monthlyRentPhp !== obs.monthlyRentPhp
      ? existing.monthlyRentPhp
      : existing?.previousRentPhp ?? null;
  const priceChangedAt =
    existing && existing.monthlyRentPhp !== obs.monthlyRentPhp
      ? nowIso
      : existing?.priceChangedAt ?? null;

  store.priceObservations[obs.dedupeKey] = {
    dedupeKey: obs.dedupeKey,
    barangayKey: normalizeBarangayKey(obs.barangay),
    displayArea: obs.barangay || 'Metro Manila',
    buildingName: obs.buildingName,
    unitType: obs.unitType,
    monthlyRentPhp: obs.monthlyRentPhp,
    previousRentPhp,
    priceChangedAt,
    floorAreaSqm: obs.floorAreaSqm,
    pricePerSqm: phpPerSqm,
    observedAt: nowIso,
    expiresAt: new Date(now + MARKET_LEDGER_TTL_MS).toISOString(),
  };
  pruneMapToMaxSize(store.priceObservations, MAX_PRICE_OBSERVATIONS);
  persistToDisk();
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo));
}

/**
 * Pure zero-API-cost computation of 30-day rolling barangay median PHP/sqm.
 * Applies statistical sample-size guardrails (N >= 8 verified, N = 3..7 preliminary blend, N < 3 baseline).
 */
export function computeBarangayMedian(
  locationText: string,
  targetCbdId?: CbdId,
  baselineHintText?: string
): BarangayMedianInfo {
  ensureLoaded();
  pruneExpiredRecords();

  const targetKey = normalizeBarangayKey(locationText);
  const tokens = targetKey.split('_').filter((t) => t.length >= 3);
  const baseline = estimateAreaMedianRate(
    baselineHintText ? `${locationText} ${baselineHintText}` : locationText,
    targetCbdId
  );

  const matching = Object.values(store.priceObservations).filter((obs) => {
    if (obs.barangayKey === targetKey) return true;
    if (obs.barangayKey.includes(targetKey)) return true;
    // Only allow broader obs key to match when targetKey itself is a single token
    // so specific barangays like "pio_del_pilar_makati" aren't skewed by broad "makati" CBD listings.
    if (tokens.length <= 1 && targetKey.includes(obs.barangayKey)) return true;
    return tokens.length > 0 && tokens.every((tok) => obs.barangayKey.includes(tok));
  });

  const rates = matching.map((m) => m.pricePerSqm).sort((a, b) => a - b);
  const sampleSize = rates.length;
  const latestUpdate =
    matching
      .map((m) => m.observedAt)
      .sort()
      .pop() || new Date().toISOString();

  if (sampleSize >= MIN_VERIFIED_SAMPLE_SIZE) {
    return {
      barangayKey: targetKey,
      displayArea: locationText || 'Metro Manila',
      medianPhpPerSqm: percentile(rates, 0.5),
      p25PhpPerSqm: percentile(rates, 0.25),
      p75PhpPerSqm: percentile(rates, 0.75),
      sampleSize,
      confidence: 'verified',
      updatedAt: latestUpdate,
      windowDays: 30,
    };
  }

  if (sampleSize >= MIN_PRELIMINARY_SAMPLE_SIZE) {
    // Bayesian blend with baseline when N is between 3 and 7 so small samples don't whiplash S1
    const rawMedian = percentile(rates, 0.5);
    const weight = sampleSize / MIN_VERIFIED_SAMPLE_SIZE;
    const blended = Math.round(rawMedian * weight + baseline * (1 - weight));
    return {
      barangayKey: targetKey,
      displayArea: locationText || 'Metro Manila',
      medianPhpPerSqm: blended,
      p25PhpPerSqm: percentile(rates, 0.25),
      p75PhpPerSqm: percentile(rates, 0.75),
      sampleSize,
      confidence: 'preliminary',
      updatedAt: latestUpdate,
      windowDays: 30,
    };
  }

  return {
    barangayKey: targetKey,
    displayArea: locationText || 'Metro Manila',
    medianPhpPerSqm: baseline,
    p25PhpPerSqm: null,
    p75PhpPerSqm: null,
    sampleSize,
    confidence: 'baseline',
    updatedAt: latestUpdate,
    windowDays: 30,
  };
}

export function getCachedHazardProfile(locationKey: string): HazardProfileCacheRecord | null {
  ensureLoaded();
  const rec = getOwnRecord(store.hazardProfiles, locationKey);
  if (!rec) return null;
  if (Date.parse(rec.expiresAt) <= Date.now() || rec.filterVersion !== HAZARD_FILTER_VERSION) {
    delete store.hazardProfiles[locationKey];
    persistToDisk();
    return null;
  }
  return rec;
}

export function saveHazardProfileCache(
  locationKey: string,
  profile: Omit<HazardProfileCacheRecord, 'locationKey' | 'updatedAt' | 'expiresAt'>
): HazardProfileCacheRecord {
  ensureLoaded();
  const now = Date.now();
  const record: HazardProfileCacheRecord = {
    ...profile,
    locationKey,
    updatedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + HAZARD_CACHE_TTL_MS).toISOString(),
    filterVersion: HAZARD_FILTER_VERSION,
  };
  const keys = Object.keys(store.hazardProfiles);
  if (keys.length > 200) {
    delete store.hazardProfiles[keys[0]];
  }
  store.hazardProfiles[locationKey] = record;
  persistToDisk();
  return record;
}

export function getCachedBuildingGeo(buildingKey: string): BuildingGeoCacheRecord | null {
  ensureLoaded();
  const rec = getOwnRecord(store.buildingGeos, buildingKey);
  if (!rec) return null;
  if (Date.parse(rec.expiresAt) <= Date.now()) {
    delete store.buildingGeos[buildingKey];
    persistToDisk();
    return null;
  }
  return rec;
}

export function saveBuildingGeoCache(
  geo: Omit<BuildingGeoCacheRecord, 'updatedAt' | 'expiresAt'>
): BuildingGeoCacheRecord {
  ensureLoaded();
  const now = Date.now();
  const record: BuildingGeoCacheRecord = {
    ...geo,
    updatedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + BUILDING_GEO_TTL_MS).toISOString(),
  };
  const keys = Object.keys(store.buildingGeos);
  if (keys.length > 500) {
    delete store.buildingGeos[keys[0]];
  }
  store.buildingGeos[geo.buildingKey] = record;
  persistToDisk();
  return record;
}

export function getCachedBuildingPreview(buildingKey: string): BuildingPreviewProfile | null {
  ensureLoaded();
  const rec = getOwnRecord(store.buildingPreviews, buildingKey);
  if (!rec) return null;
  if (Date.parse(rec.expiresAt) <= Date.now() || rec.filterVersion !== HAZARD_FILTER_VERSION) {
    delete store.buildingPreviews[buildingKey];
    persistToDisk();
    return null;
  }
  return rec;
}

export function saveBuildingPreviewCache(
  profile: Omit<BuildingPreviewProfile, 'updatedAt' | 'expiresAt'>
): BuildingPreviewProfile {
  ensureLoaded();
  const now = Date.now();
  const record: BuildingPreviewProfile = {
    ...profile,
    updatedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + BUILDING_PREVIEW_TTL_MS).toISOString(),
    filterVersion: HAZARD_FILTER_VERSION,
  };
  const keys = Object.keys(store.buildingPreviews);
  if (keys.length > 500) {
    delete store.buildingPreviews[keys[0]];
  }
  store.buildingPreviews[profile.buildingKey] = record;
  persistToDisk();
  return record;
}

/**
 * Attaches each listing's OWN local barangay/city 30-day median (never cross-city CBD fallback)
 * plus its canonical buildingKey and any warm 30-day cached non-Google BuildingPreviewProfile.
 */
export function attachLocalMediansAndCachedPreviews(
  listings: DiscoveredListing[],
  targetCbdId?: CbdId
): DiscoveredListing[] {
  ensureLoaded();
  pruneExpiredRecords();

  return listings.map((listing) => {
    const cleaned = sanitizeListingTitleAndLocation({
      title: listing.title,
      buildingName: listing.buildingName,
      barangay: listing.barangay,
      city: listing.city,
    });
    const cleanBrgy = cleaned.barangay.trim();
    const cleanCity = cleaned.city.trim();
    const areaParts: string[] = [];
    if (cleanBrgy && cleanBrgy.toLowerCase() !== 'metro manila') {
      areaParts.push(cleanBrgy);
    }
    if (
      cleanCity &&
      cleanCity.toLowerCase() !== 'metro manila' &&
      !cleanBrgy.toLowerCase().includes(cleanCity.toLowerCase())
    ) {
      areaParts.push(cleanCity);
    }
    const areaQuery = areaParts.join(', ') || listing.buildingName || 'Metro Manila';
    // Pass undefined for targetCbdId so obscure barangays never get skewed by an unrelated Work CBD (e.g. BGC ₱1,200/sqm)
    const localMedian = computeBarangayMedian(areaQuery, undefined, listing.buildingName);
    const cityContext =
      cleanCity && cleanCity.toLowerCase() !== 'metro manila'
        ? `${cleanBrgy} ${cleanCity}`.trim()
        : `${cleanBrgy} ${listing.buildingName}`.trim() || 'Metro Manila';
    const buildingKey = computeBuildingPreviewKey(listing.buildingName, cityContext);
    const cachedPreview = getCachedBuildingPreview(buildingKey);

    return {
      ...listing,
      title: cleaned.title,
      barangay: cleaned.barangay,
      city: cleaned.city,
      floorAreaSqm: listing.floorAreaSqm ?? cleaned.extractedSqm,
      buildingKey,
      localMedianPhpPerSqm: localMedian.medianPhpPerSqm,
      localMedianArea: localMedian.displayArea,
      localMedianSampleSize: localMedian.sampleSize,
      localMedianConfidence: localMedian.confidence,
      previewProfile: cachedPreview,
    };
  });
}
