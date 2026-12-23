// src/components/ControlDock.tsx
// Collapsible unified bottom control dock with 7 PDB state selectors, quaternion slerp scrubber,
// Play/Pause, 4UN3<->6O0Y compare sweep, 1D DNA slide control, and live tabular telemetry.

import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  ArrowLeftRight,
  Crosshair,
  MoveHorizontal,
  RotateCcw,
} from 'lucide-react';
import type { Cas9StateDefinition } from '../core/types';
import type { RenderStyle } from '../three/Cas9Model';
import type { SceneTelemetry } from '../three/Scene';
import { APP_CONFIG } from '../config';

interface ControlDockProps {
  states: Cas9StateDefinition[];
  telemetry: SceneTelemetry;
  collapsed: boolean;
  cameraFocus: 'overview' | 'hnh' | 'pam';
  renderStyle: RenderStyle;
  onToggleCollapse: () => void;
  onSelectState: (index: number) => void;
  onScrub: (progress: number) => void;
  onTogglePlay: () => void;
  onToggleCheckpointSweep: () => void;
  onToggleSlide: () => void;
  onResetSlide: () => void;
  onToggleHnhCamera: () => void;
  onChangeRenderStyle: (style: RenderStyle) => void;
}

export function ControlDock({
  states,
  telemetry,
  collapsed,
  cameraFocus,
  renderStyle,
  onToggleCollapse,
  onSelectState,
  onScrub,
  onTogglePlay,
  onToggleCheckpointSweep,
  onToggleSlide,
  onResetSlide,
  onToggleHnhCamera,
  onChangeRenderStyle,
}: ControlDockProps) {
  const activeState = states[telemetry.stateIndex] ?? states[0];
  const isSweeping =
    telemetry.playing &&
    telemetry.loopRange !== null &&
    telemetry.loopRange[0] === APP_CONFIG.checkpointIndex &&
    telemetry.loopRange[1] === APP_CONFIG.postCatalyticIndex;

  const slideButtonLabel = telemetry.slidePausedOnPam
    ? 'Resume past PAM'
    : telemetry.slideActive
      ? 'Stop Slide'
      : '1D Slide';

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(960px, calc(100vw - 24px))' }}
    >
      {/* Collapse / expand handle tab */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-controls="spcas9-control-dock"
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 rounded-t-md bg-[#121822] border border-b-0 border-slate-700/70 text-[12px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {!collapsed && (
        <section
          id="spcas9-control-dock"
          aria-label="SpCas9 conformational controls"
          className="pointer-events-auto w-full rounded-lg bg-[#111722]/95 border border-slate-700/70 shadow-2xl px-3.5 py-3 sm:px-4 sm:py-3 flex flex-col gap-2.5"
        >
          {/* Active state context line (clean unboxed metadata) */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
              <span className="font-mono-data font-semibold text-slate-100">
                {activeState.id}
              </span>
              <span className="text-slate-300 font-medium truncate">
                {activeState.title}
              </span>
              <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-slate-400 font-mono-data hidden sm:inline">
                {activeState.method}, {activeState.resolution.toFixed(2)} Å
              </span>
            </div>

            <div className="flex items-center gap-x-2.5 text-slate-400 font-mono-data text-[11px] shrink-0">
              <span
                data-testid="hnh-angle-readout"
                className="text-slate-200"
              >
                HNH {telemetry.hnhAngleDeg.toFixed(1)}°
              </span>
              <span aria-hidden="true">·</span>
              <span data-testid="slide-bp-readout">
                DNA {telemetry.slideBpOffset >= 0 ? '+' : ''}
                {telemetry.slideBpOffset.toFixed(1)} bp
              </span>
              {telemetry.slidePausedOnPam && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="pam-status"
                    className="text-[#F4A63B] font-semibold"
                  >
                    Paused on PAM (NGG)
                  </span>
                </>
              )}
              {!telemetry.slidePausedOnPam && telemetry.slideActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="pam-status"
                    className="text-sky-300 font-medium"
                  >
                    Scanning
                  </span>
                </>
              )}
            </div>
          </div>

          {/* 7-state PDB selector row (scrollable on narrow mobile) */}
          <div
            role="group"
            aria-label="Conformational states"
            className="flex items-center gap-1 overflow-x-auto pb-0.5"
          >
            {states.map((s) => {
              const isActive = telemetry.stateIndex === s.index;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectState(s.index)}
                  aria-pressed={isActive}
                  aria-label={`State ${s.index + 1}: ${s.id} ${s.title}`}
                  className={`flex-1 min-w-[78px] px-2.5 py-1.5 rounded border text-left transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#202B3D] border-[#DF6C4E] text-white'
                      : 'bg-[#0C1119]/70 border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-data text-[11px] font-semibold">
                      {s.id}
                    </span>
                    <span className="font-mono-data text-[10px] text-slate-500">
                      {s.index + 1}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5 truncate">
                    {s.label}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Continuous quaternion slerp scrubber */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <label htmlFor="cycle-scrubber" className="font-medium">
                Conformational Slerp Scrubber
              </label>
              <span className="font-mono-data text-[11px]">
                {telemetry.progress.toFixed(2)} / {states.length - 1}
              </span>
            </div>
            <div className="relative flex items-center">
              <input
                id="cycle-scrubber"
                type="range"
                min={0}
                max={states.length - 1}
                step={0.01}
                value={telemetry.progress}
                onChange={(e) => onScrub(Number(e.target.value))}
                aria-valuemin={0}
                aria-valuemax={states.length - 1}
                aria-valuenow={Number(telemetry.progress.toFixed(2))}
                aria-valuetext={`${activeState.id} ${activeState.label}, HNH ${telemetry.hnhAngleDeg.toFixed(0)} degrees`}
                className="atlas-range"
              />
            </div>
          </div>

          {/* Primary action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-pressed={telemetry.playing && !isSweeping}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#DF6C4E] text-[#0E131B] hover:bg-[#E97D61] transition-colors whitespace-nowrap shrink-0"
              >
                {telemetry.playing ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Play Cycle</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleCheckpointSweep}
                aria-pressed={isSweeping}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isSweeping
                    ? 'bg-[#202B3D] border-[#DF6C4E] text-white'
                    : 'bg-[#0E141E] border-slate-700 text-slate-200 hover:border-slate-500 hover:text-white'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>4UN3 ↔ 6O0Y</span>
              </button>

              <button
                type="button"
                onClick={onToggleSlide}
                aria-pressed={telemetry.slideActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  telemetry.slidePausedOnPam
                    ? 'bg-[#332714] border-[#F4A63B] text-[#FFD275]'
                    : telemetry.slideActive
                      ? 'bg-[#172838] border-sky-400/70 text-sky-200'
                      : 'bg-[#0E141E] border-slate-700 text-slate-200 hover:border-slate-500 hover:text-white'
                }`}
              >
                <MoveHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{slideButtonLabel}</span>
              </button>

              {(telemetry.slideActive || Math.abs(telemetry.slideBpOffset) > 0.2) && (
                <button
                  type="button"
                  onClick={onResetSlide}
                  aria-label="Reset DNA slide position to PAM"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-700 bg-[#0E141E] text-xs text-slate-300 hover:text-white hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Center DNA</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Molecular representation"
                className="flex items-center p-0.5 rounded border border-slate-700/80 bg-[#0B0F16]"
              >
                {(['hybrid', 'surface', 'ribbons'] as RenderStyle[]).map((style) => {
                  const active = renderStyle === style;
                  const label = style === 'hybrid' ? 'Hybrid' : style === 'surface' ? 'Surface' : 'Ribbons';
                  return (
                    <button
                      key={style}
                      type="button"
                      onClick={() => onChangeRenderStyle(style)}
                      aria-pressed={active}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#202B3D] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onToggleHnhCamera}
                aria-pressed={cameraFocus === 'hnh'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  cameraFocus === 'hnh'
                    ? 'bg-[#202B3D] border-[#DF6C4E] text-white'
                    : 'bg-[#0E141E] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                <span>HNH Focus</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
