import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  LogOut,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  TRUST_DATA_SOURCES,
  TRUST_DISCLAIMER_TEXT,
  TRUST_PILLAR_SUMMARIES,
  TRUST_PRIVACY_HIGHLIGHTS,
  TRUST_SCORE_TIERS,
  type TrustSheetSection,
} from '../lib/trustManifest';
import { isSafeHttpUrl } from '../lib/listings';
import { getTierColorClasses } from './ScoreGauge';

interface TrustMethodologySheetProps {
  initialSection: TrustSheetSection;
  signedInEmail: string | null;
  savedCount: number;
  onClearLocalData: () => void;
  onDeleteAllCloudData: () => Promise<{ deletedEvaluations: number; deletedPreferences: boolean }>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

const SECTION_TABS: Array<{ id: TrustSheetSection; label: string }> = [
  { id: 'methodology', label: 'Methodology' },
  { id: 'sources', label: 'Data Sources' },
  { id: 'privacy', label: 'Privacy & Data' },
];

export const TrustMethodologySheet: React.FC<TrustMethodologySheetProps> = ({
  initialSection,
  signedInEmail,
  savedCount,
  onClearLocalData,
  onDeleteAllCloudData,
  onSignOut,
  onClose,
}) => {
  const [section, setSection] = useState<TrustSheetSection>(initialSection);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollPositionsRef = useRef<Record<TrustSheetSection, number>>({
    methodology: 0,
    sources: 0,
    privacy: 0,
  });
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [localClearedDone, setLocalClearedDone] = useState(false);
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [deletingCloud, setDeletingCloud] = useState(false);
  const [cloudDeleteError, setCloudDeleteError] = useState<string | null>(null);
  const [cloudDeleteSummary, setCloudDeleteSummary] = useState<{
    deletedEvaluations: number;
    deletedPreferences: boolean;
  } | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = scrollPositionsRef.current[section] ?? 0;
    }
  }, [section]);

  const handleSelectSection = (nextSection: TrustSheetSection) => {
    if (nextSection === section) return;
    if (scrollContainerRef.current) {
      scrollPositionsRef.current[section] = scrollContainerRef.current.scrollTop;
    }
    setSection(nextSection);
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingCloud) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, deletingCloud]);

  const handleConfirmClearLocal = () => {
    onClearLocalData();
    setConfirmClearLocal(false);
    setLocalClearedDone(true);
  };

  const handleConfirmDeleteCloud = async () => {
    if (deletingCloud) return;
    setDeletingCloud(true);
    setCloudDeleteError(null);
    try {
      const result = await onDeleteAllCloudData();
      setCloudDeleteSummary(result);
      setConfirmDeleteCloud(false);
    } catch {
      setCloudDeleteError(
        'Could not delete cloud records right now. Check your connection and try again.'
      );
    } finally {
      setDeletingCloud(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={() => {
        if (!deletingCloud) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trust-sheet-title"
        className="w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="pt-3 pb-3 px-5 border-b border-slate-100 shrink-0 space-y-3">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h2 id="trust-sheet-title" className="text-base sm:text-lg font-bold text-slate-900">
                About, Methodology &amp; Privacy
              </h2>
              <p className="text-xs text-slate-500">
                How Metro Manila rental scores are calculated, attributed, and kept private.
              </p>
            </div>
            <button
              type="button"
              disabled={deletingCloud}
              onClick={onClose}
              aria-label="Close about and privacy sheet"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* 3-Tab Switcher (Unified Maps Chip Standard) */}
          <div role="tablist" aria-label="Information sections" className="grid grid-cols-3 gap-1.5">
            {SECTION_TABS.map((tab) => {
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectSection(tab.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content (each tab maintains its own scroll position) */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => {
            scrollPositionsRef.current[section] = e.currentTarget.scrollTop;
          }}
          className="p-5 space-y-5 overflow-y-auto scrollbar-subtle flex-1"
        >
          {section === 'methodology' && (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">How the 0–100 Score Works</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Every rental is scored from 0 to 100 across six weighted pillars tailored to your
                  chosen lifestyle persona (Balanced, WFH, Commuter, Budget, or Custom). If a pillar
                  is unavailable or excluded, the remaining pillars automatically re-weight to 100%
                  so units are never penalized for missing data. Any ocular override you record during
                  a viewing immediately overrides automated estimates and is marked as Field-verified.
                </p>
              </section>

              <section className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Six Scoring Pillars</h3>
                  <span className="text-[11px] font-medium text-slate-500">
                    Balanced default weights
                  </span>
                </div>
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  {TRUST_PILLAR_SUMMARIES.map((pillar) => (
                    <div key={pillar.key} className="py-3 space-y-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="text-xs sm:text-sm font-semibold text-slate-900">
                          {pillar.key} · {pillar.title}
                        </div>
                        <span className="text-xs font-mono font-semibold tabular-nums text-[#0F766E] shrink-0">
                          {pillar.balancedWeightPct}%
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{pillar.summary}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">Score Tiers</h3>
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  {TRUST_SCORE_TIERS.map((item) => {
                    const colors = getTierColorClasses(item.tier);
                    return (
                      <div
                        key={item.tier}
                        className="py-2.5 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className={`text-xs font-bold ${colors.text}`}>{item.tier}</div>
                          <p className="text-xs text-slate-600 leading-relaxed">{item.meaning}</p>
                        </div>
                        <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 shrink-0">
                          {item.range}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
                <h3 className="text-xs font-bold text-slate-900">
                  Estimated (4/6) vs. Complete (6/6) Scorecards
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Cards in <strong>Discover</strong> compute instant 4/6 previews using zero-quota
                  local data (Value, Sakay.ph routes, PH hazards, and Fiber registry). Opening a unit
                  in <strong>Evaluate</strong> adds live Google Maps walkability anchors, rush-hour
                  Traffic Tax, and resident reviews for a complete 6/6 scorecard.
                </p>
              </section>
            </>
          )}

          {section === 'sources' && (
            <>
              <section className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <h3 className="text-xs sm:text-sm font-bold">Research Estimate Disclaimer</h3>
                </div>
                <p className="text-xs text-amber-950/85 leading-relaxed">{TRUST_DISCLAIMER_TEXT}</p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">Attributed Data Sources</h3>
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  {TRUST_DATA_SOURCES.map((source) => (
                    <div key={source.id} className="py-3 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-slate-900">
                            {source.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {source.category} · {source.cadence}
                          </div>
                        </div>
                        {isSafeHttpUrl(source.url) && (
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] inline-flex items-center gap-1 px-2 text-xs font-semibold text-[#0F766E] hover:underline shrink-0"
                          >
                            <span>Visit</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{source.usage}</p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {section === 'privacy' && (
            <>
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-bold">How Your Data Is Handled</h3>
                </div>
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  {TRUST_PRIVACY_HIGHLIGHTS.map((item) => (
                    <div key={item.title} className="py-3 space-y-1">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900">
                        {item.title}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Local Device Data Control */}
              <section className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Clear Local Browser Data
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Removes locally stored saved units ({savedCount} currently loaded), persona
                    preferences, and recent Discover session previews from this browser.
                    {signedInEmail
                      ? ' Your synced Google cloud backup will remain intact.'
                      : ''}
                  </p>
                </div>

                {localClearedDone && (
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Local browser data cleared.</span>
                  </div>
                )}

                {confirmClearLocal ? (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                    <p className="text-xs font-medium text-slate-800 leading-relaxed">
                      Clear all saved units and preferences stored in this browser?
                    </p>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClearLocal(false)}
                        className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmClearLocal}
                        className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        Confirm Clear Local
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalClearedDone(false);
                      setConfirmClearLocal(true);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>Clear Local Data</span>
                  </button>
                )}
              </section>

              {/* Cloud Data Control */}
              <section className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                    Delete All My Cloud Data
                  </h3>
                  {signedInEmail ? (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Signed in as <strong className="text-slate-800">{signedInEmail}</strong>.
                      Permanently deletes all synced evaluations and saved persona preferences from
                      Cloud Firestore and clears matching records on this device.
                    </p>
                  ) : (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      You are currently using Guest Mode. Sign in with Google via the top{' '}
                      <strong>Sync</strong> button if you want to manage or delete previously synced
                      cloud data.
                    </p>
                  )}
                </div>

                {cloudDeleteError && (
                  <p className="text-xs font-medium text-rose-700 leading-relaxed">
                    {cloudDeleteError}
                  </p>
                )}

                {cloudDeleteSummary && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2.5">
                    <div className="flex items-start gap-2 text-xs font-medium text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Deleted {cloudDeleteSummary.deletedEvaluations}{' '}
                        {cloudDeleteSummary.deletedEvaluations === 1 ? 'evaluation' : 'evaluations'}
                        {cloudDeleteSummary.deletedPreferences ? ' and saved preferences' : ''} from
                        your cloud account.
                      </span>
                    </div>
                    {signedInEmail && (
                      <button
                        type="button"
                        onClick={() => void onSignOut()}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 hover:bg-emerald-100/60 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign Out Now</span>
                      </button>
                    )}
                  </div>
                )}

                {signedInEmail &&
                  (confirmDeleteCloud ? (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2.5">
                      <p className="text-xs font-semibold text-rose-900 leading-relaxed">
                        Permanently delete all {savedCount} synced evaluations and preferences from
                        your cloud account? This cannot be undone.
                      </p>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={deletingCloud}
                          onClick={() => setConfirmDeleteCloud(false)}
                          className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-rose-100/70 disabled:opacity-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deletingCloud}
                          onClick={() => void handleConfirmDeleteCloud()}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                        >
                          {deletingCloud && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>
                            {deletingCloud ? 'Deleting...' : 'Permanently Delete Cloud Data'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCloudDeleteError(null);
                        setCloudDeleteSummary(null);
                        setConfirmDeleteCloud(true);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border border-rose-200 bg-rose-50/70 text-xs font-semibold text-rose-700 hover:bg-rose-100/70 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete All My Cloud Data</span>
                    </button>
                  ))}
              </section>
            </>
          )}
        </div>

        {/* Sticky Safe-Area Footer */}
        <div className="px-5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-white">
          <span className="text-[11px] text-slate-500">
            Metro Manila · 6-pillar scoring
          </span>
          <button
            type="button"
            disabled={deletingCloud}
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
