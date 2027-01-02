import type { NearbyPlaceItem } from './scoring.ts';

export type NearbyCategory = NearbyPlaceItem['category'];

export const CATEGORY_MAP_QUOTAS: Partial<Record<NearbyCategory, number>> = {
  transit: 6,
  grocery: 6,
  pharmacy: 5,
  convenience: 5,
  hospital: 4,
  water: 4,
  laundry: 4,
  gym: 4,
  park: 4,
};

const CATEGORY_ORDER: NearbyCategory[] = [
  'transit',
  'grocery',
  'pharmacy',
  'convenience',
  'hospital',
  'water',
  'laundry',
  'gym',
  'park',
];

export function haversineMetersSimple(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Deduplicates nearby places and selects a category-balanced, spatially diverse set
 * so dense urban cores never starve out outer-ring anchors or transit stations.
 */
export function selectBalancedNearbyPlaces(
  places: NearbyPlaceItem[],
  maxTotal = 42
): NearbyPlaceItem[] {
  const seenIds = new Set<string>();
  const seenNameCoord = new Set<string>();
  const deduped: NearbyPlaceItem[] = [];

  for (const place of places) {
    if (!place || typeof place.lat !== 'number' || typeof place.lng !== 'number') continue;
    const normName = (place.name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    const coordKey = `${normName}:${place.lat.toFixed(4)},${place.lng.toFixed(4)}`;
    if ((place.id && seenIds.has(place.id)) || (normName && seenNameCoord.has(coordKey))) {
      continue;
    }
    if (place.id) seenIds.add(place.id);
    if (normName) seenNameCoord.add(coordKey);
    deduped.push(place);
  }

  const byCategory: Record<string, NearbyPlaceItem[]> = {};
  for (const cat of CATEGORY_ORDER) byCategory[cat] = [];
  for (const place of deduped) {
    if (!byCategory[place.category]) byCategory[place.category] = [];
    byCategory[place.category].push(place);
  }

  const selected: NearbyPlaceItem[] = [];
  const MIN_SAME_CATEGORY_SPREAD_M = 140;

  for (const cat of CATEGORY_ORDER) {
    const items = (byCategory[cat] || []).slice().sort((a, b) => a.distanceMeters - b.distanceMeters);
    const quota = CATEGORY_MAP_QUOTAS[cat] ?? 4;
    if (items.length === 0) continue;

    const picked: NearbyPlaceItem[] = [];
    const remaining: NearbyPlaceItem[] = [];

    // Always keep the closest 2 anchors per category so scorecard anchors are guaranteed visible
    for (const item of items) {
      if (picked.length < Math.min(2, quota)) {
        picked.push(item);
      } else {
        remaining.push(item);
      }
    }

    // For remaining slots, prefer anchors spread >= 140m from already-picked anchors of the same category
    const deferred: NearbyPlaceItem[] = [];
    for (const candidate of remaining) {
      if (picked.length >= quota) break;
      const tooClose = picked.some(
        (p) => haversineMetersSimple(p.lat, p.lng, candidate.lat, candidate.lng) < MIN_SAME_CATEGORY_SPREAD_M
      );
      if (!tooClose) {
        picked.push(candidate);
      } else {
        deferred.push(candidate);
      }
    }

    // Backfill any unused quota with closest deferred items
    for (const candidate of deferred) {
      if (picked.length >= quota) break;
      picked.push(candidate);
    }

    selected.push(...picked);
  }

  return selected
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, maxTotal);
}

export interface MapMarkerCluster {
  id: string;
  lat: number;
  lng: number;
  displayLat: number;
  displayLng: number;
  places: NearbyPlaceItem[];
  isCluster: boolean;
  maxSpreadMeters: number;
  categories: NearbyCategory[];
}

function latLngToWorldPixels(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = 256 * Math.pow(2, zoom);
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPixelsToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = 256 * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

/**
 * Zoom-aware screen-space clustering for nearby map pins.
 * Prevents marker pile-ups ("pin soup") and gently offsets any pin/cluster
 * sitting directly underneath the evaluated unit marker.
 */
export function clusterNearbyPlaces(
  places: NearbyPlaceItem[],
  zoom: number,
  unitCenter?: { lat: number; lng: number } | null,
  clusterRadiusPx = 38
): MapMarkerCluster[] {
  if (places.length === 0) return [];

  const clampedZoom = Math.max(10, Math.min(20, Number.isFinite(zoom) ? zoom : 15));
  const sorted = places.slice().sort((a, b) => a.distanceMeters - b.distanceMeters);

  interface WorkingCluster {
    members: NearbyPlaceItem[];
    sumLat: number;
    sumLng: number;
    px: number;
    py: number;
  }

  const working: WorkingCluster[] = [];

  for (const place of sorted) {
    const pt = latLngToWorldPixels(place.lat, place.lng, clampedZoom);
    let bestCluster: WorkingCluster | null = null;
    let bestDistSq = clusterRadiusPx * clusterRadiusPx;

    for (const cluster of working) {
      const dx = pt.x - cluster.px;
      const dy = pt.y - cluster.py;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        bestCluster = cluster;
      }
    }

    if (bestCluster) {
      bestCluster.members.push(place);
      bestCluster.sumLat += place.lat;
      bestCluster.sumLng += place.lng;
      const avgLat = bestCluster.sumLat / bestCluster.members.length;
      const avgLng = bestCluster.sumLng / bestCluster.members.length;
      const avgPt = latLngToWorldPixels(avgLat, avgLng, clampedZoom);
      bestCluster.px = avgPt.x;
      bestCluster.py = avgPt.y;
    } else {
      working.push({
        members: [place],
        sumLat: place.lat,
        sumLng: place.lng,
        px: pt.x,
        py: pt.y,
      });
    }
  }

  const centerPx = unitCenter
    ? latLngToWorldPixels(unitCenter.lat, unitCenter.lng, clampedZoom)
    : null;
  const MIN_UNIT_CLEARANCE_PX = 34;

  return working.map((cluster, idx) => {
    const lat = cluster.sumLat / cluster.members.length;
    const lng = cluster.sumLng / cluster.members.length;

    let displayLat = lat;
    let displayLng = lng;

    // Gently clear the center unit pin so markers right inside the condo footprint remain clickable
    if (centerPx) {
      const dx = cluster.px - centerPx.x;
      const dy = cluster.py - centerPx.y;
      const distPx = Math.hypot(dx, dy);
      if (distPx < MIN_UNIT_CLEARANCE_PX) {
        const angle = distPx > 1 ? Math.atan2(dy, dx) : Math.PI * 0.25 + idx * 0.9;
        const nudged = worldPixelsToLatLng(
          centerPx.x + Math.cos(angle) * MIN_UNIT_CLEARANCE_PX,
          centerPx.y + Math.sin(angle) * MIN_UNIT_CLEARANCE_PX,
          clampedZoom
        );
        displayLat = nudged.lat;
        displayLng = nudged.lng;
      }
    }

    let maxSpreadMeters = 0;
    for (let i = 0; i < cluster.members.length; i += 1) {
      for (let j = i + 1; j < cluster.members.length; j += 1) {
        const d = haversineMetersSimple(
          cluster.members[i].lat,
          cluster.members[i].lng,
          cluster.members[j].lat,
          cluster.members[j].lng
        );
        if (d > maxSpreadMeters) maxSpreadMeters = d;
      }
    }

    const categories = Array.from(new Set(cluster.members.map((m) => m.category)));
    const isCluster = cluster.members.length > 1;
    const id = isCluster
      ? `cluster_${cluster.members.map((m) => m.id).slice(0, 3).join('_')}_${cluster.members.length}`
      : cluster.members[0].id;

    return {
      id,
      lat,
      lng,
      displayLat,
      displayLng,
      places: cluster.members,
      isCluster,
      maxSpreadMeters,
      categories,
    };
  });
}

export function computeCircleNorthLabelPosition(
  centerLat: number,
  centerLng: number,
  radiusMeters = 1000
): { lat: number; lng: number } {
  return {
    lat: centerLat + radiusMeters / 111320,
    lng: centerLng,
  };
}
