import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Footprints, Navigation, X } from 'lucide-react';
import type { NearbyPlaceItem, RentalEvaluation } from '../lib/scoring';

interface MapExplorerProps {
  evaluation: RentalEvaluation | null;
  onMapClickEvaluate?: (lat: number, lng: number) => void;
  compact?: boolean;
  isActive?: boolean;
}

type LayerCategory =
  | 'all'
  | 'transit'
  | 'grocery'
  | 'pharmacy'
  | 'convenience'
  | 'hospital'
  | 'water'
  | 'laundry'
  | 'gym'
  | 'park';

const CATEGORY_COLORS: Record<string, { bgClass: string; glyph: string; label: string }> = {
  transit: { bgClass: 'bg-sky-700', glyph: 'T', label: 'Transit' },
  grocery: { bgClass: 'bg-emerald-600', glyph: 'G', label: 'Grocery' },
  pharmacy: { bgClass: 'bg-red-600', glyph: '+', label: 'Pharmacy' },
  convenience: { bgClass: 'bg-amber-600', glyph: '24', label: '24/7 Store' },
  hospital: { bgClass: 'bg-rose-700', glyph: 'H', label: 'Hospital / Clinic' },
  water: { bgClass: 'bg-cyan-600', glyph: 'W', label: 'Water Station' },
  laundry: { bgClass: 'bg-indigo-600', glyph: 'L', label: 'Laundry' },
  gym: { bgClass: 'bg-violet-600', glyph: 'F', label: 'Gym' },
  park: { bgClass: 'bg-green-700', glyph: 'P', label: 'Park' },
};

function WalkRadiusAndRouteOverlay({
  centerLat,
  centerLng,
  transitTarget,
  showTransitRoute,
  isActive = true,
  onRouteMetrics,
}: {
  centerLat: number;
  centerLng: number;
  transitTarget: NearbyPlaceItem | null;
  showTransitRoute: boolean;
  isActive?: boolean;
  onRouteMetrics: (info: { distanceMeters: number; durationMinutes: number } | null) => void;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');

  const circleRef = useRef<google.maps.Circle | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const onRouteMetricsRef = useRef(onRouteMetrics);

  useEffect(() => {
    onRouteMetricsRef.current = onRouteMetrics;
  });

  // Refresh map viewport tiles cleanly when a kept-alive tab becomes visible again
  useEffect(() => {
    if (!map || !isActive) return;
    const raf = window.requestAnimationFrame(() => {
      if (window.google?.maps?.event) {
        window.google.maps.event.trigger(map, 'resize');
      }
      map.panTo({ lat: centerLat, lng: centerLng });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [map, isActive, centerLat, centerLng]);

  // 1 km (~15-min walk) Circle overlay stored strictly in useRef
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!circleRef.current) {
      circleRef.current = new mapsLib.Circle({
        map,
        center: { lat: centerLat, lng: centerLng },
        radius: 1000,
        strokeColor: '#0F766E',
        strokeOpacity: 0.55,
        strokeWeight: 1.5,
        fillColor: '#0F766E',
        fillOpacity: 0.06,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter({ lat: centerLat, lng: centerLng });
      circleRef.current.setMap(map);
    }

    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
      }
    };
  }, [map, mapsLib, centerLat, centerLng]);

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
          map.fitBounds(primary.viewport);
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
  const [showTransitRoute, setShowTransitRoute] = useState(false);
  const [routeMetrics, setRouteMetrics] = useState<{ distanceMeters: number; durationMinutes: number } | null>(null);
  const [pinMode, setPinMode] = useState(false);

  const nearbyPlaces = evaluation?.rawSignals.nearbyPlaces || [];
  const filteredPlaces = useMemo(
    () =>
      activeLayer === 'all'
        ? nearbyPlaces
        : nearbyPlaces.filter((p) => p.category === activeLayer),
    [nearbyPlaces, activeLayer]
  );

  const nearestTransit = useMemo(() => {
    const stops = nearbyPlaces.filter((p) => p.category === 'transit');
    return stops.sort((a, b) => a.distanceMeters - b.distanceMeters)[0] || null;
  }, [nearbyPlaces]);

  useEffect(() => {
    setSelectedPlace(null);
    setShowTransitRoute(false);
    setRouteMetrics(null);
  }, [evaluation?.id, evaluation?.lat, evaluation?.lng]);

  const mapCenter = evaluation
    ? { lat: evaluation.lat, lng: evaluation.lng }
    : { lat: 14.565, lng: 121.035 };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
      {/* Compact layer filter strip (only shown when a unit is loaded) */}
      {evaluation && (
        <div className="px-3.5 py-2 border-b border-slate-100">
          <div className="relative">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'transit', label: 'Transit' },
                  { id: 'grocery', label: 'Grocery' },
                  { id: 'convenience', label: '24/7' },
                  { id: 'pharmacy', label: 'Pharmacy' },
                  { id: 'hospital', label: 'Hospital' },
                  { id: 'water', label: 'Water' },
                  { id: 'laundry', label: 'Laundry' },
                  { id: 'gym', label: 'Gym' },
                  { id: 'park', label: 'Parks' },
                ] as Array<{ id: LayerCategory; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveLayer(tab.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeLayer === tab.id
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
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
          disableDefaultUI={false}
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(ev) => {
            if (!pinMode || !onMapClickEvaluate || !ev.detail.latLng) return;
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
                isActive={isActive}
                onRouteMetrics={setRouteMetrics}
              />

              {/* Evaluated Rental Unit Marker */}
              <AdvancedMarker
                position={{ lat: evaluation.lat, lng: evaluation.lng }}
                title={evaluation.buildingName}
                zIndex={20}
              >
                <Pin background="#0F766E" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.15} />
              </AdvancedMarker>
            </>
          )}

          {/* Filtered Nearby Anchors */}
          {filteredPlaces.map((place) => {
            const meta = CATEGORY_COLORS[place.category] || { bgClass: 'bg-slate-600', glyph: '•', label: place.category };
            return (
              <AdvancedMarker
                key={place.id}
                position={{ lat: place.lat, lng: place.lng }}
                title={place.name}
                onClick={() => setSelectedPlace(place)}
              >
                <div
                  className={`w-7 h-7 rounded-full border-2 border-white shadow-md flex items-center justify-center text-[10px] font-bold text-white cursor-pointer hover:scale-110 transition-transform ${meta.bgClass}`}
                >
                  {meta.glyph}
                </div>
              </AdvancedMarker>
            );
          })}
        </GoogleMap>

        {/* Floating map action controls (reclaims vertical height on mobile) */}
        {(nearestTransit || onMapClickEvaluate) && (
          <div className="absolute top-3 left-3 right-14 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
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

        {/* Selected anchor preview sheet inside map */}
        {selectedPlace && (
          <div className="absolute bottom-3 left-3 right-3 sm:max-w-sm z-10 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-3.5 shadow-lg flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 capitalize">
                {CATEGORY_COLORS[selectedPlace.category]?.label || selectedPlace.category}
                {selectedPlace.isOpen247 ? ' · Open 24/7' : ''}
                {selectedPlace.priceLevel ? ` · ${'₱'.repeat(selectedPlace.priceLevel)}` : ''}
              </div>
              <div className="text-sm font-bold text-slate-900 leading-snug">{selectedPlace.name}</div>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                {selectedPlace.distanceMeters} m · ~{selectedPlace.walkMinutes ?? Math.max(1, Math.round(selectedPlace.distanceMeters / 78))} min walk
              </div>
              {selectedPlace.googleMapsUri && (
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
              className="min-h-[44px] min-w-[44px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Subtle legend footer */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>1 km circle shows ~15-minute walkability radius.</span>
        {evaluation && (
          <span className="font-mono tabular-nums text-slate-500">
            {filteredPlaces.length} nearby places shown
          </span>
        )}
      </div>
    </div>
  );
};
