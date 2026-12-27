import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';

interface AreaAutocompleteInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectArea: (areaLabel: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Formats a Places API (New) autocomplete prediction into a concise Metro Manila
 * location string suitable for rental listing discovery (e.g. "Salcedo Village, Makati").
 */
function formatPredictionLabel(pred: google.maps.places.PlacePrediction): string {
  const main = (pred.mainText?.text || pred.text.text || '').trim();
  const secondaryRaw = (pred.secondaryText?.text || '').trim();
  if (!secondaryRaw) return main;

  const secondaryParts = secondaryRaw
    .split(',')
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length > 0 &&
        !/^philippines$/i.test(p) &&
        !/^metro manila$/i.test(p) &&
        !/^national capital region$/i.test(p) &&
        p.toLowerCase() !== main.toLowerCase()
    );

  const cityPart = secondaryParts[0];
  if (cityPart && !main.toLowerCase().includes(cityPart.toLowerCase())) {
    return `${main}, ${cityPart}`;
  }
  return main;
}

export const AreaAutocompleteInput: React.FC<AreaAutocompleteInputProps> = ({
  value,
  onChange,
  onSelectArea,
  disabled = false,
  placeholder = 'Where do you want to rent? (e.g., Kapitolyo, Salcedo Village, BGC)',
}) => {
  const placesLib = useMapsLibrary('places');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const hasUserTypedRef = useRef(false);
  const internalValueRef = useRef(value);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const trimmed = value.trim();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!placesLib) return;

    // Only call Places Autocomplete after the user actively types (avoids API call on initial default text or chip click)
    if (!hasUserTypedRef.current || value !== internalValueRef.current || trimmed.length < 2) {
      if (value !== internalValueRef.current) {
        hasUserTypedRef.current = false;
        setIsOpen(false);
      }
      if (trimmed.length < 2) {
        lastFetchedKeyRef.current = null;
        setSuggestions((prev) => (prev.length > 0 ? [] : prev));
        setIsLoading(false);
        setActiveIndex(-1);
      }
      return;
    }

    const requestKey = `${trimmed}::ph`;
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

      // Places API (New) programmatic AutocompleteSuggestion
      // Docs: https://developers.google.com/maps/documentation/javascript/place-autocomplete-data?utm_campaign=gmp_mcp_codeassist_v1_aistudio
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['ph'],
        locationBias: {
          center: { lat: 14.5995, lng: 120.9842 },
          radius: 32000,
        },
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          const next = (res.suggestions || []).filter((s) => Boolean(s.placePrediction)).slice(0, 6);
          setSuggestions(next);
          setActiveIndex(-1);
          setIsOpen(next.length > 0);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('OVER_QUERY_LIMIT') ||
            msg.includes('429')
          ) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          console.error('Area autocomplete request failed:', err);
        });
    }, 260);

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
  }, [placesLib, trimmed, value]);

  const handleSelectSuggestion = useCallback(
    (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;

      const label = formatPredictionLabel(pred);
      hasUserTypedRef.current = false;
      sessionTokenRef.current = null;
      lastFetchedKeyRef.current = `${label}::ph`;
      setSuggestions([]);
      setIsOpen(false);
      setActiveIndex(-1);
      onChange(label);
      onSelectArea(label);
    },
    [onChange, onSelectArea]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < suggestions.length) {
      e.preventDefault();
      handleSelectSuggestion(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1">
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen && suggestions.length > 0}
          aria-label="Metro Manila rental location"
          value={value}
          disabled={disabled}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            internalValueRef.current = nextVal;
            hasUserTypedRef.current = true;
            onChange(nextVal);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0F766E] focus:outline-none transition-colors"
        />
        {isLoading ? (
          <Loader2
            className="w-4 h-4 text-[#0F766E] animate-spin absolute right-3.5 pointer-events-none"
            aria-hidden="true"
          />
        ) : value ? (
          <button
            type="button"
            onClick={() => {
              hasUserTypedRef.current = false;
              sessionTokenRef.current = null;
              lastFetchedKeyRef.current = null;
              setSuggestions([]);
              setIsOpen(false);
              setActiveIndex(-1);
              onChange('');
            }}
            aria-label="Clear location"
            className="absolute right-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {isOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden divide-y divide-slate-100 max-h-72 overflow-y-auto scrollbar-subtle"
        >
          {suggestions.map((s, idx) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            const isHighlighted = idx === activeIndex;
            return (
              <li key={pred.placeId || pred.text.text} role="option" aria-selected={isHighlighted}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    // Prevent input blur before click registers
                    e.preventDefault();
                    handleSelectSuggestion(s);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full min-h-[48px] px-3.5 py-2.5 text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                    isHighlighted ? 'bg-teal-50/80' : 'hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  <MapPin className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 leading-snug">
                      {pred.mainText?.text || pred.text.text}
                    </div>
                    {pred.secondaryText?.text && (
                      <div className="text-xs text-slate-500 leading-snug">
                        {pred.secondaryText.text}
                      </div>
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
