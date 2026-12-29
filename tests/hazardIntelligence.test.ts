import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyDeepSpatialEvidenceToProfile,
  buildCleanCitation,
  buildDeterministicHazardProfile,
  classifyElevationBasin,
  computeWestValleyFaultProximity,
  detectFiberAndIndoorSignal,
  extractAreaQueryTerms,
  isActiveConstructionDisruptionHeadline,
  isConfirmedFloodHeadline,
  isConfirmedStructuralFireHeadline,
  isConfirmedUtilityOutageHeadline,
  isGeographicallyRelevantHeadline,
  lookupNoahFloodBaseline,
  normalizeNewsSourceName,
  parseGoogleNewsRssXml,
  parseOverpassSpatialElements,
  stripPublisherSuffix,
  type DeepSpatialEvidence,
  type DirectPhEvidenceBundle,
} from '../server/hazardIntelligence';

describe('Direct PH Hazard & ISP Intelligence (server/hazardIntelligence.ts)', () => {
  it('computes accurate PHIVOLCS West Valley Fault proximity tiers across Metro Manila landmarks', () => {
    // Eastwood / Libis sits right along the West Valley Fault trace (< 200m)
    const eastwood = computeWestValleyFaultProximity(14.6095, 121.0798);
    assert.equal(eastwood.tier, 'lt_200m');
    assert.ok(eastwood.distanceMeters < 200);

    // Valle Verde / Ugong Pasig (~500m from C5 fault segment) -> 200m_to_1km
    const valleVerde = computeWestValleyFaultProximity(14.582, 121.07);
    assert.equal(valleVerde.tier, '200m_to_1km');
    assert.ok(valleVerde.distanceMeters >= 200 && valleVerde.distanceMeters <= 1000);

    // Highway Hills Mandaluyong (~2.4km west of fault) -> gt_1km
    const mandaluyong = computeWestValleyFaultProximity(14.5764, 121.0507);
    assert.equal(mandaluyong.tier, 'gt_1km');
    assert.ok(mandaluyong.distanceMeters > 1000);

    // Legazpi Village Makati (>4km west of fault) -> gt_1km
    const makati = computeWestValleyFaultProximity(14.554, 121.0185);
    assert.equal(makati.tier, 'gt_1km');
    assert.ok(makati.distanceMeters > 3000);
  });

  it('classifies Metro Manila UP NOAH barangay flood baselines cleanly', () => {
    assert.equal(lookupNoahFloodBaseline('Fort Bonifacio, Taguig', 'High Street, BGC').tier, 'low');
    assert.equal(lookupNoahFloodBaseline('Legazpi Village, Makati', 'Rada St, Makati').tier, 'low');
    assert.equal(lookupNoahFloodBaseline('Highway Hills, Mandaluyong', 'EDSA cor Reliance St').tier, 'medium');
    assert.equal(lookupNoahFloodBaseline('Sampaloc, Manila', 'España Blvd, Manila').tier, 'high');
    assert.equal(lookupNoahFloodBaseline('Tumana, Marikina', 'J.P. Rizal St, Marikina').tier, 'high');
  });

  it('parses Google News PH RSS XML and filters out old, false-alarm, and non-structural fire headlines', () => {
    const recentDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toUTCString();
    const staleDate = new Date('2019-01-10T08:00:00Z').toUTCString();
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <item>
          <title>2nd alarm residential fire hits Barangay Highway Hills in Mandaluyong - GMA News</title>
          <link>https://news.google.com/rss/articles/sample1</link>
          <pubDate>${recentDate}</pubDate>
          <source>GMA News Online</source>
        </item>
        <item>
          <title>Grass fire &amp; negative alarm reported near vacant lot</title>
          <link>https://news.google.com/rss/articles/sample2</link>
          <pubDate>${recentDate}</pubDate>
          <source>Inquirer</source>
        </item>
        <item>
          <title>Old 2019 fire in Mandaluyong</title>
          <link>https://news.google.com/rss/articles/sample3</link>
          <pubDate>${staleDate}</pubDate>
          <source>Philstar</source>
        </item>
      </channel></rss>`;

    const items = parseGoogleNewsRssXml(sampleXml, 36);
    assert.equal(items.length, 2); // Stale 2019 item filtered out
    assert.equal(items[0].source, 'GMA News Online');
    assert.equal(isConfirmedStructuralFireHeadline(items[0].title), true);
    assert.equal(isConfirmedStructuralFireHeadline(items[1].title), false);
    assert.equal(isConfirmedStructuralFireHeadline('BFP conducts Fire Prevention Month fire drill'), false);
    assert.equal(isConfirmedStructuralFireHeadline('Employee fired from Makati office'), false);
  });

  it('extracts Fiber ISPs and indoor mobile signal from Google Reviews and Metro Manila Condo Fiber Registry', () => {
    const detected = detectFiberAndIndoorSignal(
      'Avida Towers Centera',
      'Highway Hills, Mandaluyong',
      'EDSA cor Reliance St, Mandaluyong',
      [
        {
          rating: 4,
          publishedWithin12Months: true,
          text: 'Fast PLDT and Converge fiber here, though hallway has weak cell signal.',
          redFlagsMatched: [],
          greenFlagsMatched: [],
        },
      ]
    );

    assert.equal(detected.fiberChecked, true);
    assert.ok(detected.fiberProviders.includes('PLDT Home Fibr'));
    assert.ok(detected.fiberProviders.includes('Converge ICT'));
    assert.ok(detected.fiberProviders.includes('Globe GFiber'));
    assert.equal(detected.indoorSignalTier, 'weak');
    assert.match(detected.fiberSourceNote, /resident reviews/i);
  });

  it('extracts clean barangay and city query terms from Metro Manila addresses', () => {
    const terms = extractAreaQueryTerms('Brgy. Highway Hills, Mandaluyong', 'EDSA, Mandaluyong, 1550 Metro Manila, Philippines');
    assert.equal(terms.primaryTerm, 'Highway Hills');
    assert.equal(terms.cityTerm, 'Mandaluyong');
  });

  it('builds a deterministic Direct PH hazard profile with flood escalation and high-alarm fire classification', () => {
    const evidence: DirectPhEvidenceBundle = {
      areaQueryLabel: 'Highway Hills, Mandaluyong',
      fault: computeWestValleyFaultProximity(14.5764, 121.0507),
      floodBaseline: lookupNoahFloodBaseline('Highway Hills, Mandaluyong', 'EDSA cor Reliance St'),
      fireNewsItems: [
        {
          title: '2nd alarm residential blaze hits Highway Hills Mandaluyong',
          link: 'https://news.google.com/rss/articles/fire-1',
          pubDate: new Date().toUTCString(),
          publishedAtMs: Date.now(),
          source: 'GMA News',
        },
      ],
      floodNewsItems: [],
      outageNewsItems: [
        {
          title: 'Meralco announces scheduled power interruption in Mandaluyong',
          link: 'https://news.google.com/rss/articles/meralco-1',
          pubDate: new Date().toUTCString(),
          publishedAtMs: Date.now(),
          source: 'ABS-CBN News',
        },
      ],
      constructionNewsItems: [],
      txtfireItems: [],
      fiber: detectFiberAndIndoorSignal('Avida Towers Centera', 'Highway Hills, Mandaluyong', 'EDSA'),
      citations: [{ title: '[Fire · GMA News] 2nd alarm residential blaze', url: 'https://news.google.com/rss/articles/fire-1' }],
    };

    const profile = buildDeterministicHazardProfile(evidence, []);
    assert.equal(profile.dataSourceMode, 'direct_ph');
    assert.equal(profile.faultProximityTier, 'gt_1km');
    assert.ok((profile.faultDistanceMeters ?? 0) > 1000);
    assert.equal(profile.fireRiskTier, 'high'); // 2nd alarm escalates to high
    assert.equal(profile.fireIncidentCount36m, 1);
    assert.equal(profile.utilityOutageClusters, 1);
    assert.equal(profile.fiberChecked, true);
    assert.equal(profile.hazardCitations.length, 1);
  });

  it('classifies Open-Meteo 5-point elevation grids into elevated ridges vs low-lying flood basins', () => {
    const bgcRidge = classifyElevationBasin([24, 23, 25, 24, 22]);
    assert.equal(bgcRidge.elevationMeters, 24);
    assert.equal(bgcRidge.isLowLyingBasin, false);

    const manilaLowland = classifyElevationBasin([2.5, 4, 3.5, 4, 3]);
    assert.equal(manilaLowland.elevationMeters, 2.5);
    assert.equal(manilaLowland.isLowLyingBasin, true);

    const localBowl = classifyElevationBasin([10, 15, 16, 15, 14]);
    assert.equal(localBowl.basinDipMeters, 5);
    assert.equal(localBowl.isLowLyingBasin, true);
  });

  it('parses OSM Overpass elements for nearest waterway, fire station, arterial road, and narrow alleys', () => {
    const lat = 14.554;
    const lng = 121.0185;
    const summary = parseOverpassSpatialElements(
      [
        {
          type: 'way',
          id: 1,
          center: { lat: 14.555, lon: 121.0185 },
          tags: { waterway: 'canal', name: 'Estero de Tripa de Gallina' },
        },
        {
          type: 'node',
          id: 2,
          lat: 14.560,
          lon: 121.020,
          tags: { amenity: 'fire_station', name: 'Makati Central Fire Station' },
        },
        {
          type: 'way',
          id: 3,
          center: { lat: 14.5545, lon: 121.019 },
          tags: { highway: 'primary', name: 'Ayala Avenue' },
        },
        {
          type: 'way',
          id: 4,
          center: { lat: 14.5541, lon: 121.0186 },
          tags: { highway: 'service', width: '3.2' },
        },
      ],
      lat,
      lng
    );

    assert.equal(summary.nearestWaterway?.name, 'Estero de Tripa de Gallina');
    assert.ok((summary.nearestWaterway?.distanceMeters ?? 999) < 200);
    assert.equal(summary.nearestFireStation?.name, 'Makati Central Fire Station');
    assert.ok((summary.nearestFireStation?.distanceMeters ?? 9999) < 1000);
    assert.equal(summary.nearestMajorRoad?.name, 'Ayala Avenue');
    assert.equal(summary.narrowServiceRoadCount, 1);
  });

  it('enriches a Direct PH profile with Deep Spatial elevation, OSM proximity, and building RSS citations', () => {
    const baseEvidence: DirectPhEvidenceBundle = {
      areaQueryLabel: 'Legazpi Village, Makati',
      fault: computeWestValleyFaultProximity(14.554, 121.0185),
      floodBaseline: lookupNoahFloodBaseline('Legazpi Village, Makati', 'Rada St, Makati'),
      fireNewsItems: [],
      floodNewsItems: [],
      outageNewsItems: [],
      constructionNewsItems: [],
      txtfireItems: [],
      fiber: detectFiberAndIndoorSignal('Sample Tower', 'Legazpi Village, Makati', 'Rada St'),
      citations: [],
    };
    const baseline = buildDeterministicHazardProfile(baseEvidence, []);
    const spatial: DeepSpatialEvidence = {
      elevation: classifyElevationBasin([2.2, 7.2, 7.0, 6.8, 7.0]),
      overpass: {
        nearestWaterway: { name: 'Estero Creek', distanceMeters: 110, kind: 'canal' },
        nearestFireStation: { name: 'Makati Fire Sub-Station', distanceMeters: 620 },
        nearestMajorRoad: { name: 'Gil Puyat Ave', distanceMeters: 180, highway: 'primary' },
        narrowServiceRoadCount: 0,
      },
      buildingNewsItems: [
        {
          title: 'Sample Tower adds Converge and Sky Fiber lines',
          link: 'https://news.google.com/rss/articles/bldg-1',
          pubDate: new Date().toUTCString(),
          publishedAtMs: Date.now(),
          source: 'PH Tech',
        },
      ],
      citations: [
        {
          title: '[Building · PH Tech] Sample Tower adds Converge and Sky Fiber lines',
          url: 'https://news.google.com/rss/articles/bldg-1',
        },
      ],
    };

    const enriched = applyDeepSpatialEvidenceToProfile(baseline, spatial, 'deep_spatial_verified');
    assert.equal(enriched.dataSourceMode, 'deep_spatial_verified');
    assert.equal(enriched.floodRiskTier, 'medium'); // Low baseline escalated conservatively due to <=3m & <=150m waterway
    assert.equal(enriched.siteElevationMeters, 2.2);
    assert.equal(enriched.nearestWaterway?.name, 'Estero Creek');
    assert.equal(enriched.nearestFireStation?.name, 'Makati Fire Sub-Station');
    assert.ok(enriched.fiberProviders.includes('Sky Fiber'));
    assert.equal(enriched.hazardCitations.length, 1);
  });

  it('rejects dining, lifestyle, PPP seminar, and halted-project false positives while accepting genuine PH incidents', () => {
    // Exact screenshot false positives MUST be rejected
    assert.equal(
      isConfirmedStructuralFireHeadline('Brasa Martinez plays with fire - Philstar Life', 'Philstar Life'),
      false
    );
    assert.equal(
      isConfirmedStructuralFireHeadline(
        'Liyab in BGC: A Filipino-Forward Tasting Menu Shaped by Fire and Intention - Philippine Primer',
        'Philippine Primer'
      ),
      false
    );
    assert.equal(
      isConfirmedStructuralFireHeadline('Chef brings wood-fired dining to Makati', 'Inquirer'),
      false
    );
    assert.equal(
      isConfirmedUtilityOutageHeadline(
        'PPP Center conducts Knowledge Session on PPP Code and IRR for Manila Water - (PPP) Center of the Philippines',
        '(PPP) Center of the Philippines'
      ),
      false
    );
    assert.equal(
      isConfirmedUtilityOutageHeadline('Meralco posts higher Q3 core net income - BusinessWorld', 'BusinessWorld'),
      false
    );
    assert.equal(
      isActiveConstructionDisruptionHeadline('MAP: Makati Subway Project - Rappler', 'Rappler'),
      false
    );
    assert.equal(
      isActiveConstructionDisruptionHeadline('Makati Subway project halted amid territorial dispute - Philstar', 'Philstar'),
      false
    );
    assert.equal(
      isConfirmedFloodHeadline('Senate probes flood control budget in Metro Manila - Inquirer', 'Inquirer'),
      false
    );

    // Genuine Metro Manila incidents MUST still pass
    assert.equal(
      isConfirmedStructuralFireHeadline(
        '2nd alarm residential fire hits Barangay Guadalupe Nuevo in Makati - GMA News',
        'GMA News'
      ),
      true
    );
    assert.equal(
      isConfirmedStructuralFireHeadline('Sunog sumiklab sa condominium sa BGC Taguig - ABS-CBN News', 'ABS-CBN News'),
      true
    );
    assert.equal(
      isConfirmedUtilityOutageHeadline(
        'Meralco announces scheduled power interruption in Makati and Taguig this weekend - ABS-CBN News',
        'ABS-CBN News'
      ),
      true
    );
    assert.equal(
      isConfirmedUtilityOutageHeadline(
        'Maynilad warns of rotational water service interruption in Parañaque - GMA News',
        'GMA News'
      ),
      true
    );
    assert.equal(
      isActiveConstructionDisruptionHeadline(
        'MMDA announces weekend road reblocking and lane closure along EDSA Guadalupe - Philstar',
        'Philstar'
      ),
      true
    );
    assert.equal(
      isConfirmedFloodHeadline('Waist-deep flood leaves España Blvd impassable after heavy rain - Inquirer', 'Inquirer'),
      true
    );
  });

  it('enforces geographic relevance and sanitizes citation titles without mid-word truncation or duplicate publishers', () => {
    // Geographic relevance prevents BGC/Makati/Manila cross-leakage
    assert.equal(
      isGeographicallyRelevantHeadline('2nd alarm fire hits Guadalupe, Makati', 'Guadalupe', 'Makati'),
      true
    );
    assert.equal(
      isGeographicallyRelevantHeadline('2nd alarm fire hits BGC, Taguig', 'Fort Bonifacio', 'Taguig'),
      true
    );
    assert.equal(
      isGeographicallyRelevantHeadline('2nd alarm fire hits BGC, Taguig', 'Legazpi Village', 'Makati'),
      false
    );
    // "Metro Manila" alone does not match Manila City
    assert.equal(
      isGeographicallyRelevantHeadline('Power outage hits parts of Metro Manila', 'Sampaloc', 'Manila'),
      false
    );

    // Outlet normalization & publisher suffix stripping
    assert.equal(
      normalizeNewsSourceName('(PPP) Center of the Philippines'),
      'PPP Center of the Philippines'
    );
    assert.equal(
      stripPublisherSuffix(
        'Meralco announces scheduled power interruption in Legazpi Village, Makati for transformer upgrade work - GMA News Online',
        'GMA News Online'
      ),
      'Meralco announces scheduled power interruption in Legazpi Village, Makati for transformer upgrade work'
    );

    // Full unwrapped citation (even >110 chars) with clean metadata and zero mid-word slicing
    const longTitle =
      'Bureau of Fire Protection responds to 2nd alarm residential blaze affecting several apartment units along Chino Roces Avenue in Makati City - Philippine Daily Inquirer';
    const cite = buildCleanCitation('fire', {
      title: longTitle,
      link: 'https://news.google.com/rss/articles/long-fire',
      source: 'Philippine Daily Inquirer',
      publishedAtMs: Date.UTC(2026, 2, 15),
    });
    assert.equal(cite.category, 'fire');
    assert.equal(cite.source, 'Philippine Daily Inquirer');
    assert.equal(cite.publishedDate, 'Mar 2026');
    assert.ok(cite.title.length > 110); // Never truncated at 110 chars
    assert.ok(!cite.title.includes('Philippine Daily Inquirer')); // No duplicate publisher suffix
    assert.ok(cite.title.endsWith('Makati City'));
  });
});
