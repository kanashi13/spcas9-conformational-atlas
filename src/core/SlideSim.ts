// src/core/SlideSim.ts
// 1D facilitated-diffusion DNA sliding simulator that scans along the duplex and pauses on PAM (5'-NGG-3').

import type { SlideState } from './types';
import { clamp } from './Interpolator';

export const SLIDE_MIN_BP = -20;
export const SLIDE_MAX_BP = 20;
export const PAM_BP_POSITION = 0;
export const PAM_CAPTURE_WINDOW_BP = 0.85;
export const DEFAULT_SLIDE_SPEED_BP_PER_SEC = 5.4;

export function createSlideState(): SlideState {
  return {
    active: false,
    bpOffset: 0,
    velocityBpPerSec: DEFAULT_SLIDE_SPEED_BP_PER_SEC,
    pausedOnPam: false,
    pauseOnPamEnabled: true,
    pamHoldElapsed: 0,
    pamLockStrength: 1,
    hasClearedCurrentPam: false,
  };
}

/**
 * Starts or resumes 1D DNA scanning. If currently paused on PAM, nudges off PAM so scanning resumes smoothly.
 * If starting from centered PAM while idle, starts upstream at -16 bp so the user immediately sees sliding into PAM.
 */
export function startOrResumeSlide(state: SlideState): SlideState {
  if (state.pausedOnPam) {
    return {
      ...state,
      active: true,
      pausedOnPam: false,
      pamHoldElapsed: 0,
      hasClearedCurrentPam: true,
      bpOffset: state.bpOffset + (state.velocityBpPerSec >= 0 ? 0.95 : -0.95),
    };
  }

  if (!state.active) {
    const startOffset =
      Math.abs(state.bpOffset - PAM_BP_POSITION) < 1.2 ? -15 : state.bpOffset;
    return {
      ...state,
      active: true,
      pausedOnPam: false,
      pamHoldElapsed: 0,
      bpOffset: clamp(startOffset, SLIDE_MIN_BP, SLIDE_MAX_BP),
      velocityBpPerSec: Math.abs(state.velocityBpPerSec) || DEFAULT_SLIDE_SPEED_BP_PER_SEC,
      hasClearedCurrentPam: false,
    };
  }

  return {
    ...state,
    active: false,
  };
}

export function resetSlide(state: SlideState): SlideState {
  return {
    ...state,
    active: false,
    bpOffset: PAM_BP_POSITION,
    pausedOnPam: false,
    pamHoldElapsed: 0,
    pamLockStrength: 1,
    hasClearedCurrentPam: false,
  };
}

export function scrubSlideBp(state: SlideState, rawBp: number): SlideState {
  const bpOffset = clamp(rawBp, SLIDE_MIN_BP, SLIDE_MAX_BP);
  const nearPam = Math.abs(bpOffset - PAM_BP_POSITION) <= PAM_CAPTURE_WINDOW_BP;
  return {
    ...state,
    bpOffset,
    active: false,
    pausedOnPam: false,
    pamHoldElapsed: 0,
    pamLockStrength: nearPam ? 1 - Math.abs(bpOffset - PAM_BP_POSITION) / PAM_CAPTURE_WINDOW_BP : 0,
    hasClearedCurrentPam: !nearPam,
  };
}

/**
 * Advances 1D facilitated diffusion by dt seconds, automatically pausing when crossing PAM (bp = 0).
 */
export function stepSlideState(state: SlideState, dt: number): SlideState {
  const safeDt = clamp(dt, 0, 0.1);
  if (!state.active) {
    const dist = Math.abs(state.bpOffset - PAM_BP_POSITION);
    const targetLock = dist <= 1.1 ? 1 - dist / 1.1 : 0;
    return {
      ...state,
      pamLockStrength: targetLock,
    };
  }

  if (state.pausedOnPam) {
    return {
      ...state,
      pamHoldElapsed: state.pamHoldElapsed + safeDt,
      pamLockStrength: 1,
    };
  }

  const prev = state.bpOffset;
  let velocity = state.velocityBpPerSec;
  let next = prev + velocity * safeDt;
  let cleared = state.hasClearedCurrentPam;

  // Bounce cleanly at duplex window ends and re-arm PAM detection
  if (next >= SLIDE_MAX_BP) {
    next = SLIDE_MAX_BP;
    velocity = -Math.abs(velocity);
    cleared = false;
  } else if (next <= SLIDE_MIN_BP) {
    next = SLIDE_MIN_BP;
    velocity = Math.abs(velocity);
    cleared = false;
  }

  // Re-arm once clearly away from PAM site
  if (Math.abs(next - PAM_BP_POSITION) > 2.0) {
    cleared = false;
  }

  // Detect PAM crossing or entry into capture window
  const crossedPam =
    (prev < PAM_BP_POSITION && next >= PAM_BP_POSITION) ||
    (prev > PAM_BP_POSITION && next <= PAM_BP_POSITION) ||
    Math.abs(next - PAM_BP_POSITION) <= PAM_CAPTURE_WINDOW_BP * 0.65;

  if (state.pauseOnPamEnabled && !cleared && crossedPam) {
    return {
      ...state,
      bpOffset: PAM_BP_POSITION,
      velocityBpPerSec: velocity,
      pausedOnPam: true,
      pamHoldElapsed: 0,
      pamLockStrength: 1,
      hasClearedCurrentPam: false,
    };
  }

  const dist = Math.abs(next - PAM_BP_POSITION);
  const lockStrength = dist <= 2.2 ? Math.max(0, 1 - dist / 2.2) : 0;

  return {
    ...state,
    bpOffset: next,
    velocityBpPerSec: velocity,
    hasClearedCurrentPam: cleared,
    pamLockStrength: lockStrength,
  };
}
