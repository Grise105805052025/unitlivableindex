import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExternalPortalSearchUrls,
  computeBuildingPreviewKey,
  computeDedupeKey,
  computeS1Preview,
  detectPortalFromUrl,
  inferMetroManilaCityFromText,
  isSafeHttpUrl,
  normalizeBarangayKey,
  normalizeBuildingAlias,
  parsePastedListingDeterministically,
  resolveCleanBarangayLabel,
  sanitizeListingTitleAndLocation,
  sanitizeResolvedSublocality,
  stripPii,
  type DiscoveredListing,
} from '../src/lib/listings';
import {
  deduplicateListings,
  parseDotPropertyCardHeader,
  parseFilipinoHomesHtml,
  parseHopplerHtml,
  type MetroManilaCitySlugInfo,
} from '../server/listingAdapters';

const MAKATI_CITY_INFO: MetroManilaCitySlugInfo = {
  keywords: ['makati'],
  dotPropertySlug: 'makati',
  rentPhSlug: 'makati',
  hopplerSlug: 'makati',
  filipinoHomesSlug: 'makati',
  displayCity: 'Makati',
};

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
    assert.equal(detectPortalFromUrl('https://www.hoppler.com.ph/makati-salcedo-rr123'), 'hoppler');
    assert.equal(detectPortalFromUrl('https://filipinohomes.com/detail/1br-makati'), 'filipinohomes');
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
    assert.ok(great.estimatedS1Score >= 85 && great.estimatedS1Score < 100);

    const fair = computeS1Preview(25200, 28, 900); // 900/sqm -> 1.00
    assert.ok(fair);
    assert.equal(fair.verdict, 'Fair Value');
    assert.equal(fair.pctDiff, 0);
    assert.equal(fair.estimatedS1Score, 75);

    const overpriced = computeS1Preview(36000, 28, 900); // 1286/sqm -> 1.43
    assert.ok(overpriced);
    assert.equal(overpriced.verdict, 'Overpriced');
    assert.ok(overpriced.estimatedS1Score > 0 && overpriced.estimatedS1Score <= 30);

    assert.equal(computeS1Preview(null, 28, 900), null);
    assert.equal(computeS1Preview(20000, null, 900), null);
  });

  it('parses live Hoppler HTML cards cleanly with neighborhood extraction and metrics', () => {
    const sampleHtml = `
      <ul class="card hi-property-card" itemtype="https://schema.org/Offer">
        <li class="hi-property-card__type-loc">Condominium &bull; Makati</li>
        <li><a class="hi-type-title hi-property-card__title" href="/makati-legaspi-village-the-residences-at-greenbelt-rr3144381">The Residences at Greenbelt</a></li>
        <li class="hi-property-card__price" data-price-list="42000">₱ 42,000</li>
        <li class="hi-property-card__info"><span>1 Bed</span><span>48 sqm</span><span>Fully Furnished</span></li>
      </ul>`;
    const items = parseHopplerHtml(
      sampleHtml,
      { location: 'Legaspi Village, Makati', maxBudgetPhp: 50000, unitType: 'any', portals: ['hoppler'] },
      MAKATI_CITY_INFO
    );
    assert.equal(items.length, 1);
    assert.equal(items[0].buildingName, 'The Residences at Greenbelt');
    assert.equal(items[0].monthlyRentPhp, 42000);
    assert.equal(items[0].floorAreaSqm, 48);
    assert.equal(items[0].unitType, '1br');
    assert.equal(items[0].furnishing, 'fully_furnished');
    assert.equal(items[0].barangay, 'Legaspi Village, Makati');
    assert.equal(items[0].sources[0].portal, 'hoppler');
    assert.equal(
      items[0].sources[0].url,
      'https://www.hoppler.com.ph/makati-legaspi-village-the-residences-at-greenbelt-rr3144381'
    );
  });

  it('parses FilipinoHomes HTML cards cleanly and skips Price on request entries', () => {
    const sampleHtml = `
      <div class="pc-card">
        <a class="pc-project" href="/project/lush">Lush Residences</a>
        <div class="pc-body">
          <p class="pc-price">₱28,000</p>
          <a class="pc-title" href="/detail/1br-condo-in-san-antonio-makati">1BR Condo for Rent in San Antonio, Makati</a>
          <p class="pc-sub-text">1 Bedroom • Fully Furnished</p>
          <div aria-label="Bedrooms"><p class="pc-metric-val">1</p></div>
          <div aria-label="Floor Area"><p class="pc-metric-val">26.5<span class="pc-metric-unit">sqm</span></p></div>
        </div>
      </div>
      <div class="pc-card">
        <a class="pc-project" href="/project/other">Other Tower</a>
        <div class="pc-body">
          <p class="pc-price">Price on request</p>
          <a class="pc-title" href="/detail/other">Condo in Makati</a>
        </div>
      </div>`;
    const items = parseFilipinoHomesHtml(
      sampleHtml,
      { location: 'Makati', maxBudgetPhp: 35000, unitType: 'any', portals: ['filipinohomes'] },
      MAKATI_CITY_INFO
    );
    assert.equal(items.length, 1);
    assert.equal(items[0].buildingName, 'Lush Residences');
    assert.equal(items[0].monthlyRentPhp, 28000);
    assert.equal(items[0].floorAreaSqm, 27);
    assert.equal(items[0].unitType, '1br');
    assert.equal(items[0].furnishing, 'fully_furnished');
    assert.equal(items[0].barangay, 'San Antonio, Makati');
    assert.equal(items[0].sources[0].portal, 'filipinohomes');
  });

  it('consolidates duplicate cross-portal listings with developer-prefix variations and retains lowest rent', () => {
    assert.equal(normalizeBarangayKey('Brgy. Highway Hills, Mandaluyong City'), 'highway_hills_mandaluyong');
    assert.equal(normalizeBuildingAlias('SMDC Jazz Residences'), normalizeBuildingAlias('Jazz Residences Tower A'));

    const now = new Date().toISOString();
    const a: DiscoveredListing = {
      id: 'dp_1',
      dedupeKey: computeDedupeKey('SMDC Jazz Residences', '1br', 27, 'Makati'),
      title: '1BR at SMDC Jazz Residences',
      buildingName: 'SMDC Jazz Residences',
      barangay: 'Makati',
      city: 'Makati',
      monthlyRentPhp: 25000,
      previousRentPhp: null,
      priceChangedAt: null,
      floorAreaSqm: 27,
      unitType: '1br',
      furnishing: 'unknown',
      sources: [{ portal: 'dotproperty', label: 'DotProperty', url: 'https://www.dotproperty.com.ph/ads/1' }],
      highlights: ['Balcony'],
      observedAt: now,
      expiresAt: now,
    };

    const b: DiscoveredListing = {
      ...a,
      id: 'hop_1',
      dedupeKey: computeDedupeKey('Jazz Residences', '1br', 28, 'Bel-Air, Makati'),
      buildingName: 'Jazz Residences',
      barangay: 'Bel-Air, Makati',
      monthlyRentPhp: 24000, // ~4% lower & ±1 sqm -> consolidates into 1 card keeping ₱24,000
      floorAreaSqm: 28,
      furnishing: 'fully_furnished',
      sources: [{ portal: 'hoppler', label: 'Hoppler', url: 'https://www.hoppler.com.ph/makati-jazz-rr1' }],
      highlights: ['Fully furnished'],
    };

    const merged = deduplicateListings([a, b]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].sources.length, 2);
    assert.equal(merged[0].monthlyRentPhp, 24000);
    assert.equal(merged[0].barangay, 'Bel-Air, Makati');
    assert.equal(merged[0].furnishing, 'fully_furnished');
    assert.equal(merged[0].highlights.length, 2);
  });

  it('builds safe external Browse & Paste search URLs for WAF-blocked portals', () => {
    const shortcuts = buildExternalPortalSearchUrls('Salcedo Village, Makati', 30000);
    assert.equal(shortcuts.length, 4);
    for (const s of shortcuts) {
      assert.equal(isSafeHttpUrl(s.url), true);
    }
    assert.ok(shortcuts.some((s) => s.portal === 'lamudi' && s.url.includes('lamudi.com.ph')));
    assert.ok(shortcuts.some((s) => s.portal === 'rentpad' && s.url.includes('rentpad.com.ph')));
    assert.ok(shortcuts.some((s) => s.portal === 'carousell' && s.url.includes('carousell.ph')));
    assert.ok(shortcuts.some((s) => s.portal === 'facebook_paste' && s.url.includes('facebook.com')));
  });

  it('extracts real NCR cities and cleans DotProperty titles on broad Metro Manila searches', () => {
    const trion = parseDotPropertyCardHeader(
      '1 Bedroom Condo for Sale or Rent in The Trion Towers III, BGC, Metro Manila Taguig, Metro Manila',
      'Metro Manila'
    );
    assert.ok(trion);
    assert.equal(trion.buildingName, 'The Trion Towers III');
    assert.equal(trion.city, 'Taguig');
    assert.equal(trion.barangay, 'BGC, Taguig');
    assert.ok(!/Metro Manila/i.test(trion.title));
    assert.ok(!/for Sale or Rent/i.test(trion.title));
    assert.ok(!trion.title.endsWith(','));

    const radiance = parseDotPropertyCardHeader(
      '1 Bedroom Condo for rent in The Radiance Manila Bay – South Tower, Barangay 2, Metro Manila Pasay, Metro Manila',
      'Metro Manila'
    );
    assert.ok(radiance);
    assert.equal(radiance.buildingName, 'The Radiance Manila Bay – South Tower');
    assert.equal(radiance.city, 'Pasay');
    assert.equal(radiance.barangay, 'Barangay 2, Pasay');
    assert.ok(!radiance.title.endsWith(','));

    // Legacy cached broken records also normalize cleanly on read
    const cachedTrion = sanitizeListingTitleAndLocation({
      title: '1 Bedroom Condo for Sale or Rent in The Trion Towers III, BGC, Metro Manila Taguig,',
      buildingName: 'The Trion Towers III',
      barangay: 'BGC, Metro Manila',
      city: 'Metro Manila',
    });
    assert.equal(cachedTrion.city, 'Taguig');
    assert.equal(cachedTrion.barangay, 'BGC, Taguig');
    assert.ok(!/Metro Manila/i.test(cachedTrion.title));
    assert.ok(!cachedTrion.title.endsWith(','));

    const cachedRadiance = sanitizeListingTitleAndLocation({
      title: '1 Bedroom Condo for Rent in The Radiance Manila Bay – South Tower, Barangay 2, Metro Manila',
      buildingName: 'The Radiance Manila Bay – South Tower',
      barangay: 'Barangay 2, Metro Manila',
      city: 'Metro Manila',
    });
    assert.equal(cachedRadiance.city, 'Pasay');
    assert.equal(cachedRadiance.barangay, 'Barangay 2, Pasay');

    // Bare "Metro Manila" must not falsely match City of Manila; explicit city beats "near" hint
    assert.equal(inferMetroManilaCityFromText('Barangay 2, Metro Manila'), null);
    assert.equal(inferMetroManilaCityFromText('1BR Condo in Makati near BGC'), 'Makati');
  });

  it('strips embedded sqm artifacts from FilipinoHomes barangay/title strings and recovers floorAreaSqm', () => {
    const cleaned = sanitizeListingTitleAndLocation({
      title: '1BR Condo at One Uptown Residence, BGC — 31 sqm',
      buildingName: 'One Uptown Residence',
      barangay: 'BGC — 31 sqm, Taguig',
      city: 'Taguig',
    });
    assert.equal(cleaned.extractedSqm, 31);
    assert.ok(!/31\s*sqm/i.test(cleaned.barangay), `Expected sqm stripped from barangay, got "${cleaned.barangay}"`);
    assert.ok(!/31\s*sqm/i.test(cleaned.title), `Expected sqm stripped from title, got "${cleaned.title}"`);

    const fhHtml = `
      <div class="pc-card">
        <a class="pc-project" href="/project/one-uptown">One Uptown Residence</a>
        <div class="pc-body">
          <p class="pc-price">₱32,000</p>
          <a class="pc-title" href="/detail/1br-one-uptown-bgc-31sqm">1BR Condo for Rent in Salcedo — 31 sqm, Makati</a>
          <p class="pc-sub-text">1 Bedroom • Fully Furnished</p>
          <div aria-label="Bedrooms"><p class="pc-metric-val">1</p></div>
        </div>
      </div>`;
    const items = parseFilipinoHomesHtml(
      fhHtml,
      { location: 'Makati', maxBudgetPhp: 40000, unitType: 'any', portals: ['filipinohomes'] },
      MAKATI_CITY_INFO
    );
    assert.equal(items.length, 1);
    assert.equal(items[0].floorAreaSqm, 31);
    assert.ok(!/31\s*sqm/i.test(items[0].barangay));
    assert.ok(!/31\s*sqm/i.test(items[0].title));
  });

  it('normalizes Makati and NCR barangay-only strings into canonical city building preview keys', () => {
    assert.equal(computeBuildingPreviewKey('The Lerato', 'Bel-Air'), 'bldg:lerato:makati');
    assert.equal(computeBuildingPreviewKey('The Lerato', 'Bel-Air, Makati'), 'bldg:lerato:makati');
    assert.equal(computeBuildingPreviewKey('The Lerato', 'San Antonio'), 'bldg:lerato:makati');
    assert.equal(computeBuildingPreviewKey('Greenbelt Parkplace', 'San Lorenzo'), 'bldg:greenbeltparkplace:makati');
    assert.equal(computeBuildingPreviewKey('Avida Towers Centera', 'Pioneer'), 'bldg:centera:mandaluyong');
    assert.equal(computeBuildingPreviewKey('Blue Residences', 'Loyola Heights'), 'bldg:blue:quezon_city');
  });

  it('rejects Google Places stub sublocality tokens like "Brgy" and preserves clean barangay hints', () => {
    assert.equal(sanitizeResolvedSublocality('Brgy'), '');
    assert.equal(sanitizeResolvedSublocality('Brgy.'), '');
    assert.equal(sanitizeResolvedSublocality('Barangay'), '');
    assert.equal(sanitizeResolvedSublocality('District I'), '');
    assert.equal(sanitizeResolvedSublocality('Bel-Air'), 'Bel-Air');

    assert.equal(
      resolveCleanBarangayLabel('Brgy', 'Makati', 'Bel-Air, Makati', '7232 Malugay, Brgy, Makati'),
      'Bel-Air, Makati'
    );
    assert.equal(
      resolveCleanBarangayLabel('Brgy', 'Makati', 'Bel-Air', '7232 Malugay, Brgy, Makati'),
      'Bel-Air, Makati'
    );
    assert.equal(
      resolveCleanBarangayLabel('Brgy', 'Makati', '', '7232 Malugay, Brgy, Makati'),
      'Makati'
    );
    assert.equal(
      resolveCleanBarangayLabel('Salcedo Village', 'Makati', 'Bel-Air, Makati'),
      'Salcedo Village, Makati'
    );
  });
});
