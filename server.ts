import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { METRO_MANILA_CBDS, estimateAreaMedianRate } from './src/lib/benchmarks.ts';
import {
  computeBuildingPreviewKey,
  computeDedupeKey,
  DIRECT_ZERO_QUOTA_PORTALS,
  isSafeHttpUrl,
  normalizeBarangayKey,
  parsePastedListingDeterministically,
  PORTAL_LABELS,
  resolveCleanBarangayLabel,
  type ListingPortal,
  type UnitType,
} from './src/lib/listings.ts';
import { selectBalancedNearbyPlaces } from './src/lib/mapUtils.ts';
import {
  attachLocalMediansAndCachedPreviews,
  buildDiscoveryQueryKey,
  computeBarangayMedian,
  getCachedDiscovery,
  getCachedHazardProfile,
  recordDiscoveryResults,
  recordSinglePasteObservation,
  saveHazardProfileCache,
} from './server/marketStore.ts';
import {
  computeBuildingPreviewProfile,
  geocodeBuildingFree,
  saveEvaluateRefreshToPreviewCache,
} from './server/previewEngine.ts';
import {
  DotPropertyAdapter,
  FilipinoHomesAdapter,
  FreeSearchIndexAdapter,
  HopplerAdapter,
  PortalTransientUnavailableError,
  RentPhAdapter,
  SearchGroundedPortalAdapter,
  deduplicateListings,
} from './server/listingAdapters.ts';
import { lookupSakayRouteCoverage } from './server/transitStore.ts';
import {
  applyDeepSpatialEvidenceToProfile,
  buildDeterministicHazardProfile,
  gatherDeepSpatialEvidence,
  gatherDirectPhHazardEvidence,
  type DeepSpatialEvidence,
  type DirectHazardProfileResult,
} from './server/hazardIntelligence.ts';
import type {
  AffordabilityTier,
  CbdId,
  Citation,
  FaultProximityTier,
  FireRiskTier,
  FloodRiskTier,
  IndoorSignalTier,
  NearbyPlaceItem,
  RawEvaluationSignals,
  ReviewSignal,
} from './src/lib/scoring.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Baseline HTTP security headers (omit X-Frame-Options so AI Studio iframe preview works)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  next();
});

// Lightweight readiness & health endpoint (never exposes secrets or stack traces)
app.get('/api/health', (_req, res) => {
  const distPath = path.resolve(__dirname, 'dist');
  const distReady = fs.existsSync(path.join(distPath, 'index.html'));
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    status: 'ok',
    env: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    distReady,
    capabilities: {
      mapsConfigured: Boolean(getMapsApiKey()),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    },
  });
});

app.use(express.json({ limit: '256kb' }));

// Reject non-object JSON payloads cleanly on /api POST routes
app.use('/api', (req, res, next) => {
  if (req.method === 'POST' && (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body))) {
    res.status(400).json({ error: 'Request body must be a valid JSON object.' });
    return;
  }
  next();
});

// Lightweight sliding-window per-IP rate limiter to protect Maps/Gemini quotas and server caches
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const recent = (hits.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests in a short period. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    recent.push(now);
    if (hits.size > 2000) {
      const oldestKey = hits.keys().next().value;
      if (oldestKey) hits.delete(oldestKey);
    }
    hits.set(ip, recent);
    next();
  };
}

// Prevent cross-site browser requests from mutating shared server caches
function verifySameOriginIfBrowser(req: express.Request, res: express.Response, next: express.NextFunction) {
  const originHeader = req.get('origin');
  if (!originHeader) {
    next();
    return;
  }
  const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
  if (!expectedHost) {
    next();
    return;
  }
  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.host.toLowerCase() !== expectedHost) {
      res.status(403).json({ error: 'Cross-origin cache mutation is not permitted.' });
      return;
    }
  } catch {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  next();
}

function redactSecretLikeTokens(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, '[REDACTED_KEY]');
}

const apiGeneralLimiter = createRateLimiter(90, 60 * 1000);
const apiMutationLimiter = createRateLimiter(30, 60 * 1000);
app.use('/api', apiGeneralLimiter);

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getMapsApiKey(): string {
  return process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function parsePriceLevel(level?: string): number | null {
  switch (level) {
    case 'PRICE_LEVEL_FREE':
    case 'PRICE_LEVEL_INEXPENSIVE':
      return 1;
    case 'PRICE_LEVEL_MODERATE':
      return 2;
    case 'PRICE_LEVEL_EXPENSIVE':
    case 'PRICE_LEVEL_VERY_EXPENSIVE':
      return 3;
    default:
      return null;
  }
}

function isLikelyOpen247(regularOpeningHours?: {
  periods?: Array<{ open?: { day?: number; hour?: number; minute?: number }; close?: unknown }>;
  weekdayDescriptions?: string[];
}): boolean {
  if (!regularOpeningHours) return false;
  const descs = regularOpeningHours.weekdayDescriptions || [];
  if (descs.some((d) => d.toLowerCase().includes('open 24 hours'))) return true;
  if (regularOpeningHours.periods?.length === 1 && !regularOpeningHours.periods[0].close) {
    return true;
  }
  return false;
}

function nextWeekdayTimeIso(targetDayOfWeek: number, hourPht: number, minutePht: number): string {
  // Compute strictly future target weekday in Asia/Manila (UTC+8)
  const now = new Date();
  const phtOffsetMs = 8 * 60 * 60 * 1000;
  const nowPht = new Date(now.getTime() + phtOffsetMs);
  const currentDay = nowPht.getUTCDay();
  let daysAhead = (targetDayOfWeek - currentDay + 7) % 7;
  if (daysAhead === 0) daysAhead = 7;
  const targetPht = new Date(
    Date.UTC(
      nowPht.getUTCFullYear(),
      nowPht.getUTCMonth(),
      nowPht.getUTCDate() + daysAhead,
      hourPht,
      minutePht,
      0
    )
  );
  // Convert back from PHT pseudo-UTC to real UTC ISO string
  return new Date(targetPht.getTime() - phtOffsetMs).toISOString();
}

function parseDurationSeconds(dur?: string): number | null {
  if (!dur) return null;
  const match = dur.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Number(match[1]) : null;
}

// Short in-memory server cache (15 min) to conserve Maps/Gemini quota on repeat clicks
const evalCache = new Map<string, { expiresAt: number; data: unknown }>();

// Cooldown timestamp when Gemini Google Search grounding hits 429 (avoids 45s+ SDK retry stalls)
let searchGroundingCooldownUntil = 0;
const SEARCH_GROUNDING_COOLDOWN_MS = 10 * 60 * 1000;

// Per-portal short cooldown when an upstream direct PH portal is in transient maintenance (502/503/504/429)
const directPortalCooldownUntil = new Map<ListingPortal, number>();
const DIRECT_PORTAL_COOLDOWN_MS = 5 * 60 * 1000;

function raceWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms (likely upstream rate-limit retry)`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getCached<T>(key: string): T | null {
  const entry = evalCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    evalCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown): void {
  if (evalCache.size > 80) {
    const firstKey = evalCache.keys().next().value;
    if (firstKey) evalCache.delete(firstKey);
  }
  evalCache.set(key, { expiresAt: Date.now() + 15 * 60 * 1000, data });
}

interface PlacesNewResult {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  types?: string[];
  priceLevel?: string;
  regularOpeningHours?: {
    periods?: Array<{ open?: { day?: number; hour?: number; minute?: number }; close?: unknown }>;
    weekdayDescriptions?: string[];
  };
  rating?: number;
  userRatingCount?: number;
  reviews?: Array<{
    rating?: number;
    relativePublishTimeDescription?: string;
    publishTime?: string;
    text?: { text?: string };
    authorAttribution?: { displayName?: string };
  }>;
  googleMapsUri?: string;
  addressComponents?: Array<{ longText?: string; types?: string[] }>;
}

const RED_FLAG_PATTERNS: Array<{ key: string; regex: RegExp }> = [
  { key: 'elevator', regex: /\b(elevator|elevators|lift|queue|waiting|slow lift)\b/i },
  { key: 'pest', regex: /\b(ipis|cockroach|cockroaches|ants|pest|pests|rats|bugs)\b/i },
  { key: 'maintenance', regex: /\b(leak|leaking|broken|maintenance|mold|smell|sewage|pipe)\b/i },
  { key: 'admin', regex: /\b(admin|pmo|management|rude staff|unresponsive)\b/i },
  { key: 'airbnb', regex: /\b(airbnb|staycation|transient|tourists|crowded lobby)\b/i },
  { key: 'outage', regex: /\b(brownout|blackout|water interruption|no water|power outage)\b/i },
  { key: 'noise', regex: /\b(thin walls|loud|noisy|noise|construction|karaoke|barking)\b/i },
  { key: 'rider', regex: /\b(grab|rider|delivery|lobby drop|strict security|guard)\b/i },
];

const GREEN_FLAG_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Clean & well-maintained', regex: /\b(clean|well-maintained|spotless|tidy)\b/i },
  { label: 'Quiet atmosphere', regex: /\b(quiet|peaceful|calm)\b/i },
  { label: 'Accessible location', regex: /\b(accessible|convenient|walkable|near mrt|near mall)\b/i },
  { label: 'Helpful security & staff', regex: /\b(good security|safe|friendly guards|helpful staff|polite)\b/i },
];

function analyzeReviewsDeterministically(reviews: PlacesNewResult['reviews'] = [], overallRating?: number) {
  const nowMs = Date.now();
  const oneYearMs = 365 * 24 * 60 * 60 * 1000;
  let weightedSum = 0;
  let weightTotal = 0;
  let redFlagReviewCount = 0;
  const redFlagBreakdown: Record<string, number> = {};
  const greenFlagCounts: Record<string, number> = {};
  const sampleReviews: ReviewSignal[] = [];

  for (const rev of reviews) {
    const rating = typeof rev.rating === 'number' ? rev.rating : overallRating || 0;
    const publishMs = rev.publishTime ? Date.parse(rev.publishTime) : NaN;
    const within12Months = !Number.isNaN(publishMs)
      ? nowMs - publishMs <= oneYearMs
      : (rev.relativePublishTimeDescription || '').toLowerCase().includes('month') ||
        (rev.relativePublishTimeDescription || '').toLowerCase().includes('week') ||
        (rev.relativePublishTimeDescription || '').toLowerCase().includes('day');
    const weight = within12Months ? 2 : 1;
    if (rating > 0) {
      weightedSum += rating * weight;
      weightTotal += weight;
    }

    const text = rev.text?.text || '';
    const redMatched: string[] = [];
    for (const pat of RED_FLAG_PATTERNS) {
      if (pat.regex.test(text)) {
        redMatched.push(pat.key);
        redFlagBreakdown[pat.key] = (redFlagBreakdown[pat.key] || 0) + 1;
      }
    }
    if (redMatched.length > 0) {
      redFlagReviewCount += 1;
    }

    const greenMatched: string[] = [];
    for (const pat of GREEN_FLAG_PATTERNS) {
      if (pat.regex.test(text)) {
        greenMatched.push(pat.label);
        greenFlagCounts[pat.label] = (greenFlagCounts[pat.label] || 0) + 1;
      }
    }

    sampleReviews.push({
      author: rev.authorAttribution?.displayName || 'Google Reviewer',
      rating,
      relativeTime: rev.relativePublishTimeDescription || '',
      publishedWithin12Months: within12Months,
      text: text.slice(0, 320),
      redFlagsMatched: redMatched,
      greenFlagsMatched: greenMatched,
    });
  }

  const recencyWeightedRating =
    weightTotal > 0 ? Number((weightedSum / weightTotal).toFixed(2)) : overallRating ?? null;
  const redFlagReviewPct =
    reviews.length > 0 ? Math.round((redFlagReviewCount / reviews.length) * 100) : null;
  const greenFlagHighlights = Object.entries(greenFlagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label]) => label);

  return {
    recencyWeightedRating,
    redFlagReviewPct,
    redFlagBreakdown,
    greenFlagHighlights,
    airbnbDensityWarning: (redFlagBreakdown.airbnb || 0) >= 1,
    riderFrictionWarning: (redFlagBreakdown.rider || 0) >= 1,
    sampleReviews,
  };
}

async function buildZeroQuotaEvaluateFallback(params: {
  lat: number;
  lng: number;
  targetCbdId: CbdId;
  buildingName: string;
  address: string;
  barangayHint: string;
  reason: 'maps_quota_exceeded' | 'maps_unavailable';
  existingSakay?: Awaited<ReturnType<typeof lookupSakayRouteCoverage>> | null;
}) {
  const { lat, lng, targetCbdId, buildingName, address, barangayHint, reason, existingSakay } = params;
  const sakayCoverage =
    existingSakay !== undefined
      ? existingSakay
      : await lookupSakayRouteCoverage(lat, lng).catch(() => null);

  const resolvedAddress = (address || barangayHint || `${lat.toFixed(4)}, ${lng.toFixed(4)}`).trim();
  const resolvedName = (buildingName || resolvedAddress || 'Evaluated Location').trim();
  const resolvedBarangay = resolveCleanBarangayLabel(
    '',
    '',
    barangayHint,
    resolvedAddress
  );
  const barangayMedian = computeBarangayMedian(
    `${resolvedBarangay} ${resolvedAddress}`,
    targetCbdId
  );

  const signals: Partial<RawEvaluationSignals> = {
    nearestTransitName: null,
    nearestTransitDistanceKm: null,
    transitLinesWithin1km: 0,
    transitLineNames: [],
    sakayRoutesWithinWalk: sakayCoverage ? sakayCoverage.routesWithinWalk : null,
    sakayRoutesInBarangay: sakayCoverage ? sakayCoverage.routesInBarangay : null,
    sakayModesWithinWalk: sakayCoverage ? sakayCoverage.modesWithinWalk : null,
    sakayRouteNames: sakayCoverage ? sakayCoverage.sampleRouteNames : [],
    peakCommuteMinutes: null,
    offPeakCommuteMinutes: null,
    open247Within500m: 0,
    hasGrocery15Min: false,
    hasPharmacy15Min: false,
    hasConvenience15Min: false,
    hasWaterStation15Min: false,
    hasLaundry15Min: false,
    hasLaundryWater15Min: false,
    hasHospital2km: false,
    hasUrgentClinic1km: false,
    hasGym1km: false,
    groceryAffordabilityTier: null,
    deliveryHubsWithin2km: 0,
    hasParkWithin1km: false,
    distanceToHighwayOrMrtMeters: null,
    nearestNoiseSource: null,
    nearbyPlaces: [],
    mapsWalkabilityUnavailable: true,
    googleRating: null,
    recencyWeightedRating: null,
    reviewCount: 0,
    redFlagReviewPct: null,
    redFlagBreakdown: {},
    greenFlagHighlights: [],
    airbnbDensityWarning: false,
    riderFrictionWarning: false,
    sampleReviews: [],
    googleMapsPlaceUri: null,
  };

  return {
    buildingName: resolvedName,
    address: resolvedAddress,
    barangay: resolvedBarangay,
    estimatedMedianPhpPerSqm:
      barangayMedian.medianPhpPerSqm ||
      estimateAreaMedianRate(`${resolvedBarangay} ${resolvedAddress}`, targetCbdId),
    barangayMedian,
    fallbackMode: 'zero_quota_preview' as const,
    mapsQuotaExceeded: reason === 'maps_quota_exceeded',
    fallbackReason: reason,
    signals,
  };
}

app.post('/api/maps/evaluate-location', async (req, res) => {
  try {
    const {
      placeId,
      lat,
      lng,
      targetCbdId = 'ayala',
      buildingName = '',
      address = '',
      barangayHint = '',
    } = req.body as {
      placeId?: string;
      lat: number;
      lng: number;
      targetCbdId?: CbdId;
      buildingName?: string;
      address?: string;
      barangayHint?: string;
    };

    if (
      typeof lat !== 'number' ||
      typeof lng !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    let safePlaceId: string | undefined;
    if (placeId !== undefined && placeId !== null && placeId !== '') {
      const isStandardPlaceId =
        typeof placeId === 'string' &&
        placeId.length >= 4 &&
        placeId.length <= 256 &&
        /^[A-Za-z0-9_-]+$/.test(placeId);
      const isPinPlaceId =
        typeof placeId === 'string' && /^pin_-?\d+(?:\.\d+)?_-?\d+(?:\.\d+)?$/.test(placeId);
      if (!isStandardPlaceId && !isPinPlaceId) {
        res.status(400).json({ error: 'Invalid placeId format.' });
        return;
      }
      safePlaceId = isStandardPlaceId ? placeId : undefined;
    }

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      const fallback = await buildZeroQuotaEvaluateFallback({
        lat,
        lng,
        targetCbdId,
        buildingName,
        address,
        barangayHint,
        reason: 'maps_unavailable',
      });
      res.json(fallback);
      return;
    }

    const cacheKey = `maps:${safePlaceId || `${lat.toFixed(4)},${lng.toFixed(4)}`}:${targetCbdId}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const cbd = METRO_MANILA_CBDS.find((c) => c.id === targetCbdId) || METRO_MANILA_CBDS[0];
    let quotaExceeded = false;

    const checkQuota = (status: number, bodyText: string) => {
      if (status === 429 || bodyText.includes('RESOURCE_EXHAUSTED') || bodyText.includes('OVER_QUERY_LIMIT')) {
        quotaExceeded = true;
      }
    };

    // 1. Place Details (if real Google Place ID)
    let placeDetails: PlacesNewResult | null = null;
    if (safePlaceId && !safePlaceId.startsWith('benchmark_') && !safePlaceId.startsWith('pin_')) {
      const detailResp = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(safePlaceId)}`,
        {
          headers: {
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask':
              'id,displayName,formattedAddress,location,rating,userRatingCount,reviews,googleMapsUri,addressComponents',
          },
        }
      );
      const detailText = await detailResp.text();
      checkQuota(detailResp.status, detailText);
      if (detailResp.ok) {
        placeDetails = JSON.parse(detailText) as PlacesNewResult;
      }
    }

    if (quotaExceeded) {
      const fallback = await buildZeroQuotaEvaluateFallback({
        lat,
        lng,
        targetCbdId,
        buildingName,
        address,
        barangayHint,
        reason: 'maps_quota_exceeded',
      });
      res.json(fallback);
      return;
    }

    const NEARBY_FULL_FIELD_MASK =
      'places.id,places.displayName,places.location,places.types,places.priceLevel,places.regularOpeningHours,places.formattedAddress,places.googleMapsUri';
    const NEARBY_LIGHT_FIELD_MASK =
      'places.id,places.location,places.types,places.priceLevel,places.regularOpeningHours';

    const fetchNearby = (
      includedTypes: string[],
      radius: number,
      maxResultCount: number,
      rankPreference: 'DISTANCE' | 'POPULARITY',
      fieldMask = NEARBY_FULL_FIELD_MASK
    ) =>
      fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify({
          includedTypes,
          maxResultCount,
          rankPreference,
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius,
            },
          },
        }),
      });

    // 2. Category-isolated Nearby Searches (1 km) so dense clinics/gyms/stores never starve transit or other anchors
    const nearbyTransit1kmPromise = fetchNearby(
      ['subway_station', 'light_rail_station', 'train_station', 'transit_station', 'bus_station'],
      1000.0,
      10,
      'DISTANCE'
    );

    const nearbyEssentials1kmPromise = fetchNearby(
      ['supermarket', 'grocery_store', 'pharmacy', 'laundry'],
      1000.0,
      16,
      'DISTANCE'
    );

    const nearbyLifestyle1kmPromise = fetchNearby(
      ['convenience_store', 'gym', 'fitness_center', 'park'],
      1000.0,
      16,
      'DISTANCE'
    );

    // 3. Dedicated 2 km Healthcare search (isolated from restaurants & solo doctor offices) + 2 km Food & Delivery density
    const nearbyHealthcare2kmPromise = fetchNearby(
      ['hospital', 'general_hospital', 'medical_clinic'],
      2000.0,
      12,
      'POPULARITY'
    );

    const nearbyFoodDelivery2kmPromise = fetchNearby(
      ['restaurant', 'fast_food_restaurant', 'hardware_store', 'courier_service', 'post_office'],
      2000.0,
      20,
      'POPULARITY',
      NEARBY_LIGHT_FIELD_MASK
    );

    // 3b. Lightweight Text Search (750m bias) for Metro Manila water refilling stations
    const waterStationPromise = fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.location,places.formattedAddress,places.googleMapsUri',
      },
      body: JSON.stringify({
        textQuery: 'water refilling station',
        maxResultCount: 4,
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 750.0,
          },
        },
      }),
    }).catch(() => null);

    // 3c. Zero-cost Sakay.ph GTFS spatial transit route coverage
    const sakayPromise = lookupSakayRouteCoverage(lat, lng).catch(() => null);

    // 4. Routes API — Peak (Tuesday 8:15 AM PHT) & Off-Peak (Sunday 2:00 AM PHT) to Target CBD
    const peakDeparture = nextWeekdayTimeIso(2, 8, 15);
    const offPeakDeparture = nextWeekdayTimeIso(0, 2, 0);

    const routePayload = (departureTime: string) =>
      JSON.stringify({
        origin: { location: { latLng: { latitude: lat, longitude: lng } } },
        destination: { location: { latLng: { latitude: cbd.lat, longitude: cbd.lng } } },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
        departureTime,
      });

    const peakRoutePromise = fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
      },
      body: routePayload(peakDeparture),
    });

    const offPeakRoutePromise = fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
      },
      body: routePayload(offPeakDeparture),
    });

    const [
      transitResp,
      essentialsResp,
      lifestyleResp,
      healthcareResp,
      foodDeliveryResp,
      peakResp,
      offPeakResp,
      waterResp,
      sakayCoverage,
    ] = await Promise.all([
      nearbyTransit1kmPromise,
      nearbyEssentials1kmPromise,
      nearbyLifestyle1kmPromise,
      nearbyHealthcare2kmPromise,
      nearbyFoodDelivery2kmPromise,
      peakRoutePromise,
      offPeakRoutePromise,
      waterStationPromise,
      sakayPromise,
    ]);

    const [
      transitText,
      essentialsText,
      lifestyleText,
      healthcareText,
      foodDeliveryText,
      peakText,
      offPeakText,
      waterText,
    ] = await Promise.all([
      transitResp.text(),
      essentialsResp.text(),
      lifestyleResp.text(),
      healthcareResp.text(),
      foodDeliveryResp.text(),
      peakResp.text(),
      offPeakResp.text(),
      waterResp ? waterResp.text() : Promise.resolve(''),
    ]);

    checkQuota(transitResp.status, transitText);
    checkQuota(essentialsResp.status, essentialsText);
    checkQuota(lifestyleResp.status, lifestyleText);
    checkQuota(healthcareResp.status, healthcareText);
    checkQuota(foodDeliveryResp.status, foodDeliveryText);
    checkQuota(peakResp.status, peakText);
    checkQuota(offPeakResp.status, offPeakText);

    if (quotaExceeded) {
      const fallback = await buildZeroQuotaEvaluateFallback({
        lat,
        lng,
        targetCbdId,
        buildingName: placeDetails?.displayName?.text || buildingName,
        address: placeDetails?.formattedAddress || address,
        barangayHint,
        reason: 'maps_quota_exceeded',
        existingSakay: sakayCoverage,
      });
      res.json(fallback);
      return;
    }

    const parsePlacesList = (ok: boolean, rawText: string): PlacesNewResult[] => {
      if (!ok || !rawText) return [];
      try {
        const parsed = JSON.parse(rawText);
        return Array.isArray(parsed.places) ? parsed.places : [];
      } catch {
        return [];
      }
    };

    const transitPlaces = parsePlacesList(transitResp.ok, transitText);
    const essentialsPlaces = parsePlacesList(essentialsResp.ok, essentialsText);
    const lifestylePlaces = parsePlacesList(lifestyleResp.ok, lifestyleText);
    const healthcarePlaces = parsePlacesList(healthcareResp.ok, healthcareText);
    const nearby2Places = parsePlacesList(foodDeliveryResp.ok, foodDeliveryText);
    const waterPlaces = parsePlacesList(Boolean(waterResp && waterResp.ok), waterText);

    const nearby1Places: PlacesNewResult[] = [
      ...transitPlaces,
      ...essentialsPlaces,
      ...lifestylePlaces,
    ];

    const mappedPlaces: NearbyPlaceItem[] = [];
    const seenPlaceIds = new Set<string>();
    const transitStops: NearbyPlaceItem[] = [];
    let hasGrocery15Min = false;
    let hasPharmacy15Min = false;
    let hasConvenience15Min = false;
    let hasWaterStation15Min = false;
    let hasLaundry15Min = false;
    let hasHospital2km = false;
    let hasUrgentClinic1km = false;
    let hasGym1km = false;
    let hasParkWithin1km = false;
    let open247Within500m = 0;
    const priceLevels: number[] = [];

    for (const p of nearby1Places) {
      const pLat = p.location?.latitude;
      const pLng = p.location?.longitude;
      if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      if (p.id && seenPlaceIds.has(p.id)) continue;
      if (p.id) seenPlaceIds.add(p.id);

      const dist = haversineMeters(lat, lng, pLat, pLng);
      const walkMin = Math.max(1, Math.round(dist / 78)); // ~4.7 km/h metro walking pace
      const types = p.types || [];
      const open247 = isLikelyOpen247(p.regularOpeningHours);
      const priceLevel = parsePriceLevel(p.priceLevel);

      if (open247 && dist <= 500) {
        open247Within500m += 1;
      }

      let category: NearbyPlaceItem['category'] | null = null;
      if (
        types.some((t) =>
          ['subway_station', 'light_rail_station', 'train_station', 'transit_station', 'bus_station'].includes(t)
        )
      ) {
        category = 'transit';
      } else if (types.some((t) => ['supermarket', 'grocery_store'].includes(t))) {
        category = 'grocery';
        if (dist <= 1000) hasGrocery15Min = true;
        if (priceLevel) priceLevels.push(priceLevel);
      } else if (types.includes('pharmacy')) {
        category = 'pharmacy';
        if (dist <= 1000) hasPharmacy15Min = true;
      } else if (types.includes('convenience_store')) {
        category = 'convenience';
        if (dist <= 600 || (open247 && dist <= 750)) hasConvenience15Min = true;
      } else if (types.includes('laundry')) {
        category = 'laundry';
        if (dist <= 1000) hasLaundry15Min = true;
      } else if (types.some((t) => ['gym', 'fitness_center'].includes(t))) {
        category = 'gym';
        if (dist <= 1000) hasGym1km = true;
      } else if (types.includes('park')) {
        category = 'park';
        if (dist <= 1000) hasParkWithin1km = true;
      }

      if (category) {
        const item: NearbyPlaceItem = {
          id: p.id || `${category}_${dist}_${mappedPlaces.length}`,
          name: p.displayName?.text || category,
          category,
          lat: pLat,
          lng: pLng,
          distanceMeters: dist,
          walkMinutes: walkMin,
          priceLevel,
          isOpen247: open247,
          address: p.formattedAddress,
          googleMapsUri: isSafeHttpUrl(p.googleMapsUri) ? p.googleMapsUri : undefined,
        };
        mappedPlaces.push(item);
        if (category === 'transit') {
          transitStops.push(item);
        }
      }
    }

    for (const hp of healthcarePlaces) {
      const pLat = hp.location?.latitude;
      const pLng = hp.location?.longitude;
      if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      const dist = haversineMeters(lat, lng, pLat, pLng);
      const types = hp.types || [];
      const isHospital = types.includes('hospital') || types.includes('general_hospital');
      const open247 = isLikelyOpen247(hp.regularOpeningHours);
      const priceLevel = parsePriceLevel(hp.priceLevel);

      if (isHospital && dist <= 2000) {
        hasHospital2km = true;
      }
      if (dist <= 1000) {
        hasUrgentClinic1km = true;
      }
      if (open247 && dist <= 500) {
        open247Within500m += 1;
      }

      // Plot hospitals up to 2 km and urgent clinics within 1 km
      if ((isHospital && dist <= 2000) || dist <= 1000) {
        if (hp.id && seenPlaceIds.has(hp.id)) continue;
        if (hp.id) seenPlaceIds.add(hp.id);
        mappedPlaces.push({
          id: hp.id || `hospital_${dist}_${mappedPlaces.length}`,
          name: hp.displayName?.text || (isHospital ? 'Hospital' : 'Medical Clinic'),
          category: 'hospital',
          lat: pLat,
          lng: pLng,
          distanceMeters: dist,
          walkMinutes: Math.max(1, Math.round(dist / 78)),
          priceLevel,
          isOpen247: open247,
          address: hp.formattedAddress,
          googleMapsUri: isSafeHttpUrl(hp.googleMapsUri) ? hp.googleMapsUri : undefined,
        });
      }
    }

    for (const wp of waterPlaces) {
      const pLat = wp.location?.latitude;
      const pLng = wp.location?.longitude;
      if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      const dist = haversineMeters(lat, lng, pLat, pLng);
      if (dist <= 850) {
        hasWaterStation15Min = true;
        if (wp.id && seenPlaceIds.has(wp.id)) continue;
        if (wp.id) seenPlaceIds.add(wp.id);
        mappedPlaces.push({
          id: wp.id || `water_${dist}_${mappedPlaces.length}`,
          name: wp.displayName?.text || 'Water Refilling Station',
          category: 'water',
          lat: pLat,
          lng: pLng,
          distanceMeters: dist,
          walkMinutes: Math.max(1, Math.round(dist / 78)),
          priceLevel: 1,
          isOpen247: false,
          address: wp.formattedAddress,
          googleMapsUri: isSafeHttpUrl(wp.googleMapsUri) ? wp.googleMapsUri : undefined,
        });
      }
    }

    for (const p of nearby2Places) {
      const pl = parsePriceLevel(p.priceLevel);
      if (pl) priceLevels.push(pl);
      const pLat = p.location?.latitude;
      const pLng = p.location?.longitude;
      if (typeof pLat === 'number' && typeof pLng === 'number') {
        const dist = haversineMeters(lat, lng, pLat, pLng);
        const open247 = isLikelyOpen247(p.regularOpeningHours);
        if (open247 && dist <= 500) {
          open247Within500m += 1;
        }
      }
    }

    const balancedNearbyPlaces = selectBalancedNearbyPlaces(mappedPlaces, 42);
    const hasLaundryWater15Min = hasWaterStation15Min || hasLaundry15Min;

    transitStops.sort((a, b) => a.distanceMeters - b.distanceMeters);
    const nearestTransit = transitStops[0] || null;
    const distinctTransitNames = Array.from(new Set(transitStops.map((t) => t.name))).slice(0, 5);

    const avgPrice =
      priceLevels.length > 0
        ? priceLevels.reduce((sum, v) => sum + v, 0) / priceLevels.length
        : null;
    const groceryAffordabilityTier: AffordabilityTier =
      avgPrice === null ? 2 : avgPrice <= 1.45 ? 1 : avgPrice <= 2.3 ? 2 : 3;

    // Parse routes durations
    const peakData = peakResp.ok ? JSON.parse(peakText) : null;
    const offPeakData = offPeakResp.ok ? JSON.parse(offPeakText) : null;
    const peakSec = parseDurationSeconds(peakData?.routes?.[0]?.duration);
    const offPeakSec = parseDurationSeconds(offPeakData?.routes?.[0]?.duration);
    const peakCommuteMinutes = peakSec !== null ? Math.max(1, Math.round(peakSec / 60)) : null;
    const offPeakCommuteMinutes = offPeakSec !== null ? Math.max(1, Math.round(offPeakSec / 60)) : null;

    // Extract barangay / locality
    const addrComp = placeDetails?.addressComponents || [];
    const sublocality =
      addrComp.find((c) => c.types?.includes('sublocality_level_1') || c.types?.includes('neighborhood'))
        ?.longText || '';
    const locality =
      addrComp.find((c) => c.types?.includes('locality'))?.longText || '';
    const resolvedBarangay = resolveCleanBarangayLabel(
      sublocality,
      locality,
      barangayHint,
      address
    );
    const resolvedAddress = placeDetails?.formattedAddress || address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const resolvedName = placeDetails?.displayName?.text || buildingName || resolvedAddress.split(',')[0];

    // Reviews analysis
    const reviewStats = analyzeReviewsDeterministically(placeDetails?.reviews || [], placeDetails?.rating);

    const signals: Partial<RawEvaluationSignals> = {
      nearestTransitName: nearestTransit?.name || null,
      nearestTransitDistanceKm:
        nearestTransit !== null ? Number((nearestTransit.distanceMeters / 1000).toFixed(2)) : null,
      transitLinesWithin1km: distinctTransitNames.length,
      transitLineNames: distinctTransitNames,
      sakayRoutesWithinWalk: sakayCoverage ? sakayCoverage.routesWithinWalk : null,
      sakayRoutesInBarangay: sakayCoverage ? sakayCoverage.routesInBarangay : null,
      sakayModesWithinWalk: sakayCoverage ? sakayCoverage.modesWithinWalk : null,
      sakayRouteNames: sakayCoverage ? sakayCoverage.sampleRouteNames : [],
      peakCommuteMinutes,
      offPeakCommuteMinutes,
      open247Within500m,
      hasGrocery15Min,
      hasPharmacy15Min,
      hasConvenience15Min,
      hasWaterStation15Min,
      hasLaundry15Min,
      hasLaundryWater15Min,
      hasHospital2km,
      hasUrgentClinic1km,
      hasGym1km,
      groceryAffordabilityTier,
      deliveryHubsWithin2km: nearby2Places.length,
      hasParkWithin1km,
      distanceToHighwayOrMrtMeters: nearestTransit ? nearestTransit.distanceMeters : null,
      nearestNoiseSource: nearestTransit ? nearestTransit.name : null,
      nearbyPlaces: balancedNearbyPlaces,
      googleRating: typeof placeDetails?.rating === 'number' ? placeDetails.rating : null,
      recencyWeightedRating: reviewStats.recencyWeightedRating,
      reviewCount: typeof placeDetails?.userRatingCount === 'number' ? placeDetails.userRatingCount : 0,
      redFlagReviewPct: reviewStats.redFlagReviewPct,
      redFlagBreakdown: reviewStats.redFlagBreakdown,
      greenFlagHighlights: reviewStats.greenFlagHighlights,
      airbnbDensityWarning: reviewStats.airbnbDensityWarning,
      riderFrictionWarning: reviewStats.riderFrictionWarning,
      sampleReviews: reviewStats.sampleReviews,
      googleMapsPlaceUri: isSafeHttpUrl(placeDetails?.googleMapsUri) ? placeDetails.googleMapsUri : null,
    };

    const barangayMedian = computeBarangayMedian(
      `${resolvedBarangay} ${resolvedAddress}`,
      targetCbdId
    );
    const result = {
      buildingName: resolvedName,
      address: resolvedAddress,
      barangay: resolvedBarangay,
      estimatedMedianPhpPerSqm:
        barangayMedian.medianPhpPerSqm ||
        estimateAreaMedianRate(`${resolvedBarangay} ${resolvedAddress}`, targetCbdId),
      barangayMedian,
      signals,
    };

    setCached(cacheKey, result);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? redactSecretLikeTokens(err.message) : 'Unknown error';
    console.warn(`[maps] /api/maps/evaluate-location failed: ${msg}`);
    res.status(500).json({ error: 'Unable to evaluate this location with Google Maps right now. Please try again.' });
  }
});

function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Model returned an unreadable response format.');
  }
}

function parseGeminiError(
  err: unknown,
  context: 'discover' | 'intelligence' = 'intelligence'
): {
  status: number;
  code: 'QUOTA_EXCEEDED' | 'AUTH_ERROR' | 'UPSTREAM_ERROR';
  message: string;
} {
  const e = err as {
    status?: number;
    statusCode?: number;
    message?: string;
    data$?: {
      httpMeta?: { response?: { status?: number } };
      error?: { code?: number; status?: string; message?: string };
    };
  };

  const rawStatus =
    e?.statusCode ??
    e?.status ??
    e?.data$?.error?.code ??
    e?.data$?.httpMeta?.response?.status ??
    0;
  const rawMessage = e?.data$?.error?.message || e?.message || 'Gemini request failed.';
  const upper = `${e?.data$?.error?.status || ''} ${rawMessage}`.toUpperCase();

  if (
    rawStatus === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('EXCEEDED YOUR CURRENT QUOTA') ||
    upper.includes('RATE LIMIT')
  ) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        context === 'discover'
          ? 'Gemini Search quota was reached for Lamudi, Rentpad & Carousell. Enable Rent.ph or DotProperty in Filters for live listings, or paste any listing from Facebook Marketplace.'
          : 'Gemini Search grounding quota was reached (429). Upgrade to a billing-enabled API key in Settings > Secrets, or enter hazard & fiber details manually in Pillar S3 & S6.',
    };
  }

  if (
    rawStatus === 401 ||
    rawStatus === 403 ||
    upper.includes('API_KEY') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED')
  ) {
    return {
      status: rawStatus === 401 || rawStatus === 403 ? rawStatus : 403,
      code: 'AUTH_ERROR',
      message:
        'Gemini API key is missing, invalid, or lacks permission. Check GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  return {
    status: rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502,
    code: 'UPSTREAM_ERROR',
    message: rawMessage.length > 220 ? `${rawMessage.slice(0, 220)}...` : rawMessage,
  };
}

app.post('/api/intelligence/hazards-and-sentiment', async (req, res) => {
  try {
    const {
      buildingName,
      address,
      barangay,
      lat,
      lng,
      sampleReviews = [],
      forceRefresh = false,
      deepVerify = false,
    } = req.body as {
      buildingName: string;
      address: string;
      barangay: string;
      lat: number;
      lng: number;
      sampleReviews?: ReviewSignal[];
      forceRefresh?: boolean;
      deepVerify?: boolean;
    };

    const cleanBuildingName = String(buildingName || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 160);
    const cleanAddress = String(address || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
    const cleanBarangay = String(barangay || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120);

    if (!cleanBuildingName && !cleanAddress) {
      res.status(400).json({ error: 'buildingName or address is required.', code: 'UPSTREAM_ERROR' });
      return;
    }

    const safeLat =
      typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : 14.5764;
    const safeLng =
      typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : 121.0507;
    const boundedReviews: ReviewSignal[] = Array.isArray(sampleReviews)
      ? sampleReviews.slice(0, 6).map((r) => ({
          author: String(r?.author || 'Google Reviewer').slice(0, 80),
          rating: typeof r?.rating === 'number' && Number.isFinite(r.rating) ? Math.min(5, Math.max(0, r.rating)) : 0,
          relativeTime: String(r?.relativeTime || '').slice(0, 48),
          publishedWithin12Months: Boolean(r?.publishedWithin12Months),
          text: String(r?.text || '').replace(/[\r\n]+/g, ' ').slice(0, 320),
          redFlagsMatched: Array.isArray(r?.redFlagsMatched)
            ? r.redFlagsMatched.filter((x): x is string => typeof x === 'string').slice(0, 8)
            : [],
          greenFlagsMatched: Array.isArray(r?.greenFlagsMatched)
            ? r.greenFlagsMatched.filter((x): x is string => typeof x === 'string').slice(0, 8)
            : [],
        }))
      : [];

    const hazardKey = `hazard:v2:${normalizeBarangayKey(cleanBuildingName || cleanAddress)}:${normalizeBarangayKey(cleanBarangay)}:${safeLat.toFixed(3)},${safeLng.toFixed(3)}`;

    if (!forceRefresh) {
      const persistedHazard = getCachedHazardProfile(hazardKey);
      const isDeepCacheSufficient =
        !deepVerify ||
        persistedHazard?.dataSourceMode === 'deep_web_verified' ||
        (persistedHazard?.dataSourceMode === 'deep_spatial_verified' &&
          Date.now() < searchGroundingCooldownUntil);

      if (persistedHazard && isDeepCacheSufficient) {
        res.json({
          ...persistedHazard,
          dataSourceMode: persistedHazard.dataSourceMode || 'direct_ph',
          searchGrounded: persistedHazard.dataSourceMode === 'deep_web_verified',
          cached: true,
        });
        return;
      }
    }

    // PHASE A: Zero-Search-Quota Direct PH Fetchers (always runs first, parallel)
    const evidence = await gatherDirectPhHazardEvidence({
      buildingName: cleanBuildingName || cleanAddress,
      address: cleanAddress || cleanBarangay || '',
      barangay: cleanBarangay || '',
      lat: safeLat,
      lng: safeLng,
      sampleReviews: boundedReviews,
    });
    const baseline = buildDeterministicHazardProfile(evidence, boundedReviews);

    const validFlood: FloodRiskTier[] = ['low', 'medium', 'high', 'unknown'];
    const validFault: FaultProximityTier[] = ['gt_1km', '200m_to_1km', 'lt_200m', 'unknown'];
    const validFire: FireRiskTier[] = ['low', 'moderate', 'high', 'unknown'];
    const validSignal: IndoorSignalTier[] = ['strong', 'moderate', 'weak', 'unknown'];

    const reviewsBlock =
      boundedReviews.length > 0
        ? boundedReviews
            .map(
              (r, i) =>
                `Review ${i + 1} (${r.rating} stars, ${r.relativeTime || 'recent'}): ${r.text}`
            )
            .join('\n')
        : 'No individual review texts available.';

    // OPTIONAL PHASE C: Combined Deep Verify (ONLY when explicitly requested by user)
    // Layer 1 (Always-Free): Open-Meteo Elevation + OSM Overpass (waterways, fire stations, roads) + Building RSS
    // Layer 2 (Opportunistic): Gemini Search Grounding (skipped immediately if in cooldown)
    let deepVerifyWarning: string | undefined;
    let spatialEvidence: DeepSpatialEvidence | null = null;

    if (deepVerify) {
      const spatialPromise = gatherDeepSpatialEvidence({
        buildingName: cleanBuildingName || cleanAddress,
        barangay: cleanBarangay || '',
        address: cleanAddress || cleanBarangay || '',
        lat: safeLat,
        lng: safeLng,
      });

      const canAttemptWebSearch =
        Boolean(process.env.GEMINI_API_KEY) && Date.now() >= searchGroundingCooldownUntil;

      const webSearchPromise = canAttemptWebSearch
        ? (async () => {
            const ai = getGeminiClient();
            const deepPrompt = `Research this exact Metro Manila residential location using Google Search and analyze the provided Google Reviews snippets.

Location:
- Building / Place: ${cleanBuildingName}
- Address: ${cleanAddress}
- Barangay / City: ${cleanBarangay}
- Coordinates: ${safeLat}, ${safeLng}
- Computed PHIVOLCS West Valley Fault Distance: ${evidence.fault.distanceMeters} m (${evidence.fault.tier})
- Direct PH Fiber Registry Baseline: ${evidence.fiber.fiberProviders.join(', ') || 'None'}

Actual Google Reviews:
${reviewsBlock}

Verify using Google Search:
1. UP Project NOAH flood hazard susceptibility for this exact street/barangay ("low", "medium", "high", or "unknown").
2. Confirm PHIVOLCS FaultFinder proximity ("gt_1km", "200m_to_1km", "lt_200m", or "unknown").
3. Confirmed residential/structural fire alarms over the last 36 months using TXTFIRE (site:txtfire.net) and PH news. Ignore false/negative alarms and grass fires. Classify fireRiskTier ("low", "moderate", "high", "unknown") and fireIncidentCount36m (0..20 or null).
4. Recent Meralco power interruptions or Maynilad/Manila Water recurring outage advisories (integer 0 to 4).
5. Confirmed Fiber ISP providers serving this condo/street (e.g., "PLDT Home Fibr", "Converge ICT", "Globe GFiber").
6. Indoor cellular/5G signal quality if explicitly discussed ("strong", "moderate", "weak", or "unknown").
7. Road chokepoints / one-way / U-turn artery friction getting onto EDSA, C5, Commonwealth, or nearest main road.
8. Upcoming nearby condo construction, pile-driving, mall, or subway station works in recent news.
9. One-sentence resident sentiment summary strictly grounded in the provided Google Reviews (or empty string if none).

Return ONLY a single raw JSON object (no markdown fences) with these exact keys:
{
  "floodRiskTier": "low" | "medium" | "high" | "unknown",
  "floodSummary": string,
  "faultProximityTier": "gt_1km" | "200m_to_1km" | "lt_200m" | "unknown",
  "faultSummary": string,
  "fireRiskTier": "low" | "moderate" | "high" | "unknown",
  "fireSummary": string,
  "fireIncidentCount36m": number | null,
  "utilityOutageClusters": number,
  "utilitySummary": string,
  "fiberProviders": string[],
  "indoorSignalTier": "strong" | "moderate" | "weak" | "unknown",
  "chokepointSummary": string,
  "constructionAdvisory": string,
  "sentimentSummary": string
}`;

            const groundedCall = ai.interactions.create({
              model: 'gemini-helium',
              input: deepPrompt,
              tools: [{ type: 'google_search' }],
              generation_config: { thinking_level: 'low' },
              store: false,
            });
            groundedCall.catch((bgErr) => {
              const parsedBg = parseGeminiError(bgErr, 'intelligence');
              if (parsedBg.code === 'QUOTA_EXCEEDED') {
                searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_COOLDOWN_MS;
              }
            });

            return await raceWithTimeout(groundedCall, 18000, 'Gemini Deep Web Verify');
          })()
        : Promise.reject(new Error('SEARCH_GROUNDING_COOLDOWN'));

      const [spatialSettled, webSettled] = await Promise.allSettled([
        spatialPromise,
        webSearchPromise,
      ]);

      if (spatialSettled.status === 'fulfilled') {
        spatialEvidence = spatialSettled.value;
      }

      if (webSettled.status === 'fulfilled') {
        const groundedInteraction = webSettled.value;
        const citationMap = new Map<string, Citation>();
        for (const step of groundedInteraction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (ann.type === 'url_citation' && isSafeHttpUrl(ann.url) && !citationMap.has(ann.url)) {
                    try {
                      citationMap.set(ann.url, {
                        title: ann.title || new URL(ann.url).hostname,
                        url: ann.url,
                      });
                    } catch {
                      // Ignore malformed URLs
                    }
                  }
                }
              }
            }
          }
        }
        for (const cite of [...(spatialEvidence?.citations ?? []), ...evidence.citations]) {
          if (!citationMap.has(cite.url) && citationMap.size < 6) {
            citationMap.set(cite.url, cite);
          }
        }

        const parsedDeep = extractJsonObject(groundedInteraction.output_text || '{}') as Partial<DirectHazardProfileResult>;
        const deepFibers = Array.isArray(parsedDeep.fiberProviders)
          ? parsedDeep.fiberProviders.filter((v): v is string => typeof v === 'string' && v.trim().length > 1)
          : [];
        const mergedFibers = Array.from(
          new Set([...deepFibers, ...evidence.fiber.fiberProviders])
        ).slice(0, 5);

        let verifiedResult: DirectHazardProfileResult = {
          floodRiskTier:
            validFlood.includes(parsedDeep.floodRiskTier as FloodRiskTier) && parsedDeep.floodRiskTier !== 'unknown'
              ? (parsedDeep.floodRiskTier as FloodRiskTier)
              : baseline.floodRiskTier,
          floodSummary: parsedDeep.floodSummary || baseline.floodSummary,
          // Anchor fault tier to deterministic West Valley Fault geometry so LLM never hallucinates distance
          faultProximityTier: evidence.fault.tier,
          faultDistanceMeters: evidence.fault.distanceMeters,
          faultSummary: parsedDeep.faultSummary
            ? `${parsedDeep.faultSummary} (Computed trace distance: ${evidence.fault.distanceMeters >= 1000 ? `${(evidence.fault.distanceMeters / 1000).toFixed(2)} km` : `${evidence.fault.distanceMeters} m`}).`
            : baseline.faultSummary,
          fireRiskTier:
            validFire.includes(parsedDeep.fireRiskTier as FireRiskTier) && parsedDeep.fireRiskTier !== 'unknown'
              ? (parsedDeep.fireRiskTier as FireRiskTier)
              : baseline.fireRiskTier,
          fireSummary: parsedDeep.fireSummary || baseline.fireSummary,
          fireIncidentCount36m:
            typeof parsedDeep.fireIncidentCount36m === 'number' && !Number.isNaN(parsedDeep.fireIncidentCount36m)
              ? Math.max(0, Math.min(30, Math.round(parsedDeep.fireIncidentCount36m)))
              : baseline.fireIncidentCount36m,
          utilityOutageClusters:
            typeof parsedDeep.utilityOutageClusters === 'number' && !Number.isNaN(parsedDeep.utilityOutageClusters)
              ? Math.max(0, Math.min(4, Math.round(parsedDeep.utilityOutageClusters)))
              : baseline.utilityOutageClusters,
          utilitySummary: parsedDeep.utilitySummary || baseline.utilitySummary,
          fiberProviders: mergedFibers,
          fiberChecked: mergedFibers.length > 0,
          fiberSourceNote:
            deepFibers.length > 0
              ? 'Verified via live Deep Verify (Spatial + Web) & Metro Manila Fiber Registry (confirm open port slots with PMO).'
              : baseline.fiberSourceNote,
          indoorSignalTier:
            validSignal.includes(parsedDeep.indoorSignalTier as IndoorSignalTier) && parsedDeep.indoorSignalTier !== 'unknown'
              ? (parsedDeep.indoorSignalTier as IndoorSignalTier)
              : baseline.indoorSignalTier,
          chokepointSummary: parsedDeep.chokepointSummary || baseline.chokepointSummary,
          constructionAdvisory: parsedDeep.constructionAdvisory || baseline.constructionAdvisory,
          sentimentSummary: parsedDeep.sentimentSummary || baseline.sentimentSummary,
          hazardCitations: Array.from(citationMap.values()).slice(0, 6),
          dataSourceMode: 'deep_web_verified',
        };

        if (spatialEvidence) {
          verifiedResult = applyDeepSpatialEvidenceToProfile(
            verifiedResult,
            spatialEvidence,
            'deep_web_verified'
          );
        }

        const savedDeep = saveHazardProfileCache(hazardKey, verifiedResult);
        res.json({
          ...savedDeep,
          cached: false,
          searchGrounded: true,
          dataSourceMode: 'deep_web_verified',
        });
        return;
      } else {
        const deepErr = webSettled.reason;
        const isCooldown = deepErr instanceof Error && deepErr.message === 'SEARCH_GROUNDING_COOLDOWN';
        const isTimeout = deepErr instanceof Error && deepErr.message.includes('timed out');
        const parsedErr = isCooldown ? null : parseGeminiError(deepErr, 'intelligence');
        if (parsedErr?.code === 'QUOTA_EXCEEDED' || isTimeout) {
          searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_COOLDOWN_MS;
        }
        deepVerifyWarning =
          'Deep Spatial Verify completed (terrain elevation, OpenStreetMap waterways & fire stations, and building-level PH news). Live web search is temporarily rate-limited on this API key.';
      }
    }

    // Apply free Deep Spatial evidence to baseline if Deep Verify was triggered
    const workingBaseline: DirectHazardProfileResult = spatialEvidence
      ? applyDeepSpatialEvidenceToProfile(baseline, spatialEvidence, 'deep_spatial_verified')
      : baseline;

    // PHASE B: Plain Gemini JSON Synthesis (ZERO Search Grounding Quota)
    let finalResult: DirectHazardProfileResult = workingBaseline;
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = getGeminiClient();
        const spatialDigest = spatialEvidence
          ? [
              spatialEvidence.elevation.elevationMeters !== null
                ? `- Terrain Elevation (Open-Meteo): ~${Math.round(spatialEvidence.elevation.elevationMeters)}m ASL (300m surrounding avg: ${spatialEvidence.elevation.surroundingAvgElevationMeters}m, basin dip: ${spatialEvidence.elevation.basinDipMeters}m)`
                : null,
              spatialEvidence.overpass.nearestWaterway
                ? `- Nearest Mapped Waterway (OSM): ${spatialEvidence.overpass.nearestWaterway.name} (${spatialEvidence.overpass.nearestWaterway.distanceMeters}m away)`
                : null,
              spatialEvidence.overpass.nearestFireStation
                ? `- Nearest Mapped Fire Station (OSM): ${spatialEvidence.overpass.nearestFireStation.name} (${spatialEvidence.overpass.nearestFireStation.distanceMeters}m away)`
                : null,
              spatialEvidence.overpass.nearestMajorRoad
                ? `- Nearest Arterial Road (OSM): ${spatialEvidence.overpass.nearestMajorRoad.name} (${spatialEvidence.overpass.nearestMajorRoad.distanceMeters}m away)`
                : null,
              spatialEvidence.buildingNewsItems.length > 0
                ? `- Building-Specific PH News:\n${spatialEvidence.buildingNewsItems.map((i) => `  * ${i.title} (${i.source})`).join('\n')}`
                : null,
            ]
              .filter(Boolean)
              .join('\n')
          : '';

        const rssDigest = [
          evidence.fireNewsItems.length > 0
            ? `Fire Headlines (36m PH News RSS):\n${evidence.fireNewsItems.map((i) => `- [${i.pubDate?.slice(0, 16) || 'recent'}] ${i.title} (${i.source})`).join('\n')}`
            : 'Fire Headlines (36m PH News RSS): None found.',
          evidence.txtfireItems.length > 0
            ? `TXTFIRE Historical Archive (<=2022):\n${evidence.txtfireItems.map((i) => `- [${i.date}] ${i.title}`).join('\n')}`
            : 'TXTFIRE Historical Archive: None matched.',
          evidence.floodNewsItems.length > 0
            ? `Flood Headlines (PH News RSS):\n${evidence.floodNewsItems.map((i) => `- [${i.pubDate?.slice(0, 16) || 'recent'}] ${i.title} (${i.source})`).join('\n')}`
            : 'Flood Headlines (PH News RSS): None found.',
          evidence.outageNewsItems.length > 0
            ? `Meralco/Water Outage Headlines (18m PH News RSS):\n${evidence.outageNewsItems.map((i) => `- [${i.pubDate?.slice(0, 16) || 'recent'}] ${i.title} (${i.source})`).join('\n')}`
            : 'Utility Outage Headlines: None found.',
          evidence.constructionNewsItems.length > 0
            ? `Nearby Construction Headlines (18m PH News RSS):\n${evidence.constructionNewsItems.map((i) => `- [${i.pubDate?.slice(0, 16) || 'recent'}] ${i.title} (${i.source})`).join('\n')}`
            : 'Nearby Construction Headlines: None found.',
        ].join('\n\n');

        const synthesisPrompt = `You are synthesizing real, pre-fetched Metro Manila residential hazard data and Google Reviews into concise, honest summaries. Do NOT invent incidents or ISPs that are not in the provided evidence.

Location:
- Building / Place: ${cleanBuildingName}
- Address: ${cleanAddress}
- Barangay / City: ${cleanBarangay}
- Computed PHIVOLCS West Valley Fault Distance: ${evidence.fault.distanceMeters} m (tier: ${evidence.fault.tier}, nearest segment: ${evidence.fault.nearestSegmentLabel})
- UP NOAH Barangay Flood Baseline: ${evidence.floodBaseline.tier} (${evidence.floodBaseline.matchedArea}) — ${evidence.floodBaseline.summary}
- Detected Fiber ISPs (Reviews + Condo Registry): ${workingBaseline.fiberProviders.join(', ') || 'None'}
${spatialDigest ? `\nDeep Spatial & Building Telemetry:\n${spatialDigest}` : ''}

Fetched Live Philippine News & TXTFIRE Evidence:
${rssDigest}

Actual Google Reviews:
${reviewsBlock}

Instructions:
1. Refine floodRiskTier ("low" | "medium" | "high") starting from the UP NOAH baseline and escalating only if the fetched flood headlines or low-lying basin + waterway proximity clearly indicate severe local flooding.
2. Count ONLY confirmed structural/residential fires in THIS barangay/city from the fetched Fire Headlines (strictly ignore unrelated cities, grass fires, drills, or false alarms). Classify fireRiskTier ("low" = 0 confirmed, "moderate" = 1-2 1st-alarm fires or recurring historical TXTFIRE corridor, "high" = 3+ confirmed fires or any 2nd+ alarm/Task Force blaze) and fireIncidentCount36m (integer 0..20).
3. Count relevant Meralco/Maynilad/Manila Water outage clusters for this area (integer 0..4) from the fetched Outage Headlines.
4. Provide a concise 1-sentence chokepointSummary for getting onto major Metro Manila arteries from this exact address, a 1-sentence constructionAdvisory strictly grounded in the Construction Headlines (or note none surfaced), and a 1-sentence sentimentSummary strictly grounded in the provided Google Reviews (or empty string if no reviews).

Return ONLY a valid JSON object with these exact keys:
{
  "floodRiskTier": "low" | "medium" | "high",
  "floodSummary": string,
  "fireRiskTier": "low" | "moderate" | "high",
  "fireSummary": string,
  "fireIncidentCount36m": number,
  "utilityOutageClusters": number,
  "utilitySummary": string,
  "chokepointSummary": string,
  "constructionAdvisory": string,
  "sentimentSummary": string
}`;

        const synthInteraction = await raceWithTimeout(
          ai.interactions.create({
            model: 'gemini-helium',
            input: synthesisPrompt,
            generation_config: { thinking_level: 'low' },
            response_format: { type: 'text', mime_type: 'application/json' },
            store: false,
          }),
          8000,
          'Gemini hazard synthesis'
        );

        const parsed = extractJsonObject(synthInteraction.output_text || '{}') as Partial<DirectHazardProfileResult>;
        finalResult = {
          ...workingBaseline,
          floodRiskTier:
            validFlood.includes(parsed.floodRiskTier as FloodRiskTier) && parsed.floodRiskTier !== 'unknown'
              ? (parsed.floodRiskTier as FloodRiskTier)
              : workingBaseline.floodRiskTier,
          floodSummary: parsed.floodSummary || workingBaseline.floodSummary,
          // Always keep deterministic PHIVOLCS West Valley Fault distance & tier
          faultProximityTier: evidence.fault.tier,
          faultDistanceMeters: evidence.fault.distanceMeters,
          faultSummary: workingBaseline.faultSummary,
          fireRiskTier:
            validFire.includes(parsed.fireRiskTier as FireRiskTier) && parsed.fireRiskTier !== 'unknown'
              ? (parsed.fireRiskTier as FireRiskTier)
              : workingBaseline.fireRiskTier,
          fireSummary: parsed.fireSummary || workingBaseline.fireSummary,
          fireIncidentCount36m:
            typeof parsed.fireIncidentCount36m === 'number' && !Number.isNaN(parsed.fireIncidentCount36m)
              ? Math.max(0, Math.min(30, Math.round(parsed.fireIncidentCount36m)))
              : workingBaseline.fireIncidentCount36m,
          utilityOutageClusters:
            typeof parsed.utilityOutageClusters === 'number' && !Number.isNaN(parsed.utilityOutageClusters)
              ? Math.max(0, Math.min(4, Math.round(parsed.utilityOutageClusters)))
              : workingBaseline.utilityOutageClusters,
          utilitySummary: parsed.utilitySummary || workingBaseline.utilitySummary,
          chokepointSummary: parsed.chokepointSummary || workingBaseline.chokepointSummary,
          constructionAdvisory: parsed.constructionAdvisory || workingBaseline.constructionAdvisory,
          sentimentSummary:
            typeof parsed.sentimentSummary === 'string' && parsed.sentimentSummary.trim().length > 0
              ? parsed.sentimentSummary.trim()
              : workingBaseline.sentimentSummary,
          dataSourceMode: spatialEvidence ? 'deep_spatial_verified' : 'direct_ph',
        };
      } catch (synthErr) {
        // Plain synthesis failed or timed out — deterministic Direct PH (+ optional spatial) baseline is already complete
        console.log(
          '[intelligence] Plain Gemini synthesis unavailable; returning deterministic hazard profile:',
          synthErr instanceof Error ? synthErr.message : String(synthErr)
        );
      }
    }

    const savedDirect = saveHazardProfileCache(hazardKey, finalResult);
    res.json({
      ...savedDirect,
      cached: false,
      searchGrounded: false,
      dataSourceMode: finalResult.dataSourceMode,
      ...(deepVerifyWarning ? { warning: deepVerifyWarning } : {}),
    });
  } catch (err) {
    const parsedErr = parseGeminiError(err, 'intelligence');
    console.warn(`[intelligence] Hazard pipeline failed (${parsedErr.status} ${parsedErr.code}): ${parsedErr.message}`);
    res.status(parsedErr.status).json({
      error: parsedErr.message,
      code: parsedErr.code,
    });
  }
});

// Zero-API-cost 30-day rolling barangay median lookup
app.get('/api/market/barangay-median', (req, res) => {
  const location = String(req.query.location || 'Metro Manila').slice(0, 140);
  const cbd = req.query.cbd ? (String(req.query.cbd) as CbdId) : undefined;
  const median = computeBarangayMedian(location, cbd);
  res.json(median);
});

// Tier 1 Rental Listing Discovery (4 Zero-Quota Direct PH Portals + Opt-In Web Index for WAF-Blocked Portals)
app.post('/api/listings/discover', async (req, res) => {
  const {
    location = '',
    maxBudgetPhp = null,
    unitType = 'any',
    portals = [...DIRECT_ZERO_QUOTA_PORTALS],
    targetCbdId = 'ayala',
    forceRefresh = false,
  } = req.body as {
    location?: string;
    maxBudgetPhp?: number | null;
    unitType?: UnitType | 'any';
    portals?: ListingPortal[];
    targetCbdId?: CbdId;
    forceRefresh?: boolean;
  };

  const trimmedLocation = String(location || '').trim().slice(0, 120);
  if (trimmedLocation.length < 2) {
    res.status(400).json({ error: 'Please enter a Metro Manila neighborhood or city to search.' });
    return;
  }

  const cleanBudget =
    typeof maxBudgetPhp === 'number' && !Number.isNaN(maxBudgetPhp) && maxBudgetPhp >= 3000
      ? Math.min(500000, Math.round(maxBudgetPhp))
      : null;

  const allowedPortals: ListingPortal[] = [
    'rent_ph',
    'dotproperty',
    'hoppler',
    'filipinohomes',
    'lamudi',
    'rentpad',
    'carousell',
  ];
  const selectedPortals: ListingPortal[] = Array.isArray(portals)
    ? portals.filter((p): p is ListingPortal => allowedPortals.includes(p))
    : [...DIRECT_ZERO_QUOTA_PORTALS];
  const effectivePortals: ListingPortal[] =
    selectedPortals.length > 0 ? selectedPortals : [...DIRECT_ZERO_QUOTA_PORTALS];

  const queryKey = buildDiscoveryQueryKey(
    trimmedLocation,
    cleanBudget,
    unitType,
    effectivePortals
  );

  const existingCache = getCachedDiscovery(queryKey);
  if (!forceRefresh && existingCache) {
    const barangayMedian = computeBarangayMedian(trimmedLocation, targetCbdId);
    const enrichedCached = attachLocalMediansAndCachedPreviews(
      existingCache.record.listings,
      targetCbdId
    );
    res.json({
      queryLocation: trimmedLocation,
      listings: enrichedCached,
      barangayMedian,
      cached: true,
      cachedAt: existingCache.record.cachedAt,
      expiresAt: existingCache.record.expiresAt,
      isSoftStale: existingCache.isSoftStale,
      sourcesQueried: existingCache.record.sourcesQueried,
    });
    return;
  }

  const searchParams = {
    location: trimmedLocation,
    maxBudgetPhp: cleanBudget,
    unitType,
    portals: effectivePortals,
  };

  const selectedDirectPortals = effectivePortals.filter(
    (p): p is 'dotproperty' | 'rent_ph' | 'hoppler' | 'filipinohomes' =>
      p === 'dotproperty' || p === 'rent_ph' || p === 'hoppler' || p === 'filipinohomes'
  );
  const nowMs = Date.now();
  const nonCooledDirectPortals = selectedDirectPortals.filter(
    (p) => nowMs >= (directPortalCooldownUntil.get(p) ?? 0)
  );
  const activeDirectPortals =
    forceRefresh || nonCooledDirectPortals.length === 0
      ? selectedDirectPortals
      : nonCooledDirectPortals;

  const directTasks: Array<{ portal: ListingPortal; promise: Promise<import('./src/lib/listings').DiscoveredListing[]> }> = [];
  if (activeDirectPortals.includes('dotproperty')) {
    directTasks.push({
      portal: 'dotproperty',
      promise: new DotPropertyAdapter().searchListings(searchParams),
    });
  }
  if (activeDirectPortals.includes('rent_ph')) {
    directTasks.push({
      portal: 'rent_ph',
      promise: new RentPhAdapter().searchListings(searchParams),
    });
  }
  if (activeDirectPortals.includes('hoppler')) {
    directTasks.push({
      portal: 'hoppler',
      promise: new HopplerAdapter().searchListings(searchParams),
    });
  }
  if (activeDirectPortals.includes('filipinohomes')) {
    directTasks.push({
      portal: 'filipinohomes',
      promise: new FilipinoHomesAdapter().searchListings(searchParams),
    });
  }

  const wantsSearchPortals = effectivePortals.filter(
    (p) => p === 'lamudi' || p === 'rentpad' || p === 'carousell'
  );

  const searchPromise: Promise<{
    listings: import('./src/lib/listings').DiscoveredListing[];
    skippedByCooldown: boolean;
    error: ReturnType<typeof parseGeminiError> | null;
  }> = (async () => {
    if (wantsSearchPortals.length === 0) {
      return { listings: [], skippedByCooldown: false, error: null };
    }

    // Prefer optional zero-Gemini-quota Brave Search API free tier when configured
    const braveKey = process.env.BRAVE_SEARCH_API_KEY?.trim();
    if (braveKey) {
      try {
        const braveFound = await new FreeSearchIndexAdapter(braveKey).searchListings(searchParams);
        if (braveFound.length > 0) {
          return { listings: braveFound, skippedByCooldown: false, error: null };
        }
      } catch (braveErr) {
        console.log(
          '[discover] Brave Search index unavailable; checking Gemini Search fallback:',
          braveErr instanceof Error ? braveErr.message : String(braveErr)
        );
      }
    }

    if (Date.now() < searchGroundingCooldownUntil) {
      return { listings: [], skippedByCooldown: true, error: null };
    }
    try {
      const ai = getGeminiClient();
      const adapter = new SearchGroundedPortalAdapter(ai);
      const rawSearchCall = adapter.searchListings(searchParams);
      rawSearchCall.catch((bgErr) => {
        const parsedBg = parseGeminiError(bgErr, 'discover');
        if (parsedBg.code === 'QUOTA_EXCEEDED') {
          searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_COOLDOWN_MS;
        }
      });
      const found = await raceWithTimeout(
        rawSearchCall,
        8000,
        'Gemini portal search grounding'
      );
      return { listings: found, skippedByCooldown: false, error: null };
    } catch (err) {
      const isTimeout = err instanceof Error && err.message.includes('timed out');
      if (isTimeout) {
        searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_COOLDOWN_MS;
        console.log('[discover] Gemini Search grounding timed out (rate-limited); serving direct PH portal feeds.');
        return {
          listings: [],
          skippedByCooldown: false,
          error: {
            status: 429,
            code: 'QUOTA_EXCEEDED' as const,
            message:
              'Web-index search quota is rate-limited for Lamudi, Rentpad & Carousell. Direct live portals (Rent.ph, DotProperty, Hoppler, FilipinoHomes) remain active with zero quota limits.',
          },
        };
      }
      const parsed = parseGeminiError(err, 'discover');
      if (parsed.code === 'QUOTA_EXCEEDED') {
        searchGroundingCooldownUntil = Date.now() + SEARCH_GROUNDING_COOLDOWN_MS;
        console.log('[discover] Gemini Search grounding quota reached; serving direct PH portal feeds.');
      } else {
        console.log(`[discover] Supplementary search adapter skipped (${parsed.code}): ${parsed.message}`);
      }
      return { listings: [], skippedByCooldown: false, error: parsed };
    }
  })();

  const [directSettled, searchOutcome] = await Promise.all([
    Promise.allSettled(directTasks.map((t) => t.promise)),
    searchPromise,
  ]);
  const searchListings = searchOutcome.listings;
  const searchSkippedByCooldown = searchOutcome.skippedByCooldown;
  const searchErrParsed = searchOutcome.error;

  const combinedListings: import('./src/lib/listings').DiscoveredListing[] = [];
  const succeededPortals: ListingPortal[] = [];
  let directFailureCount = 0;

  directSettled.forEach((outcome, idx) => {
    const portal = directTasks[idx].portal;
    if (outcome.status === 'fulfilled') {
      directPortalCooldownUntil.delete(portal);
      succeededPortals.push(portal);
      combinedListings.push(...outcome.value);
    } else {
      directFailureCount += 1;
      const reason = outcome.reason;
      const isTransient =
        reason instanceof PortalTransientUnavailableError ||
        (reason instanceof Error && /timeout|aborted|network|fetch failed/i.test(reason.message));
      if (isTransient) {
        directPortalCooldownUntil.set(portal, Date.now() + DIRECT_PORTAL_COOLDOWN_MS);
        console.log(
          `[discover] ${PORTAL_LABELS[portal] || portal} temporarily unavailable (paused 5m); serving active portals.`
        );
      } else {
        console.log(
          `[discover] ${PORTAL_LABELS[portal] || portal} skipped for this query; serving active portals.`
        );
      }
    }
  });

  if (searchListings.length > 0) {
    succeededPortals.push(...wantsSearchPortals);
    combinedListings.push(...searchListings);
  }

  const dedupedListings = deduplicateListings(combinedListings);

  // If we got live results (or at least one direct portal succeeded cleanly), persist & return 200
  if (dedupedListings.length > 0 || (directTasks.length > 0 && directFailureCount < directTasks.length)) {
    const { reconciledListings, record } = recordDiscoveryResults(
      queryKey,
      trimmedLocation,
      succeededPortals.length > 0 ? succeededPortals : effectivePortals,
      dedupedListings
    );
    const barangayMedian = computeBarangayMedian(trimmedLocation, targetCbdId);

    let warning: string | undefined;
    if (wantsSearchPortals.length > 0 && (searchSkippedByCooldown || searchErrParsed?.code === 'QUOTA_EXCEEDED')) {
      const activeNames = succeededPortals
        .map((p) => PORTAL_LABELS[p] || p)
        .join(', ');
      warning = `Showing consolidated live listings from ${activeNames || 'direct portals'}. Opt-in web search for Lamudi, Rentpad & Carousell is temporarily rate-limited — use Browse & Paste in Filters to open them directly in your browser.`;
    }

    const enrichedLive = attachLocalMediansAndCachedPreviews(
      reconciledListings,
      targetCbdId
    );

    res.json({
      queryLocation: trimmedLocation,
      listings: enrichedLive,
      barangayMedian,
      cached: false,
      cachedAt: record.cachedAt,
      expiresAt: record.expiresAt,
      isSoftStale: false,
      sourcesQueried: succeededPortals.length > 0 ? succeededPortals : effectivePortals,
      ...(warning ? { warning } : {}),
    });
    return;
  }

  // Fallback to existing cache if all selected sources failed
  const barangayMedian = computeBarangayMedian(trimmedLocation, targetCbdId);
  if (existingCache) {
    const enrichedFallback = attachLocalMediansAndCachedPreviews(
      existingCache.record.listings,
      targetCbdId
    );
    res.json({
      queryLocation: trimmedLocation,
      listings: enrichedFallback,
      barangayMedian,
      cached: true,
      cachedAt: existingCache.record.cachedAt,
      expiresAt: existingCache.record.expiresAt,
      isSoftStale: true,
      sourcesQueried: existingCache.record.sourcesQueried,
      warning: 'Live refresh could not complete right now. Showing cached listings from earlier.',
    });
    return;
  }

  const finalErr =
    searchErrParsed ||
    (searchSkippedByCooldown
      ? {
          status: 429,
          code: 'QUOTA_EXCEEDED' as const,
          message:
            'Web-index search quota is temporarily paused for Lamudi, Rentpad & Carousell. Enable Rent.ph, DotProperty, Hoppler, or FilipinoHomes in Filters for instant live listings, or paste any listing directly.',
        }
      : {
          status: 502,
          code: 'UPSTREAM_ERROR' as const,
          message:
            'Could not reach rental portals right now. Try again shortly or paste a Facebook Marketplace / portal listing directly.',
        });

  res.status(finalErr.status).json({
    error: finalErr.message,
    code: finalErr.code,
    barangayMedian,
  });
});

// Zero-quota progressive batch preview endpoint for Discover cards (S2 Sakay + S3 Hazards + S6 Fiber, 30d cached)
app.post('/api/listings/previews', async (req, res) => {
  try {
    const { items = [], forceRefresh = false } = req.body as {
      items?: Array<{ buildingName?: string; barangay?: string; city?: string }>;
      forceRefresh?: boolean;
    };

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one listing item is required.' });
      return;
    }

    // Cap batch size to 8 unique buildings per request to keep free OSM APIs fast & polite
    const bounded = items.slice(0, 8).map((it) => ({
      buildingName: String(it?.buildingName || '').trim().slice(0, 120),
      barangay: String(it?.barangay || '').trim().slice(0, 120),
      city: String(it?.city || '').trim().slice(0, 80),
    })).filter((it) => it.buildingName.length >= 2 || it.barangay.length >= 2);

    const previews: Record<string, import('./src/lib/listings').BuildingPreviewProfile> = {};

    // Process in polite concurrency chunks of 3
    for (let i = 0; i < bounded.length; i += 3) {
      const chunk = bounded.slice(i, i + 3);
      const settled = await Promise.allSettled(
        chunk.map((item) =>
          computeBuildingPreviewProfile({
            buildingName: item.buildingName,
            barangay: item.barangay,
            city: item.city,
            forceRefresh: Boolean(forceRefresh),
          })
        )
      );
      for (const outcome of settled) {
        if (outcome.status === 'fulfilled') {
          previews[outcome.value.buildingKey] = outcome.value;
        }
      }
    }

    res.json({ previews });
  } catch (err) {
    const msg = err instanceof Error ? redactSecretLikeTokens(err.message) : 'Unknown error';
    console.warn(`[discover] /api/listings/previews failed: ${msg}`);
    res.status(500).json({ error: 'Unable to compute building previews right now.' });
  }
});

// Evaluate -> Discover cache write-back (strictly non-Google signals only; Google Maps ToS compliant)
app.post('/api/listings/sync-preview-cache', verifySameOriginIfBrowser, apiMutationLimiter, (req, res) => {
  try {
    const body = req.body as {
      buildingName?: string;
      barangay?: string;
      city?: string;
      sakayRoutesWithinWalk?: number | null;
      sakayRoutesInBarangay?: number | null;
      sakayModesWithinWalk?: number | null;
      floodRiskTier?: FloodRiskTier;
      faultProximityTier?: FaultProximityTier;
      faultDistanceMeters?: number | null;
      fireRiskTier?: FireRiskTier;
      utilityOutageClusters?: number | null;
      siteElevationMeters?: number | null;
      basinDipMeters?: number | null;
      fiberProviders?: string[];
      fiberChecked?: boolean;
      indoorSignalTier?: IndoorSignalTier;
    };

    const buildingName = String(body?.buildingName || '').trim().slice(0, 120);
    const barangay = String(body?.barangay || '').trim().slice(0, 120);
    const city = String(body?.city || '').trim().slice(0, 80);

    if (buildingName.length < 2) {
      res.status(400).json({ error: 'buildingName is required to sync preview cache.' });
      return;
    }

    const validFlood: FloodRiskTier[] = ['low', 'medium', 'high', 'unknown'];
    const validFault: FaultProximityTier[] = ['gt_1km', '200m_to_1km', 'lt_200m', 'unknown'];
    const validFire: FireRiskTier[] = ['low', 'moderate', 'high', 'unknown'];
    const validSignal: IndoorSignalTier[] = ['strong', 'moderate', 'weak', 'unknown'];

    const previewProfile = saveEvaluateRefreshToPreviewCache({
      buildingName,
      barangay,
      city,
      sakayRoutesWithinWalk:
        typeof body.sakayRoutesWithinWalk === 'number' && Number.isFinite(body.sakayRoutesWithinWalk)
          ? Math.max(0, Math.round(body.sakayRoutesWithinWalk))
          : null,
      sakayRoutesInBarangay:
        typeof body.sakayRoutesInBarangay === 'number' && Number.isFinite(body.sakayRoutesInBarangay)
          ? Math.max(0, Math.round(body.sakayRoutesInBarangay))
          : null,
      sakayModesWithinWalk:
        typeof body.sakayModesWithinWalk === 'number' && Number.isFinite(body.sakayModesWithinWalk)
          ? Math.max(0, Math.round(body.sakayModesWithinWalk))
          : null,
      floodRiskTier: validFlood.includes(body.floodRiskTier as FloodRiskTier)
        ? (body.floodRiskTier as FloodRiskTier)
        : 'unknown',
      faultProximityTier: validFault.includes(body.faultProximityTier as FaultProximityTier)
        ? (body.faultProximityTier as FaultProximityTier)
        : 'unknown',
      faultDistanceMeters:
        typeof body.faultDistanceMeters === 'number' && Number.isFinite(body.faultDistanceMeters)
          ? Math.max(0, Math.round(body.faultDistanceMeters))
          : null,
      fireRiskTier: validFire.includes(body.fireRiskTier as FireRiskTier)
        ? (body.fireRiskTier as FireRiskTier)
        : 'unknown',
      utilityOutageClusters:
        typeof body.utilityOutageClusters === 'number' && Number.isFinite(body.utilityOutageClusters)
          ? Math.max(0, Math.min(4, Math.round(body.utilityOutageClusters)))
          : null,
      siteElevationMeters:
        typeof body.siteElevationMeters === 'number' && Number.isFinite(body.siteElevationMeters)
          ? Math.round(body.siteElevationMeters * 10) / 10
          : null,
      basinDipMeters:
        typeof body.basinDipMeters === 'number' && Number.isFinite(body.basinDipMeters)
          ? Math.round(body.basinDipMeters * 10) / 10
          : null,
      fiberProviders: Array.isArray(body.fiberProviders)
        ? body.fiberProviders
            .filter((p): p is string => typeof p === 'string' && p.trim().length > 1)
            .slice(0, 6)
        : [],
      fiberChecked: Boolean(body.fiberChecked),
      indoorSignalTier: validSignal.includes(body.indoorSignalTier as IndoorSignalTier)
        ? (body.indoorSignalTier as IndoorSignalTier)
        : 'unknown',
    });

    res.json({ ok: true, previewProfile });
  } catch (err) {
    const msg = err instanceof Error ? redactSecretLikeTokens(err.message) : 'Unknown error';
    console.warn(`[discover] /api/listings/sync-preview-cache failed: ${msg}`);
    res.status(500).json({ error: 'Unable to sync building preview cache right now.' });
  }
});

// Tier 2 Facebook Marketplace & External Listing Paste Parser (zero-PII, offline-resilient)
app.post('/api/listings/parse-paste', (req, res) => {
  const { rawText = '', targetCbdId = 'ayala' } = req.body as {
    rawText?: string;
    targetCbdId?: CbdId;
  };
  const trimmed = String(rawText || '').trim().slice(0, 3500);
  if (trimmed.length < 6) {
    res.status(400).json({ error: 'Paste at least a short listing snippet or URL to extract details.' });
    return;
  }

  const parsed = parsePastedListingDeterministically(trimmed);
  const barangayMedian = computeBarangayMedian(parsed.barangay || parsed.city, targetCbdId);
  res.json({ parsed, barangayMedian });
});

// Record validated anonymized observation when user confirms a pasted listing (zero PII)
app.post('/api/listings/record-observation', verifySameOriginIfBrowser, apiMutationLimiter, (req, res) => {
  const {
    buildingName = '',
    barangay = '',
    unitType = 'unknown',
    monthlyRentPhp = null,
    floorAreaSqm = null,
    targetCbdId = 'ayala',
  } = req.body as {
    buildingName?: string;
    barangay?: string;
    unitType?: UnitType;
    monthlyRentPhp?: number | null;
    floorAreaSqm?: number | null;
    targetCbdId?: CbdId;
  };

  const cleanBuilding = String(buildingName || '').trim().slice(0, 120);
  const cleanBarangay = String(barangay || '').trim().slice(0, 120);
  const rent = typeof monthlyRentPhp === 'number' && Number.isFinite(monthlyRentPhp) ? Math.round(monthlyRentPhp) : null;
  const sqm = typeof floorAreaSqm === 'number' && Number.isFinite(floorAreaSqm) ? Math.round(floorAreaSqm) : null;

  if (
    cleanBuilding.length < 2 ||
    rent === null ||
    rent < 1000 ||
    rent > 2000000 ||
    sqm === null ||
    sqm < 6 ||
    sqm > 2000
  ) {
    res.status(400).json({
      error: 'Valid buildingName, monthlyRentPhp (>= 1000), and floorAreaSqm (>= 6) are required.',
    });
    return;
  }

  const dedupeKey = computeDedupeKey(cleanBuilding, unitType, sqm, cleanBarangay);
  recordSinglePasteObservation({
    dedupeKey,
    barangay: cleanBarangay || 'Metro Manila',
    buildingName: cleanBuilding,
    unitType,
    monthlyRentPhp: rent,
    floorAreaSqm: sqm,
  });

  const barangayMedian = computeBarangayMedian(cleanBarangay || cleanBuilding, targetCbdId);
  res.json({ ok: true, barangayMedian });
});

// On-demand Google Places Text Search (New) to geocode a selected listing into a real Place ID + lat/lng
app.post('/api/maps/resolve-listing', async (req, res) => {
  try {
    const { buildingName = '', barangay = '', city = '' } = req.body as {
      buildingName?: string;
      barangay?: string;
      city?: string;
    };
    const cleanBuildingName = String(buildingName || '').trim().slice(0, 140);
    const cleanBarangay = String(barangay || '').trim().slice(0, 100);
    const cleanCity = String(city || '').trim().slice(0, 80);
    const userParts = [cleanBuildingName, cleanBarangay, cleanCity].filter(Boolean);

    if (userParts.join(', ').length < 3) {
      res.status(400).json({ error: 'A building name or area is required to locate the unit.' });
      return;
    }

    const resolveWithFreeGeocoder = async (reason: 'maps_quota_exceeded' | 'maps_unavailable') => {
      const buildingKey = computeBuildingPreviewKey(
        cleanBuildingName || cleanBarangay || cleanCity,
        [cleanBarangay, cleanCity].filter(Boolean).join(', ') || 'Metro Manila'
      );
      const geo = await geocodeBuildingFree({
        buildingKey,
        buildingName: cleanBuildingName,
        barangay: cleanBarangay,
        city: cleanCity,
      });
      return {
        placeId: `pin_${geo.lat.toFixed(5)}_${geo.lng.toFixed(5)}`,
        buildingName: cleanBuildingName || geo.displayLabel || 'Metro Manila Unit',
        address:
          geo.displayLabel ||
          [cleanBarangay, cleanCity].filter(Boolean).join(', ') ||
          'Metro Manila',
        lat: geo.lat,
        lng: geo.lng,
        fallbackMode: 'zero_quota_geocode' as const,
        mapsQuotaExceeded: reason === 'maps_quota_exceeded',
        fallbackReason: reason,
      };
    };

    const apiKey = getMapsApiKey();
    if (!apiKey) {
      res.json(await resolveWithFreeGeocoder('maps_unavailable'));
      return;
    }

    const textQuery = [...userParts, 'Philippines'].join(', ').slice(0, 180);
    const resolveCacheKey = `resolve:${textQuery.toLowerCase()}`;
    const cachedResolve = getCached(resolveCacheKey);
    if (cachedResolve) {
      res.json(cachedResolve);
      return;
    }

    const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location',
      },
      body: JSON.stringify({
        textQuery,
        maxResultCount: 1,
        locationBias: {
          rectangle: {
            low: { latitude: 14.34, longitude: 120.88 },
            high: { latitude: 14.82, longitude: 121.18 },
          },
        },
      }),
    });

    const bodyText = await resp.text();
    if (
      resp.status === 429 ||
      bodyText.includes('RESOURCE_EXHAUSTED') ||
      bodyText.includes('OVER_QUERY_LIMIT')
    ) {
      res.json(await resolveWithFreeGeocoder('maps_quota_exceeded'));
      return;
    }

    if (!resp.ok) {
      res.json(await resolveWithFreeGeocoder('maps_unavailable'));
      return;
    }

    const parsed = JSON.parse(bodyText) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
      }>;
    };

    const match = parsed.places?.[0];
    if (!match?.id || typeof match.location?.latitude !== 'number' || typeof match.location?.longitude !== 'number') {
      res.status(404).json({
        error: `Could not pinpoint "${cleanBuildingName || userParts[0]}" on Google Maps. Try searching the street or tower name manually in Evaluate.`,
      });
      return;
    }

    const resolvedPayload = {
      placeId: match.id,
      buildingName: match.displayName?.text || cleanBuildingName,
      address: match.formattedAddress || textQuery,
      lat: match.location.latitude,
      lng: match.location.longitude,
    };
    setCached(resolveCacheKey, resolvedPayload);
    res.json(resolvedPayload);
  } catch (err) {
    const msg = err instanceof Error ? redactSecretLikeTokens(err.message) : 'Unknown error';
    console.warn(`[maps] /api/maps/resolve-listing failed: ${msg}`);
    res.status(500).json({ error: 'Unable to resolve this listing location right now.' });
  }
});

// Return JSON 404 for any unmatched /api/* route instead of falling through to SPA index.html
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      console.warn(
        `[server] Production dist bundle not found at ${indexHtmlPath}. Run "npm run build" before starting in production mode.`
      );
    }

    // Content-hashed Vite JS/CSS bundles are immutable for 1 year
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );

    // Root static files: force revalidation on HTML, service worker, and PWA manifest
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );

    const injectAbsoluteSeoUrls = (html: string, baseOrigin: string): string => {
      const normalized = baseOrigin.replace(/\/+$/, '');
      if (!/^https?:\/\/[^/\s"<>]+$/i.test(normalized)) return html;
      const canonicalTag = `<link rel="canonical" href="${normalized}/" />`;
      const withCanonical = html.includes('<!-- canonical-url -->')
        ? html.replace('<!-- canonical-url -->', canonicalTag)
        : html.replace('</head>', `  ${canonicalTag}\n  </head>`);
      return withCanonical
        .replace('<meta property="og:url" content="/" />', `<meta property="og:url" content="${normalized}/" />`)
        .replace('<meta property="og:image" content="/og-preview.png" />', `<meta property="og:image" content="${normalized}/og-preview.png" />`)
        .replace('<meta name="twitter:image" content="/og-preview.png" />', `<meta name="twitter:image" content="${normalized}/og-preview.png" />`);
    };

    app.get('*', (req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).type('text/plain').send('Application bundle is not built yet. Run npm run build.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      const envOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
      const reqHost = req.get('host');
      const resolvedOrigin = envOrigin || (reqHost ? `${req.protocol}://${reqHost}` : '');
      if (resolvedOrigin) {
        try {
          const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
          res.type('text/html; charset=utf-8').send(injectAbsoluteSeoUrls(rawHtml, resolvedOrigin));
          return;
        } catch {
          // Fallback to static file send below
        }
      }
      res.sendFile(indexHtmlPath);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`UN?T (Livable Index) server listening on http://0.0.0.0:${PORT}`);
  });

  // Graceful shutdown for Cloud Run / container restarts
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    const forceTimer = setTimeout(() => process.exit(0), 5000);
    forceTimer.unref();
    httpServer.close(() => {
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void startServer();
