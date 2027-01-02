import type {
  Citation,
  CitationCategory,
  FaultProximityTier,
  FireRiskTier,
  FloodRiskTier,
  IndoorSignalTier,
  ReviewSignal,
} from '../src/lib/scoring.ts';

export type HazardDataSourceMode = 'direct_ph' | 'deep_spatial_verified' | 'deep_web_verified';

export interface RssNewsItem {
  title: string;
  link: string;
  pubDate: string | null;
  publishedAtMs: number | null;
  source: string;
}

export interface TxtfireHistoricalItem {
  title: string;
  link: string;
  date: string;
}

export interface FaultProximityResult {
  tier: FaultProximityTier;
  distanceMeters: number;
  nearestSegmentLabel: string;
  summary: string;
}

export interface FloodBaselineResult {
  tier: FloodRiskTier;
  matchedArea: string | null;
  summary: string;
}

export interface FiberDetectionResult {
  fiberProviders: string[];
  fiberChecked: boolean;
  fiberSourceNote: string;
  indoorSignalTier: IndoorSignalTier;
}

export interface DirectPhEvidenceBundle {
  areaQueryLabel: string;
  fault: FaultProximityResult;
  floodBaseline: FloodBaselineResult;
  fireNewsItems: RssNewsItem[];
  floodNewsItems: RssNewsItem[];
  outageNewsItems: RssNewsItem[];
  constructionNewsItems: RssNewsItem[];
  txtfireItems: TxtfireHistoricalItem[];
  fiber: FiberDetectionResult;
  citations: Citation[];
}

export interface DirectHazardProfileResult {
  floodRiskTier: FloodRiskTier;
  floodSummary: string;
  faultProximityTier: FaultProximityTier;
  faultDistanceMeters: number | null;
  faultSummary: string;
  fireRiskTier: FireRiskTier;
  fireSummary: string;
  fireIncidentCount36m: number | null;
  utilityOutageClusters: number;
  utilitySummary: string;
  fiberProviders: string[];
  fiberChecked: boolean;
  fiberSourceNote: string;
  indoorSignalTier: IndoorSignalTier;
  chokepointSummary: string;
  constructionAdvisory: string;
  sentimentSummary: string | null;
  hazardCitations: Citation[];
  dataSourceMode: HazardDataSourceMode;
  siteElevationMeters?: number | null;
  basinDipMeters?: number | null;
  nearestWaterway?: { name: string; distanceMeters: number } | null;
  nearestFireStation?: { name: string; distanceMeters: number } | null;
}

// ============================================================================
// 1. PHIVOLCS West Valley Fault Metro Manila Polyline (North -> South trace)
// ============================================================================
// Coordinate trace following the published PHIVOLCS Valley Fault System Atlas
// through Rodriguez/San Mateo, QC East, Marikina, Pasig/C5, Taguig/BGC East,
// Muntinlupa, and San Pedro border.
const WEST_VALLEY_FAULT_TRACE: Array<{ lat: number; lng: number; label: string }> = [
  { lat: 14.748, lng: 121.132, label: 'Rodriguez / San Mateo border' },
  { lat: 14.716, lng: 121.119, label: 'Bagong Silangan / San Mateo' },
  { lat: 14.688, lng: 121.106, label: 'Batasan Hills / Payatas East' },
  { lat: 14.668, lng: 121.094, label: 'Loyola Grand Villas / Tumana' },
  { lat: 14.652, lng: 121.086, label: 'Pansol / Industrial Valley Marikina' },
  { lat: 14.637, lng: 121.083, label: 'Barangka / Katipunan East' },
  { lat: 14.622, lng: 121.081, label: 'Blue Ridge / White Plains' },
  { lat: 14.609, lng: 121.080, label: 'Eastwood / Libis / Bagumbayan' },
  { lat: 14.594, lng: 121.078, label: 'Greenmeadows / Corinthian Gardens' },
  { lat: 14.582, lng: 121.075, label: 'Ugong Norte / Valle Verde East' },
  { lat: 14.570, lng: 121.071, label: 'Ugong / C5 Pasig corridor' },
  { lat: 14.558, lng: 121.068, label: 'Bagong Ilog / Kawilihan' },
  { lat: 14.547, lng: 121.064, label: 'East Rembo / Pembo / C5 Taguig' },
  { lat: 14.536, lng: 121.060, label: 'BGC East / McKinley Hill East' },
  { lat: 14.524, lng: 121.055, label: 'Ususan / Pinagsama Taguig' },
  { lat: 14.509, lng: 121.051, label: 'Western Bicutan / Maharlika' },
  { lat: 14.492, lng: 121.049, label: 'Upper & Lower Bicutan' },
  { lat: 14.474, lng: 121.047, label: 'Sucat / Bagumbayan Taguig' },
  { lat: 14.454, lng: 121.045, label: 'Sucat / Cupang Muntinlupa' },
  { lat: 14.434, lng: 121.042, label: 'Cupang / Alabang East' },
  { lat: 14.416, lng: 121.039, label: 'Alabang / Filinvest East' },
  { lat: 14.397, lng: 121.036, label: 'Bayanan / Putatan Muntinlupa' },
  { lat: 14.376, lng: 121.033, label: 'Poblacion / Tunasan Muntinlupa' },
  { lat: 14.355, lng: 121.030, label: 'Tunasan / San Pedro border' },
];

function pointToSegmentDistanceMeters(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const rad = Math.PI / 180;
  const meanLat = ((aLat + bLat + pLat) / 3) * rad;
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos(meanLat);

  const px = (pLng - aLng) * metersPerDegLng;
  const py = (pLat - aLat) * metersPerDegLat;
  const bx = (bLng - aLng) * metersPerDegLng;
  const by = (bLat - aLat) * metersPerDegLat;

  const segLenSq = bx * bx + by * by;
  const t = segLenSq > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / segLenSq)) : 0;
  const dx = px - t * bx;
  const dy = py - t * by;
  return Math.round(Math.sqrt(dx * dx + dy * dy));
}

export function computeWestValleyFaultProximity(lat: number, lng: number): FaultProximityResult {
  let bestDist = Infinity;
  let bestLabel = WEST_VALLEY_FAULT_TRACE[0].label;

  for (let i = 0; i < WEST_VALLEY_FAULT_TRACE.length - 1; i++) {
    const a = WEST_VALLEY_FAULT_TRACE[i];
    const b = WEST_VALLEY_FAULT_TRACE[i + 1];
    const d = pointToSegmentDistanceMeters(lat, lng, a.lat, a.lng, b.lat, b.lng);
    if (d < bestDist) {
      bestDist = d;
      bestLabel = a.label;
    }
  }

  const distanceMeters = Number.isFinite(bestDist) ? bestDist : 5000;
  const kmText =
    distanceMeters >= 1000
      ? `${(distanceMeters / 1000).toFixed(2)} km`
      : `${distanceMeters} m`;

  if (distanceMeters < 200) {
    return {
      tier: 'lt_200m',
      distanceMeters,
      nearestSegmentLabel: bestLabel,
      summary: `Approx. ${kmText} from the PHIVOLCS West Valley Fault trace (${bestLabel}). Verify exact lot buffer on PHIVOLCS FaultFinder before signing.`,
    };
  }
  if (distanceMeters <= 1000) {
    return {
      tier: '200m_to_1km',
      distanceMeters,
      nearestSegmentLabel: bestLabel,
      summary: `Approx. ${kmText} from the PHIVOLCS West Valley Fault trace (${bestLabel}). Within the 1 km proximity band; confirm structural seismic certification.`,
    };
  }
  return {
    tier: 'gt_1km',
    distanceMeters,
    nearestSegmentLabel: bestLabel,
    summary: `Approx. ${kmText} from the PHIVOLCS West Valley Fault trace (nearest segment: ${bestLabel}) — safely outside the 1 km fault buffer.`,
  };
}

// ============================================================================
// 2. Curated Metro Manila UP NOAH Barangay / Corridor Flood Index
// ============================================================================
interface FloodRule {
  keywords: string[];
  tier: FloodRiskTier;
  areaLabel: string;
  note: string;
}

const NOAH_FLOOD_RULES: FloodRule[] = [
  // Low susceptibility: elevated ridges & modern master-planned CBD estates
  {
    keywords: ['bgc', 'bonifacio global city', 'fort bonifacio', 'high street', 'serendra', 'uptown bonifacio', 'burgos circle'],
    tier: 'low',
    areaLabel: 'Fort Bonifacio / BGC',
    note: 'Elevated plateau with dedicated underground detention tanks; UP NOAH rates core BGC low flood susceptibility.',
  },
  {
    keywords: ['mckinley hill', 'mckinley west'],
    tier: 'low',
    areaLabel: 'McKinley Hill / West, Taguig',
    note: 'Elevated master-planned estate rated low flood susceptibility on UP NOAH maps.',
  },
  {
    keywords: ['legazpi village', 'salcedo village', 'bel-air', 'rockwell', 'san lorenzo', 'urdaneta', 'ayala triangle', 'makati cbd', 'makati ave'],
    tier: 'low',
    areaLabel: 'Makati CBD / Rockwell',
    note: 'Core Makati CBD and Rockwell sit on higher terrain with upgraded drainage (low UP NOAH susceptibility; watch low edges near Chino Roces/Buendia in extreme storms).',
  },
  {
    keywords: ['ortigas center', 'san antonio, pasig', 'emerald ave', 'julia vargas', 'garnet', 'ruby rd', 'm sapphire'],
    tier: 'low',
    areaLabel: 'Ortigas Center Core',
    note: 'Elevated ridge along Ortigas Center core with low UP NOAH flood susceptibility.',
  },
  {
    keywords: ['wack-wack', 'wack wack', 'greenfield district', 'addition hills'],
    tier: 'low',
    areaLabel: 'Wack-Wack / Greenfield Ridge, Mandaluyong',
    note: 'Elevated Mandaluyong ridge rated low flood susceptibility on UP NOAH maps.',
  },
  {
    keywords: ['loyola heights', 'katipunan', 'white plains', 'blue ridge', 'new manila', 'up diliman', 'ayala heights', 'teacher\'s village', 'teachers village', 'sikatuna'],
    tier: 'low',
    areaLabel: 'Katipunan / Loyola / New Manila Ridge, QC',
    note: 'Elevated Quezon City plateau rated low flood susceptibility on UP NOAH.',
  },
  {
    keywords: ['eastwood', 'bagumbayan, quezon'],
    tier: 'low',
    areaLabel: 'Eastwood City, QC',
    note: 'Elevated commercial/residential podium estate (low internal UP NOAH flood risk; note C5 approaches during severe typhoons).',
  },
  {
    keywords: ['filinvest city', 'ayala alabang', 'alabang hills', 'madrigal'],
    tier: 'low',
    areaLabel: 'Filinvest City / Ayala Alabang',
    note: 'Elevated southern estate with engineered drainage (low UP NOAH flood susceptibility).',
  },
  {
    keywords: ['greenhills', 'williams', 'valencia, quezon'],
    tier: 'low',
    areaLabel: 'Greenhills / Valencia Ridge',
    note: 'Higher elevation ridge along San Juan / New Manila with low UP NOAH flood susceptibility.',
  },

  // High susceptibility: documented UP NOAH 5-yr / 25-yr flood zones
  {
    keywords: ['malabon', 'navotas', 'valenzuela', 'tullahan'],
    tier: 'high',
    areaLabel: 'CAMANAVA Low-Lying Basin',
    note: 'UP NOAH flags high flood susceptibility across low-lying CAMANAVA coastal and river-basin corridors during heavy rains and high tide.',
  },
  {
    keywords: ['espana', 'españa', 'sampaloc', 'sta. mesa', 'santa mesa', 'ust', 'morayta', 'quiapo', 'binondo', 'tondo', 'paco', 'pandacan', 'malate', 'ermita', 'taft ave', 'vito cruz', 'san andres', 'intramuros'],
    tier: 'high',
    areaLabel: 'Low-Lying Manila Basin',
    note: 'UP NOAH marks España, Sampaloc, Taft, and low-lying Manila districts as high flood susceptibility during intense habagat or typhoon rainfall.',
  },
  {
    keywords: ['tumana', 'nangka', 'malanday', 'provident', 'marikina', 'barangka', 'sto. nino', 'santo nino', 'tanyong', 'calumpang'],
    tier: 'high',
    areaLabel: 'Marikina River Valley',
    note: 'UP NOAH marks Marikina Valley river-adjacent barangays high flood susceptibility during prolonged monsoon surges.',
  },
  {
    keywords: ['santolan, pasig', 'rosario, pasig', 'manggahan', 'pinagbuhatan', 'maybunga', 'kalawaan', 'san joaquin, pasig', 'cainta'],
    tier: 'high',
    areaLabel: 'Pasig / Manggahan Floodway Corridor',
    note: 'UP NOAH flags high flood susceptibility along Pasig River and Manggahan Floodway lowlands.',
  },
  {
    keywords: ['araneta ave', 'talayan', 'tatalon', 'roxas district', 'sto. domingo', 'santo domingo', 'damayan', 'masambong', 'bagong silangan', 'del monte'],
    tier: 'high',
    areaLabel: 'San Juan River / Araneta Basin, QC',
    note: 'UP NOAH marks the Araneta Ave / Talayan / Tatalon creek basin high flood susceptibility.',
  },
  {
    keywords: ['maysilo', 'plainview', 'hulo', 'barangka drive', 'namayan', 'vergara'],
    tier: 'high',
    areaLabel: 'Maysilo / Pasig Riverbank, Mandaluyong',
    note: 'UP NOAH flags Maysilo Circle and low-lying Mandaluyong riverside barangays high flood susceptibility.',
  },
  {
    keywords: ['pateros', 'napindan', 'hagonoy, taguig', 'tipas', 'sta. ana, taguig', 'lower bicutan'],
    tier: 'high',
    areaLabel: 'Pateros / Laguna Lake Shoreline',
    note: 'UP NOAH flags high flood susceptibility along Pateros waterways and Laguna de Bay lakeside barangays.',
  },
  {
    keywords: ['malibay', 'libertad', 'baclaran', 'san dionisio', 'zapote', 'pulang lupa', 'moonwalk'],
    tier: 'high',
    areaLabel: 'Pasay / Parañaque / Las Piñas Lowlands',
    note: 'UP NOAH identifies low-lying coastal and river corridors in Pasay, Parañaque, and Las Piñas as high flood susceptibility.',
  },

  // Medium susceptibility: localized street-level ponding corridors
  {
    keywords: ['highway hills', 'boni', 'shaw', 'barangka ilaya', 'pioneer', 'reliance', 'mandaluyong'],
    tier: 'medium',
    areaLabel: 'EDSA-Boni / Highway Hills, Mandaluyong',
    note: 'UP NOAH indicates moderate/localized street-level ponding along low segments of EDSA-Boni, Shaw, and Pioneer during heavy downpours (podium buildings stay dry).',
  },
  {
    keywords: ['pio del pilar', 'san antonio, makati', 'bangkal', 'palanan', 'olympia', 'poblacion, makati', 'chino roces', 'buendia', 'gil puyat', 'makati'],
    tier: 'medium',
    areaLabel: 'Makati Fringe / Chino Roces / Poblacion',
    note: 'UP NOAH shows moderate street-level flood susceptibility on Chino Roces, Buendia, and Makati riverside fringes during heavy rain.',
  },
  {
    keywords: ['kapitolyo', 'ugong', 'bagong ilog', 'pasig', 'c5'],
    tier: 'medium',
    areaLabel: 'Pasig / Kapitolyo / C5 Corridor',
    note: 'UP NOAH shows moderate localized flooding on low approaches near Pasig Blvd and C5 intersections.',
  },
  {
    keywords: ['vertis', 'north edsa', 'trinoma', 'bagong pag-asa', 'cubao', 'kamuning', 'timog', 'tomas morato', 'diliman', 'commonwealth', 'novaliches', 'project 4', 'project 6', 'project 8', 'munoz', 'quezon city', 'qc'],
    tier: 'medium',
    areaLabel: 'Quezon City Urban Corridors',
    note: 'UP NOAH indicates moderate localized gutter/intersection flooding along major QC arteries during strong storms.',
  },
  {
    keywords: ['bay area', 'moa', 'mall of asia', 'aseana', 'macapagal', 'pasay', 'paranaque', 'parañaque', 'bf homes', 'sucat', 'bicutan'],
    tier: 'medium',
    areaLabel: 'Bay Area / Southern Coastal Corridor',
    note: 'UP NOAH notes moderate localized flooding on coastal approaches and main avenues during storm surge or heavy rain.',
  },
  {
    keywords: ['taguig', 'ususan', 'pembo', 'rembo', 'acacia estates', 'muntinlupa', 'alabang', 'las pinas', 'las piñas', 'san juan', 'caloocan'],
    tier: 'medium',
    areaLabel: 'Metro Manila Urban Baseline',
    note: 'UP NOAH indicates low-to-moderate localized street ponding during intense monsoon rain; verify immediate street drainage during ocular visit.',
  },
];

export function lookupNoahFloodBaseline(
  barangay: string,
  address: string,
  buildingName = ''
): FloodBaselineResult {
  const haystack = `${buildingName} ${barangay} ${address}`.toLowerCase();
  for (const rule of NOAH_FLOOD_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return {
        tier: rule.tier,
        matchedArea: rule.areaLabel,
        summary: rule.note,
      };
    }
  }
  return {
    tier: 'medium',
    matchedArea: barangay || 'Metro Manila',
    summary:
      'General Metro Manila UP NOAH baseline (moderate localized rain risk). Confirm exact street-level flood history on noah.up.edu.ph during viewing.',
  };
}

// ============================================================================
// 3. Google News PH RSS & TXTFIRE WordPress REST Fetchers (6h in-memory cache)
// ============================================================================
const FEED_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const rssCache = new Map<string, { expiresAt: number; items: RssNewsItem[] }>();
const txtfireCache = new Map<string, { expiresAt: number; items: TxtfireHistoricalItem[] }>();

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, "'")
    .replace(/&#8211;/g, '-')
    .replace(/&#8212;/g, '—')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseGoogleNewsRssXml(xml: string, maxAgeMonths = 36): RssNewsItem[] {
  const items: RssNewsItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  const cutoffMs = Date.now() - maxAgeMonths * 30.5 * 24 * 60 * 60 * 1000;

  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i);

    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
    const link = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
    const pubDate = pubDateMatch ? decodeXmlEntities(pubDateMatch[1]) : null;
    const source = sourceMatch ? decodeXmlEntities(sourceMatch[1]) : 'PH News';

    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    const parsedMs = pubDate ? Date.parse(pubDate) : NaN;
    const publishedAtMs = Number.isFinite(parsedMs) ? parsedMs : null;
    if (publishedAtMs !== null && publishedAtMs < cutoffMs) continue;

    items.push({
      title,
      link,
      pubDate,
      publishedAtMs,
      source,
    });
  }

  // Sort newest first
  items.sort((a, b) => (b.publishedAtMs ?? 0) - (a.publishedAtMs ?? 0));
  return items;
}

const NON_HAZARD_OUTLET_REGEX =
  /\b(philstar life|philippine primer|spot\.ph|yummy\.ph|pepper\.ph|booky|tatler|metro\.style|preview\.ph|esquire|mega magazine|nolisoli|when in manila|clickthecity|pep\.ph|billboard|rolling stone|bandwagon|cosmo\.ph|cosmopolitan|abs-cbn lifestyle|inquirer lifestyle|gma lifestyle|gma entertainment|lifestyle\.inq|interaksyon lifestyle)\b/i;

const FIRE_EXCLUDE_REGEX =
  /\b(negative alarm|false alarm|grass fire|rubbish fire|trash fire|fire drill|fire prevention|fireworks|ceasefire|gunfire|crossfire|wildfire|fired from|open fire|line of fire|firearms?|plays?\s+with\s+fire|shaped\s+by\s+fire|tasting\s+menu|restaurant|chef|culinary|wood-?fired|grill(?:ed|ing)?|barbecue|bbq|kitchen|recipe|dining|bistro|eatery|cafe|café|cocktail|menu|on\s+fire|fire\s+up|under\s+fire|fires\s+back|fire\s+sale|campfire|bonfire|fire\s+truck\s+parade)\b/i;

const FIRE_POSITIVE_REGEX =
  /\b(sunog|1st alarm|2nd alarm|3rd alarm|4th alarm|5th alarm|first alarm|second alarm|third alarm|fourth alarm|fifth alarm|task force alpha|task force bravo|task force charlie|general alarm|bfp|bureau of fire protection|residential fire|condo(?:minium)? fire|apartment fire|building fire|commercial fire|warehouse fire|house fire|market fire|fire hits|fire breaks out|fire erupts|fire razes|fire guts|fire engulfs|fire destroys|fire damages|fire kills|fire claims|fire injures|fire displaces|fire leaves|firefighter|blaze hits|blaze guts|blaze razes|blaze destroys|blaze engulfs|blaze breaks out|engulfed in flames|gutted by fire|razed by fire|destroyed by fire|damaged by fire|killed in (?:a )?fire|injured in (?:a )?fire|displaced (?:by|in) (?:a )?fire)\b/i;

const HIGH_ALARM_FIRE_REGEX =
  /\b(2nd alarm|3rd alarm|4th alarm|5th alarm|second alarm|third alarm|fourth alarm|fifth alarm|task force alpha|task force bravo|task force charlie|general alarm|razes|dozens of homes|hundreds of families)\b/i;

const FLOOD_EXCLUDE_REGEX =
  /\b(flooded\s+with|flood\s+of\s+(?:calls|complaints|orders|messages|support|tributes|applications)|flood\s+control\s+(?:budget|project|projects|fund|funds|scam|probe|hearing|bill)|anti-flood\s+bill|ghost\s+flood)\b/i;

const FLOOD_POSITIVE_REGEX =
  /\b(flood|flooded|flooding|baha|waist-deep|knee-deep|chest-deep|gutter-deep|impassable|submerged|inundated|flash flood)\b/i;

const OUTAGE_EXCLUDE_REGEX =
  /\b(knowledge\s+session|ppp\s+code|ppp\s+center|\birr\b|earnings|net\s+income|profit|dividend|rate\s+hike|rate\s+adjustment|rate\s+cut|tariff|scholarship|foundation|award|partnership|ipo|shares|stocks|bond\s+offer|loan|bidding|concession|expansion|capex|solar\s+deal|renewable|franchise|congress|senate\s+hearing|billing\s+tips|tips\s+to\s+save|rate\s+increase|electricity\s+rates?)\b/i;

const OUTAGE_POSITIVE_REGEX =
  /\b(power interruption|power outage|power cut|power loss|brownout|blackout|water interruption|water service interruption|rotational water|scheduled maintenance|unscheduled outage|service interruption|no water|waterless|low water pressure|power restored|outage hits|outage affects|scheduled power|scheduled water)\b/i;

const CONSTRUCTION_EXCLUDE_REGEX =
  /(?:^map:|^\s*explainer:|\b(halted|scrapped|cancelled|canceled|shelved|abandoned|suspended\s+indefinitely|lawsuit|arbitration|dispute|feasibility\s+study|proposed|master\s*plan|milestone|inaugurat\w*|ribbon[- ]cutting|groundbreaking|tops\s+off|topping\s+off|opens\s+new|launch(?:es|ed)?|project\s+update|timeline|history\s+of)\b)/i;

const CONSTRUCTION_POSITIVE_REGEX =
  /\b(road closure|lane closure|reblocking|rerouting|traffic advisory|excavation|pile driving|roadworks|road works|pipe[- ]?laying|drainage works|bridge repair|asphalt overlay|detour|construction advisory|traffic rerouting|road repair)\b/i;

const BUILDING_NEWS_EXCLUDE_REGEX =
  /\b(tasting\s+menu|restaurant|chef|dining|bistro|cafe|café|cocktail|promo|staycation|holiday\s+sale|grand\s+opening|opens\s+new\s+branch|food\s+crawl|where\s+to\s+eat|best\s+places\s+to\s+eat)\b/i;

const AREA_GEO_ALIASES: Array<{ match: RegExp; tokens: string[] }> = [
  { match: /\b(bgc|bonifacio global city|fort bonifacio)\b/i, tokens: ['bgc', 'bonifacio global city', 'fort bonifacio', 'taguig'] },
  { match: /\b(qc|quezon city)\b/i, tokens: ['quezon city', 'qc'] },
  { match: /\bortigas\b/i, tokens: ['ortigas', 'pasig', 'mandaluyong', 'san juan'] },
  { match: /\balabang\b/i, tokens: ['alabang', 'filinvest', 'muntinlupa'] },
  { match: /\brockwell\b/i, tokens: ['rockwell', 'poblacion', 'makati'] },
  { match: /\blegazpi\b/i, tokens: ['legazpi', 'legasp', 'makati'] },
  { match: /\bsalcedo\b/i, tokens: ['salcedo', 'bel-air', 'makati'] },
  { match: /\bmoa|bay area\b/i, tokens: ['moa', 'mall of asia', 'pasay', 'bay area'] },
  { match: /\beastwood\b/i, tokens: ['eastwood', 'libis', 'bagumbayan', 'quezon city'] },
  { match: /\bparanaque|parañaque\b/i, tokens: ['paranaque', 'parañaque'] },
  { match: /\blas pinas|las piñas\b/i, tokens: ['las pinas', 'las piñas'] },
];

export function normalizeNewsSourceName(rawSource: string): string {
  const cleaned = (rawSource || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\(([A-Za-z0-9&.\-\s]{2,12})\)\s*/, '$1 ')
    .replace(/\s+-\s+.*$/, '')
    .trim();
  return cleaned || 'PH News';
}

export function stripPublisherSuffix(rawTitle: string, rawSource?: string): string {
  let clean = (rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const normalizedSource = rawSource ? normalizeNewsSourceName(rawSource) : '';
  const candidateSources = [rawSource?.trim(), normalizedSource].filter(
    (s): s is string => Boolean(s && s.length >= 2)
  );

  for (const src of candidateSources) {
    const escaped = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exactSuffix = new RegExp(`\\s*(?:-|–|—|\\|)\\s*${escaped}\\s*$`, 'i');
    if (exactSuffix.test(clean)) {
      clean = clean.replace(exactSuffix, '').trim();
      return clean;
    }
  }

  // Fallback: strip Google News trailing " - Publisher Name" when the suffix looks like a short outlet name
  const trailingSep = clean.match(/^(.*?)\s+(?:-|–|—|\|)\s+([^–—|\-]{2,48})$/);
  if (trailingSep) {
    const [, body, suffix] = trailingSep;
    const wordCount = suffix.trim().split(/\s+/).length;
    if (body.trim().length >= 18 && wordCount <= 6 && !/\b(in|at|on|for|with|from|to|of)\s+[a-z]/i.test(suffix)) {
      return body.trim();
    }
  }

  return clean;
}

export function formatCitationMonthYear(
  publishedAtMs: number | null | undefined,
  fallbackDateStr?: string | null
): string | undefined {
  let ms = typeof publishedAtMs === 'number' && Number.isFinite(publishedAtMs) ? publishedAtMs : NaN;
  if (!Number.isFinite(ms) && fallbackDateStr) {
    ms = Date.parse(fallbackDateStr);
  }
  if (!Number.isFinite(ms)) return undefined;
  const d = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function buildCleanCitation(
  category: CitationCategory,
  item: {
    title: string;
    link: string;
    source?: string;
    publishedAtMs?: number | null;
    date?: string | null;
  }
): Citation {
  const source = normalizeNewsSourceName(item.source || (category === 'fire' && item.date ? 'TXTFIRE Archive' : 'PH News'));
  const title = stripPublisherSuffix(item.title, item.source);
  const publishedDate = formatCitationMonthYear(item.publishedAtMs, item.date);
  return {
    title: title || item.title.trim(),
    url: item.link,
    category,
    source,
    ...(publishedDate ? { publishedDate } : {}),
  };
}

export function isGeographicallyRelevantHeadline(
  title: string,
  primaryTerm: string,
  cityTerm: string
): boolean {
  const cleanPrimary = (primaryTerm || '').trim().toLowerCase();
  const cleanCity = (cityTerm || '').trim().toLowerCase();
  if (!cleanPrimary || cleanPrimary === 'metro manila') {
    return true;
  }

  // Strip "metro manila" before checking "manila" so Metro Manila-wide articles do not falsely match Manila City
  const normalizedTitle = (title || '').toLowerCase();
  const titleWithoutMetroManila = normalizedTitle.replace(/\bmetro\s+manila\b/g, ' ');

  const candidateTokens = new Set<string>();
  for (const term of [cleanPrimary, cleanCity]) {
    if (!term || term === 'metro manila' || term.length < 2) continue;
    candidateTokens.add(term);
    for (const alias of AREA_GEO_ALIASES) {
      if (alias.match.test(term)) {
        for (const t of alias.tokens) candidateTokens.add(t);
      }
    }
  }

  for (const token of candidateTokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const haystack = token === 'manila' ? titleWithoutMetroManila : normalizedTitle;
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(haystack)) {
      return true;
    }
  }

  return false;
}

export function isConfirmedStructuralFireHeadline(title: string, source?: string): boolean {
  if (source && NON_HAZARD_OUTLET_REGEX.test(source)) return false;
  const cleanTitle = stripPublisherSuffix(title, source);
  if (FIRE_EXCLUDE_REGEX.test(cleanTitle)) return false;
  return FIRE_POSITIVE_REGEX.test(cleanTitle);
}

export function isConfirmedFloodHeadline(title: string, source?: string): boolean {
  if (source && NON_HAZARD_OUTLET_REGEX.test(source)) return false;
  const cleanTitle = stripPublisherSuffix(title, source);
  if (FLOOD_EXCLUDE_REGEX.test(cleanTitle)) return false;
  return FLOOD_POSITIVE_REGEX.test(cleanTitle);
}

export function isConfirmedUtilityOutageHeadline(title: string, source?: string): boolean {
  if (source && NON_HAZARD_OUTLET_REGEX.test(source)) return false;
  const cleanTitle = stripPublisherSuffix(title, source);
  if (OUTAGE_EXCLUDE_REGEX.test(cleanTitle)) return false;
  return OUTAGE_POSITIVE_REGEX.test(cleanTitle);
}

export function isActiveConstructionDisruptionHeadline(title: string, source?: string): boolean {
  if (source && NON_HAZARD_OUTLET_REGEX.test(source)) return false;
  const cleanTitle = stripPublisherSuffix(title, source);
  if (CONSTRUCTION_EXCLUDE_REGEX.test(cleanTitle)) return false;
  return CONSTRUCTION_POSITIVE_REGEX.test(cleanTitle);
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MetroManilaLivabilityBot/1.0)',
        Accept: 'application/rss+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.8',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchGoogleNewsPhRss(
  query: string,
  maxAgeMonths = 36
): Promise<RssNewsItem[]> {
  const key = `${query.toLowerCase()}|${maxAgeMonths}`;
  const cached = rssCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-PH&gl=PH&ceid=PH:en`;
    const resp = await fetchWithTimeout(url, 4500);
    if (!resp.ok) return [];
    const xml = await resp.text();
    const items = parseGoogleNewsRssXml(xml, maxAgeMonths).slice(0, 15);
    if (rssCache.size >= 300) {
      const oldestKey = rssCache.keys().next().value;
      if (oldestKey) rssCache.delete(oldestKey);
    }
    rssCache.set(key, { expiresAt: Date.now() + FEED_CACHE_TTL_MS, items });
    return items;
  } catch {
    return [];
  }
}

export async function fetchTxtfireHistoricalAlerts(
  searchTerm: string
): Promise<TxtfireHistoricalItem[]> {
  const cleanTerm = searchTerm.trim();
  if (cleanTerm.length < 3) return [];

  const key = cleanTerm.toLowerCase();
  const cached = txtfireCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  try {
    const url = `https://txtfire.net/wp-json/wp/v2/posts?categories=3&search=${encodeURIComponent(cleanTerm)}&per_page=6&_fields=date,title,link`;
    const resp = await fetchWithTimeout(url, 3500);
    if (!resp.ok) return [];
    const raw = (await resp.json()) as Array<{
      date?: string;
      link?: string;
      title?: { rendered?: string };
    }>;
    if (!Array.isArray(raw)) return [];

    const items: TxtfireHistoricalItem[] = raw
      .map((post) => ({
        title: decodeXmlEntities(post.title?.rendered || ''),
        link: post.link || '',
        date: post.date ? post.date.slice(0, 10) : '',
      }))
      .filter(
        (item) =>
          item.title.length > 0 &&
          /^https?:\/\//i.test(item.link) &&
          !/test title|negative alarm|false alarm/i.test(item.title)
      )
      .slice(0, 5);

    if (txtfireCache.size >= 200) {
      const oldestKey = txtfireCache.keys().next().value;
      if (oldestKey) txtfireCache.delete(oldestKey);
    }
    txtfireCache.set(key, { expiresAt: Date.now() + FEED_CACHE_TTL_MS, items });
    return items;
  } catch {
    return [];
  }
}

// ============================================================================
// 4. Metro Manila Condo / CBD Fiber Registry & Google Reviews ISP Extractor
// ============================================================================
interface FiberRegistryEntry {
  keywords: string[];
  providers: string[];
  label: string;
}

const METRO_MANILA_FIBER_REGISTRY: FiberRegistryEntry[] = [
  // Major residential developers & master-planned condo estates in NCR
  {
    keywords: ['avida', 'alveo', 'ayala land', 'serendra', 'verve', 'high street south', 'park terraces', 'one rockwell', 'proscenium', 'edansa', 'the columns', 'lerato', 'solstice', 'callisto', 'mergent'],
    providers: ['PLDT Home Fibr', 'Globe GFiber', 'Converge ICT'],
    label: 'Ayala / Rockwell Condo Estate',
  },
  {
    keywords: ['dmci', 'brixton', 'fairlane', 'sheridan', 'lumiere', 'prisma', 'kai garden', 'allegra', 'satori', 'infina', 'zinnia', 'the birchton', 'viera', 'acacia estates', 'cedar crest', 'royal palm', 'rosewood', 'ivorywood', 'mulberry', 'sonora', 'calathea', 'brio tower'],
    providers: ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber'],
    label: 'DMCI Homes Multi-ISP Building',
  },
  {
    keywords: ['smdc', 'light residences', 'fame residences', 'jazz residences', 'grace residences', 'air residences', 'red residences', 'shore residences', 'shell residences', 'sea residences', 'grass residences', 'trees residences', 'sun residences', 'blue residences', 'green residences', 'berkeley residences', 'm place', 'mezza', 'glam residences', 'sail residences', 'mint residences', 'bloom residences'],
    providers: ['PLDT Home Fibr', 'Globe GFiber', 'Converge ICT'],
    label: 'SMDC Multi-ISP Condo',
  },
  {
    keywords: ['megaworld', 'eastwood', 'uptown', 'mckinley', 'venice luxury', 'manhattan garden', 'forbeswood', 'bellagio', 'one central', 'three central', 'salcedo sky', 'greenbelt hamilton', 'san antonio residence'],
    providers: ['PLDT Home Fibr', 'Globe GFiber', 'Converge ICT'],
    label: 'Megaworld Township Condo',
  },
  {
    keywords: ['robinsons', 'sonata', 'radiance', 'signa', 'trion', 'gateway regency', 'axis residences', 'sync', 'cirrus', 'sierra valley', 'the sapphire bloc', 'chimes', 'woodsville'],
    providers: ['PLDT Home Fibr', 'Converge ICT', 'Globe GFiber'],
    label: 'Robinsons Land Condo',
  },
  {
    keywords: ['federal land', 'grand hyatt', 'the seasons', 'veritown', 'marco polo', 'quantum residences', 'horizon land', 'mi casa', 'palm beach', 'oriental place'],
    providers: ['PLDT Home Fibr', 'Globe GFiber', 'Converge ICT'],
    label: 'Federal Land / GT Condo',
  },
  {
    keywords: ['shang', 'st. francis shangri-la', 'one shangri-la', 'the rise makati', 'aurelia', 'haraya', 'laya', 'greenfield', 'zitan', 'twin oaks', 'the portal', 'empire east', 'pioneer woodlands', 'covent garden', 'san lorenzo place', 'century city', 'gramercy', 'knightsbridge', 'milano', 'acqua private', 'century spire'],
    providers: ['PLDT Home Fibr', 'Globe GFiber', 'Converge ICT'],
    label: 'Major NCR High-Rise Condo',
  },
  // Core CBD / Dense Urban Fiber Corridors
  {
    keywords: ['bgc', 'bonifacio global city', 'fort bonifacio', 'makati cbd', 'legazpi village', 'salcedo village', 'bel-air', 'rockwell', 'ortigas center', 'vertis north', 'bay area', 'moa', 'filinvest city', 'alabang'],
    providers: ['PLDT Home Fibr', 'Globe GFiber', 'Converge ICT'],
    label: 'Major Metro Manila CBD Fiber Backbone',
  },
  {
    keywords: ['mandaluyong', 'makati', 'pasig', 'quezon city', 'taguig', 'san juan', 'manila', 'pasay', 'paranaque', 'parañaque', 'muntinlupa', 'marikina', 'las pinas', 'las piñas', 'caloocan', 'valenzuela'],
    providers: ['PLDT Home Fibr', 'Converge ICT'],
    label: 'Metro Manila Urban Fiber Corridor',
  },
];

export function detectFiberAndIndoorSignal(
  buildingName: string,
  barangay: string,
  address: string,
  sampleReviews: ReviewSignal[] = []
): FiberDetectionResult {
  const reviewText = sampleReviews.map((r) => r.text || '').join(' ');
  const reviewProviders = new Set<string>();

  if (/\bpldt\b/i.test(reviewText)) reviewProviders.add('PLDT Home Fibr');
  if (/\bconverge\b/i.test(reviewText)) reviewProviders.add('Converge ICT');
  if (/\b(globe|gfiber)\b/i.test(reviewText)) reviewProviders.add('Globe GFiber');
  if (/\b(sky\s*fiber|skyfiber|sky\s*broadband)\b/i.test(reviewText)) reviewProviders.add('Sky Fiber');
  if (/\bred\s*fiber\b/i.test(reviewText)) reviewProviders.add('Red Fiber');

  // Indoor mobile / 5G signal clues from actual Google Reviews
  let indoorSignalTier: IndoorSignalTier = 'unknown';
  if (
    /\b(no signal|dead\s*spot|dead\s*zone|weak\s*(cell|mobile|globe|smart|data)?\s*signal|poor\s*(cell|mobile|reception|signal)|walang signal|mahina.*signal)\b/i.test(
      reviewText
    )
  ) {
    indoorSignalTier = 'weak';
  } else if (
    /\b(strong\s*(5g|lte|cell|mobile)?\s*signal|good\s*(5g|lte|cell|mobile|globe|smart)\s*signal|fast\s*5g|malakas.*signal)\b/i.test(
      reviewText
    )
  ) {
    indoorSignalTier = 'strong';
  } else if (/\b(moderate|spotty|intermittent)\s*(cell|mobile|5g|lte)?\s*signal\b/i.test(reviewText)) {
    indoorSignalTier = 'moderate';
  }

  const haystack = `${buildingName} ${barangay} ${address}`.toLowerCase();
  let registryMatch: FiberRegistryEntry | null = null;
  for (const entry of METRO_MANILA_FIBER_REGISTRY) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      registryMatch = entry;
      break;
    }
  }

  const combined = new Set<string>(reviewProviders);
  if (registryMatch) {
    for (const p of registryMatch.providers) combined.add(p);
  }

  const fiberProviders = Array.from(combined).slice(0, 5);
  let fiberSourceNote = 'Unverified — confirm fiber port availability with PMO during viewing.';
  if (reviewProviders.size > 0 && registryMatch) {
    fiberSourceNote = `Detected in resident reviews + ${registryMatch.label} registry (verify open fiber slots with PMO).`;
  } else if (reviewProviders.size > 0) {
    fiberSourceNote = 'Mentioned in resident Google Reviews (verify open fiber slots with PMO).';
  } else if (registryMatch) {
    fiberSourceNote = `Estimated via ${registryMatch.label} fiber registry (confirm active port slots with PMO).`;
  }

  return {
    fiberProviders,
    fiberChecked: fiberProviders.length > 0,
    fiberSourceNote,
    indoorSignalTier,
  };
}

// ============================================================================
// 5. Area Query Extraction & Parallel Evidence Gathering (Zero Search Quota)
// ============================================================================
export function extractAreaQueryTerms(
  barangay: string,
  address: string
): { areaLabel: string; primaryTerm: string; cityTerm: string } {
  const parts = `${barangay || ''}, ${address || ''}`
    .split(',')
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length >= 3 &&
        !/^(philippines|metro manila|ncr|national capital region|\d{4})$/i.test(p) &&
        !/^\d+\s/.test(p)
    );

  const uniqueParts: string[] = [];
  for (const part of parts) {
    const clean = part.replace(/^brgy\.?\s*/i, '').replace(/^barangay\s+/i, '').trim();
    if (clean.length >= 3 && !uniqueParts.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      uniqueParts.push(clean);
    }
  }

  const primaryTerm = uniqueParts[0] || 'Metro Manila';
  const cityTerm = uniqueParts[1] || uniqueParts[0] || 'Metro Manila';
  const areaLabel =
    primaryTerm.toLowerCase() === cityTerm.toLowerCase()
      ? primaryTerm
      : `${primaryTerm}, ${cityTerm}`;

  return { areaLabel, primaryTerm, cityTerm };
}

export async function gatherDirectPhHazardEvidence(params: {
  buildingName: string;
  address: string;
  barangay: string;
  lat: number;
  lng: number;
  sampleReviews?: ReviewSignal[];
}): Promise<DirectPhEvidenceBundle> {
  const { buildingName, address, barangay, lat, lng, sampleReviews = [] } = params;
  const { areaLabel, primaryTerm, cityTerm } = extractAreaQueryTerms(barangay, address);

  // Instant deterministic geometry & local baselines
  const fault = computeWestValleyFaultProximity(lat, lng);
  const floodBaseline = lookupNoahFloodBaseline(barangay, address, buildingName);
  const fiber = detectFiberAndIndoorSignal(buildingName, barangay, address, sampleReviews);

  // Parallel zero-quota direct HTTP fetches (Google News PH RSS + TXTFIRE WP JSON)
  const fireFloodQuery = `"${primaryTerm}" ${cityTerm !== primaryTerm ? `"${cityTerm}" ` : ''}(sunog OR "fire hits" OR "fire breaks out" OR "alarm" OR BFP OR flood OR baha) Philippines`;
  const utilityConstQuery = `"${primaryTerm}" ${cityTerm !== primaryTerm ? `"${cityTerm}" ` : ''}("power interruption" OR "water interruption" OR brownout OR outage OR reblocking OR "road closure" OR "traffic advisory") Philippines`;

  const [fireFloodRaw, utilityConstRaw, txtfireItems] = await Promise.all([
    fetchGoogleNewsPhRss(fireFloodQuery, 36),
    fetchGoogleNewsPhRss(utilityConstQuery, 12),
    fetchTxtfireHistoricalAlerts(primaryTerm),
  ]);

  const fireNewsItems = fireFloodRaw
    .filter(
      (item) =>
        isConfirmedStructuralFireHeadline(item.title, item.source) &&
        isGeographicallyRelevantHeadline(item.title, primaryTerm, cityTerm)
    )
    .slice(0, 8);
  const floodNewsItems = fireFloodRaw
    .filter(
      (item) =>
        isConfirmedFloodHeadline(item.title, item.source) &&
        isGeographicallyRelevantHeadline(item.title, primaryTerm, cityTerm)
    )
    .slice(0, 6);
  const outageNewsItems = utilityConstRaw
    .filter(
      (item) =>
        isConfirmedUtilityOutageHeadline(item.title, item.source) &&
        isGeographicallyRelevantHeadline(item.title, primaryTerm, cityTerm)
    )
    .slice(0, 6);
  const constructionNewsItems = utilityConstRaw
    .filter(
      (item) =>
        isActiveConstructionDisruptionHeadline(item.title, item.source) &&
        isGeographicallyRelevantHeadline(item.title, primaryTerm, cityTerm)
    )
    .slice(0, 5);

  // Build clean, non-truncated clickable citations from fetched direct PH feeds
  const citationMap = new Map<string, Citation>();
  const addCite = (cite: Citation) => {
    if (!cite.url || !cite.title || citationMap.has(cite.url) || citationMap.size >= 6) return;
    citationMap.set(cite.url, cite);
  };

  for (const item of fireNewsItems.slice(0, 2)) {
    addCite(buildCleanCitation('fire', item));
  }
  for (const item of txtfireItems.slice(0, 1)) {
    addCite(
      buildCleanCitation('fire', {
        title: item.title,
        link: item.link,
        source: 'TXTFIRE Archive',
        date: item.date,
      })
    );
  }
  for (const item of floodNewsItems.slice(0, 2)) {
    addCite(buildCleanCitation('flood', item));
  }
  for (const item of outageNewsItems.slice(0, 1)) {
    addCite(buildCleanCitation('utility', item));
  }
  for (const item of constructionNewsItems.slice(0, 1)) {
    addCite(buildCleanCitation('works', item));
  }

  return {
    areaQueryLabel: areaLabel,
    fault,
    floodBaseline,
    fireNewsItems,
    floodNewsItems,
    outageNewsItems,
    constructionNewsItems,
    txtfireItems,
    fiber,
    citations: Array.from(citationMap.values()),
  };
}

// ============================================================================
// 6. Deterministic Rule Engine (Baseline & Plain-LLM Fallback)
// ============================================================================
export function buildDeterministicHazardProfile(
  evidence: DirectPhEvidenceBundle,
  sampleReviews: ReviewSignal[] = []
): DirectHazardProfileResult {
  // Flood: UP NOAH baseline + escalate by 1 tier if 3+ recent severe flood headlines exist
  let floodRiskTier: FloodRiskTier = evidence.floodBaseline.tier;
  const severeFloodHits = evidence.floodNewsItems.filter((item) =>
    /\b(waist-deep|chest-deep|impassable|submerged|evacuat|flooded)\b/i.test(item.title)
  ).length;
  if (floodRiskTier === 'low' && severeFloodHits >= 2) {
    floodRiskTier = 'medium';
  } else if (floodRiskTier === 'medium' && severeFloodHits >= 3) {
    floodRiskTier = 'high';
  }

  const floodSummary =
    evidence.floodNewsItems.length > 0
      ? `${evidence.floodBaseline.summary} (${evidence.floodNewsItems.length} recent PH news flood mention${evidence.floodNewsItems.length === 1 ? '' : 's'} for ${evidence.areaQueryLabel}).`
      : evidence.floodBaseline.summary;

  // Fire: Rolling 36m PH news confirmed structural fires + TXTFIRE historical corridor context
  const confirmedNewsFires = evidence.fireNewsItems.length;
  const hasHighAlarm = evidence.fireNewsItems.some((item) => HIGH_ALARM_FIRE_REGEX.test(item.title));
  let fireRiskTier: FireRiskTier = 'low';
  if (confirmedNewsFires >= 3 || hasHighAlarm) {
    fireRiskTier = 'high';
  } else if (confirmedNewsFires >= 1 || evidence.txtfireItems.length >= 3) {
    fireRiskTier = 'moderate';
  } else {
    fireRiskTier = 'low';
  }

  const fireSummaryParts: string[] = [];
  if (confirmedNewsFires > 0) {
    fireSummaryParts.push(
      `${confirmedNewsFires} confirmed structural fire report${confirmedNewsFires === 1 ? '' : 's'} in PH news (36m) for ${evidence.areaQueryLabel}${hasHighAlarm ? ' including a 2nd+ alarm / major blaze' : ''}.`
    );
  } else {
    fireSummaryParts.push(
      `No confirmed structural fire alarms found in rolling 36-month PH news for ${evidence.areaQueryLabel}.`
    );
  }
  if (evidence.txtfireItems.length > 0) {
    fireSummaryParts.push(
      `${evidence.txtfireItems.length} historical TXTFIRE log${evidence.txtfireItems.length === 1 ? '' : 's'} (<=2022 archive) matched nearby.`
    );
  }

  // Utility outages (12-month rolling window)
  const utilityOutageClusters = Math.min(3, evidence.outageNewsItems.length);
  const utilitySummary =
    utilityOutageClusters > 0
      ? `${utilityOutageClusters} recent power/water interruption advisory mention${utilityOutageClusters === 1 ? '' : 's'} found in PH news (12m) for ${evidence.areaQueryLabel}.`
      : `No recent power or water service interruptions surfaced in PH news (12m) for ${evidence.areaQueryLabel}.`;

  // Construction advisory (12-month active roadworks / closure alerts)
  const constructionAdvisory =
    evidence.constructionNewsItems.length > 0
      ? `Recent nearby works reported: ${stripPublisherSuffix(evidence.constructionNewsItems[0].title, evidence.constructionNewsItems[0].source)}.`
      : `No active road closure, reblocking, or construction advisories surfaced in PH news (12m) for ${evidence.areaQueryLabel}.`;

  // Simple deterministic review summary if reviews exist
  let sentimentSummary: string | null = null;
  if (sampleReviews.length > 0) {
    const avg =
      sampleReviews.reduce((acc, r) => acc + r.rating, 0) / sampleReviews.length;
    const redFlags = Array.from(
      new Set(sampleReviews.flatMap((r) => r.redFlagsMatched || []))
    ).slice(0, 3);
    const greenFlags = Array.from(
      new Set(sampleReviews.flatMap((r) => r.greenFlagsMatched || []))
    ).slice(0, 3);
    sentimentSummary = `Sampled Google Reviews average ${avg.toFixed(1)}★${greenFlags.length ? ` praising ${greenFlags.join(', ')}` : ''}${redFlags.length ? ` while flagging ${redFlags.join(', ')}` : ''}.`;
  }

  return {
    floodRiskTier,
    floodSummary,
    faultProximityTier: evidence.fault.tier,
    faultDistanceMeters: evidence.fault.distanceMeters,
    faultSummary: evidence.fault.summary,
    fireRiskTier,
    fireSummary: fireSummaryParts.join(' '),
    fireIncidentCount36m: confirmedNewsFires,
    utilityOutageClusters,
    utilitySummary,
    fiberProviders: evidence.fiber.fiberProviders,
    fiberChecked: evidence.fiber.fiberChecked,
    fiberSourceNote: evidence.fiber.fiberSourceNote,
    indoorSignalTier: evidence.fiber.indoorSignalTier,
    chokepointSummary: `Check peak-hour side-street turns onto main arteries around ${evidence.areaQueryLabel} during viewing.`,
    constructionAdvisory,
    sentimentSummary,
    hazardCitations: evidence.citations,
    dataSourceMode: 'direct_ph',
  };
}

// ============================================================================
// 7. Always-Free Deep Spatial & Building-Level Evidence Layer (Zero Quota)
//    - Open-Meteo Elevation API (5-point micro-basin terrain check)
//    - OpenStreetMap Overpass API (waterways/esteros, fire stations, roads)
//    - Building-Name Google News PH RSS (hyper-specific incidents & ISP clues)
// ============================================================================

export interface ElevationBasinResult {
  elevationMeters: number | null;
  surroundingAvgElevationMeters: number | null;
  basinDipMeters: number | null;
  isLowLyingBasin: boolean;
}

export interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

export interface OverpassSpatialSummary {
  nearestWaterway: { name: string; distanceMeters: number; kind: string } | null;
  nearestFireStation: { name: string; distanceMeters: number } | null;
  nearestMajorRoad: { name: string; distanceMeters: number; highway: string } | null;
  narrowServiceRoadCount: number;
}

export interface DeepSpatialEvidence {
  elevation: ElevationBasinResult;
  overpass: OverpassSpatialSummary;
  buildingNewsItems: RssNewsItem[];
  citations: Citation[];
}

const deepSpatialCache = new Map<string, { expiresAt: number; evidence: DeepSpatialEvidence }>();

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function classifyElevationBasin(elevations: number[]): ElevationBasinResult {
  const valid = elevations.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) {
    return {
      elevationMeters: null,
      surroundingAvgElevationMeters: null,
      basinDipMeters: null,
      isLowLyingBasin: false,
    };
  }

  const center = valid[0];
  const neighbors = valid.slice(1);
  const surroundingAvg =
    neighbors.length > 0
      ? neighbors.reduce((sum, n) => sum + n, 0) / neighbors.length
      : center;

  const elevationMeters = Math.round(center * 10) / 10;
  const surroundingAvgElevationMeters = Math.round(surroundingAvg * 10) / 10;
  const basinDipMeters = Math.round((surroundingAvg - center) * 10) / 10;
  const isLowLyingBasin = elevationMeters <= 5 || basinDipMeters >= 4;

  return {
    elevationMeters,
    surroundingAvgElevationMeters,
    basinDipMeters,
    isLowLyingBasin,
  };
}

export function parseOverpassSpatialElements(
  elements: OverpassElement[],
  lat: number,
  lng: number
): OverpassSpatialSummary {
  let nearestWaterway: { name: string; distanceMeters: number; kind: string } | null = null;
  let nearestFireStation: { name: string; distanceMeters: number } | null = null;
  let nearestMajorRoad: { name: string; distanceMeters: number; highway: string } | null = null;
  let narrowServiceRoadCount = 0;

  for (const el of elements) {
    const elLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const elLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof elLat !== 'number' || typeof elLng !== 'number') continue;

    const tags = el.tags || {};
    const dist = haversineMeters(lat, lng, elLat, elLng);

    if (tags.waterway && /^(river|canal|stream|drain|creek)$/i.test(tags.waterway)) {
      const name = tags.name || `${tags.waterway.charAt(0).toUpperCase()}${tags.waterway.slice(1)}`;
      if (!nearestWaterway || dist < nearestWaterway.distanceMeters) {
        nearestWaterway = { name, distanceMeters: dist, kind: tags.waterway };
      }
    }

    if (tags.amenity === 'fire_station') {
      const name = tags.name || 'Fire Station';
      if (!nearestFireStation || dist < nearestFireStation.distanceMeters) {
        nearestFireStation = { name, distanceMeters: dist };
      }
    }

    if (tags.highway && /^(motorway|trunk|primary)$/i.test(tags.highway)) {
      const name = tags.name || tags.ref || `${tags.highway} arterial`;
      if (!nearestMajorRoad || dist < nearestMajorRoad.distanceMeters) {
        nearestMajorRoad = { name, distanceMeters: dist, highway: tags.highway };
      }
    }

    if (tags.highway === 'service' && tags.width) {
      const widthNum = Number.parseFloat(tags.width);
      if (Number.isFinite(widthNum) && widthNum <= 4) {
        narrowServiceRoadCount++;
      }
    }
  }

  return {
    nearestWaterway,
    nearestFireStation,
    nearestMajorRoad,
    narrowServiceRoadCount,
  };
}

async function fetchOpenMeteoElevation(lat: number, lng: number): Promise<ElevationBasinResult> {
  try {
    const delta = 0.0027; // ~300m N/S/E/W
    const lats = [lat, lat + delta, lat - delta, lat, lat].map((v) => v.toFixed(5)).join(',');
    const lngs = [lng, lng, lng, lng + delta, lng - delta].map((v) => v.toFixed(5)).join(',');
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`;
    const resp = await fetchWithTimeout(url, 5000);
    if (!resp.ok) {
      return classifyElevationBasin([]);
    }
    const json = (await resp.json()) as { elevation?: number[] };
    return classifyElevationBasin(Array.isArray(json.elevation) ? json.elevation : []);
  } catch {
    return classifyElevationBasin([]);
  }
}

async function fetchOverpassSpatialData(lat: number, lng: number): Promise<OverpassSpatialSummary> {
  const empty: OverpassSpatialSummary = {
    nearestWaterway: null,
    nearestFireStation: null,
    nearestMajorRoad: null,
    narrowServiceRoadCount: 0,
  };

  try {
    const query = `[out:json][timeout:6];(way["waterway"~"river|canal|stream|drain"](around:800,${lat.toFixed(5)},${lng.toFixed(5)});nwr["amenity"="fire_station"](around:2000,${lat.toFixed(5)},${lng.toFixed(5)});way["highway"~"motorway|trunk|primary"](around:250,${lat.toFixed(5)},${lng.toFixed(5)});way["highway"="service"]["width"](around:120,${lat.toFixed(5)},${lng.toFixed(5)}););out center 25;`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const resp = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'User-Agent': 'MetroManilaLivabilityApp/1.0 (https://localhost)',
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!resp.ok) return empty;
      const json = (await resp.json()) as { elements?: OverpassElement[] };
      if (!Array.isArray(json.elements)) return empty;
      return parseOverpassSpatialElements(json.elements, lat, lng);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return empty;
  }
}

export async function gatherDeepSpatialEvidence(params: {
  buildingName: string;
  barangay: string;
  address: string;
  lat: number;
  lng: number;
}): Promise<DeepSpatialEvidence> {
  const { buildingName, lat, lng } = params;
  const cleanBldg = (buildingName || '').trim();
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}|${cleanBldg.toLowerCase().slice(0, 48)}`;
  const cached = deepSpatialCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.evidence;
  }

  const buildingQuery =
    cleanBldg.length >= 4
      ? `"${cleanBldg}" (flood OR baha OR fire OR sunog OR outage OR PLDT OR Converge OR Globe OR fiber OR elevator OR water) Philippines`
      : '';

  const [elevation, overpass, buildingNewsRaw] = await Promise.all([
    fetchOpenMeteoElevation(lat, lng),
    fetchOverpassSpatialData(lat, lng),
    buildingQuery ? fetchGoogleNewsPhRss(buildingQuery, 36) : Promise.resolve([]),
  ]);

  const buildingNewsItems = buildingNewsRaw
    .filter((item) => {
      if (NON_HAZARD_OUTLET_REGEX.test(item.source)) return false;
      const cleanTitle = stripPublisherSuffix(item.title, item.source);
      if (BUILDING_NEWS_EXCLUDE_REGEX.test(cleanTitle)) return false;
      return (
        isConfirmedStructuralFireHeadline(item.title, item.source) ||
        isConfirmedFloodHeadline(item.title, item.source) ||
        isConfirmedUtilityOutageHeadline(item.title, item.source) ||
        /\b(pldt|converge|globe|gfiber|sky\s*fiber|fiber|elevator|brownout|blackout|water\s+interruption)\b/i.test(
          cleanTitle
        )
      );
    })
    .slice(0, 5);
  const citations: Citation[] = buildingNewsItems
    .slice(0, 2)
    .map((item) => buildCleanCitation('building', item));

  const evidence: DeepSpatialEvidence = {
    elevation,
    overpass,
    buildingNewsItems,
    citations,
  };

  if (deepSpatialCache.size >= 200) {
    const oldestKey = deepSpatialCache.keys().next().value;
    if (oldestKey) deepSpatialCache.delete(oldestKey);
  }
  deepSpatialCache.set(cacheKey, {
    expiresAt: Date.now() + FEED_CACHE_TTL_MS,
    evidence,
  });

  return evidence;
}

export function applyDeepSpatialEvidenceToProfile(
  profile: DirectHazardProfileResult,
  spatial: DeepSpatialEvidence,
  upgradeMode: HazardDataSourceMode = 'deep_spatial_verified'
): DirectHazardProfileResult {
  let floodRiskTier = profile.floodRiskTier;
  const floodNotes: string[] = [];

  if (spatial.elevation.elevationMeters !== null) {
    const elevStr = `${Math.round(spatial.elevation.elevationMeters)}m ASL`;
    if (spatial.elevation.isLowLyingBasin) {
      floodNotes.push(
        `Terrain elevation ~${elevStr}${spatial.elevation.basinDipMeters && spatial.elevation.basinDipMeters >= 4 ? ` (${spatial.elevation.basinDipMeters}m lower than 300m surroundings — local basin)` : ' (low-lying coastal/basin grade)'}.`
      );
    } else {
      floodNotes.push(`Site elevation ~${elevStr}.`);
    }
  }

  if (spatial.overpass.nearestWaterway) {
    const ww = spatial.overpass.nearestWaterway;
    floodNotes.push(`Nearest mapped waterway: ${ww.name} (${ww.distanceMeters}m away).`);
    // Conservative escalation: only nudge low -> medium if site is very low AND immediately beside a waterway
    if (
      floodRiskTier === 'low' &&
      spatial.elevation.elevationMeters !== null &&
      ((spatial.elevation.elevationMeters <= 3 && ww.distanceMeters <= 150) ||
        (spatial.elevation.isLowLyingBasin && ww.distanceMeters <= 200))
    ) {
      floodRiskTier = 'medium';
    }
  }

  const floodSummary =
    floodNotes.length > 0 && !profile.floodSummary.includes('Site elevation ~') && !profile.floodSummary.includes('Terrain elevation ~')
      ? `${profile.floodSummary} ${floodNotes.join(' ')}`
      : profile.floodSummary;

  const fireNotes: string[] = [];
  if (spatial.overpass.nearestFireStation) {
    const fs = spatial.overpass.nearestFireStation;
    const distLabel =
      fs.distanceMeters >= 1000
        ? `${(fs.distanceMeters / 1000).toFixed(2)} km`
        : `${fs.distanceMeters}m`;
    fireNotes.push(`Nearest mapped fire station: ${fs.name} (${distLabel}).`);
  }
  if (spatial.overpass.narrowServiceRoadCount >= 2 && !spatial.overpass.nearestMajorRoad) {
    fireNotes.push('Narrow side alleys detected nearby — verify fire-truck frontage access.');
  }

  const fireSummary =
    fireNotes.length > 0 && !profile.fireSummary.includes('Nearest mapped fire station:')
      ? `${profile.fireSummary} ${fireNotes.join(' ')}`
      : profile.fireSummary;

  let chokepointSummary = profile.chokepointSummary;
  if (
    spatial.overpass.nearestMajorRoad &&
    !chokepointSummary.includes(spatial.overpass.nearestMajorRoad.name)
  ) {
    const mr = spatial.overpass.nearestMajorRoad;
    chokepointSummary = `Adjacent arterial: ${mr.name} (${mr.distanceMeters}m away). ${chokepointSummary}`;
  }

  // Extract any building-level ISP mentions from building-specific news RSS
  const bldgNewsText = spatial.buildingNewsItems.map((i) => i.title).join(' ');
  const providerSet = new Set<string>(profile.fiberProviders);
  if (/\bpldt\b/i.test(bldgNewsText)) providerSet.add('PLDT Home Fibr');
  if (/\bconverge\b/i.test(bldgNewsText)) providerSet.add('Converge ICT');
  if (/\b(globe|gfiber)\b/i.test(bldgNewsText)) providerSet.add('Globe GFiber');
  if (/\b(sky\s*fiber|skyfiber)\b/i.test(bldgNewsText)) providerSet.add('Sky Fiber');

  const fiberProviders = Array.from(providerSet).slice(0, 5);
  const fiberChecked = profile.fiberChecked || fiberProviders.length > 0;

  // Merge citations without duplicates
  const citeMap = new Map<string, Citation>();
  for (const c of [...spatial.citations, ...profile.hazardCitations]) {
    if (c.url && !citeMap.has(c.url) && citeMap.size < 6) {
      citeMap.set(c.url, c);
    }
  }

  return {
    ...profile,
    floodRiskTier,
    floodSummary,
    fireSummary,
    chokepointSummary,
    fiberProviders,
    fiberChecked,
    hazardCitations: Array.from(citeMap.values()),
    dataSourceMode: upgradeMode,
    siteElevationMeters: spatial.elevation.elevationMeters,
    basinDipMeters: spatial.elevation.basinDipMeters,
    nearestWaterway: spatial.overpass.nearestWaterway
      ? {
          name: spatial.overpass.nearestWaterway.name,
          distanceMeters: spatial.overpass.nearestWaterway.distanceMeters,
        }
      : profile.nearestWaterway ?? null,
    nearestFireStation: spatial.overpass.nearestFireStation
      ? {
          name: spatial.overpass.nearestFireStation.name,
          distanceMeters: spatial.overpass.nearestFireStation.distanceMeters,
        }
      : profile.nearestFireStation ?? null,
  };
}
