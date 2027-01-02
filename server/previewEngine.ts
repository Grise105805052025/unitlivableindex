import { lookupAreaCentroid } from '../src/lib/benchmarks.ts';
import {
  computeBuildingPreviewKey,
  type BuildingPreviewProfile,
} from '../src/lib/listings.ts';
import {
  clamp,
  computeSakayRouteCoverageScore,
  type FaultProximityTier,
  type FireRiskTier,
  type FloodRiskTier,
  type IndoorSignalTier,
} from '../src/lib/scoring.ts';
import {
  buildDeterministicHazardProfile,
  classifyElevationBasin,
  gatherDirectPhHazardEvidence,
  type ElevationBasinResult,
} from './hazardIntelligence.ts';
import {
  getCachedBuildingGeo,
  getCachedBuildingPreview,
  saveBuildingGeoCache,
  saveBuildingPreviewCache,
  type BuildingGeoCacheRecord,
} from './marketStore.ts';
import { lookupSakayRouteCoverage } from './transitStore.ts';

// Metro Manila bounding box guardrails so OSM geocoders never resolve outside NCR
const MM_MIN_LAT = 14.3;
const MM_MAX_LAT = 14.86;
const MM_MIN_LNG = 120.85;
const MM_MAX_LNG = 121.22;

function isInsideMetroManila(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= MM_MIN_LAT &&
    lat <= MM_MAX_LAT &&
    lng >= MM_MIN_LNG &&
    lng <= MM_MAX_LNG
  );
}

export interface PhotonResponseShape {
  features?: Array<{
    geometry?: { coordinates?: [number, number] };
    properties?: { name?: string; street?: string; district?: string; city?: string; country?: string };
  }>;
}

export interface NominatimItemShape {
  lat?: string;
  lon?: string;
  display_name?: string;
}

export function parsePhotonFeature(
  payload: PhotonResponseShape
): { lat: number; lng: number; displayLabel: string } | null {
  const features = Array.isArray(payload?.features) ? payload.features : [];
  for (const feat of features) {
    const coords = feat?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const [lng, lat] = coords;
    if (!isInsideMetroManila(lat, lng)) continue;
    const p = feat.properties || {};
    const label = [p.name, p.district, p.city].filter(Boolean).join(', ') || 'Metro Manila';
    return {
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      displayLabel: label,
    };
  }
  return null;
}

export function parseNominatimResult(
  items: NominatimItemShape[]
): { lat: number; lng: number; displayLabel: string } | null {
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    const lat = Number(item?.lat);
    const lng = Number(item?.lon);
    if (!isInsideMetroManila(lat, lng)) continue;
    return {
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      displayLabel: (item.display_name || 'Metro Manila').split(',').slice(0, 3).join(',').trim(),
    };
  }
  return null;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MetroManilaLivabilityApp/1.0 (https://localhost)',
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFastElevationBasin(lat: number, lng: number): Promise<ElevationBasinResult> {
  const delta = 0.0027; // ~300m N/S/E/W
  const lats = [lat, lat + delta, lat - delta, lat, lat].map((v) => v.toFixed(5)).join(',');
  const lngs = [lng, lng, lng, lng + delta, lng - delta].map((v) => v.toFixed(5)).join(',');
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`;
  const json = await fetchJsonWithTimeout<{ elevation?: number[] }>(url, 3000);
  return classifyElevationBasin(Array.isArray(json?.elevation) ? json.elevation : []);
}

/**
 * Free, ODbL-compliant building geocoding (Photon -> Nominatim -> curated Metro Manila centroid)
 * cached 30 days in buildingGeoCache. Zero Google Maps coordinates ever persisted.
 */
export async function geocodeBuildingFree(params: {
  buildingKey: string;
  buildingName: string;
  barangay: string;
  city: string;
  forceRefresh?: boolean;
}): Promise<BuildingGeoCacheRecord> {
  const { buildingKey, buildingName, barangay, city, forceRefresh = false } = params;

  if (!forceRefresh) {
    const cached = getCachedBuildingGeo(buildingKey);
    if (cached) return cached;
  }

  const cleanParts = [buildingName, barangay, city]
    .map((s) => (s || '').trim())
    .filter((s, idx, arr) => s.length >= 2 && s.toLowerCase() !== 'metro manila' && arr.indexOf(s) === idx);
  const queryText = [...cleanParts, 'Metro Manila', 'Philippines'].join(', ').slice(0, 140);

  // 1. Try Photon (OSM-backed, fast, Metro Manila bbox)
  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(queryText)}&bbox=${MM_MIN_LNG},${MM_MIN_LAT},${MM_MAX_LNG},${MM_MAX_LAT}&limit=2`;
  const photonData = await fetchJsonWithTimeout<PhotonResponseShape>(photonUrl, 3200);
  const photonMatch = photonData ? parsePhotonFeature(photonData) : null;
  if (photonMatch) {
    return saveBuildingGeoCache({
      buildingKey,
      lat: photonMatch.lat,
      lng: photonMatch.lng,
      displayLabel: photonMatch.displayLabel,
      source: 'osm_photon',
    });
  }

  // 2. Fallback to Nominatim bounded to Metro Manila
  const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&viewbox=${MM_MIN_LNG},${MM_MAX_LAT},${MM_MAX_LNG},${MM_MIN_LAT}&bounded=1&q=${encodeURIComponent(queryText)}`;
  const nomData = await fetchJsonWithTimeout<NominatimItemShape[]>(nominatimUrl, 3200);
  const nomMatch = nomData ? parseNominatimResult(nomData) : null;
  if (nomMatch) {
    return saveBuildingGeoCache({
      buildingKey,
      lat: nomMatch.lat,
      lng: nomMatch.lng,
      displayLabel: nomMatch.displayLabel,
      source: 'osm_nominatim',
    });
  }

  // 3. Deterministic Metro Manila barangay/city centroid fallback
  const centroid = lookupAreaCentroid(`${barangay} ${city} ${buildingName}`);
  return saveBuildingGeoCache({
    buildingKey,
    lat: centroid.lat,
    lng: centroid.lng,
    displayLabel: centroid.label,
    source: 'barangay_centroid',
  });
}

export function computeS3PreviewScore(params: {
  floodRiskTier: FloodRiskTier;
  faultProximityTier: FaultProximityTier;
  fireRiskTier: FireRiskTier;
  utilityOutageClusters: number | null;
}): number | null {
  const { floodRiskTier, faultProximityTier, fireRiskTier, utilityOutageClusters } = params;
  if (
    floodRiskTier === 'unknown' &&
    faultProximityTier === 'unknown' &&
    fireRiskTier === 'unknown' &&
    utilityOutageClusters === null
  ) {
    return null;
  }
  const floodPenalty = floodRiskTier === 'high' ? 50 : floodRiskTier === 'medium' ? 25 : 0;
  const faultPenalty =
    faultProximityTier === 'lt_200m' ? 30 : faultProximityTier === '200m_to_1km' ? 15 : 0;
  const firePenalty = fireRiskTier === 'high' ? 25 : fireRiskTier === 'moderate' ? 10 : 0;
  const outagePenalty =
    utilityOutageClusters !== null ? Math.min(15, Math.max(0, utilityOutageClusters) * 5) : 0;
  return Math.round(clamp(100 - floodPenalty - faultPenalty - firePenalty - outagePenalty, 0, 100));
}

export function computeS6PreviewScore(params: {
  fiberProviders: string[];
  fiberChecked: boolean;
  indoorSignalTier?: IndoorSignalTier;
}): number | null {
  const { fiberProviders, fiberChecked, indoorSignalTier = 'unknown' } = params;
  const subParts: Array<{ w: number; v: number }> = [];
  if (fiberChecked) {
    const count = fiberProviders.length;
    const tIsp = count >= 3 ? 100 : count === 2 ? 75 : count === 1 ? 40 : 0;
    subParts.push({ w: 0.7, v: tIsp });
  }
  if (indoorSignalTier !== 'unknown') {
    const tSignal =
      indoorSignalTier === 'strong' ? 100 : indoorSignalTier === 'moderate' ? 65 : 20;
    subParts.push({ w: 0.3, v: tSignal });
  }
  if (subParts.length === 0) return null;
  const totalW = subParts.reduce((acc, p) => acc + p.w, 0);
  return Math.round(
    clamp(
      subParts.reduce((acc, p) => acc + (p.w / totalW) * p.v, 0),
      0,
      100
    )
  );
}

/**
 * Computes (or loads from 30-day cache) the free, zero-quota building preview profile
 * covering S2 (Sakay GTFS), S3 (PHIVOLCS Fault + UP NOAH + Open-Meteo Elevation + PH RSS),
 * and S6 (Metro Manila Fiber Registry). Zero Google Maps APIs invoked.
 */
export async function computeBuildingPreviewProfile(params: {
  buildingName: string;
  barangay: string;
  city: string;
  forceRefresh?: boolean;
}): Promise<BuildingPreviewProfile> {
  const { buildingName, barangay, city, forceRefresh = false } = params;
  const buildingKey = computeBuildingPreviewKey(buildingName, city || barangay);

  if (!forceRefresh) {
    const cached = getCachedBuildingPreview(buildingKey);
    if (cached) return cached;
  }

  const geo = await geocodeBuildingFree({
    buildingKey,
    buildingName,
    barangay,
    city,
    forceRefresh,
  });

  const addressText = [barangay, city].filter(Boolean).join(', ') || 'Metro Manila';

  const [sakayCoverage, hazardEvidence, elevation] = await Promise.all([
    lookupSakayRouteCoverage(geo.lat, geo.lng).catch(() => null),
    gatherDirectPhHazardEvidence({
      buildingName,
      address: addressText,
      barangay: barangay || city || 'Metro Manila',
      lat: geo.lat,
      lng: geo.lng,
    }),
    fetchFastElevationBasin(geo.lat, geo.lng).catch(() => classifyElevationBasin([])),
  ]);

  const hazardProfile = buildDeterministicHazardProfile(hazardEvidence);

  // Apply free Open-Meteo micro-basin elevation cross-check to flood tier (same rule as Deep Spatial)
  let floodRiskTier: FloodRiskTier = hazardProfile.floodRiskTier;
  if (elevation.isLowLyingBasin && floodRiskTier === 'low') {
    floodRiskTier = 'medium';
  }

  const s2TransitScore =
    sakayCoverage && sakayCoverage.routesInBarangay >= 1
      ? Math.round(
          computeSakayRouteCoverageScore(
            sakayCoverage.routesWithinWalk,
            sakayCoverage.routesInBarangay,
            sakayCoverage.modesWithinWalk
          ).score
        )
      : null;

  const s3HazardScore = computeS3PreviewScore({
    floodRiskTier,
    faultProximityTier: hazardProfile.faultProximityTier,
    fireRiskTier: hazardProfile.fireRiskTier,
    utilityOutageClusters: hazardProfile.utilityOutageClusters,
  });

  const s6ConnectivityScore = computeS6PreviewScore({
    fiberProviders: hazardProfile.fiberProviders,
    fiberChecked: hazardProfile.fiberChecked,
    indoorSignalTier: hazardProfile.indoorSignalTier,
  });

  return saveBuildingPreviewCache({
    buildingKey,
    geoSource: geo.source,
    s2TransitScore,
    sakayRoutesWithinWalk: sakayCoverage ? sakayCoverage.routesWithinWalk : null,
    sakayRoutesInBarangay: sakayCoverage ? sakayCoverage.routesInBarangay : null,
    sakayModesWithinWalk: sakayCoverage ? sakayCoverage.modesWithinWalk : null,
    s3HazardScore,
    floodRiskTier,
    faultProximityTier: hazardProfile.faultProximityTier,
    faultDistanceMeters: hazardProfile.faultDistanceMeters,
    fireRiskTier: hazardProfile.fireRiskTier,
    utilityOutageClusters: hazardProfile.utilityOutageClusters,
    siteElevationMeters: elevation.elevationMeters,
    basinDipMeters: elevation.basinDipMeters,
    s6ConnectivityScore,
    fiberProviders: hazardProfile.fiberProviders,
    fiberChecked: hazardProfile.fiberChecked,
    indoorSignalTier: hazardProfile.indoorSignalTier,
    source: 'discover_preview',
  });
}

/**
 * Updates the server's 30-day non-Google building preview cache after a full Evaluate run.
 * Strictly persists ONLY non-Google signals (Sakay GTFS, PH hazards/elevation, fiber registry)
 * to remain 100% compliant with Google Maps Platform ToS Section 3.2.3.
 */
export function saveEvaluateRefreshToPreviewCache(params: {
  buildingName: string;
  barangay: string;
  city?: string;
  sakayRoutesWithinWalk?: number | null;
  sakayRoutesInBarangay?: number | null;
  sakayModesWithinWalk?: number | null;
  floodRiskTier: FloodRiskTier;
  faultProximityTier: FaultProximityTier;
  faultDistanceMeters?: number | null;
  fireRiskTier: FireRiskTier;
  utilityOutageClusters: number | null;
  siteElevationMeters?: number | null;
  basinDipMeters?: number | null;
  fiberProviders: string[];
  fiberChecked: boolean;
  indoorSignalTier?: IndoorSignalTier;
}): BuildingPreviewProfile {
  const buildingKey = computeBuildingPreviewKey(
    params.buildingName,
    params.city || params.barangay
  );

  const s2TransitScore =
    typeof params.sakayRoutesWithinWalk === 'number' &&
    typeof params.sakayRoutesInBarangay === 'number' &&
    params.sakayRoutesInBarangay >= 1
      ? Math.round(
          computeSakayRouteCoverageScore(
            params.sakayRoutesWithinWalk,
            params.sakayRoutesInBarangay,
            params.sakayModesWithinWalk ?? 1
          ).score
        )
      : null;

  const s3HazardScore = computeS3PreviewScore({
    floodRiskTier: params.floodRiskTier,
    faultProximityTier: params.faultProximityTier,
    fireRiskTier: params.fireRiskTier,
    utilityOutageClusters: params.utilityOutageClusters,
  });

  const s6ConnectivityScore = computeS6PreviewScore({
    fiberProviders: params.fiberProviders,
    fiberChecked: params.fiberChecked,
    indoorSignalTier: params.indoorSignalTier ?? 'unknown',
  });

  return saveBuildingPreviewCache({
    buildingKey,
    geoSource: 'evaluate_refresh',
    s2TransitScore,
    sakayRoutesWithinWalk: params.sakayRoutesWithinWalk ?? null,
    sakayRoutesInBarangay: params.sakayRoutesInBarangay ?? null,
    sakayModesWithinWalk: params.sakayModesWithinWalk ?? null,
    s3HazardScore,
    floodRiskTier: params.floodRiskTier,
    faultProximityTier: params.faultProximityTier,
    faultDistanceMeters: params.faultDistanceMeters ?? null,
    fireRiskTier: params.fireRiskTier,
    utilityOutageClusters: params.utilityOutageClusters,
    siteElevationMeters: params.siteElevationMeters ?? null,
    basinDipMeters: params.basinDipMeters ?? null,
    s6ConnectivityScore,
    fiberProviders: params.fiberProviders,
    fiberChecked: params.fiberChecked,
    indoorSignalTier: params.indoorSignalTier ?? 'unknown',
    source: 'evaluate_refresh',
  });
}
