// src/config.ts
// Central configuration for SpCas9 Conformational Atlas: constants, camera presets, shortcuts.

import type { Vec3Tuple } from './core/types';

export const APP_CONFIG = {
  title: 'SpCas9 Conformational Atlas',
  subtitle: 'Cryo-EM Conformational Cycle',
  statesUrl: './data/states.json',
  defaultStateIndex: 2, // 4UN3 (PAM-recognized checkpoint shows protein + sgRNA + DNA + PAM)
  checkpointIndex: 2, // 4UN3
  postCatalyticIndex: 5, // 6O0Y
  playSpeedStatesPerSec: 0.48,
  stageRadius: 7.4,
  pamBpIndex: 0,
  dnaMinBp: -22,
  dnaMaxBp: 22,
  dnaBpSpacingUnits: 0.27, // Scene units per base pair
} as const;

export interface CameraPreset {
  id: 'overview' | 'hnh' | 'pam';
  label: string;
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export const CAMERA_PRESETS: Record<CameraPreset['id'], CameraPreset> = {
  overview: {
    id: 'overview',
    label: 'Overview',
    position: [2.4, 3.9, 17.6],
    target: [0.85, -0.45, 0.0],
  },
  hnh: {
    id: 'hnh',
    label: 'HNH Active Site',
    position: [2.6, 3.2, 7.6],
    target: [0.4, 0.9, 0.8],
  },
  pam: {
    id: 'pam',
    label: 'PAM Duplex',
    position: [7.8, 2.2, 7.2],
    target: [2.8, -0.5, 0.2],
  },
};

export const KEYBOARD_SHORTCUTS = [
  { keys: '1 – 7', action: 'Jump to state (4CMQ through 6O0Z)' },
  { keys: 'Space', action: 'Play or pause conformational cycle' },
  { keys: '← / →', action: 'Step backward or forward along cycle' },
  { keys: 'S', action: 'Toggle 1D DNA slide simulation (pauses on PAM)' },
  { keys: 'C', action: 'Toggle HNH active-site camera focus' },
  { keys: 'V', action: 'Cycle representation (Hybrid / Surface / Ribbons)' },
  { keys: 'L', action: 'Toggle domain legend & inspector drawer' },
  { keys: 'H', action: 'Hide or show bottom control dock' },
  { keys: 'R', action: 'Reset camera view' },
  { keys: '?', action: 'Open scientific basis & shortcuts guide' },
  { keys: 'Esc', action: 'Close open drawer or modal' },
] as const;

export const REFERENCES = [
  {
    pdb: '4CMQ',
    citation: 'Jinek, M. et al. Structures of Cas9 endonucleases reveal RNA-mediated conformational activation. Science 343, 1247997 (2014).',
  },
  {
    pdb: '4ZT0',
    citation: 'Jiang, F., Zhou, K., Ma, L., Gressel, S. & Doudna, J. A. A Cas9–guide RNA complex preorganized for target DNA recognition. Science 348, 1477–1481 (2015).',
  },
  {
    pdb: '4UN3',
    citation: 'Anders, C., Niewoehner, O., Duerst, A. & Jinek, M. Structural basis of PAM-dependent target DNA recognition by the Cas9 endonuclease. Nature 513, 569–573 (2014).',
  },
  {
    pdb: '5F9R',
    citation: 'Jiang, F. et al. Structures of a CRISPR-Cas9 R-loop complex primed for DNA cleavage. Science 351, 867–871 (2016).',
  },
  {
    pdb: '6O0X · 6O0Y · 6O0Z',
    citation: 'Zhu, X. et al. Cryo-EM structures reveal coordinated domain motions that govern DNA cleavage by Cas9. Nat. Struct. Mol. Biol. 26, 679–685 (2019).',
  },
] as const;
