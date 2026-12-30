import { getCbdById } from './benchmarks';
import { isSafeHttpUrl, PORTAL_LABELS, stripPii, type ListingPortal } from './listings';
import {
  getScoreTier,
  type ComputedScorecard,
  type PillarKey,
  type RentalEvaluation,
  type ScoreTier,
} from './scoring';

export interface ShareUnitEntry {
  unit: RentalEvaluation;
  scorecard: ComputedScorecard;
}

export interface ShareFormatOptions {
  personaLabel: string;
  includeNotes: boolean;
  generatedDate?: Date;
}

function formatDateShort(d: Date): string {
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatFloodLabel(tier: string): string {
  switch (tier) {
    case 'low':
      return 'Low flood';
    case 'medium':
      return 'Moderate flood';
    case 'high':
      return 'High flood risk';
    default:
      return 'Flood unverified';
  }
}

function formatFaultLabel(tier: string): string {
  switch (tier) {
    case 'gt_1km':
      return '>1km from fault';
    case '200m_to_1km':
      return '200m–1km to fault';
    case 'lt_200m':
      return '<200m from fault';
    default:
      return 'Fault unverified';
  }
}

function formatFireLabel(tier?: string): string {
  switch (tier) {
    case 'low':
      return 'Low fire risk';
    case 'moderate':
      return 'Moderate fire risk';
    case 'high':
      return 'High fire risk';
    default:
      return 'Fire unverified';
  }
}

export function countWalkAnchors(unit: RentalEvaluation): number {
  const sig = unit.rawSignals;
  const ov = unit.overrides || {};
  const hasHospital = Boolean(ov.hasHospital2km ?? sig.hasHospital2km);
  const hasClinic = Boolean(ov.hasUrgentClinic1km ?? sig.hasUrgentClinic1km);
  return [
    Boolean(ov.hasGrocery15Min ?? sig.hasGrocery15Min),
    Boolean(ov.hasConvenience15Min ?? sig.hasConvenience15Min),
    Boolean(ov.hasPharmacy15Min ?? sig.hasPharmacy15Min),
    hasHospital || hasClinic,
    Boolean(ov.hasWaterStation15Min ?? sig.hasWaterStation15Min ?? sig.hasLaundryWater15Min),
    Boolean(ov.hasLaundry15Min ?? sig.hasLaundry15Min ?? sig.hasLaundryWater15Min),
    Boolean(ov.hasGym1km ?? sig.hasGym1km),
  ].filter(Boolean).length;
}

function sanitizeNoteForShare(rawNote: string | undefined | null): string {
  if (!rawNote) return '';
  const cleaned = stripPii(rawNote).cleaned.replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 220);
}

export function slugifyFilename(raw: string): string {
  const slug = (raw || 'rental')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'rental';
}

export function buildSingleUnitShareFilename(unit: RentalEvaluation): string {
  return `unit-scorecard-${slugifyFilename(unit.buildingName)}.png`;
}

export function buildComparisonShareFilename(count: number): string {
  return `unit-comparison-${Math.max(2, count)}-units.png`;
}

/**
 * Pure, deterministic Messenger/Viber/WhatsApp-ready plain text summary for a single unit.
 * Never exports raw Google Reviews text verbatim or unredacted personal contact PII.
 */
export function formatSingleUnitShareText(
  entry: ShareUnitEntry,
  options: ShareFormatOptions
): string {
  const { unit, scorecard } = entry;
  const cbd = getCbdById(unit.targetCbdId);
  const dateStr = formatDateShort(options.generatedDate || new Date());

  const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
  const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
  const fire = unit.overrides?.fireRiskTier ?? unit.rawSignals.fireRiskTier ?? 'unknown';
  const fibers = unit.overrides?.fiberProviders ?? unit.rawSignals.fiberProviders;
  const rWalk = unit.overrides?.sakayRoutesWithinWalk ?? unit.rawSignals.sakayRoutesWithinWalk;
  const rBrgy = unit.overrides?.sakayRoutesInBarangay ?? unit.rawSignals.sakayRoutesInBarangay;
  const anchorCount = countWalkAnchors(unit);

  const pillarList = [
    scorecard.pillars.S1,
    scorecard.pillars.S2,
    scorecard.pillars.S3,
    scorecard.pillars.S4,
    scorecard.pillars.S5,
    scorecard.pillars.S6,
  ];

  const lines: string[] = [
    `UN?T SCORE: ${scorecard.livableIndex}/100 (${scorecard.tier})`,
    `${unit.buildingName} — ${unit.barangay}`,
    `Persona: ${options.personaLabel} | Confidence: ${scorecard.confidence} (${scorecard.availablePillarCount}/6 pillars)`,
    '',
    `Rent: ₱${unit.monthlyRentPhp.toLocaleString()}/mo | ${unit.floorAreaSqm} sqm | ₱${scorecard.pricePerSqm.toLocaleString()}/sqm (${scorecard.priceRatio.toFixed(2)}x area median)`,
    `Commute (${cbd.shortName}): ${
      scorecard.trafficTaxMultiplier !== null
        ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush Traffic Tax`
        : 'Not measured'
    }${
      typeof rWalk === 'number' && typeof rBrgy === 'number' && rBrgy > 0
        ? ` · ${rWalk}/${rBrgy} Sakay.ph routes`
        : ''
    }`,
    `Hazards: ${formatFloodLabel(flood)} · ${formatFaultLabel(fault)} · ${formatFireLabel(fire)}`,
    `Walk & Fiber: ${anchorCount}/7 daily/health anchors · ${fibers.length} Fiber ISP${fibers.length === 1 ? '' : 's'}`,
    '',
    '6-Pillar Breakdown:',
    ...pillarList.map((p) => {
      const scoreText = p.score !== null ? `${p.score}/100` : 'No data';
      const overrideTag = p.status === 'overridden' ? ' [Field-verified]' : '';
      return `- ${p.key} ${p.shortTitle}: ${scoreText} (${Math.round(p.effectiveWeight * 100)}% wt)${overrideTag}`;
    }),
  ];

  if (options.includeNotes) {
    const cleanNote = sanitizeNoteForShare(unit.notes);
    if (cleanNote) {
      lines.push('', `Personal Note: ${cleanNote}`);
    }
  }

  if (isSafeHttpUrl(unit.sourceListingUrl)) {
    const portalName =
      PORTAL_LABELS[(unit.sourcePortal as ListingPortal) || 'other'] || 'Listing';
    lines.push('', `Listing (${portalName}): ${unit.sourceListingUrl}`);
  }

  lines.push('', `Generated with UN?T · ${dateStr}`);
  return lines.join('\n');
}

/**
 * Pure, deterministic chat-ready comparison summary for 2 to 3 shortlisted Metro Manila rentals.
 */
export function formatComparisonShareText(
  entries: ShareUnitEntry[],
  options: ShareFormatOptions
): string {
  const dateStr = formatDateShort(options.generatedDate || new Date());
  const ranked = [...entries].sort(
    (a, b) => b.scorecard.livableIndex - a.scorecard.livableIndex
  );
  const topScore = ranked[0]?.scorecard.livableIndex ?? 0;

  const lines: string[] = [
    `UN?T COMPARISON (${ranked.length} Units · ${options.personaLabel})`,
    '',
  ];

  ranked.forEach((entry, idx) => {
    const { unit, scorecard } = entry;
    const cbd = getCbdById(unit.targetCbdId);
    const isTop = scorecard.livableIndex === topScore;
    const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
    const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
    const fire = unit.overrides?.fireRiskTier ?? unit.rawSignals.fireRiskTier ?? 'unknown';
    const overriddenCount = Object.values(scorecard.pillars).filter(
      (p) => p.status === 'overridden'
    ).length;

    lines.push(
      `${idx + 1}. ${unit.buildingName} (${unit.barangay}) — ${scorecard.livableIndex}/100 ${scorecard.tier}${isTop ? ' ★ Top Pick' : ''}`
    );
    lines.push(
      `   Rent: ₱${unit.monthlyRentPhp.toLocaleString()}/mo (${unit.floorAreaSqm} sqm · ₱${scorecard.pricePerSqm.toLocaleString()}/sqm)`
    );
    lines.push(
      `   Pillars: S1 ${scorecard.pillars.S1.score ?? '—'} · S2 ${scorecard.pillars.S2.score ?? '—'} · S3 ${scorecard.pillars.S3.score ?? '—'} · S4 ${scorecard.pillars.S4.score ?? '—'} · S5 ${scorecard.pillars.S5.score ?? '—'} · S6 ${scorecard.pillars.S6.score ?? '—'}${overriddenCount > 0 ? ' [Field-verified]' : ''}`
    );
    lines.push(
      `   Signals: ${
        scorecard.trafficTaxMultiplier !== null
          ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush to ${cbd.shortName}`
          : 'Commute N/A'
      } · ${formatFloodLabel(flood)} · ${formatFaultLabel(fault)} · ${formatFireLabel(fire)}`
    );

    if (options.includeNotes) {
      const cleanNote = sanitizeNoteForShare(unit.notes);
      if (cleanNote) {
        lines.push(`   Note: ${cleanNote}`);
      }
    }

    if (isSafeHttpUrl(unit.sourceListingUrl)) {
      lines.push(`   Link: ${unit.sourceListingUrl}`);
    }
    lines.push('');
  });

  lines.push(`Generated with UN?T · ${dateStr}`);
  return lines.join('\n').trim();
}

// --- Pure HTML5 Canvas 2D PNG Card Renderer (Zero external deps, 2x crisp DPI) ---

function getTierHex(tier: ScoreTier): { main: string; tint: string; text: string } {
  switch (tier) {
    case 'Strong':
      return { main: '#059669', tint: '#D1FAE5', text: '#047857' };
    case 'Good':
      return { main: '#0F766E', tint: '#CCFBF1', text: '#0F766E' };
    case 'Fair':
      return { main: '#D97706', tint: '#FEF3C7', text: '#B45309' };
    case 'Weak':
      return { main: '#E11D48', tint: '#FFE4E6', text: '#BE123C' };
    default:
      return { main: '#64748B', tint: '#F1F5F9', text: '#475569' };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(truncateTextToWidth(ctx, current, maxWidth));
  }
  return lines;
}

const SANS_FONT = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

export interface RenderedPngResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

async function canvasToPngResult(canvas: HTMLCanvasElement): Promise<RenderedPngResult> {
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode scorecard PNG.'));
    }, 'image/png');
  });
  return { dataUrl, blob, width: canvas.width, height: canvas.height };
}

const BRAND_LOGO_URL = '/assets/aistudio/LOGO_1b0e8e4c.webp';
let cachedBrandLogoPromise: Promise<HTMLImageElement | null> | null = null;

function loadBrandLogo(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (!cachedBrandLogoPromise) {
    cachedBrandLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = BRAND_LOGO_URL;
    });
  }
  return cachedBrandLogoPromise;
}

export async function renderSingleUnitPng(
  entry: ShareUnitEntry,
  options: ShareFormatOptions
): Promise<RenderedPngResult> {
  const brandLogo = await loadBrandLogo();
  const { unit, scorecard } = entry;
  const cbd = getCbdById(unit.targetCbdId);
  const cleanNote = options.includeNotes ? sanitizeNoteForShare(unit.notes) : '';
  const hasNote = cleanNote.length > 0;

  const logicalW = 1080;
  const logicalH = hasNote ? 876 : 792;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  ctx.scale(scale, scale);

  // Outer soft slate canvas
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Main white editorial card container
  const pad = 36;
  const cardX = pad;
  const cardY = pad;
  const cardW = logicalW - pad * 2;
  const cardH = logicalH - pad * 2;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = cardX + 44;
  const innerRight = cardX + cardW - 44;
  const innerW = innerRight - innerX;

  // Top Header Row: Brand logo + Persona
  let y = cardY + 52;
  if (brandLogo) {
    ctx.drawImage(brandLogo, 144, 395, 735, 234, innerX, y - 24, 96, 30);
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 22px ${SANS_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('UN?T', innerX, y);
  }

  ctx.fillStyle = '#475569';
  ctx.font = `600 16px ${SANS_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `${options.personaLabel} · ${scorecard.confidence} Confidence (${scorecard.availablePillarCount}/6)`,
    innerRight,
    y
  );

  // Hairline divider
  y += 22;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerRight, y);
  ctx.stroke();

  // Building Identity + Score Ring
  const heroTop = y + 32;
  const ringRadius = 56;
  const ringCx = innerRight - ringRadius - 8;
  const ringCy = heroTop + 48;
  const tierColors = getTierHex(scorecard.tier);

  // Background track
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringRadius, 0, Math.PI * 2);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 11;
  ctx.stroke();

  // Score arc
  const pct = Math.max(0, Math.min(1, scorecard.livableIndex / 100));
  ctx.beginPath();
  ctx.arc(ringCx, ringCy, ringRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
  ctx.strokeStyle = tierColors.main;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Score numeral + tier inside ring
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 36px ${MONO_FONT}`;
  ctx.fillText(String(scorecard.livableIndex), ringCx, ringCy + 8);
  ctx.fillStyle = tierColors.text;
  ctx.font = `700 13px ${SANS_FONT}`;
  ctx.fillText(scorecard.tier, ringCx, ringCy + 28);

  // Left text block
  const leftMaxW = innerW - ringRadius * 2 - 48;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 32px ${SANS_FONT}`;
  ctx.fillText(truncateTextToWidth(ctx, unit.buildingName, leftMaxW), innerX, heroTop + 26);

  ctx.fillStyle = '#475569';
  ctx.font = `500 18px ${SANS_FONT}`;
  ctx.fillText(
    truncateTextToWidth(ctx, `${unit.barangay}${unit.isBenchmark ? ' · Sample Benchmark' : ''}`, leftMaxW),
    innerX,
    heroTop + 58
  );

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 20px ${MONO_FONT}`;
  const rateLine = `₱${unit.monthlyRentPhp.toLocaleString()}/mo  ·  ${unit.floorAreaSqm} sqm  ·  ₱${scorecard.pricePerSqm.toLocaleString()}/sqm`;
  ctx.fillText(truncateTextToWidth(ctx, rateLine, leftMaxW), innerX, heroTop + 94);

  // Divider below hero
  y = heroTop + 128;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerRight, y);
  ctx.stroke();

  // 6-Pillar Horizontal Bar Breakdown
  const pillars = [
    scorecard.pillars.S1,
    scorecard.pillars.S2,
    scorecard.pillars.S3,
    scorecard.pillars.S4,
    scorecard.pillars.S5,
    scorecard.pillars.S6,
  ];

  y += 36;
  const labelW = 290;
  const barX = innerX + labelW;
  const barW = 420;
  const barH = 12;

  for (const p of pillars) {
    const pTier = getScoreTier(p.score);
    const pColor = getTierHex(pTier);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 17px ${SANS_FONT}`;
    ctx.fillText(`${p.key}. ${p.shortTitle}`, innerX, y);

    ctx.fillStyle = '#64748B';
    ctx.font = `500 14px ${MONO_FONT}`;
    const metaLabel =
      p.status === 'overridden'
        ? `wt ${Math.round(p.effectiveWeight * 100)}% · Field-verified`
        : `wt ${Math.round(p.effectiveWeight * 100)}%`;
    ctx.fillText(metaLabel, innerX, y + 19);

    // Bar track
    drawRoundedRect(ctx, barX, y - 9, barW, barH, 6);
    ctx.fillStyle = '#F1F5F9';
    ctx.fill();

    // Bar fill
    if (p.score !== null && p.score > 0) {
      const fillW = Math.max(12, Math.round((p.score / 100) * barW));
      drawRoundedRect(ctx, barX, y - 9, fillW, barH, 6);
      ctx.fillStyle = pColor.main;
      ctx.fill();
    }

    // Score numeral on right
    ctx.textAlign = 'right';
    ctx.fillStyle = p.score !== null ? '#0F172A' : '#94A3B8';
    ctx.font = `700 22px ${MONO_FONT}`;
    ctx.fillText(p.score !== null ? String(p.score) : '—', innerRight - 78, y + 4);

    ctx.fillStyle = pColor.text;
    ctx.font = `600 13px ${SANS_FONT}`;
    ctx.fillText(pTier, innerRight, y + 3);

    y += 55;
  }

  // Divider before Key Signals Strip
  y -= 6;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerRight, y);
  ctx.stroke();

  // Key Signals 4-column unboxed strip
  y += 28;
  const flood = unit.overrides?.floodRiskTier ?? unit.rawSignals.floodRiskTier;
  const fault = unit.overrides?.faultProximityTier ?? unit.rawSignals.faultProximityTier;
  const fire = unit.overrides?.fireRiskTier ?? unit.rawSignals.fireRiskTier ?? 'unknown';
  const fibers = unit.overrides?.fiberProviders ?? unit.rawSignals.fiberProviders;
  const anchorCount = countWalkAnchors(unit);

  const stats = [
    {
      label: `Traffic Tax (${cbd.shortName})`,
      val:
        scorecard.trafficTaxMultiplier !== null
          ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush`
          : 'Not measured',
    },
    { label: 'Flood & Fire', val: `${formatFloodLabel(flood)} · ${formatFireLabel(fire).replace(' risk', '')}` },
    { label: 'West Valley Fault', val: formatFaultLabel(fault) },
    { label: 'Walk & Fiber', val: `${anchorCount}/7 walk · ${fibers.length} ISP` },
  ];

  const colW = innerW / 4;
  stats.forEach((st, idx) => {
    const cx = innerX + idx * colW;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = `600 13px ${SANS_FONT}`;
    ctx.fillText(st.label, cx, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 16px ${MONO_FONT}`;
    ctx.fillText(truncateTextToWidth(ctx, st.val, colW - 14), cx, y + 24);
  });

  // Optional Personal Note
  if (hasNote) {
    y += 54;
    drawRoundedRect(ctx, innerX, y, innerW, 66, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = `700 13px ${SANS_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('Personal Note', innerX + 16, y + 24);

    ctx.fillStyle = '#0F172A';
    ctx.font = `500 15px ${SANS_FONT}`;
    const noteLines = wrapTextLines(ctx, cleanNote, innerW - 32, 2);
    ctx.fillText(noteLines[0] || '', innerX + 16, y + 48);
  }

  // Footer
  const footerY = cardY + cardH - 28;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = `500 13px ${SANS_FONT}`;
  ctx.fillText(
    `Generated with UN?T · Metro Manila Rental Scorecard · ${formatDateShort(options.generatedDate || new Date())}`,
    innerX,
    footerY
  );

  if (isSafeHttpUrl(unit.sourceListingUrl)) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0F766E';
    ctx.font = `600 13px ${SANS_FONT}`;
    const portalLabel =
      PORTAL_LABELS[(unit.sourcePortal as ListingPortal) || 'other'] || 'Source Portal';
    ctx.fillText(`Source: ${portalLabel}`, innerRight, footerY);
  }

  return canvasToPngResult(canvas);
}

export async function renderComparisonPng(
  entries: ShareUnitEntry[],
  options: ShareFormatOptions
): Promise<RenderedPngResult> {
  const brandLogo = await loadBrandLogo();
  const ranked = [...entries]
    .sort((a, b) => b.scorecard.livableIndex - a.scorecard.livableIndex)
    .slice(0, 3);
  const topScore = ranked[0]?.scorecard.livableIndex ?? 0;

  const hasAnyNote =
    options.includeNotes && ranked.some((e) => sanitizeNoteForShare(e.unit.notes).length > 0);

  const logicalW = 1200;
  const logicalH = hasAnyNote ? 856 : 776;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  ctx.scale(scale, scale);

  // Outer slate surface
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Main white container
  const pad = 32;
  const cardX = pad;
  const cardY = pad;
  const cardW = logicalW - pad * 2;
  const cardH = logicalH - pad * 2;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = cardX + 40;
  const innerRight = cardX + cardW - 40;
  const innerW = innerRight - innerX;

  // Header
  let y = cardY + 50;
  if (brandLogo) {
    ctx.drawImage(brandLogo, 144, 395, 735, 234, innerX, y - 24, 96, 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('·  Side-by-Side Comparison', innerX + 106, y - 2);
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 22px ${SANS_FONT}`;
    ctx.fillText('UN?T · Side-by-Side Comparison', innerX, y);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = `600 15px ${SANS_FONT}`;
  ctx.fillText(
    `${options.personaLabel} · ${formatDateShort(options.generatedDate || new Date())}`,
    innerRight,
    y
  );

  y += 22;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerRight, y);
  ctx.stroke();

  // Table Geometry
  const metricColW = 210;
  const unitColW = (innerW - metricColW) / ranked.length;

  // Unit Column Headers
  const headerTop = y + 24;
  ranked.forEach((entry, idx) => {
    const colX = innerX + metricColW + idx * unitColW;
    const isTop = entry.scorecard.livableIndex === topScore;
    const tierCol = getTierHex(entry.scorecard.tier);

    // Subtle highlight for Top Pick column header
    if (isTop) {
      drawRoundedRect(ctx, colX + 6, headerTop - 10, unitColW - 12, 118, 14);
      ctx.fillStyle = '#F0FDFA';
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 18px ${SANS_FONT}`;
    ctx.fillText(truncateTextToWidth(ctx, entry.unit.buildingName, unitColW - 32), colX + 18, headerTop + 18);

    ctx.fillStyle = '#64748B';
    ctx.font = `500 13px ${SANS_FONT}`;
    ctx.fillText(truncateTextToWidth(ctx, entry.unit.barangay, unitColW - 32), colX + 18, headerTop + 40);

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 34px ${MONO_FONT}`;
    ctx.fillText(String(entry.scorecard.livableIndex), colX + 18, headerTop + 86);

    ctx.fillStyle = tierCol.text;
    ctx.font = `700 14px ${SANS_FONT}`;
    ctx.fillText(
      `${entry.scorecard.tier}${isTop ? ' · Top Pick' : ''}`,
      colX + 86,
      headerTop + 84
    );
  });

  // Table Rows
  const pillarKeys: PillarKey[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];
  interface TableRowSpec {
    label: string;
    cells: Array<{ text: string; sub?: string; highlight?: boolean; mono?: boolean }>;
  }

  const tableRows: TableRowSpec[] = [
    {
      label: 'Monthly Rent & Rate',
      cells: ranked.map((e) => ({
        text: `₱${e.unit.monthlyRentPhp.toLocaleString()}/mo`,
        sub: `${e.unit.floorAreaSqm} sqm · ₱${e.scorecard.pricePerSqm.toLocaleString()}/sqm`,
        mono: true,
      })),
    },
    ...pillarKeys.map((key) => {
      const best = Math.max(...ranked.map((r) => r.scorecard.pillars[key].score ?? -1));
      return {
        label: `${key} · ${ranked[0].scorecard.pillars[key].shortTitle}`,
        cells: ranked.map((e) => {
          const p = e.scorecard.pillars[key];
          return {
            text: p.score !== null ? `${p.score}/100` : 'No data',
            sub: p.status === 'overridden' ? 'Field-verified' : `wt ${Math.round(p.effectiveWeight * 100)}%`,
            highlight: p.score !== null && p.score === best && best >= 0,
            mono: true,
          };
        }),
      };
    }),
    {
      label: 'Traffic Tax',
      cells: ranked.map((e) => {
        const cbd = getCbdById(e.unit.targetCbdId);
        return {
          text:
            e.scorecard.trafficTaxMultiplier !== null
              ? `${e.scorecard.trafficTaxMultiplier.toFixed(2)}x rush`
              : 'Not measured',
          sub: `to ${cbd.shortName}`,
          mono: true,
        };
      }),
    },
    {
      label: 'Flood, Fault & Fire',
      cells: ranked.map((e) => {
        const flood = e.unit.overrides?.floodRiskTier ?? e.unit.rawSignals.floodRiskTier;
        const fault = e.unit.overrides?.faultProximityTier ?? e.unit.rawSignals.faultProximityTier;
        const fire = e.unit.overrides?.fireRiskTier ?? e.unit.rawSignals.fireRiskTier ?? 'unknown';
        return {
          text: `${formatFloodLabel(flood)} · ${formatFireLabel(fire).replace(' risk', '')}`,
          sub: formatFaultLabel(fault),
        };
      }),
    },
  ];

  if (hasAnyNote) {
    tableRows.push({
      label: 'Personal Note',
      cells: ranked.map((e) => ({
        text: sanitizeNoteForShare(e.unit.notes) || '—',
      })),
    });
  }

  let rowY = headerTop + 124;
  const rowH = hasAnyNote ? 54 : 56;

  for (const row of tableRows) {
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerX, rowY);
    ctx.lineTo(innerRight, rowY);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = `700 14px ${SANS_FONT}`;
    ctx.fillText(row.label, innerX, rowY + 32);

    row.cells.forEach((cell, idx) => {
      const colX = innerX + metricColW + idx * unitColW;
      if (cell.highlight) {
        drawRoundedRect(ctx, colX + 6, rowY + 4, unitColW - 12, rowH - 8, 8);
        ctx.fillStyle = '#F0FDFA';
        ctx.fill();
      }
      ctx.fillStyle = cell.highlight ? '#0F766E' : '#0F172A';
      ctx.font = cell.mono ? `700 16px ${MONO_FONT}` : `600 15px ${SANS_FONT}`;
      ctx.fillText(
        truncateTextToWidth(ctx, cell.text, unitColW - 32),
        colX + 18,
        cell.sub ? rowY + 25 : rowY + 33
      );

      if (cell.sub) {
        ctx.fillStyle = '#64748B';
        ctx.font = `500 12px ${SANS_FONT}`;
        ctx.fillText(
          truncateTextToWidth(ctx, cell.sub, unitColW - 32),
          colX + 18,
          rowY + 44
        );
      }
    });

    rowY += rowH;
  }

  // Footer
  const footerY = cardY + cardH - 24;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = `500 13px ${SANS_FONT}`;
  ctx.fillText(
    'Generated with UN?T · Metro Manila Rental Comparison · Shaded cells indicate pillar leaders',
    innerX,
    footerY
  );

  return canvasToPngResult(canvas);
}

/**
 * Reliable clipboard writer with hidden-textarea fallback for sandboxed iframes.
 */
export async function copyTextReliably(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy fallback
  }

  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
