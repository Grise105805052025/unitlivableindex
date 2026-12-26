import type { GoogleGenAI } from '@google/genai';
import {
  computeDedupeKey,
  detectPortalFromUrl,
  isSafeHttpUrl,
  PORTAL_LABELS,
  stripPii,
  type DiscoveredListing,
  type FurnishingType,
  type ListingPortal,
  type ListingSourceLink,
  type UnitType,
} from '../src/lib/listings';
import { ACTIVE_FEED_TTL_MS } from './marketStore';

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

const PORTAL_DOMAINS: Partial<Record<ListingPortal, string>> = {
  lamudi: 'lamudi.com.ph',
  rentpad: 'rentpad.com.ph',
  rent_ph: 'rent.ph',
  carousell: 'carousell.ph',
  dotproperty: 'dotproperty.com.ph',
};

const METRO_MANILA_CITY_SLUGS: Array<{
  keywords: string[];
  dotPropertySlug: string;
  rentPhSlug: string;
  displayCity: string;
}> = [
  {
    keywords: ['makati', 'salcedo', 'legazpi', 'rockwell', 'poblacion', 'bel-air', 'ayala', 'san lorenzo', 'guadalupe', 'pio del pilar'],
    dotPropertySlug: 'makati',
    rentPhSlug: 'makati',
    displayCity: 'Makati',
  },
  {
    keywords: ['taguig', 'bgc', 'bonifacio', 'mckinley', 'acacia', 'uptown', 'fort'],
    dotPropertySlug: 'taguig',
    rentPhSlug: 'taguig',
    displayCity: 'Taguig',
  },
  {
    keywords: ['mandaluyong', 'greenfield', 'shaw', 'boni', 'highway hills', 'barangka', 'acqua', 'pioneer', 'wack-wack'],
    dotPropertySlug: 'mandaluyong',
    rentPhSlug: 'mandaluyong',
    displayCity: 'Mandaluyong',
  },
  {
    keywords: ['pasig', 'kapitolyo', 'ortigas', 'san antonio', 'tiendesitas', 'arcovia', 'ugong', 'rosario'],
    dotPropertySlug: 'pasig',
    rentPhSlug: 'pasig',
    displayCity: 'Pasig',
  },
  {
    keywords: ['quezon city', 'qc', 'katipunan', 'cubao', 'eastwood', 'diliman', 'timog', 'tomas morato', 'vertis', 'trinoma', 'new manila', 'commonwealth', 'fairview'],
    dotPropertySlug: 'quezon-city',
    rentPhSlug: 'quezon-city',
    displayCity: 'Quezon City',
  },
  {
    keywords: ['manila', 'taft', 'ermita', 'malate', 'binondo', 'sampaloc', 'ust', 'intramuros', 'paco', 'sta mesa'],
    dotPropertySlug: 'manila',
    rentPhSlug: 'manila',
    displayCity: 'Manila',
  },
  {
    keywords: ['pasay', 'moa', 'bay area', 'newport', 'mall of asia'],
    dotPropertySlug: 'pasay',
    rentPhSlug: 'pasay',
    displayCity: 'Pasay',
  },
  {
    keywords: ['paranaque', 'parañaque', 'bf homes', 'bicutan', 'sucat', 'aseana', 'moonwalk'],
    dotPropertySlug: 'paranaque',
    rentPhSlug: 'paranaque',
    displayCity: 'Parañaque',
  },
  {
    keywords: ['muntinlupa', 'alabang', 'filinvest', 'ayala alabang', 'cupang'],
    dotPropertySlug: 'muntinlupa',
    rentPhSlug: 'muntinlupa',
    displayCity: 'Muntinlupa',
  },
  {
    keywords: ['san juan', 'greenhills', 'little baguio'],
    dotPropertySlug: 'san-juan',
    rentPhSlug: 'san-juan',
    displayCity: 'San Juan',
  },
  {
    keywords: ['marikina', 'concepcion', 'marikina heights'],
    dotPropertySlug: 'marikina',
    rentPhSlug: 'marikina',
    displayCity: 'Marikina',
  },
  {
    keywords: ['las pinas', 'las piñas', 'almanza', 'talon'],
    dotPropertySlug: 'las-pinas',
    rentPhSlug: 'las-pinas',
    displayCity: 'Las Piñas',
  },
];

function resolveMetroManilaCity(location: string) {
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
    displayCity: 'Metro Manila',
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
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

export function deduplicateListings(items: DiscoveredListing[]): DiscoveredListing[] {
  const merged: DiscoveredListing[] = [];

  for (const item of items) {
    const existing = merged.find((m) => {
      if (m.dedupeKey !== item.dedupeKey) return false;
      if (m.monthlyRentPhp && item.monthlyRentPhp) {
        const diffRatio =
          Math.abs(m.monthlyRentPhp - item.monthlyRentPhp) / Math.max(m.monthlyRentPhp, 1);
        return diffRatio <= 0.06;
      }
      return true;
    });

    if (!existing) {
      merged.push(item);
    } else {
      const seenUrls = new Set(existing.sources.map((s) => s.url || s.portal));
      for (const src of item.sources) {
        const key = src.url || src.portal;
        if (!seenUrls.has(key)) {
          existing.sources.push(src);
          seenUrls.add(key);
        }
      }
      if (!existing.floorAreaSqm && item.floorAreaSqm) {
        existing.floorAreaSqm = item.floorAreaSqm;
      }
      if (!existing.monthlyRentPhp && item.monthlyRentPhp) {
        existing.monthlyRentPhp = item.monthlyRentPhp;
      }
      if (existing.furnishing === 'unknown' && item.furnishing !== 'unknown') {
        existing.furnishing = item.furnishing;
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

      // Title is text before the price (and city line)
      const beforePrice = cleanInfo.slice(0, priceMatch?.index ?? 180).trim();
      const titleClean = beforePrice
        .replace(new RegExp(`${cityInfo.displayCity},\\s*Metro Manila$`, 'i'), '')
        .replace(/Metro Manila$/i, '')
        .trim();
      if (!titleClean || titleClean.length < 5) continue;

      // Extract building name & barangay from standard DotProperty title ("2 Bedroom Condo for rent in Axis Residences, Highway Hills, Metro Manila near MRT-3 Boni")
      let buildingName = titleClean;
      let barangay = cityInfo.displayCity;
      const inMatch = titleClean.match(/\bin\s+([^,]+)(?:,\s*([^,]+))?/i);
      if (inMatch) {
        buildingName = inMatch[1].replace(/\s+near\s+.*$/i, '').trim();
        if (inMatch[2] && !/metro manila/i.test(inMatch[2])) {
          barangay = `${inMatch[2].replace(/\s+near\s+.*$/i, '').trim()}, ${cityInfo.displayCity}`;
        }
      }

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
        title: titleClean.slice(0, 120),
        buildingName: buildingName.slice(0, 110),
        barangay: barangay.slice(0, 80),
        city: cityInfo.displayCity,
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

/**
 * Tier 1 Supplementary Adapter: Gemini Interactions API + Google Search Grounding
 * Targets Cloudflare-protected portals (Lamudi, Rentpad, Carousell) when Gemini Search quota is available.
 */
export class SearchGroundedPortalAdapter implements ListingSourceAdapter {
  readonly name = 'SearchGroundedPortalAdapter';

  constructor(private readonly ai: GoogleGenAI) {}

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
        rawPortalStr === 'dotproperty'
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
