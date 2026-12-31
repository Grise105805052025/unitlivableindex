import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import {
  buildComparisonShareFilename,
  buildSingleUnitShareFilename,
  copyTextReliably,
  formatComparisonShareText,
  formatSingleUnitShareText,
  renderComparisonPng,
  renderSingleUnitPng,
  triggerBlobDownload,
  type RenderedPngResult,
  type ShareUnitEntry,
} from '../lib/shareScorecard';

interface ShareScorecardSheetProps {
  mode: 'single' | 'compare';
  entries: ShareUnitEntry[];
  personaLabel: string;
  onClose: () => void;
  onToast: (message: string) => void;
}

export const ShareScorecardSheet: React.FC<ShareScorecardSheetProps> = ({
  mode,
  entries,
  personaLabel,
  onClose,
  onToast,
}) => {
  const [activeFormat, setActiveFormat] = useState<'card' | 'text'>('card');
  const [includeNotes, setIncludeNotes] = useState(false);
  const [pngResult, setPngResult] = useState<RenderedPngResult | null>(null);
  const [renderingPng, setRenderingPng] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canNativeShareFile, setCanNativeShareFile] = useState(false);

  const hasAnyNotes = useMemo(
    () => entries.some((e) => Boolean(e.unit.notes && e.unit.notes.trim().length > 0)),
    [entries]
  );

  const formattedText = useMemo(() => {
    const opts = { personaLabel, includeNotes };
    if (mode === 'compare') {
      return formatComparisonShareText(entries, opts);
    }
    return entries[0] ? formatSingleUnitShareText(entries[0], opts) : '';
  }, [mode, entries, personaLabel, includeNotes]);

  const filename = useMemo(() => {
    if (mode === 'compare') {
      return buildComparisonShareFilename(entries.length);
    }
    return entries[0] ? buildSingleUnitShareFilename(entries[0].unit) : 'livable-index.png';
  }, [mode, entries]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (entries.length === 0) return;
    let cancelled = false;
    setRenderingPng(true);
    setRenderError(null);

    const opts = { personaLabel, includeNotes };
    const task =
      mode === 'compare'
        ? renderComparisonPng(entries, opts)
        : renderSingleUnitPng(entries[0], opts);

    task
      .then((res) => {
        if (cancelled) return;
        setPngResult(res);
        setRenderingPng(false);
        // Check if OS native share supports sharing PNG File objects
        try {
          if (typeof navigator.canShare === 'function') {
            const testFile = new File([res.blob], filename, { type: 'image/png' });
            setCanNativeShareFile(navigator.canShare({ files: [testFile] }));
          } else {
            setCanNativeShareFile(false);
          }
        } catch {
          setCanNativeShareFile(false);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setRenderingPng(false);
        setRenderError(err instanceof Error ? err.message : 'Could not render PNG card.');
      });

    return () => {
      cancelled = true;
    };
  }, [mode, entries, personaLabel, includeNotes, filename]);

  const handleCopyText = async () => {
    const ok = await copyTextReliably(formattedText);
    if (ok) {
      setCopied(true);
      onToast(mode === 'compare' ? 'Copied comparison summary' : 'Copied scorecard summary');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      onToast('Could not access clipboard — select and copy text manually');
    }
  };

  const handleDownloadPng = () => {
    if (!pngResult) return;
    triggerBlobDownload(pngResult.blob, filename);
    onToast(mode === 'compare' ? 'Downloaded comparison PNG' : 'Downloaded scorecard PNG');
  };

  const handleNativeShare = async () => {
    if (!pngResult || typeof navigator.share !== 'function') return;
    try {
      const file = new File([pngResult.blob], filename, { type: 'image/png' });
      const title =
        mode === 'compare'
          ? `UN?T Comparison (${entries.length} Units)`
          : `${entries[0]?.unit.buildingName || 'Rental'} — UN?T Score`;
      await navigator.share({
        title,
        text: formattedText,
        files: [file],
      });
    } catch (err) {
      // Silently ignore user-canceled OS share sheet
      if (err instanceof Error && err.name === 'AbortError') return;
      onToast('Native share unavailable — try Copy Text or Download PNG');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'compare' ? 'Share rental comparison' : 'Share rental scorecard'}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="px-5 pt-3 sm:pt-5 pb-3 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
              {mode === 'compare' ? 'Share Side-by-Side Comparison' : 'Share Scorecard Summary'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
              {mode === 'compare'
                ? `${entries.length} units · ${personaLabel}`
                : `${entries[0]?.unit.buildingName || 'Unit'} · ${personaLabel}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Format Segmented Control + Optional Notes Toggle */}
        <div className="px-5 pt-3.5 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setActiveFormat('card')}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeFormat === 'card'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Card Image (PNG)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFormat('text')}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeFormat === 'text'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chat Text</span>
            </button>
          </div>

          {hasAnyNotes && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none min-h-[44px]">
              <input
                type="checkbox"
                checked={includeNotes}
                onChange={(e) => setIncludeNotes(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-[#0F766E]"
              />
              <span>Include personal notes</span>
            </label>
          )}
        </div>

        {/* Scrollable Preview Area */}
        <div className="flex-1 overflow-y-auto scrollbar-subtle px-5 py-3 space-y-3">
          {activeFormat === 'card' ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-center min-h-[220px]">
              {renderingPng ? (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-600 py-10">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" aria-hidden="true" />
                  <span>Rendering crisp scorecard image...</span>
                </div>
              ) : renderError ? (
                <div className="text-xs text-red-700 py-8 text-center">{renderError}</div>
              ) : pngResult ? (
                <img
                  src={pngResult.dataUrl}
                  alt={
                    mode === 'compare'
                      ? 'Side-by-side rental comparison scorecard preview'
                      : `${entries[0]?.unit.buildingName || 'Rental'} scorecard preview`
                  }
                  className="w-full h-auto rounded-xl border border-slate-200/80"
                />
              ) : null}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap break-words leading-relaxed select-all">
                {formattedText}
              </pre>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Includes computed <span className="whitespace-nowrap">UN?T</span> scores and field overrides. Raw reviewer quotes and personal contact numbers are excluded.
          </p>
        </div>

        {/* Sticky Bottom CTA Bar */}
        <div className="px-5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-slate-100 bg-white flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>Copied Text</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-600" aria-hidden="true" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={renderingPng || !pngResult}
            onClick={handleDownloadPng}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download PNG</span>
          </button>

          {canNativeShareFile && (
            <button
              type="button"
              disabled={renderingPng || !pngResult}
              onClick={() => void handleNativeShare()}
              aria-label="Share via device share sheet"
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-xs sm:text-sm font-semibold text-[#0F766E] hover:bg-teal-100 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>Share</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
