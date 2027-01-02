import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLivableScorecard,
  computeSakayRouteCoverageScore,
  getScoreTier,
  getTrafficTaxDotClass,
  normalizeWeights,
  PERSONA_PRESETS,
  type RawEvaluationSignals,
  type RentalEvaluation,
} from '../src/lib/scoring';
import { METRO_MANILA_BENCHMARKS } from '../src/lib/benchmarks';

function createBaseSignals(overrides: Partial<RawEvaluationSignals> = {}): RawEvaluationSignals {
  return {
    nearestTransitName: 'MRT-3 Boni Station',
    nearestTransitDistanceKm: 0.4,
    transitLinesWithin1km: 2,
    transitLineNames: ['MRT-3 Boni', 'EDSA Carousel'],
    sakayRoutesWithinWalk: 12,
    sakayRoutesInBarangay: 16,
    sakayModesWithinWalk: 3,
    sakayRouteNames: ['MRT-3', 'EDSA Busway', 'Boni-Stop&Shop Jeep'],
    peakCommuteMinutes: 30,
    offPeakCommuteMinutes: 20,
    chokepointSummary: 'Direct access to EDSA',
    fiberProviders: ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber'],
    fiberChecked: true,
    indoorSignalTier: 'strong',
    floodRiskTier: 'low',
    floodSummary: 'Low flood susceptibility',
    faultProximityTier: 'gt_1km',
    faultSummary: 'Over 1km from West Valley Fault',
    fireRiskTier: 'low',
    fireSummary: 'No confirmed 2nd-alarm+ fires in 36m',
    fireIncidentCount36m: 0,
    utilityOutageClusters: 0,
    utilitySummary: 'Stable power and water',
    open247Within500m: 4,
    constructionAdvisory: null,
    hazardCitations: [],
    hasGrocery15Min: true,
    hasPharmacy15Min: true,
    hasConvenience15Min: true,
    hasLaundryWater15Min: true,
    hasWaterStation15Min: true,
    hasLaundry15Min: true,
    hasHospital2km: true,
    hasUrgentClinic1km: true,
    hasGym1km: true,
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

describe('Six-Pillar Scoring Engine (src/lib/scoring.ts)', () => {
  it('verifies all persona presets sum cleanly to 1.00 across six pillars', () => {
    for (const preset of Object.values(PERSONA_PRESETS)) {
      const w = preset.weights;
      const sum = w.w1 + w.w2 + w.w3 + w.w4 + w.w5 + w.w6;
      assert.ok(Math.abs(sum - 1.0) < 0.001, `Preset ${preset.id} weights should sum to 1`);
    }
  });

  it('normalizes uneven custom weights proportionally, migrates legacy 5-weight payloads, and handles all-zero safely', () => {
    const norm = normalizeWeights({ w1: 50, w2: 50, w3: 0, w4: 0, w5: 0, w6: 0 });
    assert.equal(norm.w1, 0.5);
    assert.equal(norm.w2, 0.5);
    assert.equal(norm.w3, 0);
    assert.equal(norm.w6, 0);

    // Legacy 5-weight payload without w6 automatically receives a ~5% share before re-normalization
    const migrated = normalizeWeights({ w1: 0.25, w2: 0.25, w3: 0.2, w4: 0.15, w5: 0.15 });
    const migratedSum =
      migrated.w1 + migrated.w2 + migrated.w3 + migrated.w4 + migrated.w5 + migrated.w6;
    assert.ok(migrated.w6 > 0.04 && migrated.w6 < 0.06);
    assert.ok(Math.abs(migratedSum - 1.0) < 0.001);

    const fallback = normalizeWeights({ w1: 0, w2: 0, w3: 0, w4: 0, w5: 0, w6: 0 });
    assert.deepEqual(fallback, PERSONA_PRESETS.balanced.weights);
  });

  it('computes S1 Value for Money using asymptotic log-ratio curve anchored at 75 for exact median', () => {
    const steal = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 15000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(steal.pillars.S1.score, 97); // 0.50x -> 96.875 -> 97

    const great = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 21000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(great.pillars.S1.score, 91); // 0.70x -> 91.425 -> 91
    assert.equal(great.pricePerSqm, 700);
    assert.ok((steal.pillars.S1.score ?? 0) > (great.pillars.S1.score ?? 0));

    const atMedian = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 30000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(atMedian.pillars.S1.score, 75); // 1.00x -> 75

    const overpriced = computeLivableScorecard(
      createBaseEvaluation({ monthlyRentPhp: 42000, floorAreaSqm: 30, areaMedianPricePerSqm: 1000 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(overpriced.pillars.S1.score, 27); // 1.40x -> 75 / 1.4^3 = 27.3 -> 27

    const invalidArea = computeLivableScorecard(
      createBaseEvaluation({ floorAreaSqm: 0 }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(invalidArea.pillars.S1.score, null);
    assert.equal(invalidArea.pillars.S1.status, 'missing');
  });

  it('scores Sakay.ph route coverage so higher absolute route counts beat tiny-barangay 100% ratios and awards multi-modal bonus', () => {
    const quietBrgy = computeSakayRouteCoverageScore(2, 2, 1);
    const majorCorridor = computeSakayRouteCoverageScore(10, 20, 1);
    const multiModalCorridor = computeSakayRouteCoverageScore(10, 20, 3);

    assert.ok(
      majorCorridor.score > quietBrgy.score,
      `Expected 10/20 corridor (${majorCorridor.score.toFixed(1)}) to outscore 2/2 quiet barangay (${quietBrgy.score.toFixed(1)})`
    );
    assert.equal(multiModalCorridor.modeBonus, 5);
    assert.equal(quietBrgy.modeBonus, 0);
    assert.ok(multiModalCorridor.score > majorCorridor.score);
  });

  it('computes S2 pure physical mobility (tDist 30% + tRoutes 30% + tTraffic 40%) independent of Fiber ISP', () => {
    const card = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          nearestTransitDistanceKm: 0.2,
          transitLinesWithin1km: 2, // tDist = 100
          sakayRoutesWithinWalk: 15,
          sakayRoutesInBarangay: 15,
          sakayModesWithinWalk: 2, // tRoutes = 100
          peakCommuteMinutes: 60,
          offPeakCommuteMinutes: 20, // 3.0x traffic tax -> tTraffic = 0
          fiberProviders: [], // Should only affect S6, NOT S2
          fiberChecked: true,
        }),
      }),
      PERSONA_PRESETS.commuter.weights
    );
    assert.equal(card.trafficTaxMultiplier, 3);
    assert.equal(card.pillars.S2.details.tDist, 100);
    assert.equal(card.pillars.S2.details.tRoutes, 100);
    assert.equal(card.pillars.S2.details.tTraffic, 0);
    assert.equal(card.pillars.S2.score, 60); // 0.30*100 + 0.30*100 + 0.40*0
  });

  it('applies S3 flood, fault, fire risk penalties, capped sprinkler mitigation, narrow-alley deduction, and ocular overrides', () => {
    const highRisk = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          floodRiskTier: 'high', // -50
          faultProximityTier: 'lt_200m', // -30
          fireRiskTier: 'high', // -25
          utilityOutageClusters: 2, // -10
          open247Within500m: 0, // +0
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(highRisk.pillars.S3.score, 0);

    // Sprinkler mitigation restores up to +5 pts of incurred barangay fire penalty
    const moderateFireWithSprinklers = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          fireRiskTier: 'moderate', // -10
          open247Within500m: 0,
        }),
        overrides: {
          fireSprinklerVerified: true, // +5 mitigation
        },
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(moderateFireWithSprinklers.pillars.S3.details.fireSprinklerMitigation, 5);
    assert.equal(moderateFireWithSprinklers.pillars.S3.score, 95);

    // Sprinklers never award bonus points above 0 penalty when fire risk is already low
    const lowFireWithSprinklers = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          fireRiskTier: 'low', // 0
          floodRiskTier: 'medium', // -25
          open247Within500m: 0,
        }),
        overrides: {
          fireSprinklerVerified: true, // 0 mitigation because firePenalty is 0
        },
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(lowFireWithSprinklers.pillars.S3.details.fireSprinklerMitigation, 0);
    assert.equal(lowFireWithSprinklers.pillars.S3.score, 75);

    // Narrow alley deducts 10 pts
    const narrowAlley = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({ open247Within500m: 0 }),
        overrides: { narrowAlleyFireAccess: true },
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(narrowAlley.pillars.S3.score, 90);
    assert.equal(narrowAlley.pillars.S3.status, 'overridden');
  });

  it('applies S4 7-anchor 100-pt rubric with grocery priority, separated water/laundry, hospital/clinic fallback, gym, and partial park/noise credit', () => {
    const perfectS4 = computeLivableScorecard(
      createBaseEvaluation(),
      PERSONA_PRESETS.balanced.weights
    );
    // 18+14+10+10+6+5+5 (68) + 14 + 10 + 8 = 100
    assert.equal(perfectS4.pillars.S4.score, 100);

    // Hospital missing, Urgent Clinic present -> +6 instead of +10
    const clinicFallback = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          hasHospital2km: false,
          hasUrgentClinic1km: true,
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(clinicFallback.pillars.S4.score, 96);

    // Grocery only (+18), Tier 3 (+4), <5 delivery (0), park present but noisy <=200m (+4 partial credit)
    const noisyWithPark = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          hasGrocery15Min: true,
          hasConvenience15Min: false,
          hasPharmacy15Min: false,
          hasHospital2km: false,
          hasUrgentClinic1km: false,
          hasWaterStation15Min: false,
          hasLaundry15Min: false,
          hasLaundryWater15Min: false,
          hasGym1km: false,
          groceryAffordabilityTier: 3, // 4 pts
          deliveryHubsWithin2km: 2, // 0 pts
          hasParkWithin1km: true,
          distanceToHighwayOrMrtMeters: 50, // noisy <=200m -> park alone gets +4 partial credit
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(noisyWithPark.pillars.S4.score, 26); // 18 + 4 + 0 + 4

    // Neither park nor quiet -> 0 green/noise pts
    const noisyNoPark = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          hasGrocery15Min: true,
          hasConvenience15Min: false,
          hasPharmacy15Min: false,
          hasHospital2km: false,
          hasUrgentClinic1km: false,
          hasWaterStation15Min: false,
          hasLaundry15Min: false,
          hasLaundryWater15Min: false,
          hasGym1km: false,
          groceryAffordabilityTier: 3, // 4 pts
          deliveryHubsWithin2km: 2, // 0 pts
          hasParkWithin1km: false,
          distanceToHighwayOrMrtMeters: 50,
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(noisyNoPark.pillars.S4.score, 22); // 18 + 4 + 0 + 0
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

  it('computes S6 Digital Connectivity with fiber-only fallback, blended 70/30 indoor signal, and missing state', () => {
    // Fiber-only when indoor signal is unknown -> 100% Fiber score
    const fiberOnly = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          fiberProviders: ['PLDT Home Fibr', 'Converge ICT'], // 2 ISPs -> 75
          fiberChecked: true,
          indoorSignalTier: 'unknown',
        }),
      }),
      PERSONA_PRESETS.wfh.weights
    );
    assert.equal(fiberOnly.pillars.S6.score, 75);
    assert.equal(fiberOnly.pillars.S6.details.tSignal, null);

    // Blended 70% Fiber (100) + 30% weak indoor signal (20) = 76
    const blended = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          fiberProviders: ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber'], // 100
          fiberChecked: true,
          indoorSignalTier: 'weak', // 20
        }),
      }),
      PERSONA_PRESETS.wfh.weights
    );
    assert.equal(blended.pillars.S6.score, 76);

    // Missing when unchecked and signal unknown
    const unchecked = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          fiberProviders: [],
          fiberChecked: false,
          indoorSignalTier: 'unknown',
        }),
      }),
      PERSONA_PRESETS.wfh.weights
    );
    assert.equal(unchecked.pillars.S6.score, null);
    assert.equal(unchecked.pillars.S6.status, 'missing');
  });

  it('dynamically re-normalizes remaining weights across 6 pillars and sets confidence tiers accurately', () => {
    const missingTwo = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          floodRiskTier: 'unknown',
          faultProximityTier: 'unknown',
          fireRiskTier: 'unknown',
          utilityOutageClusters: null,
          reviewCount: 0,
          recencyWeightedRating: null,
          googleRating: null,
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(missingTwo.availablePillarCount, 4);
    assert.equal(missingTwo.totalPillarCount, 6);
    assert.equal(missingTwo.confidence, 'Medium');
    const effSum =
      missingTwo.pillars.S1.effectiveWeight +
      missingTwo.pillars.S2.effectiveWeight +
      missingTwo.pillars.S3.effectiveWeight +
      missingTwo.pillars.S4.effectiveWeight +
      missingTwo.pillars.S5.effectiveWeight +
      missingTwo.pillars.S6.effectiveWeight;
    assert.ok(Math.abs(effSum - 1.0) < 0.0001);
    assert.equal(missingTwo.pillars.S3.effectiveWeight, 0);
    assert.equal(missingTwo.pillars.S5.effectiveWeight, 0);

    // Missing only minor S6 (5% weight) leaves 5/6 pillars covering 95% >= 82% -> High confidence
    const missingMinorS6 = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          fiberProviders: [],
          fiberChecked: false,
          indoorSignalTier: 'unknown',
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(missingMinorS6.availablePillarCount, 5);
    assert.equal(missingMinorS6.confidence, 'High');
  });

  it('maps score thresholds to unified 4-tier ScoreTier labels (Strong/Good/Fair/Weak)', () => {
    assert.equal(getScoreTier(85), 'Strong');
    assert.equal(getScoreTier(80), 'Strong');
    assert.equal(getScoreTier(79), 'Good');
    assert.equal(getScoreTier(65), 'Good');
    assert.equal(getScoreTier(64), 'Fair');
    assert.equal(getScoreTier(50), 'Fair');
    assert.equal(getScoreTier(49), 'Weak');
    assert.equal(getScoreTier(25), 'Weak');
    assert.equal(getScoreTier(null), 'No Data');
  });

  it('uses unified Traffic Tax dot thresholds and exposes S4 details.hasWater consistently', () => {
    assert.equal(getTrafficTaxDotClass(null), 'bg-slate-300');
    assert.equal(getTrafficTaxDotClass(1.25), 'bg-emerald-500');
    assert.equal(getTrafficTaxDotClass(1.65), 'bg-amber-500');
    assert.equal(getTrafficTaxDotClass(1.95), 'bg-rose-500');

    const card = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({ hasWaterStation15Min: true }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(card.pillars.S4.details.hasWater, true);
  });

  it('keeps sample benchmarks free of pre-filled personal notes while retaining benchmarkSummary', () => {
    assert.ok(METRO_MANILA_BENCHMARKS.length >= 3);
    for (const bm of METRO_MANILA_BENCHMARKS) {
      assert.equal(bm.notes, '', `Benchmark ${bm.id} should not pre-fill editable notes`);
      assert.ok(
        bm.benchmarkSummary && bm.benchmarkSummary.trim().length > 10,
        `Benchmark ${bm.id} should include a read-only benchmarkSummary`
      );
    }
  });

  it('marks S4 missing during zero-quota fallback (mapsWalkabilityUnavailable) until user adds ocular overrides', () => {
    const fallbackCard = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          mapsWalkabilityUnavailable: true,
          hasGrocery15Min: false,
          hasConvenience15Min: false,
          hasPharmacy15Min: false,
          reviewCount: 0,
          recencyWeightedRating: null,
          googleRating: null,
        }),
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(fallbackCard.pillars.S4.score, null);
    assert.equal(fallbackCard.pillars.S4.status, 'missing');
    assert.equal(fallbackCard.pillars.S5.score, null);
    assert.equal(fallbackCard.availablePillarCount, 4);

    // Adding an ocular walkability check immediately activates S4 as Field-verified (overridden)
    const ocularRecovered = computeLivableScorecard(
      createBaseEvaluation({
        rawSignals: createBaseSignals({
          mapsWalkabilityUnavailable: true,
          hasGrocery15Min: false,
          hasConvenience15Min: false,
          hasPharmacy15Min: false,
          reviewCount: 0,
          recencyWeightedRating: null,
          googleRating: null,
        }),
        overrides: {
          hasGrocery15Min: true,
          hasConvenience15Min: true,
        },
      }),
      PERSONA_PRESETS.balanced.weights
    );
    assert.equal(ocularRecovered.pillars.S4.status, 'overridden');
    assert.ok(typeof ocularRecovered.pillars.S4.score === 'number' && ocularRecovered.pillars.S4.score > 0);
    assert.equal(ocularRecovered.availablePillarCount, 5);
  });
});
