import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  Cross,
  Droplets,
  Dumbbell,
  ExternalLink,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  Pill,
  Shirt,
  ShoppingCart,
  TrainFront,
  Trees,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { NearbyPlaceItem, RentalEvaluation } from '../lib/scoring';
import { isSafeHttpUrl } from '../lib/listings';
import {
  clusterNearbyPlaces,
  computeCircleNorthLabelPosition,
  type MapMarkerCluster,
  type NearbyCategory,
} from '../lib/mapUtils';

interface MapExplorerProps {
  evaluation: RentalEvaluation | null;
  onMapClickEvaluate?: (lat: number, lng: number) => void;
  compact?: boolean;
  isActive?: boolean;
}

type LayerCategory = 'all' | NearbyCategory;

interface CategoryMeta {
  bgClass: string;
  dotClass: string;
  label: string;
  chipLabel: string;
  Icon: LucideIcon;
}

const CATEGORY_META: Partial<Record<NearbyCategory, CategoryMeta>> = {
  transit: {
    bgClass: 'bg-sky-700',
    dotClass: 'bg-sky-600',
    label: 'Transit Hub',
    chipLabel: 'Transit',
    Icon: TrainFront,
  },
  grocery: {
    bgClass: 'bg-emerald-600',
    dotClass: 'bg-emerald-600',
    label: 'Grocery / Supermarket',
    chipLabel: 'Grocery',
    Icon: ShoppingCart,
  },
  convenience: {
    bgClass: 'bg-amber-600',
    dotClass: 'bg-amber-500',
    label: '24/7 Store',
    chipLabel: '24/7',
    Icon: Clock,
  },
  pharmacy: {
    bgClass: 'bg-red-600',
    dotClass: 'bg-red-600',
    label: 'Pharmacy',
    chipLabel: 'Pharmacy',
    Icon: Pill,
  },
  hospital: {
    bgClass: 'bg-rose-700',
    dotClass: 'bg-rose-700',
    label: 'Hospital / Clinic',
    chipLabel: 'Hospital',
    Icon: Cross,
  },
  water: {
    bgClass: 'bg-cyan-600',
    dotClass: 'bg-cyan-600',
    label: 'Water Station',
    chipLabel: 'Water',
    Icon: Droplets,
  },
  laundry: {
    bgClass: 'bg-indigo-600',
    dotClass: 'bg-indigo-600',
    label: 'Laundry',
    chipLabel: 'Laundry',
    Icon: Shirt,
  },
  gym: {
    bgClass: 'bg-violet-600',
    dotClass: 'bg-violet-600',
    label: 'Gym / Fitness',
    chipLabel: 'Gym',
    Icon: Dumbbell,
  },
  park: {
    bgClass: 'bg-green-700',
    dotClass: 'bg-green-700',
    label: 'Park / Green Space',
    chipLabel: 'Parks',
    Icon: Trees,
  },
};

function getCategoryMeta(cat: NearbyCategory): CategoryMeta {
  return (
    CATEGORY_META[cat] || {
      bgClass: 'bg-slate-600',
      dotClass: 'bg-slate-500',
      label: cat,
      chipLabel: cat,
      Icon: MapPin,
    }
  );
}

const FILTER_TABS: Array<{ id: LayerCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'transit', label: getCategoryMeta('transit').chipLabel },
  { id: 'grocery', label: getCategoryMeta('grocery').chipLabel },
  { id: 'convenience', label: getCategoryMeta('convenience').chipLabel },
  { id: 'pharmacy', label: getCategoryMeta('pharmacy').chipLabel },
  { id: 'hospital', label: getCategoryMeta('hospital').chipLabel },
  { id: 'water', label: getCategoryMeta('water').chipLabel },
  { id: 'laundry', label: getCategoryMeta('laundry').chipLabel },
  { id: 'gym', label: getCategoryMeta('gym').chipLabel },
  { id: 'park', label: getCategoryMeta('park').chipLabel },
];

function formatDistanceLabel(distanceMeters: number): string {
  if (distanceMeters >= 1000) {
    return `${(distanceMeters / 1000).toFixed(2)} km`;
  }
  return `${distanceMeters} m`;
}

interface ClusterFocusRequest {
  north: number;
  south: number;
  east: number;
  west: number;
  nonce: number;
}

function WalkRadiusAndRouteOverlay({
  centerLat,
  centerLng,
  transitTarget,
  showTransitRoute,
  showHospitalRing,
  recenterNonce,
  clusterFocus,
  isActive = true,
  onRouteMetrics,
}: {
  centerLat: number;
  centerLng: number;
  transitTarget: NearbyPlaceItem | null;
  showTransitRoute: boolean;
  showHospitalRing: boolean;
  recenterNonce: number;
  clusterFocus: ClusterFocusRequest | null;
  isActive?: boolean;
  onRouteMetrics: (info: { distanceMeters: number; durationMinutes: number } | null) => void;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');

  const circleRef = useRef<google.maps.Circle | null>(null);
  const hospitalCircleRef = useRef<google.maps.Circle | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const lastFittedKeyRef = useRef<string | null>(null);
  const onRouteMetricsRef = useRef(onRouteMetrics);

  useEffect(() => {
    onRouteMetricsRef.current = onRouteMetrics;
  });

  // 1 km (~15-min walk) Circle overlay + auto-fit camera bounds stored strictly in useRef
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!circleRef.current) {
      circleRef.current = new mapsLib.Circle({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: 1000,
        strokeColor: '#0F766E',
        strokeOpacity: 0.5,
        strokeWeight: 1.5,
        fillColor: '#0F766E',
        fillOpacity: 0.05,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter({ lat: centerLat, lng: centerLng });
      circleRef.current.setMap(map);
    }

    if (isActive) {
      const fitKey = `${centerLat.toFixed(5)},${centerLng.toFixed(5)}:${recenterNonce}`;
      if (lastFittedKeyRef.current !== fitKey) {
        lastFittedKeyRef.current = fitKey;
        const raf = window.requestAnimationFrame(() => {
          if (window.google?.maps?.event) {
            window.google.maps.event.trigger(map, 'resize');
          }
          const bounds = circleRef.current?.getBounds();
          if (bounds) {
            map.fitBounds(bounds, { top: 56, right: 24, bottom: 32, left: 24 });
          } else {
            map.panTo({ lat: centerLat, lng: centerLng });
            map.setZoom(15);
          }
        });
        return () => window.cancelAnimationFrame(raf);
      }
    }
  }, [map, mapsLib, centerLat, centerLng, isActive, recenterNonce]);

  // Optional 2 km hospital reference ring when filtering specifically to Hospital
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!showHospitalRing) {
      if (hospitalCircleRef.current) {
        hospitalCircleRef.current.setMap(null);
      }
      return;
    }

    if (!hospitalCircleRef.current) {
      hospitalCircleRef.current = new mapsLib.Circle({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: 2000,
        strokeColor: '#BE123C',
        strokeOpacity: 0.35,
        strokeWeight: 1.25,
        fillColor: '#BE123C',
        fillOpacity: 0.02,
        clickable: false,
      });
    } else {
      hospitalCircleRef.current.setCenter({ lat: centerLat, lng: centerLng });
      hospitalCircleRef.current.setMap(map);
    }

    const bounds = hospitalCircleRef.current.getBounds();
    if (bounds && isActive) {
      map.fitBounds(bounds, { top: 56, right: 24, bottom: 32, left: 24 });
    }
  }, [map, mapsLib, centerLat, centerLng, showHospitalRing, isActive]);

  // Smooth zoom into a spread-out cluster when clicked
  const clusterNonce = clusterFocus?.nonce ?? 0;
  const clusterNorth = clusterFocus?.north ?? 0;
  const clusterSouth = clusterFocus?.south ?? 0;
  const clusterEast = clusterFocus?.east ?? 0;
  const clusterWest = clusterFocus?.west ?? 0;

  useEffect(() => {
    if (!map || !clusterNonce) return;
    map.fitBounds(
      {
        north: clusterNorth,
        south: clusterSouth,
        east: clusterEast,
        west: clusterWest,
      },
      { top: 72, right: 48, bottom: 64, left: 48 }
    );
  }, [map, clusterNonce, clusterNorth, clusterSouth, clusterEast, clusterWest]);

  // On-demand walking route to nearest transit hub using modern Route.computeRoutes()
  const targetLat = transitTarget?.lat ?? null;
  const targetLng = transitTarget?.lng ?? null;

  useEffect(() => {
    if (!showTransitRoute || targetLat === null || targetLng === null) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastRouteKeyRef.current = null;
      onRouteMetricsRef.current(null);
      return;
    }
    if (!map || !routesLib) return;

    const routeKey = `${centerLat.toFixed(5)},${centerLng.toFixed(5)}->${targetLat.toFixed(5)},${targetLng.toFixed(5)}`;
    if (lastRouteKeyRef.current === routeKey) return;

    let cancelled = false;
    lastRouteKeyRef.current = routeKey;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    routesLib.Route.computeRoutes({
      origin: { lat: centerLat, lng: centerLng },
      destination: { lat: targetLat, lng: targetLng },
      travelMode: 'WALKING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    })
      .then(({ routes }) => {
        if (cancelled) return;
        const primary = routes?.[0];
        if (!primary) return;
        const lines = primary.createPolylines();
        lines.forEach((pl: google.maps.Polyline) => {
          pl.setOptions({
            strokeColor: '#0F766E',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          pl.setMap(map);
        });
        polylinesRef.current = lines;
        if (primary.viewport) {
          map.fitBounds(primary.viewport, { top: 88, right: 36, bottom: 40, left: 36 });
        }
        onRouteMetricsRef.current({
          distanceMeters: primary.distanceMeters ?? 0,
          durationMinutes: Math.max(1, Math.round((primary.durationMillis ?? 0) / 60000)),
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Walking route computation failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, centerLat, centerLng, targetLat, targetLng, showTransitRoute]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      if (hospitalCircleRef.current) {
        hospitalCircleRef.current.setMap(null);
        hospitalCircleRef.current = null;
      }
    };
  }, []);

  return null;
}

export const MapExplorer: React.FC<MapExplorerProps> = ({
  evaluation,
  onMapClickEvaluate,
  compact = false,
  isActive = true,
}) => {
  const [activeLayer, setActiveLayer] = useState<LayerCategory>('all');
  const [selectedPlace, setSelectedPlace] = useState<NearbyPlaceItem | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<MapMarkerCluster | null>(null);
  const [showTransitRoute, setShowTransitRoute] = useState(false);
  const [routeMetrics, setRouteMetrics] = useState<{ distanceMeters: number; durationMinutes: number } | null>(null);
  const [pinMode, setPinMode] = useState(false);
  const [mapZoom, setMapZoom] = useState<number>(evaluation ? 15 : 12);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [clusterFocus, setClusterFocus] = useState<ClusterFocusRequest | null>(null);

  const nearbyPlaces = evaluation?.rawSignals.nearbyPlaces || [];

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: nearbyPlaces.length };
    for (const p of nearbyPlaces) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }
    return counts;
  }, [nearbyPlaces]);

  const filteredPlaces = useMemo(
    () =>
      activeLayer === 'all'
        ? nearbyPlaces
        : nearbyPlaces.filter((p) => p.category === activeLayer),
    [nearbyPlaces, activeLayer]
  );

  const clusters = useMemo(
    () =>
      clusterNearbyPlaces(
        filteredPlaces,
        mapZoom,
        evaluation ? { lat: evaluation.lat, lng: evaluation.lng } : null
      ),
    [filteredPlaces, mapZoom, evaluation]
  );

  const nearestTransit = useMemo(() => {
    const stops = nearbyPlaces.filter((p) => p.category === 'transit');
    return stops.sort((a, b) => a.distanceMeters - b.distanceMeters)[0] || null;
  }, [nearbyPlaces]);

  const ringLabelPosition = useMemo(
    () =>
      evaluation
        ? computeCircleNorthLabelPosition(evaluation.lat, evaluation.lng, 1000)
        : null,
    [evaluation]
  );

  useEffect(() => {
    setSelectedPlace(null);
    setSelectedCluster(null);
    setShowTransitRoute(false);
    setRouteMetrics(null);
    setActiveLayer('all');
    setClusterFocus(null);
  }, [evaluation?.id, evaluation?.lat, evaluation?.lng]);

  const mapCenter = evaluation
    ? { lat: evaluation.lat, lng: evaluation.lng }
    : { lat: 14.565, lng: 121.035 };

  const handleClusterClick = (cluster: MapMarkerCluster) => {
    if (!cluster.isCluster) {
      setSelectedCluster(null);
      setSelectedPlace(cluster.places[0]);
      return;
    }

    // If pins inside this cluster are geographically spread out and we can still zoom in, expand them cleanly
    if (cluster.maxSpreadMeters > 35 && mapZoom < 17) {
      let north = -90;
      let south = 90;
      let east = -180;
      let west = 180;
      for (const p of cluster.places) {
        if (p.lat > north) north = p.lat;
        if (p.lat < south) south = p.lat;
        if (p.lng > east) east = p.lng;
        if (p.lng < west) west = p.lng;
      }
      setSelectedPlace(null);
      setSelectedCluster(null);
      setClusterFocus({ north, south, east, west, nonce: Date.now() });
      return;
    }

    // Otherwise open the multi-place picker sheet so every anchor at the same block/building is reachable
    setSelectedPlace(null);
    setSelectedCluster(cluster);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
      {/* Color-coded layer filter strip (doubles as built-in map legend with live counts) */}
      {evaluation && (
        <div className="px-3.5 py-2 border-b border-slate-100">
          <div className="relative">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-8">
              {FILTER_TABS.map((tab) => {
                const isSelected = activeLayer === tab.id;
                const count = categoryCounts[tab.id] || 0;
                const meta = tab.id !== 'all' ? getCategoryMeta(tab.id) : null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveLayer(tab.id);
                      setSelectedPlace(null);
                      setSelectedCluster(null);
                    }}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0F766E] text-white'
                        : count === 0 && tab.id !== 'all'
                          ? 'bg-slate-100/70 text-slate-400 hover:text-slate-600'
                          : 'bg-slate-100 text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {meta && (
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isSelected ? 'bg-white' : meta.dotClass
                        }`}
                      />
                    )}
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        isSelected ? 'text-teal-100' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent"
            />
          </div>
        </div>
      )}

      {/* Explicit sized map container (CF2) */}
      <div
        className={`relative w-full ${
          compact
            ? 'h-[380px] lg:h-[520px]'
            : 'h-[calc(100dvh-13rem)] min-h-[480px] lg:h-[640px]'
        }`}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={mapCenter}
          defaultZoom={evaluation ? 15 : 12}
          gestureHandling="greedy"
          clickableIcons={false}
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onZoomChanged={(ev) => {
            const z = ev.detail.zoom;
            if (typeof z === 'number' && Number.isFinite(z)) {
              const quantized = Math.round(z * 2) / 2;
              setMapZoom((prev) => (prev === quantized ? prev : quantized));
            }
          }}
          onClick={(ev) => {
            if (!pinMode || !onMapClickEvaluate || !ev.detail.latLng) {
              setSelectedPlace(null);
              setSelectedCluster(null);
              return;
            }
            setPinMode(false);
            onMapClickEvaluate(ev.detail.latLng.lat, ev.detail.latLng.lng);
          }}
        >
          {evaluation && (
            <>
              <WalkRadiusAndRouteOverlay
                centerLat={evaluation.lat}
                centerLng={evaluation.lng}
                transitTarget={nearestTransit}
                showTransitRoute={showTransitRoute}
                showHospitalRing={activeLayer === 'hospital'}
                recenterNonce={recenterNonce}
                clusterFocus={clusterFocus}
                isActive={isActive}
                onRouteMetrics={setRouteMetrics}
              />

              {/* Subtle inline 1 km ring label on the northern crown */}
              {ringLabelPosition && (
                <AdvancedMarker
                  position={ringLabelPosition}
                  zIndex={5}
                  clickable={false}
                >
                  <div className="pointer-events-none select-none rounded-full bg-white/92 border border-[#0F766E]/30 px-2 py-0.5 text-[10px] font-semibold text-[#0F766E] shadow-xs whitespace-nowrap">
                    1 km · ~15m walk
                  </div>
                </AdvancedMarker>
              )}

              {/* Evaluated Rental Unit Marker with clean building label */}
              <AdvancedMarker
                position={{ lat: evaluation.lat, lng: evaluation.lng }}
                title={evaluation.buildingName}
                zIndex={30}
              >
                <div className="flex flex-col items-center">
                  <Pin background="#0F766E" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.15} />
                  <span className="mt-0.5 max-w-[140px] truncate rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                    {evaluation.buildingName}
                  </span>
                </div>
              </AdvancedMarker>
            </>
          )}

          {/* Clustered & De-Cluttered Nearby Anchors */}
          {clusters.map((cluster) => {
            if (cluster.isCluster) {
              const catLabels = cluster.categories
                .map((c) => CATEGORY_META[c]?.chipLabel || c)
                .join(', ');
              const isClusterActive = selectedCluster?.id === cluster.id;
              return (
                <AdvancedMarker
                  key={cluster.id}
                  position={{ lat: cluster.displayLat, lng: cluster.displayLng }}
                  title={`${cluster.places.length} nearby places (${catLabels})`}
                  zIndex={isClusterActive ? 25 : 15}
                  onClick={() => handleClusterClick(cluster)}
                >
                  <div
                    role="button"
                    aria-label={`${cluster.places.length} nearby places: ${catLabels}`}
                    className="w-11 h-11 flex items-center justify-center cursor-pointer group"
                  >
                    <div
                      className={`min-w-[34px] h-[34px] px-1.5 rounded-full bg-slate-900/95 border-2 border-white shadow-md flex flex-col items-center justify-center text-white transition-transform group-hover:scale-110 ${
                        isClusterActive ? 'ring-2 ring-[#0F766E] scale-110' : ''
                      }`}
                    >
                      <span className="font-mono text-[11px] font-bold leading-none tabular-nums">
                        {cluster.places.length}
                      </span>
                      <span className="flex items-center gap-0.5 mt-0.5" aria-hidden="true">
                        {cluster.categories.slice(0, 3).map((cat) => (
                          <span
                            key={cat}
                            className={`w-1.5 h-1.5 rounded-full ${CATEGORY_META[cat]?.dotClass || 'bg-slate-400'}`}
                          />
                        ))}
                      </span>
                    </div>
                  </div>
                </AdvancedMarker>
              );
            }

            const place = cluster.places[0];
            const meta = getCategoryMeta(place.category);
            const IconComp = meta.Icon;
            const isSelected = selectedPlace?.id === place.id;
            const isOutsideWalkRing = place.distanceMeters > 1000;

            return (
              <AdvancedMarker
                key={place.id}
                position={{ lat: cluster.displayLat, lng: cluster.displayLng }}
                title={`${place.name} (${formatDistanceLabel(place.distanceMeters)})`}
                zIndex={isSelected ? 25 : 10}
                onClick={() => handleClusterClick(cluster)}
              >
                <div
                  role="button"
                  aria-label={`${meta.label}: ${place.name}, ${formatDistanceLabel(place.distanceMeters)}`}
                  className="w-11 h-11 flex items-center justify-center cursor-pointer group"
                >
                  <div
                    className={`w-8 h-8 rounded-full border-2 border-white shadow-md flex items-center justify-center text-white transition-transform group-hover:scale-110 ${
                      meta.bgClass
                    } ${isSelected ? 'ring-2 ring-slate-900 scale-110' : ''} ${
                      isOutsideWalkRing && !isSelected ? 'ring-2 ring-rose-300/90' : ''
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
                  </div>
                </div>
              </AdvancedMarker>
            );
          })}
        </GoogleMap>

        {/* Symmetric floating map action controls */}
        {(nearestTransit || onMapClickEvaluate || evaluation) && (
          <div className="absolute top-3 left-3 right-3 z-10 flex items-start justify-between gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center gap-2">
              {nearestTransit && (
                <button
                  type="button"
                  onClick={() => setShowTransitRoute((prev) => !prev)}
                  className={`pointer-events-auto min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold shadow-sm backdrop-blur-sm whitespace-nowrap transition-colors cursor-pointer ${
                    showTransitRoute
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showTransitRoute ? 'Hide Walk Route' : 'Walk to Transit'}</span>
                </button>
              )}
              {onMapClickEvaluate && (
                <button
                  type="button"
                  onClick={() => setPinMode((prev) => !prev)}
                  className={`pointer-events-auto min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold shadow-sm backdrop-blur-sm whitespace-nowrap transition-colors cursor-pointer ${
                    pinMode
                      ? 'bg-amber-600 text-white'
                      : 'border border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{pinMode ? 'Tap Map to Score' : 'Drop Pin'}</span>
                </button>
              )}
            </div>

            {evaluation && (
              <button
                type="button"
                onClick={() => {
                  setClusterFocus(null);
                  setRecenterNonce((n) => n + 1);
                }}
                title="Recenter on 1 km walkability ring"
                aria-label="Recenter on 1 km walkability ring"
                className="pointer-events-auto min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 hover:bg-white shadow-sm backdrop-blur-sm shrink-0 transition-colors cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {!evaluation && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-xs bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-sm text-xs text-slate-600 leading-relaxed">
            {compact ? (
              <>
                Search a condo above or tap <strong className="text-slate-900">Drop Pin</strong> to score any Metro Manila spot.
              </>
            ) : (
              <>
                Search a condo in <strong className="text-slate-900">Evaluate</strong> or tap{' '}
                <strong className="text-slate-900">Drop Pin</strong> to score any Metro Manila spot.
              </>
            )}
          </div>
        )}

        {/* Walking route summary chip */}
        {routeMetrics && nearestTransit && (
          <div className="absolute top-16 left-3 right-14 sm:right-auto z-10 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3.5 py-2 shadow-sm text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Walk to {nearestTransit.name}:</span>{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
              {routeMetrics.durationMinutes} min ({(routeMetrics.distanceMeters / 1000).toFixed(2)} km)
            </span>
          </div>
        )}

        {/* Multi-place cluster picker sheet (when multiple anchors share the same block/building) */}
        {selectedCluster && (
          <div className="absolute bottom-3 left-3 right-3 sm:max-w-sm z-20 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                {selectedCluster.places.length} nearby places at this spot
              </div>
              <button
                type="button"
                onClick={() => setSelectedCluster(null)}
                aria-label="Close nearby places list"
                className="min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto scrollbar-subtle divide-y divide-slate-100">
              {selectedCluster.places.map((place) => {
                const meta = getCategoryMeta(place.category);
                const IconComp = meta.Icon;
                return (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => {
                      setSelectedCluster(null);
                      setSelectedPlace(place);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 ${meta.bgClass}`}
                    >
                      <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 leading-snug">
                        {place.name}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {meta.chipLabel} · {formatDistanceLabel(place.distanceMeters)} · ~
                        {place.walkMinutes ?? Math.max(1, Math.round(place.distanceMeters / 78))}m walk
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected single anchor preview sheet inside map */}
        {selectedPlace && !selectedCluster && (
          <div className="absolute bottom-3 left-3 right-3 sm:max-w-sm z-20 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3.5 shadow-lg flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${getCategoryMeta(selectedPlace.category).dotClass}`}
                />
                <span>
                  {getCategoryMeta(selectedPlace.category).label}
                  {selectedPlace.isOpen247 ? ' · Open 24/7' : ''}
                  {selectedPlace.priceLevel ? ` · ${'₱'.repeat(selectedPlace.priceLevel)}` : ''}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-900 leading-snug">{selectedPlace.name}</div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                {formatDistanceLabel(selectedPlace.distanceMeters)} · ~
                {selectedPlace.walkMinutes ?? Math.max(1, Math.round(selectedPlace.distanceMeters / 78))} min walk
                {selectedPlace.distanceMeters > 1000 ? ' · 2 km hospital radius' : ''}
              </div>
              {isSafeHttpUrl(selectedPlace.googleMapsUri) && (
                <a
                  href={selectedPlace.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline pt-0.5"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  <span>Open in Google Maps</span>
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              aria-label="Close place preview"
              className="min-h-[44px] min-w-[44px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Subtle legend footer */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          {activeLayer === 'hospital'
            ? 'Teal ring: 1 km walk · Rose ring: 2 km hospital radius.'
            : '1 km ring shows ~15-min walk · Hospitals evaluated up to 2 km.'}
        </span>
        {evaluation && (
          <span className="font-mono tabular-nums text-slate-500">
            {filteredPlaces.length} nearby places shown
          </span>
        )}
      </div>
    </div>
  );
};
