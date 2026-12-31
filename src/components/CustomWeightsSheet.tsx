import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PERSONA_PRESETS, type PillarWeights, normalizeWeights } from '../lib/scoring';

interface CustomWeightsSheetProps {
  initialWeights: PillarWeights;
  onApply: (weights: PillarWeights) => void;
  onClose: () => void;
}

const SLIDER_META: Array<{ key: keyof PillarWeights; label: string; sub: string; dotClass: string }> = [
  { key: 'w1', label: 'S1 · Value for Money', sub: 'Unit ₱/sqm vs barangay median', dotClass: 'bg-[#0F766E]' },
  { key: 'w2', label: 'S2 · Accessibility & Mobility', sub: 'Transit hub, Sakay.ph routes & rush-hour commute', dotClass: 'bg-sky-600' },
  { key: 'w3', label: 'S3 · Hazards & Safety', sub: 'Flood, active fault, fire risk, outages & 24/7 life', dotClass: 'bg-amber-500' },
  { key: 'w4', label: 'S4 · Amenities & Walkability', sub: '7 daily anchors, grocery tier, hospital & gym', dotClass: 'bg-emerald-500' },
  { key: 'w5', label: 'S5 · Building Sentiment', sub: 'Recency reviews, elevator/pest/Airbnb flags', dotClass: 'bg-violet-500' },
  { key: 'w6', label: 'S6 · Digital Connectivity', sub: 'Fiber ISP redundancy & indoor mobile signal', dotClass: 'bg-cyan-500' },
];

export const CustomWeightsSheet: React.FC<CustomWeightsSheetProps> = ({
  initialWeights,
  onApply,
  onClose,
}) => {
  const initNorm = normalizeWeights(initialWeights);
  const [raw, setRaw] = useState<Record<keyof PillarWeights, number>>({
    w1: Math.round(initNorm.w1 * 100),
    w2: Math.round(initNorm.w2 * 100),
    w3: Math.round(initNorm.w3 * 100),
    w4: Math.round(initNorm.w4 * 100),
    w5: Math.round(initNorm.w5 * 100),
    w6: Math.round(initNorm.w6 * 100),
  });

  const normalized = normalizeWeights({
    w1: raw.w1,
    w2: raw.w2,
    w3: raw.w3,
    w4: raw.w4,
    w5: raw.w5,
    w6: raw.w6,
  });

  const applyPreset = (w: PillarWeights) => {
    setRaw({
      w1: Math.round(w.w1 * 100),
      w2: Math.round(w.w2 * 100),
      w3: Math.round(w.w3 * 100),
      w4: Math.round(w.w4 * 100),
      w5: Math.round(w.w5 * 100),
      w6: Math.round(w.w6 * 100),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-3 px-5 border-b border-slate-100 shrink-0">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Custom Pillar Weights</h2>
              <p className="text-xs text-slate-500">Auto-normalized to 100% total weight.</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close custom weights"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto scrollbar-subtle flex-1">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500">Presets</div>
            <div className="flex flex-wrap gap-1.5">
              {Object.values(PERSONA_PRESETS).map((preset) => {
                const isActivePreset =
                  Math.abs(normalized.w1 - preset.weights.w1) < 0.015 &&
                  Math.abs(normalized.w2 - preset.weights.w2) < 0.015 &&
                  Math.abs(normalized.w3 - preset.weights.w3) < 0.015 &&
                  Math.abs(normalized.w4 - preset.weights.w4) < 0.015 &&
                  Math.abs(normalized.w5 - preset.weights.w5) < 0.015 &&
                  Math.abs(normalized.w6 - preset.weights.w6) < 0.015;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActivePreset}
                    onClick={() => applyPreset(preset.weights)}
                    className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isActivePreset
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Proportional Stacked Weight Bar */}
          {(() => {
            const segs = [
              { key: 'w1', pct: normalized.w1 * 100, fill: 'fill-[#0F766E]' },
              { key: 'w2', pct: normalized.w2 * 100, fill: 'fill-sky-600' },
              { key: 'w3', pct: normalized.w3 * 100, fill: 'fill-amber-500' },
              { key: 'w4', pct: normalized.w4 * 100, fill: 'fill-emerald-500' },
              { key: 'w5', pct: normalized.w5 * 100, fill: 'fill-violet-500' },
              { key: 'w6', pct: normalized.w6 * 100, fill: 'fill-cyan-500' },
            ];
            let acc = 0;
            return (
              <svg
                className="h-2 w-full block rounded-full overflow-hidden"
                viewBox="0 0 100 6"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <rect x="0" y="0" width="100" height="6" className="fill-slate-100" />
                {segs.map((seg) => {
                  const x = acc;
                  acc += seg.pct;
                  return (
                    <rect
                      key={seg.key}
                      x={x}
                      y="0"
                      width={Math.max(0, seg.pct)}
                      height="6"
                      className={seg.fill}
                    />
                  );
                })}
              </svg>
            );
          })()}

          <div className="space-y-1.5">
            {SLIDER_META.map((item) => {
              const pct = Math.round(normalized[item.key] * 100);
              return (
                <div key={item.key} className="space-y-0.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${item.dotClass}`} aria-hidden="true" />
                      <span className="font-semibold text-slate-900">{item.label}</span>
                      <span className="text-slate-500 hidden sm:inline truncate">· {item.sub}</span>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#0F766E] shrink-0">{pct}%</span>
                  </div>
                  <div className="min-h-[44px] flex items-center">
                    <input
                      type="range"
                      aria-label={item.label}
                      min={0}
                      max={60}
                      step={5}
                      value={raw[item.key]}
                      onChange={(e) => setRaw((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))}
                      className="w-full accent-[#0F766E] h-2 cursor-pointer"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-5 pt-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(normalized);
              onClose();
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-[#115E59]"
          >
            Apply Weights
          </button>
        </div>
      </div>
    </div>
  );
};
