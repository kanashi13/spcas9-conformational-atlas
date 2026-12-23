// src/components/ViewportCanvas.tsx
// Isolated React wrapper that mounts the Three.js WebGL canvas once and preserves it across HUD updates.

import { useEffect, useRef } from 'react';
import type { Cas9StateDefinition, LayerId } from '../core/types';
import { Cas9SceneController, type SceneCallbacks, type SceneTelemetry } from '../three/Scene';

interface ViewportCanvasProps {
  states: Cas9StateDefinition[];
  onControllerReady: (controller: Cas9SceneController | null) => void;
  onTelemetry: (t: SceneTelemetry) => void;
  onSelectLayer: (id: LayerId | null) => void;
  onContextLost: () => void;
}

export function ViewportCanvas({
  states,
  onControllerReady,
  onTelemetry,
  onSelectLayer,
  onContextLost,
}: ViewportCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<Cas9SceneController | null>(null);
  const callbacksRef = useRef<SceneCallbacks>({
    onTelemetry,
    onSelectLayer,
    onContextLost,
  });

  // Keep latest React callbacks in ref so the WebGL scene is never torn down
  useEffect(() => {
    callbacksRef.current = { onTelemetry, onSelectLayer, onContextLost };
    controllerRef.current?.setCallbacks(callbacksRef.current);
  }, [onTelemetry, onSelectLayer, onContextLost]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el || states.length === 0) return;

    const controller = new Cas9SceneController(el, states, callbacksRef.current);
    controllerRef.current = controller;
    onControllerReady(controller);

    return () => {
      onControllerReady(null);
      controllerRef.current = null;
      controller.dispose();
    };
    // Mount WebGL scene once per loaded states dataset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full bg-[#0E131B] select-none"
      role="img"
      aria-label="Interactive 3D molecular viewport displaying SpCas9 protein domains, single-guide RNA, and target DNA duplex"
    />
  );
}
