import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clusterNearbyPlaces,
  computeCircleNorthLabelPosition,
  haversineMetersSimple,
  selectBalancedNearbyPlaces,
} from '../src/lib/mapUtils';
import type { NearbyPlaceItem } from '../src/lib/scoring';

function makePlace(
  id: string,
  category: NearbyPlaceItem['category'],
  lat: number,
  lng: number,
  distanceMeters: number,
  name?: string
): NearbyPlaceItem {
  return {
    id,
    name: name || `${category}_${id}`,
    category,
    lat,
    lng,
    distanceMeters,
    walkMinutes: Math.max(1, Math.round(distanceMeters / 78)),
  };
}

describe('Map Explorer Coverage & Clustering Utilities (src/lib/mapUtils.ts)', () => {
  const CENTER = { lat: 14.5608, lng: 121.0155 }; // The Lerato / Bel-Air, Makati

  it('prevents dense close-in categories from starving out transit, outer-ring anchors, and 2 km hospitals', () => {
    const places: NearbyPlaceItem[] = [];

    // 18 convenience stores packed right inside the condo block (50m–220m)
    for (let i = 0; i < 18; i += 1) {
      places.push(
        makePlace(
          `conv_${i}`,
          'convenience',
          CENTER.lat + 0.0002 + i * 0.00005,
          CENTER.lng + 0.0001,
          50 + i * 10
        )
      );
    }

    // Add outer-ring convenience store at 600m (spatial spread candidate)
    places.push(makePlace('conv_outer', 'convenience', CENTER.lat + 0.0054, CENTER.lng, 600));

    // Add transit stations at 450m and 780m (e.g., PNR Buendia, bus hub)
    places.push(makePlace('pnr_buendia', 'transit', CENTER.lat - 0.0038, CENTER.lng - 0.001, 450, 'PNR Buendia'));
    places.push(makePlace('ayala_bus', 'transit', CENTER.lat + 0.002, CENTER.lng + 0.006, 720, 'Ayala Ave Bus Stop'));

    // Add pharmacy, grocery, park, water, and a 1.35 km hospital
    places.push(makePlace('mercury', 'pharmacy', CENTER.lat + 0.003, CENTER.lng + 0.002, 390, 'Mercury Drug'));
    places.push(makePlace('rustans', 'grocery', CENTER.lat - 0.002, CENTER.lng + 0.004, 480, 'Marketplace'));
    places.push(makePlace('salcedo_park', 'park', CENTER.lat + 0.0025, CENTER.lng + 0.0055, 650, 'Jaime Velasquez Park'));
    places.push(makePlace('water_1', 'water', CENTER.lat - 0.0025, CENTER.lng - 0.0025, 390, 'Crystal Clear'));
    places.push(makePlace('makati_med', 'hospital', CENTER.lat - 0.001, CENTER.lng + 0.012, 1350, 'Makati Medical Center'));

    // Duplicate of PNR Buendia by ID and by same name+coords
    places.push(makePlace('pnr_buendia', 'transit', CENTER.lat - 0.0038, CENTER.lng - 0.001, 450, 'PNR Buendia'));
    places.push(makePlace('pnr_dup2', 'transit', CENTER.lat - 0.00381, CENTER.lng - 0.00101, 452, 'PNR Buendia'));

    const balanced = selectBalancedNearbyPlaces(places, 42);

    const convSelected = balanced.filter((p) => p.category === 'convenience');
    const transitSelected = balanced.filter((p) => p.category === 'transit');
    const hospitalSelected = balanced.filter((p) => p.category === 'hospital');

    // Convenience stores capped at quota (5) AND includes the spatially spread outer-ring store
    assert.equal(convSelected.length, 5);
    assert.ok(convSelected.some((p) => p.id === 'conv_outer'), 'Should preserve outer-ring spatial diversity');

    // Transit stations deduplicated and preserved
    assert.equal(transitSelected.length, 2);
    assert.ok(transitSelected.some((p) => p.id === 'pnr_buendia'));

    // Pharmacy, grocery, park, water, and 2 km hospital all preserved
    assert.ok(balanced.some((p) => p.id === 'mercury'));
    assert.ok(balanced.some((p) => p.id === 'rustans'));
    assert.ok(balanced.some((p) => p.id === 'salcedo_park'));
    assert.ok(balanced.some((p) => p.id === 'water_1'));
    assert.equal(hospitalSelected.length, 1);
    assert.equal(hospitalSelected[0].id, 'makati_med');
  });

  it('clusters overlapping pins at neighborhood zoom, separates them when zoomed in, and clears the center unit pin', () => {
    const places: NearbyPlaceItem[] = [
      // Three places stacked right at the condo building footprint (~0–15m apart)
      makePlace('a1', 'grocery', CENTER.lat, CENTER.lng, 5, 'Ground Floor Mart'),
      makePlace('a2', 'gym', CENTER.lat + 0.00005, CENTER.lng + 0.00005, 8, 'Condo Gym'),
      makePlace('a3', 'convenience', CENTER.lat - 0.00004, CENTER.lng + 0.00003, 12, '7-Eleven'),
      // Two places ~80m apart across the street (cluster at zoom 14, split at zoom 17)
      makePlace('b1', 'pharmacy', CENTER.lat + 0.003, CENTER.lng + 0.003, 460, 'Pharmacy A'),
      makePlace('b2', 'laundry', CENTER.lat + 0.0036, CENTER.lng + 0.0033, 520, 'Laundry B'),
      // Distant transit stop (~700m away — always standalone)
      makePlace('t1', 'transit', CENTER.lat - 0.0055, CENTER.lng - 0.003, 690, 'PNR Buendia'),
    ];

    // At zoom 14: condo block collapses into 1 cluster, across-street pair collapses into 1 cluster, transit stays standalone
    const z14 = clusterNearbyPlaces(places, 14, CENTER);
    assert.equal(z14.length, 3);

    const condoCluster = z14.find((c) => c.places.some((p) => p.id === 'a1'));
    assert.ok(condoCluster);
    assert.equal(condoCluster.isCluster, true);
    assert.equal(condoCluster.places.length, 3);
    assert.ok(condoCluster.maxSpreadMeters <= 35, 'Same-building anchors should have <=35m spread');
    // Display position should be nudged away from the center unit pin so it isn't hidden behind it
    const nudgeDist = haversineMetersSimple(
      CENTER.lat,
      CENTER.lng,
      condoCluster.displayLat,
      condoCluster.displayLng
    );
    assert.ok(nudgeDist >= 100, `Expected unit-pin clearance nudge at zoom 14, got ${nudgeDist}m`);

    // At zoom 17: the 80m-apart pair splits into separate standalone markers while the 0-15m condo stack remains clustered
    const z17 = clusterNearbyPlaces(places, 17, CENTER);
    const b1Marker = z17.find((c) => c.places.length === 1 && c.places[0].id === 'b1');
    const b2Marker = z17.find((c) => c.places.length === 1 && c.places[0].id === 'b2');
    assert.ok(b1Marker && b2Marker, '80m-apart places should split into standalone markers at zoom 17');
  });

  it('positions the 1 km ring label accurately at the northern crown of the circle', () => {
    const pos = computeCircleNorthLabelPosition(CENTER.lat, CENTER.lng, 1000);
    assert.equal(pos.lng, CENTER.lng);
    const dist = haversineMetersSimple(CENTER.lat, CENTER.lng, pos.lat, pos.lng);
    assert.ok(dist >= 980 && dist <= 1020, `Expected ~1000m north, got ${dist}m`);
  });
});
