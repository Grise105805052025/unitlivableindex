import React from 'react';
import type { ConfidenceLevel, ScoreTier } from '../lib/scoring';

interface ScoreGaugeProps {
  score: number;
  tier: ScoreTier;
  confidence: ConfidenceLevel;
  availablePillars: number;
  compact?: boolean;
}

export function getTierColorClasses(tier: ScoreTier) {
  switch (tier) {
    case 'Strong':
      return {
        stroke: '#059669',
        text: 'text-emerald-700',
        bar: 'bg-emerald-600',
        subtleBg: 'bg-emerald-50/70',
      };
    case 'Fair':
      return {
        stroke: '#D97706',
        text: 'text-amber-700',
        bar: 'bg-amber-500',
        subtleBg: 'bg-amber-50/70',
      };
    case 'Caution':
      return {
        stroke: '#EA580C',
        text: 'text-orange-700',
        bar: 'bg-orange-500',
        subtleBg: 'bg-orange-50/70',
      };
    case 'High Risk':
      return {
        stroke: '#DC2626',
        text: 'text-red-700',
        bar: 'bg-red-600',
        subtleBg: 'bg-red-50/70',
      };
    default:
      return {
        stroke: '#94A3B8',
        text: 'text-slate-500',
        bar: 'bg-slate-400',
        subtleBg: 'bg-slate-100',
      };
  }
}

export const ScoreGauge: React.FC<ScoreGaugeProps> = ({
  score,
  tier,
  confidence,
  availablePillars,
  compact = false,
}) => {
  const size = compact ? 88 : 136;
  const strokeWidth = compact ? 8 : 11;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;
  const colors = getTierColorClasses(tier);

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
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
            className={`font-mono font-bold tabular-nums tracking-tight text-slate-900 ${
              compact ? 'text-2xl' : 'text-4xl'
            }`}
          >
            {availablePillars > 0 ? clamped : '—'}
          </span>
          <span className="text-[11px] font-medium text-slate-500 font-mono">/ 100</span>
        </div>
      </div>

      {!compact && (
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-medium text-slate-500">Livable Index Rating</div>
          <div className={`text-xl font-bold tracking-tight ${colors.text}`}>{tier}</div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
            <span>Data Confidence: <strong className="font-semibold text-slate-800">{confidence}</strong></span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono tabular-nums">{availablePillars}/5 pillars verified</span>
          </div>
        </div>
      )}
    </div>
  );
};
