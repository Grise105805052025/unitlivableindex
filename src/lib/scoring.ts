export type PersonaId = 'balanced' | 'wfh' | 'commuter' | 'budget' | 'custom';

export type CbdId =
  | 'bgc'
  | 'ayala'
  | 'ortigas'
  | 'eastwood'
  | 'qc_vertis'
  | 'alabang'
  | 'bay_area';

export type PillarKey = 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6';

export const PILLAR_KEYS: PillarKey[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];

export interface PillarWeights {
  w1: number; // Value for Money
  w2: number; // Accessibility & Mobility
  w3: number; // Hazards, Resilience & Safety
  w4: number; // Amenities, Walkability & Daily Errands
  w5: number; // Building Sentiment (Google Reviews)
  w6: number; // Digital Connectivity (Minor Index: Fiber & Indoor Signal)
}

export const PILLAR_PALETTE: Record<
  PillarKey,
  { bgClass: string; dotClass: string; accentHex: string }
> = {
  S1: { bgClass: 'bg-[#0F766E]', dotClass: 'bg-[#0F766E]', accentHex: '#0F766E' },
  S2: { bgClass: 'bg-sky-600', dotClass: 'bg-sky-600', accentHex: '#0284C7' },
  S3: { bgClass: 'bg-amber-500', dotClass: 'bg-amber-500', accentHex: '#F59E0B' },
  S4: { bgClass: 'bg-emerald-500', dotClass: 'bg-emerald-500', accentHex: '#10B981' },
  S5: { bgClass: 'bg-violet-500', dotClass: 'bg-violet-500', accentHex: '#8B5CF6' },
  S6: { bgClass: 'bg-cyan-500', dotClass: 'bg-cyan-500', accentHex: '#06B6D4' },
};

export function getTrafficTaxDotClass(mult: number | null): string {
  if (mult === null || Number.isNaN(mult)) return 'bg-slate-300';
  if (mult < 1.4) return 'bg-emerald-500';
  if (mult < 1.9) return 'bg-amber-500';
  return 'bg-rose-500';
}

export const PERSONA_PRESETS: Record<
  Exclude<PersonaId, 'custom'>,
  { id: Exclude<PersonaId, 'custom'>; label: string; shortLabel: string; description: string; weights: PillarWeights }
> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    shortLabel: 'Balanced',
    description: 'Even trade-off across rent value, mobility, hazards, daily errands, reviews, and fiber.',
    weights: { w1: 0.25, w2: 0.22, w3: 0.20, w4: 0.15, w5: 0.13, w6: 0.05 },
  },
  wfh: {
    id: 'wfh',
    label: 'WFH',
    shortLabel: 'WFH',
    description: 'Elevates fiber & signal reliability, quiet building health, and 15-min walkability.',
    weights: { w1: 0.20, w2: 0.10, w3: 0.15, w4: 0.20, w5: 0.20, w6: 0.15 },
  },
  commuter: {
    id: 'commuter',
    label: 'Commuter',
    shortLabel: 'Commuter',
    description: 'Heavily weights rail proximity, transit route coverage, and peak rush-hour Traffic Tax.',
    weights: { w1: 0.20, w2: 0.38, w3: 0.15, w4: 0.14, w5: 0.08, w6: 0.05 },
  },
  budget: {
    id: 'budget',
    label: 'Budget',
    shortLabel: 'Budget',
    description: 'Maximizes ₱/sqm rent value and budget-friendly daily grocery access.',
    weights: { w1: 0.40, w2: 0.14, w3: 0.15, w4: 0.18, w5: 0.08, w6: 0.05 },
  },
};

export type CitationCategory = 'fire' | 'flood' | 'utility' | 'works' | 'building' | 'record';

export interface Citation {
  title: string;
  url: string;
  category?: CitationCategory;
  source?: string;
  publishedDate?: string;
}

export type FloodRiskTier = 'low' | 'medium' | 'high' | 'unknown';
export type FaultProximityTier = 'gt_1km' | '200m_to_1km' | 'lt_200m' | 'unknown';
export type FireRiskTier = 'low' | 'moderate' | 'high' | 'unknown';
export type IndoorSignalTier = 'strong' | 'moderate' | 'weak' | 'unknown';
export type AffordabilityTier = 1 | 2 | 3 | null;

export interface NearbyPlaceItem {
  id: string;
  name: string;
  category:
    | 'grocery'
    | 'pharmacy'
    | 'convenience'
    | 'water'
    | 'laundry'
    | 'hospital'
    | 'gym'
    | 'transit'
    | 'park'
    | 'delivery'
    | 'open247'
    | 'noise';
  lat: number;
  lng: number;
  distanceMeters: number;
  walkMinutes?: number;
  priceLevel?: number | null;
  isOpen247?: boolean;
  address?: string;
  googleMapsUri?: string;
}

export interface ReviewSignal {
  author?: string;
  rating: number;
  relativeTime?: string;
  publishedWithin12Months: boolean;
  text: string;
  redFlagsMatched: string[];
  greenFlagsMatched: string[];
}

export interface RawEvaluationSignals {
  // S2: Accessibility & Mobility
  nearestTransitName: string | null;
  nearestTransitDistanceKm: number | null;
  transitLinesWithin1km: number;
  transitLineNames: string[];
  sakayRoutesWithinWalk?: number | null;
  sakayRoutesInBarangay?: number | null;
  sakayModesWithinWalk?: number | null;
  sakayRouteNames?: string[];
  peakCommuteMinutes: number | null;
  offPeakCommuteMinutes: number | null;
  chokepointSummary: string | null;

  // S6: Digital Connectivity (Minor Index)
  fiberProviders: string[];
  fiberChecked: boolean;
  fiberSourceNote?: string | null;
  indoorSignalTier?: IndoorSignalTier;

  // S3: Hazards, Resilience & Safety
  floodRiskTier: FloodRiskTier;
  floodSummary: string | null;
  faultProximityTier: FaultProximityTier;
  faultDistanceMeters?: number | null;
  faultSummary: string | null;
  fireRiskTier?: FireRiskTier;
  fireSummary?: string | null;
  fireIncidentCount36m?: number | null;
  utilityOutageClusters: number | null;
  utilitySummary: string | null;
  open247Within500m: number;
  constructionAdvisory: string | null;
  hazardCitations: Citation[];
  hazardDataSource?: 'direct_ph' | 'deep_spatial_verified' | 'deep_web_verified' | null;
  siteElevationMeters?: number | null;
  basinDipMeters?: number | null;
  nearestWaterway?: { name: string; distanceMeters: number } | null;
  nearestFireStation?: { name: string; distanceMeters: number } | null;

  // S4: Amenities & Daily Errands
  hasGrocery15Min: boolean;
  hasPharmacy15Min: boolean;
  hasConvenience15Min: boolean;
  hasLaundryWater15Min: boolean; // Legacy combined flag kept for backward compatibility
  hasWaterStation15Min?: boolean;
  hasLaundry15Min?: boolean;
  hasHospital2km?: boolean;
  hasUrgentClinic1km?: boolean;
  hasGym1km?: boolean;
  groceryAffordabilityTier: AffordabilityTier;
  deliveryHubsWithin2km: number;
  hasParkWithin1km: boolean;
  distanceToHighwayOrMrtMeters: number | null;
  nearestNoiseSource: string | null;
  nearbyPlaces: NearbyPlaceItem[];
  mapsWalkabilityUnavailable?: boolean;

  // S5: Building Sentiment
  googleRating: number | null;
  recencyWeightedRating: number | null;
  reviewCount: number;
  redFlagReviewPct: number | null;
  redFlagBreakdown: Record<string, number>;
  greenFlagHighlights: string[];
  airbnbDensityWarning: boolean;
  riderFrictionWarning: boolean;
  sentimentSummary: string | null;
  sampleReviews: ReviewSignal[];
  googleMapsPlaceUri?: string | null;
}

export interface FieldOverrides {
  // Mark entire pillar as unavailable (triggers dynamic weight re-normalization)
  excludePillars?: Partial<Record<PillarKey, boolean>>;
  // S2 overrides
  nearestTransitDistanceKm?: number | null;
  transitLinesWithin1km?: number | null;
  sakayRoutesWithinWalk?: number | null;
  sakayRoutesInBarangay?: number | null;
  sakayModesWithinWalk?: number | null;
  peakCommuteMinutes?: number | null;
  offPeakCommuteMinutes?: number | null;
  // S6 overrides
  fiberProviders?: string[] | null;
  indoorSignalTier?: IndoorSignalTier | null;
  // S3 overrides
  floodRiskTier?: FloodRiskTier | null;
  faultProximityTier?: FaultProximityTier | null;
  fireRiskTier?: FireRiskTier | null;
  fireSprinklerVerified?: boolean | null;
  narrowAlleyFireAccess?: boolean | null;
  utilityOutageClusters?: number | null;
  open247Within500m?: number | null;
  // S4 overrides
  hasGrocery15Min?: boolean | null;
  hasPharmacy15Min?: boolean | null;
  hasConvenience15Min?: boolean | null;
  hasLaundryWater15Min?: boolean | null;
  hasWaterStation15Min?: boolean | null;
  hasLaundry15Min?: boolean | null;
  hasHospital2km?: boolean | null;
  hasUrgentClinic1km?: boolean | null;
  hasGym1km?: boolean | null;
  groceryAffordabilityTier?: AffordabilityTier;
  deliveryHubsWithin2km?: number | null;
  hasParkWithin1km?: boolean | null;
  distanceToHighwayOrMrtMeters?: number | null;
  // S5 overrides
  recencyWeightedRating?: number | null;
  reviewCount?: number | null;
  redFlagReviewPct?: number | null;
}

export interface RentalEvaluation {
  id: string;
  placeId: string;
  buildingName: string;
  address: string;
  barangay: string;
  lat: number;
  lng: number;
  monthlyRentPhp: number;
  floorAreaSqm: number;
  areaMedianPricePerSqm: number;
  targetCbdId: CbdId;
  notes: string;
  benchmarkSummary?: string;
  rawSignals: RawEvaluationSignals;
  overrides: FieldOverrides;
  isBenchmark?: boolean;
  sourcePortal?: string | null;
  sourceListingUrl?: string | null;
  medianSampleSize?: number;
  medianConfidence?: 'verified' | 'preliminary' | 'baseline';
  createdAt?: string;
  updatedAt?: string;
}

export type ScoreTier = 'Strong' | 'Good' | 'Fair' | 'Weak' | 'No Data';
export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface PillarScoreResult {
  key: PillarKey;
  title: string;
  shortTitle: string;
  score: number | null;
  baseWeight: number;
  effectiveWeight: number;
  weightedContribution: number;
  status: 'verified' | 'overridden' | 'missing';
  formulaNote: string;
  details: Record<string, string | number | boolean | null>;
}

export interface ComputedScorecard {
  livableIndex: number;
  tier: ScoreTier;
  confidence: ConfidenceLevel;
  availablePillarCount: number;
  totalPillarCount: number;
  totalBaseWeightCovered: number;
  pricePerSqm: number;
  priceRatio: number;
  trafficTaxMultiplier: number | null;
  pillars: {
    S1: PillarScoreResult;
    S2: PillarScoreResult;
    S3: PillarScoreResult;
    S4: PillarScoreResult;
    S5: PillarScoreResult;
    S6: PillarScoreResult;
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export const S1_MEDIAN_ANCHOR = 75;
export const S1_CURVE_EXPONENT = 3;

/**
 * Smooth asymptotic log-ratio curve for S1 Value for Money anchored at 75 for exact market median (r = 1.0):
 * - Below median (0 < r <= 1): 75 + 25 * (1 - r^3) -> smoothly approaches 100 without flat-capping bargains.
 * - Above median (r > 1):      75 * r^(-3)         -> smoothly decays toward 0 for overpriced units.
 */
export function computeS1ValueScore(priceRatio: number): number {
  if (!Number.isFinite(priceRatio) || priceRatio <= 0) return 0;
  if (priceRatio <= 1) {
    return clamp(
      S1_MEDIAN_ANCHOR + (100 - S1_MEDIAN_ANCHOR) * (1 - Math.pow(priceRatio, S1_CURVE_EXPONENT)),
      0,
      100
    );
  }
  return clamp(S1_MEDIAN_ANCHOR * Math.pow(priceRatio, -S1_CURVE_EXPONENT), 0, 100);
}

export function getScoreTier(score: number | null): ScoreTier {
  if (score === null || Number.isNaN(score)) return 'No Data';
  if (score >= 80) return 'Strong';
  if (score >= 65) return 'Good';
  if (score >= 50) return 'Fair';
  return 'Weak';
}

export function normalizeWeights(weights: Partial<PillarWeights>): PillarWeights {
  const w1 = Math.max(0, Number(weights.w1) || 0);
  const w2 = Math.max(0, Number(weights.w2) || 0);
  const w3 = Math.max(0, Number(weights.w3) || 0);
  const w4 = Math.max(0, Number(weights.w4) || 0);
  const w5 = Math.max(0, Number(weights.w5) || 0);
  // Migrate legacy 5-weight payloads gracefully by giving w6 a 0.05 share if omitted
  const hasExplicitW6 = weights.w6 !== undefined && weights.w6 !== null;
  const sum5 = w1 + w2 + w3 + w4 + w5;
  const w6 = hasExplicitW6
    ? Math.max(0, Number(weights.w6) || 0)
    : sum5 > 0
      ? Number((sum5 * 0.05).toFixed(4))
      : 0;
  const sum = w1 + w2 + w3 + w4 + w5 + w6;
  if (sum <= 0) return PERSONA_PRESETS.balanced.weights;
  return {
    w1: Number((w1 / sum).toFixed(4)),
    w2: Number((w2 / sum).toFixed(4)),
    w3: Number((w3 / sum).toFixed(4)),
    w4: Number((w4 / sum).toFixed(4)),
    w5: Number((w5 / sum).toFixed(4)),
    w6: Number((w6 / sum).toFixed(4)),
  };
}

export function computeSakayRouteCoverageScore(
  routesWithinWalk: number,
  routesInBarangay: number,
  modesWithinWalk = 1
): {
  score: number;
  captureRatio: number;
  captureScore: number;
  volumeScore: number;
  modeBonus: number;
} {
  const safeWalk = Math.max(0, routesWithinWalk);
  const safeBrgy = Math.max(1, Math.max(safeWalk, routesInBarangay));
  const captureRatio = Math.min(1, safeWalk / safeBrgy);
  const captureScore = 100 * captureRatio;
  // Logarithmic diminishing-returns curve anchored at 15 distinct routes
  const volumeScore = clamp(100 * (Math.log(1 + safeWalk) / Math.log(1 + 15)), 0, 100);
  const modeBonus = safeWalk > 0 && modesWithinWalk >= 2 ? 5 : 0;
  const score = clamp(0.4 * captureScore + 0.6 * volumeScore + modeBonus, 0, 100);
  return {
    score,
    captureRatio,
    captureScore,
    volumeScore,
    modeBonus,
  };
}

export function computeLivableScorecard(
  evaluation: RentalEvaluation,
  rawWeights: Partial<PillarWeights>
): ComputedScorecard {
  const weights = normalizeWeights(rawWeights);
  const sig = evaluation.rawSignals;
  const ov = evaluation.overrides || {};
  const excluded = ov.excludePillars || {};

  // --- S1: Value for Money ---
  const pricePerSqm =
    evaluation.floorAreaSqm > 0 ? evaluation.monthlyRentPhp / evaluation.floorAreaSqm : 0;
  const priceRatio =
    evaluation.areaMedianPricePerSqm > 0 ? pricePerSqm / evaluation.areaMedianPricePerSqm : 1;

  let s1Score: number | null = null;
  let s1Status: 'verified' | 'overridden' | 'missing' = 'verified';
  if (
    excluded.S1 ||
    evaluation.monthlyRentPhp <= 0 ||
    evaluation.floorAreaSqm <= 0 ||
    evaluation.areaMedianPricePerSqm <= 0
  ) {
    s1Score = null;
    s1Status = 'missing';
  } else {
    s1Score = computeS1ValueScore(priceRatio);
  }

  // --- S2: Accessibility & Mobility (Pure Physical Transit + Sakay.ph Routes + Traffic Tax) ---
  const transitDistKm =
    ov.nearestTransitDistanceKm !== undefined
      ? ov.nearestTransitDistanceKm
      : sig.nearestTransitDistanceKm;
  const transitLines =
    ov.transitLinesWithin1km !== undefined && ov.transitLinesWithin1km !== null
      ? ov.transitLinesWithin1km
      : sig.transitLinesWithin1km;
  const routesWalk =
    ov.sakayRoutesWithinWalk !== undefined
      ? ov.sakayRoutesWithinWalk
      : sig.sakayRoutesWithinWalk ?? null;
  const routesBrgy =
    ov.sakayRoutesInBarangay !== undefined
      ? ov.sakayRoutesInBarangay
      : sig.sakayRoutesInBarangay ?? null;
  const modesWalk =
    ov.sakayModesWithinWalk !== undefined
      ? ov.sakayModesWithinWalk
      : sig.sakayModesWithinWalk ?? null;
  const peakMin =
    ov.peakCommuteMinutes !== undefined ? ov.peakCommuteMinutes : sig.peakCommuteMinutes;
  const offPeakMin =
    ov.offPeakCommuteMinutes !== undefined
      ? ov.offPeakCommuteMinutes
      : sig.offPeakCommuteMinutes;

  const s2HasOverride =
    ov.nearestTransitDistanceKm !== undefined ||
    ov.transitLinesWithin1km !== undefined ||
    ov.sakayRoutesWithinWalk !== undefined ||
    ov.sakayRoutesInBarangay !== undefined ||
    ov.sakayModesWithinWalk !== undefined ||
    ov.peakCommuteMinutes !== undefined ||
    ov.offPeakCommuteMinutes !== undefined;

  let tDist: number | null = null;
  if (transitDistKm !== null && transitDistKm >= 0) {
    const baseDist = clamp(100 - transitDistKm * 50, 0, 100);
    tDist = clamp(baseDist + (transitLines >= 2 ? 10 : 0), 0, 100);
  }

  let tRoutes: number | null = null;
  let routeCapturePct: number | null = null;
  if (routesWalk !== null && routesWalk >= 0 && routesBrgy !== null && routesBrgy >= 1) {
    const cov = computeSakayRouteCoverageScore(routesWalk, routesBrgy, modesWalk ?? 1);
    tRoutes = cov.score;
    routeCapturePct = Math.round(cov.captureRatio * 100);
  }

  let trafficTaxMultiplier: number | null = null;
  let tTraffic: number | null = null;
  if (peakMin !== null && offPeakMin !== null && offPeakMin > 0 && peakMin > 0) {
    trafficTaxMultiplier = peakMin / offPeakMin;
    tTraffic = clamp(100 - ((trafficTaxMultiplier - 1.0) / 2.0) * 100, 0, 100);
  }

  let s2Score: number | null = null;
  let s2Status: 'verified' | 'overridden' | 'missing' = s2HasOverride ? 'overridden' : 'verified';
  if (excluded.S2) {
    s2Score = null;
    s2Status = 'missing';
  } else {
    const subParts: Array<{ w: number; v: number }> = [];
    if (tDist !== null) subParts.push({ w: 0.3, v: tDist });
    if (tRoutes !== null) subParts.push({ w: 0.3, v: tRoutes });
    if (tTraffic !== null) subParts.push({ w: 0.4, v: tTraffic });
    if (subParts.length === 0) {
      s2Score = null;
      s2Status = 'missing';
    } else {
      const subW = subParts.reduce((acc, p) => acc + p.w, 0);
      s2Score = clamp(
        subParts.reduce((acc, p) => acc + (p.w / subW) * p.v, 0),
        0,
        100
      );
    }
  }

  // --- S3: Hazards, Resilience & Safety (Flood + Fault + Fire + Outages + 24/7 Night Activity) ---
  const floodRisk: FloodRiskTier =
    ov.floodRiskTier !== undefined && ov.floodRiskTier !== null
      ? ov.floodRiskTier
      : sig.floodRiskTier;
  const faultTier: FaultProximityTier =
    ov.faultProximityTier !== undefined && ov.faultProximityTier !== null
      ? ov.faultProximityTier
      : sig.faultProximityTier;
  const fireRisk: FireRiskTier =
    ov.fireRiskTier !== undefined && ov.fireRiskTier !== null
      ? ov.fireRiskTier
      : sig.fireRiskTier ?? 'unknown';
  const fireSprinklerVerified = Boolean(ov.fireSprinklerVerified);
  const narrowAlleyFireAccess = Boolean(ov.narrowAlleyFireAccess);
  const outages =
    ov.utilityOutageClusters !== undefined
      ? ov.utilityOutageClusters
      : sig.utilityOutageClusters;
  const open247Count =
    ov.open247Within500m !== undefined && ov.open247Within500m !== null
      ? ov.open247Within500m
      : sig.open247Within500m;

  const s3HasOverride =
    ov.floodRiskTier !== undefined ||
    ov.faultProximityTier !== undefined ||
    ov.fireRiskTier !== undefined ||
    ov.fireSprinklerVerified !== undefined ||
    ov.narrowAlleyFireAccess !== undefined ||
    ov.utilityOutageClusters !== undefined ||
    ov.open247Within500m !== undefined;

  let s3Score: number | null = null;
  let s3Status: 'verified' | 'overridden' | 'missing' = s3HasOverride ? 'overridden' : 'verified';
  const floodPenalty = floodRisk === 'high' ? 50 : floodRisk === 'medium' ? 25 : 0;
  const faultPenalty = faultTier === 'lt_200m' ? 30 : faultTier === '200m_to_1km' ? 15 : 0;
  const firePenalty = fireRisk === 'high' ? 25 : fireRisk === 'moderate' ? 10 : 0;
  // Sprinklers/clear fire exits mitigate up to 5 pts of barangay fire penalty (never awards bonus above 0 penalty)
  const fireSprinklerMitigation = fireSprinklerVerified ? Math.min(5, firePenalty) : 0;
  const narrowAlleyPenalty = narrowAlleyFireAccess ? 10 : 0;
  const outagePenalty = outages !== null ? Math.min(15, Math.max(0, outages) * 5) : 0;
  const nightBonus = open247Count >= 3 ? 10 : 0;

  if (
    excluded.S3 ||
    (floodRisk === 'unknown' &&
      faultTier === 'unknown' &&
      fireRisk === 'unknown' &&
      outages === null)
  ) {
    s3Score = null;
    s3Status = 'missing';
  } else {
    s3Score = clamp(
      100 -
        floodPenalty -
        faultPenalty -
        firePenalty +
        fireSprinklerMitigation -
        narrowAlleyPenalty -
        outagePenalty +
        nightBonus,
      0,
      100
    );
  }

  // --- S4: Amenities, Walkability & Daily Errands (100-pt rubric with 7 distinct anchors) ---
  const hasGrocery = ov.hasGrocery15Min ?? sig.hasGrocery15Min;
  const hasConvenience = ov.hasConvenience15Min ?? sig.hasConvenience15Min;
  const hasPharmacy = ov.hasPharmacy15Min ?? sig.hasPharmacy15Min;
  const hasHospital = ov.hasHospital2km ?? sig.hasHospital2km ?? false;
  const hasUrgentClinic = ov.hasUrgentClinic1km ?? sig.hasUrgentClinic1km ?? false;
  const hasWater =
    ov.hasWaterStation15Min ??
    sig.hasWaterStation15Min ??
    ov.hasLaundryWater15Min ??
    sig.hasLaundryWater15Min;
  const hasLaundry =
    ov.hasLaundry15Min ??
    sig.hasLaundry15Min ??
    ov.hasLaundryWater15Min ??
    sig.hasLaundryWater15Min;
  const hasGym = ov.hasGym1km ?? sig.hasGym1km ?? false;

  const affordability =
    ov.groceryAffordabilityTier !== undefined
      ? ov.groceryAffordabilityTier
      : sig.groceryAffordabilityTier;
  const deliveryHubs = ov.deliveryHubsWithin2km ?? sig.deliveryHubsWithin2km;
  const hasPark = ov.hasParkWithin1km ?? sig.hasParkWithin1km;
  const noiseDist =
    ov.distanceToHighwayOrMrtMeters !== undefined
      ? ov.distanceToHighwayOrMrtMeters
      : sig.distanceToHighwayOrMrtMeters;

  const s4HasOverride =
    ov.hasGrocery15Min !== undefined ||
    ov.hasPharmacy15Min !== undefined ||
    ov.hasConvenience15Min !== undefined ||
    ov.hasLaundryWater15Min !== undefined ||
    ov.hasWaterStation15Min !== undefined ||
    ov.hasLaundry15Min !== undefined ||
    ov.hasHospital2km !== undefined ||
    ov.hasUrgentClinic1km !== undefined ||
    ov.hasGym1km !== undefined ||
    ov.groceryAffordabilityTier !== undefined ||
    ov.deliveryHubsWithin2km !== undefined ||
    ov.hasParkWithin1km !== undefined ||
    ov.distanceToHighwayOrMrtMeters !== undefined;

  const medicalPts = hasHospital ? 10 : hasUrgentClinic ? 6 : 0;
  const anchorPts =
    (hasGrocery ? 18 : 0) +
    (hasConvenience ? 14 : 0) +
    (hasPharmacy ? 10 : 0) +
    medicalPts +
    (hasWater ? 6 : 0) +
    (hasLaundry ? 5 : 0) +
    (hasGym ? 5 : 0);
  const affordPts =
    affordability === 1 ? 14 : affordability === 2 ? 9 : affordability === 3 ? 4 : 9;
  const deliveryPts = deliveryHubs >= 10 ? 10 : deliveryHubs >= 5 ? 5 : 0;
  const isQuietFromHighway = noiseDist !== null && noiseDist > 200;
  const greenNoisePts =
    hasPark && (noiseDist === null || noiseDist > 200)
      ? 8
      : hasPark || isQuietFromHighway
        ? 4
        : 0;

  let s4Score: number | null = null;
  let s4Status: 'verified' | 'overridden' | 'missing' = s4HasOverride ? 'overridden' : 'verified';
  if (excluded.S4 || (sig.mapsWalkabilityUnavailable && !s4HasOverride)) {
    s4Score = null;
    s4Status = 'missing';
  } else {
    s4Score = clamp(anchorPts + affordPts + deliveryPts + greenNoisePts, 0, 100);
  }

  // --- S5: Building Sentiment (Google Reviews) ---
  const weightedRating =
    ov.recencyWeightedRating !== undefined
      ? ov.recencyWeightedRating
      : sig.recencyWeightedRating ?? sig.googleRating;
  const reviewCount =
    ov.reviewCount !== undefined && ov.reviewCount !== null ? ov.reviewCount : sig.reviewCount;
  const redFlagPct =
    ov.redFlagReviewPct !== undefined ? ov.redFlagReviewPct : sig.redFlagReviewPct;

  const s5HasOverride =
    ov.recencyWeightedRating !== undefined ||
    ov.reviewCount !== undefined ||
    ov.redFlagReviewPct !== undefined;

  let s5Score: number | null = null;
  let s5Status: 'verified' | 'overridden' | 'missing' = s5HasOverride ? 'overridden' : 'verified';
  let rBase: number | null = null;
  let kPenalty = 0;
  let bayesianApplied = false;

  if (excluded.S5 || weightedRating === null || reviewCount <= 0) {
    s5Score = null;
    s5Status = 'missing';
  } else {
    rBase = clamp(((weightedRating - 1) / 4) * 100, 0, 100);
    kPenalty = redFlagPct !== null ? Math.min(40, Math.max(0, redFlagPct) * 2) : 0;
    const rawS5 = clamp(rBase - kPenalty, 0, 100);
    if (reviewCount < 10) {
      bayesianApplied = true;
      s5Score = clamp((reviewCount * rawS5 + (10 - reviewCount) * 60) / 10, 0, 100);
    } else {
      s5Score = rawS5;
    }
  }

  // --- S6: Digital Connectivity (Minor Pillar — Fiber Redundancy + Indoor Mobile Signal) ---
  const fiberProviders =
    ov.fiberProviders !== undefined && ov.fiberProviders !== null
      ? ov.fiberProviders
      : sig.fiberProviders;
  const indoorSignalTier: IndoorSignalTier =
    ov.indoorSignalTier !== undefined && ov.indoorSignalTier !== null
      ? ov.indoorSignalTier
      : sig.indoorSignalTier ?? 'unknown';

  const s6HasOverride = ov.fiberProviders !== undefined || ov.indoorSignalTier !== undefined;

  let tIsp: number | null = null;
  if (sig.fiberChecked || ov.fiberProviders !== undefined) {
    const count = fiberProviders.length;
    tIsp = count >= 3 ? 100 : count === 2 ? 75 : count === 1 ? 40 : 0;
  }

  let tSignal: number | null = null;
  if (indoorSignalTier !== 'unknown') {
    tSignal = indoorSignalTier === 'strong' ? 100 : indoorSignalTier === 'moderate' ? 65 : 20;
  }

  let s6Score: number | null = null;
  let s6Status: 'verified' | 'overridden' | 'missing' = s6HasOverride ? 'overridden' : 'verified';
  if (excluded.S6) {
    s6Score = null;
    s6Status = 'missing';
  } else {
    const subParts: Array<{ w: number; v: number }> = [];
    if (tIsp !== null) subParts.push({ w: 0.7, v: tIsp });
    if (tSignal !== null) subParts.push({ w: 0.3, v: tSignal });
    if (subParts.length === 0) {
      s6Score = null;
      s6Status = 'missing';
    } else {
      const subW = subParts.reduce((acc, p) => acc + p.w, 0);
      s6Score = clamp(
        subParts.reduce((acc, p) => acc + (p.w / subW) * p.v, 0),
        0,
        100
      );
    }
  }

  // --- Dynamic Weight Re-Normalization ---
  const entries: Array<{
    key: PillarKey;
    title: string;
    shortTitle: string;
    score: number | null;
    baseWeight: number;
    status: 'verified' | 'overridden' | 'missing';
    formulaNote: string;
    details: Record<string, string | number | boolean | null>;
  }> = [
    {
      key: 'S1',
      title: 'Value for Money',
      shortTitle: 'Value',
      score: s1Score !== null ? Math.round(s1Score) : null,
      baseWeight: weights.w1,
      status: s1Status,
      formulaNote:
        s1Score !== null
          ? `₱${Math.round(pricePerSqm).toLocaleString()}/sqm vs ₱${Math.round(evaluation.areaMedianPricePerSqm).toLocaleString()}/sqm median (r = ${priceRatio.toFixed(2)})`
          : 'Rent or floor area missing — weight redistributed.',
      details: {
        pricePerSqm: Math.round(pricePerSqm),
        areaMedian: Math.round(evaluation.areaMedianPricePerSqm),
        ratio: Number(priceRatio.toFixed(2)),
      },
    },
    {
      key: 'S2',
      title: 'Accessibility & Mobility',
      shortTitle: 'Mobility',
      score: s2Score !== null ? Math.round(s2Score) : null,
      baseWeight: weights.w2,
      status: s2Status,
      formulaNote:
        s2Score !== null
          ? `Hub ${tDist !== null ? Math.round(tDist) : '—'} (30%) · Sakay Routes ${tRoutes !== null ? `${Math.round(tRoutes)} (${routesWalk}/${routesBrgy})` : '—'} (30%) · Traffic Tax ${tTraffic !== null ? Math.round(tTraffic) : '—'} (40%)`
          : 'Transit and commute metrics unavailable — weight redistributed.',
      details: {
        tDist: tDist !== null ? Math.round(tDist) : null,
        tRoutes: tRoutes !== null ? Math.round(tRoutes) : null,
        tTraffic: tTraffic !== null ? Math.round(tTraffic) : null,
        transitDistKm: transitDistKm !== null ? Number(transitDistKm.toFixed(2)) : null,
        transitLines,
        routesWalk,
        routesBrgy,
        routeCapturePct,
        modesWalk,
        trafficTaxK: trafficTaxMultiplier !== null ? Number(trafficTaxMultiplier.toFixed(2)) : null,
      },
    },
    {
      key: 'S3',
      title: 'Hazards, Resilience & Safety',
      shortTitle: 'Hazards',
      score: s3Score !== null ? Math.round(s3Score) : null,
      baseWeight: weights.w3,
      status: s3Status,
      formulaNote:
        s3Score !== null
          ? `100 - Flood (${floodPenalty}) - Fault (${faultPenalty}) - Fire (${firePenalty}${fireSprinklerMitigation > 0 ? ` +${fireSprinklerMitigation} sprinkler` : ''}${narrowAlleyPenalty > 0 ? ` -${narrowAlleyPenalty} narrow alley` : ''}) - Outages (${outagePenalty}) + Night (${nightBonus})`
          : 'Hazard profile unavailable — weight redistributed.',
      details: {
        floodRisk,
        floodPenalty,
        faultTier,
        faultPenalty,
        fireRisk,
        firePenalty,
        fireSprinklerVerified,
        fireSprinklerMitigation,
        narrowAlleyFireAccess,
        narrowAlleyPenalty,
        outageClusters: outages,
        outagePenalty,
        open247Count,
        nightBonus,
      },
    },
    {
      key: 'S4',
      title: 'Amenities, Walkability & Daily Errands',
      shortTitle: 'Amenities',
      score: s4Score !== null ? Math.round(s4Score) : null,
      baseWeight: weights.w4,
      status: s4Status,
      formulaNote:
        s4Score !== null
          ? `Anchors ${anchorPts}/68 · Affordability ${affordPts}/14 · Delivery ${deliveryPts}/10 · Park/Quiet ${greenNoisePts}/8`
          : 'Walkability data excluded — weight redistributed.',
      details: {
        anchorPts,
        affordPts,
        deliveryPts,
        greenNoisePts,
        deliveryHubs,
        hasGrocery,
        hasConvenience,
        hasPharmacy,
        hasHospital,
        hasUrgentClinic,
        hasWater,
        hasLaundry,
        hasGym,
      },
    },
    {
      key: 'S5',
      title: 'Building Sentiment (Reviews)',
      shortTitle: 'Sentiment',
      score: s5Score !== null ? Math.round(s5Score) : null,
      baseWeight: weights.w5,
      status: s5Status,
      formulaNote:
        s5Score !== null
          ? `Base ${rBase !== null ? Math.round(rBase) : '—'} - Red-Flag Penalty (${Math.round(kPenalty)})${bayesianApplied ? ' · Bayesian <10 safeguard' : ''}`
          : 'No Google reviews found — weight redistributed.',
      details: {
        weightedRating: weightedRating !== null ? Number(weightedRating.toFixed(2)) : null,
        reviewCount,
        rBase: rBase !== null ? Math.round(rBase) : null,
        kPenalty: Math.round(kPenalty),
        redFlagPct: redFlagPct !== null ? Math.round(redFlagPct) : null,
        bayesianApplied,
      },
    },
    {
      key: 'S6',
      title: 'Digital Connectivity',
      shortTitle: 'Connectivity',
      score: s6Score !== null ? Math.round(s6Score) : null,
      baseWeight: weights.w6,
      status: s6Status,
      formulaNote:
        s6Score !== null
          ? tSignal !== null
            ? `Fiber ${tIsp !== null ? `${Math.round(tIsp)} (${fiberProviders.length} ISP${fiberProviders.length === 1 ? '' : 's'})` : '—'} (70%) · Indoor Signal ${Math.round(tSignal)} (30%)`
            : `Fiber ${tIsp !== null ? `${Math.round(tIsp)} (${fiberProviders.length} confirmed ISP${fiberProviders.length === 1 ? '' : 's'})` : '—'} · Indoor signal unchecked`
          : 'Fiber ISP availability unchecked — weight redistributed.',
      details: {
        tIsp: tIsp !== null ? Math.round(tIsp) : null,
        tSignal: tSignal !== null ? Math.round(tSignal) : null,
        fiberCount: fiberProviders.length,
        indoorSignalTier,
      },
    },
  ];

  const available = entries.filter((e) => e.score !== null);
  const totalBaseWeightCovered = available.reduce((acc, e) => acc + e.baseWeight, 0);

  const pillarsMap = {} as ComputedScorecard['pillars'];
  let composite = 0;

  for (const e of entries) {
    const effectiveWeight =
      e.score !== null && totalBaseWeightCovered > 0 ? e.baseWeight / totalBaseWeightCovered : 0;
    const weightedContribution = e.score !== null ? e.score * effectiveWeight : 0;
    composite += weightedContribution;

    pillarsMap[e.key] = {
      key: e.key,
      title: e.title,
      shortTitle: e.shortTitle,
      score: e.score,
      baseWeight: e.baseWeight,
      effectiveWeight,
      weightedContribution,
      status: e.status,
      formulaNote: e.formulaNote,
      details: e.details,
    };
  }

  const finalScore = available.length > 0 ? Math.round(clamp(composite, 0, 100)) : 0;
  const confidence: ConfidenceLevel =
    available.length === 6 || (available.length >= 5 && totalBaseWeightCovered >= 0.82)
      ? 'High'
      : available.length >= 3
        ? 'Medium'
        : 'Low';

  return {
    livableIndex: finalScore,
    tier: available.length > 0 ? getScoreTier(finalScore) : 'No Data',
    confidence,
    availablePillarCount: available.length,
    totalPillarCount: 6,
    totalBaseWeightCovered,
    pricePerSqm: Math.round(pricePerSqm),
    priceRatio: Number(priceRatio.toFixed(2)),
    trafficTaxMultiplier:
      trafficTaxMultiplier !== null ? Number(trafficTaxMultiplier.toFixed(2)) : null,
    pillars: pillarsMap,
  };
}
