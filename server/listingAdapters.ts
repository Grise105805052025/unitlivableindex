import type { GoogleGenAI } from '@google/genai';
import {
  computeDedupeKey,
  detectPortalFromUrl,
  isSafeHttpUrl,
  normalizeBuildingAlias,
  PORTAL_LABELS,
  sanitizeListingTitleAndLocation,
  stripPii,
  type DiscoveredListing,
  type FurnishingType,
  type ListingPortal,
  type ListingSourceLink,
  type UnitType,
} from '../src/lib/listings.ts';
import { ACTIVE_FEED_TTL_MS } from './marketStore.ts';

export interface ListingSearchParams {
  location: string;
  maxBudgetPhp: number | null;
  unitType: UnitType | 'any';
  portals: ListingPortal[];
}

export interface ListingSourceAdapter {
  readonly name: string;
  searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]>;
}

export class PortalTransientUnavailableError extends Error {
  readonly portal: ListingPortal;
  readonly statusCode: number;
  readonly isMaintenance: boolean;

  constructor(
    portal: ListingPortal,
    statusCode: number,
    isMaintenance = statusCode === 503
  ) {
    super(`${PORTAL_LABELS[portal] || portal} temporarily unavailable (${statusCode})`);
    this.name = 'PortalTransientUnavailableError';
    this.portal = portal;
    this.statusCode = statusCode;
    this.isMaintenance = isMaintenance;
  }
}

function isTransientPortalHttpStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

const PORTAL_DOMAINS: Partial<Record<ListingPortal, string>> = {
  lamudi: 'lamudi.com.ph',
  rentpad: 'rentpad.com.ph',
  rent_ph: 'rent.ph',
  carousell: 'carousell.ph',
  dotproperty: 'dotproperty.com.ph',
  hoppler: 'hoppler.com.ph',
  filipinohomes: 'filipinohomes.com',
};

export interface MetroManilaCitySlugInfo {
  keywords: string[];
  dotPropertySlug: string;
  rentPhSlug: string;
  hopplerSlug: string;
  filipinoHomesSlug: string;
  displayCity: string;
}

const METRO_MANILA_CITY_SLUGS: MetroManilaCitySlugInfo[] = [
  {
    keywords: ['makati', 'salcedo', 'legazpi', 'legaspi', 'rockwell', 'poblacion', 'bel-air', 'ayala', 'san lorenzo', 'guadalupe', 'pio del pilar'],
    dotPropertySlug: 'makati',
    rentPhSlug: 'makati',
    hopplerSlug: 'makati',
    filipinoHomesSlug: 'makati',
    displayCity: 'Makati',
  },
  {
    keywords: ['taguig', 'bgc', 'bonifacio', 'mckinley', 'acacia', 'uptown', 'fort'],
    dotPropertySlug: 'taguig',
    rentPhSlug: 'taguig',
    hopplerSlug: 'taguig',
    filipinoHomesSlug: 'taguig',
    displayCity: 'Taguig',
  },
  {
    keywords: ['mandaluyong', 'greenfield', 'shaw', 'boni', 'highway hills', 'barangka', 'acqua', 'pioneer', 'wack-wack'],
    dotPropertySlug: 'mandaluyong',
    rentPhSlug: 'mandaluyong',
    hopplerSlug: 'mandaluyong',
    filipinoHomesSlug: 'mandaluyong',
    displayCity: 'Mandaluyong',
  },
  {
    keywords: ['pasig', 'kapitolyo', 'ortigas', 'san antonio', 'tiendesitas', 'arcovia', 'ugong', 'rosario'],
    dotPropertySlug: 'pasig',
    rentPhSlug: 'pasig',
    hopplerSlug: 'pasig',
    filipinoHomesSlug: 'pasig',
    displayCity: 'Pasig',
  },
  {
    keywords: ['quezon city', 'qc', 'katipunan', 'cubao', 'eastwood', 'diliman', 'timog', 'tomas morato', 'vertis', 'trinoma', 'new manila', 'commonwealth', 'fairview'],
    dotPropertySlug: 'quezon-city',
    rentPhSlug: 'quezon-city',
    hopplerSlug: 'quezon-city',
    filipinoHomesSlug: 'quezon-city',
    displayCity: 'Quezon City',
  },
  {
    keywords: ['manila', 'taft', 'ermita', 'malate', 'binondo', 'sampaloc', 'ust', 'intramuros', 'paco', 'sta mesa'],
    dotPropertySlug: 'manila',
    rentPhSlug: 'manila',
    hopplerSlug: 'manila',
    filipinoHomesSlug: 'manila',
    displayCity: 'Manila',
  },
  {
    keywords: ['pasay', 'moa', 'bay area', 'newport', 'mall of asia'],
    dotPropertySlug: 'pasay',
    rentPhSlug: 'pasay',
    hopplerSlug: 'pasay',
    filipinoHomesSlug: 'pasay',
    displayCity: 'Pasay',
  },
  {
    keywords: ['paranaque', 'parañaque', 'bf homes', 'bicutan', 'sucat', 'aseana', 'moonwalk'],
    dotPropertySlug: 'paranaque',
    rentPhSlug: 'paranaque',
    hopplerSlug: 'paranaque',
    filipinoHomesSlug: 'paranaque',
    displayCity: 'Parañaque',
  },
  {
    keywords: ['muntinlupa', 'alabang', 'filinvest', 'ayala alabang', 'cupang'],
    dotPropertySlug: 'muntinlupa',
    rentPhSlug: 'muntinlupa',
    hopplerSlug: 'alabang',
    filipinoHomesSlug: 'muntinlupa',
    displayCity: 'Muntinlupa',
  },
  {
    keywords: ['san juan', 'greenhills', 'little baguio'],
    dotPropertySlug: 'san-juan',
    rentPhSlug: 'san-juan',
    hopplerSlug: 'san-juan',
    filipinoHomesSlug: 'san-juan',
    displayCity: 'San Juan',
  },
  {
    keywords: ['marikina', 'concepcion', 'marikina heights'],
    dotPropertySlug: 'marikina',
    rentPhSlug: 'marikina',
    hopplerSlug: 'marikina',
    filipinoHomesSlug: 'marikina',
    displayCity: 'Marikina',
  },
  {
    keywords: ['las pinas', 'las piñas', 'almanza', 'talon'],
    dotPropertySlug: 'las-pinas',
    rentPhSlug: 'las-pinas',
    hopplerSlug: 'las-pinas',
    filipinoHomesSlug: 'las-pinas',
    displayCity: 'Las Piñas',
  },
];

const HOPPLER_NEIGHBORHOOD_SLUGS: Array<{ keywords: string[]; path: string }> = [
  { keywords: ['salcedo'], path: 'makati/salcedo-village' },
  { keywords: ['legazpi', 'legaspi'], path: 'makati/legaspi-village' },
  { keywords: ['rockwell'], path: 'makati/rockwell-center' },
  { keywords: ['poblacion'], path: 'makati/poblacion' },
  { keywords: ['bel-air', 'bel air'], path: 'makati/bel-air-village' },
  { keywords: ['san lorenzo'], path: 'makati/san-lorenzo-village' },
  { keywords: ['bgc', 'bonifacio global city', 'fort bonifacio'], path: 'taguig/bgc-bonifacio-global-city' },
];

function resolveMetroManilaCity(location: string): MetroManilaCitySlugInfo {
  const lower = (location || '').toLowerCase();
  for (const entry of METRO_MANILA_CITY_SLUGS) {
    if (entry.keywords.some((k) => lower.includes(k))) {
      return entry;
    }
  }
  return {
    keywords: [],
    dotPropertySlug: '',
    rentPhSlug: 'makati',
    hopplerSlug: 'makati',
    filipinoHomesSlug: 'makati',
    displayCity: 'Metro Manila',
  };
}

function resolveHopplerPath(location: string, cityInfo: MetroManilaCitySlugInfo): string {
  const lower = (location || '').toLowerCase();
  for (const hood of HOPPLER_NEIGHBORHOOD_SLUGS) {
    if (hood.keywords.some((k) => lower.includes(k))) {
      return hood.path;
    }
  }
  return cityInfo.hopplerSlug || 'makati';
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&bull;/g, '•')
    .replace(/&#8369;/g, '₱')
    .replace(/&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractJsonPayload(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Could not parse structured rental listings from search results.');
  }
}

function normalizeUnitType(raw: unknown): UnitType {
  const v = String(raw || '').toLowerCase().trim();
  if (v.includes('bedspace') || v.includes('bed space')) return 'bedspace';
  if (v === 'studio' || v.includes('studio')) return 'studio';
  if (v === '3br_plus' || /\b([3-9]\s*br|[3-9][\s-]*bed)/i.test(v)) return '3br_plus';
  if (v === '2br' || /\b(2\s*br|2[\s-]*bed|two[\s-]*bed)/i.test(v)) return '2br';
  if (v === '1br' || /\b(1\s*br|1[\s-]*bed|one[\s-]*bed)/i.test(v)) return '1br';
  if (v.includes('house') || v.includes('townhouse')) return 'house';
  return 'unknown';
}

function normalizeFurnishing(raw: unknown): FurnishingType {
  const v = String(raw || '').toLowerCase().trim();
  if (v.includes('fully') || v === 'fully_furnished') return 'fully_furnished';
  if (v.includes('semi') || v === 'semi_furnished') return 'semi_furnished';
  if (v.includes('bare') || v.includes('unfurnished')) return 'bare';
  if (/\bfurnished\b/i.test(v)) return 'fully_furnished';
  return 'unknown';
}

function parsePositiveNum(raw: unknown, min: number, max: number): number | null {
  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    const rounded = Math.round(raw);
    return rounded >= min && rounded <= max ? rounded : null;
  }
  if (typeof raw === 'string') {
    const num = Number(raw.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(num)) {
      const rounded = Math.round(num);
      return rounded >= min && rounded <= max ? rounded : null;
    }
  }
  return null;
}

function matchesFilters(item: DiscoveredListing, params: ListingSearchParams): boolean {
  if (params.maxBudgetPhp && item.monthlyRentPhp && item.monthlyRentPhp > params.maxBudgetPhp * 1.1) {
    return false;
  }
  if (params.unitType && params.unitType !== 'any' && item.unitType !== 'unknown') {
    if (item.unitType !== params.unitType) return false;
  }
  return true;
}

function rankByLocationRelevance(items: DiscoveredListing[], location: string): DiscoveredListing[] {
  const tokens = location
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['metro', 'manila', 'city', 'philippines'].includes(t));

  if (tokens.length === 0) return items;

  return [...items].sort((a, b) => {
    const hayA = `${a.buildingName} ${a.title} ${a.barangay} ${a.city}`.toLowerCase();
    const hayB = `${b.buildingName} ${b.title} ${b.barangay} ${b.city}`.toLowerCase();
    const scoreA = tokens.reduce((acc, tok) => acc + (hayA.includes(tok) ? 1 : 0), 0);
    const scoreB = tokens.reduce((acc, tok) => acc + (hayB.includes(tok) ? 1 : 0), 0);
    return scoreB - scoreA;
  });
}

function areListingsConsolidatedMatch(a: DiscoveredListing, b: DiscoveredListing): boolean {
  const exactKeyMatch = a.dedupeKey === b.dedupeKey;
  if (!exactKeyMatch) {
    const aliasA = normalizeBuildingAlias(a.buildingName, a.barangay);
    const aliasB = normalizeBuildingAlias(b.buildingName, b.barangay);
    if (aliasA.length < 4 || aliasB.length < 4) return false;

    const buildingMatch =
      aliasA === aliasB ||
      (aliasA.length >= 6 && aliasB.includes(aliasA)) ||
      (aliasB.length >= 6 && aliasA.includes(aliasB));
    if (!buildingMatch) return false;

    // Compatible unit types (allow unknown to match concrete)
    if (a.unitType !== 'unknown' && b.unitType !== 'unknown' && a.unitType !== b.unitType) {
      return false;
    }

    // Compatible floor area (±2 sqm tolerance when both known)
    if (a.floorAreaSqm && b.floorAreaSqm && Math.abs(a.floorAreaSqm - b.floorAreaSqm) > 2) {
      return false;
    }
  }

  // Monthly rent tolerance (±8% across portals)
  if (a.monthlyRentPhp && b.monthlyRentPhp) {
    const diffRatio =
      Math.abs(a.monthlyRentPhp - b.monthlyRentPhp) / Math.max(Math.min(a.monthlyRentPhp, b.monthlyRentPhp), 1);
    return diffRatio <= 0.08;
  }

  return true;
}

/**
 * Cross-portal listing consolidator: merges duplicate postings of the same unit
 * across Rent.ph, DotProperty, Hoppler, FilipinoHomes, and opt-in portals into a
 * single multi-source card while preserving the lowest observed monthly rent.
 */
export function deduplicateListings(items: DiscoveredListing[]): DiscoveredListing[] {
  const merged: DiscoveredListing[] = [];

  for (const item of items) {
    const existing = merged.find((m) => areListingsConsolidatedMatch(m, item));

    if (!existing) {
      merged.push({
        ...item,
        sources: [...item.sources],
        highlights: [...item.highlights],
      });
    } else {
      const seenUrls = new Set(existing.sources.map((s) => s.url || s.portal));
      for (const src of item.sources) {
        const key = src.url || src.portal;
        if (!seenUrls.has(key)) {
          existing.sources.push(src);
          seenUrls.add(key);
        }
      }
      // Keep the lowest observed monthly rent across portals
      if (item.monthlyRentPhp && (!existing.monthlyRentPhp || item.monthlyRentPhp < existing.monthlyRentPhp)) {
        existing.monthlyRentPhp = item.monthlyRentPhp;
      }
      if (!existing.floorAreaSqm && item.floorAreaSqm) {
        existing.floorAreaSqm = item.floorAreaSqm;
      }
      if (existing.unitType === 'unknown' && item.unitType !== 'unknown') {
        existing.unitType = item.unitType;
      }
      if (existing.furnishing === 'unknown' && item.furnishing !== 'unknown') {
        existing.furnishing = item.furnishing;
      }
      // Prefer more specific barangay (e.g. "Salcedo Village, Makati" over bare "Makati")
      if (
        item.barangay &&
        item.barangay.includes(',') &&
        (!existing.barangay || !existing.barangay.includes(','))
      ) {
        existing.barangay = item.barangay;
      }
      const hlSet = new Set(existing.highlights);
      for (const h of item.highlights) {
        if (!hlSet.has(h) && existing.highlights.length < 3) {
          existing.highlights.push(h);
          hlSet.add(h);
        }
      }
    }
  }

  return merged;
}

export function parseDotPropertyCardHeader(
  beforePrice: string,
  fallbackCity: string
): {
  title: string;
  buildingName: string;
  barangay: string;
  city: string;
} | null {
  const raw = (beforePrice || '').trim();
  if (!raw || raw.length < 5) return null;

  // First sanitize title & resolve actual NCR city (extracting trailing "<City>, Metro Manila" or "Metro Manila <City>,")
  const initialSanitized = sanitizeListingTitleAndLocation({
    title: raw,
    buildingName: raw,
    barangay: '',
    city: fallbackCity,
  });

  const cleanForBuilding = initialSanitized.title;
  if (!cleanForBuilding || cleanForBuilding.length < 5) return null;

  // Extract building name & barangay from DotProperty pattern ("1 Bedroom Condo for Rent in The Trion Towers III, BGC")
  let buildingName = cleanForBuilding;
  let rawBarangay = '';
  const inMatch = cleanForBuilding.match(/\bin\s+([^,]+)(?:,\s*([^,]+))?/i);
  if (inMatch) {
    buildingName = inMatch[1].replace(/\s+near\s+.*$/i, '').trim();
    if (inMatch[2] && !/metro\s+manila/i.test(inMatch[2])) {
      rawBarangay = inMatch[2].replace(/\s+near\s+.*$/i, '').trim();
    }
  }

  const finalSanitized = sanitizeListingTitleAndLocation({
    title: cleanForBuilding,
    buildingName,
    barangay: rawBarangay,
    city: initialSanitized.city,
  });

  return {
    title: finalSanitized.title,
    buildingName: buildingName.slice(0, 110),
    barangay: finalSanitized.barangay,
    city: finalSanitized.city,
  };
}

/**
 * Direct Live Public HTML Adapter: DotProperty Philippines (dotproperty.com.ph)
 * Zero Gemini quota usage, zero login walls, real live public condo/apartment listings.
 */
export class DotPropertyAdapter implements ListingSourceAdapter {
  readonly name = 'DotPropertyAdapter';

  async searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]> {
    const cityInfo = resolveMetroManilaCity(params.location);
    const baseUrl = cityInfo.dotPropertySlug
      ? `https://www.dotproperty.com.ph/condos-for-rent/metro-manila/${cityInfo.dotPropertySlug}`
      : 'https://www.dotproperty.com.ph/condos-for-rent/metro-manila';

    const queryParts: string[] = [];
    if (params.maxBudgetPhp) {
      queryParts.push(`max_price=${Math.round(params.maxBudgetPhp)}`);
    }
    const targetUrl = queryParts.length > 0 ? `${baseUrl}?${queryParts.join('&')}` : baseUrl;

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      if (isTransientPortalHttpStatus(resp.status)) {
        throw new PortalTransientUnavailableError('dotproperty', resp.status);
      }
      throw new Error(`DotProperty returned HTTP ${resp.status}`);
    }

    const html = await resp.text();
    const cards = html.split(/data-uuid="/).slice(1);
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();
    const results: DiscoveredListing[] = [];

    for (let i = 0; i < cards.length && results.length < 18; i++) {
      const chunk = cards[i];
      const urlMatch = chunk.match(/href="(https:\/\/www\.dotproperty\.com\.ph\/ads\/[^"]+)"/);
      const url = urlMatch?.[1] || null;
      if (!url || !isSafeHttpUrl(url)) continue;

      const colIdx = chunk.indexOf('col-span-6');
      if (colIdx === -1) continue;
      const rawInfo = chunk.slice(colIdx, colIdx + 4500);
      const infoText = decodeHtmlEntities(
        rawInfo
          .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
      );
      // Remove leading class attribute artifact from split point
      const cleanInfo = stripPii(infoText.replace(/^[^">]*">\s*/, '')).cleaned;

      // Price: "₱ 35,000 / month"
      const priceMatch = cleanInfo.match(/₱\s*([1-9][\d,]+)\s*\/\s*month/i);
      const monthlyRentPhp = priceMatch ? parsePositiveNum(priceMatch[1], 3500, 500000) : null;
      if (!monthlyRentPhp) continue;

      // Title & location are text before the price
      const beforePrice = cleanInfo.slice(0, priceMatch?.index ?? 180).trim();
      const parsedHeader = parseDotPropertyCardHeader(beforePrice, cityInfo.displayCity);
      if (!parsedHeader) continue;

      const { title: titleClean, buildingName, barangay, city } = parsedHeader;

      // Floor area: "51.82 m 2" or "47 m²"
      const sqmMatch = cleanInfo.match(/\b(\d{1,3}(?:\.\d{1,2})?)\s*m\s*2\b/i);
      const floorAreaSqm = sqmMatch ? parsePositiveNum(sqmMatch[1], 10, 600) : null;

      const unitType = normalizeUnitType(titleClean);
      const furnishing = normalizeFurnishing(cleanInfo);

      const highlights: string[] = [];
      const nearMatch = titleClean.match(/near\s+([A-Za-z0-9\s-]{3,28})$/i);
      if (nearMatch) highlights.push(`Near ${nearMatch[1].trim()}`);
      if (/\bBalcony\b/i.test(cleanInfo)) highlights.push('Balcony');
      if (/\bCar park\b/i.test(cleanInfo)) highlights.push('Parking available');
      if (/\bGym\b/i.test(cleanInfo) && highlights.length < 3) highlights.push('Gym & pool');
      if (/\b24-hour security\b/i.test(cleanInfo) && highlights.length < 3) {
        highlights.push('24/7 security');
      }

      const dedupeKey = computeDedupeKey(buildingName, unitType, floorAreaSqm, barangay);
      const item: DiscoveredListing = {
        id: `dp_${dedupeKey}_${monthlyRentPhp}_${i}`,
        dedupeKey,
        title: titleClean,
        buildingName,
        barangay,
        city,
        monthlyRentPhp,
        previousRentPhp: null,
        priceChangedAt: null,
        floorAreaSqm,
        unitType,
        furnishing,
        sources: [
          {
            portal: 'dotproperty',
            label: PORTAL_LABELS.dotproperty,
            url,
          },
        ],
        highlights: highlights.slice(0, 3),
        observedAt: nowIso,
        expiresAt: expiresIso,
      };

      if (matchesFilters(item, params)) {
        results.push(item);
      }
    }

    return rankByLocationRelevance(results, params.location).slice(0, 10);
  }
}

/**
 * Direct Live Public HTML + JSON-LD Adapter: Rent.ph (rent.ph)
 * Zero Gemini quota usage, zero Cloudflare blocks, strips broker names/PII automatically.
 */
export class RentPhAdapter implements ListingSourceAdapter {
  readonly name = 'RentPhAdapter';

  async searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]> {
    const cityInfo = resolveMetroManilaCity(params.location);
    const targetUrl = `https://rent.ph/properties-for-rent/${cityInfo.rentPhSlug}`;

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      if (isTransientPortalHttpStatus(resp.status)) {
        throw new PortalTransientUnavailableError('rent_ph', resp.status);
      }
      throw new Error(`Rent.ph returned HTTP ${resp.status}`);
    }

    const html = await resp.text();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();

    // Extract structured JSON-LD listing items (real names & canonical URLs)
    const ldItems: Array<{ name: string; url: string }> = [];
    const ldMatches = html.matchAll(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi
    );
    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1]) as {
          mainEntity?: { itemListElement?: Array<{ item?: { name?: string; url?: string } }> };
        };
        const elements = parsed?.mainEntity?.itemListElement;
        if (Array.isArray(elements)) {
          for (const el of elements) {
            if (el?.item?.name && isSafeHttpUrl(el?.item?.url)) {
              ldItems.push({ name: decodeHtmlEntities(el.item.name), url: el.item.url });
            }
          }
        }
      } catch {
        // Ignore non-matching LD blocks
      }
    }

    // Flatten visible body text to match each listing's rendered rent, bedrooms, and sqm
    const bodyStart = html.indexOf('<body');
    const cleanBody = decodeHtmlEntities(
      (bodyStart > 0 ? html.slice(bodyStart) : html)
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    );

    const results: DiscoveredListing[] = [];

    for (let i = 0; i < ldItems.length && results.length < 14; i++) {
      const ld = ldItems[i];
      const titleClean = stripPii(ld.name).cleaned;
      if (!titleClean) continue;

      const idx = cleanBody.indexOf(ld.name);
      const windowText =
        idx >= 0 ? cleanBody.slice(Math.max(0, idx - 80), idx + 360) : titleClean;

      const priceMatch = windowText.match(/₱\s*([1-9][\d,]+)\s*\/\s*(?:month|monthly)/i);
      const monthlyRentPhp = priceMatch ? parsePositiveNum(priceMatch[1], 3500, 500000) : null;
      if (!monthlyRentPhp) continue;

      const sqmMatch = windowText.match(/\b(\d{1,3}(?:\.\d{1,2})?)\s*sqm\b/i);
      let floorAreaSqm = sqmMatch ? parsePositiveNum(sqmMatch[1], 10, 450) : null;
      // Guard against common Rent.ph decimal-dropped typos (e.g. "301 sqm" for a ₱17k 1BR -> likely 30.1 sqm)
      if (floorAreaSqm && monthlyRentPhp / floorAreaSqm < 120) {
        floorAreaSqm = null;
      }

      const bedsMatch = windowText.match(/\b(\d)\s*beds?\b/i);
      const unitType = bedsMatch
        ? normalizeUnitType(`${bedsMatch[1]}br`)
        : normalizeUnitType(`${windowText.slice(0, 80)} ${titleClean}`);
      const furnishing = normalizeFurnishing(titleClean);

      // Extract building name cleanly
      let buildingName = titleClean
        .replace(/^(?:fully|semi)[\s-]*furnished\s+/i, '')
        .replace(/^(?:studio|\d\s*br|\d[\s-]*bedroom)\s+/i, '')
        .replace(/\b(?:homey\s+)?(?:condo|condominium|unit|apartment)\s+for\s+rent\s+(?:at|in)\s+/i, '')
        .replace(/\s+for\s+rent.*$/i, '')
        .split(',')[0]
        .trim();
      if (buildingName.length < 3) buildingName = titleClean.slice(0, 60);

      const barangay = cityInfo.displayCity;
      const dedupeKey = computeDedupeKey(buildingName, unitType, floorAreaSqm, barangay);

      const highlights: string[] = [];
      if (furnishing === 'fully_furnished') highlights.push('Fully furnished');
      if (furnishing === 'semi_furnished') highlights.push('Semi-furnished');
      if (/\bUpdated recently\b/i.test(windowText)) highlights.push('Recently updated');

      const item: DiscoveredListing = {
        id: `rph_${dedupeKey}_${monthlyRentPhp}_${i}`,
        dedupeKey,
        title: titleClean.slice(0, 120),
        buildingName: buildingName.slice(0, 110),
        barangay,
        city: cityInfo.displayCity,
        monthlyRentPhp,
        previousRentPhp: null,
        priceChangedAt: null,
        floorAreaSqm,
        unitType,
        furnishing,
        sources: [
          {
            portal: 'rent_ph',
            label: PORTAL_LABELS.rent_ph,
            url: ld.url,
          },
        ],
        highlights: highlights.slice(0, 3),
        observedAt: nowIso,
        expiresAt: expiresIso,
      };

      if (matchesFilters(item, params)) {
        results.push(item);
      }
    }

    return rankByLocationRelevance(results, params.location).slice(0, 8);
  }
}

const HOPPLER_KNOWN_NEIGHBORHOODS: Array<{ slug: string; label: string }> = [
  { slug: 'salcedo-village', label: 'Salcedo Village' },
  { slug: 'legaspi-village', label: 'Legaspi Village' },
  { slug: 'legazpi-village', label: 'Legazpi Village' },
  { slug: 'rockwell-center', label: 'Rockwell Center' },
  { slug: 'bel-air-village', label: 'Bel-Air' },
  { slug: 'bel-air', label: 'Bel-Air' },
  { slug: 'san-lorenzo-village', label: 'San Lorenzo' },
  { slug: 'san-lorenzo', label: 'San Lorenzo' },
  { slug: 'poblacion', label: 'Poblacion' },
  { slug: 'pio-del-pilar', label: 'Pio del Pilar' },
  { slug: 'bgc-bonifacio-global-city', label: 'BGC' },
  { slug: 'bonifacio-global-city', label: 'BGC' },
  { slug: 'mckinley-hill', label: 'McKinley Hill' },
  { slug: 'mckinley-west', label: 'McKinley West' },
  { slug: 'ortigas-center', label: 'Ortigas Center' },
  { slug: 'kapitolyo', label: 'Kapitolyo' },
  { slug: 'eastwood-city', label: 'Eastwood City' },
  { slug: 'greenhills', label: 'Greenhills' },
  { slug: 'alabang', label: 'Alabang' },
  { slug: 'filinvest-city', label: 'Filinvest City' },
];

export function parseHopplerHtml(
  html: string,
  params: ListingSearchParams,
  cityInfo: MetroManilaCitySlugInfo
): DiscoveredListing[] {
  const cards = html.split(/<ul[^>]*class="[^"]*hi-property-card\b[^"]*"/i).slice(1);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();
  const results: DiscoveredListing[] = [];

  for (let i = 0; i < cards.length && results.length < 18; i++) {
    const chunk = cards[i].slice(0, 4000);

    // Title + relative or absolute URL
    const titleTagMatch =
      chunk.match(
        /<a[^>]*class="[^"]*hi-property-card__title[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
      ) ||
      chunk.match(
        /<a[^>]*href="([^"]+)"[^>]*class="[^"]*hi-property-card__title[^"]*"[^>]*>([\s\S]*?)<\/a>/i
      );
    if (!titleTagMatch) continue;

    const rawHref = titleTagMatch[1].trim();
    const url = rawHref.startsWith('http')
      ? rawHref
      : `https://www.hoppler.com.ph${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
    if (!isSafeHttpUrl(url)) continue;

    const rawTitleText = stripPii(decodeHtmlEntities(titleTagMatch[2].replace(/<[^>]+>/g, ' '))).cleaned;
    if (!rawTitleText || rawTitleText.length < 3) continue;

    // Price from data-price-list attribute or rendered ₱ price
    const dataPriceMatch = chunk.match(/data-price-list="(\d+)"/i);
    const symbolPriceMatch = chunk.match(/₱\s*([1-9][\d,]+)/);
    const monthlyRentPhp = parsePositiveNum(
      dataPriceMatch?.[1] || symbolPriceMatch?.[1],
      3500,
      500000
    );
    if (!monthlyRentPhp) continue;

    const cleanChunkText = stripPii(
      decodeHtmlEntities(
        chunk
          .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
      )
    ).cleaned;

    // Type / city line e.g. "Condominium • Makati"
    const typeLocMatch = chunk.match(
      /<li[^>]*class="[^"]*hi-property-card__type-loc[^"]*"[^>]*>([\s\S]*?)<\/li>/i
    );
    const typeLocText = typeLocMatch
      ? decodeHtmlEntities(typeLocMatch[1].replace(/<[^>]+>/g, ' '))
      : '';
    const cityFromCard = typeLocText.includes('•')
      ? typeLocText.split('•').pop()?.trim() || cityInfo.displayCity
      : cityInfo.displayCity;

    // Neighborhood from URL slug
    const lowerHref = rawHref.toLowerCase();
    const matchedNeighborhood = HOPPLER_KNOWN_NEIGHBORHOODS.find((n) =>
      lowerHref.includes(n.slug)
    );
    const barangay = matchedNeighborhood
      ? `${matchedNeighborhood.label}, ${cityFromCard}`
      : cityFromCard;

    // Stats: beds & sqm
    const bedsMatch = cleanChunkText.match(/\b(\d+)\s*Beds?\b/i);
    const isStudio = /\bStudio\b/i.test(cleanChunkText);
    const unitType = bedsMatch
      ? normalizeUnitType(`${bedsMatch[1]}br`)
      : isStudio
      ? 'studio'
      : normalizeUnitType(rawTitleText);

    const sqmMatch = cleanChunkText.match(/\b(\d{1,3}(?:\.\d{1,2})?)\s*sqm\b/i);
    const floorAreaSqm = sqmMatch ? parsePositiveNum(sqmMatch[1], 10, 600) : null;
    const furnishing = normalizeFurnishing(cleanChunkText);

    const buildingName = rawTitleText.replace(/\s+for\s+rent.*$/i, '').trim();
    const unitPrefix =
      unitType === 'studio'
        ? 'Studio'
        : unitType === '1br'
        ? '1BR'
        : unitType === '2br'
        ? '2BR'
        : unitType === '3br_plus'
        ? '3BR+'
        : 'Condo';
    const displayTitle =
      rawTitleText.length < 36 && !/\b(studio|br|bedroom|condo)\b/i.test(rawTitleText)
        ? `${unitPrefix} at ${buildingName}`
        : rawTitleText;

    const highlights: string[] = [];
    if (matchedNeighborhood) highlights.push(matchedNeighborhood.label);
    if (furnishing === 'fully_furnished') highlights.push('Fully furnished');
    else if (furnishing === 'semi_furnished') highlights.push('Semi-furnished');
    if (/\bParking\b/i.test(cleanChunkText) && highlights.length < 3) {
      highlights.push('Parking available');
    }
    if (/\bBalcony\b/i.test(cleanChunkText) && highlights.length < 3) {
      highlights.push('Balcony');
    }

    const dedupeKey = computeDedupeKey(buildingName, unitType, floorAreaSqm, barangay);
    const item: DiscoveredListing = {
      id: `hop_${dedupeKey}_${monthlyRentPhp}_${i}`,
      dedupeKey,
      title: displayTitle.slice(0, 120),
      buildingName: buildingName.slice(0, 110),
      barangay: barangay.slice(0, 80),
      city: cityFromCard.slice(0, 60),
      monthlyRentPhp,
      previousRentPhp: null,
      priceChangedAt: null,
      floorAreaSqm,
      unitType,
      furnishing,
      sources: [
        {
          portal: 'hoppler',
          label: PORTAL_LABELS.hoppler,
          url,
        },
      ],
      highlights: highlights.slice(0, 3),
      observedAt: nowIso,
      expiresAt: expiresIso,
    };

    if (matchesFilters(item, params)) {
      results.push(item);
    }
  }

  return rankByLocationRelevance(results, params.location).slice(0, 10);
}

/**
 * Direct Live Public HTML Adapter: Hoppler Philippines (hoppler.com.ph)
 * Zero Gemini quota usage, zero Cloudflare blocks, structured condo rental cards.
 */
export class HopplerAdapter implements ListingSourceAdapter {
  readonly name = 'HopplerAdapter';

  async searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]> {
    const cityInfo = resolveMetroManilaCity(params.location);
    const preferredPath = resolveHopplerPath(params.location, cityInfo);

    const fetchPath = async (slugPath: string): Promise<DiscoveredListing[]> => {
      const targetUrl = `https://www.hoppler.com.ph/condominiums-for-rent/${slugPath}`;
      const resp = await fetch(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        if (isTransientPortalHttpStatus(resp.status)) {
          throw new PortalTransientUnavailableError('hoppler', resp.status);
        }
        throw new Error(`Hoppler returned HTTP ${resp.status}`);
      }
      const html = await resp.text();
      if (/undergoing a bit of scheduled maintenance/i.test(html)) {
        throw new PortalTransientUnavailableError('hoppler', 503, true);
      }
      return parseHopplerHtml(html, params, cityInfo);
    };

    try {
      const primary = await fetchPath(preferredPath);
      if (primary.length > 0 || preferredPath === cityInfo.hopplerSlug) {
        return primary;
      }
      return await fetchPath(cityInfo.hopplerSlug);
    } catch (err) {
      if (err instanceof PortalTransientUnavailableError) {
        throw err;
      }
      if (preferredPath !== cityInfo.hopplerSlug) {
        return await fetchPath(cityInfo.hopplerSlug);
      }
      throw err;
    }
  }
}

export function parseFilipinoHomesHtml(
  html: string,
  params: ListingSearchParams,
  cityInfo: MetroManilaCitySlugInfo
): DiscoveredListing[] {
  const parts = html.split(/<div[^>]*class="[^"]*pc-body[^"]*"[^>]*>/i);
  if (parts.length < 2) return [];

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();
  const results: DiscoveredListing[] = [];

  for (let i = 1; i < parts.length && results.length < 18; i++) {
    const prevTail = parts[i - 1].slice(-500);
    const bodyChunk = parts[i].slice(0, 3500);
    const combinedChunk = `${prevTail}\n${bodyChunk}`;

    // Price — skip "Price on request"
    const priceBlockMatch = bodyChunk.match(
      /<p[^>]*class="[^"]*pc-price[^"]*"[^>]*>([\s\S]*?)<\/p>/i
    );
    const priceRaw = priceBlockMatch
      ? decodeHtmlEntities(priceBlockMatch[1].replace(/<[^>]+>/g, ' '))
      : '';
    if (!priceRaw || /price on request/i.test(priceRaw)) continue;
    const priceMatch = priceRaw.match(/₱\s*([1-9][\d,]+)/);
    const monthlyRentPhp = priceMatch ? parsePositiveNum(priceMatch[1], 3500, 500000) : null;
    if (!monthlyRentPhp) continue;

    // Title + URL
    const titleMatch =
      bodyChunk.match(
        /<a[^>]*class="[^"]*pc-title[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
      ) ||
      bodyChunk.match(
        /<a[^>]*href="([^"]+)"[^>]*class="[^"]*pc-title[^"]*"[^>]*>([\s\S]*?)<\/a>/i
      );
    if (!titleMatch) continue;

    const rawHref = titleMatch[1].trim();
    const url = rawHref.startsWith('http')
      ? rawHref
      : `https://filipinohomes.com${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
    if (!isSafeHttpUrl(url)) continue;

    const titleClean = stripPii(decodeHtmlEntities(titleMatch[2].replace(/<[^>]+>/g, ' '))).cleaned;
    if (!titleClean || titleClean.length < 4) continue;

    // Project / Building Name (may sit in header badge right above pc-body or inside pc-body)
    const projectMatch = combinedChunk.match(
      /<a[^>]*class="[^"]*pc-project[^"]*"[^>]*>([\s\S]*?)<\/a>/i
    );
    let buildingName = projectMatch
      ? stripPii(decodeHtmlEntities(projectMatch[1].replace(/<[^>]+>/g, ' '))).cleaned
      : '';

    // Barangay from title ("... in San Antonio, Makati")
    let barangay = cityInfo.displayCity;
    const inLocationMatch = titleClean.match(/\bin\s+([^,]+)(?:,\s*([^,]+))?/i);
    if (inLocationMatch) {
      const part1 = inLocationMatch[1].trim();
      const part2 = inLocationMatch[2]?.trim() || '';
      if (!buildingName && part1.length >= 3) {
        buildingName = part1;
      } else if (
        part1.length >= 3 &&
        part1.toLowerCase() !== cityInfo.displayCity.toLowerCase() &&
        !/metro manila|philippines/i.test(part1)
      ) {
        barangay = `${part1}, ${part2 && !/metro manila|philippines/i.test(part2) ? part2 : cityInfo.displayCity}`;
      }
    }
    if (!buildingName || buildingName.length < 3) {
      buildingName = titleClean
        .replace(/^(?:studio|\d\s*br|\d[\s-]*bedroom)\s+/i, '')
        .replace(/\s+(?:condo|condominium|unit|apartment)\s+for\s+rent.*$/i, '')
        .split(',')[0]
        .trim();
    }
    if (!buildingName || buildingName.length < 3) buildingName = titleClean.slice(0, 60);

    // Metrics: Bedrooms & Floor Area
    const bedsMatch = bodyChunk.match(
      /aria-label="Bedrooms"[\s\S]{0,260}?<p[^>]*class="[^"]*pc-metric-val[^"]*"[^>]*>\s*(\d+)/i
    );
    const areaMatch = bodyChunk.match(
      /aria-label="Floor Area"[\s\S]{0,260}?<p[^>]*class="[^"]*pc-metric-val[^"]*"[^>]*>\s*([\d.]+)/i
    );
    const subTextMatch = bodyChunk.match(
      /<p[^>]*class="[^"]*pc-sub-text[^"]*"[^>]*>([\s\S]*?)<\/p>/i
    );
    const subText = subTextMatch
      ? stripPii(decodeHtmlEntities(subTextMatch[1].replace(/<[^>]+>/g, ' '))).cleaned
      : '';

    const fallbackSqmMatch = `${titleClean} ${subText} ${barangay}`.match(
      /\b(\d{1,3}(?:\.\d{1,2})?)\s*(?:sq\.?\s*m(?:eters?)?|sqm|m²|m2)\b/i
    );
    const sanitizedFh = sanitizeListingTitleAndLocation({
      title: titleClean,
      buildingName,
      barangay,
      city: cityInfo.displayCity,
    });
    const floorAreaSqm =
      (areaMatch ? parsePositiveNum(areaMatch[1], 10, 600) : null) ??
      sanitizedFh.extractedSqm ??
      (fallbackSqmMatch ? parsePositiveNum(fallbackSqmMatch[1], 10, 600) : null);
    barangay = sanitizedFh.barangay;
    const unitType = bedsMatch
      ? normalizeUnitType(`${bedsMatch[1]}br`)
      : normalizeUnitType(`${subText} ${titleClean}`);
    const furnishing = normalizeFurnishing(`${subText} ${titleClean}`);

    const highlights: string[] = [];
    if (furnishing === 'fully_furnished') highlights.push('Fully furnished');
    else if (furnishing === 'semi_furnished') highlights.push('Semi-furnished');
    else if (furnishing === 'bare') highlights.push('Bare / unfurnished');
    if (/\bBalcony\b/i.test(`${titleClean} ${subText}`) && highlights.length < 3) {
      highlights.push('Balcony');
    }
    if (/\bParking\b/i.test(`${titleClean} ${subText}`) && highlights.length < 3) {
      highlights.push('Parking available');
    }

    const dedupeKey = computeDedupeKey(buildingName, unitType, floorAreaSqm, barangay);
    const item: DiscoveredListing = {
      id: `fh_${dedupeKey}_${monthlyRentPhp}_${i}`,
      dedupeKey,
      title: sanitizedFh.title.slice(0, 120),
      buildingName: buildingName.slice(0, 110),
      barangay: barangay.slice(0, 80),
      city: sanitizedFh.city,
      monthlyRentPhp,
      previousRentPhp: null,
      priceChangedAt: null,
      floorAreaSqm,
      unitType,
      furnishing,
      sources: [
        {
          portal: 'filipinohomes',
          label: PORTAL_LABELS.filipinohomes,
          url,
        },
      ],
      highlights: highlights.slice(0, 3),
      observedAt: nowIso,
      expiresAt: expiresIso,
    };

    if (matchesFilters(item, params)) {
      results.push(item);
    }
  }

  return rankByLocationRelevance(results, params.location).slice(0, 10);
}

/**
 * Direct Live Public HTML Adapter: FilipinoHomes (filipinohomes.com)
 * Zero Gemini quota usage, zero Cloudflare blocks, exact condo project names + metrics.
 */
export class FilipinoHomesAdapter implements ListingSourceAdapter {
  readonly name = 'FilipinoHomesAdapter';

  async searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]> {
    const cityInfo = resolveMetroManilaCity(params.location);
    const targetUrl = `https://filipinohomes.com/for-rent/condominium/in-${cityInfo.filipinoHomesSlug}-philippines`;

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      if (isTransientPortalHttpStatus(resp.status)) {
        throw new PortalTransientUnavailableError('filipinohomes', resp.status);
      }
      throw new Error(`FilipinoHomes returned HTTP ${resp.status}`);
    }

    const html = await resp.text();
    return parseFilipinoHomesHtml(html, params, cityInfo);
  }
}

/**
 * Optional Zero-Gemini-Quota Web Index Adapter (Brave Search API free tier)
 * Only runs when user explicitly opts into WAF-blocked portals (Lamudi/Rentpad/Carousell)
 * AND BRAVE_SEARCH_API_KEY is configured on the server.
 */
export class FreeSearchIndexAdapter implements ListingSourceAdapter {
  readonly name = 'FreeSearchIndexAdapter';
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]> {
    const searchPortals: ListingPortal[] = params.portals.filter(
      (p) => p === 'lamudi' || p === 'rentpad' || p === 'carousell'
    );
    if (!this.apiKey || searchPortals.length === 0) return [];

    const cityInfo = resolveMetroManilaCity(params.location);
    const siteFilter = searchPortals
      .map((p) => PORTAL_DOMAINS[p])
      .filter((d): d is string => Boolean(d))
      .map((d) => `site:${d}`)
      .join(' OR ');

    const unitToken =
      params.unitType && params.unitType !== 'any' ? `${params.unitType.replace('_', ' ')} ` : '';
    const query = `(${siteFilter}) "${params.location}" ${unitToken}condo for rent`;
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=10&country=PH`;

    const resp = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': this.apiKey,
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!resp.ok) {
      throw new Error(`Brave Search API returned HTTP ${resp.status}`);
    }

    const json = (await resp.json()) as {
      web?: {
        results?: Array<{
          title?: string;
          url?: string;
          description?: string;
        }>;
      };
    };

    const webResults = Array.isArray(json.web?.results) ? json.web.results : [];
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();
    const normalized: DiscoveredListing[] = [];

    for (let i = 0; i < webResults.length; i++) {
      const entry = webResults[i];
      const itemUrl = entry.url || '';
      if (!isSafeHttpUrl(itemUrl)) continue;
      const portal = detectPortalFromUrl(itemUrl);
      if (!searchPortals.includes(portal)) continue;

      const cleanTitle = stripPii(decodeHtmlEntities(entry.title || '')).cleaned;
      const cleanDesc = stripPii(decodeHtmlEntities(entry.description || '')).cleaned;
      if (!cleanTitle || cleanTitle.length < 6) continue;

      const combined = `${cleanTitle} ${cleanDesc}`;
      const priceMatch = combined.match(/(?:₱|PHP|Php)\s*([1-9][\d,]{3,6})/i);
      const monthlyRentPhp = priceMatch ? parsePositiveNum(priceMatch[1], 3500, 500000) : null;
      const sqmMatch = combined.match(/\b(\d{1,3}(?:\.\d{1,2})?)\s*(?:sqm|sq\.?\s*m|m2|m²)\b/i);
      const floorAreaSqm = sqmMatch ? parsePositiveNum(sqmMatch[1], 10, 600) : null;
      const unitType = normalizeUnitType(combined);
      const furnishing = normalizeFurnishing(combined);

      const buildingMatch = cleanTitle.match(/\b(?:at|in)\s+([^,|–-]{3,55})/i);
      const buildingName = (
        buildingMatch?.[1] ||
        cleanTitle.split(/[|–-]/)[0] ||
        cleanTitle
      ).trim();

      const dedupeKey = computeDedupeKey(buildingName, unitType, floorAreaSqm, params.location);
      const item: DiscoveredListing = {
        id: `brv_${dedupeKey}_${monthlyRentPhp || i}_${i}`,
        dedupeKey,
        title: cleanTitle.slice(0, 120),
        buildingName: buildingName.slice(0, 110),
        barangay: params.location.slice(0, 80),
        city: cityInfo.displayCity,
        monthlyRentPhp,
        previousRentPhp: null,
        priceChangedAt: null,
        floorAreaSqm,
        unitType,
        furnishing,
        sources: [
          {
            portal,
            label: PORTAL_LABELS[portal],
            url: itemUrl,
          },
        ],
        highlights: furnishing !== 'unknown' ? [furnishing.replace('_', ' ')] : [],
        observedAt: nowIso,
        expiresAt: expiresIso,
      };

      if (matchesFilters(item, params)) {
        normalized.push(item);
      }
    }

    return deduplicateListings(normalized).slice(0, 8);
  }
}

/**
 * Tier 1 Supplementary Adapter: Gemini Interactions API + Google Search Grounding
 * Opt-in fallback for WAF-protected portals (Lamudi, Rentpad, Carousell) when user explicitly toggles them on.
 */
export class SearchGroundedPortalAdapter implements ListingSourceAdapter {
  readonly name = 'SearchGroundedPortalAdapter';
  private readonly ai: GoogleGenAI;

  constructor(ai: GoogleGenAI) {
    this.ai = ai;
  }

  async searchListings(params: ListingSearchParams): Promise<DiscoveredListing[]> {
    const searchPortals = params.portals.filter(
      (p) => p === 'lamudi' || p === 'rentpad' || p === 'carousell'
    );
    if (searchPortals.length === 0) return [];

    const sitesPrompt = searchPortals
      .map((p) => PORTAL_DOMAINS[p])
      .filter((d): d is string => Boolean(d))
      .join(', ');

    const budgetConstraint = params.maxBudgetPhp
      ? `Maximum monthly rent: PHP ${params.maxBudgetPhp.toLocaleString()}`
      : 'Any monthly rent budget';
    const unitConstraint =
      params.unitType && params.unitType !== 'any'
        ? `Preferred unit type: ${params.unitType}`
        : 'Any residential condo/apartment unit type (studio, 1BR, 2BR, etc.)';

    const prompt = `Search for real, currently indexed long-term residential rental listings in Metro Manila, Philippines matching this query:
- Target Location: ${params.location}, Metro Manila, Philippines
- ${budgetConstraint}
- ${unitConstraint}
- Focus on publicly indexed listings from: ${sitesPrompt}.

Rules:
1. Return ONLY real rental listings actually found in your Google Search results—NEVER invent or fabricate listings, buildings, prices, or URLs.
2. Exclude personal landlord/broker names, phone numbers, mobile numbers, and email addresses completely.
3. Extract up to 6 distinct listings if available.

Return ONLY a single raw JSON object (no markdown fences, no prose):
{
  "listings": [
    {
      "title": "Short clean listing title",
      "buildingName": "Exact condo or apartment building name",
      "barangay": "Barangay or village name",
      "city": "Metro Manila city",
      "monthlyRentPhp": 22000,
      "floorAreaSqm": 28,
      "unitType": "studio | 1br | 2br | 3br_plus | bedspace | house | unknown",
      "furnishing": "bare | semi_furnished | fully_furnished | unknown",
      "portal": "lamudi | rentpad | carousell | other",
      "sourceUrl": "https://...",
      "highlights": ["Short factual unit highlight without contact info"]
    }
  ]
}`;

    const interaction = await this.ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const citationUrls: Array<{ title: string; url: string; portal: ListingPortal }> = [];
    const seenCite = new Set<string>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && isSafeHttpUrl(ann.url) && !seenCite.has(ann.url)) {
                seenCite.add(ann.url);
                citationUrls.push({
                  title: ann.title || '',
                  url: ann.url,
                  portal: detectPortalFromUrl(ann.url),
                });
              }
            }
          }
        }
      }
    }

    const parsed = extractJsonPayload(interaction.output_text || '{"listings":[]}');
    const rawList = Array.isArray(parsed.listings) ? parsed.listings : [];
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const expiresIso = new Date(now + ACTIVE_FEED_TTL_MS).toISOString();

    const normalized: DiscoveredListing[] = [];

    for (let i = 0; i < rawList.length; i++) {
      const entry = rawList[i] as Record<string, unknown>;
      const rawTitle = stripPii(String(entry.title || '')).cleaned;
      const rawBuilding = stripPii(String(entry.buildingName || '')).cleaned;
      const rawBarangay = stripPii(String(entry.barangay || '')).cleaned;
      const rawCity = stripPii(String(entry.city || 'Metro Manila')).cleaned || 'Metro Manila';

      const buildingName = rawBuilding || rawTitle;
      if (!buildingName || buildingName.length < 3) continue;

      const monthlyRentPhp = parsePositiveNum(entry.monthlyRentPhp, 3000, 600000);
      const floorAreaSqm = parsePositiveNum(entry.floorAreaSqm, 8, 1200);
      const unitType = normalizeUnitType(entry.unitType);
      const furnishing = normalizeFurnishing(entry.furnishing);

      let url: string | null = isSafeHttpUrl(String(entry.sourceUrl || ''))
        ? String(entry.sourceUrl)
        : null;
      const rawPortalStr = String(entry.portal || '').toLowerCase();
      let portal: ListingPortal =
        rawPortalStr === 'lamudi' ||
        rawPortalStr === 'rentpad' ||
        rawPortalStr === 'rent_ph' ||
        rawPortalStr === 'carousell' ||
        rawPortalStr === 'dotproperty' ||
        rawPortalStr === 'hoppler' ||
        rawPortalStr === 'filipinohomes'
          ? (rawPortalStr as ListingPortal)
          : detectPortalFromUrl(url);

      if (!url) {
        const bldgLower = buildingName.toLowerCase().split(' ')[0];
        const matchedCite =
          citationUrls.find(
            (c) =>
              (c.portal === portal || portal === 'other') &&
              (c.title.toLowerCase().includes(bldgLower) || c.url.toLowerCase().includes(bldgLower))
          ) || citationUrls.find((c) => c.portal === portal);
        if (matchedCite) {
          url = matchedCite.url;
          portal = matchedCite.portal;
        }
      } else {
        const detected = detectPortalFromUrl(url);
        if (detected !== 'other') portal = detected;
      }

      const highlights = Array.isArray(entry.highlights)
        ? entry.highlights
            .map((h) => stripPii(String(h || '')).cleaned)
            .filter((h) => h.length >= 3 && h.length <= 80)
            .slice(0, 3)
        : [];

      const dedupeKey = computeDedupeKey(buildingName, unitType, floorAreaSqm, rawBarangay || rawCity);
      const sourceLink: ListingSourceLink = {
        portal,
        label: PORTAL_LABELS[portal],
        url,
      };

      const item: DiscoveredListing = {
        id: `sg_${dedupeKey}_${monthlyRentPhp || i}_${i}`,
        dedupeKey,
        title: (rawTitle || `${buildingName} Rental`).slice(0, 120),
        buildingName: buildingName.slice(0, 120),
        barangay: rawBarangay || params.location,
        city: rawCity.slice(0, 60),
        monthlyRentPhp,
        previousRentPhp: null,
        priceChangedAt: null,
        floorAreaSqm,
        unitType,
        furnishing,
        sources: [sourceLink],
        highlights,
        observedAt: nowIso,
        expiresAt: expiresIso,
      };

      if (matchesFilters(item, params)) {
        normalized.push(item);
      }
    }

    return deduplicateListings(normalized).slice(0, 8);
  }
}
