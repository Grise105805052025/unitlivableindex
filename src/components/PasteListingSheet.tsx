import React, { useMemo, useState } from 'react';
import { ArrowRight, ClipboardPaste, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  buildBaselineMedianInfo,
  computeS1Preview,
  isSafeHttpUrl,
  parsePastedListingDeterministically,
  PORTAL_LABELS,
  type BarangayMedianInfo,
  type ListingPortal,
  type UnitType,
} from '../lib/listings';
import type { CbdId } from '../lib/scoring';

export interface ListingHandoffPayload {
  buildingName: string;
  barangay: string;
  city: string;
  monthlyRentPhp: number;
  floorAreaSqm: number;
  unitType: UnitType;
  targetCbdId: CbdId;
  sourcePortal: ListingPortal;
  sourceListingUrl: string | null;
  areaMedianPhpPerSqm: number;
  medianSampleSize: number;
  medianConfidence: 'verified' | 'preliminary' | 'baseline';
}

interface PasteListingSheetProps {
  targetCbdId: CbdId;
  resolving: boolean;
  onClose: () => void;
  onSubmitForScoring: (payload: ListingHandoffPayload) => Promise<void>;
}

const SAMPLE_FB_POST = `FOR RENT: Sheridan Towers North Tower, Mandaluyong (near Greenfield District / Shaw)
1BR with balcony, 28 sqm, semi-furnished with AC & shower heater
₱18,500/month inclusive of assoc dues
Pet-friendly building. PM or Viber 0917-555-1234 for viewing.`;

export function PasteListingSheet({
  targetCbdId,
  resolving,
  onClose,
  onSubmitForScoring,
}: PasteListingSheetProps) {
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedOnce, setParsedOnce] = useState(false);
  const [piiRemovedCount, setPiiRemovedCount] = useState(0);

  const [buildingName, setBuildingName] = useState('');
  const [barangay, setBarangay] = useState('');
  const [city, setCity] = useState('Metro Manila');
  const [monthlyRentPhp, setMonthlyRentPhp] = useState<number>(20000);
  const [floorAreaSqm, setFloorAreaSqm] = useState<number>(28);
  const [unitType, setUnitType] = useState<UnitType>('1br');
  const [sourcePortal, setSourcePortal] = useState<ListingPortal>('facebook_paste');
  const [sourceUrl, setSourceUrl] = useState('');
  const [medianInfo, setMedianInfo] = useState<BarangayMedianInfo>(() =>
    buildBaselineMedianInfo('Metro Manila', targetCbdId)
  );
  const [error, setError] = useState<string | null>(null);

  const handleParse = async (inputText?: string) => {
    const textToParse = (inputText ?? rawText).trim();
    if (textToParse.length < 6) {
      setError('Paste a Facebook Marketplace post, broker message, or listing link first.');
      return;
    }
    setError(null);
    setParsing(true);

    try {
      const resp = await fetch('/api/listings/parse-paste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: textToParse, targetCbdId }),
      });

      if (resp.ok) {
        const data = await resp.json();
        const p = data.parsed;
        setBuildingName(p.buildingName || '');
        setBarangay(p.barangay || '');
        setCity(p.city || 'Metro Manila');
        if (p.monthlyRentPhp) setMonthlyRentPhp(p.monthlyRentPhp);
        if (p.floorAreaSqm) setFloorAreaSqm(p.floorAreaSqm);
        setUnitType(p.unitType || 'unknown');
        setSourcePortal(p.sourcePortal || 'facebook_paste');
        setSourceUrl(p.sourceUrl || '');
        setPiiRemovedCount(p.piiRemovedCount || 0);
        if (data.barangayMedian) setMedianInfo(data.barangayMedian);
        setParsedOnce(true);
      } else {
        throw new Error('fallback');
      }
    } catch {
      // Offline / network fallback uses the exact same deterministic parser locally
      const p = parsePastedListingDeterministically(textToParse);
      setBuildingName(p.buildingName || '');
      setBarangay(p.barangay || '');
      setCity(p.city || 'Metro Manila');
      if (p.monthlyRentPhp) setMonthlyRentPhp(p.monthlyRentPhp);
      if (p.floorAreaSqm) setFloorAreaSqm(p.floorAreaSqm);
      setUnitType(p.unitType || 'unknown');
      setSourcePortal(p.sourcePortal || 'facebook_paste');
      setSourceUrl(p.sourceUrl || '');
      setPiiRemovedCount(p.piiRemovedCount || 0);
      setMedianInfo(buildBaselineMedianInfo(p.barangay || p.city, targetCbdId));
      setParsedOnce(true);
    } finally {
      setParsing(false);
    }
  };

  const s1Preview = useMemo(
    () => computeS1Preview(monthlyRentPhp, floorAreaSqm, medianInfo.medianPhpPerSqm),
    [monthlyRentPhp, floorAreaSqm, medianInfo.medianPhpPerSqm]
  );

  const handleLaunchScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buildingName.trim()) {
      setError('Enter the building or condo name so Google Maps can locate it.');
      return;
    }
    if (!monthlyRentPhp || monthlyRentPhp < 1000) {
      setError('Enter a valid monthly rent in ₱.');
      return;
    }
    if (!floorAreaSqm || floorAreaSqm < 6) {
      setError('Enter the unit floor area in sqm.');
      return;
    }
    setError(null);

    let finalMedian = medianInfo;
    try {
      const obsResp = await fetch('/api/listings/record-observation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buildingName: buildingName.trim(),
          barangay: barangay.trim() || city,
          unitType,
          monthlyRentPhp,
          floorAreaSqm,
          targetCbdId,
        }),
      });
      if (obsResp.ok) {
        const obsData = await obsResp.json();
        if (obsData.barangayMedian) finalMedian = obsData.barangayMedian;
      }
    } catch {
      // Non-blocking — proceed with scoring even if observation logging fails
    }

    const trimmedSourceUrl = sourceUrl.trim();
    if (trimmedSourceUrl && !isSafeHttpUrl(trimmedSourceUrl)) {
      setError('Original listing link must start with https:// or http://.');
      return;
    }

    await onSubmitForScoring({
      buildingName: buildingName.trim(),
      barangay: barangay.trim() || city,
      city: city.trim() || 'Metro Manila',
      monthlyRentPhp,
      floorAreaSqm,
      unitType,
      targetCbdId,
      sourcePortal,
      sourceListingUrl: isSafeHttpUrl(trimmedSourceUrl) ? trimmedSourceUrl : null,
      areaMedianPhpPerSqm: finalMedian.medianPhpPerSqm,
      medianSampleSize: finalMedian.sampleSize,
      medianConfidence: finalMedian.confidence,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paste-listing-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h2 id="paste-listing-title" className="text-base sm:text-lg font-bold text-slate-900">
              Paste Facebook Marketplace or External Listing
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Copy any Facebook Marketplace post, Viber broker message, or ad snippet to extract rent &amp; sqm automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close paste importer"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto scrollbar-subtle px-5 py-4 space-y-4 flex-1 min-h-0">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="paste-raw-textarea" className="text-xs font-semibold text-slate-700">
                Raw Listing Post or URL
              </label>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_FB_POST);
                  void handleParse(SAMPLE_FB_POST);
                }}
                className="min-h-[44px] -my-2 px-1 inline-flex items-center text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                Try sample Facebook post
              </button>
            </div>
            <textarea
              id="paste-raw-textarea"
              rows={4}
              maxLength={3000}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="e.g., FOR RENT: Avida Towers Turf BGC, 1BR 36sqm, 32k/mo inclusive of dues..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0F766E] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>
                  Personal phone numbers &amp; emails are stripped automatically.
                  {piiRemovedCount > 0 ? ` Removed ${piiRemovedCount} contact item(s).` : ''}
                </span>
              </div>
              <button
                type="button"
                disabled={parsing || rawText.trim().length < 6}
                onClick={() => void handleParse()}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {parsing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Extract Details</span>
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Editable Extracted Fields (always visible once parsed, or user can fill directly) */}
          <form
            id="paste-listing-form"
            onSubmit={(e) => void handleLaunchScore(e)}
            className="space-y-3 pt-2 border-t border-slate-100"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                {parsedOnce ? 'Verify Extracted Details' : 'Or Enter Unit Details Directly'}
              </span>
              <span className="text-[11px] text-slate-500">
                Source: {PORTAL_LABELS[sourcePortal]}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Building / Condo Name *</span>
                <input
                  type="text"
                  required
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  placeholder="e.g., Sheridan Towers North"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Barangay / District</span>
                <input
                  type="text"
                  value={barangay}
                  onChange={(e) => setBarangay(e.target.value)}
                  placeholder="e.g., Greenfield, Mandaluyong"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Rent (₱/mo) *
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={500}
                  required
                  value={monthlyRentPhp}
                  onChange={(e) => {
                    const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    if (e.target.value !== String(next)) e.target.value = String(next);
                    setMonthlyRentPhp(next);
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Area (sqm) *
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  required
                  value={floorAreaSqm}
                  onChange={(e) => {
                    const next = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    if (e.target.value !== String(next)) e.target.value = String(next);
                    setFloorAreaSqm(next);
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:border-[#0F766E] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  Unit Type
                </span>
                <select
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value as UnitType)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="studio">Studio</option>
                  <option value="1br">1BR</option>
                  <option value="2br">2BR</option>
                  <option value="3br_plus">3BR+</option>
                  <option value="house">House</option>
                  <option value="unknown">Other</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-500">Original Listing Link (Optional)</span>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://www.facebook.com/marketplace/item/..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none"
              />
            </label>
          </form>
        </div>

        {/* Sticky Footer: Live Value Check + Always-Reachable Primary CTA */}
        <div className="border-t border-slate-100 bg-white px-5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 space-y-2.5 shrink-0">
          {s1Preview && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-slate-500">Instant Value Check: </span>
                <strong className="font-mono tabular-nums text-slate-900">
                  ₱{s1Preview.pricePerSqm.toLocaleString()}/sqm
                </strong>
                {barangay.trim().length > 0 || parsedOnce ? (
                  <span className="text-slate-500">
                    {' '}vs ₱{s1Preview.areaMedian.toLocaleString()}/sqm median
                  </span>
                ) : (
                  <span className="text-slate-500"> · Enter area for local median</span>
                )}
              </div>
              {(barangay.trim().length > 0 || parsedOnce) && (
                <span
                  className={`font-semibold ${
                    s1Preview.estimatedS1Score >= 80
                      ? 'text-emerald-700'
                      : s1Preview.estimatedS1Score >= 65
                        ? 'text-[#0F766E]'
                        : s1Preview.estimatedS1Score >= 50
                          ? 'text-amber-700'
                          : 'text-rose-700'
                  }`}
                >
                  {s1Preview.verdict} (Est. S1: {s1Preview.estimatedS1Score})
                </span>
              )}
            </div>
          )}

          <button
            type="submit"
            form="paste-listing-form"
            disabled={resolving || !buildingName.trim()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {resolving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Locating Building &amp; Scoring...</span>
              </>
            ) : (
              <>
                <span>Locate &amp; Score Livability</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
