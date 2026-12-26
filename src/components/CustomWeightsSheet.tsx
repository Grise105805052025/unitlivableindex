import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PERSONA_PRESETS, type PillarWeights, normalizeWeights } from '../lib/scoring';

interface CustomWeightsSheetProps {
  initialWeights: PillarWeights;
  onApply: (weights: PillarWeights) => void;
  onClose: () => void;
}

const SLIDER_META: Array<{ key: keyof PillarWeights; label: string; sub: string }> = [
  { key: 'w1', label: 'S1 · Value for Money', sub: 'Unit PHP/sqm vs barangay median' },
  { key: 'w2', label: 'S2 · Accessibility & Traffic', sub: 'Transit hubs, rush-hour Traffic Tax & Fiber' },
  { key: 'w3', label: 'S3 · Hazards & Safety', sub: 'Flood, active fault, outages & 24/7 street life' },
  { key: 'w4', label: 'S4 · Amenities & Walkability', sub: '15-min essentials, grocery tier & parks' },
  { key: 'w5', label: 'S5 · Building Sentiment', sub: 'Recency reviews, elevator/pest/Airbnb flags' },
];

export const CustomWeightsSheet: React.FC<CustomWeightsSheetProps> = ({
  initialWeights,
  onApply,
  onClose,
}) => {
  const [raw, setRaw] = useState<Record<keyof PillarWeights, number>>({
    w1: Math.round(initialWeights.w1 * 100),
    w2: Math.round(initialWeights.w2 * 100),
    w3: Math.round(initialWeights.w3 * 100),
    w4: Math.round(initialWeights.w4 * 100),
    w5: Math.round(initialWeights.w5 * 100),
  });

  const normalized = normalizeWeights({
    w1: raw.w1,
    w2: raw.w2,
    w3: raw.w3,
    w4: raw.w4,
    w5: raw.w5,
  });

  const applyPreset = (w: PillarWeights) => {
    setRaw({
      w1: Math.round(w.w1 * 100),
      w2: Math.round(w.w2 * 100),
      w3: Math.round(w.w3 * 100),
      w4: Math.round(w.w4 * 100),
      w5: Math.round(w.w5 * 100),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-3 px-5 border-b border-slate-100">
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

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {Object.values(PERSONA_PRESETS).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.weights)}
                className="min-h-[36px] px-3 rounded-lg bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors"
              >
                {preset.shortLabel}
              </button>
            ))}
          </div>

          <div className="space-y-3.5">
            {SLIDER_META.map((item) => {
              const pct = Math.round(normalized[item.key] * 100);
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">{item.label}</span>
                      <span className="text-slate-500 ml-1.5 hidden sm:inline">· {item.sub}</span>
                    </div>
                    <span className="font-mono font-bold tabular-nums text-[#0F766E]">{pct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={5}
                    value={raw[item.key]}
                    onChange={(e) => setRaw((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))}
                    className="w-full accent-[#0F766E] h-2 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 pb-safe">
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
