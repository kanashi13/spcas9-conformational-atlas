// src/components/LegendDrawer.tsx
// Accessible slide-out Domain Legend & Structural Inspector with residue ranges and layer visibility toggles.

import { X, Eye, EyeOff } from 'lucide-react';
import type { Cas9StateDefinition, LayerId } from '../core/types';
import { DOMAIN_DESCRIPTORS, getDomainDescriptor } from '../core/DomainRegistry';

interface LegendDrawerProps {
  open: boolean;
  visibility: Record<LayerId, boolean>;
  selectedLayer: LayerId | null;
  activeState: Cas9StateDefinition;
  onClose: () => void;
  onToggleVisibility: (id: LayerId) => void;
  onSelectLayer: (id: LayerId | null) => void;
}

export function LegendDrawer({
  open,
  visibility,
  selectedLayer,
  activeState,
  onClose,
  onToggleVisibility,
  onSelectLayer,
}: LegendDrawerProps) {
  if (!open) return null;

  const selectedDesc = selectedLayer ? getDomainDescriptor(selectedLayer) : null;

  return (
    <aside
      aria-label="Domain legend and inspector"
      className="fixed top-14 right-3 max-h-[calc(100vh-296px)] z-30 w-[min(308px,calc(100vw-24px))] rounded-lg bg-[#111722]/96 border border-slate-700/75 shadow-2xl flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-white">Domains &amp; Legend</h2>
          <p className="text-[11px] text-slate-400">
            Click a domain to isolate or inspect residues
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close legend drawer"
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Active state structural summary */}
      <div className="px-4 py-2.5 border-b border-slate-800/80 bg-[#0D121A]">
        <div className="text-[11px] font-mono-data text-slate-300">
          {activeState.id} · {activeState.title}
        </div>
        <p className="text-[11.5px] leading-relaxed text-slate-400 mt-1">
          {activeState.summary}
        </p>
      </div>

      {/* Domain list */}
      <div className="overflow-y-auto px-2 py-2 flex flex-col gap-0.5">
        {DOMAIN_DESCRIPTORS.map((desc) => {
          const isVisible = visibility[desc.id];
          const isSelected = selectedLayer === desc.id;
          return (
            <div
              key={desc.id}
              className={`flex items-center gap-2 px-2 py-1.5 rounded border transition-colors ${
                isSelected
                  ? 'bg-[#1D283A] border-slate-600'
                  : 'border-transparent hover:bg-slate-800/50'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectLayer(isSelected ? null : desc.id)}
                aria-pressed={isSelected}
                className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
              >
                <span
                  className="w-3 h-3 rounded-sm shrink-0 border border-white/15"
                  style={{ backgroundColor: desc.color }}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {desc.shortName}
                  </div>
                  <div className="text-[10.5px] font-mono-data text-slate-400 truncate">
                    {desc.residueLabel}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleVisibility(desc.id)}
                aria-label={`${isVisible ? 'Hide' : 'Show'} ${desc.name}`}
                aria-pressed={isVisible}
                className={`p-1.5 rounded transition-colors shrink-0 ${
                  isVisible
                    ? 'text-slate-300 hover:text-white hover:bg-slate-700/70'
                    : 'text-slate-600 hover:text-slate-300 hover:bg-slate-800'
                }`}
              >
                {isVisible ? (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Selected domain inspector details */}
      {selectedDesc && (
        <div className="px-4 py-3 border-t border-slate-800 bg-[#0D121A] text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-semibold text-white">{selectedDesc.name}</span>
            <span className="text-[10.5px] text-slate-400">{selectedDesc.lobe}</span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-slate-300 mt-1">
            {selectedDesc.role}
          </p>
          {selectedDesc.keyResidues && (
            <p className="text-[11px] font-mono-data text-slate-400 mt-1.5">
              Key residues: {selectedDesc.keyResidues}
            </p>
          )}
          <button
            type="button"
            onClick={() => onSelectLayer(null)}
            className="mt-2 text-[11px] text-slate-300 underline hover:text-white"
          >
            Clear isolation
          </button>
        </div>
      )}
    </aside>
  );
}
