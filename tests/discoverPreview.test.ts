import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { estimateAreaMedianRate, lookupAreaCentroid } from '../src/lib/benchmarks';
import {
  applyDiscoverDisplayOrder,
  computeBuildingPreviewKey,
  computeS1Preview,
  computeWeightedPreviewScore,
  getSeverePillarWarnings,
  sortDiscoverItems,
  type BuildingPreviewProfile,
  type DiscoveredListing,
  type SortableDiscoverItem,
} from '../src/lib/listings';
import { PERSONA_PRESETS } from '../src/lib/scoring';
import {
  computeS3PreviewScore,
  computeS6PreviewScore,
  parseNominatimResult,
  parsePhotonFeature,
  saveEvaluateRefreshToPreviewCache,
} from '../server/previewEngine';
import {
  attachLocalMediansAndCachedPreviews,
  getCachedBuildingPreview,
} from '../server/marketStore';

const STORE_PATH = path.resolve(process.cwd(), '.cache', 'market-store.json');
let originalStoreBackup: string | null = null;

const SAMPLE_PREVIEW: BuildingPreviewProfile = {
  buildingKey: 'bldg:oriental:makati',
  geoSource: 'osm_photon',
  s2TransitScore: 84,
  sakayRoutesWithinWalk: 14,
  sakayRoutesInBarangay: 26,
  sakayModesWithinWalk: 3,
  s3HazardScore: 75,
  floodRiskTier: 'medium',
  faultProximityTier: 'gt_1km',
  faultDistanceMeters: 3100,
  fireRiskTier: 'low',
  utilityOutageClusters: 0,
  siteElevationMeters: 12,
  basinDipMeters: 0.4,
  s6ConnectivityScore: 100,
  fiberProviders: ['PLDT Fibr', 'Globe GFiber', 'Converge'],
  fiberChecked: true,
  indoorSignalTier: 'unknown',
  updatedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
  source: 'discover_preview',
};

describe('Progressive Discover Livability Preview', () => {
  before(() => {
    if (fs.existsSync(STORE_PATH)) {
      originalStoreBackup = fs.readFileSync(STORE_PATH, 'utf-8');
    }
  });

  after(() => {
    if (originalStoreBackup !== null) {
      fs.writeFileSync(STORE_PATH, originalStoreBackup, 'utf-8');
    }
  });

  it('resolves per-listing local medians accurately without falling back to Target CBD BGC rate', () => {
    const chinoRoces = estimateAreaMedianRate('Chino Roces, Pio del Pilar, Makati', 'bgc');
    const quezonCity = estimateAreaMedianRate('Quezon City, Metro Manila', 'bgc');
    const paranaque = estimateAreaMedianRate('Parañaque, Metro Manila', 'bgc');
    const mckinley = estimateAreaMedianRate('McKinley Hill, Taguig', 'ayala');
    const bgc = estimateAreaMedianRate('Bonifacio Global City, Taguig', 'ayala');

    assert.equal(chinoRoces, 880);
    assert.equal(quezonCity, 690);
    assert.equal(paranaque, 640);
    assert.equal(mckinley, 960);
    assert.equal(bgc, 1200);

    // Previously a QC listing at ₱780/sqm compared against BGC ₱1,200/sqm falsely scored S1=100.
    // With its own QC ₱690/sqm median (1.13x) it scores ~52 (Caution / Above Median).
    const qcS1 = computeS1Preview(21840, 28, quezonCity);
    assert.ok(qcS1);
    assert.equal(qcS1.areaMedian, 690);
    assert.ok(qcS1.estimatedS1Score < 60, `Expected QC S1 < 60, got ${qcS1.estimatedS1Score}`);
    assert.equal(qcS1.verdict, 'Above Median');
  });

  it('resolves deterministic Metro Manila area centroids for fallback geocoding', () => {
    const makati = lookupAreaCentroid('Chino Roces, Makati');
    assert.ok(makati.lat > 14.5 && makati.lat < 14.6);
    assert.ok(makati.lng > 120.99 && makati.lng < 121.05);

    const qc = lookupAreaCentroid('Katipunan, Quezon City');
    assert.ok(qc.lat > 14.6 && qc.lat < 14.7);
  });

  it('canonicalizes building preview keys across developer prefixes and tower labels', () => {
    const k1 = computeBuildingPreviewKey('SMDC Jazz Residences Tower A', 'Bel-Air, Makati');
    const k2 = computeBuildingPreviewKey('Jazz Residences', 'Makati City');
    assert.equal(k1, k2);
    assert.ok(k1.startsWith('bldg:') && k1.endsWith(':makati'));

    const k3 = computeBuildingPreviewKey('Avida Towers Vita', 'Vertis North, Quezon City');
    assert.ok(k3.endsWith(':quezon_city'));
  });

  it('computes 4-of-6 weighted preview score using dynamic weight re-normalization per persona', () => {
    const balanced = computeWeightedPreviewScore({
      s1Score: 60,
      preview: SAMPLE_PREVIEW, // S2=84, S3=75, S6=100
      weights: PERSONA_PRESETS.balanced.weights,
    });
    assert.equal(balanced.coveredCount, 4);
    assert.equal(balanced.totalCount, 6);
    assert.equal(balanced.pillars.S1, 60);
    assert.equal(balanced.pillars.S2, 84);
    assert.equal(balanced.pillars.S3, 75);
    assert.equal(balanced.pillars.S4, null);
    assert.equal(balanced.pillars.S5, null);
    assert.equal(balanced.pillars.S6, 100);
    // Expected: (60*0.25 + 84*0.22 + 75*0.20 + 100*0.05) / 0.72 = 53.48 / 0.72 = 74.28 -> 74
    assert.equal(balanced.score, 74);

    // WFH persona puts heavy weight on S6 (100) and S3 (75) -> higher score than Budget (heavy S1=60)
    const wfh = computeWeightedPreviewScore({
      s1Score: 60,
      preview: SAMPLE_PREVIEW,
      weights: PERSONA_PRESETS.wfh.weights,
    });
    const budget = computeWeightedPreviewScore({
      s1Score: 60,
      preview: SAMPLE_PREVIEW,
      weights: PERSONA_PRESETS.budget.weights,
    });
    assert.ok((wfh.score ?? 0) > (budget.score ?? 0), `Expected WFH (${wfh.score}) > Budget (${budget.score})`);

    // Missing S1 (no floor area) still scores 3/6 from S2/S3/S6
    const noS1 = computeWeightedPreviewScore({
      s1Score: null,
      preview: SAMPLE_PREVIEW,
      weights: PERSONA_PRESETS.balanced.weights,
    });
    assert.equal(noS1.coveredCount, 3);
    assert.ok(noS1.score !== null && noS1.score > 75);

    // No S1 and no preview -> null / No Data
    const empty = computeWeightedPreviewScore({
      s1Score: null,
      preview: null,
      weights: PERSONA_PRESETS.balanced.weights,
    });
    assert.equal(empty.score, null);
    assert.equal(empty.coveredCount, 0);
    assert.equal(empty.tier, 'No Data');
  });

  it('pins Complete (6/6) cards first under highest_score while honoring pure order on price/value sorts', () => {
    const items: Array<SortableDiscoverItem<string>> = [
      {
        listing: 'est_high',
        completeness: 'estimated',
        effectiveScore: 88,
        s1Score: 95,
        monthlyRentPhp: 20000,
        pricePerSqm: 700,
        priceDropPhp: 2000,
      },
      {
        listing: 'calc_unit',
        completeness: 'calculating',
        effectiveScore: null,
        s1Score: 70,
        monthlyRentPhp: 15000,
        pricePerSqm: 650,
        priceDropPhp: null,
      },
      {
        listing: 'complete_mid',
        completeness: 'complete',
        effectiveScore: 72,
        s1Score: 60,
        monthlyRentPhp: 32000,
        pricePerSqm: 980,
        priceDropPhp: null,
      },
      {
        listing: 'complete_top',
        completeness: 'complete',
        effectiveScore: 81,
        s1Score: 78,
        monthlyRentPhp: 28000,
        pricePerSqm: 850,
        priceDropPhp: 500,
      },
      {
        listing: 'est_low',
        completeness: 'estimated',
        effectiveScore: 64,
        s1Score: 55,
        monthlyRentPhp: 25000,
        pricePerSqm: 820,
        priceDropPhp: 3500,
      },
    ];

    const byHighest = sortDiscoverItems(items, 'highest_score').map((i) => i.listing);
    assert.deepEqual(byHighest, [
      'complete_top',
      'complete_mid',
      'est_high',
      'est_low',
      'calc_unit',
    ]);

    const byLowestRent = sortDiscoverItems(items, 'lowest_rent').map((i) => i.listing);
    assert.deepEqual(byLowestRent, [
      'calc_unit',
      'est_high',
      'est_low',
      'complete_top',
      'complete_mid',
    ]);

    const byDrops = sortDiscoverItems(items, 'price_drops').map((i) => i.listing);
    assert.equal(byDrops[0], 'est_low');
    assert.equal(byDrops[1], 'est_high');
    assert.equal(byDrops[2], 'complete_top');

    const byValue = sortDiscoverItems(items, 'best_value').map((i) => i.listing);
    assert.equal(byValue[0], 'est_high');
  });

  it('validates Metro Manila bounding boxes in Photon and Nominatim geocoder parsers', () => {
    const validPhoton = parsePhotonFeature({
      features: [
        { geometry: { coordinates: [123.8854, 10.3157] }, properties: { name: 'Cebu Tower', city: 'Cebu' } },
        { geometry: { coordinates: [121.0124, 14.5582] }, properties: { name: 'The Oriental Place', city: 'Makati' } },
      ],
    });
    assert.ok(validPhoton);
    assert.equal(validPhoton.lat, 14.5582);
    assert.equal(validPhoton.lng, 121.0124);
    assert.ok(validPhoton.displayLabel.includes('The Oriental Place'));

    const outOfBoundsPhoton = parsePhotonFeature({
      features: [{ geometry: { coordinates: [123.8854, 10.3157] }, properties: { name: 'Cebu' } }],
    });
    assert.equal(outOfBoundsPhoton, null);

    const validNom = parseNominatimResult([
      { lat: '14.5547', lon: '121.0244', display_name: 'Salcedo Village, Makati, Metro Manila, Philippines' },
    ]);
    assert.ok(validNom);
    assert.equal(validNom.lat, 14.5547);
    assert.equal(validNom.lng, 121.0244);

    assert.equal(parseNominatimResult([{ lat: '7.1907', lon: '125.4553', display_name: 'Davao' }]), null);
  });

  it('computes deterministic S3 hazard and S6 connectivity preview scores accurately', () => {
    assert.equal(
      computeS3PreviewScore({
        floodRiskTier: 'low',
        faultProximityTier: 'gt_1km',
        fireRiskTier: 'low',
        utilityOutageClusters: 0,
      }),
      100
    );
    assert.equal(
      computeS3PreviewScore({
        floodRiskTier: 'medium',
        faultProximityTier: '200m_to_1km',
        fireRiskTier: 'moderate',
        utilityOutageClusters: 1,
      }),
      45 // 100 - 25 - 15 - 10 - 5
    );
    assert.equal(
      computeS3PreviewScore({
        floodRiskTier: 'unknown',
        faultProximityTier: 'unknown',
        fireRiskTier: 'unknown',
        utilityOutageClusters: null,
      }),
      null
    );

    assert.equal(computeS6PreviewScore({ fiberProviders: ['PLDT', 'Globe', 'Converge'], fiberChecked: true }), 100);
    assert.equal(computeS6PreviewScore({ fiberProviders: ['PLDT', 'Globe'], fiberChecked: true }), 75);
    assert.equal(
      computeS6PreviewScore({
        fiberProviders: ['PLDT', 'Globe'],
        fiberChecked: true,
        indoorSignalTier: 'strong',
      }),
      83 // round(0.7*75 + 0.3*100) = round(82.5) = 83
    );
    assert.equal(computeS6PreviewScore({ fiberProviders: [], fiberChecked: false }), null);
  });

  it('persists Evaluate non-Google refresh into 30-day preview cache and attaches it to Discover listings', () => {
    const saved = saveEvaluateRefreshToPreviewCache({
      buildingName: 'Test Unit Oriental Place',
      barangay: 'Pio del Pilar, Makati',
      city: 'Makati',
      sakayRoutesWithinWalk: 12,
      sakayRoutesInBarangay: 24,
      sakayModesWithinWalk: 3,
      floodRiskTier: 'low',
      faultProximityTier: 'gt_1km',
      faultDistanceMeters: 3500,
      fireRiskTier: 'low',
      utilityOutageClusters: 0,
      siteElevationMeters: 14,
      basinDipMeters: 0.2,
      fiberProviders: ['PLDT Fibr', 'Globe GFiber', 'Converge'],
      fiberChecked: true,
      indoorSignalTier: 'strong',
    });

    assert.equal(saved.source, 'evaluate_refresh');
    assert.equal(saved.s3HazardScore, 100);
    assert.equal(saved.s6ConnectivityScore, 100);
    assert.ok(saved.s2TransitScore !== null && saved.s2TransitScore > 50);

    const fetched = getCachedBuildingPreview(saved.buildingKey);
    assert.ok(fetched);
    assert.equal(fetched.source, 'evaluate_refresh');
    assert.equal(fetched.s3HazardScore, 100);

    const now = new Date().toISOString();
    const rawListings: DiscoveredListing[] = [
      {
        id: 't1',
        dedupeKey: 'testunitoriental_1br_27',
        title: '1BR at Test Unit Oriental Place',
        buildingName: 'Test Unit Oriental Place',
        barangay: 'Pio del Pilar, Makati',
        city: 'Makati',
        monthlyRentPhp: 23000,
        previousRentPhp: null,
        priceChangedAt: null,
        floorAreaSqm: 28,
        unitType: '1br',
        furnishing: 'fully_furnished',
        sources: [{ portal: 'hoppler', label: 'Hoppler', url: 'https://www.hoppler.com.ph/test' }],
        highlights: [],
        observedAt: now,
        expiresAt: now,
      },
      {
        id: 't2',
        dedupeKey: 'qctower_1br_27',
        title: '1BR in Quezon City',
        buildingName: 'Some QC Tower',
        barangay: 'SynthDistrictQC99, Quezon City',
        city: 'Quezon City',
        monthlyRentPhp: 20000,
        previousRentPhp: null,
        priceChangedAt: null,
        floorAreaSqm: 28,
        unitType: '1br',
        furnishing: 'semi_furnished',
        sources: [{ portal: 'rent_ph', label: 'Rent.ph', url: 'https://rent.ph/test' }],
        highlights: [],
        observedAt: now,
        expiresAt: now,
      },
    ];

    const enriched = attachLocalMediansAndCachedPreviews(rawListings, 'bgc');
    assert.equal(enriched[0].localMedianPhpPerSqm, 880);
    assert.ok(enriched[0].previewProfile, 'Expected cached preview profile attached');
    assert.equal(enriched[0].previewProfile?.source, 'evaluate_refresh');
    // Second listing in Quezon City must get QC median (690), NOT BGC (1200)
    assert.equal(enriched[1].localMedianPhpPerSqm, 690);
  });

  it('keeps Complete (6/6) cards strictly sorted even while Estimated cards are scroll-pinned and flags <40 pillars', () => {
    const freshSorted = [
      { id: 'radiance_79', completeness: 'complete' as const, score: 79 },
      { id: 'trion_77', completeness: 'complete' as const, score: 77 },
      { id: 'est_a', completeness: 'estimated' as const, score: 85 },
      { id: 'est_b', completeness: 'estimated' as const, score: 72 },
    ];

    // Even if a stale pin had trion before radiance and est_b before est_a,
    // Complete cards MUST stay in freshSorted order (79 above 77) while Estimated keeps pin order
    const displayed = applyDiscoverDisplayOrder(
      freshSorted,
      ['trion_77', 'radiance_79', 'est_b', 'est_a'],
      'highest_score'
    );
    assert.deepEqual(
      displayed.map((d) => d.id),
      ['radiance_79', 'trion_77', 'est_b', 'est_a']
    );

    // Severe pillar warning detection (<40)
    const trionWarnings = getSeverePillarWarnings({
      S1: 95,
      S2: 79,
      S3: 85,
      S4: 80,
      S5: 17,
      S6: 100,
    });
    assert.equal(trionWarnings.length, 1);
    assert.equal(trionWarnings[0].key, 'S5');
    assert.equal(trionWarnings[0].score, 17);
    assert.equal(trionWarnings[0].label, 'Low resident sentiment');

    const radianceWarnings = getSeverePillarWarnings({
      S1: 93,
      S2: 69,
      S3: 85,
      S4: 90,
      S5: 40,
      S6: 100,
    });
    assert.equal(radianceWarnings.length, 0);

    // Legacy cached DotProperty record with "Barangay 2, Metro Manila" normalizes to Pasay on attach
    const now = new Date().toISOString();
    const [repaired] = attachLocalMediansAndCachedPreviews(
      [
        {
          id: 'dp_radiance',
          dedupeKey: 'radiancemanilabay_1br_42',
          title: '1 Bedroom Condo for Sale or Rent in The Radiance Manila Bay – South Tower, Barangay 2, Metro Manila Pasay,',
          buildingName: 'The Radiance Manila Bay – South Tower',
          barangay: 'Barangay 2, Metro Manila',
          city: 'Metro Manila',
          monthlyRentPhp: 28000,
          previousRentPhp: null,
          priceChangedAt: null,
          floorAreaSqm: 40,
          unitType: '1br',
          furnishing: 'fully_furnished',
          sources: [{ portal: 'dotproperty', label: 'DotProperty', url: 'https://www.dotproperty.com.ph/ads/rad' }],
          highlights: [],
          observedAt: now,
          expiresAt: now,
        },
      ],
      'bgc'
    );
    assert.equal(repaired.city, 'Pasay');
    assert.equal(repaired.barangay, 'Barangay 2, Pasay');
    assert.ok(!repaired.title.endsWith(','));
    assert.ok(!/for Sale or Rent/i.test(repaired.title));
  });
});
