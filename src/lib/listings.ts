import { estimateAreaMedianRate } from './benchmarks.ts';
import {
  clamp,
  computeS1ValueScore,
  getScoreTier,
  normalizeWeights,
  type CbdId,
  type FaultProximityTier,
  type FireRiskTier,
  type FloodRiskTier,
  type IndoorSignalTier,
  type PillarWeights,
  type ScoreTier,
} from './scoring.ts';

export type ListingPortal =
  | 'rent_ph'
  | 'dotproperty'
  | 'hoppler'
  | 'filipinohomes'
  | 'lamudi'
  | 'rentpad'
  | 'carousell'
  | 'facebook_paste'
  | 'other';

export type UnitType =
  | 'studio'
  | '1br'
  | '2br'
  | '3br_plus'
  | 'bedspace'
  | 'house'
  | 'unknown';

export type FurnishingType = 'bare' | 'semi_furnished' | 'fully_furnished' | 'unknown';

export interface ListingSourceLink {
  portal: ListingPortal;
  label: string;
  url: string | null;
  snippet?: string;
}

export interface BuildingPreviewProfile {
  buildingKey: string;
  geoSource: 'osm_photon' | 'osm_nominatim' | 'barangay_centroid' | 'evaluate_refresh';
  s2TransitScore: number | null;
  sakayRoutesWithinWalk: number | null;
  sakayRoutesInBarangay: number | null;
  sakayModesWithinWalk: number | null;
  s3HazardScore: number | null;
  floodRiskTier: FloodRiskTier;
  faultProximityTier: FaultProximityTier;
  faultDistanceMeters: number | null;
  fireRiskTier: FireRiskTier;
  utilityOutageClusters: number | null;
  siteElevationMeters: number | null;
  basinDipMeters: number | null;
  s6ConnectivityScore: number | null;
  fiberProviders: string[];
  fiberChecked: boolean;
  indoorSignalTier: IndoorSignalTier;
  updatedAt: string;
  expiresAt: string;
  source: 'discover_preview' | 'evaluate_refresh';
  filterVersion?: number;
}

export interface DiscoveredListing {
  id: string;
  dedupeKey: string;
  buildingKey?: string;
  title: string;
  buildingName: string;
  barangay: string;
  city: string;
  monthlyRentPhp: number | null;
  previousRentPhp: number | null;
  priceChangedAt: string | null;
  floorAreaSqm: number | null;
  unitType: UnitType;
  furnishing: FurnishingType;
  sources: ListingSourceLink[];
  highlights: string[];
  observedAt: string;
  expiresAt: string;
  localMedianPhpPerSqm?: number;
  localMedianArea?: string;
  localMedianSampleSize?: number;
  localMedianConfidence?: 'verified' | 'preliminary' | 'baseline';
  previewProfile?: BuildingPreviewProfile | null;
}

export type DiscoverSortKey =
  | 'highest_score'
  | 'best_value'
  | 'lowest_rent'
  | 'lowest_sqm'
  | 'price_drops';

export type DiscoverCompletenessState = 'complete' | 'estimated' | 'calculating' | 'incomplete';

export interface WeightedPreviewResult {
  score: number | null;
  tier: ScoreTier;
  coveredCount: number;
  totalCount: 6;
  pillars: {
    S1: number | null;
    S2: number | null;
    S3: number | null;
    S4: number | null;
    S5: number | null;
    S6: number | null;
  };
}

export interface BarangayMedianInfo {
  barangayKey: string;
  displayArea: string;
  medianPhpPerSqm: number;
  p25PhpPerSqm: number | null;
  p75PhpPerSqm: number | null;
  sampleSize: number;
  confidence: 'verified' | 'preliminary' | 'baseline';
  updatedAt: string;
  windowDays: number;
}

export interface DiscoverListingsResponse {
  queryLocation: string;
  listings: DiscoveredListing[];
  barangayMedian: BarangayMedianInfo;
  cached: boolean;
  cachedAt: string;
  expiresAt: string;
  isSoftStale: boolean;
  sourcesQueried: ListingPortal[];
  warning?: string;
}

export interface ParsedPasteListing {
  title: string;
  buildingName: string;
  barangay: string;
  city: string;
  monthlyRentPhp: number | null;
  floorAreaSqm: number | null;
  unitType: UnitType;
  furnishing: FurnishingType;
  highlights: string[];
  sourceUrl: string | null;
  sourcePortal: ListingPortal;
  piiRemovedCount: number;
}

export interface S1Preview {
  pricePerSqm: number;
  areaMedian: number;
  ratio: number;
  pctDiff: number;
  estimatedS1Score: number;
  verdict: 'Great Value' | 'Fair Value' | 'Above Median' | 'Overpriced';
}

export const PORTAL_LABELS: Record<ListingPortal, string> = {
  rent_ph: 'Rent.ph',
  dotproperty: 'DotProperty',
  hoppler: 'Hoppler',
  filipinohomes: 'FilipinoHomes',
  lamudi: 'Lamudi',
  rentpad: 'Rentpad',
  carousell: 'Carousell',
  facebook_paste: 'Facebook / Paste',
  other: 'PH Portal',
};

export const DIRECT_ZERO_QUOTA_PORTALS: ListingPortal[] = [
  'rent_ph',
  'dotproperty',
  'hoppler',
  'filipinohomes',
];

export const OPT_IN_WEB_INDEX_PORTALS: ListingPortal[] = ['lamudi', 'rentpad', 'carousell'];

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  studio: 'Studio',
  '1br': '1BR',
  '2br': '2BR',
  '3br_plus': '3BR+',
  bedspace: 'Bedspace',
  house: 'House',
  unknown: 'Unit',
};

export const FURNISHING_LABELS: Record<FurnishingType, string> = {
  bare: 'Bare',
  semi_furnished: 'Semi-Furnished',
  fully_furnished: 'Fully Furnished',
  unknown: '',
};

/**
 * Strip personal contact info (Philippine mobile numbers, landlines, email addresses,
 * and direct broker handles) to comply with PH Data Privacy Act of 2012 (RA 10173).
 */
export function stripPii(raw: string): { cleaned: string; removedCount: number } {
  let removedCount = 0;
  let text = raw || '';

  const patterns: RegExp[] = [
    // Emails
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    // Philippine mobile numbers (+63 9xx, 09xx, 639xx with dashes/spaces)
    /(?:\+?63[\s.-]?|0)9\d{2}[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
    // Metro Manila landlines ((02) 8xxx-xxxx)
    /\(?02\)?[\s.-]?\d{4}[\s.-]?\d{4}\b/g,
    // Explicit contact lines ("Contact/Call/Text/Viber/PM: <name/number>")
    /\b(?:viber|whatsapp|telegram|call\/text|contact|inquire|dm|pm)\s*(?:me|us|at|:)?\s*[:#-]?\s*[+\d\s()./-]{7,}/gi,
  ];

  for (const regex of patterns) {
    text = text.replace(regex, () => {
      removedCount += 1;
      return '';
    });
  }

  return {
    cleaned: text.replace(/\s{2,}/g, ' ').trim(),
    removedCount,
  };
}

export function normalizeBarangayKey(raw: string): string {
  return (raw || 'metro_manila')
    .toLowerCase()
    .replace(/\b(brgy\.?|barangay|city|metro manila|philippines|ncr)\b/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'metro_manila';
}

export function normalizeBuildingAlias(buildingName: string, fallback = 'unit'): string {
  const cleaned = (buildingName || fallback)
    .toLowerCase()
    .replace(
      /\b(smdc|avida|alveo|dmci|dmci homes|megaworld|robinsons|robinsons land|ayala|ayala land|federal land|empire east|century|shang|filinvest|vista)\b/g,
      ' '
    )
    .replace(/\b(?:tower|towers|bldg|building|phase|wing)\s+[a-z0-9]{1,2}\b/g, ' ')
    .replace(
      /\b(condo|condominium|residences|residence|tower|towers|place|suites|heights|the|for rent|unit|bldg|building|at|in)\b/g,
      ' '
    )
    .replace(/\b[1-9]\s*(?:st|nd|rd|th)?\s*(?:flr|floor)?\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 28);
  if (cleaned.length >= 3) return cleaned;
  return (buildingName || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 28) || 'listing';
}

export function computeDedupeKey(
  buildingName: string,
  unitType: UnitType,
  floorAreaSqm: number | null,
  barangay: string
): string {
  const bldgToken = normalizeBuildingAlias(buildingName, barangay || 'unit');
  const areaBucket =
    floorAreaSqm && floorAreaSqm > 0 ? String(Math.round(floorAreaSqm / 3) * 3) : 'na';
  return `${bldgToken || 'listing'}_${unitType}_${areaBucket}`;
}

const CANONICAL_CITY_TOKENS: Array<{ match: string[]; token: string }> = [
  {
    match: [
      'makati',
      'salcedo',
      'legazpi',
      'legaspi',
      'bel-air',
      'bel air',
      'san antonio',
      'san lorenzo',
      'urdaneta',
      'magallanes',
      'bangkal',
      'guadalupe',
      'rockwell',
      'poblacion',
      'pio del pilar',
      'chino roces',
    ],
    token: 'makati',
  },
  { match: ['taguig', 'bgc', 'bonifacio', 'mckinley', 'acacia estates', 'ususan'], token: 'taguig' },
  { match: ['mandaluyong', 'greenfield', 'highway hills', 'shaw', 'boni', 'barangka', 'pioneer'], token: 'mandaluyong' },
  { match: ['pasig', 'kapitolyo', 'ortigas', 'ugong', 'kapasigan', 'pineda', 'valle verde'], token: 'pasig' },
  {
    match: [
      'quezon',
      'qc',
      'katipunan',
      'loyola heights',
      'cubao',
      'diliman',
      'eastwood',
      'vertis',
      'timog',
      'tomas morato',
      'batasan',
      'commonwealth',
      'fairview',
      'novaliches',
    ],
    token: 'quezon_city',
  },
  { match: ['pasay', 'bay area', 'moa', 'aseana', 'manila bay', 'roxas blvd', 'newport'], token: 'pasay' },
  { match: ['muntinlupa', 'alabang', 'filinvest'], token: 'muntinlupa' },
  { match: ['paranaque', 'parañaque', 'bf homes', 'sucat', 'bicutan'], token: 'paranaque' },
  { match: ['san juan', 'greenhills'], token: 'san_juan' },
  { match: ['marikina'], token: 'marikina' },
  { match: ['las pinas', 'las piñas'], token: 'las_pinas' },
  { match: ['caloocan'], token: 'caloocan' },
  { match: ['valenzuela'], token: 'valenzuela' },
  { match: ['manila', 'taft', 'malate', 'ermita', 'sampaloc', 'binondo', 'espana', 'españa'], token: 'manila' },
];

const STUB_SUBLOCALITY_REGEX =
  /^(?:brgy\.?|barangay|district(?:\s+(?:[ivx]+|\d+))?|\d+(?:st|nd|rd|th)?\s+district|metro\s+manila|kalakhang\s+maynila|ncr|philippines)$/i;

/**
 * Strips placeholder/stub Google Places sublocality tokens such as "Brgy", "Brgy.",
 * "Barangay", or "District I" so labels never save as "Brgy, Makati".
 */
export function sanitizeResolvedSublocality(raw: string | null | undefined): string {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.\-–—]+|[\s,.\-–—]+$/g, '')
    .trim();
  if (!cleaned || cleaned.length < 2) return '';
  if (STUB_SUBLOCALITY_REGEX.test(cleaned)) return '';
  return cleaned;
}

/**
 * Builds a clean "<Neighborhood>, <City>" label from Google Places components with
 * an optional listing neighborhood hint when Google returns a stub sublocality.
 */
export function resolveCleanBarangayLabel(
  sublocality: string | null | undefined,
  locality: string | null | undefined,
  barangayHint?: string | null,
  fallbackAddress?: string | null
): string {
  const cleanLocality = sanitizeResolvedSublocality(locality);
  let cleanSub = sanitizeResolvedSublocality(sublocality);

  if (!cleanSub && barangayHint) {
    const hintParts = String(barangayHint)
      .split(',')
      .map((p) => sanitizeResolvedSublocality(p))
      .filter(Boolean);
    const nonCityHint = hintParts.find(
      (part) =>
        !cleanLocality ||
        part.toLowerCase() !== cleanLocality.toLowerCase() &&
        !part.toLowerCase().includes(cleanLocality.toLowerCase())
    );
    if (nonCityHint) {
      cleanSub = nonCityHint;
    }
  }

  if (cleanSub && cleanLocality) {
    if (cleanSub.toLowerCase() === cleanLocality.toLowerCase()) return cleanLocality;
    if (cleanSub.toLowerCase().includes(cleanLocality.toLowerCase())) return cleanSub;
    return `${cleanSub}, ${cleanLocality}`;
  }
  if (cleanSub) return cleanSub;
  if (cleanLocality) return cleanLocality;

  const fallbackParts = String(fallbackAddress || '')
    .split(',')
    .map((p) => sanitizeResolvedSublocality(p))
    .filter(Boolean);
  if (fallbackParts.length >= 2) {
    return fallbackParts.slice(-2).join(', ');
  }
  return fallbackParts[0] || 'Metro Manila';
}

export function extractCanonicalCityToken(cityOrArea: string): string {
  const lower = (cityOrArea || '')
    .toLowerCase()
    .replace(/\b(metro\s+manila|national\s+capital\s+region|ncr|philippines)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const entry of CANONICAL_CITY_TOKENS) {
    if (entry.match.some((kw) => lower.includes(kw))) {
      return entry.token;
    }
  }
  return normalizeBarangayKey(cityOrArea || 'metro_manila').slice(0, 24) || 'metro_manila';
}

export function computeBuildingPreviewKey(buildingName: string, cityOrArea: string): string {
  const alias = normalizeBuildingAlias(buildingName, cityOrArea || 'unit');
  const cityToken = extractCanonicalCityToken(cityOrArea);
  return `bldg:${alias}:${cityToken}`;
}

/**
 * Dynamically re-normalizes the 4 fast free-tier preview pillars (S1, S2 Sakay transit,
 * S3 hazards, S6 fiber) using the user's active PillarWeights—matching computeLivableScorecard.
 */
export function computeWeightedPreviewScore(params: {
  s1Score: number | null;
  preview: BuildingPreviewProfile | null | undefined;
  weights: Partial<PillarWeights>;
}): WeightedPreviewResult {
  const weights = normalizeWeights(params.weights);
  const s1 = typeof params.s1Score === 'number' && Number.isFinite(params.s1Score) ? Math.round(clamp(params.s1Score, 0, 100)) : null;
  const s2 =
    params.preview && typeof params.preview.s2TransitScore === 'number' && Number.isFinite(params.preview.s2TransitScore)
      ? Math.round(clamp(params.preview.s2TransitScore, 0, 100))
      : null;
  const s3 =
    params.preview && typeof params.preview.s3HazardScore === 'number' && Number.isFinite(params.preview.s3HazardScore)
      ? Math.round(clamp(params.preview.s3HazardScore, 0, 100))
      : null;
  const s6 =
    params.preview && typeof params.preview.s6ConnectivityScore === 'number' && Number.isFinite(params.preview.s6ConnectivityScore)
      ? Math.round(clamp(params.preview.s6ConnectivityScore, 0, 100))
      : null;

  const entries: Array<{ score: number | null; weight: number }> = [
    { score: s1, weight: weights.w1 },
    { score: s2, weight: weights.w2 },
    { score: s3, weight: weights.w3 },
    { score: s6, weight: weights.w6 },
  ];

  const available = entries.filter((e): e is { score: number; weight: number } => e.score !== null);
  const totalWeight = available.reduce((acc, e) => acc + e.weight, 0);

  if (available.length === 0 || totalWeight <= 0) {
    return {
      score: null,
      tier: 'No Data',
      coveredCount: 0,
      totalCount: 6,
      pillars: { S1: s1, S2: s2, S3: s3, S4: null, S5: null, S6: s6 },
    };
  }

  const composite = available.reduce((acc, e) => acc + e.score * (e.weight / totalWeight), 0);
  const rounded = Math.round(clamp(composite, 0, 100));

  return {
    score: rounded,
    tier: getScoreTier(rounded),
    coveredCount: available.length,
    totalCount: 6,
    pillars: { S1: s1, S2: s2, S3: s3, S4: null, S5: null, S6: s6 },
  };
}

export interface SortableDiscoverItem<T> {
  listing: T;
  completeness: DiscoverCompletenessState;
  effectiveScore: number | null;
  s1Score: number | null;
  monthlyRentPhp: number | null;
  pricePerSqm: number | null;
  priceDropPhp: number | null;
}

const COMPLETENESS_RANK: Record<DiscoverCompletenessState, number> = {
  complete: 0,
  estimated: 1,
  calculating: 2,
  incomplete: 3,
};

/**
 * Sorts Discover items:
 * - Under 'highest_score' (default): Complete (6/6) always first -> Estimated (4/6) -> Calculating -> Incomplete,
 *   then highest score descending within each tier.
 * - Under explicit price/value/drop sorts: respects pure value/price/drop order.
 */
export function sortDiscoverItems<T>(
  items: Array<SortableDiscoverItem<T>>,
  sortBy: DiscoverSortKey
): Array<SortableDiscoverItem<T>> {
  return [...items].sort((a, b) => {
    if (sortBy === 'lowest_rent') {
      return (a.monthlyRentPhp ?? 9999999) - (b.monthlyRentPhp ?? 9999999);
    }
    if (sortBy === 'lowest_sqm') {
      return (a.pricePerSqm ?? 9999999) - (b.pricePerSqm ?? 9999999);
    }
    if (sortBy === 'price_drops') {
      return (b.priceDropPhp ?? -1) - (a.priceDropPhp ?? -1);
    }
    if (sortBy === 'best_value') {
      const s1Diff = (b.s1Score ?? -1) - (a.s1Score ?? -1);
      if (s1Diff !== 0) return s1Diff;
      return (b.effectiveScore ?? -1) - (a.effectiveScore ?? -1);
    }
    // Default: 'highest_score' — Complete (6/6) first on top, then Estimated (4/6), then Calculating/Incomplete
    const rankDiff = COMPLETENESS_RANK[a.completeness] - COMPLETENESS_RANK[b.completeness];
    if (rankDiff !== 0) return rankDiff;
    const scoreDiff = (b.effectiveScore ?? -1) - (a.effectiveScore ?? -1);
    if (scoreDiff !== 0) return scoreDiff;
    const s1Diff = (b.s1Score ?? -1) - (a.s1Score ?? -1);
    if (s1Diff !== 0) return s1Diff;
    return (a.monthlyRentPhp ?? 9999999) - (b.monthlyRentPhp ?? 9999999);
  });
}

/**
 * Applies scroll-pin anti-jump ordering strictly to non-complete (Estimated/Calculating) cards.
 * Complete (6/6) cards ALWAYS remain strictly sorted by freshSorted so higher audited scores
 * are never trapped below lower scores when returning from Evaluate or while scrolled down.
 */
export function applyDiscoverDisplayOrder<
  T extends { id: string; completeness: DiscoverCompletenessState },
>(
  freshSorted: T[],
  pinnedNonCompleteIds: string[] | null,
  sortBy: DiscoverSortKey
): T[] {
  if (!pinnedNonCompleteIds || pinnedNonCompleteIds.length === 0 || sortBy !== 'highest_score') {
    return freshSorted;
  }

  const completeItems = freshSorted.filter((item) => item.completeness === 'complete');
  const nonCompleteItems = freshSorted.filter((item) => item.completeness !== 'complete');

  const orderIdx = new Map(pinnedNonCompleteIds.map((id, idx) => [id, idx]));
  const pinnedNonComplete = [...nonCompleteItems].sort((a, b) => {
    const ia = orderIdx.get(a.id);
    const ib = orderIdx.get(b.id);
    if (ia !== undefined && ib !== undefined) return ia - ib;
    if (ia !== undefined) return -1;
    if (ib !== undefined) return 1;
    return 0;
  });

  return [...completeItems, ...pinnedNonComplete];
}

export interface SeverePillarWarning {
  key: 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6';
  label: string;
  score: number;
}

const SEVERE_PILLAR_LABELS: Record<SeverePillarWarning['key'], string> = {
  S1: 'Above-market rent',
  S2: 'Weak transit access',
  S3: 'Elevated hazard risk',
  S4: 'Limited daily amenities',
  S5: 'Low resident sentiment',
  S6: 'Weak internet coverage',
};

/**
 * Surfaces severe low-scoring pillars (<40) on Complete cards so strong headline scores
 * or card chrome never visually obscure a major risk (e.g., S5 = 17 resident sentiment).
 */
export function getSeverePillarWarnings(
  pillars: Record<'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6', number | null>,
  threshold = 40
): SeverePillarWarning[] {
  const keys: Array<SeverePillarWarning['key']> = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
  const warnings: SeverePillarWarning[] = [];
  for (const key of keys) {
    const val = pillars[key];
    if (typeof val === 'number' && Number.isFinite(val) && val < threshold) {
      warnings.push({
        key,
        label: SEVERE_PILLAR_LABELS[key],
        score: Math.round(val),
      });
    }
  }
  return warnings.sort((a, b) => a.score - b.score);
}

const NCR_EXPLICIT_CITY_PATTERNS: Array<{ regex: RegExp; city: string }> = [
  { regex: /\bquezon\s+city\b/i, city: 'Quezon City' },
  { regex: /\blas\s+pi[nñ]as(?:\s+city)?\b/i, city: 'Las Piñas' },
  { regex: /\bsan\s+juan(?:\s+city)?\b/i, city: 'San Juan' },
  { regex: /\bmakati(?:\s+city)?\b/i, city: 'Makati' },
  { regex: /\btaguig(?:\s+city)?\b/i, city: 'Taguig' },
  { regex: /\bpasay(?:\s+city)?\b/i, city: 'Pasay' },
  { regex: /\bpasig(?:\s+city)?\b/i, city: 'Pasig' },
  { regex: /\bmandaluyong(?:\s+city)?\b/i, city: 'Mandaluyong' },
  { regex: /\bpara[nñ]aque(?:\s+city)?\b/i, city: 'Parañaque' },
  { regex: /\bmuntinlupa(?:\s+city)?\b/i, city: 'Muntinlupa' },
  { regex: /\bmarikina(?:\s+city)?\b/i, city: 'Marikina' },
  { regex: /\bcaloocan(?:\s+city)?\b/i, city: 'Caloocan' },
  { regex: /\bvalenzuela(?:\s+city)?\b/i, city: 'Valenzuela' },
  { regex: /\bmalabon(?:\s+city)?\b/i, city: 'Malabon' },
  { regex: /\bnavotas(?:\s+city)?\b/i, city: 'Navotas' },
  { regex: /\bpateros\b/i, city: 'Pateros' },
  { regex: /\bmanila(?:\s+city)?\b/i, city: 'Manila' },
];

const NCR_LANDMARK_CITY_PATTERNS: Array<{ regex: RegExp; city: string }> = [
  {
    regex: /\b(bgc|bonifacio\s+global\s+city|fort\s+bonifacio|mckinley|acacia\s+estates|uptown\s+bonifacio|trion\s+towers)\b/i,
    city: 'Taguig',
  },
  {
    regex: /\b(manila\s+bay|radiance\s+manila\s+bay|roxas\s+blvd|roxas\s+boulevard|mall\s+of\s+asia|moa\s+complex|\bmoa\b|bay\s+city|bay\s+area|newport\s+city)\b/i,
    city: 'Pasay',
  },
  {
    regex: /\b(salcedo\s+village|legaz?pi\s+village|rockwell|poblacion|bel-?air|san\s+lorenzo|pio\s+del\s+pilar|chino\s+roces|ayala\s+avenue|guadalupe\s+(?:nuevo|viejo))\b/i,
    city: 'Makati',
  },
  {
    regex: /\b(ortigas(?:\s+center)?|kapitolyo|tiendesitas|arcovia|ugong)\b/i,
    city: 'Pasig',
  },
  {
    regex: /\b(greenfield(?:\s+district)?|highway\s+hills|shaw\s+blvd|barangka|wack-?wack|pioneer\s+st)\b/i,
    city: 'Mandaluyong',
  },
  {
    regex: /\b(katipunan|cubao|eastwood|diliman|timog|tomas\s+morato|vertis\s+north|trinoma|new\s+manila|commonwealth|fairview|novaliches|\bqc\b)\b/i,
    city: 'Quezon City',
  },
  {
    regex: /\b(bf\s+homes|bicutan|sucat|aseana|moonwalk)\b/i,
    city: 'Parañaque',
  },
  {
    regex: /\b(alabang|filinvest\s+city|cupang)\b/i,
    city: 'Muntinlupa',
  },
  {
    regex: /\b(greenhills|little\s+baguio)\b/i,
    city: 'San Juan',
  },
  {
    regex: /\b(taft(?:\s+avenue)?|ermita|malate|binondo|sampaloc|intramuros|paco|sta\.?\s*mesa|espa[nñ]a)\b/i,
    city: 'Manila',
  },
];

const TRAILING_CITY_LIST =
  'Quezon City|Las Pi[nñ]as(?:\\s+City)?|San Juan(?:\\s+City)?|Makati(?:\\s+City)?|Taguig(?:\\s+City)?|Pasay(?:\\s+City)?|Pasig(?:\\s+City)?|Mandaluyong(?:\\s+City)?|Manila(?:\\s+City)?|Para[nñ]aque(?:\\s+City)?|Muntinlupa(?:\\s+City)?|Marikina(?:\\s+City)?|Caloocan(?:\\s+City)?|Valenzuela(?:\\s+City)?|Malabon(?:\\s+City)?|Navotas(?:\\s+City)?|Pateros';

/**
 * Infers an explicit Metro Manila (NCR) city from scraped text, stripping "Metro Manila"
 * first so "Metro Manila" never falsely resolves to the City of Manila.
 */
export function inferMetroManilaCityFromText(text: string): string | null {
  if (!text) return null;
  const withoutRegion = text
    .replace(/\bmetro\s+manila\b/gi, ' ')
    .replace(/\bnational\s+capital\s+region\b/gi, ' ')
    .replace(/\bphilippines\b/gi, ' ');

  // 1. Check explicit NCR cities (excluding bare "Manila") ignoring trailing "near ..." clauses first
  const primaryText = withoutRegion.replace(/\bnear\s+.*$/i, ' ');
  for (const entry of NCR_EXPLICIT_CITY_PATTERNS) {
    if (entry.city === 'Manila') continue;
    if (entry.regex.test(primaryText)) {
      return entry.city;
    }
  }

  // 2. Check specific landmarks (e.g. Manila Bay -> Pasay, New Manila -> Quezon City, BGC -> Taguig)
  for (const entry of NCR_LANDMARK_CITY_PATTERNS) {
    if (entry.regex.test(primaryText)) {
      return entry.city;
    }
  }

  // 3. Check bare "Manila" (after stripping "Manila Bay" / "New Manila" so they don't false-match)
  const withoutManilaCompounds = primaryText
    .replace(/\bmanila\s+bay\b/gi, ' ')
    .replace(/\bnew\s+manila\b/gi, ' ');
  if (/\bmanila(?:\s+city)?\b/i.test(withoutManilaCompounds)) {
    return 'Manila';
  }

  // 4. Fallback to full text (including "near ..." if primary text had no city/landmark)
  for (const entry of NCR_EXPLICIT_CITY_PATTERNS) {
    if (entry.city === 'Manila') continue;
    if (entry.regex.test(withoutRegion)) {
      return entry.city;
    }
  }
  for (const entry of NCR_LANDMARK_CITY_PATTERNS) {
    if (entry.regex.test(withoutRegion)) {
      return entry.city;
    }
  }

  return null;
}

/**
 * Cleans scraped or cached portal titles and resolves missing/generic "Metro Manila"
 * city tags into the listing's actual NCR city (e.g. "Barangay 2, Pasay", "BGC, Taguig").
 */
export function sanitizeListingTitleAndLocation(input: {
  title: string;
  buildingName: string;
  barangay: string;
  city: string;
}): { title: string; barangay: string; city: string; extractedSqm: number | null } {
  const embeddedSqmRegex = /\s*(?:[—–\-|·,]\s*|\(\s*)(\d{1,3}(?:\.\d{1,2})?)\s*(?:sq\.?\s*m(?:eters?)?|sqm|m²|m2)\b\s*\)?/i;
  let extractedSqm: number | null = null;
  const brgySqmMatch = (input.barangay || '').match(embeddedSqmRegex);
  const titleSqmMatch = (input.title || '').match(embeddedSqmRegex);
  const rawSqmStr = brgySqmMatch?.[1] || titleSqmMatch?.[1] || null;
  if (rawSqmStr) {
    const parsed = Math.round(Number(rawSqmStr));
    if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 600) {
      extractedSqm = parsed;
    }
  }

  const strippedInputBarangay = (input.barangay || '').replace(embeddedSqmRegex, ' ').trim();
  const rawCity = (input.city || '').trim();
  const isGenericCity = !rawCity || /^metro\s+manila$/i.test(rawCity);

  // Extract explicit trailing "<City>, Metro Manila" or "Metro Manila <City>," before inferring
  const trailingFooterRegex = new RegExp(
    `(?:,\\s*|\\s+)?(${TRAILING_CITY_LIST})\\s*,\\s*Metro\\s+Manila[,\\s-]*$`,
    'i'
  );
  const fusedRegionCityRegex = new RegExp(
    `(?:,\\s*|\\s+)?Metro\\s+Manila\\s+(${TRAILING_CITY_LIST})[,\\s-]*$`,
    'i'
  );

  let resolvedCity = isGenericCity ? '' : rawCity;
  const footerMatch =
    input.title.match(trailingFooterRegex) || input.title.match(fusedRegionCityRegex);
  if (isGenericCity && footerMatch?.[1]) {
    resolvedCity = inferMetroManilaCityFromText(footerMatch[1]) || footerMatch[1].trim();
  }
  if (!resolvedCity) {
    resolvedCity =
      inferMetroManilaCityFromText(`${strippedInputBarangay} ${input.title} ${input.buildingName}`) ||
      'Metro Manila';
  }

  // Clean title: remove embedded sqm fragments, fused "Metro Manila <City>,", trailing "<City>, Metro Manila", bare ", Metro Manila", dangling punctuation
  let cleanTitle = (input.title || '')
    .replace(embeddedSqmRegex, ' ')
    .replace(/\bfor\s+(?:sale\s+or\s+rent|rent\s+or\s+sale)\b/gi, 'for Rent')
    .replace(trailingFooterRegex, '')
    .replace(fusedRegionCityRegex, '')
    .replace(/,?\s*Metro\s+Manila\s*$/i, '')
    .replace(/,\s*Metro\s+Manila(?=\s*,|\s*$)/gi, '')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/[\s,\-–—|/:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If stripping left a trailing standalone city duplicate right after comma (e.g. "... BGC, Taguig" is ok, "... BGC, Metro Manila Taguig" already stripped)
  if (!cleanTitle) {
    cleanTitle = input.buildingName || 'Rental Unit';
  }

  // Clean barangay: remove embedded sqm clauses, redundant ", Metro Manila", and attach resolved NCR city cleanly
  let cleanBrgy = strippedInputBarangay
    .replace(/,?\s*Metro\s+Manila\s*$/i, '')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/[\s,\-–—|/:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleanBrgy || /^metro\s+manila$/i.test(cleanBrgy)) {
    cleanBrgy = resolvedCity;
  } else if (
    resolvedCity &&
    !/^metro\s+manila$/i.test(resolvedCity) &&
    !cleanBrgy.toLowerCase().includes(resolvedCity.toLowerCase())
  ) {
    cleanBrgy = `${cleanBrgy}, ${resolvedCity}`;
  }

  return {
    title: cleanTitle.slice(0, 120),
    barangay: cleanBrgy.slice(0, 80),
    city: resolvedCity.slice(0, 60),
    extractedSqm,
  };
}

export function detectPortalFromUrl(url: string | null | undefined): ListingPortal {
  if (!url) return 'other';
  const lower = url.toLowerCase();
  if (lower.includes('dotproperty.com.ph')) return 'dotproperty';
  if (lower.includes('hoppler.com.ph')) return 'hoppler';
  if (lower.includes('filipinohomes.com')) return 'filipinohomes';
  if (lower.includes('lamudi.com.ph')) return 'lamudi';
  if (lower.includes('rentpad.com.ph')) return 'rentpad';
  if (lower.includes('rent.ph')) return 'rent_ph';
  if (lower.includes('carousell.ph')) return 'carousell';
  if (lower.includes('facebook.com') || lower.includes('fb.com') || lower.includes('fb.me')) {
    return 'facebook_paste';
  }
  return 'other';
}

export interface ExternalPortalShortcut {
  portal: ListingPortal;
  label: string;
  url: string;
}

/**
 * Generates clean, client-browser pre-filtered URLs for WAF-protected portals
 * (CloudFront/Cloudflare 403 on datacenter IPs) so renters can browse directly
 * in their residential browser and paste any listing into PasteListingSheet.
 */
export function buildExternalPortalSearchUrls(
  location: string,
  maxBudgetPhp: number | null
): ExternalPortalShortcut[] {
  const cleanLoc = (location || 'Metro Manila').trim();
  const lower = cleanLoc.toLowerCase();
  const citySlug =
    lower.includes('makati') || lower.includes('salcedo') || lower.includes('legazpi') || lower.includes('rockwell')
      ? 'makati'
      : lower.includes('bgc') || lower.includes('taguig') || lower.includes('mckinley')
        ? 'taguig'
        : lower.includes('mandaluyong') || lower.includes('greenfield') || lower.includes('shaw') || lower.includes('boni')
          ? 'mandaluyong'
          : lower.includes('pasig') || lower.includes('kapitolyo') || lower.includes('ortigas')
            ? 'pasig'
            : lower.includes('quezon') || lower.includes('katipunan') || lower.includes('cubao') || lower.includes('eastwood')
              ? 'quezon-city'
              : lower.includes('alabang') || lower.includes('muntinlupa')
                ? 'muntinlupa'
                : lower.includes('pasay') || lower.includes('moa')
                  ? 'pasay'
                  : lower.includes('paranaque') || lower.includes('parañaque')
                    ? 'paranaque'
                    : lower.includes('manila') || lower.includes('taft')
                      ? 'manila'
                      : 'makati';

  const budgetMax = maxBudgetPhp && maxBudgetPhp >= 3000 ? Math.round(maxBudgetPhp) : null;
  const lamudiUrl = budgetMax
    ? `https://www.lamudi.com.ph/metro-manila/${citySlug}/condo/rent/?price_to=${budgetMax}`
    : `https://www.lamudi.com.ph/metro-manila/${citySlug}/condo/rent/`;
  const rentpadUrl = `https://rentpad.com.ph/long-term-rentals/${citySlug}/condo`;
  const carousellUrl = `https://www.carousell.ph/search/${encodeURIComponent(`${cleanLoc} condo for rent`)}${budgetMax ? `?price_end=${budgetMax}` : ''}`;
  const fbUrl = `https://www.facebook.com/marketplace/manila/search/?query=${encodeURIComponent(`${cleanLoc} condo for rent`)}${budgetMax ? `&maxPrice=${budgetMax}` : ''}`;

  return [
    { portal: 'lamudi', label: 'Lamudi', url: lamudiUrl },
    { portal: 'rentpad', label: 'Rentpad', url: rentpadUrl },
    { portal: 'carousell', label: 'Carousell', url: carousellUrl },
    { portal: 'facebook_paste', label: 'FB Marketplace', url: fbUrl },
  ];
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function computeS1Preview(
  monthlyRentPhp: number | null,
  floorAreaSqm: number | null,
  areaMedianPhpPerSqm: number
): S1Preview | null {
  if (!monthlyRentPhp || !floorAreaSqm || monthlyRentPhp <= 0 || floorAreaSqm <= 0 || areaMedianPhpPerSqm <= 0) {
    return null;
  }
  const pricePerSqm = Math.round(monthlyRentPhp / floorAreaSqm);
  const ratio = pricePerSqm / areaMedianPhpPerSqm;
  const pctDiff = Math.round((ratio - 1) * 100);

  const estimatedS1Score = Math.round(computeS1ValueScore(ratio));

  const verdict: S1Preview['verdict'] =
    ratio <= 0.92
      ? 'Great Value'
      : ratio <= 1.06
        ? 'Fair Value'
        : ratio <= 1.18
          ? 'Above Median'
          : 'Overpriced';

  return {
    pricePerSqm,
    areaMedian: Math.round(areaMedianPhpPerSqm),
    ratio: Number(ratio.toFixed(2)),
    pctDiff,
    estimatedS1Score,
    verdict,
  };
}

const KNOWN_MM_CITIES = [
  'Makati',
  'Taguig',
  'BGC',
  'Bonifacio Global City',
  'Mandaluyong',
  'Pasig',
  'Ortigas',
  'Quezon City',
  'Manila',
  'Pasay',
  'Parañaque',
  'Paranaque',
  'Muntinlupa',
  'Alabang',
  'San Juan',
  'Marikina',
  'Las Piñas',
  'Las Pinas',
];

const KNOWN_BARANGAYS_AND_HUBS = [
  'Salcedo Village',
  'Legazpi Village',
  'Poblacion',
  'Rockwell',
  'Bel-Air',
  'San Lorenzo',
  'Pio del Pilar',
  'Guadalupe',
  'Kapitolyo',
  'San Antonio',
  'Ortigas Center',
  'Greenfield District',
  'Highway Hills',
  'Barangka',
  'Acacia Estates',
  'McKinley Hill',
  'Uptown',
  'Eastwood',
  'Katipunan',
  'Cubao',
  'Diliman',
  'Timog',
  'Tomas Morato',
  'Vertis North',
  'Taft',
  'Ermita',
  'Malate',
  'Binondo',
  'Bay Area',
  'MOA Complex',
  'Filinvest',
];

/**
 * Fast, offline-capable deterministic parser for copied Facebook Marketplace posts,
 * Viber/Telegram broker messages, or pasted portal snippets.
 */
export function parsePastedListingDeterministically(rawText: string): ParsedPasteListing {
  const urlMatch = rawText.match(/https?:\/\/[^\s)>"']+/i);
  const extractedUrl = urlMatch && isSafeHttpUrl(urlMatch[0]) ? urlMatch[0] : null;
  const sourcePortal: ListingPortal = extractedUrl
    ? detectPortalFromUrl(extractedUrl)
    : 'facebook_paste';

  const { cleaned, removedCount } = stripPii(rawText.replace(/https?:\/\/[^\s)>"']+/gi, ' '));
  const lower = cleaned.toLowerCase();

  // Extract monthly rent (PHP): matches "PHP 22,000", "₱18,500", "20k/mo", "18.5k", "P25,000"
  let monthlyRentPhp: number | null = null;
  const kMatch = cleaned.match(
    /(?:php|₱|p\s?)?\b(\d{1,3}(?:\.\d{1,2})?)\s*k\b(?:\s*(?:\/|\s*per\s*)?(?:mo|month|monthly|inclusive|inc|excl|only)?)?/i
  );
  const fullPhpMatch = cleaned.match(
    /(?:php|₱|p\.?)\s*([1-9]\d{0,2}(?:,\d{3})+|\d{4,6})/i
  );
  const bareMonthlyMatch = cleaned.match(
    /\b([1-9]\d{1,2},\d{3})\b(?:\s*(?:\/|\s*per\s*)?(?:mo|month|monthly))?/i
  );

  if (fullPhpMatch) {
    const val = Number(fullPhpMatch[1].replace(/,/g, ''));
    if (val >= 3500 && val <= 500000) monthlyRentPhp = val;
  } else if (kMatch) {
    const val = Math.round(Number(kMatch[1]) * 1000);
    if (val >= 3500 && val <= 500000) monthlyRentPhp = val;
  } else if (bareMonthlyMatch) {
    const val = Number(bareMonthlyMatch[1].replace(/,/g, ''));
    if (val >= 3500 && val <= 500000) monthlyRentPhp = val;
  }

  // Extract floor area (sqm): matches "28 sqm", "32.5 sq.m", "24sqm", "45 sq m"
  let floorAreaSqm: number | null = null;
  const sqmMatch = cleaned.match(/\b(\d{1,3}(?:\.\d{1,2})?)\s*(?:sq\.?\s*m(?:eters?)?|sqm)\b/i);
  if (sqmMatch) {
    const val = Number(sqmMatch[1]);
    if (val >= 8 && val <= 1000) floorAreaSqm = Math.round(val);
  }

  // Extract unit type
  let unitType: UnitType = 'unknown';
  if (/\b(bedspace|bed\s*space|shared room|roommate)\b/i.test(lower)) {
    unitType = 'bedspace';
  } else if (/\b(3\s*br|3[\s-]*bedroom|4\s*br|4[\s-]*bedroom)\b/i.test(lower)) {
    unitType = '3br_plus';
  } else if (/\b(2\s*br|2[\s-]*bedroom|two[\s-]*bedroom)\b/i.test(lower)) {
    unitType = '2br';
  } else if (/\b(1\s*br|1[\s-]*bedroom|one[\s-]*bedroom)\b/i.test(lower)) {
    unitType = '1br';
  } else if (/\b(studio|studio[\s-]*type)\b/i.test(lower)) {
    unitType = 'studio';
  } else if (/\b(townhouse|house\s*and\s*lot|single[\s-]*detached)\b/i.test(lower)) {
    unitType = 'house';
  }

  // Extract furnishing
  let furnishing: FurnishingType = 'unknown';
  if (/\b(fully[\s-]*furnished|ff|complete with appliances)\b/i.test(lower)) {
    furnishing = 'fully_furnished';
  } else if (/\b(semi[\s-]*furnished|sf|with aircon|with ac)\b/i.test(lower)) {
    furnishing = 'semi_furnished';
  } else if (/\b(bare|unfurnished)\b/i.test(lower)) {
    furnishing = 'bare';
  }

  // Extract city & barangay
  const matchedCity =
    KNOWN_MM_CITIES.find((c) => lower.includes(c.toLowerCase())) || 'Metro Manila';
  const matchedBarangay =
    KNOWN_BARANGAYS_AND_HUBS.find((b) => lower.includes(b.toLowerCase())) || '';

  // Extract building / condo name heuristically
  let buildingName = '';
  const condoPattern = cleaned.match(
    /\b([A-Z][A-Za-z0-9&'.-]*(?:\s+[A-Z][A-Za-z0-9&'.-]*){0,4}\s+(?:Tower|Towers|Residences|Residence|Condo|Condominium|Place|Heights|Suites|Park|Terraces|Gardens|Lofts|Court|Plaza|Mansion|Point|Square|Center|Centre|One|Two|North|South|East|West)(?:\s+(?!(?:Makati|Taguig|BGC|Mandaluyong|Pasig|Ortigas|Manila|Pasay|Alabang|Quezon|San|Las|Paranaque|Parañaque|Muntinlupa|Marikina|PHP|Php|For|Near|Unit|Studio|Bare|Semi|Fully|With|Contact|Call|Inquire)\b)[A-Z][A-Za-z0-9&'.-]*){0,2})\b/
  );
  if (condoPattern) {
    buildingName = condoPattern[1].trim();
  } else {
    const firstLine = cleaned
      .split(/[\n|•·-]+/)
      .map((s) => s.replace(/^(for\s*rent|fs|rush|available|condo\s*for\s*rent)[:\s-]*/i, '').trim())
      .find((s) => s.length >= 4 && s.length <= 70);
    buildingName = firstLine || (matchedBarangay ? `${matchedBarangay} Rental` : `${matchedCity} Rental`);
  }

  // Extract clean highlights (no PII)
  const highlights: string[] = [];
  if (/\b(inclusive of (?:assoc|association)?\s*dues|inc\.?\s*dues|dues included)\b/i.test(lower)) {
    highlights.push('Inclusive of assoc dues');
  }
  if (/\b(pet[\s-]*friendly|pets allowed)\b/i.test(lower)) {
    highlights.push('Pet-friendly');
  }
  if (/\b(with parking|parking included|w\/ parking)\b/i.test(lower)) {
    highlights.push('Includes parking');
  }
  if (/\b(balcony|with balcony)\b/i.test(lower)) {
    highlights.push('With balcony');
  }
  if (/\b(near mrt|near lrt|walk to bgc|walking distance)\b/i.test(lower)) {
    highlights.push('Near transit / CBD');
  }

  const barangayDisplay =
    matchedBarangay && matchedCity !== 'Metro Manila'
      ? `${matchedBarangay}, ${matchedCity}`
      : matchedBarangay || matchedCity;

  const title = `${UNIT_TYPE_LABELS[unitType]} at ${buildingName}`.slice(0, 100);

  return {
    title,
    buildingName: buildingName.slice(0, 120),
    barangay: barangayDisplay,
    city: matchedCity,
    monthlyRentPhp,
    floorAreaSqm,
    unitType,
    furnishing,
    highlights: highlights.slice(0, 3),
    sourceUrl: extractedUrl,
    sourcePortal,
    piiRemovedCount: removedCount,
  };
}

export function buildBaselineMedianInfo(locationText: string, cbdId?: CbdId): BarangayMedianInfo {
  const rate = estimateAreaMedianRate(locationText, cbdId || 'ayala');
  return {
    barangayKey: normalizeBarangayKey(locationText),
    displayArea: locationText || 'Metro Manila',
    medianPhpPerSqm: rate,
    p25PhpPerSqm: null,
    p75PhpPerSqm: null,
    sampleSize: 0,
    confidence: 'baseline',
    updatedAt: new Date().toISOString(),
    windowDays: 30,
  };
}
