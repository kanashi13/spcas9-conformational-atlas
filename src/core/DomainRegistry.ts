// src/core/DomainRegistry.ts
// Authoritative registry of SpCas9 domains, residue ranges, PBR palette, and visibility state.

import type { DomainDescriptor, DomainId, LayerId } from './types';

export const DOMAIN_IDS: DomainId[] = ['REC1', 'REC2', 'REC3', 'BH', 'HNH', 'RuvC', 'PI'];

export const DOMAIN_DESCRIPTORS: DomainDescriptor[] = [
  {
    id: 'REC1',
    name: 'Recognition Lobe 1',
    shortName: 'REC1',
    residueLabel: 'aa 94–179, 308–496',
    ranges: [
      [94, 179],
      [308, 496],
    ],
    color: '#346487',
    roughness: 0.62,
    metalness: 0.08,
    clearcoat: 0.08,
    lobe: 'REC',
    role: 'Primary alpha-helical recognition scaffold contacting the repeat:anti-repeat sgRNA duplex and seed heteroduplex.',
    keyResidues: 'Glu110, Arg115, Tyr128, Arg403',
  },
  {
    id: 'REC2',
    name: 'Recognition Lobe 2',
    shortName: 'REC2',
    residueLabel: 'aa 180–307',
    ranges: [[180, 307]],
    color: '#2F7669',
    roughness: 0.72,
    metalness: 0.04,
    clearcoat: 0.04,
    lobe: 'REC',
    role: 'Flexible inserted arm that pivots outward during sgRNA loading and R-loop formation, making room for HNH docking (becomes disordered in 6O0Y).',
    keyResidues: 'Lys218, Lys234, Lys253',
  },
  {
    id: 'REC3',
    name: 'Recognition Lobe 3',
    shortName: 'REC3',
    residueLabel: 'aa 497–713',
    ranges: [[497, 713]],
    color: '#4F5E94',
    roughness: 0.56,
    metalness: 0.12,
    clearcoat: 0.12,
    lobe: 'REC',
    role: 'Allosteric proofreading gatekeeper that senses PAM-distal RNA–DNA base pairing (bp 14–20) before licensing HNH cleavage.',
    keyResidues: 'Asn497, Arg661, Asn692, Gln695',
  },
  {
    id: 'BH',
    name: 'Bridge Helix',
    shortName: 'Bridge Helix',
    residueLabel: 'aa 60–93',
    ranges: [[60, 93]],
    color: '#C79642',
    roughness: 0.28,
    metalness: 0.62,
    clearcoat: 0.30,
    lobe: 'REC',
    role: 'Conserved arginine-rich helix anchoring the sgRNA seed sequence and mechanically coupling the REC and NUC lobes.',
    keyResidues: 'Arg63, Arg66, Arg69, Arg70, Arg74, Arg78',
  },
  {
    id: 'HNH',
    name: 'HNH Nuclease',
    shortName: 'HNH',
    residueLabel: 'aa 775–908',
    ranges: [[775, 908]],
    color: '#CF5436',
    roughness: 0.34,
    metalness: 0.14,
    clearcoat: 0.36,
    lobe: 'NUC',
    role: 'Mobile ββα-metal endonuclease that swings ~34 Å (~140° counter-clockwise) via L1/L2 hinges to cleave the target DNA strand.',
    keyResidues: 'Asp839, His840 (catalytic), Asn863',
  },
  {
    id: 'RuvC',
    name: 'RuvC Nuclease',
    shortName: 'RuvC',
    residueLabel: 'aa 1–59, 718–769, 909–1098',
    ranges: [
      [1, 59],
      [718, 769],
      [909, 1098],
    ],
    color: '#6E6253',
    roughness: 0.76,
    metalness: 0.08,
    clearcoat: 0.04,
    lobe: 'NUC',
    role: 'Discontinuous RNase-H fold nuclease coordinating two-metal-ion hydrolysis of the displaced non-target DNA strand.',
    keyResidues: 'Asp10, Glu762, His983, Asp986',
  },
  {
    id: 'PI',
    name: 'PAM-Interacting',
    shortName: 'PI',
    residueLabel: 'aa 1099–1368',
    ranges: [[1099, 1368]],
    color: '#764B7A',
    roughness: 0.48,
    metalness: 0.18,
    clearcoat: 0.20,
    lobe: 'NUC',
    role: 'C-terminal domain reading the 5\'-NGG-3\' PAM dinucleotide on the non-target strand in the major groove to pause 1D diffusion.',
    keyResidues: 'Arg1333, Arg1335 (PAM readout)',
  },
  {
    id: 'sgRNA',
    name: 'Single-Guide RNA',
    shortName: 'sgRNA',
    residueLabel: 'nt 1–98 (spacer + scaffold)',
    ranges: [],
    color: '#D9A741',
    roughness: 0.28,
    metalness: 0.22,
    clearcoat: 0.35,
    lobe: 'Nucleic Acid',
    role: '20-nt targeting spacer hybridized to the target strand plus repeat:anti-repeat stem-loop and nexus scaffold.',
  },
  {
    id: 'DNA',
    name: 'Target dsDNA Duplex',
    shortName: 'dsDNA',
    residueLabel: 'TS + NTS (44 bp window)',
    ranges: [],
    color: '#5B9BC0',
    roughness: 0.36,
    metalness: 0.10,
    clearcoat: 0.24,
    lobe: 'Nucleic Acid',
    role: 'Double-stranded DNA substrate displaying R-loop bubble unwinding (4UN3→6O0Z) and blunt cleavage 3 bp upstream of PAM.',
  },
  {
    id: 'PAM',
    name: 'PAM Motif (5\'-NGG-3\')',
    shortName: 'PAM (NGG)',
    residueLabel: 'positions +1 to +3',
    ranges: [],
    color: '#F29F2C',
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.48,
    lobe: 'Nucleic Acid',
    role: 'Protospacer adjacent motif recognized by Arg1333/Arg1335 of the PI domain to arrest 1D sliding and license unwinding.',
  },
];

const DESCRIPTOR_MAP = new Map<LayerId, DomainDescriptor>(
  DOMAIN_DESCRIPTORS.map((d) => [d.id, d]),
);

export function getDomainDescriptor(id: LayerId): DomainDescriptor {
  const found = DESCRIPTOR_MAP.get(id);
  if (!found) {
    throw new Error(`Unknown SpCas9 layer id: ${id}`);
  }
  return found;
}

export function findDomainsForResidue(residueNumber: number): DomainId[] {
  if (!Number.isFinite(residueNumber) || residueNumber < 1) return [];
  const matches: DomainId[] = [];
  for (const desc of DOMAIN_DESCRIPTORS) {
    if (desc.ranges.length === 0) continue;
    if (desc.ranges.some(([lo, hi]) => residueNumber >= lo && residueNumber <= hi)) {
      matches.push(desc.id as DomainId);
    }
  }
  return matches;
}

export function createDefaultVisibility(): Record<LayerId, boolean> {
  return {
    REC1: true,
    REC2: true,
    REC3: true,
    BH: true,
    HNH: true,
    RuvC: true,
    PI: true,
    sgRNA: true,
    DNA: true,
    PAM: true,
  };
}
