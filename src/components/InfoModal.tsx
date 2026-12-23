// src/components/InfoModal.tsx
// Accessible modal documenting scientific mechanism, quaternion slerp math, citations, and keyboard shortcuts.

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { KEYBOARD_SHORTCUTS, REFERENCES } from '../config';

interface InfoModalProps {
  open: boolean;
  onClose: () => void;
}

export function InfoModal({ open, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-lg bg-[#121822] border border-slate-700 shadow-2xl p-5 sm:p-6 text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <h2 id="info-modal-title" className="text-lg font-semibold text-white">
              SpCas9 Conformational Atlas
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Structural basis, quaternion slerp kinematics, and keyboard controls
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close information modal"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-5 text-sm leading-relaxed">
          <section>
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide mb-1.5">
              Conformational Activation &amp; Quaternion Slerp
            </h3>
            <p className="text-[13px] text-slate-300">
              Upon binding a guide RNA (<span className="font-mono-data">4ZT0</span>),
              <em> Streptococcus pyogenes</em> Cas9 opens its central nucleic-acid channel.
              Engagement of the <span className="font-mono-data">5&apos;-NGG-3&apos;</span> PAM
              by the PI domain (<span className="font-mono-data">4UN3</span>) pauses 1D DNA
              diffusion and seeds R-loop unwinding (<span className="font-mono-data">5F9R</span>).
              After REC3 verifies PAM-distal pairing (<span className="font-mono-data">6O0X</span>,
              precatalytic checkpoint), the HNH nuclease swings ~34 Å (~140° counter-clockwise)
              along its flexible L1/L2 linkers to dock
              <span className="font-mono-data"> His840</span> over the target strand
              (<span className="font-mono-data">6O0Y</span>, postcatalytic state), before relaxing
              into the cleaved product state (<span className="font-mono-data">6O0Z</span>). Transitions use shortest-path
              spherical linear quaternion interpolation (<span className="font-mono-data">slerp</span>)
              to avoid gimbal lock and preserve physically plausible rigid-body arcs.
            </p>
            <p className="text-[12px] text-slate-400 mt-2">
              Note: This interactive scene renders stylized procedural domain geometry driven by
              curated rigid-body quaternions in <span className="font-mono-data">states.json</span>{' '}
              (with <span className="font-mono-data">6O0X</span> staged along the transition arc for
              smooth scrubbing). Run <span className="font-mono-data">scripts/fetch_pdb.py</span> and{' '}
              <span className="font-mono-data">scripts/build_states.py</span> to compute Kabsch
              superpositions directly from RCSB PDB atomic coordinates.
            </p>
          </section>

          <section>
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide mb-2">
              Keyboard Shortcuts
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
              {KEYBOARD_SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="flex items-center justify-between gap-3 py-1 border-b border-slate-800/70"
                >
                  <span className="text-slate-300">{sc.action}</span>
                  <kbd className="font-mono-data text-[11px] px-1.5 py-0.5 rounded bg-[#0B0F16] border border-slate-700 text-slate-100 whitespace-nowrap shrink-0">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide mb-2">
              Primary Structural References
            </h3>
            <ul className="space-y-2 text-xs text-slate-400">
              {REFERENCES.map((ref) => (
                <li key={ref.pdb} className="leading-snug">
                  <span className="font-mono-data text-slate-200 font-medium mr-2">
                    {ref.pdb}
                  </span>
                  {ref.citation}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
