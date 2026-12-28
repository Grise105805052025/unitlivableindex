import fs from 'fs';
import path from 'path';

const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const INDEX_PATH = path.join(CACHE_DIR, 'sakay-gtfs-index.json');
const SAKAY_GTFS_BASE = 'https://raw.githubusercontent.com/sakayph/gtfs/master';
const INDEX_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

type TransitMode = 'rail' | 'bus' | 'jeepney';

interface CompactRoute {
  key: string; // normalized corridor key (dedupes inbound/outbound directions)
  name: string;
  mode: TransitMode;
}

interface CompactStop {
  lat: number;
  lng: number;
  routes: number[]; // indices into SakayGtfsIndex.routes
}

interface SakayGtfsIndex {
  builtAt: string;
  expiresAt: string;
  routes: CompactRoute[];
  stops: CompactStop[];
}

export interface SakayRouteCoverageResult {
  routesWithinWalk: number;
  routesInBarangay: number;
  modesWithinWalk: number;
  sampleRouteNames: string[];
  source: 'sakay_gtfs';
}

let cachedIndex: SakayGtfsIndex | null = null;
let loadingPromise: Promise<SakayGtfsIndex | null> | null = null;
let lastFailedAttemptMs = 0;
const RETRY_COOLDOWN_MS = 5 * 60 * 1000;

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function classifyMode(routeTypeRaw: string, routeId: string, agencyId: string, name: string): TransitMode {
  const rt = Number(routeTypeRaw);
  const upper = `${routeId} ${agencyId} ${name}`.toUpperCase();
  if (rt === 0 || rt === 1 || rt === 2 || /\b(LRT|MRT|PNR|LRTA|MRTC)\b/.test(upper)) {
    return 'rail';
  }
  if (upper.includes('PUJ') || upper.includes('JEEP')) {
    return 'jeepney';
  }
  return 'bus';
}

function normalizeCorridorKey(name: string, mode: TransitMode): string {
  const cleaned = name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = cleaned.split(' ').filter((t) => t.length >= 2).sort();
  return `${mode}:${tokens.slice(0, 6).join('_') || cleaned}`;
}

function loadIndexFromDisk(): SakayGtfsIndex | null {
  try {
    if (!fs.existsSync(INDEX_PATH)) return null;
    const raw = fs.readFileSync(INDEX_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as SakayGtfsIndex;
    if (
      !parsed ||
      !Array.isArray(parsed.routes) ||
      !Array.isArray(parsed.stops) ||
      parsed.stops.length === 0 ||
      Date.parse(parsed.expiresAt) <= Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 10000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
    return await resp.text();
  } finally {
    clearTimeout(timer);
  }
}

async function buildSakayIndexFromGitHub(): Promise<SakayGtfsIndex> {
  const [routesCsv, tripsCsv, stopsCsv, stopTimesCsv] = await Promise.all([
    fetchTextWithTimeout(`${SAKAY_GTFS_BASE}/routes.txt`, 12000),
    fetchTextWithTimeout(`${SAKAY_GTFS_BASE}/trips.txt`, 12000),
    fetchTextWithTimeout(`${SAKAY_GTFS_BASE}/stops.txt`, 12000),
    fetchTextWithTimeout(`${SAKAY_GTFS_BASE}/stop_times.txt`, 15000),
  ]);

  // 1. Parse routes.txt and collapse bidirectional duplicates into distinct corridors
  const routesLines = routesCsv.split(/\r?\n/).filter(Boolean);
  const rHeader = parseCsvLine(routesLines[0] || '');
  const idxRouteId = rHeader.indexOf('route_id');
  const idxShort = rHeader.indexOf('route_short_name');
  const idxLong = rHeader.indexOf('route_long_name');
  const idxType = rHeader.indexOf('route_type');
  const idxAgency = rHeader.indexOf('agency_id');

  const routeKeyToCompactIdx = new Map<string, number>();
  const compactRoutes: CompactRoute[] = [];
  const rawRouteIdToCompactIdx = new Map<string, number>();

  for (let i = 1; i < routesLines.length; i++) {
    const cols = parseCsvLine(routesLines[i]);
    const routeId = cols[idxRouteId]?.trim();
    if (!routeId) continue;
    const shortName = cols[idxShort]?.trim() || '';
    const longName = cols[idxLong]?.trim() || '';
    const displayName = shortName || longName || routeId;
    const mode = classifyMode(cols[idxType] || '3', routeId, cols[idxAgency] || '', displayName);
    const key = normalizeCorridorKey(displayName, mode);

    let compactIdx = routeKeyToCompactIdx.get(key);
    if (compactIdx === undefined) {
      compactIdx = compactRoutes.length;
      routeKeyToCompactIdx.set(key, compactIdx);
      compactRoutes.push({ key, name: displayName.slice(0, 80), mode });
    }
    rawRouteIdToCompactIdx.set(routeId, compactIdx);
  }

  // 2. Parse trips.txt -> trip_id to compactRouteIdx
  const tripsLines = tripsCsv.split(/\r?\n/).filter(Boolean);
  const tHeader = parseCsvLine(tripsLines[0] || '');
  const idxTripId = tHeader.indexOf('trip_id');
  const idxTripRouteId = tHeader.indexOf('route_id');
  const tripToRouteIdx = new Map<string, number>();
  for (let i = 1; i < tripsLines.length; i++) {
    const cols = parseCsvLine(tripsLines[i]);
    const tripId = cols[idxTripId]?.trim();
    const rId = cols[idxTripRouteId]?.trim();
    if (!tripId || !rId) continue;
    const compactIdx = rawRouteIdToCompactIdx.get(rId);
    if (compactIdx !== undefined) {
      tripToRouteIdx.set(tripId, compactIdx);
    }
  }

  // 3. Parse stop_times.txt -> stop_id to Set<compactRouteIdx>
  const stopToRoutes = new Map<string, Set<number>>();
  const stLines = stopTimesCsv.split(/\r?\n/);
  const stHeader = parseCsvLine(stLines[0] || '');
  const idxStTrip = stHeader.indexOf('trip_id');
  const idxStStop = stHeader.indexOf('stop_id');
  for (let i = 1; i < stLines.length; i++) {
    const line = stLines[i];
    if (!line) continue;
    const cols = parseCsvLine(line);
    const tripId = cols[idxStTrip]?.trim();
    const stopId = cols[idxStStop]?.trim();
    if (!tripId || !stopId) continue;
    const rIdx = tripToRouteIdx.get(tripId);
    if (rIdx === undefined) continue;
    let set = stopToRoutes.get(stopId);
    if (!set) {
      set = new Set<number>();
      stopToRoutes.set(stopId, set);
    }
    set.add(rIdx);
  }

  // 4. Parse stops.txt and retain only stops that belong to at least 1 route
  const stopsLines = stopsCsv.split(/\r?\n/).filter(Boolean);
  const sHeader = parseCsvLine(stopsLines[0] || '');
  const idxStopId = sHeader.indexOf('stop_id');
  const idxLat = sHeader.indexOf('stop_lat');
  const idxLng = sHeader.indexOf('stop_lon');

  const compactStops: CompactStop[] = [];
  for (let i = 1; i < stopsLines.length; i++) {
    const cols = parseCsvLine(stopsLines[i]);
    const stopId = cols[idxStopId]?.trim();
    if (!stopId) continue;
    const routeSet = stopToRoutes.get(stopId);
    if (!routeSet || routeSet.size === 0) continue;
    const lat = Number(cols[idxLat]);
    const lng = Number(cols[idxLng]);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < 13.5 || lat > 15.5 || lng < 120.0 || lng > 122.0) {
      continue;
    }
    compactStops.push({
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      routes: Array.from(routeSet),
    });
  }

  const now = Date.now();
  const index: SakayGtfsIndex = {
    builtAt: new Date(now).toISOString(),
    expiresAt: new Date(now + INDEX_TTL_MS).toISOString(),
    routes: compactRoutes,
    stops: compactStops,
  };

  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(INDEX_PATH, JSON.stringify(index), 'utf-8');
  } catch (err) {
    console.warn('[transitStore] Could not cache Sakay.ph GTFS index:', err instanceof Error ? err.message : String(err));
  }

  return index;
}

export async function ensureSakayIndex(): Promise<SakayGtfsIndex | null> {
  if (cachedIndex && Date.parse(cachedIndex.expiresAt) > Date.now()) {
    return cachedIndex;
  }
  const disk = loadIndexFromDisk();
  if (disk) {
    cachedIndex = disk;
    return cachedIndex;
  }
  if (Date.now() - lastFailedAttemptMs < RETRY_COOLDOWN_MS) {
    return null;
  }
  if (!loadingPromise) {
    loadingPromise = buildSakayIndexFromGitHub()
      .then((idx) => {
        cachedIndex = idx;
        console.log(
          `[transitStore] Built zero-cost Sakay.ph GTFS index (${idx.routes.length} corridors, ${idx.stops.length} stops)`
        );
        return idx;
      })
      .catch((err) => {
        lastFailedAttemptMs = Date.now();
        console.warn(
          '[transitStore] Sakay.ph GTFS index fetch unavailable:',
          err instanceof Error ? err.message : String(err)
        );
        return null;
      })
      .finally(() => {
        loadingPromise = null;
      });
  }
  return loadingPromise;
}

/**
 * Zero-cost lookup of Sakay.ph GTFS route coverage around a Metro Manila coordinate:
 * - Walkable envelope: 550m around the property (routes passing within easy walk)
 * - Barangay envelope: 1,500m radius representing the surrounding barangay transit pool
 * - Mode diversity: distinct modes (rail / bus / jeepney) within 800m
 */
export async function lookupSakayRouteCoverage(
  lat: number,
  lng: number,
  walkRadiusMeters = 550,
  barangayRadiusMeters = 1500
): Promise<SakayRouteCoverageResult | null> {
  const index = await ensureSakayIndex();
  if (!index || index.stops.length === 0) return null;

  // Quick bounding-box pre-filter (~1.7 km in degrees)
  const latPad = barangayRadiusMeters / 111000 + 0.002;
  const lngPad = barangayRadiusMeters / 107000 + 0.002;

  const walkRouteIds = new Set<number>();
  const brgyRouteIds = new Set<number>();
  const modeSet = new Set<TransitMode>();

  for (const stop of index.stops) {
    if (
      Math.abs(stop.lat - lat) > latPad ||
      Math.abs(stop.lng - lng) > lngPad
    ) {
      continue;
    }
    const dist = haversineMeters(lat, lng, stop.lat, stop.lng);
    if (dist > barangayRadiusMeters) continue;

    for (const rIdx of stop.routes) {
      brgyRouteIds.add(rIdx);
      if (dist <= 800) {
        const routeObj = index.routes[rIdx];
        if (routeObj) modeSet.add(routeObj.mode);
      }
      if (dist <= walkRadiusMeters) {
        walkRouteIds.add(rIdx);
      }
    }
  }

  if (brgyRouteIds.size === 0) return null;

  // Prioritize rail first, then buses/jeepneys for sample route names
  const walkRoutesList = Array.from(walkRouteIds)
    .map((i) => index.routes[i])
    .filter(Boolean)
    .sort((a, b) => {
      const rank = (m: TransitMode) => (m === 'rail' ? 0 : m === 'bus' ? 1 : 2);
      return rank(a.mode) - rank(b.mode);
    });

  return {
    routesWithinWalk: walkRouteIds.size,
    routesInBarangay: Math.max(walkRouteIds.size, brgyRouteIds.size),
    modesWithinWalk: modeSet.size,
    sampleRouteNames: walkRoutesList.slice(0, 6).map((r) => r.name),
    source: 'sakay_gtfs',
  };
}
