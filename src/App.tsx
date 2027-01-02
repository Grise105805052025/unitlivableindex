import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Bus,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cloud,
  Columns2,
  Compass,
  Droplets,
  Dumbbell,
  ExternalLink,
  Flame,
  Hospital,
  Info,
  Loader2,
  LogIn,
  LogOut,
  Map as MapIcon,
  Pencil,
  Pill,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Signal,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Tag,
  TrainFront,
  Trash2,
  Wifi,
} from 'lucide-react';
import {
  computeLivableScorecard,
  getScoreTier,
  getTrafficTaxDotClass,
  normalizeWeights,
  PERSONA_PRESETS,
  PILLAR_PALETTE,
  type CbdId,
  type FieldOverrides,
  type PersonaId,
  type PillarKey,
  type PillarWeights,
  type RawEvaluationSignals,
  type RentalEvaluation,
} from './lib/scoring';
import {
  estimateAreaMedianRate,
  getCbdById,
  METRO_MANILA_BENCHMARKS,
  METRO_MANILA_CBDS,
} from './lib/benchmarks';
import {
  auth,
  deleteAllUserCloudData,
  deleteEvaluationFromCloud,
  loadSavedEvaluations,
  loadUserPreferences,
  saveEvaluationToCloud,
  saveUserPreferences,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PlaceSearchInput, type SelectedLocation } from './components/PlaceSearchInput';
import { getTierColorClasses, ScoreGauge } from './components/ScoreGauge';
import { PillarCoverageStrip } from './components/FlipScoreBadge';
import { PillarDetailSheet } from './components/PillarDetailSheet';
import { CustomWeightsSheet } from './components/CustomWeightsSheet';
import { MapExplorer } from './components/MapExplorer';
import { CompareView } from './components/CompareView';
import { DiscoverView, type CompleteEvaluationEntry } from './components/DiscoverView';
import { ShareScorecardSheet } from './components/ShareScorecardSheet';
import { TrustMethodologySheet } from './components/TrustMethodologySheet';
import type { TrustSheetSection } from './lib/trustManifest';
import type { ListingHandoffPayload } from './components/PasteListingSheet';
import {
  computeBuildingPreviewKey,
  isSafeHttpUrl,
  PORTAL_LABELS,
  type BuildingPreviewProfile,
  type ListingPortal,
} from './lib/listings';

type AppTab = 'discover' | 'evaluate' | 'map' | 'saved' | 'compare';

const TAB_BACK_LABELS: Record<AppTab, string> = {
  discover: 'Discover',
  evaluate: 'Evaluate',
  map: 'Map',
  saved: 'Saved',
  compare: 'Compare',
};

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
const LOCAL_SAVED_KEY = 'livable_index_saved_v1';
const LOCAL_PREFS_KEY = 'livable_index_prefs_v1';
const SESSION_COMPLETE_EVALS_KEY = 'livable_session_complete_evals_v1';
const SESSION_COMPLETE_TTL_MS = 15 * 60 * 1000;
const SESSION_COMPLETE_MAX_ENTRIES = 25;

interface StoredSessionCompleteEntry {
  entry: CompleteEvaluationEntry;
  storedAt: number;
}

function readLocalSaved(): RentalEvaluation[] {
  try {
    const raw = localStorage.getItem(LOCAL_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalSaved(items: RentalEvaluation[]): void {
  try {
    localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function readSessionCompleteEvals(): CompleteEvaluationEntry[] {
  try {
    const raw = sessionStorage.getItem(SESSION_COMPLETE_EVALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const fresh = parsed.filter(
      (item): item is StoredSessionCompleteEntry =>
        Boolean(item) &&
        typeof item.storedAt === 'number' &&
        now - item.storedAt < SESSION_COMPLETE_TTL_MS &&
        Boolean(item.entry?.buildingKey) &&
        Boolean(item.entry?.evaluation)
    );
    if (fresh.length !== parsed.length) {
      sessionStorage.setItem(SESSION_COMPLETE_EVALS_KEY, JSON.stringify(fresh));
    }
    return fresh.slice(0, SESSION_COMPLETE_MAX_ENTRIES).map((item) => item.entry);
  } catch {
    return [];
  }
}

function writeSessionCompleteEvals(entries: CompleteEvaluationEntry[]): void {
  try {
    const now = Date.now();
    const wrapped: StoredSessionCompleteEntry[] = entries
      .slice(0, SESSION_COMPLETE_MAX_ENTRIES)
      .map((entry) => ({ entry, storedAt: now }));
    sessionStorage.setItem(SESSION_COMPLETE_EVALS_KEY, JSON.stringify(wrapped));
  } catch {
    // Ignore sessionStorage quota errors
  }
}

function formatFloodLabel(tier: string): string {
  switch (tier) {
    case 'low':
      return 'Low Flood';
    case 'medium':
      return 'Moderate Flood';
    case 'high':
      return 'High Flood';
    default:
      return 'Flood Unchecked';
  }
}

function formatFaultLabel(tier: string): string {
  switch (tier) {
    case 'gt_1km':
      return '>1 km Fault';
    case '200m_to_1km':
      return '200m–1 km Fault';
    case 'lt_200m':
      return '<200m Fault';
    default:
      return 'Fault Unchecked';
  }
}

function getFloodDotClass(tier: string): string {
  switch (tier) {
    case 'low':
      return 'bg-emerald-500';
    case 'medium':
      return 'bg-amber-500';
    case 'high':
      return 'bg-red-500';
    default:
      return 'bg-slate-300';
  }
}

function getFaultDotClass(tier: string): string {
  switch (tier) {
    case 'gt_1km':
      return 'bg-emerald-500';
    case '200m_to_1km':
      return 'bg-amber-500';
    case 'lt_200m':
      return 'bg-red-500';
    default:
      return 'bg-slate-300';
  }
}

function formatFireLabel(tier: string): string {
  switch (tier) {
    case 'low':
      return 'Low Fire Risk';
    case 'moderate':
      return 'Moderate Fire Risk';
    case 'high':
      return 'High Fire Risk';
    default:
      return 'Fire Unchecked';
  }
}

function getFireDotClass(tier: string): string {
  switch (tier) {
    case 'low':
      return 'bg-emerald-500';
    case 'moderate':
      return 'bg-amber-500';
    case 'high':
      return 'bg-red-500';
    default:
      return 'bg-slate-300';
  }
}


export default function App() {
  const [tabHistory, setTabHistory] = useState<AppTab[]>(['discover']);
  const tabHistoryRef = useRef<AppTab[]>(tabHistory);
  tabHistoryRef.current = tabHistory;
  const activeTab: AppTab = tabHistory[tabHistory.length - 1] || 'discover';
  const [visitedTabs, setVisitedTabs] = useState<Record<AppTab, boolean>>({
    discover: true,
    evaluate: false,
    map: false,
    saved: false,
    compare: false,
  });
  const tabScrollRef = useRef<Partial<Record<AppTab, number>>>({});
  const pendingScrollYRef = useRef<number | null>(null);
  const [navTransition, setNavTransition] = useState<{
    kind: 'none' | 'push' | 'pop' | 'tab';
    seq: number;
  }>({ kind: 'none', seq: 0 });
  const previousTab: AppTab | null =
    tabHistory.length > 1
      ? tabHistory[tabHistory.length - 2]
      : activeTab === 'compare'
      ? 'saved'
      : null;
  const lastBackLabelRef = useRef<string>('Back');
  if (previousTab) {
    lastBackLabelRef.current = TAB_BACK_LABELS[previousTab];
  }
  const showMobileBack = previousTab !== null;
  const activePageMotionClass =
    navTransition.kind === 'push'
      ? 'animate-page-push'
      : navTransition.kind === 'pop'
      ? 'animate-page-pop'
      : navTransition.kind === 'tab'
      ? 'animate-tab-enter'
      : '';
  const [quotaReached, setQuotaReached] = useState(false);
  const [resolvingListingId, setResolvingListingId] = useState<string | null>(null);

  // Auth & Firebase sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  // Persona & weights state
  const [activePersona, setActivePersona] = useState<PersonaId>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_PREFS_KEY) || '{}');
      return (saved.activePersona as PersonaId) || 'balanced';
    } catch {
      return 'balanced';
    }
  });
  const [customWeights, setCustomWeights] = useState<PillarWeights>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_PREFS_KEY) || '{}');
      return saved.customWeights
        ? normalizeWeights(saved.customWeights as Partial<PillarWeights>)
        : PERSONA_PRESETS.balanced.weights;
    } catch {
      return PERSONA_PRESETS.balanced.weights;
    }
  });
  const [showCustomWeights, setShowCustomWeights] = useState(false);

  // Active rental evaluation (starts unselected so Quick-Start Benchmarks are opt-in) & saved list
  const [activeEval, setActiveEval] = useState<RentalEvaluation | null>(null);
  const [draftRentPhp, setDraftRentPhp] = useState<number>(22000);
  const [draftFloorAreaSqm, setDraftFloorAreaSqm] = useState<number>(28);
  const [draftAreaMedian, setDraftAreaMedian] = useState<number>(820);
  const [draftTargetCbdId, setDraftTargetCbdId] = useState<CbdId>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_PREFS_KEY) || '{}');
      return (saved.defaultCbdId as CbdId) || 'bgc';
    } catch {
      return 'bgc';
    }
  });
  const [savedUnits, setSavedUnits] = useState<RentalEvaluation[]>(() => readLocalSaved());
  // Session-scoped (15-min TTL sessionStorage) Complete 6/6 evaluations & refreshed non-Google previews for Discover sync
  const [sessionCompleteEvals, setSessionCompleteEvals] = useState<CompleteEvaluationEntry[]>(() =>
    readSessionCompleteEvals()
  );
  const [refreshedPreviews, setRefreshedPreviews] = useState<
    Record<string, BuildingPreviewProfile>
  >({});
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Evaluation progress & feedback state
  const [evalStage, setEvalStage] = useState<string | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [intelWarning, setIntelWarning] = useState<{ message: string; code?: string } | null>(null);
  const [mapsFallbackInfo, setMapsFallbackInfo] = useState<{
    reason: 'maps_quota_exceeded' | 'maps_unavailable';
    buildingName: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [detailPillar, setDetailPillar] = useState<PillarKey | null>(null);
  const [shareMode, setShareMode] = useState<'single' | 'compare' | null>(null);
  const [trustSheetTab, setTrustSheetTab] = useState<TrustSheetSection | null>(null);
  const [showEvalInputs, setShowEvalInputs] = useState(true);
  const [expandedSavedNotes, setExpandedSavedNotes] = useState<Record<string, boolean>>({});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  const overlayStateRef = useRef({
    hasTrust: false,
    hasShare: false,
    hasDetail: false,
    hasWeights: false,
  });
  overlayStateRef.current = {
    hasTrust: trustSheetTab !== null,
    hasShare: shareMode !== null,
    hasDetail: detailPillar !== null,
    hasWeights: showCustomWeights,
  };

  // Lazily mark visited tabs as mounted so their local UI state stays preserved across tab switches
  useEffect(() => {
    setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  // Clear page transition animation class once settled so no lingering transform affects sticky/fixed layouts
  useEffect(() => {
    if (navTransition.kind === 'none') return;
    const timer = window.setTimeout(() => {
      setNavTransition((curr) =>
        curr.seq === navTransition.seq ? { ...curr, kind: 'none' } : curr
      );
    }, 320);
    return () => window.clearTimeout(timer);
  }, [navTransition]);

  // Restore scroll synchronously before the first animated frame paints
  useLayoutEffect(() => {
    if (pendingScrollYRef.current !== null) {
      const targetY = pendingScrollYRef.current;
      pendingScrollYRef.current = null;
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  }, [activeTab, navTransition.seq]);

  const queueScrollForTab = useCallback((targetTab: AppTab, forceTop = false) => {
    pendingScrollYRef.current = forceTop ? 0 : tabScrollRef.current[targetTab] ?? 0;
  }, []);

  const navigateToTab = useCallback(
    (nextTab: AppTab, options?: { reset?: boolean; scrollTop?: boolean }) => {
      // Auto-dismiss any open overlays so modals never bleed across tabs
      setDetailPillar(null);
      setShowCustomWeights(false);
      setShareMode(null);
      setTrustSheetTab(null);

      const prev = tabHistoryRef.current;
      const current = prev[prev.length - 1];
      tabScrollRef.current[current] = window.scrollY;

      if (options?.reset) {
        const nextStack: AppTab[] = nextTab === 'compare' ? ['saved', 'compare'] : [nextTab];
        try {
          window.history.replaceState({ livableTab: nextTab }, '');
        } catch {
          // Ignore sandboxed history errors
        }
        tabHistoryRef.current = nextStack;
        setTabHistory(nextStack);
        if (current !== nextTab) {
          const kind: 'pop' | 'tab' = prev.length > 1 && prev[0] === nextTab ? 'pop' : 'tab';
          queueScrollForTab(nextTab, Boolean(options?.scrollTop));
          setNavTransition((curr) => ({ kind, seq: curr.seq + 1 }));
        } else if (options?.scrollTop) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      if (current === nextTab) {
        if (options?.scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const nextStack = [...prev.slice(-19), nextTab];
      try {
        window.history.pushState({ livableTab: nextTab }, '');
      } catch {
        // Ignore sandboxed history errors
      }
      queueScrollForTab(nextTab, Boolean(options?.scrollTop));
      tabHistoryRef.current = nextStack;
      setTabHistory(nextStack);
      setNavTransition((curr) => ({ kind: 'push', seq: curr.seq + 1 }));
    },
    [queueScrollForTab]
  );

  const handleMobileBack = useCallback(() => {
    setDetailPillar(null);
    setShowCustomWeights(false);
    setShareMode(null);
    setTrustSheetTab(null);

    const prev = tabHistoryRef.current;
    const current = prev[prev.length - 1];
    tabScrollRef.current[current] = window.scrollY;
    const nextStack: AppTab[] =
      prev.length > 1 ? prev.slice(0, -1) : prev[0] === 'compare' ? ['saved'] : ['discover'];
    const targetTab = nextStack[nextStack.length - 1];
    tabHistoryRef.current = nextStack;
    setTabHistory(nextStack);
    if (targetTab !== current) {
      queueScrollForTab(targetTab, false);
      setNavTransition((curr) => ({ kind: 'pop', seq: curr.seq + 1 }));
    }
  }, [queueScrollForTab]);

  // Push a lightweight history entry whenever a modal/bottom sheet opens so hardware/swipe Back dismisses it first
  const hadAnyOverlayRef = useRef(false);
  useEffect(() => {
    const anyOpen =
      trustSheetTab !== null || shareMode !== null || detailPillar !== null || showCustomWeights;
    if (anyOpen && !hadAnyOverlayRef.current) {
      try {
        window.history.pushState({ livableSheet: true, livableTab: activeTab }, '');
      } catch {
        // Ignore sandboxed history errors
      }
    }
    hadAnyOverlayRef.current = anyOpen;
  }, [trustSheetTab, shareMode, detailPillar, showCustomWeights, activeTab]);

  // Seed initial history entry & support Android/iOS hardware/swipe Back button
  useEffect(() => {
    try {
      window.history.replaceState({ livableTab: 'discover' }, '');
    } catch {
      // Ignore sandboxed history errors
    }
    const onPopState = () => {
      const overlays = overlayStateRef.current;
      if (overlays.hasTrust) {
        setTrustSheetTab(null);
        return;
      }
      if (overlays.hasShare) {
        setShareMode(null);
        return;
      }
      if (overlays.hasDetail) {
        setDetailPillar(null);
        return;
      }
      if (overlays.hasWeights) {
        setShowCustomWeights(false);
        return;
      }
      const prev = tabHistoryRef.current;
      const current = prev[prev.length - 1];
      tabScrollRef.current[current] = window.scrollY;
      const nextStack: AppTab[] =
        prev.length > 1
          ? prev.slice(0, -1)
          : prev[0] === 'compare'
          ? ['saved']
          : prev[0] !== 'discover'
          ? ['discover']
          : prev;
      const targetTab = nextStack[nextStack.length - 1];
      tabHistoryRef.current = nextStack;
      setTabHistory(nextStack);
      if (targetTab !== current) {
        queueScrollForTab(targetTab, false);
        setNavTransition((curr) => ({ kind: 'pop', seq: curr.seq + 1 }));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [queueScrollForTab]);

  // Listen to global Tier 1 / Tier 2 Google Maps quota events
  useEffect(() => {
    const handler = () => setQuotaReached(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Subscribe to Firebase Auth & hydrate cloud data once authenticated
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    setSyncingCloud(true);
    Promise.all([loadSavedEvaluations(user.uid), loadUserPreferences(user.uid)])
      .then(([cloudUnits, prefs]) => {
        if (!active) return;
        if (cloudUnits.length > 0) {
          setSavedUnits((prev) => {
            const byId: Record<string, RentalEvaluation> = {};
            for (const item of prev) byId[item.id] = item;
            for (const item of cloudUnits) byId[item.id] = item;
            const merged = Object.values(byId).sort((a, b) =>
              (b.updatedAt || '').localeCompare(a.updatedAt || '')
            );
            writeLocalSaved(merged);
            return merged;
          });
        }
        if (prefs) {
          setActivePersona(prefs.activePersona);
          setCustomWeights(prefs.customWeights);
        }
      })
      .catch((err) => {
        console.error('Failed to sync cloud evaluations:', err);
      })
      .finally(() => {
        if (active) setSyncingCloud(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Persist local preferences
  const persistPreferences = useCallback(
    (persona: PersonaId, weights: PillarWeights, cbdId: CbdId) => {
      try {
        localStorage.setItem(
          LOCAL_PREFS_KEY,
          JSON.stringify({ activePersona: persona, customWeights: weights, defaultCbdId: cbdId })
        );
      } catch {
        // Ignore storage error
      }
      if (user) {
        void saveUserPreferences(user.uid, {
          activePersona: persona,
          customWeights: weights,
          defaultCbdId: cbdId,
        }).catch((err) => console.error('Cloud preference save failed:', err));
      }
    },
    [user]
  );

  const activeWeights: PillarWeights =
    activePersona === 'custom'
      ? customWeights
      : PERSONA_PRESETS[activePersona].weights;

  const activePersonaLabel =
    activePersona === 'custom' ? 'Custom Weights' : PERSONA_PRESETS[activePersona].label;

  const scorecard = useMemo(
    () => (activeEval ? computeLivableScorecard(activeEval, activeWeights) : null),
    [activeEval, activeWeights]
  );

  const effectiveRentPhp = activeEval?.monthlyRentPhp ?? draftRentPhp;
  const effectiveFloorAreaSqm = activeEval?.floorAreaSqm ?? draftFloorAreaSqm;
  const effectiveAreaMedian = activeEval?.areaMedianPricePerSqm ?? draftAreaMedian;
  const effectiveTargetCbdId = activeEval?.targetCbdId ?? draftTargetCbdId;

  // Pool of Complete 6/6 evaluations (in-session audits + Saved shortlist) for Discover Complete-first display
  const completeEvaluationsForDiscover = useMemo<CompleteEvaluationEntry[]>(() => {
    const entries: CompleteEvaluationEntry[] = [...sessionCompleteEvals];
    for (const unit of savedUnits) {
      if (unit.isBenchmark) continue;
      entries.push({
        buildingKey: computeBuildingPreviewKey(
          unit.buildingName,
          `${unit.barangay || ''} ${unit.address || ''}`.trim()
        ),
        evaluation: unit,
      });
    }
    return entries;
  }, [sessionCompleteEvals, savedUnits]);

  const syncEvaluationToDiscoverAndCache = useCallback(
    (
      completedEval: RentalEvaluation,
      context?: { listingId?: string; originBuildingName?: string; originArea?: string }
    ) => {
      if (completedEval.isBenchmark) return;
      const primaryKey = computeBuildingPreviewKey(
        completedEval.buildingName,
        `${completedEval.barangay || ''} ${completedEval.address || ''}`.trim()
      );
      const originKey =
        context?.originBuildingName
          ? computeBuildingPreviewKey(
              context.originBuildingName,
              context.originArea || `${completedEval.barangay || ''} ${completedEval.address || ''}`.trim()
            )
          : null;

      // 1. Update 15-min session-scoped Complete 6/6 entries for instant Discover promotion across reloads
      setSessionCompleteEvals((prev) => {
        const nextEntries: CompleteEvaluationEntry[] = [
          {
            listingId: context?.listingId,
            buildingKey: primaryKey,
            evaluation: completedEval,
          },
        ];
        if (originKey && originKey !== primaryKey) {
          nextEntries.push({
            listingId: context?.listingId,
            buildingKey: originKey,
            evaluation: completedEval,
          });
        }
        const filtered = prev.filter(
          (item) =>
            !(context?.listingId && item.listingId === context.listingId) &&
            item.buildingKey !== primaryKey &&
            (!originKey || item.buildingKey !== originKey)
        );
        const next = [...nextEntries, ...filtered].slice(0, SESSION_COMPLETE_MAX_ENTRIES);
        writeSessionCompleteEvals(next);
        return next;
      });

      // 2. Write back ONLY non-Google signals to the server's 30-day buildingPreviewCache
      const sig = completedEval.rawSignals;
      const syncTargets: Array<{ buildingName: string; barangay: string; city?: string }> = [
        {
          buildingName: completedEval.buildingName,
          barangay: completedEval.barangay,
          city: completedEval.barangay,
        },
      ];
      if (context?.originBuildingName && originKey && originKey !== primaryKey) {
        syncTargets.push({
          buildingName: context.originBuildingName,
          barangay: context.originArea || completedEval.barangay,
          city: context.originArea || completedEval.barangay,
        });
      }

      for (const target of syncTargets) {
        fetch('/api/listings/sync-preview-cache', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingName: target.buildingName,
            barangay: target.barangay,
            city: target.city,
            sakayRoutesWithinWalk: sig.sakayRoutesWithinWalk ?? null,
            sakayRoutesInBarangay: sig.sakayRoutesInBarangay ?? null,
            sakayModesWithinWalk: sig.sakayModesWithinWalk ?? null,
            floodRiskTier: sig.floodRiskTier,
            faultProximityTier: sig.faultProximityTier,
            faultDistanceMeters: sig.faultDistanceMeters ?? null,
            fireRiskTier: sig.fireRiskTier ?? 'unknown',
            utilityOutageClusters: sig.utilityOutageClusters,
            siteElevationMeters: sig.siteElevationMeters ?? null,
            basinDipMeters: sig.basinDipMeters ?? null,
            fiberProviders: sig.fiberProviders,
            fiberChecked: sig.fiberChecked,
            indoorSignalTier: sig.indoorSignalTier ?? 'unknown',
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { ok?: boolean; previewProfile?: BuildingPreviewProfile } | null) => {
            if (data?.ok && data.previewProfile) {
              const profile = data.previewProfile;
              setRefreshedPreviews((prev) => ({ ...prev, [profile.buildingKey]: profile }));
            }
          })
          .catch(() => {
            // Non-blocking background cache write-back
          });
      }
    },
    []
  );

  const runHazardIntelligence = useCallback(
    async (
      targetEval: RentalEvaluation,
      options?: {
        forceRefresh?: boolean;
        deepVerify?: boolean;
        discoverContext?: { listingId?: string; originBuildingName?: string; originArea?: string };
      }
    ): Promise<{
      ok: boolean;
      mode?: 'direct_ph' | 'deep_spatial_verified' | 'deep_web_verified';
    }> => {
      const forceRefresh = Boolean(options?.forceRefresh);
      const deepVerify = Boolean(options?.deepVerify);
      setIntelWarning(null);
      setEvalStage(
        deepVerify
          ? 'Running Deep Verify across terrain elevation, OpenStreetMap, PH records & live web...'
          : 'Checking West Valley Fault, UP NOAH flood index, PH News fire alerts & fiber registry...'
      );
      try {
        const intelResp = await fetch('/api/intelligence/hazards-and-sentiment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingName: targetEval.buildingName,
            address: targetEval.address,
            barangay: targetEval.barangay,
            lat: targetEval.lat,
            lng: targetEval.lng,
            sampleReviews: targetEval.rawSignals.sampleReviews || [],
            forceRefresh,
            deepVerify,
          }),
        });

        const intelJson = await intelResp.json().catch(() => ({}));
        if (!intelResp.ok) {
          setIntelWarning({
            code: intelJson?.code,
            message:
              intelJson?.error ||
              'Hazard check could not complete right now. You can retry or enter field notes manually in Pillar S3 & S6.',
          });
          setEvalStage(null);
          return { ok: false };
        }

        if (intelJson?.warning) {
          setIntelWarning({
            code: intelJson?.code,
            message: intelJson.warning,
          });
        }

        const mergedRawSignals: RawEvaluationSignals = {
          ...targetEval.rawSignals,
          floodRiskTier: intelJson.floodRiskTier ?? targetEval.rawSignals.floodRiskTier,
          floodSummary: intelJson.floodSummary ?? targetEval.rawSignals.floodSummary,
          faultProximityTier:
            intelJson.faultProximityTier ?? targetEval.rawSignals.faultProximityTier,
          faultDistanceMeters:
            intelJson.faultDistanceMeters !== undefined
              ? intelJson.faultDistanceMeters
              : targetEval.rawSignals.faultDistanceMeters,
          faultSummary: intelJson.faultSummary ?? targetEval.rawSignals.faultSummary,
          fireRiskTier: intelJson.fireRiskTier ?? targetEval.rawSignals.fireRiskTier,
          fireSummary: intelJson.fireSummary ?? targetEval.rawSignals.fireSummary,
          fireIncidentCount36m:
            intelJson.fireIncidentCount36m ?? targetEval.rawSignals.fireIncidentCount36m,
          utilityOutageClusters:
            intelJson.utilityOutageClusters ?? targetEval.rawSignals.utilityOutageClusters,
          utilitySummary: intelJson.utilitySummary ?? targetEval.rawSignals.utilitySummary,
          fiberProviders: intelJson.fiberProviders ?? targetEval.rawSignals.fiberProviders,
          fiberChecked: Boolean(intelJson.fiberChecked),
          fiberSourceNote: intelJson.fiberSourceNote ?? targetEval.rawSignals.fiberSourceNote,
          indoorSignalTier: intelJson.indoorSignalTier ?? targetEval.rawSignals.indoorSignalTier,
          chokepointSummary:
            intelJson.chokepointSummary ?? targetEval.rawSignals.chokepointSummary,
          constructionAdvisory:
            intelJson.constructionAdvisory ?? targetEval.rawSignals.constructionAdvisory,
          sentimentSummary: intelJson.sentimentSummary ?? targetEval.rawSignals.sentimentSummary,
          hazardCitations: intelJson.hazardCitations ?? targetEval.rawSignals.hazardCitations,
          hazardDataSource: intelJson.dataSourceMode ?? targetEval.rawSignals.hazardDataSource,
          siteElevationMeters:
            intelJson.siteElevationMeters !== undefined
              ? intelJson.siteElevationMeters
              : targetEval.rawSignals.siteElevationMeters,
          basinDipMeters:
            intelJson.basinDipMeters !== undefined
              ? intelJson.basinDipMeters
              : targetEval.rawSignals.basinDipMeters,
          nearestWaterway:
            intelJson.nearestWaterway !== undefined
              ? intelJson.nearestWaterway
              : targetEval.rawSignals.nearestWaterway,
          nearestFireStation:
            intelJson.nearestFireStation !== undefined
              ? intelJson.nearestFireStation
              : targetEval.rawSignals.nearestFireStation,
        };

        const mergedEval: RentalEvaluation = {
          ...targetEval,
          rawSignals: mergedRawSignals,
          updatedAt: new Date().toISOString(),
        };

        setActiveEval((curr) =>
          curr
            ? {
                ...curr,
                rawSignals: {
                  ...curr.rawSignals,
                  ...mergedRawSignals,
                },
              }
            : curr
        );

        syncEvaluationToDiscoverAndCache(mergedEval, options?.discoverContext);

        setEvalStage(null);
        return {
          ok: true,
          mode: intelJson.dataSourceMode,
        };
      } catch (err) {
        setEvalStage(null);
        setIntelWarning({
          message:
            err instanceof Error
              ? err.message
              : 'Network error while running hazard & ISP intelligence.',
        });
        return { ok: false };
      }
    },
    [syncEvaluationToDiscoverAndCache]
  );

  // Run full two-stage live evaluation (Google Maps Places/Routes + Gemini Search Grounding)
  const runLiveEvaluation = useCallback(
    async (
      loc: SelectedLocation,
      rentPhp: number,
      sqm: number,
      cbdId: CbdId,
      listingMeta?: {
        sourcePortal?: string | null;
        sourceListingUrl?: string | null;
        areaMedianOverride?: number;
        medianSampleSize?: number;
        medianConfidence?: 'verified' | 'preliminary' | 'baseline';
        discoverListingId?: string;
        originBuildingName?: string;
        originArea?: string;
      }
    ) => {
      setEvalError(null);
      setIntelWarning(null);
      setMapsFallbackInfo(null);
      setEvalStage('Checking Google Maps Places & rush-hour Traffic Tax...');

      try {
        const mapsResp = await fetch('/api/maps/evaluate-location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            placeId: loc.placeId,
            lat: loc.lat,
            lng: loc.lng,
            buildingName: loc.buildingName,
            address: loc.address,
            targetCbdId: cbdId,
            barangayHint: listingMeta?.originArea || '',
          }),
        });

        const mapsJson = await mapsResp.json();
        if (
          mapsJson?.mapsQuotaExceeded ||
          mapsResp.status === 429 ||
          mapsJson?.error?.status === 'RESOURCE_EXHAUSTED'
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (mapsResp.status === 429 || mapsJson?.error?.status === 'RESOURCE_EXHAUSTED') {
          throw new Error('Google Maps Platform daily quota reached.');
        }
        if (!mapsResp.ok) {
          throw new Error(mapsJson?.error || 'Could not retrieve Google Maps location metrics.');
        }
        const isZeroQuotaFallback = mapsJson?.fallbackMode === 'zero_quota_preview';
        if (isZeroQuotaFallback) {
          setMapsFallbackInfo({
            reason:
              mapsJson?.fallbackReason === 'maps_quota_exceeded'
                ? 'maps_quota_exceeded'
                : 'maps_unavailable',
            buildingName: mapsJson.buildingName || loc.buildingName,
          });
        }

        const baseSignals: RawEvaluationSignals = {
          nearestTransitName: null,
          nearestTransitDistanceKm: null,
          transitLinesWithin1km: 0,
          transitLineNames: [],
          sakayRoutesWithinWalk: null,
          sakayRoutesInBarangay: null,
          sakayModesWithinWalk: null,
          sakayRouteNames: [],
          peakCommuteMinutes: null,
          offPeakCommuteMinutes: null,
          chokepointSummary: null,
          fiberProviders: [],
          fiberChecked: false,
          indoorSignalTier: 'unknown',
          floodRiskTier: 'unknown',
          floodSummary: null,
          faultProximityTier: 'unknown',
          faultSummary: null,
          fireRiskTier: 'unknown',
          fireSummary: null,
          fireIncidentCount36m: null,
          utilityOutageClusters: null,
          utilitySummary: null,
          open247Within500m: 0,
          constructionAdvisory: null,
          hazardCitations: [],
          hasGrocery15Min: false,
          hasPharmacy15Min: false,
          hasConvenience15Min: false,
          hasWaterStation15Min: false,
          hasLaundry15Min: false,
          hasLaundryWater15Min: false,
          hasHospital2km: false,
          hasUrgentClinic1km: false,
          hasGym1km: false,
          groceryAffordabilityTier: null,
          deliveryHubsWithin2km: 0,
          hasParkWithin1km: false,
          distanceToHighwayOrMrtMeters: null,
          nearestNoiseSource: null,
          nearbyPlaces: [],
          googleRating: null,
          recencyWeightedRating: null,
          reviewCount: 0,
          redFlagReviewPct: null,
          redFlagBreakdown: {},
          greenFlagHighlights: [],
          airbnbDensityWarning: false,
          riderFrictionWarning: false,
          sentimentSummary: null,
          sampleReviews: [],
          ...(mapsJson.signals || {}),
        };

        const resolvedMedian =
          mapsJson.barangayMedian?.medianPhpPerSqm ||
          listingMeta?.areaMedianOverride ||
          mapsJson.estimatedMedianPhpPerSqm ||
          estimateAreaMedianRate(mapsJson.address || loc.address, cbdId);

        const partialEval: RentalEvaluation = {
          id: `eval_${loc.placeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || Date.now()}`,
          placeId: loc.placeId,
          buildingName: mapsJson.buildingName || loc.buildingName,
          address: mapsJson.address || loc.address,
          barangay: mapsJson.barangay || 'Metro Manila',
          lat: loc.lat,
          lng: loc.lng,
          monthlyRentPhp: rentPhp,
          floorAreaSqm: sqm,
          areaMedianPricePerSqm: resolvedMedian,
          targetCbdId: cbdId,
          notes: '',
          rawSignals: baseSignals,
          overrides: {},
          isBenchmark: false,
          sourcePortal: listingMeta?.sourcePortal || null,
          sourceListingUrl: listingMeta?.sourceListingUrl || null,
          medianSampleSize:
            mapsJson.barangayMedian?.sampleSize ?? listingMeta?.medianSampleSize ?? 0,
          medianConfidence:
            mapsJson.barangayMedian?.confidence ?? listingMeta?.medianConfidence ?? 'baseline',
          updatedAt: new Date().toISOString(),
        };

        setActiveEval(partialEval);

        // Stage 2: Zero-Search-quota Direct PH hazard, utility, fiber & review sentiment check (30d cached)
        const intelRes = await runHazardIntelligence(partialEval, {
          discoverContext: {
            listingId: listingMeta?.discoverListingId,
            originBuildingName: listingMeta?.originBuildingName,
            originArea: listingMeta?.originArea,
          },
        });
        if (!intelRes.ok) {
          syncEvaluationToDiscoverAndCache(partialEval, {
            listingId: listingMeta?.discoverListingId,
            originBuildingName: listingMeta?.originBuildingName,
            originArea: listingMeta?.originArea,
          });
        }
        showToast(
          isZeroQuotaFallback
            ? `Zero-quota 4/6 scorecard ready for ${partialEval.buildingName}`
            : intelRes.ok
            ? `Scored ${partialEval.buildingName}`
            : `Maps pillars scored for ${partialEval.buildingName}`
        );
      } catch (err) {
        setEvalStage(null);
        setEvalError(err instanceof Error ? err.message : 'Evaluation failed.');
      }
    },
    [runHazardIntelligence, showToast, syncEvaluationToDiscoverAndCache]
  );

  // One-tap handoff from Discover Launchpad or Facebook Paste Importer into full Livable Index scorecard
  const handleScoreDiscoveredListing = useCallback(
    async (payload: ListingHandoffPayload, listingId?: string) => {
      setResolvingListingId(listingId || 'handoff');
      setEvalError(null);
      try {
        const resp = await fetch('/api/maps/resolve-listing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            buildingName: payload.buildingName,
            barangay: payload.barangay,
            city: payload.city,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (
          data?.mapsQuotaExceeded ||
          resp.status === 429 ||
          data?.error?.status === 'RESOURCE_EXHAUSTED'
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (resp.status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED') {
          setEvalError('Google Maps Platform daily quota reached.');
          navigateToTab('evaluate', { scrollTop: true });
          return;
        }
        if (!resp.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
          // Still pre-fill rent, sqm, and median so user can pick the exact tower via autocomplete
          setDraftRentPhp(payload.monthlyRentPhp);
          setDraftFloorAreaSqm(payload.floorAreaSqm);
          setDraftAreaMedian(payload.areaMedianPhpPerSqm);
          setDraftTargetCbdId(payload.targetCbdId);
          setActiveEval((curr) =>
            curr
              ? {
                  ...curr,
                  monthlyRentPhp: payload.monthlyRentPhp,
                  floorAreaSqm: payload.floorAreaSqm,
                  areaMedianPricePerSqm: payload.areaMedianPhpPerSqm,
                  targetCbdId: payload.targetCbdId,
                  sourcePortal: payload.sourcePortal,
                  sourceListingUrl: payload.sourceListingUrl,
                  medianSampleSize: payload.medianSampleSize,
                  medianConfidence: payload.medianConfidence,
                }
              : null
          );
          setEvalError(
            data?.error ||
              `Could not pinpoint "${payload.buildingName}" automatically. Search the tower or street name below — rent and sqm are already pre-filled.`
          );
          setShowEvalInputs(true);
          navigateToTab('evaluate', { scrollTop: true });
          return;
        }

        setShowEvalInputs(false);
        navigateToTab('evaluate', { scrollTop: true });
        const originArea =
          payload.barangay &&
          payload.city &&
          !payload.barangay.toLowerCase().includes(payload.city.toLowerCase())
            ? `${payload.barangay}, ${payload.city}`
            : payload.barangay || payload.city;
        await runLiveEvaluation(
          {
            placeId: data.placeId,
            buildingName: data.buildingName || payload.buildingName,
            address: data.address || `${payload.barangay}, ${payload.city}`,
            lat: data.lat,
            lng: data.lng,
          },
          payload.monthlyRentPhp,
          payload.floorAreaSqm,
          payload.targetCbdId,
          {
            sourcePortal: payload.sourcePortal,
            sourceListingUrl: payload.sourceListingUrl,
            areaMedianOverride: payload.areaMedianPhpPerSqm,
            medianSampleSize: payload.medianSampleSize,
            medianConfidence: payload.medianConfidence,
            discoverListingId: listingId,
            originBuildingName: payload.buildingName,
            originArea,
          }
        );
      } catch (err) {
        setEvalError(
          err instanceof Error ? err.message : 'Could not locate listing on Google Maps.'
        );
        navigateToTab('evaluate', { scrollTop: true });
      } finally {
        setResolvingListingId(null);
      }
    },
    [navigateToTab, runLiveEvaluation]
  );

  // Zero-quota direct open when clicking View Scorecard on an already-Complete (6/6) Discover card
  const handleOpenCompleteEvaluationFromDiscover = useCallback(
    (matchedEval: RentalEvaluation, payload: ListingHandoffPayload, listingId?: string) => {
      setEvalError(null);
      setIntelWarning(null);

      const updatedEval: RentalEvaluation = {
        ...matchedEval,
        monthlyRentPhp: payload.monthlyRentPhp,
        floorAreaSqm: payload.floorAreaSqm,
        areaMedianPricePerSqm: payload.areaMedianPhpPerSqm || matchedEval.areaMedianPricePerSqm,
        targetCbdId: payload.targetCbdId,
        sourcePortal: payload.sourcePortal || matchedEval.sourcePortal || null,
        sourceListingUrl: payload.sourceListingUrl ?? matchedEval.sourceListingUrl ?? null,
        medianSampleSize: payload.medianSampleSize ?? matchedEval.medianSampleSize,
        medianConfidence: payload.medianConfidence ?? matchedEval.medianConfidence,
      };

      setDraftRentPhp(updatedEval.monthlyRentPhp);
      setDraftFloorAreaSqm(updatedEval.floorAreaSqm);
      setDraftAreaMedian(updatedEval.areaMedianPricePerSqm);
      setDraftTargetCbdId(updatedEval.targetCbdId);
      setActiveEval(updatedEval);
      setShowEvalInputs(false);
      navigateToTab('evaluate', { scrollTop: true });

      // Only refresh commute/location if the user switched Target Work CBD since the unit was scored
      if (
        matchedEval.targetCbdId !== payload.targetCbdId &&
        matchedEval.placeId &&
        typeof matchedEval.lat === 'number' &&
        typeof matchedEval.lng === 'number'
      ) {
        const originArea =
          payload.barangay &&
          payload.city &&
          !payload.barangay.toLowerCase().includes(payload.city.toLowerCase())
            ? `${payload.barangay}, ${payload.city}`
            : payload.barangay || payload.city;
        void runLiveEvaluation(
          {
            placeId: matchedEval.placeId,
            buildingName: matchedEval.buildingName,
            address: matchedEval.address,
            lat: matchedEval.lat,
            lng: matchedEval.lng,
          },
          updatedEval.monthlyRentPhp,
          updatedEval.floorAreaSqm,
          updatedEval.targetCbdId,
          {
            sourcePortal: updatedEval.sourcePortal,
            sourceListingUrl: updatedEval.sourceListingUrl,
            areaMedianOverride: updatedEval.areaMedianPricePerSqm,
            medianSampleSize: updatedEval.medianSampleSize,
            medianConfidence: updatedEval.medianConfidence,
            discoverListingId: listingId,
            originBuildingName: payload.buildingName,
            originArea,
          }
        );
      }
    },
    [navigateToTab, runLiveEvaluation]
  );

  const handleSaveCurrent = useCallback(async () => {
    if (!activeEval) return;
    const toSave: RentalEvaluation = {
      ...activeEval,
      id: activeEval.id || `eval_${Date.now()}`,
      isBenchmark: Boolean(activeEval.isBenchmark),
      updatedAt: new Date().toISOString(),
      createdAt: activeEval.createdAt || new Date().toISOString(),
    };

    setActiveEval(toSave);
    setSavedUnits((prev) => {
      const filtered = prev.filter((item) => item.id !== toSave.id);
      const next = [toSave, ...filtered];
      writeLocalSaved(next);
      return next;
    });

    if (user) {
      setSyncingCloud(true);
      try {
        const cloudSaved = await saveEvaluationToCloud(user.uid, toSave);
        if (cloudSaved.id !== toSave.id) {
          setActiveEval(cloudSaved);
          setSavedUnits((prev) => {
            const filtered = prev.filter((item) => item.id !== toSave.id && item.id !== cloudSaved.id);
            const next = [cloudSaved, ...filtered];
            writeLocalSaved(next);
            return next;
          });
        }
        showToast('Saved to cloud');
      } catch (err) {
        console.error('Cloud save error:', err);
        showToast('Saved locally (cloud sync failed)');
      } finally {
        setSyncingCloud(false);
      }
    } else {
      showToast('Saved on this device');
    }
  }, [activeEval, user, showToast]);

  const handleDeleteSaved = useCallback(
    async (id: string) => {
      setSavedUnits((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalSaved(next);
        return next;
      });
      setCompareIds((prev) => prev.filter((cid) => cid !== id));

      if (user) {
        try {
          await deleteEvaluationFromCloud(id);
        } catch (err) {
          console.error('Cloud delete error:', err);
        }
      }
      showToast('Removed from Saved');
    },
    [user, showToast]
  );

  const isCurrentSaved = Boolean(activeEval && savedUnits.some((u) => u.id === activeEval.id));

  // Pool of selectable units for comparison (saved units + benchmarks)
  const allComparablePool = useMemo(() => {
    const seen = new Set<string>();
    const list: RentalEvaluation[] = [];
    for (const u of [...savedUnits, ...METRO_MANILA_BENCHMARKS]) {
      if (!seen.has(u.id)) {
        seen.add(u.id);
        list.push(u);
      }
    }
    return list;
  }, [savedUnits]);

  const comparedUnits = useMemo(
    () =>
      compareIds
        .map((id) => allComparablePool.find((u) => u.id === id))
        .filter((u): u is RentalEvaluation => Boolean(u)),
    [compareIds, allComparablePool]
  );

  const toggleCompareId = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        showToast('Compare supports up to 3 units at once');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleGoogleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await signInWithGoogle();
      showToast('Signed in — cloud sync enabled');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('Sign-in canceled');
      } else if (code === 'auth/popup-blocked') {
        showToast('Popup blocked — allow popups for this site to sign in');
      } else {
        console.warn('Google sign-in error:', code || (err instanceof Error ? err.message : err));
        showToast('Unable to sign in right now — please try again');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      showToast('Signed out');
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
  };

  const resetLocalBrowserStorage = useCallback(() => {
    try {
      localStorage.removeItem(LOCAL_SAVED_KEY);
      localStorage.removeItem(LOCAL_PREFS_KEY);
      sessionStorage.removeItem(SESSION_COMPLETE_EVALS_KEY);
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    setSavedUnits([]);
    setCompareIds([]);
    setSessionCompleteEvals([]);
    setRefreshedPreviews({});
    setActivePersona('balanced');
    setCustomWeights(PERSONA_PRESETS.balanced.weights);
    setDraftTargetCbdId('bgc');
  }, []);

  const handleClearLocalData = useCallback(() => {
    resetLocalBrowserStorage();
    showToast('Local browser data cleared');
  }, [resetLocalBrowserStorage, showToast]);

  const handleDeleteAllCloudData = useCallback(async () => {
    if (!user) {
      throw new Error('Sign in with Google first to delete cloud-synced data.');
    }
    const summary = await deleteAllUserCloudData(user.uid);
    resetLocalBrowserStorage();
    showToast(
      summary.deletedEvaluations > 0
        ? `Deleted ${summary.deletedEvaluations} synced ${
            summary.deletedEvaluations === 1 ? 'unit' : 'units'
          } and preferences`
        : 'Deleted cloud-synced preferences and cleared local cache'
    );
    return summary;
  }, [user, resetLocalBrowserStorage, showToast]);

  const pillarList = scorecard
    ? [
        scorecard.pillars.S1,
        scorecard.pillars.S2,
        scorecard.pillars.S3,
        scorecard.pillars.S4,
        scorecard.pillars.S5,
        scorecard.pillars.S6,
      ]
    : [];

  const cbdObj = getCbdById(effectiveTargetCbdId);

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="PH">
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col pb-20 md:pb-8">
        {/* Mandatory Case A Google Maps Quota Banner */}
        {quotaReached && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <OfflineIndicator />

        {/* Clean 3-Zone Top App Bar (56px height) */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 md:gap-5 lg:gap-8">
            {/* Zone 1: Synchronized directional swap between UN?T logo and mobile contextual Back button */}
            <div className="relative h-11 min-w-[76px] flex items-center shrink-0">
              <button
                type="button"
                onClick={() => navigateToTab('discover', { reset: true })}
                aria-label="UN?T Home"
                className={`min-h-[44px] w-[72px] inline-flex items-center justify-center overflow-hidden shrink-0 cursor-pointer rounded-md transition-[opacity,transform] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  showMobileBack
                    ? 'opacity-0 -translate-x-2.5 duration-150 ease-in pointer-events-none md:opacity-100 md:translate-x-0 md:pointer-events-auto'
                    : 'opacity-100 translate-x-0 duration-[260ms] delay-[40ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-auto'
                }`}
              >
                <img
                  src="/assets/aistudio/LOGO_1b0e8e4c.webp"
                  alt="UN?T"
                  referrerPolicy="no-referrer"
                  className="w-[90px] h-[90px] max-w-none object-contain shrink-0 select-none"
                />
              </button>

              <button
                type="button"
                onClick={handleMobileBack}
                aria-label={`Back to ${lastBackLabelRef.current}`}
                aria-hidden={!showMobileBack}
                tabIndex={showMobileBack ? 0 : -1}
                className={`md:hidden absolute left-0 top-1/2 -translate-y-1/2 min-h-[44px] -ml-2 px-2 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-[#0F766E] whitespace-nowrap shrink-0 cursor-pointer transition-[opacity,transform] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-lg ${
                  showMobileBack
                    ? 'opacity-100 translate-x-0 duration-[280ms] delay-[40ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-auto'
                    : 'opacity-0 translate-x-2.5 duration-150 ease-in pointer-events-none'
                }`}
              >
                <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{lastBackLabelRef.current}</span>
              </button>
            </div>

            {/* Zone 2: Tablet (md+) & Desktop single-line text nav links */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-4 lg:gap-6 text-xs lg:text-sm font-medium text-slate-600"
            >
              {(
                [
                  { id: 'discover', label: 'Discover' },
                  { id: 'evaluate', label: 'Evaluate' },
                  { id: 'map', label: 'Map', desktopSuffix: ' Explorer' },
                  { id: 'saved', label: `Saved (${savedUnits.length})` },
                  { id: 'compare', label: `Compare (${comparedUnits.length})` },
                ] as Array<{ id: AppTab; label: string; desktopSuffix?: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id, { reset: true })}
                  className={`min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    activeTab === item.id
                      ? 'border-[#0F766E] text-slate-900 font-semibold'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  <span>
                    {item.label}
                    {item.desktopSuffix && (
                      <span className="hidden lg:inline">{item.desktopSuffix}</span>
                    )}
                  </span>
                </button>
              ))}
            </nav>

            {/* Zone 3: Primary action area (Trust Info + PWA Install + Cloud Sync Auth) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTrustSheetTab('methodology')}
                aria-label="Methodology, data sources, and privacy"
                title="Methodology, data sources & privacy"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#0F766E] hover:bg-slate-50 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
              >
                <Info className="w-4 h-4" aria-hidden="true" />
              </button>
              <PWAInstallButton />
              {user ? (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  title={`Signed in as ${user.email || 'Google user'}`}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {syncingCloud ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" aria-hidden="true" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {user.displayName?.split(' ')[0] || 'Synced'}
                  </span>
                  <LogOut className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleGoogleSignIn()}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" aria-hidden="true" />
                  ) : (
                    <LogIn className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                  )}
                  <span>{signingIn ? 'Signing in...' : 'Sync'}</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Responsive Content Workspace (lazy-mounted & kept alive to preserve tab state) */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 space-y-5 overflow-x-clip">
          {/* DISCOVER LAUNCHPAD TAB */}
          {visitedTabs.discover && (
            <div
              className={activeTab === 'discover' ? activePageMotionClass : 'hidden'}
              aria-hidden={activeTab !== 'discover'}
            >
              <DiscoverView
                defaultCbdId={effectiveTargetCbdId}
                activeWeights={activeWeights}
                resolvingListingId={resolvingListingId}
                completeEvaluations={completeEvaluationsForDiscover}
                refreshedPreviews={refreshedPreviews}
                isActive={activeTab === 'discover'}
                onCbdChange={(nextCbd) => {
                  setDraftTargetCbdId(nextCbd);
                  setActiveEval((curr) => (curr ? { ...curr, targetCbdId: nextCbd } : curr));
                  persistPreferences(activePersona, customWeights, nextCbd);
                }}
                onScoreListing={handleScoreDiscoveredListing}
                onOpenCompleteEvaluation={handleOpenCompleteEvaluationFromDiscover}
                onJumpToManualEvaluate={() => {
                  setShowEvalInputs(true);
                  navigateToTab('evaluate', { scrollTop: true });
                }}
              />
            </div>
          )}

          {/* EVALUATE TAB */}
          {visitedTabs.evaluate && (
            <div
              className={`${
                activeTab === 'evaluate' ? `grid ${activePageMotionClass}` : 'hidden'
              } grid-cols-1 lg:grid-cols-12 gap-6 items-start`}
              aria-hidden={activeTab !== 'evaluate'}
            >
              {/* Left / Primary Evaluation Column */}
              <div className="lg:col-span-7 space-y-4 sm:space-y-5">
                {/* Compact Collapsible Summary Bar on Mobile when viewing a loaded unit */}
                {activeEval && !showEvalInputs && (
                  <section className="lg:hidden bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Unit Parameters
                      </div>
                      <div className="text-xs font-mono font-semibold tabular-nums text-slate-800 leading-snug">
                        ₱{effectiveRentPhp.toLocaleString()}/mo · {effectiveFloorAreaSqm} sqm · {cbdObj.shortName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowEvalInputs(true)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                      <span>Edit / Search</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    </button>
                  </section>
                )}

                {/* Search & Unit Parameters Card (always visible when no unit selected or on desktop) */}
                <section
                  className={`${
                    !activeEval || showEvalInputs ? 'block' : 'hidden lg:block'
                  } bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900">
                        Evaluate a Metro Manila Rental
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-600">
                        0–100 scoring across rent value, transit & traffic, hazards, walkability, reviews, and fiber connectivity.
                      </p>
                    </div>
                    {activeEval && (
                      <button
                        type="button"
                        onClick={() => setShowEvalInputs(false)}
                        aria-label="Hide search inputs"
                        className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <PlaceSearchInput
                    disabled={Boolean(evalStage)}
                    onSelect={(loc) => {
                      setShowEvalInputs(false);
                      void runLiveEvaluation(
                        loc,
                        effectiveRentPhp,
                        effectiveFloorAreaSqm,
                        effectiveTargetCbdId
                      );
                    }}
                  />

                  {/* Unit Inputs Grid: 2x2 on Mobile & Tablet Landscape (1024px), 4-across on xl+ Desktop */}
                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Monthly Rent</span>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-xs font-mono font-semibold text-slate-400">
                          ₱
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={500}
                          value={effectiveRentPhp}
                          onChange={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (e.target.value !== String(val)) e.target.value = String(val);
                            setDraftRentPhp(val);
                            setActiveEval((curr) => (curr ? { ...curr, monthlyRentPhp: val } : curr));
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 pl-7 pr-2.5 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Floor Area</span>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={effectiveFloorAreaSqm}
                          onChange={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (e.target.value !== String(val)) e.target.value = String(val);
                            setDraftFloorAreaSqm(val);
                            setActiveEval((curr) => (curr ? { ...curr, floorAreaSqm: val } : curr));
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 pl-3 pr-11 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-3 text-[11px] font-mono text-slate-400">
                          sqm
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Area Median</span>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-xs font-mono font-semibold text-slate-400">
                          ₱
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={20}
                          value={effectiveAreaMedian}
                          onChange={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (e.target.value !== String(val)) e.target.value = String(val);
                            setDraftAreaMedian(val);
                            setActiveEval((curr) =>
                              curr ? { ...curr, areaMedianPricePerSqm: val } : curr
                            );
                          }}
                          className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 pl-7 pr-11 text-sm font-mono font-semibold tabular-nums text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-2.5 text-[10px] font-mono text-slate-400">
                          /sqm
                        </span>
                      </div>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Target Work CBD</span>
                      <select
                        value={effectiveTargetCbdId}
                        onChange={(e) => {
                          const nextCbd = e.target.value as CbdId;
                          setDraftTargetCbdId(nextCbd);
                          setActiveEval((curr) => (curr ? { ...curr, targetCbdId: nextCbd } : curr));
                          persistPreferences(activePersona, customWeights, nextCbd);
                        }}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-slate-900 focus:bg-white focus:border-[#0F766E] focus:outline-none"
                      >
                        {METRO_MANILA_CBDS.map((cbd) => (
                          <option key={cbd.id} value={cbd.id}>
                            {cbd.shortName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Quick-Start Benchmarks (Starts with no selection; opt-in sample chips) */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Quick-Start Benchmarks
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {METRO_MANILA_BENCHMARKS.map((bm) => {
                          const selected = activeEval?.id === bm.id;
                          return (
                            <button
                              key={bm.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                if (selected) {
                                  setActiveEval(null);
                                  setDetailPillar(null);
                                  setShowEvalInputs(true);
                                } else {
                                  setActiveEval(bm);
                                  setDraftRentPhp(bm.monthlyRentPhp);
                                  setDraftFloorAreaSqm(bm.floorAreaSqm);
                                  setDraftAreaMedian(bm.areaMedianPricePerSqm);
                                  setShowEvalInputs(false);
                                }
                                setEvalError(null);
                                setIntelWarning(null);
                                setMapsFallbackInfo(null);
                              }}
                              className={`min-h-[44px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#0F766E] text-white'
                                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {bm.buildingName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {activeEval && !activeEval.isBenchmark && (
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={Boolean(evalStage)}
                          onClick={() =>
                            void runLiveEvaluation(
                              {
                                placeId: activeEval.placeId,
                                buildingName: activeEval.buildingName,
                                address: activeEval.address,
                                lat: activeEval.lat,
                                lng: activeEval.lng,
                              },
                              activeEval.monthlyRentPhp,
                              activeEval.floorAreaSqm,
                              activeEval.targetCbdId
                            )
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-[#0F766E] hover:bg-teal-50 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Refresh Live Commute</span>
                        </button>
                      </div>
                    )}
                  </div>
                </section>

                {/* Live Evaluation Status / Error / Hazard Warning Banners (always visible even when inputs are collapsed) */}
                {evalStage && (
                  <div className="flex items-center gap-2.5 rounded-2xl bg-teal-50/90 border border-teal-200/80 px-4 py-3 text-xs font-medium text-teal-900">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0F766E] shrink-0" aria-hidden="true" />
                    <span>{evalStage}</span>
                  </div>
                )}

                {evalError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800"
                  >
                    {evalError}
                  </div>
                )}

                {mapsFallbackInfo && activeEval && !activeEval.isBenchmark && (
                  <div
                    role="status"
                    className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5 text-xs text-amber-950 space-y-2.5"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-amber-950 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                        <span>Zero-Quota 4/6 Scorecard Mode</span>
                      </div>
                      <p className="leading-relaxed text-amber-900">
                        {mapsFallbackInfo.reason === 'maps_quota_exceeded'
                          ? 'Live Google Maps walkability, rush-hour commute, and resident reviews are temporarily paused due to API quota. Showing your local rent median (S1), Sakay.ph transit routes (S2), PH hazard signals (S3), and Fiber registry (S6). Tap Pillar S4 or S5 anytime to record ocular viewing notes.'
                          : 'Google Maps location signals are currently unavailable. Showing your Zero-Quota 4/6 Scorecard (S1, S2 routes, S3, S6) — tap Pillar S4 or S5 to add viewing notes manually.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(evalStage)}
                        onClick={() =>
                          void runLiveEvaluation(
                            {
                              placeId: activeEval.placeId,
                              buildingName: activeEval.buildingName,
                              address: activeEval.address,
                              lat: activeEval.lat,
                              lng: activeEval.lng,
                            },
                            activeEval.monthlyRentPhp,
                            activeEval.floorAreaSqm,
                            activeEval.targetCbdId
                          )
                        }
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Retry Full 6/6 Check</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailPillar('S4')}
                        className="min-h-[44px] inline-flex items-center rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/60 cursor-pointer"
                      >
                        Add S4 Viewing Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapsFallbackInfo(null)}
                        className="min-h-[44px] inline-flex items-center rounded-xl px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100/60 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {intelWarning && activeEval && (
                  <div
                    role="status"
                    className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5 text-xs text-amber-900 space-y-2.5"
                  >
                    <p className="leading-relaxed">{intelWarning.message}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(evalStage)}
                        onClick={() => {
                          void runHazardIntelligence(activeEval, { forceRefresh: true }).then((res) => {
                            if (res.ok) showToast('Updated Direct PH hazard & fiber signals');
                          });
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Refresh Direct PH Data</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailPillar('S3')}
                        className="min-h-[40px] inline-flex items-center rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/60"
                      >
                        Edit S3 Manually
                      </button>
                      <button
                        type="button"
                        onClick={() => setIntelWarning(null)}
                        className="min-h-[40px] inline-flex items-center rounded-xl px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100/80"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {/* Composite Scorecard & 6-Pillar Interactive List — or Clean Zero-State Prompt */}
                {!activeEval || !scorecard ? (
                  <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                    <div className="w-11 h-11 rounded-2xl bg-teal-50 text-[#0F766E] mx-auto flex items-center justify-center">
                      <Compass className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                      <h2 className="text-base font-bold text-slate-900">
                        Ready to score a Metro Manila rental
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                        Search any condo or building above, drop a pin on the map, or tap a{' '}
                        <strong className="text-slate-700">Quick-Start Benchmark</strong> to preview
                        a sample 6-pillar scorecard.
                      </p>
                    </div>
                    <div className="pt-2 grid grid-cols-2 sm:inline-flex items-center justify-center gap-2.5 max-w-sm mx-auto">
                      <button
                        type="button"
                        onClick={() => navigateToTab('discover', { reset: true })}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        Browse Discover
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToTab('map', { reset: true })}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        Explore Map
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-4 sm:p-5 space-y-4 border-b border-slate-100">
                      {/* Band 1: Full-width identity block (zero squeeze, zero ellipsis) */}
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                            {activeEval.buildingName}
                          </h2>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {activeEval.address || activeEval.barangay}
                        </p>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5">
                          <span className="font-medium text-slate-600">
                            {activeEval.isBenchmark ? 'Sample Benchmark' : 'Live Evaluation'}
                          </span>
                          {!activeEval.isBenchmark && activeEval.rawSignals.hazardDataSource && (
                            <span className="font-medium text-[#0F766E]">
                              {activeEval.rawSignals.hazardDataSource === 'deep_web_verified'
                                ? 'Deep Verified · Spatial + Web'
                                : activeEval.rawSignals.hazardDataSource === 'deep_spatial_verified'
                                  ? 'Deep Verified · Spatial'
                                  : 'Direct PH Data'}
                            </span>
                          )}
                          {activeEval.medianConfidence === 'verified' && activeEval.medianSampleSize ? (
                            <span>30d Median ({activeEval.medianSampleSize} listings)</span>
                          ) : activeEval.medianConfidence === 'preliminary' && activeEval.medianSampleSize ? (
                            <span>Prelim Median ({activeEval.medianSampleSize})</span>
                          ) : null}
                          {isSafeHttpUrl(activeEval.sourceListingUrl) && (
                            <a
                              href={activeEval.sourceListingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
                            >
                              <span>
                                View on{' '}
                                {PORTAL_LABELS[(activeEval.sourcePortal as ListingPortal) || 'other'] ||
                                  'Source'}
                              </span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Band 2: Clean 2-column action row on mobile, inline on sm+ */}
                      <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShareMode('single')}
                          aria-label="Share scorecard summary"
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Share</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveCurrent()}
                          className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            isCurrentSaved
                              ? 'bg-teal-50 text-[#0F766E] border border-teal-200 hover:bg-teal-100'
                              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                          }`}
                        >
                          {isCurrentSaved ? (
                            <>
                              <BookmarkCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Saved</span>
                            </>
                          ) : (
                            <>
                              <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Save Unit</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Composite Gauge + Visual Telemetry Grid */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
                      <ScoreGauge
                        score={scorecard.livableIndex}
                        tier={scorecard.tier}
                        confidence={scorecard.confidence}
                        availablePillars={scorecard.availablePillarCount}
                        totalPillars={scorecard.totalPillarCount}
                        personaLabel={activePersonaLabel}
                      />

                      {(() => {
                        const floodTier =
                          activeEval.overrides?.floodRiskTier ?? activeEval.rawSignals.floodRiskTier;
                        const faultTier =
                          activeEval.overrides?.faultProximityTier ??
                          activeEval.rawSignals.faultProximityTier;
                        const fireTier =
                          activeEval.overrides?.fireRiskTier ??
                          activeEval.rawSignals.fireRiskTier ??
                          'unknown';
                        const fiberCount = (
                          activeEval.overrides?.fiberProviders ?? activeEval.rawSignals.fiberProviders
                        ).length;
                        const pctDiff = Math.round((scorecard.priceRatio - 1) * 100);

                        return (
                          <div className="grid grid-cols-2 gap-3 text-xs border-t sm:border-t-0 sm:border-l border-slate-100 pt-3.5 sm:pt-0 sm:pl-5">
                            <div className="space-y-0.5">
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <Tag className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                <span>Unit Rate</span>
                              </div>
                              <div className="font-mono font-bold tabular-nums text-slate-900 text-sm">
                                ₱{scorecard.pricePerSqm.toLocaleString()}/sqm
                              </div>
                              <div
                                className={`text-[11px] font-medium ${
                                  pctDiff <= -5
                                    ? 'text-emerald-700'
                                    : pctDiff <= 7
                                    ? 'text-slate-500'
                                    : 'text-orange-700'
                                }`}
                              >
                                {pctDiff === 0
                                  ? 'At median'
                                  : pctDiff < 0
                                  ? `${Math.abs(pctDiff)}% below median`
                                  : `${pctDiff}% above median`}
                              </div>
                            </div>

                            <div className="space-y-0.5">
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <Car className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                <span>Traffic ({cbdObj.shortName})</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${getTrafficTaxDotClass(
                                    scorecard.trafficTaxMultiplier
                                  )}`}
                                  aria-hidden="true"
                                />
                                <span className="font-mono font-bold tabular-nums text-slate-900 text-sm">
                                  {scorecard.trafficTaxMultiplier !== null
                                    ? `${scorecard.trafficTaxMultiplier.toFixed(2)}x rush`
                                    : 'Not measured'}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <ShieldAlert className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                <span>Hazards</span>
                              </div>
                              <div className="space-y-0.5 text-[11px] font-semibold text-slate-800">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${getFloodDotClass(floodTier)}`}
                                    aria-hidden="true"
                                  />
                                  <span>{formatFloodLabel(floodTier)}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${getFaultDotClass(faultTier)}`}
                                    aria-hidden="true"
                                  />
                                  <span>{formatFaultLabel(faultTier)}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${getFireDotClass(fireTier)}`}
                                    aria-hidden="true"
                                  />
                                  <span>{formatFireLabel(fireTier)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <Wifi className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                <span>Fiber ISPs</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Wifi
                                  className={`w-4 h-4 shrink-0 ${
                                    fiberCount >= 2
                                      ? 'text-emerald-600'
                                      : fiberCount === 1
                                        ? 'text-amber-600'
                                        : 'text-slate-300'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span className="font-mono font-bold tabular-nums text-slate-900 text-sm">
                                  {fiberCount}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {fiberCount === 1 ? 'provider' : 'providers'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Interactive 5-Pillar Rows with Visual Micro-Indicators & Zero Truncation */}
                  <div className="divide-y divide-slate-100">
                    {pillarList.map((pillar) => {
                      const tier = getScoreTier(pillar.score);
                      const colors = getTierColorClasses(tier);
                      const d = pillar.details;
                      return (
                        <button
                          key={pillar.key}
                          type="button"
                          onClick={() => setDetailPillar(pillar.key)}
                          className="w-full min-h-[76px] px-4 sm:px-5 py-3.5 text-left space-y-2 hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer"
                        >
                          {/* Row 1: Title + Weight on left, Score + Tier + Chevron on right */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm font-bold text-slate-900 leading-snug">
                                {pillar.key}. {pillar.title}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                                Weight {Math.round(pillar.effectiveWeight * 100)}%
                                {pillar.status === 'overridden' ? ' · Field-verified' : ''}
                                {pillar.status === 'missing' ? ' · Excluded' : ''}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="text-right">
                                <div className="text-base font-mono font-bold tabular-nums text-slate-900 leading-tight">
                                  {pillar.score !== null ? pillar.score : '—'}
                                </div>
                                <div className={`text-[11px] font-semibold ${colors.text}`}>{tier}</div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                            </div>
                          </div>

                          {/* Row 2: Full-width zero-inline-style SVG progress bar */}
                          <svg
                            viewBox="0 0 100 4"
                            preserveAspectRatio="none"
                            className="w-full h-1.5 rounded-full overflow-hidden block"
                            aria-hidden="true"
                          >
                            <rect x="0" y="0" width="100" height="4" rx="2" className="fill-slate-100" />
                            <rect
                              x="0"
                              y="0"
                              width={Math.max(0, Math.min(100, pillar.score ?? 0))}
                              height="4"
                              rx="2"
                              className={colors.barFill}
                            />
                          </svg>

                          {/* Row 3: Visual Micro-Metrics replacing truncated formula strings */}
                          {pillar.score === null ? (
                            <div className="text-xs text-slate-500 leading-relaxed">{pillar.formulaNote}</div>
                          ) : pillar.key === 'S1' ? (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                              <span>
                                Unit <strong className="text-slate-900">₱{Number(d.pricePerSqm).toLocaleString()}/sqm</strong>
                              </span>
                              <span className="text-slate-300">vs</span>
                              <span>Median ₱{Number(d.areaMedian).toLocaleString()}/sqm</span>
                              <span className="text-slate-400">({d.ratio}x)</span>
                            </div>
                          ) : pillar.key === 'S2' ? (
                            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <TrainFront className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                                <span className="font-mono tabular-nums">
                                  Hub <strong className="text-slate-900">{d.tDist ?? '—'}</strong>
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Bus className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
                                <span className="font-mono tabular-nums">
                                  Routes{' '}
                                  <strong className="text-slate-900">
                                    {typeof d.sakayRoutesWithinWalk === 'number' &&
                                    typeof d.sakayRoutesInBarangay === 'number' &&
                                    d.sakayRoutesInBarangay > 0
                                      ? `${d.sakayRoutesWithinWalk}/${d.sakayRoutesInBarangay}`
                                      : d.tRoutes ?? '—'}
                                  </strong>
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Car className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                <span className="font-mono tabular-nums">
                                  Rush <strong className="text-slate-900">{d.tTraffic ?? '—'}</strong>
                                </span>
                              </span>
                            </div>
                          ) : pillar.key === 'S3' ? (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1.5">
                                <Droplets className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${getFloodDotClass(String(d.floodRisk))}`}
                                  aria-hidden="true"
                                />
                                <span>{formatFloodLabel(String(d.floodRisk))}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${getFaultDotClass(String(d.faultTier))}`}
                                  aria-hidden="true"
                                />
                                <span>{formatFaultLabel(String(d.faultTier))}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Flame className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${getFireDotClass(String(d.fireRisk))}`}
                                  aria-hidden="true"
                                />
                                <span>{formatFireLabel(String(d.fireRisk))}</span>
                              </span>
                              {Number(d.outagePenalty) > 0 && (
                                <span className="text-amber-700 font-medium">
                                  Outages −{d.outagePenalty}
                                </span>
                              )}
                              {Number(d.nightBonus) > 0 && (
                                <span className="text-emerald-700 font-medium">+10 24/7 safety</span>
                              )}
                            </div>
                          ) : pillar.key === 'S4' ? (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              {(
                                [
                                  { ok: Boolean(d.hasGrocery), label: 'Grocery', Icon: ShoppingBag },
                                  { ok: Boolean(d.hasConvenience), label: '24/7', Icon: Store },
                                  { ok: Boolean(d.hasPharmacy), label: 'Pharmacy', Icon: Pill },
                                  {
                                    ok: Boolean(d.hasHospital || d.hasUrgentClinic),
                                    label: d.hasHospital ? 'Hospital' : 'Clinic',
                                    Icon: Hospital,
                                  },
                                  { ok: Boolean(d.hasWater), label: 'Water', Icon: Droplets },
                                  { ok: Boolean(d.hasLaundry), label: 'Laundry', Icon: Sparkles },
                                  { ok: Boolean(d.hasGym), label: 'Gym', Icon: Dumbbell },
                                ] as const
                              ).map(({ ok, label, Icon }) => (
                                <span
                                  key={label}
                                  className={`inline-flex items-center gap-1 ${
                                    ok ? 'text-slate-800 font-medium' : 'text-slate-400 line-through'
                                  }`}
                                >
                                  {ok ? (
                                    <Check className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                                  ) : (
                                    <Icon className="w-3 h-3 text-slate-300" aria-hidden="true" />
                                  )}
                                  <span>{label}</span>
                                </span>
                              ))}
                            </div>
                          ) : pillar.key === 'S6' ? (
                            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1.5">
                                <Wifi className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                                <span className="font-mono tabular-nums">
                                  <strong className="text-slate-900">{d.fiberCount}</strong> Fiber ISP
                                  {Number(d.fiberCount) === 1 ? '' : 's'}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Signal className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                <span className="capitalize">
                                  5G/Cell:{' '}
                                  <strong className="text-slate-800">
                                    {d.indoorSignalTier && d.indoorSignalTier !== 'unknown'
                                      ? String(d.indoorSignalTier)
                                      : 'Unchecked'}
                                  </strong>
                                </span>
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" aria-hidden="true" />
                                <strong className="text-slate-900">{d.weightedRating ?? '—'}</strong>
                                <span className="text-slate-400">({d.reviewCount} reviews)</span>
                              </span>
                              {Number(d.kPenalty) > 0 && (
                                <span className="inline-flex items-center gap-1 text-orange-700 font-medium">
                                  <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                  <span>−{d.kPenalty} red flags</span>
                                </span>
                              )}
                              {Boolean(d.bayesianApplied) && (
                                <span className="text-slate-400">Small-sample adjusted</span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Read-only Benchmark Reference Summary (keeps user Viewing Notes blank) */}
                  {activeEval.isBenchmark && activeEval.benchmarkSummary && (
                    <div className="px-4 sm:px-5 py-3 bg-teal-50/40 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">Benchmark Reference:</span>{' '}
                      {activeEval.benchmarkSummary}
                    </div>
                  )}

                  {/* Personal Viewing Notes */}
                  <div className="p-4 sm:p-5 bg-slate-50/70 border-t border-slate-100 space-y-2">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700">
                        Property Viewing Notes (saved with unit)
                      </span>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={activeEval.notes}
                        onChange={(e) =>
                          setActiveEval((curr) =>
                            curr ? { ...curr, notes: e.target.value.slice(0, 2000) } : curr
                          )
                        }
                        placeholder="e.g., Afternoon sun hits west window, strong water pressure on 18F, broker includes assoc dues..."
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none"
                      />
                    </label>
                  </div>
                </section>
                )}

                {/* Persona Weighting Segmented Control with 6-Segment Visual Weight Bar */}
                <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-700">Lifestyle Weighting Persona</div>
                    <button
                      type="button"
                      onClick={() => setShowCustomWeights(true)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-[#0F766E] hover:bg-teal-50 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Custom Sliders</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl">
                    {Object.values(PERSONA_PRESETS).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setActivePersona(preset.id);
                          persistPreferences(preset.id, customWeights, effectiveTargetCbdId);
                        }}
                        className={`min-h-[44px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          activePersona === preset.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {preset.shortLabel}
                      </button>
                    ))}
                  </div>

                  {/* Proportional 6-segment visual weight bar */}
                  {(() => {
                    const segs = [
                      { key: 'S1' as const, label: 'Value', pct: Math.round(activeWeights.w1 * 100) },
                      { key: 'S2' as const, label: 'Mobility', pct: Math.round(activeWeights.w2 * 100) },
                      { key: 'S3' as const, label: 'Hazards', pct: Math.round(activeWeights.w3 * 100) },
                      { key: 'S4' as const, label: 'Walk', pct: Math.round(activeWeights.w4 * 100) },
                      { key: 'S5' as const, label: 'Reviews', pct: Math.round(activeWeights.w5 * 100) },
                      { key: 'S6' as const, label: 'Fiber', pct: Math.round(activeWeights.w6 * 100) },
                    ];
                    let offset = 0;
                    return (
                      <div className="space-y-2 pt-0.5">
                        <svg
                          viewBox="0 0 100 5"
                          preserveAspectRatio="none"
                          className="w-full h-2 rounded-full overflow-hidden block bg-slate-100"
                          aria-label="Active pillar weight distribution"
                        >
                          {segs.map((seg) => {
                            const x = offset;
                            offset += seg.pct;
                            return (
                              <rect
                                key={seg.key}
                                x={x}
                                y="0"
                                width={seg.pct}
                                height="5"
                                fill={PILLAR_PALETTE[seg.key].accentHex}
                              />
                            );
                          })}
                        </svg>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          {segs.map((seg) => (
                            <span key={seg.key} className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <span className={`w-2 h-2 rounded-full ${PILLAR_PALETTE[seg.key].dotClass}`} aria-hidden="true" />
                              <span className="font-sans text-slate-500">{seg.label}</span>
                              <strong className="text-slate-800">{seg.pct}%</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </section>
              </div>

              {/* Right Column on Desktop: Embedded Live Map Explorer */}
              <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
                <MapExplorer
                  evaluation={activeEval}
                  compact
                  isActive={activeTab === 'evaluate'}
                  onMapClickEvaluate={(lat, lng) => {
                    void runLiveEvaluation(
                      {
                        placeId: `pin_${lat.toFixed(4)}_${lng.toFixed(4)}`,
                        buildingName: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
                        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}, Metro Manila`,
                        lat,
                        lng,
                      },
                      effectiveRentPhp,
                      effectiveFloorAreaSqm,
                      effectiveTargetCbdId
                    );
                  }}
                />
              </div>
            </div>
          )}

          {/* FULL MAP TAB */}
          {visitedTabs.map && (
            <div
              className={activeTab === 'map' ? `space-y-3 ${activePageMotionClass}` : 'hidden'}
              aria-hidden={activeTab !== 'map'}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                      {activeEval ? activeEval.buildingName : 'Metro Manila Explorer'}
                    </h1>
                    {activeEval && scorecard && (
                      <span className="shrink-0 text-xs font-mono font-bold tabular-nums text-[#0F766E] bg-teal-50 border border-teal-200/80 rounded-lg px-2 py-0.5 whitespace-nowrap">
                        {scorecard.livableIndex}/100
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {activeEval
                      ? activeEval.address
                      : 'Tap Drop Pin to score any condo or neighborhood on the map.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToTab('evaluate', { reset: true })}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {activeEval ? 'Scorecard' : 'Evaluate'}
                </button>
              </div>

              <MapExplorer
                evaluation={activeEval}
                isActive={activeTab === 'map'}
                onMapClickEvaluate={(lat, lng) => {
                  navigateToTab('evaluate', { scrollTop: true });
                  void runLiveEvaluation(
                    {
                      placeId: `pin_${lat.toFixed(4)}_${lng.toFixed(4)}`,
                      buildingName: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
                      address: `${lat.toFixed(5)}, ${lng.toFixed(5)}, Metro Manila`,
                      lat,
                      lng,
                    },
                    effectiveRentPhp,
                    effectiveFloorAreaSqm,
                    effectiveTargetCbdId
                  );
                }}
              />
            </div>
          )}

          {/* SAVED UNITS & BENCHMARKS TAB */}
          {visitedTabs.saved && (() => {
            const savedIds = new Set(savedUnits.map((u) => u.id));
            const referenceBenchmarks = METRO_MANILA_BENCHMARKS.filter(
              (bm) => !savedIds.has(bm.id)
            );

            const renderUnitCard = (unit: RentalEvaluation, isSaved: boolean) => {
              const sc = computeLivableScorecard(unit, activeWeights);
              const colors = getTierColorClasses(sc.tier);
              const selectedForCompare = compareIds.includes(unit.id);
              const displayNote = unit.notes || unit.benchmarkSummary || '';
              const isLongNote = displayNote.length > 130;
              const isExpanded = Boolean(expandedSavedNotes[unit.id]);

              return (
                <div
                  key={unit.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] font-medium text-slate-500">
                          {isSaved
                            ? unit.isBenchmark
                              ? 'Saved Benchmark'
                              : 'Saved Unit'
                            : 'Sample Benchmark'}
                        </span>
                        <div className="flex items-baseline gap-1.5 shrink-0">
                          <span className="text-xl font-mono font-bold tabular-nums text-slate-900">
                            {sc.livableIndex}
                          </span>
                          <span className={`text-[11px] font-semibold ${colors.text}`}>
                            {sc.tier}
                          </span>
                        </div>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 leading-snug">
                        {unit.buildingName}
                      </h3>
                      <p className="text-xs text-slate-500 leading-snug">{unit.barangay}</p>
                    </div>

                    <div className="text-xs font-mono tabular-nums text-slate-600">
                      ₱{unit.monthlyRentPhp.toLocaleString()}/mo · {unit.floorAreaSqm} sqm · ₱
                      {sc.pricePerSqm.toLocaleString()}/sqm
                    </div>

                    <PillarCoverageStrip
                      completeness="complete"
                      pillars={{
                        S1: sc.pillars.S1.score,
                        S2: sc.pillars.S2.score,
                        S3: sc.pillars.S3.score,
                        S4: sc.pillars.S4.score,
                        S5: sc.pillars.S5.score,
                        S6: sc.pillars.S6.score,
                      }}
                      hideSubtext
                    />

                    {displayNote && (
                      <div className="pt-0.5 space-y-1">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {isLongNote && !isExpanded
                            ? `${displayNote.slice(0, 128).trimEnd()}…`
                            : displayNote}
                        </p>
                        {isLongNote && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSavedNotes((prev) => ({
                                ...prev,
                                [unit.id]: !prev[unit.id],
                              }))
                            }
                            className="min-h-[44px] -my-2 inline-flex items-center text-[11px] font-semibold text-[#0F766E] hover:underline cursor-pointer"
                          >
                            {isExpanded ? 'Show less' : 'Read full note'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveEval(unit);
                          setShowEvalInputs(false);
                          navigateToTab('evaluate', { scrollTop: true });
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompareId(unit.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          selectedForCompare
                            ? 'bg-teal-50 border-[#0F766E] text-[#0F766E]'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {selectedForCompare ? 'In Compare' : 'Compare'}
                      </button>
                    </div>

                    {isSaved && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteSaved(unit.id)}
                        aria-label={`Delete ${unit.buildingName}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <div
                className={activeTab === 'saved' ? `space-y-6 ${activePageMotionClass}` : 'hidden'}
                aria-hidden={activeTab !== 'saved'}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                      Saved Units &amp; Benchmarks
                    </h1>
                    <p className="text-xs text-slate-500">
                      {user
                        ? `Synced to your Google account · ${savedUnits.length} saved unit${savedUnits.length === 1 ? '' : 's'}`
                        : `Stored locally on this device · Sign in to sync across mobile and desktop`}
                    </p>
                  </div>
                  {comparedUnits.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => navigateToTab('compare')}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#115E59] whitespace-nowrap cursor-pointer"
                    >
                      <Columns2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Compare Selected ({comparedUnits.length})</span>
                    </button>
                  )}
                </div>

                {/* Section 1: User's Saved Units */}
                <section className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 pb-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      Your Saved Units ({savedUnits.length})
                    </h2>
                    {comparedUnits.length === 1 && (
                      <span className="text-[11px] text-[#0F766E] font-medium">
                        Select 1 more unit to compare
                      </span>
                    )}
                  </div>

                  {savedUnits.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
                      <div className="text-sm font-bold text-slate-900">No saved units yet</div>
                      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                        Score a listing from Discover or Evaluate and tap <strong>Save Unit</strong>{' '}
                        to keep it here for side-by-side comparison.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => navigateToTab('discover', { reset: true })}
                          className="min-h-[44px] px-4 rounded-xl bg-[#0F766E] text-xs font-semibold text-white hover:bg-[#115E59] cursor-pointer"
                        >
                          Browse Discover
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateToTab('evaluate', { reset: true })}
                          className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Evaluate a Building
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {savedUnits.map((unit) => renderUnitCard(unit, true))}
                    </div>
                  )}
                </section>

                {/* Section 2: Metro Manila Reference Benchmarks */}
                {referenceBenchmarks.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Metro Manila Reference Benchmarks ({referenceBenchmarks.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setCompareIds([
                            METRO_MANILA_BENCHMARKS[0].id,
                            METRO_MANILA_BENCHMARKS[1].id,
                          ]);
                          navigateToTab('compare');
                        }}
                        className="min-h-[44px] -my-2 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold text-[#0F766E] hover:bg-teal-50 whitespace-nowrap cursor-pointer"
                      >
                        <Columns2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Compare Sample Benchmarks</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {referenceBenchmarks.map((bm) => renderUnitCard(bm, false))}
                    </div>
                  </section>
                )}
              </div>
            );
          })()}

          {/* COMPARE TAB */}
          {visitedTabs.compare && (
            <div
              className={activeTab === 'compare' ? activePageMotionClass : 'hidden'}
              aria-hidden={activeTab !== 'compare'}
            >
              <CompareView
                units={comparedUnits}
                weights={activeWeights}
                personaLabel={activePersonaLabel}
                isActive={activeTab === 'compare'}
                onSelectUnit={(unit) => {
                  setActiveEval(unit);
                  setShowEvalInputs(false);
                  navigateToTab('evaluate', { scrollTop: true });
                }}
                onRemoveFromCompare={(id) =>
                  setCompareIds((prev) => prev.filter((item) => item !== id))
                }
                onGoToSaved={() => navigateToTab('saved', { reset: true })}
                onShareComparison={() => setShareMode('compare')}
              />
            </div>
          )}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar (hidden at md+ where top nav takes over) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-4 h-16 items-center">
            {(
              [
                { id: 'discover', label: 'Discover', icon: Search },
                { id: 'evaluate', label: 'Evaluate', icon: Compass },
                { id: 'map', label: 'Map', icon: MapIcon },
                { id: 'saved', label: `Saved (${savedUnits.length})`, icon: Bookmark },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active =
                activeTab === tab.id || (tab.id === 'saved' && activeTab === 'compare');
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateToTab(tab.id, { reset: true })}
                  className={`relative min-h-[48px] h-full flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer ${
                    active ? 'text-[#0F766E]' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 h-0.5 rounded-full transition-all duration-200 ${
                      active ? 'w-8 bg-[#0F766E] opacity-100' : 'w-0 bg-transparent opacity-0'
                    }`}
                  />
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Pillar Audit & Field Override Bottom Sheet */}
        {detailPillar && activeEval && scorecard && (
          <PillarDetailSheet
            pillarKey={detailPillar}
            evaluation={activeEval}
            scorecard={scorecard}
            onUpdateOverrides={(nextOverrides: FieldOverrides) =>
              setActiveEval((curr) => (curr ? { ...curr, overrides: nextOverrides } : curr))
            }
            onUpdateUnitFields={(patch) =>
              setActiveEval((curr) => (curr ? { ...curr, ...patch } : curr))
            }
            onDeepWebVerify={
              activeEval.isBenchmark
                ? undefined
                : () => {
                    void runHazardIntelligence(activeEval, {
                      forceRefresh: true,
                      deepVerify: true,
                    }).then((res) => {
                      if (res.mode === 'deep_web_verified') {
                        showToast('Deep Verify updated spatial, web & ISP signals');
                      } else if (res.mode === 'deep_spatial_verified') {
                        showToast('Deep Spatial Verify updated terrain, OSM & building checks');
                      } else if (res.ok) {
                        showToast('Kept live Direct PH Data');
                      }
                    });
                  }
            }
            isVerifying={Boolean(evalStage)}
            onClose={() => setDetailPillar(null)}
          />
        )}

        {/* Custom Weighting Bottom Sheet */}
        {showCustomWeights && (
          <CustomWeightsSheet
            initialWeights={activeWeights}
            onApply={(w) => {
              setCustomWeights(w);
              setActivePersona('custom');
              persistPreferences('custom', w, effectiveTargetCbdId);
              showToast('Custom weights applied');
            }}
            onClose={() => setShowCustomWeights(false)}
          />
        )}

        {/* One-Tap Shareable Scorecard Summary Sheet */}
        {shareMode && (shareMode === 'compare' || (activeEval && scorecard)) && (
          <ShareScorecardSheet
            mode={shareMode}
            entries={
              shareMode === 'compare'
                ? comparedUnits.map((unit) => ({
                    unit,
                    scorecard: computeLivableScorecard(unit, activeWeights),
                  }))
                : activeEval && scorecard
                  ? [{ unit: activeEval, scorecard }]
                  : []
            }
            personaLabel={activePersonaLabel}
            onClose={() => setShareMode(null)}
            onToast={showToast}
          />
        )}

        {/* Public Launch Trust, Methodology & Privacy Sheet */}
        {trustSheetTab && (
          <TrustMethodologySheet
            initialSection={trustSheetTab}
            signedInEmail={user?.email || null}
            savedCount={savedUnits.length}
            onClearLocalData={handleClearLocalData}
            onDeleteAllCloudData={handleDeleteAllCloudData}
            onSignOut={handleSignOut}
            onClose={() => setTrustSheetTab(null)}
          />
        )}

        {/* Non-blocking Top-Center Confirmation Toast (never collides with sheets or mobile nav) */}
        {toast && (
          <div
            role="status"
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </div>
    </APIProvider>
  );
}
