import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { isSafeHttpUrl } from '../src/lib/listings';
import { deriveScopedEvaluationDocId, FIRESTORE_DOC_ID_REGEX } from '../src/lib/firebaseDocId';
import { TRUST_DATA_SOURCES, TRUST_PILLAR_SUMMARIES } from '../src/lib/trustManifest';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

describe('Backend API Integration & Security Hygiene Tests', () => {
  it('GET /api/market/barangay-median returns zero-API-cost median info', async () => {
    const resp = await fetch(`${BASE_URL}/api/market/barangay-median?location=BGC,%20Taguig&cbd=bgc`);
    assert.equal(resp.status, 200);
    const data = (await resp.json()) as {
      medianPhpPerSqm: number;
      confidence: string;
      windowDays: number;
    };
    assert.ok(data.medianPhpPerSqm >= 400 && data.medianPhpPerSqm <= 2500);
    assert.ok(['verified', 'preliminary', 'baseline'].includes(data.confidence));
    assert.equal(data.windowDays, 30);
  });

  it('POST /api/listings/parse-paste validates input length and redacts PII', async () => {
    const badResp = await fetch(`${BASE_URL}/api/listings/parse-paste`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText: 'hi' }),
    });
    assert.equal(badResp.status, 400);

    const okResp = await fetch(`${BASE_URL}/api/listings/parse-paste`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawText: 'For rent 1BR at Avida Towers Turf BGC 28k/mo 32 sqm call 0917-123-4567',
        targetCbdId: 'bgc',
      }),
    });
    assert.equal(okResp.status, 200);
    const data = (await okResp.json()) as {
      parsed: { monthlyRentPhp: number; floorAreaSqm: number; piiRemovedCount: number };
      barangayMedian: { medianPhpPerSqm: number };
    };
    assert.equal(data.parsed.monthlyRentPhp, 28000);
    assert.equal(data.parsed.floorAreaSqm, 32);
    assert.ok(data.parsed.piiRemovedCount >= 1);
    assert.ok(data.barangayMedian.medianPhpPerSqm > 0);
  });

  it('POST /api/listings/discover validates empty location and returns live PH portal listings', async () => {
    const badResp = await fetch(`${BASE_URL}/api/listings/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: '' }),
    });
    assert.equal(badResp.status, 400);

    const okResp = await fetch(`${BASE_URL}/api/listings/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        location: 'Salcedo Village, Makati',
        maxBudgetPhp: 60000,
        unitType: 'any',
        targetCbdId: 'ayala',
      }),
    });
    assert.equal(okResp.status, 200);
    const data = (await okResp.json()) as {
      listings: Array<{ buildingName: string; monthlyRentPhp: number | null; sources: Array<{ url: string | null }> }>;
      barangayMedian: { medianPhpPerSqm: number };
      sourcesQueried: string[];
      warning?: string;
    };
    assert.ok(Array.isArray(data.listings));
    assert.ok(data.listings.length > 0, 'Expected live rental listings from zero-quota PH portals');
    assert.ok(data.listings[0].sources[0]?.url?.startsWith('https://'));
    assert.ok(data.barangayMedian.medianPhpPerSqm > 0);
    assert.equal(data.warning, undefined, 'Default zero-quota discovery must not emit Search quota warnings');
  });

  it('POST /api/maps/resolve-listing validates inputs and resolves a real Metro Manila condo', async () => {
    const badResp = await fetch(`${BASE_URL}/api/maps/resolve-listing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buildingName: '', barangay: '', city: '' }),
    });
    assert.equal(badResp.status, 400);

    const okResp = await fetch(`${BASE_URL}/api/maps/resolve-listing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        buildingName: 'Avida Towers Centera',
        barangay: 'Highway Hills',
        city: 'Mandaluyong',
      }),
    });
    // Either 200 (resolved) or 429 (if demo Maps quota exhausted) is a valid handled response
    assert.ok([200, 429].includes(okResp.status), `Unexpected status ${okResp.status}`);
    if (okResp.status === 200) {
      const data = (await okResp.json()) as { placeId: string; lat: number; lng: number };
      assert.ok(data.placeId.length > 5);
      assert.ok(data.lat > 14.3 && data.lat < 14.9);
      assert.ok(data.lng > 120.8 && data.lng < 121.3);
    }
  });

  it('POST /api/maps/evaluate-location rejects invalid coordinates cleanly', async () => {
    const badResp = await fetch(`${BASE_URL}/api/maps/evaluate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 'invalid', lng: null }),
    });
    assert.equal(badResp.status, 400);
  });

  it('POST /api/intelligence/hazards-and-sentiment validates required fields and responds cleanly', async () => {
    const badResp = await fetch(`${BASE_URL}/api/intelligence/hazards-and-sentiment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(badResp.status, 400);

    const okResp = await fetch(`${BASE_URL}/api/intelligence/hazards-and-sentiment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        buildingName: 'Avida Towers Centera',
        address: 'EDSA cor Reliance St, Mandaluyong',
        barangay: 'Highway Hills, Mandaluyong',
        lat: 14.5764,
        lng: 121.0507,
        sampleReviews: [
          {
            author: 'Tester',
            rating: 4,
            relativeTime: '1 month ago',
            publishedWithin12Months: true,
            text: 'Walkable to MRT Boni and clean lobby.',
            redFlagsMatched: [],
            greenFlagsMatched: ['Clean & well-maintained'],
          },
        ],
      }),
    });
    assert.equal(okResp.status, 200);
    const data = (await okResp.json()) as { floodRiskTier: string; faultProximityTier: string };
    assert.ok(['low', 'medium', 'high', 'unknown'].includes(data.floodRiskTier));
    assert.ok(['gt_1km', '200m_to_1km', 'lt_200m', 'unknown'].includes(data.faultProximityTier));
  });

  it('POST /api/listings/record-observation validates inputs and updates anonymized barangay median', async () => {
    const badResp = await fetch(`${BASE_URL}/api/listings/record-observation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buildingName: '', monthlyRentPhp: -500, floorAreaSqm: 0 }),
    });
    assert.equal(badResp.status, 400);

    const okResp = await fetch(`${BASE_URL}/api/listings/record-observation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        buildingName: 'Test Observation Residences',
        barangay: 'Highway Hills, Mandaluyong',
        city: 'Mandaluyong',
        monthlyRentPhp: 23000,
        floorAreaSqm: 30,
        unitType: '1BR',
        portal: 'facebook',
        targetCbdId: 'ortigas',
      }),
    });
    assert.equal(okResp.status, 200);
    const data = (await okResp.json()) as {
      ok: boolean;
      barangayMedian: { medianPhpPerSqm: number; windowDays: number };
    };
    assert.equal(data.ok, true);
    assert.ok(data.barangayMedian.medianPhpPerSqm > 0);
    assert.equal(data.barangayMedian.windowDays, 30);
  });

  it('verifies .gitignore, firestore.rules ownership guards, share hygiene, and zero GEMINI_API_KEY leaks in dist/', () => {
    const root = process.cwd();
    const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf-8');
    for (const pattern of ['.env', '.cache/', '.gmp_cache/', 'dev-dist/', '*.pem', '*.key']) {
      assert.ok(gitignore.includes(pattern), `.gitignore missing ${pattern}`);
    }

    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf-8');
    assert.ok(rules.includes('request.auth != null'), 'firestore.rules must require authentication');
    assert.ok(rules.includes('ownerId'), 'firestore.rules must enforce ownerId isolation');

    // Verify Share Scorecard modules avoid blocked iframe popups and never export raw Google Reviews
    const shareLib = fs.readFileSync(path.join(root, 'src', 'lib', 'shareScorecard.ts'), 'utf-8');
    const shareSheet = fs.readFileSync(
      path.join(root, 'src', 'components', 'ShareScorecardSheet.tsx'),
      'utf-8'
    );
    for (const src of [shareLib, shareSheet]) {
      assert.ok(!src.includes('window.alert('), 'Must not call window.alert');
      assert.ok(!src.includes('window.open('), 'Must not call window.open');
      assert.ok(!src.includes('sampleReviews'), 'Share export must never read or export raw sampleReviews');
    }

    const distAssets = path.join(root, 'dist', 'assets');
    if (fs.existsSync(distAssets)) {
      const files = fs.readdirSync(distAssets).filter((f) => f.endsWith('.js'));
      const secret = process.env.GEMINI_API_KEY;
      for (const f of files) {
        const content = fs.readFileSync(path.join(distAssets, f), 'utf-8');
        assert.ok(!content.includes('GEMINI_API_KEY'), `Client bundle ${f} references GEMINI_API_KEY`);
        if (secret && secret.length > 10) {
          assert.ok(!content.includes(secret), `Client bundle ${f} leaked GEMINI_API_KEY value!`);
        }
      }
    }
  });

  it('sets baseline HTTP security headers and hides X-Powered-By on /api/health', async () => {
    const resp = await fetch(`${BASE_URL}/api/health`);
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get('x-powered-by'), null);
    assert.equal(resp.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(resp.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const permissions = resp.headers.get('permissions-policy') || '';
    assert.ok(permissions.includes('camera=()'));
    assert.ok(permissions.includes('microphone=()'));
  });

  it('rejects non-object JSON bodies, out-of-range coordinates, and invalid placeId values with 400', async () => {
    const arrayResp = await fetch(`${BASE_URL}/api/maps/evaluate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([]),
    });
    assert.equal(arrayResp.status, 400);

    const outOfRangeResp = await fetch(`${BASE_URL}/api/maps/evaluate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 999, lng: 121.05 }),
    });
    assert.equal(outOfRangeResp.status, 400);

    const badPlaceIdResp = await fetch(`${BASE_URL}/api/maps/evaluate-location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 14.5547, lng: 121.0244, placeId: '../bad/place' }),
    });
    assert.equal(badPlaceIdResp.status, 400);
  });

  it('blocks cross-origin browser requests to shared-cache mutation endpoints with 403', async () => {
    const syncResp = await fetch(`${BASE_URL}/api/listings/sync-preview-cache`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({
        buildingName: 'Test Condo',
        barangay: 'Salcedo Village',
        city: 'Makati',
      }),
    });
    assert.equal(syncResp.status, 403);

    const obsResp = await fetch(`${BASE_URL}/api/listings/record-observation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({
        buildingName: 'Test Condo',
        barangay: 'Salcedo Village',
        city: 'Makati',
        monthlyRentPhp: 28000,
        floorAreaSqm: 32,
      }),
    });
    assert.equal(obsResp.status, 403);
  });

  it('enforces http/https link validation and rejects executable or local URL schemes', () => {
    assert.equal(isSafeHttpUrl('https://www.hoppler.com.ph/listing/123'), true);
    assert.equal(isSafeHttpUrl('http://maps.google.com/?q=14.55,121.02'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('JAVASCRIPT:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeHttpUrl('file:///etc/passwd'), false);
    assert.equal(isSafeHttpUrl(''), false);
    assert.equal(isSafeHttpUrl(null), false);
  });

  it('derives distinct, rule-compliant user-scoped Firestore IDs for shared places', () => {
    const sharedPlaceEvalId = 'eval_ChIJN1t_tDeuEmsRUsoyG83frY4';
    const userA = deriveScopedEvaluationDocId('userAlphaUid123456', sharedPlaceEvalId);
    const userB = deriveScopedEvaluationDocId('userBetaUid987654', sharedPlaceEvalId);

    assert.notEqual(userA.scopedDocId, userB.scopedDocId);
    assert.ok(userA.scopedDocId.length >= 1 && userA.scopedDocId.length <= 128);
    assert.ok(userB.scopedDocId.length >= 1 && userB.scopedDocId.length <= 128);
    assert.match(userA.scopedDocId, FIRESTORE_DOC_ID_REGEX);
    assert.match(userB.scopedDocId, FIRESTORE_DOC_ID_REGEX);

    // Re-saving an already-scoped ID must remain idempotent (no double prefixing)
    const repeatA = deriveScopedEvaluationDocId('userAlphaUid123456', userA.scopedDocId);
    assert.equal(repeatA.scopedDocId, userA.scopedDocId);

    // Path traversal / oversized IDs are sanitized cleanly within Firestore rule limits
    const adversarial = deriveScopedEvaluationDocId('uid/with..chars', `../${'x'.repeat(200)}`);
    assert.ok(adversarial.scopedDocId.length >= 1 && adversarial.scopedDocId.length <= 128);
    assert.match(adversarial.scopedDocId, FIRESTORE_DOC_ID_REGEX);
  });

  it('validates all attributed external data source URLs in trustManifest pass isSafeHttpUrl', () => {
    assert.ok(TRUST_DATA_SOURCES.length >= 6, 'Expected at least 6 attributed data sources');
    for (const src of TRUST_DATA_SOURCES) {
      assert.equal(
        isSafeHttpUrl(src.url),
        true,
        `Unsafe or invalid URL in TRUST_DATA_SOURCES (${src.id}): ${src.url}`
      );
      assert.ok(src.url.startsWith('https://'), `Expected https:// for ${src.id}`);
    }
  });

  it('keeps TRUST_PILLAR_SUMMARIES synced to all 6 pillars (S1-S6) with balanced weights summing to 100%', () => {
    assert.deepEqual(
      TRUST_PILLAR_SUMMARIES.map((p) => p.key),
      ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']
    );
    const totalPct = TRUST_PILLAR_SUMMARIES.reduce((sum, p) => sum + p.balancedWeightPct, 0);
    assert.equal(totalPct, 100);
  });

  it('enforces iframe-safe and Tailwind-only hygiene in TrustMethodologySheet.tsx', () => {
    const sheetSrc = fs.readFileSync(
      path.join(process.cwd(), 'src', 'components', 'TrustMethodologySheet.tsx'),
      'utf-8'
    );
    assert.ok(!sheetSrc.includes('window.alert('), 'Must not call window.alert');
    assert.ok(!sheetSrc.includes('window.confirm('), 'Must not call window.confirm');
    assert.ok(!sheetSrc.includes('window.open('), 'Must not call window.open');
    assert.ok(!/\bstyle=\{/.test(sheetSrc), 'Must not use inline React style={{...}} attributes');
  });

  it('serves a real JSON readiness response on GET /api/health without leaking secrets', async () => {
    const resp = await fetch(`${BASE_URL}/api/health`);
    assert.equal(resp.status, 200);
    assert.ok(
      (resp.headers.get('content-type') || '').includes('application/json'),
      'Expected application/json from /api/health'
    );
    assert.equal(resp.headers.get('cache-control'), 'no-store');
    const body = (await resp.json()) as {
      status: string;
      env: string;
      uptimeSeconds: number;
      distReady: boolean;
      capabilities: { mapsConfigured: boolean; geminiConfigured: boolean };
    };
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.env, 'string');
    assert.equal(typeof body.uptimeSeconds, 'number');
    assert.equal(typeof body.distReady, 'boolean');
    assert.equal(typeof body.capabilities?.mapsConfigured, 'boolean');
    assert.equal(typeof body.capabilities?.geminiConfigured, 'boolean');
    assert.ok(!JSON.stringify(body).includes('AIza'), '/api/health must never leak API keys');
  });

  it('returns JSON 404 for unmatched /api/* routes instead of SPA HTML fallback', async () => {
    const resp = await fetch(`${BASE_URL}/api/does-not-exist-check`);
    assert.equal(resp.status, 404);
    assert.ok(
      (resp.headers.get('content-type') || '').includes('application/json'),
      'Expected JSON 404 for unknown /api/* route'
    );
    const body = (await resp.json()) as { error: string };
    assert.ok(typeof body.error === 'string' && body.error.length > 0);
  });

  it('keeps explicit .ts extensions on all server import graph relative imports for native node server.ts', () => {
    const root = process.cwd();
    const serverGraphFiles = [
      'server.ts',
      'server/marketStore.ts',
      'server/previewEngine.ts',
      'server/listingAdapters.ts',
      'server/transitStore.ts',
      'server/hazardIntelligence.ts',
      'src/lib/benchmarks.ts',
      'src/lib/listings.ts',
      'src/lib/mapUtils.ts',
    ];
    for (const relPath of serverGraphFiles) {
      const content = fs.readFileSync(path.join(root, relPath), 'utf-8');
      const relImports = content.match(/from\s+['"]\.\.?\/[^'"]+['"]/g) || [];
      const missingExt = relImports.filter((imp) => !/\.(?:ts|js|json)['"]$/.test(imp));
      assert.deepEqual(
        missingExt,
        [],
        `${relPath} has extensionless relative imports that break native "node server.ts": ${missingExt.join(', ')}`
      );
    }
  });

  it('configures SEO title, description, OpenGraph, Twitter card, canonical, and valid WebApplication JSON-LD in index.html', () => {
    const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    assert.ok(titleMatch, 'Missing <title> in index.html');
    const title = titleMatch[1].trim();
    assert.ok(title.includes('UN?T') && title.includes('Livable Index'), `Unexpected title: ${title}`);
    assert.ok(title.length >= 30 && title.length <= 60, `Title length ${title.length} outside 30-60 chars`);

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
    assert.ok(descMatch, 'Missing meta description');
    const desc = descMatch[1].trim();
    assert.ok(desc.length >= 120 && desc.length <= 160, `Description length ${desc.length} outside 120-160 chars`);

    assert.ok(
      html.includes('<!-- canonical-url -->') || html.includes('rel="canonical"'),
      'Missing canonical link or server hydration marker'
    );
    assert.ok(html.includes('property="og:site_name" content="UN?T"'), 'Missing og:site_name');
    assert.ok(html.includes('property="og:image" content="/og-preview.png"'), 'Missing og:image');
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), 'Missing twitter:card');
    assert.ok(html.includes('name="twitter:image" content="/og-preview.png"'), 'Missing twitter:image');

    const jsonLdMatch = html.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i);
    assert.ok(jsonLdMatch, 'Missing application/ld+json structured data');
    const schema = JSON.parse(jsonLdMatch[1]) as {
      '@context': string;
      '@type': string;
      name: string;
      offers?: { price: string; priceCurrency: string };
    };
    assert.equal(schema['@context'], 'https://schema.org');
    assert.equal(schema['@type'], 'WebApplication');
    assert.equal(schema.name, 'UN?T');
    assert.equal(schema.offers?.price, '0');
  });

  it('ships crisp 1200x630 og-preview.png, robots.txt, and clean package.json metadata', () => {
    const root = process.cwd();
    const ogPng = fs.readFileSync(path.join(root, 'public', 'og-preview.png'));
    // Verify PNG signature and IHDR width/height bytes (big-endian uint32 at offsets 16 and 20)
    assert.equal(ogPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Invalid PNG signature');
    const width = ogPng.readUInt32BE(16);
    const height = ogPng.readUInt32BE(20);
    assert.equal(width, 1200, `Expected 1200px OG image width, got ${width}`);
    assert.equal(height, 630, `Expected 630px OG image height, got ${height}`);

    const robots = fs.readFileSync(path.join(root, 'public', 'robots.txt'), 'utf-8');
    assert.ok(robots.includes('Disallow: /api/'), 'robots.txt should disallow /api/');

    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8')) as {
      name: string;
      version: string;
    };
    assert.notEqual(pkg.name, 'react-example');
    assert.notEqual(pkg.version, '0.0.0');
  });

  it('keeps living docs free of stale 67/72 test counts and legacy 5-pillar / 8-slide references', () => {
    const root = process.cwd();
    const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf-8');
    const implPlan = fs.readFileSync(path.join(root, 'documents', 'implementation_plan.md'), 'utf-8');
    const setupWiki = fs.readFileSync(path.join(root, 'wiki', 'Setup-and-Security.md'), 'utf-8');
    const archWiki = fs.readFileSync(path.join(root, 'wiki', 'Architecture-and-Data-Sources.md'), 'utf-8');

    assert.ok(readme.includes('Proof of Concept'), 'README should retain Proof of Concept status');
    assert.ok(!readme.includes('67 automated tests') && !readme.includes('`67` tests'), 'Stale 67 test count in README');
    assert.ok(!setupWiki.includes('(72 tests)'), 'Stale 72 test count in wiki/Setup-and-Security.md');
    assert.ok(!archWiki.includes('67 tests'), 'Stale 67 test count in wiki/Architecture-and-Data-Sources.md');
    assert.ok(!implPlan.includes('five transparent'), 'Legacy 5-pillar copy in implementation_plan.md');
    assert.ok(!implPlan.includes('8-slide'), 'Legacy 8-slide copy in implementation_plan.md');
  });
});

