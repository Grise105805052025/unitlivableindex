import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDedupeKey,
  computeS1Preview,
  detectPortalFromUrl,
  isSafeHttpUrl,
  normalizeBarangayKey,
  parsePastedListingDeterministically,
  stripPii,
  type DiscoveredListing,
} from '../src/lib/listings';
import { deduplicateListings } from '../server/listingAdapters';

describe('Listing Parser, PII Redaction & Deduplication', () => {
  it('strips PH mobile numbers, Metro Manila landlines, emails, and contact handles', () => {
    const raw =
      'For rent 1BR condo! Call 0917-555-1234 or +63 918 222 3333 or (02) 8123-4567. Email agent@example.com or Viber: 09171234567';
    const { cleaned, removedCount } = stripPii(raw);
    assert.ok(removedCount >= 4, `Expected >=4 PII items stripped, got ${removedCount}`);
    assert.ok(!cleaned.includes('0917'));
    assert.ok(!cleaned.includes('agent@example.com'));
    assert.ok(!cleaned.includes('8123-4567'));
  });

  it('parses messy Facebook Marketplace condo posts accurately without PII', () => {
    const post = `FOR RENT: Fully Furnished 1BR at Avida Towers Centera, Highway Hills, Mandaluyong
PHP 22,500/month inclusive of assoc dues
28 sqm with balcony, pet-friendly, near MRT Boni
Contact 0917-888-9999 or broker@condos.ph
https://www.facebook.com/marketplace/item/123456789/`;

    const parsed = parsePastedListingDeterministically(post);
    assert.equal(parsed.monthlyRentPhp, 22500);
    assert.equal(parsed.floorAreaSqm, 28);
    assert.equal(parsed.unitType, '1br');
    assert.equal(parsed.furnishing, 'fully_furnished');
    assert.equal(parsed.city, 'Mandaluyong');
    assert.ok(parsed.barangay.includes('Highway Hills'));
    assert.ok(parsed.buildingName.includes('Avida Towers Centera'));
    assert.equal(parsed.sourcePortal, 'facebook_paste');
    assert.equal(parsed.sourceUrl, 'https://www.facebook.com/marketplace/item/123456789/');
    assert.ok(parsed.piiRemovedCount >= 2);
    assert.ok(parsed.highlights.includes('Inclusive of assoc dues'));
    assert.ok(parsed.highlights.includes('Pet-friendly'));
  });

  it('parses shorthand "k" rent notation (e.g., 18.5k/mo) and studio units', () => {
    const parsed = parsePastedListingDeterministically(
      'Studio unit bare at SMDC Jazz Residences Makati 18.5k/mo 24sqm'
    );
    assert.equal(parsed.monthlyRentPhp, 18500);
    assert.equal(parsed.floorAreaSqm, 24);
    assert.equal(parsed.unitType, 'studio');
    assert.equal(parsed.furnishing, 'bare');
    assert.equal(parsed.city, 'Makati');
  });

  it('validates safe HTTP/HTTPS URLs and rejects javascript:/data: payloads', () => {
    assert.equal(isSafeHttpUrl('https://www.dotproperty.com.ph/ads/test'), true);
    assert.equal(isSafeHttpUrl('http://rent.ph/listing/1'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('not-a-url'), false);
    assert.equal(isSafeHttpUrl(null), false);
  });

  it('detects all supported Philippine rental portals from URLs', () => {
    assert.equal(detectPortalFromUrl('https://www.dotproperty.com.ph/ads/123'), 'dotproperty');
    assert.equal(detectPortalFromUrl('https://rent.ph/listing/abc'), 'rent_ph');
    assert.equal(detectPortalFromUrl('https://www.lamudi.com.ph/unit'), 'lamudi');
    assert.equal(detectPortalFromUrl('https://rentpad.com.ph/long-term-rentals/1'), 'rentpad');
    assert.equal(detectPortalFromUrl('https://www.carousell.ph/p/123'), 'carousell');
    assert.equal(detectPortalFromUrl('https://facebook.com/marketplace/item/1'), 'facebook_paste');
    assert.equal(detectPortalFromUrl('https://example.org/rent'), 'other');
  });

  it('computes instant zero-API-cost S1 Value Preview verdicts accurately', () => {
    const great = computeS1Preview(20000, 28, 900); // 714/sqm vs 900 -> 0.79
    assert.ok(great);
    assert.equal(great.verdict, 'Great Value');
    assert.ok(great.estimatedS1Score >= 80);

    const fair = computeS1Preview(25200, 28, 900); // 900/sqm -> 1.00
    assert.ok(fair);
    assert.equal(fair.verdict, 'Fair Value');
    assert.equal(fair.pctDiff, 0);

    const overpriced = computeS1Preview(36000, 28, 900); // 1286/sqm -> 1.43
    assert.ok(overpriced);
    assert.equal(overpriced.verdict, 'Overpriced');
    assert.equal(overpriced.estimatedS1Score, 0);

    assert.equal(computeS1Preview(null, 28, 900), null);
    assert.equal(computeS1Preview(20000, null, 900), null);
  });

  it('normalizes barangay keys and deduplicates cross-portal listings within 6% rent tolerance', () => {
    assert.equal(normalizeBarangayKey('Brgy. Highway Hills, Mandaluyong City'), 'highway_hills_mandaluyong');
    const key = computeDedupeKey('Axis Residences', '1br', 24, 'Mandaluyong');
    const now = new Date().toISOString();

    const a: DiscoveredListing = {
      id: 'dp_1',
      dedupeKey: key,
      title: '1BR at Axis Residences',
      buildingName: 'Axis Residences',
      barangay: 'Highway Hills, Mandaluyong',
      city: 'Mandaluyong',
      monthlyRentPhp: 20000,
      previousRentPhp: null,
      priceChangedAt: null,
      floorAreaSqm: 24,
      unitType: '1br',
      furnishing: 'unknown',
      sources: [{ portal: 'dotproperty', label: 'DotProperty', url: 'https://www.dotproperty.com.ph/ads/1' }],
      highlights: ['Balcony'],
      observedAt: now,
      expiresAt: now,
    };

    const b: DiscoveredListing = {
      ...a,
      id: 'rph_1',
      monthlyRentPhp: 20500, // 2.5% diff -> merges with a
      furnishing: 'fully_furnished',
      sources: [{ portal: 'rent_ph', label: 'Rent.ph', url: 'https://rent.ph/listing/1' }],
      highlights: ['Fully furnished'],
    };

    const merged = deduplicateListings([a, b]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].sources.length, 2);
    assert.equal(merged[0].furnishing, 'fully_furnished');
    assert.equal(merged[0].highlights.length, 2);
  });
});
