import React from 'react';
import { getScoreTier, type ConfidenceLevel, type ScoreTier } from '../lib/scoring';

interface ScoreGaugeProps {
  score: number;
  tier: ScoreTier;
  confidence: ConfidenceLevel;
  availablePillars: number;
  totalPillars?: number;
  compact?: boolean;
  personaLabel?: string;
}

export function getTierColorClasses(tier: ScoreTier) {
  switch (tier) {
    case 'Strong':
      return {
        stroke: '#059669',
        text: 'text-emerald-700',
        bar: 'bg-emerald-600',
        barFill: 'fill-emerald-600',
        dot: 'bg-emerald-500',
        subtleBg: 'bg-emerald-50/70',
      };
    case 'Good':
      return {
        stroke: '#0F766E',
        text: 'text-[#0F766E]',
        bar: 'bg-[#0F766E]',
        barFill: 'fill-[#0F766E]',
        dot: 'bg-[#0F766E]',
        subtleBg: 'bg-teal-50/70',
      };
    case 'Fair':
      return {
        stroke: '#D97706',
        text: 'text-amber-700',
        bar: 'bg-amber-500',
        barFill: 'fill-amber-500',
        dot: 'bg-amber-500',
        subtleBg: 'bg-amber-50/70',
      };
    case 'Weak':
      return {
        stroke: '#E11D48',
        text: 'text-rose-700',
        bar: 'bg-rose-600',
        barFill: 'fill-rose-600',
        dot: 'bg-rose-500',
        subtleBg: 'bg-rose-50/70',
      };
    default:
      return {
        stroke: '#94A3B8',
        text: 'text-slate-500',
        bar: 'bg-slate-400',
        barFill: 'fill-slate-300',
        dot: 'bg-slate-400',
        subtleBg: 'bg-slate-100',
      };
  }
}

export function getScoreBarFillClass(score: number | null): string {
  return getTierColorClasses(getScoreTier(score)).barFill;
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  tier,
  confidence,
  availablePillars,
  totalPillars = 6,
  compact = false,
  personaLabel,
}) => {
  const viewSize = 120;
  const strokeWidth = compact ? 10 : 10;
  const radius = (viewSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;
  const colors = getTierColorClasses(tier);

  return (
    <div className="flex items-center gap-3.5 sm:gap-4">
      <div
        className={`relative shrink-0 ${
          compact ? 'w-[84px] h-[84px]' : 'w-[104px] h-[104px] sm:w-[132px] sm:h-[132px]'
        }`}
      >
        <svg
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          className="w-full h-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={viewSize / 2}
            cy={viewSize / 2}
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={viewSize / 2}
            cy={viewSize / 2}
            r={radius}
            fill="none"
            stroke={colors.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-300 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className={`font-mono font-bold tabular-nums tracking-tight text-slate-900 leading-none ${
              compact ? 'text-2xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            {availablePillars > 0 ? clamped : '—'}
          </span>
          <span className="text-[11px] font-medium text-slate-500 font-mono mt-0.5">/ 100</span>
        </div>
      </div>

      {!compact && (
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="text-xs font-medium text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span>
              <span className="whitespace-nowrap">UN?T</span> Score
            </span>
            {personaLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-700">{personaLabel}</span>
              </>
            )}
          </div>
          <div className={`text-xl font-bold tracking-tight leading-tight ${colors.text}`}>
            {tier}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: totalPillars }, (_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 w-2.5 rounded-full ${
                      idx < availablePillars ? 'bg-[#0F766E]' : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700">
                {availablePillars}/{totalPillars}
              </span>
            </div>
            <div className="text-xs text-slate-600">
              Confidence: <strong className="font-semibold text-slate-800">{confidence}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
