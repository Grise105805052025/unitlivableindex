import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLivableScorecard,
  getScoreTier,
  normalizeWeights,
  PERSONA_PRESETS,
  type RawEvaluationSignals,
  type RentalEvaluation,
} from '../src/lib/scoring';

function createBaseSignals(overrides: Partial<RawEvaluationSignals> = {}): RawEvaluationSignals {
  return {
    nearestTransitName: 'MRT-3 Boni Station',
    nearestTransitDistanceKm: 0.4,
    transitLinesWithin1km: 2,
    transitLineNames: ['MRT-3 Boni', 'EDSA Carousel'],
    peakCommuteMinutes: 30,
    offPeakCommuteMinutes: 20,
    chokepointSummary: 'Direct access to EDSA',
    fiberProviders: ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber'],
    fiberChecked: true,
    floodRiskTier: 'low',
    floodSummary: 'Low flood susceptibility',
    faultProximityTier: 'gt_1km',
    faultSummary: 'Over 1km from West Valley Fault',
    utilityOutageClusters: 0,
    utilitySummary: 'Stable power and water',
    open247Within500m: 4,
    constructionAdvisory: null,
    hazardCitations: [],
    hasGrocery15Min: true,
    hasPharmacy15Min: true,
    hasConvenience15Min: true,
    hasLaundryWater15Min: true,
    groceryAffordabilityTier: 1,
    deliveryHubsWithin2km: 12,
    hasParkWithin1km: true,
    distanceToHighwayOrMrtMeters: 350,
    nearestNoiseSource: 'EDSA',
    nearbyPlaces: [],
    googleRating: 4.4,
    recencyWeightedRating: 4.5,
    reviewCount: 45,
    redFlagReviewPct: 5,
    redFlagBreakdown: { elevator: 1 },
    greenFlagHighlights: ['Clean & well-maintained'],
    airbnbDensityWarning: false,
    riderFrictionWarning: false,
    sentimentSummary: 'Generally positive resident feedback.',
    sampleReviews: [],
    ...overrides,
  };
}

function createBaseEvaluation(overrides: Partial<RentalEvaluation> = {}): RentalEvaluation {
  return {
    id: 'test_eval_1',
    placeId: 'place_test_1',
    buildingName: 'Test Residences',
    address: 'EDSA, Mandaluyong',
    barangay: 'Highway Hills, Mandaluyong',
    lat: 14.5764,
    lng: 121.0507,
    monthlyRentPhp: 21000,
    floorAreaSqm: 30, // 700/sqm
    areaMedianPricePerSqm: 1000, // ratio = 0.70 -> S1 = 100
    targetCbdId: 'ortigas',
    notes: '',
    rawSignals: createBaseSignals(),
    overrides: {},
    ...overrides,
  };
}

describe('Five-Pillar Scoring Engine (src/lib/scoring.ts)', () => {
  it('verifies all persona presets sum cleanly to 1.00', () => {
    for (const preset of Object.values(PERSONA_PRESETS)) {
      const w = preset.weights;
      const sum = w.w1 + w.w2 + w.w3 + w.w4 + w.w5;
      assert.ok(Math.abs(sum - 1.0) < 0.001, `Preset ${preset.id} weights should sum to 1`);
    }
  });

  it('normalizes uneven custom weights proportionally and handles all-zero safely', () => {
    const norm = normalizeWeights({ w1: 50, w2: 50, w3: 0, w4: 0, w5: 0 });
    assert.equal(norm.w1, 0.5);
    assert.equal(norm.w2, 0.5);
    assert.equal(norm.w3, 0);

    const fallback = normalizeWeights({ w1: 0, w2: 0, w3: 0, w4: 0, w5: 0 });
    assert.deepEqual(fallback, PERSONA_PRESETS.balanced.weights);
  });

  it('computes S1 Value for Money boundaries (<=0.7 -> 100, 1.0 -> 50, >=1.3 -> 0)', () => {
    const great = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 21000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(great.pillars.S1.score, 100);
    assert.equal(great.pricePerSqm, 700);

    const atMedian = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 30000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(atMedian.pillars.S1.score, 50);

    const overpriced = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 42000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(overpriced.pillars.S1.score, 0);

    const invalidArea = computeLivableScorecard(
      createBaseEvaluation({ floorAreaSqm: 0 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(invalidArea.pillars.S1.score, null);
    assert.equal(invalidArea.pillars.S1.status, 'missing');
  });

  it('computes S2 Traffic Tax multiplier and transit + fiber sub-scores', () => {
    const card = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          nearestTransitDistanceKm: 0.2,
          transitLinesWithin1km: 2,
          peakCommuteMinutes: 60,
          offPeakCommuteMinutes: 20, // 3.0x traffic tax -> tTraffic = 0
          fiberProviders: ['PLDT Home Fibr'], // 1 ISP -> 40
          fiberChecked: true,
        }),
      }),
      PERSONA_PRESETS.commuter.weights
    );
    assert.equal(card.trafficTaxMultiplier, 3);
    assert.equal(card.pillars.S2.details.tTraffic, 0);
    assert.equal(card.pillars.S2.details.tDist, 100);
    assert.equal(card.pillars.S2.details.tIsp, 40);
    assert.equal(card.pillars.S2.score, 48); // 0.4*100 + 0.4*0 + 0.2*40
  });

  it('applies S3 hazard penalties and ocular field overrides immediately', () => {
    const highRisk = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          floodRiskTier: 'high', // -55
          faultProximityTier: 'lt_200m', // -35
          utilityOutageClusters: 2, // -10
          open247Within500m: 0, // +0
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(highRisk.pillars.S3.score, 0);

    const overridden = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          floodRiskTier: 'high',
          faultProximityTier: 'lt_200m',
          utilityOutageClusters: 2,
          open247Within500m: 4, // +10
        }),
        overrides: {
          floodRiskTier: 'low',
          faultProximityTier: 'gt_1km',
          utilityOutageClusters: 0,
        },
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(overridden.pillars.S3.score, 100);
    assert.equal(overridden.pillars.S3.status, 'overridden');
  });

  it('applies S4 15-min walkability anchors, affordability, delivery, and park/noise scoring', () => {
    const perfectS4 = computeLivableScorecard(
      createBaseEvaluation(),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(perfectS4.pillars.S4.score, 100);

    const noisyNoPark = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          hasGrocery15Min: true,
          hasPharmacy15Min: false,
          hasConvenience15Min: false,
          hasLaundryWater15Min: false,
          groceryAffordabilityTier: 3, // 5 pts
          deliveryHubsWithin2km: 2, // 0 pts
          hasParkWithin1km: true,
          distanceToHighwayOrMrtMeters: 50, // <=200m loses park/quiet 10 pts
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(noisyNoPark.pillars.S4.score, 20); // 15 + 5 + 0 + 0
  });

  it('applies S5 Bayesian <10 review safeguard and red-flag penalties', () => {
    const fewReviews = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          recencyWeightedRating: 5.0, // rBase = 100
          reviewCount: 2, // Bayesian: (2*100 + 8*60) / 10 = 68
          redFlagReviewPct: 0,
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(fewReviews.pillars.S5.score, 68);
    assert.equal(fewReviews.pillars.S5.details.bayesianApplied, true);

    const noReviews = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({ reviewCount: 0, recencyWeightedRating: null, googleRating: null }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(noReviews.pillars.S5.score, null);
    assert.equal(noReviews.pillars.S5.status, 'missing');
  });

  it('dynamically re-normalizes remaining weights when pillars are missing and sets confidence tiers', () => {
    const missingTwo = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          floodRiskTier: 'unknown',
          faultProximityTier: 'unknown',
          utilityOutageClusters: null,
          reviewCount: 0,
          recencyWeightedRating: null,
          googleRating: null,
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(missingTwo.availablePillarCount, 3);
    assert.equal(missingTwo.confidence, 'Medium');
    const effSum =
      missingTwo.pillars.S1.effectiveWeight +
      missingTwo.pillars.S2.effectiveWeight +
      missingTwo.pillars.S3.effectiveWeight +
      missingTwo.pillars.S4.effectiveWeight +
      missingTwo.pillars.S5.effectiveWeight;
    assert.ok(Math.abs(effSum - 1.0) < 0.0001);
    assert.equal(missingTwo.pillars.S3.effectiveWeight, 0);
    assert.equal(missingTwo.pillars.S5.effectiveWeight, 0);
  });

  it('maps score thresholds to correct ScoreTier labels', () => {
    assert.equal(getScoreTier(85), 'Strong');
    assert.equal(getScoreTier(65), 'Fair');
    assert.equal(getScoreTier(45), 'Caution');
    assert.equal(getScoreTier(25), 'High Risk');
    assert.equal(getScoreTier(null), 'No Data');
  });
});
