// src/core/StateMachine.ts
// Manages the 7-state SpCas9 conformational cycle progression, targets, and playback stepping.

import type { Cas9StateDefinition } from './types';
import { clamp } from './Interpolator';

export interface CycleMachineState {
  progress: number; // Continuous 0..N-1
  targetProgress: number; // Target index or scrub position
  playing: boolean;
  speed: number; // States per second
  loopRange: [number, number] | null; // Optional e.g. [2, 5] for 4UN3 <-> 6O0Y
  loopDirection: 1 | -1;
}

export function createCycleState(initialIndex = 2, maxIndex = 6): CycleMachineState {
  const clamped = clamp(initialIndex, 0, maxIndex);
  return {
    progress: clamped,
    targetProgress: clamped,
    playing: false,
    speed: 0.48,
    loopRange: null,
    loopDirection: 1,
  };
}

export function getNearestState(
  states: Cas9StateDefinition[],
  progress: number,
): Cas9StateDefinition {
  const idx = Math.round(clamp(progress, 0, states.length - 1));
  return states[idx];
}

export function findStateIndexById(
  states: Cas9StateDefinition[],
  id: string,
): number {
  return states.findIndex((s) => s.id.toUpperCase() === id.toUpperCase());
}

/**
 * Advances playback or damped target convergence by dt seconds.
 */
export function stepCycleState(
  machine: CycleMachineState,
  dt: number,
  stateCount: number,
): CycleMachineState {
  const maxIdx = Math.max(0, stateCount - 1);
  const safeDt = clamp(dt, 0, 0.1);

  if (machine.playing) {
    const lo = machine.loopRange ? clamp(machine.loopRange[0], 0, maxIdx) : 0;
    const hi = machine.loopRange ? clamp(machine.loopRange[1], 0, maxIdx) : maxIdx;
    let next = machine.progress + machine.speed * machine.loopDirection * safeDt;
    let dir = machine.loopDirection;

    if (next >= hi) {
      next = hi;
      dir = -1;
    } else if (next <= lo) {
      next = lo;
      dir = 1;
    }

    return {
      ...machine,
      progress: next,
      targetProgress: next,
      loopDirection: dir,
    };
  }

  // Smooth exponential settle toward targetProgress when clicking state buttons
  const diff = machine.targetProgress - machine.progress;
  if (Math.abs(diff) < 0.0005) {
    if (diff === 0) return machine;
    return { ...machine, progress: machine.targetProgress };
  }

  const alpha = 1 - Math.exp(-8.5 * safeDt);
  return {
    ...machine,
    progress: clamp(machine.progress + diff * alpha, 0, maxIdx),
  };
}

export function scrubTo(
  machine: CycleMachineState,
  rawProgress: number,
  stateCount: number,
): CycleMachineState {
  const clamped = clamp(rawProgress, 0, Math.max(0, stateCount - 1));
  return {
    ...machine,
    progress: clamped,
    targetProgress: clamped,
    playing: false,
    loopRange: null,
  };
}

export function selectStateIndex(
  machine: CycleMachineState,
  index: number,
  stateCount: number,
): CycleMachineState {
  const clamped = clamp(index, 0, Math.max(0, stateCount - 1));
  return {
    ...machine,
    targetProgress: clamped,
    playing: false,
    loopRange: null,
  };
}
