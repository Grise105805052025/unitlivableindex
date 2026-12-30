import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { METRO_MANILA_BENCHMARKS } from '../src/lib/benchmarks';
import {
  computeLivableScorecard,
  PERSONA_PRESETS,
  type RentalEvaluation,
} from '../src/lib/scoring';
import {
  buildComparisonShareFilename,
  buildSingleUnitShareFilename,
  countWalkAnchors,
  formatComparisonShareText,
  formatSingleUnitShareText,
  slugifyFilename,
} from '../src/lib/shareScorecard';

const FIXED_DATE = new Date('2026-06-15T00:00:00Z');

function makeTestUnit(overrides?: Partial<RentalEvaluation>): RentalEvaluation {
  const base = structuredClone(METRO_MANILA_BENCHMARKS[0]);
  return {
    ...base,
    ...overrides,
  };
}

describe('One-Tap Shareable Scorecard Summary (src/lib/shareScorecard.ts)', () => {
  it('formats single-unit summary with 6 pillars, Sakay.ph routes, fire risk, anchors, and [Field-verified] overrides', () => {
    const unit = makeTestUnit({
      sourcePortal: 'rentpad',
      sourceListingUrl: 'https://rentpad.com.ph/long-term-rentals/makati/sample-unit/12345',
      overrides: {
        floodRiskTier: 'low',
      },
      notes: 'Agent Maria said negotiable down to 28k. Call +63 917 555 1234 or maria@example.com.',
    });
    const scorecard = computeLivableScorecard(unit, PERSONA_PRESETS.balanced.weights);

    const text = formatSingleUnitShareText(
      { unit, scorecard },
      {
        personaLabel: 'Balanced',
        includeNotes: false,
        generatedDate: FIXED_DATE,
      }
    );

    assert.ok(text.includes(`UN?T SCORE: ${scorecard.livableIndex}/100 (${scorecard.tier})`));
    assert.ok(text.includes(unit.buildingName));
    assert.ok(text.includes('₱'), 'Share text should use ₱ currency symbol');
    assert.ok(!/\bPHP\b/.test(text), 'Share text should not mix PHP prefix with ₱');
    assert.match(text, /Persona: Balanced \| Confidence: High \(6\/6 pillars\)/);
    assert.match(text, /Sakay\.ph routes/);
    assert.match(text, /fire risk/i);
    assert.match(text, /\d+\/7 daily\/health anchors/);
    assert.match(text, /6-Pillar Breakdown:/);
    assert.match(text, /- S3 Hazards: \d+\/100 \(\d+% wt\) \[Field-verified\]/);
    assert.match(text, /- S6 Connectivity: \d+\/100 \(\d+% wt\)/);
    assert.doesNotMatch(text, /- S1 Value:.*\[Field-verified\]/);
    assert.match(text, /Listing \(Rentpad\): https:\/\/rentpad\.com\.ph\//i);
    // Personal notes excluded by default
    assert.doesNotMatch(text, /Personal Note:/);
    assert.doesNotMatch(text, /Agent Maria/);
    assert.match(text, /Generated with UN\?T · Jun 15, 2026/);
  });

  it('evaluates Hospital/Urgent Clinic fallback properly in countWalkAnchors', () => {
    const clinicOnlyUnit = makeTestUnit({
      rawSignals: {
        ...METRO_MANILA_BENCHMARKS[0].rawSignals,
        hasGrocery15Min: true,
        hasConvenience15Min: true,
        hasPharmacy15Min: true,
        hasHospital2km: false,
        hasUrgentClinic1km: true,
        hasWaterStation15Min: true,
        hasLaundry15Min: false,
        hasLaundryWater15Min: false,
        hasGym1km: false,
      },
      overrides: {},
    });
    assert.equal(countWalkAnchors(clinicOnlyUnit), 5);
  });

  it('includes PII-redacted personal notes when opted in, truncates overly long notes, and never leaks raw Google reviews', () => {
    const secretReviewQuote = 'VERBATIM_GOOGLE_REVIEW_DO_NOT_EXPORT_999';
    const longSuffix = 'x'.repeat(300);
    const unit = makeTestUnit({
      notes: `Unit 18B has strong water pressure. Contact broker at 0917-123-4567 or agent@broker.ph ${longSuffix}`,
      rawSignals: {
        ...METRO_MANILA_BENCHMARKS[0].rawSignals,
        sampleReviews: [
          {
            author: 'Reviewer Name Secret',
            rating: 4,
            relativeTime: '2 months ago',
            publishedWithin12Months: true,
            text: secretReviewQuote,
            redFlagsMatched: [],
            greenFlagsMatched: ['quiet'],
          },
        ],
      },
      sourceListingUrl: 'javascript:alert(1)',
    });
    const scorecard = computeLivableScorecard(unit, PERSONA_PRESETS.wfh.weights);

    const text = formatSingleUnitShareText(
      { unit, scorecard },
      {
        personaLabel: 'WFH Professional',
        includeNotes: true,
        generatedDate: FIXED_DATE,
      }
    );

    const noteLine = text.split('\n').find((line) => line.startsWith('Personal Note: '));
    assert.ok(noteLine, 'Expected Personal Note line when includeNotes is true');
    assert.ok(noteLine.includes('Unit 18B has strong water pressure.'));
    assert.ok(noteLine.length <= 'Personal Note: '.length + 220, 'Personal note should be capped at 220 chars');
    assert.doesNotMatch(text, /0917-123-4567/);
    assert.doesNotMatch(text, /agent@broker\.ph/);
    assert.doesNotMatch(text, /VERBATIM_GOOGLE_REVIEW_DO_NOT_EXPORT_999/);
    assert.doesNotMatch(text, /Reviewer Name Secret/);
    assert.doesNotMatch(text, /javascript:/i);
  });

  it('handles missing pillar data and missing commute Traffic Tax gracefully', () => {
    const unit = makeTestUnit({
      rawSignals: {
        ...METRO_MANILA_BENCHMARKS[0].rawSignals,
        peakCommuteMinutes: null,
        offPeakCommuteMinutes: null,
        nearestTransitDistanceKm: null,
        transitLinesWithin1km: 0,
        sakayRoutesWithinWalk: null,
        sakayRoutesInBarangay: null,
        fiberProviders: [],
        fiberChecked: false,
        indoorSignalTier: 'unknown',
        googleRating: null,
        reviewCount: 0,
        sampleReviews: [],
      },
    });
    const scorecard = computeLivableScorecard(unit, PERSONA_PRESETS.commuter.weights);

    const text = formatSingleUnitShareText(
      { unit, scorecard },
      {
        personaLabel: 'Daily Commuter',
        includeNotes: false,
        generatedDate: FIXED_DATE,
      }
    );

    assert.match(text, /Commute \([^)]+\): Not measured/);
    assert.match(text, /- S5 Sentiment: No data \(0% wt\)/);
    assert.match(text, /- S6 Connectivity: No data \(0% wt\)/);
    assert.match(text, /0 Fiber ISPs/);
  });

  it('ranks 3-unit comparisons highest score first, marks tied Top Picks, includes S6 + fire risk, and filters unsafe URLs', () => {
    const lowUnit = makeTestUnit({
      id: 'unit-low',
      buildingName: 'Budget Tower',
      monthlyRentPhp: 52000,
      floorAreaSqm: 24,
      notes: 'Noisy street side. Call 0918-222-3333.',
      sourceListingUrl: 'data:text/html,<script>alert(1)</script>',
      overrides: {
        floodRiskTier: 'high',
        faultProximityTier: 'lt_200m',
      },
    });
    const topUnitA = makeTestUnit({
      id: 'unit-top-a',
      buildingName: 'Prime Residences A',
      monthlyRentPhp: 24000,
      floorAreaSqm: 36,
      notes: 'Quiet 22nd floor facing park.',
      sourceListingUrl: 'https://www.dotproperty.com.ph/ads/prime-a',
      overrides: {
        floodRiskTier: 'low',
      },
    });
    const topUnitB = makeTestUnit({
      id: 'unit-top-b',
      buildingName: 'Prime Residences B',
      monthlyRentPhp: 24000,
      floorAreaSqm: 36,
      notes: 'Same layout, corner balcony.',
      sourceListingUrl: 'https://rent.ph/listing/prime-b',
      overrides: {
        floodRiskTier: 'low',
      },
    });

    const weights = PERSONA_PRESETS.balanced.weights;
    const entries = [
      { unit: lowUnit, scorecard: computeLivableScorecard(lowUnit, weights) },
      { unit: topUnitA, scorecard: computeLivableScorecard(topUnitA, weights) },
      { unit: topUnitB, scorecard: computeLivableScorecard(topUnitB, weights) },
    ];

    const textNoNotes = formatComparisonShareText(entries, {
      personaLabel: 'Balanced',
      includeNotes: false,
      generatedDate: FIXED_DATE,
    });

    assert.match(textNoNotes, /UN\?T COMPARISON \(3 Units · Balanced\)/);
    assert.match(textNoNotes, /1\. Prime Residences A .*★ Top Pick/);
    assert.match(textNoNotes, /2\. Prime Residences B .*★ Top Pick/);
    assert.match(textNoNotes, /3\. Budget Tower /);
    assert.doesNotMatch(textNoNotes, /3\. Budget Tower .*★ Top Pick/);
    assert.match(textNoNotes, /S6 \d+/);
    assert.match(textNoNotes, /fire risk/i);
    assert.match(textNoNotes, /\[Field-verified\]/);
    assert.match(textNoNotes, /Link: https:\/\/www\.dotproperty\.com\.ph\/ads\/prime-a/);
    assert.doesNotMatch(textNoNotes, /data:text\/html/i);
    assert.doesNotMatch(textNoNotes, /Quiet 22nd floor/);

    const textWithNotes = formatComparisonShareText(entries, {
      personaLabel: 'Balanced',
      includeNotes: true,
      generatedDate: FIXED_DATE,
    });

    assert.match(textWithNotes, /Note: Quiet 22nd floor facing park\./);
    assert.match(textWithNotes, /Note: Same layout, corner balcony\./);
    assert.match(textWithNotes, /Note: Noisy street side\./);
    assert.doesNotMatch(textWithNotes, /0918-222-3333/);
  });

  it('produces clean URL-safe PNG filenames for single and multi-unit shares', () => {
    assert.equal(
      slugifyFilename('Avida Towers Centera (Tower 3) — Mandaluyong!'),
      'avida-towers-centera-tower-3-mandaluyong'
    );
    assert.equal(slugifyFilename('   '), 'rental');

    const unit = makeTestUnit({ buildingName: 'One Serendra East Tower' });
    assert.equal(buildSingleUnitShareFilename(unit), 'unit-scorecard-one-serendra-east-tower.png');
    assert.equal(buildComparisonShareFilename(3), 'unit-comparison-3-units.png');
    assert.equal(buildComparisonShareFilename(1), 'unit-comparison-2-units.png');
  });
});
