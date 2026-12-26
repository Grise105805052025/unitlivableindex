import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  buildDiscoveryQueryKey,
  computeBarangayMedian,
  getCachedDiscovery,
  getCachedHazardProfile,
  recordDiscoveryResults,
  recordSinglePasteObservation,
  saveHazardProfileCache,
} from '../server/marketStore';
import type { DiscoveredListing } from '../src/lib/listings';

const STORE_PATH = path.resolve(process.cwd(), '.cache', 'market-store.json');
let originalStoreBackup: string | null = null;

function makeListing(overrides: Partial<DiscoveredListing> & { dedupeKey: string }): DiscoveredListing {
  const now = new Date().toISOString();
  return {
    id: `test_${overrides.dedupeKey}`,
    title: '1BR Unit',
    buildingName: 'Test Tower',
    barangay: 'TestBrgyUnique99, Makati',
    city: 'Makati',
    monthlyRentPhp: 24000,
    previousRentPhp: null,
    priceChangedAt: null,
    floorAreaSqm: 24, // 1000/sqm
    unitType: '1br',
    furnishing: 'semi_furnished',
    sources: [{ portal: 'dotproperty', label: 'DotProperty', url: 'https://www.dotproperty.com.ph/ads/test' }],
    highlights: [],
    observedAt: now,
    expiresAt: now,
    ...overrides,
  };
}

describe('Split-TTL Market Store & Barangay Medians (server/marketStore.ts)', () => {
  before(() => {
    if (fs.existsSync(STORE_PATH)) {
      originalStoreBackup = fs.readFileSync(STORE_PATH, 'utf-8');
    }
  });

  after(() => {
    if (originalStoreBackup !== null) {
      fs.writeFileSync(STORE_PATH, originalStoreBackup, 'utf-8');
    } else if (fs.existsSync(STORE_PATH)) {
      fs.unlinkSync(STORE_PATH);
    }
  });

  it('caches discovery feed with 48h TTL and detects price drops on matching dedupeKey', () => {
    const qKey = buildDiscoveryQueryKey('TestBrgyUnique99, Makati', 35000, 'any', ['dotproperty', 'rent_ph']);
    const initial = makeListing({ dedupeKey: 'testtower_1br_24_drop', monthlyRentPhp: 28000, floorAreaSqm: 28 });

    recordDiscoveryResults(qKey, 'TestBrgyUnique99, Makati', ['dotproperty'], [initial]);
    const cached = getCachedDiscovery(qKey);
    assert.ok(cached);
    assert.equal(cached.isSoftStale, false);
    assert.equal(cached.record.listings[0].previousRentPhp, null);

    // Price drops from 28,000 -> 24,000 on next observation
    const dropped = makeListing({ dedupeKey: 'testtower_1br_24_drop', monthlyRentPhp: 24000, floorAreaSqm: 28 });
    const { reconciledListings } = recordDiscoveryResults(
      qKey,
      'TestBrgyUnique99, Makati',
      ['dotproperty'],
      [dropped]
    );
    assert.equal(reconciledListings[0].previousRentPhp, 28000);
    assert.ok(reconciledListings[0].priceChangedAt);
  });

  it('enforces sample-size guardrails (baseline <3, preliminary 3..7, verified >=8) and rejects outliers/bedspaces', () => {
    const area = 'SynthVillageQA88, Pasig';

    // 0 samples -> baseline
    const base = computeBarangayMedian(area, 'ortigas');
    assert.equal(base.confidence, 'baseline');
    assert.equal(base.sampleSize, 0);

    // Outlier (<150/sqm), outlier (>3000/sqm), and bedspace should all be rejected
    recordSinglePasteObservation({
      dedupeKey: 'outlier_low_qa88',
      barangay: area,
      buildingName: 'Typo Tower',
      unitType: '1br',
      monthlyRentPhp: 1000,
      floorAreaSqm: 30, // 33/sqm -> rejected
    });
    recordSinglePasteObservation({
      dedupeKey: 'outlier_high_qa88',
      barangay: area,
      buildingName: 'Typo Tower 2',
      unitType: '1br',
      monthlyRentPhp: 200000,
      floorAreaSqm: 20, // 10,000/sqm -> rejected
    });
    recordSinglePasteObservation({
      dedupeKey: 'bedspace_qa88',
      barangay: area,
      buildingName: 'Dorm',
      unitType: 'bedspace',
      monthlyRentPhp: 6000,
      floorAreaSqm: 12, // bedspace -> rejected
    });
    assert.equal(computeBarangayMedian(area, 'ortigas').sampleSize, 0);

    // Add 4 valid samples -> preliminary
    for (let i = 1; i <= 4; i++) {
      recordSinglePasteObservation({
        dedupeKey: `valid_qa88_${i}`,
        barangay: area,
        buildingName: `Tower ${i}`,
        unitType: '1br',
        monthlyRentPhp: (700 + i * 50) * 25,
        floorAreaSqm: 25,
      });
    }
    const prelim = computeBarangayMedian(area, 'ortigas');
    assert.equal(prelim.confidence, 'preliminary');
    assert.equal(prelim.sampleSize, 4);
    assert.ok(prelim.p25PhpPerSqm !== null && prelim.p75PhpPerSqm !== null);

    // Add 4 more (total 8) -> verified
    for (let i = 5; i <= 8; i++) {
      recordSinglePasteObservation({
        dedupeKey: `valid_qa88_${i}`,
        barangay: area,
        buildingName: `Tower ${i}`,
        unitType: '1br',
        monthlyRentPhp: 850 * 25,
        floorAreaSqm: 25,
      });
    }
    const verified = computeBarangayMedian(area, 'ortigas');
    assert.equal(verified.confidence, 'verified');
    assert.equal(verified.sampleSize, 8);
    assert.equal(verified.medianPhpPerSqm, 850);
  });

  it('caches non-Maps hazard profiles for 30 days and stores zero Google Maps Places/Routes data on disk', () => {
    const key = 'hazard:test_qa_building:makati:14.555,121.024';
    saveHazardProfileCache(key, {
      floodRiskTier: 'low',
      floodSummary: 'Low risk',
      faultProximityTier: 'gt_1km',
      faultSummary: '>1km from fault',
      utilityOutageClusters: 0,
      utilitySummary: 'Stable',
      fiberProviders: ['PLDT Home Fibr'],
      fiberChecked: true,
      chokepointSummary: 'Clear',
      constructionAdvisory: 'None',
      sentimentSummary: 'Good',
      hazardCitations: [{ title: 'NOAH', url: 'https://noah.up.edu.ph' }],
    });

    const hit = getCachedHazardProfile(key);
    assert.ok(hit);
    assert.equal(hit.floodRiskTier, 'low');

    // Verify compliance: persisted store JSON contains no Google Maps Places/Routes cached collections
    const diskJson = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as Record<string, unknown>;
    assert.equal('nearbyPlaces' in diskJson, false);
    assert.equal('routes' in diskJson, false);
    assert.equal('googleReviews' in diskJson, false);
  });
});
