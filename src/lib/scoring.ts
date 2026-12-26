export type PersonaId = 'balanced' | 'wfh' | 'commuter' | 'budget' | 'custom';

export type CbdId =
  | 'bgc'
  | 'ayala'
  | 'ortigas'
  | 'eastwood'
  | 'qc_vertis'
  | 'alabang'
  | 'bay_area';

export interface PillarWeights {
  w1: number; // Value for Money
  w2: number; // Accessibility, Traffic & Connectivity
  w3: number; // Hazards, Resilience & Safety
  w4: number; // Amenities, Walkability & Daily Errands
  w5: number; // Building Sentiment (Google Reviews)
}

export const PERSONA_PRESETS: Record<
  Exclude<PersonaId, 'custom'>,
  { id: Exclude<PersonaId, 'custom'>; label: string; shortLabel: string; description: string; weights: PillarWeights }
> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced Default',
    shortLabel: 'Balanced',
    description: 'Even trade-off across rent value, commute, hazards, daily errands, and building health.',
    weights: { w1: 0.25, w2: 0.25, w3: 0.20, w4: 0.15, w5: 0.15 },
  },
  wfh: {
    id: 'wfh',
    label: 'WFH / Remote',
    shortLabel: 'WFH',
    description: 'Prioritizes quiet building sentiment, fiber redundancy, and 15-min walkability.',
    weights: { w1: 0.20, w2: 0.15, w3: 0.15, w4: 0.25, w5: 0.25 },
  },
  commuter: {
    id: 'commuter',
    label: 'Daily Commuter',
    shortLabel: 'Commuter',
    description: 'Heavily weights transit proximity, redundancy, and peak rush-hour Traffic Tax.',
    weights: { w1: 0.20, w2: 0.40, w3: 0.15, w4: 0.15, w5: 0.10 },
  },
  budget: {
    id: 'budget',
    label: 'Budget / Value',
    shortLabel: 'Budget',
    description: 'Maximizes PHP/sqm rent value and budget-friendly daily grocery access.',
    weights: { w1: 0.40, w2: 0.15, w3: 0.15, w4: 0.20, w5: 0.10 },
  },
};

export interface Citation {
  title: string;
  url: string;
}

export type FloodRiskTier = 'low' | 'medium' | 'high' | 'unknown';
export type FaultProximityTier = 'gt_1km' | '200m_to_1km' | 'lt_200m' | 'unknown';
export type AffordabilityTier = 1 | 2 | 3 | null;

export interface NearbyPlaceItem {
  id: string;
  name: string;
  category: 'grocery' | 'pharmacy' | 'convenience' | 'laundry' | 'transit' | 'park' | 'delivery' | 'open247' | 'noise';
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
  // S2: Connectivity & Mobility
  nearestTransitName: string | null;
  nearestTransitDistanceKm: number | null;
  transitLinesWithin1km: number;
  transitLineNames: string[];
  peakCommuteMinutes: number | null;
  offPeakCommuteMinutes: number | null;
  chokepointSummary: string | null;
  fiberProviders: string[];
  fiberChecked: boolean;

  // S3: Hazards, Resilience & Safety
  floodRiskTier: FloodRiskTier;
  floodSummary: string | null;
  faultProximityTier: FaultProximityTier;
  faultSummary: string | null;
  utilityOutageClusters: number | null;
  utilitySummary: string | null;
  open247Within500m: number;
  constructionAdvisory: string | null;
  hazardCitations: Citation[];

  // S4: Amenities & Daily Errands
  hasGrocery15Min: boolean;
  hasPharmacy15Min: boolean;
  hasConvenience15Min: boolean;
  hasLaundryWater15Min: boolean;
  groceryAffordabilityTier: AffordabilityTier;
  deliveryHubsWithin2km: number;
  hasParkWithin1km: boolean;
  distanceToHighwayOrMrtMeters: number | null;
  nearestNoiseSource: string | null;
  nearbyPlaces: NearbyPlaceItem[];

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
  excludePillars?: Partial<Record<'S1' | 'S2' | 'S3' | 'S4' | 'S5', boolean>>;
  // Granular field-visit overrides
  nearestTransitDistanceKm?: number | null;
  transitLinesWithin1km?: number | null;
  peakCommuteMinutes?: number | null;
  offPeakCommuteMinutes?: number | null;
  fiberProviders?: string[] | null;
  floodRiskTier?: FloodRiskTier | null;
  faultProximityTier?: FaultProximityTier | null;
  utilityOutageClusters?: number | null;
  open247Within500m?: number | null;
  hasGrocery15Min?: boolean | null;
  hasPharmacy15Min?: boolean | null;
  hasConvenience15Min?: boolean | null;
  hasLaundryWater15Min?: boolean | null;
  groceryAffordabilityTier?: AffordabilityTier;
  deliveryHubsWithin2km?: number | null;
  hasParkWithin1km?: boolean | null;
  distanceToHighwayOrMrtMeters?: number | null;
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

export type ScoreTier = 'Strong' | 'Fair' | 'Caution' | 'High Risk' | 'No Data';
export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface PillarScoreResult {
  key: 'S1' | 'S2' | 'S3' | 'S4' | 'S5';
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
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getScoreTier(score: number | null): ScoreTier {
  if (score === null || Number.isNaN(score)) return 'No Data';
  if (score >= 80) return 'Strong';
  if (score >= 60) return 'Fair';
  if (score >= 40) return 'Caution';
  return 'High Risk';
}

export function normalizeWeights(weights: PillarWeights): PillarWeights {
  const sum = weights.w1 + weights.w2 + weights.w3 + weights.w4 + weights.w5;
  if (sum <= 0) return PERSONA_PRESETS.balanced.weights;
  return {
    w1: Number((weights.w1 / sum).toFixed(4)),
    w2: Number((weights.w2 / sum).toFixed(4)),
    w3: Number((weights.w3 / sum).toFixed(4)),
    w4: Number((weights.w4 / sum).toFixed(4)),
    w5: Number((weights.w5 / sum).toFixed(4)),
  };
}

export function computeLivableScorecard(
  evaluation: RentalEvaluation,
  rawWeights: PillarWeights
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
  } else if (priceRatio <= 0.7) {
    s1Score = 100;
  } else if (priceRatio >= 1.3) {
    s1Score = 0;
  } else {
    s1Score = clamp(100 - ((priceRatio - 0.7) / 0.6) * 100, 0, 100);
  }

  // --- S2: Accessibility, Traffic & Connectivity ---
  const transitDistKm =
    ov.nearestTransitDistanceKm !== undefined
      ? ov.nearestTransitDistanceKm
      : sig.nearestTransitDistanceKm;
  const transitLines =
    ov.transitLinesWithin1km !== undefined && ov.transitLinesWithin1km !== null
      ? ov.transitLinesWithin1km
      : sig.transitLinesWithin1km;
  const peakMin =
    ov.peakCommuteMinutes !== undefined ? ov.peakCommuteMinutes : sig.peakCommuteMinutes;
  const offPeakMin =
    ov.offPeakCommuteMinutes !== undefined
      ? ov.offPeakCommuteMinutes
      : sig.offPeakCommuteMinutes;
  const fiberProviders =
    ov.fiberProviders !== undefined && ov.fiberProviders !== null
      ? ov.fiberProviders
      : sig.fiberProviders;

  const s2HasOverride =
    ov.nearestTransitDistanceKm !== undefined ||
    ov.transitLinesWithin1km !== undefined ||
    ov.peakCommuteMinutes !== undefined ||
    ov.offPeakCommuteMinutes !== undefined ||
    ov.fiberProviders !== undefined;

  let tDist: number | null = null;
  if (transitDistKm !== null && transitDistKm >= 0) {
    const baseDist = clamp(100 - transitDistKm * 50, 0, 100);
    tDist = clamp(baseDist + (transitLines >= 2 ? 10 : 0), 0, 100);
  }

  let trafficTaxMultiplier: number | null = null;
  let tTraffic: number | null = null;
  if (peakMin !== null && offPeakMin !== null && offPeakMin > 0 && peakMin > 0) {
    trafficTaxMultiplier = peakMin / offPeakMin;
    tTraffic = clamp(100 - ((trafficTaxMultiplier - 1.0) / 2.0) * 100, 0, 100);
  }

  let tIsp: number | null = null;
  if (sig.fiberChecked || ov.fiberProviders !== undefined) {
    const count = fiberProviders.length;
    tIsp = count >= 3 ? 100 : count === 2 ? 75 : count === 1 ? 40 : 0;
  }

  let s2Score: number | null = null;
  let s2Status: 'verified' | 'overridden' | 'missing' = s2HasOverride ? 'overridden' : 'verified';
  if (excluded.S2) {
    s2Score = null;
    s2Status = 'missing';
  } else {
    const subParts: Array<{ w: number; v: number }> = [];
    if (tDist !== null) subParts.push({ w: 0.4, v: tDist });
    if (tTraffic !== null) subParts.push({ w: 0.4, v: tTraffic });
    if (tIsp !== null) subParts.push({ w: 0.2, v: tIsp });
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

  // --- S3: Hazards, Resilience & Safety ---
  const floodRisk: FloodRiskTier =
    ov.floodRiskTier !== undefined && ov.floodRiskTier !== null
      ? ov.floodRiskTier
      : sig.floodRiskTier;
  const faultTier: FaultProximityTier =
    ov.faultProximityTier !== undefined && ov.faultProximityTier !== null
      ? ov.faultProximityTier
      : sig.faultProximityTier;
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
    ov.utilityOutageClusters !== undefined ||
    ov.open247Within500m !== undefined;

  let s3Score: number | null = null;
  let s3Status: 'verified' | 'overridden' | 'missing' = s3HasOverride ? 'overridden' : 'verified';
  const floodPenalty = floodRisk === 'high' ? 55 : floodRisk === 'medium' ? 25 : 0;
  const faultPenalty = faultTier === 'lt_200m' ? 35 : faultTier === '200m_to_1km' ? 15 : 0;
  const outagePenalty = outages !== null ? Math.min(20, Math.max(0, outages) * 5) : 0;
  const nightBonus = open247Count >= 3 ? 10 : 0;

  if (
    excluded.S3 ||
    (floodRisk === 'unknown' && faultTier === 'unknown' && outages === null)
  ) {
    s3Score = null;
    s3Status = 'missing';
  } else {
    s3Score = clamp(100 - floodPenalty - faultPenalty - outagePenalty + nightBonus, 0, 100);
  }

  // --- S4: Amenities, Walkability & Daily Errands ---
  const hasGrocery = ov.hasGrocery15Min ?? sig.hasGrocery15Min;
  const hasPharmacy = ov.hasPharmacy15Min ?? sig.hasPharmacy15Min;
  const hasConvenience = ov.hasConvenience15Min ?? sig.hasConvenience15Min;
  const hasLaundry = ov.hasLaundryWater15Min ?? sig.hasLaundryWater15Min;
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
    ov.groceryAffordabilityTier !== undefined ||
    ov.deliveryHubsWithin2km !== undefined ||
    ov.hasParkWithin1km !== undefined ||
    ov.distanceToHighwayOrMrtMeters !== undefined;

  const anchorPts =
    (hasGrocery ? 15 : 0) +
    (hasPharmacy ? 15 : 0) +
    (hasConvenience ? 15 : 0) +
    (hasLaundry ? 15 : 0);
  const affordPts =
    affordability === 1 ? 20 : affordability === 2 ? 12 : affordability === 3 ? 5 : 12;
  const deliveryPts = deliveryHubs >= 10 ? 10 : deliveryHubs >= 5 ? 5 : 0;
  const greenNoisePts = hasPark && (noiseDist === null || noiseDist > 200) ? 10 : 0;

  let s4Score: number | null = null;
  let s4Status: 'verified' | 'overridden' | 'missing' = s4HasOverride ? 'overridden' : 'verified';
  if (excluded.S4) {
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

  // --- Dynamic Weight Re-Normalization ---
  const entries: Array<{
    key: 'S1' | 'S2' | 'S3' | 'S4' | 'S5';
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
          ? `PHP ${Math.round(pricePerSqm).toLocaleString()}/sqm vs PHP ${Math.round(evaluation.areaMedianPricePerSqm).toLocaleString()}/sqm median (r = ${priceRatio.toFixed(2)})`
          : 'Rent or floor area missing — weight redistributed.',
      details: {
        pricePerSqm: Math.round(pricePerSqm),
        areaMedian: Math.round(evaluation.areaMedianPricePerSqm),
        ratio: Number(priceRatio.toFixed(2)),
      },
    },
    {
      key: 'S2',
      title: 'Accessibility, Traffic & Connectivity',
      shortTitle: 'Mobility',
      score: s2Score !== null ? Math.round(s2Score) : null,
      baseWeight: weights.w2,
      status: s2Status,
      formulaNote:
        s2Score !== null
          ? `Transit ${tDist !== null ? Math.round(tDist) : '—'} (40%) · Traffic Tax ${tTraffic !== null ? Math.round(tTraffic) : '—'} (40%) · Fiber ${tIsp !== null ? Math.round(tIsp) : '—'} (20%)`
          : 'Transit and commute metrics unavailable — weight redistributed.',
      details: {
        tDist: tDist !== null ? Math.round(tDist) : null,
        tTraffic: tTraffic !== null ? Math.round(tTraffic) : null,
        tIsp: tIsp !== null ? Math.round(tIsp) : null,
        transitDistKm: transitDistKm !== null ? Number(transitDistKm.toFixed(2)) : null,
        transitLines,
        trafficTaxK: trafficTaxMultiplier !== null ? Number(trafficTaxMultiplier.toFixed(2)) : null,
        fiberCount: fiberProviders.length,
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
          ? `100 - Flood (${floodPenalty}) - Fault (${faultPenalty}) - Outages (${outagePenalty}) + Night Activity (${nightBonus})`
          : 'Hazard profile unavailable — weight redistributed.',
      details: {
        floodRisk,
        floodPenalty,
        faultTier,
        faultPenalty,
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
          ? `Anchors ${anchorPts}/60 · Affordability ${affordPts}/20 · Delivery ${deliveryPts}/10 · Park/Noise ${greenNoisePts}/10`
          : 'Walkability data excluded — weight redistributed.',
      details: {
        anchorPts,
        affordPts,
        deliveryPts,
        greenNoisePts,
        deliveryHubs,
        hasGrocery,
        hasPharmacy,
        hasConvenience,
        hasLaundry,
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
    available.length === 5 || (available.length === 4 && totalBaseWeightCovered >= 0.82)
      ? 'High'
      : available.length >= 3
        ? 'Medium'
        : 'Low';

  return {
    livableIndex: finalScore,
    tier: available.length > 0 ? getScoreTier(finalScore) : 'No Data',
    confidence,
    availablePillarCount: available.length,
    totalBaseWeightCovered,
    pricePerSqm: Math.round(pricePerSqm),
    priceRatio: Number(priceRatio.toFixed(2)),
    trafficTaxMultiplier:
      trafficTaxMultiplier !== null ? Number(trafficTaxMultiplier.toFixed(2)) : null,
    pillars: pillarsMap,
  };
}
