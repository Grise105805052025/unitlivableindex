import { PERSONA_PRESETS, PILLAR_PALETTE, type PillarKey, type ScoreTier } from './scoring';

export type TrustSheetSection = 'methodology' | 'sources' | 'privacy';

export interface TrustPillarSummary {
  key: PillarKey;
  title: string;
  balancedWeightPct: number;
  dotClass: string;
  summary: string;
}

export interface TrustScoreTierInfo {
  tier: ScoreTier;
  range: string;
  meaning: string;
}

export interface TrustDataSource {
  id: string;
  name: string;
  category: string;
  usage: string;
  cadence: string;
  url: string;
}

const BALANCED = PERSONA_PRESETS.balanced.weights;

export const TRUST_PILLAR_SUMMARIES: TrustPillarSummary[] = [
  {
    key: 'S1',
    title: 'Value for Money',
    balancedWeightPct: Math.round(BALANCED.w1 * 100),
    dotClass: PILLAR_PALETTE.S1.dotClass,
    summary:
      'Compares the unit rate (₱/sqm) against its local barangay median using a smooth curve anchored at 75 for exact market median.',
  },
  {
    key: 'S2',
    title: 'Accessibility & Mobility',
    balancedWeightPct: Math.round(BALANCED.w2 * 100),
    dotClass: PILLAR_PALETTE.S2.dotClass,
    summary:
      'Blends nearest transit hub distance (30%), Sakay.ph route coverage within 500m (30%), and rush-hour vs. off-peak Traffic Tax to your target CBD (40%).',
  },
  {
    key: 'S3',
    title: 'Hazards, Resilience & Safety',
    balancedWeightPct: Math.round(BALANCED.w3 * 100),
    dotClass: PILLAR_PALETTE.S3.dotClass,
    summary:
      'Starts at 100 and deducts for barangay flood exposure, West Valley Fault proximity, verified 36-month fire or utility outage signals, plus a 24/7 street activity bonus.',
  },
  {
    key: 'S4',
    title: 'Amenities & Walkability',
    balancedWeightPct: Math.round(BALANCED.w4 * 100),
    dotClass: PILLAR_PALETTE.S4.dotClass,
    summary:
      '100-point daily errand rubric across 7 anchors (grocery, 24/7 store, pharmacy, hospital or clinic, water station, laundry, gym), grocery affordability, delivery density, and park/noise buffer.',
  },
  {
    key: 'S5',
    title: 'Building Sentiment',
    balancedWeightPct: Math.round(BALANCED.w5 * 100),
    dotClass: PILLAR_PALETTE.S5.dotClass,
    summary:
      'Converts recency-weighted resident reviews into a 0–100 health score with small-sample protection (<10 reviews) and deductions for recurring elevator, pest, water, or PMO red flags.',
  },
  {
    key: 'S6',
    title: 'Digital Connectivity',
    balancedWeightPct: Math.round(BALANCED.w6 * 100),
    dotClass: PILLAR_PALETTE.S6.dotClass,
    summary:
      'Measures confirmed Fiber ISP redundancy (PLDT, Converge, Globe, Sky — 70%) plus optional ocular indoor mobile/5G signal (30%), re-weighting cleanly to 100% Fiber when unchecked.',
  },
];

export const TRUST_SCORE_TIERS: TrustScoreTierInfo[] = [
  {
    tier: 'Strong',
    range: '80–100',
    meaning: 'Standout fundamentals with strong value, mobility, or neighborhood resilience.',
  },
  {
    tier: 'Good',
    range: '65–79',
    meaning: 'Solid everyday baseline (exact market-median rent sits at 75).',
  },
  {
    tier: 'Fair',
    range: '50–64',
    meaning: 'Workable option with clear trade-offs worth inspecting in person.',
  },
  {
    tier: 'Weak',
    range: '0–49',
    meaning: 'Notable pricing, commute, hazard, or building-health red flags.',
  },
  {
    tier: 'No Data',
    range: '—',
    meaning: 'Excluded or unavailable; remaining pillars re-weight automatically to 100%.',
  },
];

export const TRUST_DISCLAIMER_TEXT =
  'Scores, rent medians, commute ratios, and hazard indicators are automated research estimates designed to help you compare Metro Manila rentals faster. They are not a certified engineering inspection, legal review, or brokerage guarantee. Always verify actual monthly association dues, lease terms, fiber port slots, and building conditions in person before paying a reservation or security deposit.';

export const TRUST_DATA_SOURCES: TrustDataSource[] = [
  {
    id: 'google-maps',
    name: 'Google Maps Platform',
    category: 'Walkability, Commute & Reviews',
    usage:
      'Places API (New) and Routes API power 1 km / 2 km neighborhood anchors, rush-hour Traffic Tax, and aggregate building ratings.',
    cadence: 'Live on demand · 15-minute session cache only',
    url: 'https://mapsplatform.google.com/',
  },
  {
    id: 'phivolcs',
    name: 'PHIVOLCS',
    category: 'Active Fault Proximity',
    usage:
      'West Valley Fault System trace coordinates used to compute deterministic fault proximity tiers (<200m, 200m–1 km, >1 km).',
    cadence: 'Deterministic local geometry',
    url: 'https://www.phivolcs.dost.gov.ph/',
  },
  {
    id: 'up-noah',
    name: 'UP NOAH',
    category: 'Flood Susceptibility',
    usage:
      'Metro Manila barangay-level flood susceptibility reference baselines used in S3 resilience scoring.',
    cadence: 'Curated barangay baseline + live incident screening',
    url: 'https://noah.up.edu.ph/',
  },
  {
    id: 'sakay-gtfs',
    name: 'Sakay.ph Open GTFS',
    category: 'Public Transit Coverage',
    usage:
      'Open Metro Manila transit stops, routes, and modes (rail, bus, jeepney, UV Express, ferry) within a 500m walk.',
    cadence: 'Zero-quota local index · 30-day refresh',
    url: 'https://github.com/sakayph/gtfs',
  },
  {
    id: 'open-meteo-osm',
    name: 'Open-Meteo & OpenStreetMap',
    category: 'Deep Spatial Terrain & Street Context',
    usage:
      '5-point elevation micro-basin analysis (Open-Meteo) plus waterway, arterial road, narrow alley, and fire-station proximity via Overpass.',
    cadence: 'Zero-quota on Deep Verify · 30-day non-Maps cache',
    url: 'https://open-meteo.com/',
  },
  {
    id: 'news-txtfire',
    name: 'Google News PH RSS & TXTFIRE',
    category: 'Recent Fire, Flood & Outage Signals',
    usage:
      'Rolling 36-month local incident screening for Metro Manila fires, street floods, and power/water interruptions with 3-stage false-positive filtering.',
    cadence: 'Live RSS & archive lookup · 30-day cache',
    url: 'https://www.txtfire.net/',
  },
  {
    id: 'ph-portals',
    name: 'Philippine Rental Portals',
    category: 'Public Rental Discovery',
    usage:
      'Direct listing discovery across Rent.ph, DotProperty, Hoppler, and FilipinoHomes with direct attribution links back to each original listing.',
    cadence: 'On-demand search · 48-hour feed cache',
    url: 'https://www.dotproperty.com.ph/',
  },
];

export const TRUST_PRIVACY_HIGHLIGHTS: Array<{ title: string; detail: string }> = [
  {
    title: 'Guest mode stays on your device',
    detail:
      'Without signing in, your saved units, persona weights, and 15-minute Discover continuity stay strictly in your browser storage and never touch a database.',
  },
  {
    title: 'Private per-account cloud sync',
    detail:
      'Signing in with Google syncs only your saved evaluations and persona preferences into isolated per-user Firestore records that no other account can read or modify.',
  },
  {
    title: 'Automatic contact & PII redaction',
    detail:
      'Pasting messy listings or sharing scorecards automatically strips mobile numbers, landlines, email addresses, and broker handles, and never exports raw reviewer quotes.',
  },
];
