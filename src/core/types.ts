// src/core/types.ts
// Shared TypeScript interfaces for SpCas9 conformational states, domain metadata, and kinematics.

export type DomainId = 'REC1' | 'REC2' | 'REC3' | 'BH' | 'HNH' | 'RuvC' | 'PI';

export type LayerId = DomainId | 'sgRNA' | 'DNA' | 'PAM';

export type Vec3Tuple = [number, number, number];
export type QuatTuple = [number, number, number, number]; // [x, y, z, w]

export interface DomainTransform {
  pos: Vec3Tuple;
  quat: QuatTuple;
}

export interface Cas9StateDefinition {
  id: string;
  index: number;
  label: string;
  title: string;
  method: 'X-ray' | 'Cryo-EM';
  resolution: number;
  year: number;
  citation: string;
  summary: string;
  sgRnaVisibility: number;
  dnaVisibility: number;
  rLoopOpen: number;
  cleavageState: number;
  pamLocked: boolean;
  hnhRotationDeg: number;
  domains: Record<DomainId, DomainTransform>;
}

export interface StatesDataset {
  schemaVersion: string;
  protein: string;
  referencePdb: string;
  alignmentMethod: string;
  domainResidueRanges: Record<DomainId, Array<[number, number]>>;
  states: Cas9StateDefinition[];
}

export interface InterpolatedPose {
  progress: number;
  fromIndex: number;
  toIndex: number;
  localT: number;
  sgRnaVisibility: number;
  dnaVisibility: number;
  rLoopOpen: number;
  cleavageState: number;
  hnhRotationDeg: number;
  hnhAngleFromCheckpointDeg: number;
  pamLockedWeight: number;
  domains: Record<DomainId, DomainTransform>;
}

export interface DomainDescriptor {
  id: LayerId;
  name: string;
  shortName: string;
  residueLabel: string;
  ranges: Array<[number, number]>;
  color: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  lobe: 'REC' | 'NUC' | 'Nucleic Acid';
  role: string;
  keyResidues?: string;
}

export interface SlideState {
  active: boolean;
  bpOffset: number; // -24 to +24 bp relative to centered PAM site
  velocityBpPerSec: number;
  pausedOnPam: boolean;
  pauseOnPamEnabled: boolean;
  pamHoldElapsed: number;
  pamLockStrength: number; // 0..1 visual highlight intensity
  hasClearedCurrentPam: boolean;
}
