// src/core/Interpolator.ts
// Pure quaternion slerp and vector interpolation math (zero Three.js/DOM dependencies).

import type {
  Cas9StateDefinition,
  DomainId,
  DomainTransform,
  InterpolatedPose,
  QuatTuple,
  Vec3Tuple,
} from './types';
import { DOMAIN_IDS } from './DomainRegistry';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep01(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function normalizeQuat(q: QuatTuple): QuatTuple {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len < 1e-12) return [0, 0, 0, 1];
  const inv = 1 / len;
  return [q[0] * inv, q[1] * inv, q[2] * inv, q[3] * inv];
}

export function quatDot(a: QuatTuple, b: QuatTuple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
}

/**
 * Shortest-path spherical linear interpolation (slerp) between two unit quaternions.
 * Handles hemisphere flipping so rotations never take the long 360°-θ detour.
 */
export function slerpQuat(a: QuatTuple, b: QuatTuple, rawT: number): QuatTuple {
  const t = clamp(rawT, 0, 1);
  const qa = normalizeQuat(a);
  let qb = normalizeQuat(b);

  let cosHalfTheta = quatDot(qa, qb);
  if (cosHalfTheta < 0) {
    qb = [-qb[0], -qb[1], -qb[2], -qb[3]];
    cosHalfTheta = -cosHalfTheta;
  }

  // Fallback to normalized linear interpolation for very small angles
  if (cosHalfTheta > 0.9995) {
    return normalizeQuat([
      qa[0] + (qb[0] - qa[0]) * t,
      qa[1] + (qb[1] - qa[1]) * t,
      qa[2] + (qb[2] - qa[2]) * t,
      qa[3] + (qb[3] - qa[3]) * t,
    ]);
  }

  const clampedCos = clamp(cosHalfTheta, -1, 1);
  const halfTheta = Math.acos(clampedCos);
  const sinHalfTheta = Math.sqrt(1 - clampedCos * clampedCos);

  if (Math.abs(sinHalfTheta) < 1e-6) {
    return normalizeQuat([
      qa[0] * 0.5 + qb[0] * 0.5,
      qa[1] * 0.5 + qb[1] * 0.5,
      qa[2] * 0.5 + qb[2] * 0.5,
      qa[3] * 0.5 + qb[3] * 0.5,
    ]);
  }

  const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta;
  const ratioB = Math.sin(t * halfTheta) / sinHalfTheta;

  return normalizeQuat([
    qa[0] * ratioA + qb[0] * ratioB,
    qa[1] * ratioA + qb[1] * ratioB,
    qa[2] * ratioA + qb[2] * ratioB,
    qa[3] * ratioA + qb[3] * ratioB,
  ]);
}

/**
 * Returns the geodesic rotation angle in degrees between two quaternions (0..180°).
 */
export function quatAngleDegrees(a: QuatTuple, b: QuatTuple): number {
  const d = clamp(Math.abs(quatDot(normalizeQuat(a), normalizeQuat(b))), 0, 1);
  return (2 * Math.acos(d) * 180) / Math.PI;
}

export function interpolateTransform(
  a: DomainTransform,
  b: DomainTransform,
  t: number,
): DomainTransform {
  return {
    pos: lerpVec3(a.pos, b.pos, t),
    quat: slerpQuat(a.quat, b.quat, t),
  };
}

/**
 * Samples a continuous pose along the ordered SpCas9 state sequence (0..N-1).
 */
export function sampleCyclePose(
  states: Cas9StateDefinition[],
  rawProgress: number,
  checkpointIndex = 2,
): InterpolatedPose {
  if (states.length === 0) {
    throw new Error('Cannot sample pose from an empty state list.');
  }
  const maxIdx = states.length - 1;
  const progress = clamp(rawProgress, 0, maxIdx);
  const fromIndex = Math.floor(progress);
  const toIndex = Math.min(fromIndex + 1, maxIdx);
  const localT = fromIndex === toIndex ? 0 : progress - fromIndex;
  const easedT = smoothstep01(localT);

  const sA = states[fromIndex];
  const sB = states[toIndex];
  const checkpoint = states[clamp(checkpointIndex, 0, maxIdx)];

  const domains = {} as Record<DomainId, DomainTransform>;
  for (const id of DOMAIN_IDS) {
    domains[id] = interpolateTransform(sA.domains[id], sB.domains[id], easedT);
  }

  return {
    progress,
    fromIndex,
    toIndex,
    localT,
    sgRnaVisibility: lerpScalar(sA.sgRnaVisibility, sB.sgRnaVisibility, easedT),
    dnaVisibility: lerpScalar(sA.dnaVisibility, sB.dnaVisibility, easedT),
    rLoopOpen: lerpScalar(sA.rLoopOpen, sB.rLoopOpen, easedT),
    cleavageState: lerpScalar(sA.cleavageState, sB.cleavageState, easedT),
    hnhRotationDeg: lerpScalar(sA.hnhRotationDeg, sB.hnhRotationDeg, easedT),
    hnhAngleFromCheckpointDeg: quatAngleDegrees(checkpoint.domains.HNH.quat, domains.HNH.quat),
    pamLockedWeight: lerpScalar(sA.pamLocked ? 1 : 0, sB.pamLocked ? 1 : 0, easedT),
    domains,
  };
}
