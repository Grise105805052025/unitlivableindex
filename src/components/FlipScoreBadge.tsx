import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { DiscoverCompletenessState } from '../lib/listings';
import type { PillarKey } from '../lib/scoring';

interface FlipScoreBadgeProps {
  score: number | null;
  completeness: DiscoverCompletenessState;
  coveredCount: number;
  isVisible: boolean;
  /** Changes on each fresh search so visible cached cards also run a crisp reveal flip */
  revealGeneration: number;
}

function getScoreTextColor(score: number | null): string {
  if (score === null) return 'text-slate-400';
  if (score >= 80) return 'text-emerald-700';
  if (score >= 65) return 'text-[#0F766E]';
  if (score >= 50) return 'text-amber-700';
  return 'text-rose-700';
}

function getPillarSegmentColor(score: number | null): string {
  if (score === null) return 'bg-slate-100 border border-dashed border-slate-300';
  if (score >= 80) return 'bg-emerald-500';
  if (score >= 65) return 'bg-[#0F766E]';
  if (score >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function FlipScoreBadge({
  score,
  completeness,
  coveredCount,
  isVisible,
  revealGeneration,
}: FlipScoreBadgeProps) {
  const [displayValue, setDisplayValue] = useState<number>(() =>
    score !== null ? score : 68
  );
  const [animPhase, setAnimPhase] = useState<'idle' | 'rolling' | 'settling'>('idle');
  const [tickKey, setTickKey] = useState(0);

  const lastRevealedSigRef = useRef<string>('');
  const rollingValueRef = useRef<number>(score !== null ? score : 64);

  // Live continuous digit flip while visible and actively calculating
  useEffect(() => {
    if (completeness !== 'calculating' || !isVisible) {
      return;
    }
    if (prefersReducedMotion()) {
      setAnimPhase('idle');
      return;
    }

    setAnimPhase('rolling');
    const stepValues = [58, 72, 64, 81, 69, 76, 63, 79, 71, 66];
    let idx = Math.floor(Math.random() * stepValues.length);
    const interval = window.setInterval(() => {
      idx = (idx + 1) % stepValues.length;
      const nextVal = stepValues[idx];
      rollingValueRef.current = nextVal;
      setDisplayValue(nextVal);
      setTickKey((k) => k + 1);
    }, 115);

    return () => window.clearInterval(interval);
  }, [completeness, isVisible]);

  // Crisp deceleration roll -> settle flip whenever a visible card receives/reveals a score
  useEffect(() => {
    if (completeness === 'calculating') return;
    if (score === null) {
      setAnimPhase('idle');
      return;
    }

    const revealSig = `${revealGeneration}:${completeness}:${score}`;
    if (!isVisible) {
      setDisplayValue(score);
      setAnimPhase('idle');
      return;
    }

    if (lastRevealedSigRef.current === revealSig) {
      setDisplayValue(score);
      return;
    }

    lastRevealedSigRef.current = revealSig;

    if (prefersReducedMotion()) {
      setDisplayValue(score);
      setAnimPhase('idle');
      return;
    }

    const startVal =
      Math.abs(rollingValueRef.current - score) >= 6
        ? rollingValueRef.current
        : Math.max(20, Math.min(95, score + (score >= 70 ? -14 : 14)));

    const steps = 4;
    const timers: number[] = [];
    setAnimPhase('rolling');

    for (let step = 1; step <= steps; step++) {
      const progress = step / steps;
      // Ease-out step interpolation toward final score
      const eased = 1 - Math.pow(1 - progress, 2);
      const val =
        step === steps
          ? score
          : Math.max(0, Math.min(100, Math.round(startVal + (score - startVal) * eased)));
      const delay = step * 75;

      const t = window.setTimeout(() => {
        rollingValueRef.current = val;
        setDisplayValue(val);
        setTickKey((k) => k + 1);
        setAnimPhase(step === steps ? 'settling' : 'rolling');
      }, delay);
      timers.push(t);
    }

    const clearTimer = window.setTimeout(() => {
      setAnimPhase('idle');
    }, steps * 75 + 280);
    timers.push(clearTimer);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [score, completeness, isVisible, revealGeneration]);

  const isComplete = completeness === 'complete';
  const isCalculating = completeness === 'calculating';
  const isEstimated = completeness === 'estimated';

  const formattedNumber = isCalculating
    ? String(displayValue).padStart(2, '0')
    : score !== null
      ? `${isEstimated ? '~' : ''}${displayValue}`
      : '—';

  const animClass =
    animPhase === 'rolling'
      ? 'animate-digit-flip'
      : animPhase === 'settling'
        ? 'animate-digit-settle'
        : '';

  return (
    <div className="flex flex-col items-end shrink-0 text-right select-none">
      <div className="h-7 flex items-baseline justify-end overflow-hidden">
        <span
          key={tickKey}
          className={`inline-block font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none tracking-tight ${
            isCalculating ? 'text-slate-400' : getScoreTextColor(score)
          } ${animClass}`}
        >
          {formattedNumber}
        </span>
      </div>

      {isComplete ? (
        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Complete · 6/6</span>
        </span>
      ) : isEstimated ? (
        <span className="mt-1 text-[11px] font-medium text-slate-500 whitespace-nowrap">
          Est. · {coveredCount}/6
        </span>
      ) : isCalculating ? (
        <span className="mt-1 text-[11px] font-medium text-slate-400 whitespace-nowrap">
          Estimating…
        </span>
      ) : (
        <span className="mt-1 text-[11px] font-medium text-slate-400 whitespace-nowrap">
          Tap to audit
        </span>
      )}
    </div>
  );
}

interface PillarCoverageStripProps {
  completeness: DiscoverCompletenessState;
  pillars: Record<PillarKey, number | null>;
  hideSubtext?: boolean;
}

const PILLAR_SHORT_LABELS: Record<PillarKey, string> = {
  S1: 'Value',
  S2: 'Mobility',
  S3: 'Hazards',
  S4: 'Amenities',
  S5: 'Reviews',
  S6: 'Fiber',
};

const PILLAR_ORDER: PillarKey[] = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'];

export function PillarCoverageStrip({
  completeness,
  pillars,
  hideSubtext = false,
}: PillarCoverageStripProps) {
  const isComplete = completeness === 'complete';
  const isCalculating = completeness === 'calculating';

  return (
    <div className="space-y-1.5 pt-0.5">
      <div
        className="grid grid-cols-6 gap-1.5"
        aria-label={
          isComplete
            ? 'All 6 livability pillars verified'
            : isCalculating
              ? 'Calculating free livability preview pillars'
              : '4 of 6 free livability pillars estimated; S4 Amenities and S5 Reviews verified on tap'
        }
      >
        {PILLAR_ORDER.map((key) => {
          const val = pillars[key];
          const isPendingPreviewPillar =
            isCalculating && (key === 'S2' || key === 'S3' || key === 'S6') && val === null;
          return (
            <div
              key={key}
              title={
                val !== null
                  ? `${key} ${PILLAR_SHORT_LABELS[key]}: ${val}/100`
                  : `${key} ${PILLAR_SHORT_LABELS[key]}: verified on full audit`
              }
              className="flex flex-col items-center gap-1 min-w-0"
            >
              <div
                className={`h-1.5 w-full rounded-full transition-colors ${
                  isPendingPreviewPillar
                    ? 'bg-slate-200 animate-pulse'
                    : getPillarSegmentColor(val)
                }`}
              />
              <span className="text-[10px] font-medium text-slate-400 leading-none tracking-tight">
                {key}
              </span>
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums leading-none ${
                  val !== null
                    ? 'text-slate-700'
                    : isPendingPreviewPillar
                      ? 'text-slate-300 animate-pulse'
                      : 'text-slate-300'
                }`}
              >
                {val !== null ? val : '—'}
              </span>
            </div>
          );
        })}
      </div>

      {!hideSubtext &&
        (isCalculating ? (
          <p className="text-[11px] leading-snug text-slate-400">
            Checking transit, hazards &amp; fiber…
          </p>
        ) : !isComplete ? (
          <p className="text-[11px] leading-snug text-slate-400">
            {pillars.S1 === null
              ? 'Enter floor area on tap for S1 · S4 Amenities & S5 Reviews on tap'
              : 'S4 Amenities & S5 Reviews verified on tap'}
          </p>
        ) : null)}
    </div>
  );
}
