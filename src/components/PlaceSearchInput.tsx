import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';

export interface SelectedLocation {
  placeId: string;
  buildingName: string;
  address: string;
  lat: number;
  lng: number;
}

interface PlaceSearchInputProps {
  onSelect: (loc: SelectedLocation) => void;
  disabled?: boolean;
  initialQuery?: string;
}

export const PlaceSearchInput: React.FC<PlaceSearchInputProps> = ({
  onSelect,
  disabled = false,
  initialQuery = '',
}) => {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [resolvingFallback, setResolvingFallback] = useState(false);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const trimmed = inputValue.trim();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::ph::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['ph'],
        locationBias: {
          center: { lat: 14.5995, lng: 120.9842 },
          radius: 30000,
        },
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setIsOpen(true);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError('Unable to load place suggestions right now.');
          console.error('Autocomplete request failed:', err);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, retryCount]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const pred = suggestion.placePrediction;
      const place = pred.toPlace();
      setIsLoading(true);
      setIsOpen(false);
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (!loc) {
          setError('Selected place has no map coordinates.');
          setIsLoading(false);
          return;
        }
        const selected: SelectedLocation = {
          placeId: pred.placeId || `place_${Date.now()}`,
          buildingName: place.displayName || pred.mainText?.text || pred.text.text,
          address: place.formattedAddress || pred.text.text,
          lat: loc.lat(),
          lng: loc.lng(),
        };
        setInputValue(selected.buildingName);
        sessionTokenRef.current = null;
        lastFetchedKeyRef.current = `${selected.buildingName}::ph::${retryCount}`;
        setSuggestions([]);
        setIsLoading(false);
        onSelect(selected);
      } catch (err: unknown) {
        setIsLoading(false);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setError('Could not load details for that building.');
        console.error('Place fetchFields failed:', err);
      }
    },
    [placesLib, onSelect, retryCount]
  );

  const handleZeroQuotaSearch = useCallback(async () => {
    if (trimmed.length < 3 || resolvingFallback || disabled) return;
    setResolvingFallback(true);
    setError(null);
    setIsOpen(false);
    try {
      const resp = await fetch('/api/maps/resolve-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buildingName: trimmed }),
      });
      const data = await resp.json().catch(() => ({}));
      if (data?.mapsQuotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (!resp.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
        setError(data?.error || 'Could not locate that building right now.');
        return;
      }
      const selected: SelectedLocation = {
        placeId: data.placeId || `pin_${data.lat.toFixed(5)}_${data.lng.toFixed(5)}`,
        buildingName: data.buildingName || trimmed,
        address: data.address || trimmed,
        lat: data.lat,
        lng: data.lng,
      };
      setInputValue(selected.buildingName);
      setSuggestions([]);
      onSelect(selected);
    } catch {
      setError('Could not locate that building right now.');
    } finally {
      setResolvingFallback(false);
    }
  }, [trimmed, resolvingFallback, disabled, onSelect]);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" aria-hidden="true" />
        <input
          type="text"
          value={inputValue}
          disabled={disabled}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onChange={(e) => {
            setInputValue(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && trimmed.length >= 3 && (!placesLib || error || suggestions.length === 0)) {
              e.preventDefault();
              void handleZeroQuotaSearch();
            }
          }}
          placeholder="Search condo, building, or street..."
          className="w-full min-h-[48px] pl-10 pr-10 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25 focus:border-[#0F766E] transition-colors"
          aria-label="Search condo, apartment, or street address"
        />
        {isLoading || resolvingFallback ? (
          <Loader2 className="w-4 h-4 text-[#0F766E] animate-spin absolute right-3.5" aria-hidden="true" />
        ) : inputValue ? (
          <button
            type="button"
            onClick={() => {
              setInputValue('');
              setSuggestions([]);
              setError(null);
              lastFetchedKeyRef.current = null;
              sessionTokenRef.current = null;
            }}
            aria-label="Clear search"
            className="absolute right-1.5 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {error && (
        <div role="alert" className="mt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
          <span className="leading-relaxed">{error}</span>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {trimmed.length >= 3 && (
              <button
                type="button"
                disabled={resolvingFallback || disabled}
                onClick={() => void handleZeroQuotaSearch()}
                className="min-h-[40px] inline-flex items-center rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
              >
                Use Zero-Quota Search
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                lastFetchedKeyRef.current = null;
                setError(null);
                setRetryCount((c) => c + 1);
              }}
              className="min-h-[40px] px-2 font-semibold text-amber-900 underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {isOpen && !placesLib && trimmed.length >= 3 && !error && (
        <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-2xl shadow-lg p-2">
          <button
            type="button"
            disabled={resolvingFallback || disabled}
            onClick={() => void handleZeroQuotaSearch()}
            className="w-full min-h-[48px] px-3.5 py-2 text-left flex items-center gap-2.5 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 leading-snug">
                Evaluate &ldquo;{trimmed}&rdquo;
              </div>
              <div className="text-xs text-slate-500 leading-snug">
                Locate using Metro Manila zero-quota search (4/6 scorecard if Maps is busy)
              </div>
            </div>
          </button>
        </div>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden divide-y divide-slate-100 max-h-72 overflow-y-auto scrollbar-subtle"
        >
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(s)}
                  className="w-full min-h-[52px] px-3.5 py-2.5 text-left flex items-start gap-2.5 hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 leading-snug">
                      {pred.mainText?.text || pred.text.text}
                    </div>
                    {pred.secondaryText?.text && (
                      <div className="text-xs text-slate-500 leading-snug">{pred.secondaryText.text}</div>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
