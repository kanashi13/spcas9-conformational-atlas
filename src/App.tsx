// src/App.tsx
// Top-level SpCas9 Conformational Atlas orchestrating data load, 3D scene ref, keyboard shortcuts, and HUD.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Layers, RotateCcw, HelpCircle } from 'lucide-react';
import type { LayerId, StatesDataset } from './core/types';
import { createDefaultVisibility } from './core/DomainRegistry';
import { scrubTo, selectStateIndex } from './core/StateMachine';
import { resetSlide, startOrResumeSlide } from './core/SlideSim';
import { APP_CONFIG } from './config';
import type { Cas9SceneController, SceneTelemetry } from './three/Scene';
import type { RenderStyle } from './three/Cas9Model';
import { ViewportCanvas } from './components/ViewportCanvas';
import { ControlDock } from './components/ControlDock';
import { LegendDrawer } from './components/LegendDrawer';
import { InfoModal } from './components/InfoModal';

const INITIAL_TELEMETRY: SceneTelemetry = {
  progress: APP_CONFIG.defaultStateIndex,
  stateIndex: APP_CONFIG.defaultStateIndex,
  stateId: '4UN3',
  hnhAngleDeg: 0,
  hnhRotationDeg: 0,
  rLoopOpen: 0.35,
  cleavageState: 0,
  playing: false,
  loopRange: null,
  slideActive: false,
  slideBpOffset: 0,
  slidePausedOnPam: false,
  pamLockStrength: 1,
};

export default function App() {
  const [dataset, setDataset] = useState<StatesDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [telemetry, setTelemetry] = useState<SceneTelemetry>(INITIAL_TELEMETRY);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [visibility, setVisibility] = useState<Record<LayerId, boolean>>(createDefaultVisibility);
  const [selectedLayer, setSelectedLayer] = useState<LayerId | null>(null);
  const [cameraFocus, setCameraFocus] = useState<'overview' | 'hnh' | 'pam'>('overview');
  const [renderStyle, setRenderStyle] = useState<RenderStyle>('hybrid');

  const controllerRef = useRef<Cas9SceneController | null>(null);

  // Fetch precomputed states.json from local public/data/ (works offline after first load)
  useEffect(() => {
    let cancelled = false;
    fetch(APP_CONFIG.statesUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<StatesDataset>;
      })
      .then((data) => {
        if (!cancelled) setDataset(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleControllerReady = useCallback((ctrl: Cas9SceneController | null) => {
    controllerRef.current = ctrl;
  }, []);

  const handleSelectLayer = useCallback((id: LayerId | null) => {
    setSelectedLayer(id);
    controllerRef.current?.setSelectedLayer(id);
    if (id !== null) {
      setLegendOpen(true);
    }
  }, []);

  const handleToggleVisibility = useCallback((id: LayerId) => {
    setVisibility((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      controllerRef.current?.setLayerVisibility(next);
      return next;
    });
  }, []);

  const handleSelectState = useCallback(
    (index: number) => {
      const ctrl = controllerRef.current;
      if (!ctrl || !dataset) return;
      // Stop active DNA slide when explicitly jumping conformational states
      const slide = ctrl.getSlideState();
      if (slide.active || slide.pausedOnPam) {
        ctrl.setSlideState(resetSlide(slide));
      }
      ctrl.setCycleState(selectStateIndex(ctrl.getCycleState(), index, dataset.states.length));
    },
    [dataset],
  );

  const handleScrub = useCallback(
    (progress: number) => {
      const ctrl = controllerRef.current;
      if (!ctrl || !dataset) return;
      const slide = ctrl.getSlideState();
      if (slide.active || slide.pausedOnPam) {
        ctrl.setSlideState(resetSlide(slide));
      }
      ctrl.setCycleState(scrubTo(ctrl.getCycleState(), progress, dataset.states.length));
    },
    [dataset],
  );

  const handleTogglePlay = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl || !dataset) return;
    const m = ctrl.getCycleState();
    const slide = ctrl.getSlideState();
    if (!m.playing && (slide.active || slide.pausedOnPam)) {
      ctrl.setSlideState(resetSlide(slide));
    }
    ctrl.setCycleState({
      ...m,
      playing: !m.playing,
      loopRange: null,
      loopDirection: m.progress >= dataset.states.length - 1.05 ? -1 : 1,
    });
  }, [dataset]);

  const handleToggleCheckpointSweep = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const m = ctrl.getCycleState();
    const slide = ctrl.getSlideState();
    if (slide.active || slide.pausedOnPam) {
      ctrl.setSlideState(resetSlide(slide));
    }
    const alreadySweeping =
      m.playing &&
      m.loopRange?.[0] === APP_CONFIG.checkpointIndex &&
      m.loopRange?.[1] === APP_CONFIG.postCatalyticIndex;
    if (alreadySweeping) {
      ctrl.setCycleState({ ...m, playing: false, loopRange: null });
    } else {
      ctrl.setCycleState({
        ...m,
        progress: APP_CONFIG.checkpointIndex,
        targetProgress: APP_CONFIG.postCatalyticIndex,
        playing: true,
        loopRange: [APP_CONFIG.checkpointIndex, APP_CONFIG.postCatalyticIndex],
        loopDirection: 1,
      });
    }
  }, []);

  const handleToggleSlide = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    const m = ctrl.getCycleState();
    if (m.playing) {
      ctrl.setCycleState({ ...m, playing: false, loopRange: null });
    }
    // Ensure DNA is visible by snapping to 4UN3 checkpoint pose when launching slide from Apo/sgRNA
    if (m.progress < APP_CONFIG.checkpointIndex - 0.1) {
      ctrl.setCycleState(scrubTo(m, APP_CONFIG.checkpointIndex, dataset?.states.length ?? 7));
    }
    ctrl.setSlideState(startOrResumeSlide(ctrl.getSlideState()));
  }, [dataset]);

  const handleResetSlide = useCallback(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setSlideState(resetSlide(ctrl.getSlideState()));
  }, []);

  const handleToggleHnhCamera = useCallback(() => {
    setCameraFocus((prev) => {
      const next = prev === 'hnh' ? 'overview' : 'hnh';
      controllerRef.current?.goToCameraPreset(next);
      return next;
    });
  }, []);

  const handleResetView = useCallback(() => {
    setCameraFocus('overview');
    controllerRef.current?.goToCameraPreset('overview');
  }, []);

  const handleChangeRenderStyle = useCallback((style: RenderStyle) => {
    setRenderStyle(style);
    controllerRef.current?.setRenderStyle(style);
  }, []);

  // Global keyboard shortcuts (ignore when typing inside text inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key >= '1' && e.key <= '7') {
        e.preventDefault();
        handleSelectState(Number(e.key) - 1);
      } else if (e.key === ' ' && tag !== 'BUTTON') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        if (tag === 'INPUT') return;
        e.preventDefault();
        handleSelectState(Math.min((dataset?.states.length ?? 7) - 1, telemetry.stateIndex + 1));
      } else if (e.key === 'ArrowLeft') {
        if (tag === 'INPUT') return;
        e.preventDefault();
        handleSelectState(Math.max(0, telemetry.stateIndex - 1));
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleToggleSlide();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setLegendOpen((o) => !o);
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setDockCollapsed((c) => !c);
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        handleToggleHnhCamera();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleResetView();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        setRenderStyle((prev) => {
          const next: RenderStyle =
            prev === 'hybrid' ? 'surface' : prev === 'surface' ? 'ribbons' : 'hybrid';
          controllerRef.current?.setRenderStyle(next);
          return next;
        });
      } else if (e.key === '?') {
        e.preventDefault();
        setInfoOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setInfoOpen(false);
        setLegendOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    dataset,
    telemetry.stateIndex,
    handleSelectState,
    handleTogglePlay,
    handleToggleSlide,
    handleToggleHnhCamera,
    handleResetView,
  ]);

  const activeState = dataset?.states[telemetry.stateIndex] ?? dataset?.states[0] ?? null;

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0E131B]"
      data-state={telemetry.stateId}
      data-pam-paused={telemetry.slidePausedOnPam ? 'true' : 'false'}
    >
      {/* Full-viewport 3D WebGL canvas */}
      {dataset && !contextLost && (
        <ViewportCanvas
          states={dataset.states}
          onControllerReady={handleControllerReady}
          onTelemetry={setTelemetry}
          onSelectLayer={handleSelectLayer}
          onContextLost={() => setContextLost(true)}
        />
      )}

      {/* Loading or error fallback */}
      {!dataset && !loadError && (
        <div className="fixed inset-0 flex items-center justify-center text-sm text-slate-300">
          Loading SpCas9 conformational dataset…
        </div>
      )}

      {(loadError || contextLost) && (
        <div className="fixed inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm font-medium text-white">
            {contextLost
              ? 'WebGL rendering context was lost.'
              : 'Unable to load structural state dataset.'}
          </p>
          <p className="text-xs text-slate-400">
            {loadError ?? 'Reload the page to reinitialize the 3D molecular viewport.'}
          </p>
        </div>
      )}

      {/* Minimal top overlay bar (unobstructed center, no pills, no blur over WebGL) */}
      <header className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-4 px-4 py-3 pointer-events-none">
        <div className="pointer-events-auto flex items-baseline gap-2.5 min-w-0 bg-[#0E131B]/80 px-2.5 py-1 rounded">
          <h1 className="text-sm sm:text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            SpCas9 Atlas
          </h1>
          <span className="text-xs text-slate-400 hidden sm:inline whitespace-nowrap">
            · {APP_CONFIG.subtitle}
          </span>
        </div>

        <nav
          aria-label="Viewer tools"
          className="pointer-events-auto flex items-center gap-1.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => setLegendOpen((o) => !o)}
            aria-expanded={legendOpen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              legendOpen
                ? 'bg-[#202B3D] border-slate-500 text-white'
                : 'bg-[#111722]/90 border-slate-700/80 text-slate-200 hover:border-slate-500 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Legend</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset camera view"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700/80 bg-[#111722]/90 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            aria-label="Open scientific basis and keyboard shortcuts"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700/80 bg-[#111722]/90 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Info</span>
          </button>
        </nav>
      </header>

      {/* Collapsible bottom control dock */}
      {dataset && activeState && (
        <ControlDock
          states={dataset.states}
          telemetry={telemetry}
          collapsed={dockCollapsed}
          cameraFocus={cameraFocus}
          renderStyle={renderStyle}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          onSelectState={handleSelectState}
          onScrub={handleScrub}
          onTogglePlay={handleTogglePlay}
          onToggleCheckpointSweep={handleToggleCheckpointSweep}
          onToggleSlide={handleToggleSlide}
          onResetSlide={handleResetSlide}
          onToggleHnhCamera={handleToggleHnhCamera}
          onChangeRenderStyle={handleChangeRenderStyle}
        />
      )}

      {/* Slide-out domain legend & inspector */}
      {activeState && (
        <LegendDrawer
          open={legendOpen}
          visibility={visibility}
          selectedLayer={selectedLayer}
          activeState={activeState}
          onClose={() => setLegendOpen(false)}
          onToggleVisibility={handleToggleVisibility}
          onSelectLayer={handleSelectLayer}
        />
      )}

      {/* Scientific basis & shortcuts modal */}
      <InfoModal open={infoOpen} onClose={() => setInfoOpen(false)} />
    </div>
  );
}
