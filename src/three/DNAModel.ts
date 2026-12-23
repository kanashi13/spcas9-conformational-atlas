// src/three/DNAModel.ts
// High-detail B-form dsDNA double helix with continuous sugar-phosphate backbone chains,
// split purine/pyrimidine flat nucleobase plates (A:T, G:C base-stacking), amber 5'-NGG-3' PAM cage,
// dynamic R-loop bubble unwinding, and blunt cleavage gap hydrolysis rings.

import * as THREE from 'three';
import type { InterpolatedPose, LayerId, SlideState } from '../core/types';
import { APP_CONFIG } from '../config';

const BP_START = -22;
const BP_END = 22;
const BP_COUNT = BP_END - BP_START + 1;
const HELIX_RADIUS = 0.45;
const TWIST_PER_BP = (Math.PI * 2) / 10.5;
const BP_SPACING = APP_CONFIG.dnaBpSpacingUnits;

const DNA_ANCHOR_X = 2.95;
const DNA_ANCHOR_Y = -0.52;
const DNA_ANCHOR_Z = 0.72;

// Non-target strand (NTS, 5'→3') aligned so bp = 0, +1, +2 (index 22, 23, 24) is canonical 5'-TGG-3' PAM
const BASE_SEQUENCE = 'CAGTGACTACGTAGCTGACCTATGGCTAGCAATCTGACCGTTAGG';

// Reusable scratch math objects (zero allocations in render loop)
const _pTS = new THREE.Vector3();
const _pNTS = new THREE.Vector3();
const _prevTS = new THREE.Vector3();
const _prevNTS = new THREE.Vector3();
const _pMid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _pBase = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat = new THREE.Matrix4();
const _color = new THREE.Color();

export class DNAModel {
  public readonly root = new THREE.Group();
  public readonly selectableMeshes: THREE.Object3D[] = [];

  private readonly tsBackbone: THREE.InstancedMesh;
  private readonly ntsBackbone: THREE.InstancedMesh;
  private readonly tsLinks: THREE.InstancedMesh;
  private readonly ntsLinks: THREE.InstancedMesh;
  private readonly tsBases: THREE.InstancedMesh;
  private readonly ntsBases: THREE.InstancedMesh;
  private readonly pamCapMesh: THREE.InstancedMesh;
  private readonly cleavageRingTS: THREE.Mesh;
  private readonly cleavageRingNTS: THREE.Mesh;
  private readonly pamBracket: THREE.Group;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly pamMat: THREE.MeshPhysicalMaterial;
  private readonly pamColorBase = new THREE.Color('#F29F2C');
  private readonly pamColorActive = new THREE.Color('#FFE094');

  private showDna = true;
  private showPam = true;

  constructor() {
    this.root.name = 'TargetDNA';
    this.root.position.set(DNA_ANCHOR_X, DNA_ANCHOR_Y, DNA_ANCHOR_Z);

    const phosGeo = new THREE.SphereGeometry(0.115, 10, 10);
    const linkGeo = new THREE.CylinderGeometry(0.072, 0.072, 1.0, 8);
    // Flat stacked aromatic base plates (purine vs pyrimidine scaled per base pair!)
    const basePlateGeo = new THREE.BoxGeometry(0.068, 0.44, 0.24);
    const pamGeo = new THREE.BoxGeometry(0.19, 0.34, 0.94);
    this.geometries.push(phosGeo, linkGeo, basePlateGeo, pamGeo);

    const tsMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#4DA0D0'),
      roughness: 0.26,
      metalness: 0.28,
      clearcoat: 0.48,
    });
    const ntsMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#CBB99B'),
      roughness: 0.32,
      metalness: 0.16,
      clearcoat: 0.32,
    });
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'), // Tinted per instance with purine/pyrimidine palette
      roughness: 0.40,
      metalness: 0.10,
      clearcoat: 0.28,
    });
    this.pamMat = new THREE.MeshPhysicalMaterial({
      color: this.pamColorBase.clone(),
      emissive: new THREE.Color('#8A5208'),
      emissiveIntensity: 0.55,
      roughness: 0.20,
      metalness: 0.42,
      clearcoat: 0.65,
    });
    this.materials.push(tsMat, ntsMat, baseMat, this.pamMat);

    this.tsBackbone = new THREE.InstancedMesh(phosGeo, tsMat, BP_COUNT);
    this.ntsBackbone = new THREE.InstancedMesh(phosGeo, ntsMat, BP_COUNT);
    this.tsLinks = new THREE.InstancedMesh(linkGeo, tsMat, BP_COUNT - 1);
    this.ntsLinks = new THREE.InstancedMesh(linkGeo, ntsMat, BP_COUNT - 1);
    this.tsBases = new THREE.InstancedMesh(basePlateGeo, baseMat, BP_COUNT);
    this.ntsBases = new THREE.InstancedMesh(basePlateGeo, baseMat, BP_COUNT);
    this.pamCapMesh = new THREE.InstancedMesh(pamGeo, this.pamMat, 3);

    this.tsBackbone.name = 'DNA_TS';
    this.ntsBackbone.name = 'DNA_NTS';
    this.tsLinks.name = 'DNA_TS_Ribbon';
    this.ntsLinks.name = 'DNA_NTS_Ribbon';
    this.tsBases.name = 'DNA_TS_Bases';
    this.ntsBases.name = 'DNA_NTS_Bases';
    this.pamCapMesh.name = 'PAM_NGG';

    for (const m of [this.tsBackbone, this.ntsBackbone, this.tsLinks, this.ntsLinks, this.tsBases, this.ntsBases]) {
      m.userData.layerId = 'DNA';
    }
    this.pamCapMesh.userData.layerId = 'PAM';

    for (const m of [
      this.tsBackbone,
      this.ntsBackbone,
      this.tsLinks,
      this.ntsLinks,
      this.tsBases,
      this.ntsBases,
      this.pamCapMesh,
    ]) {
      m.frustumCulled = false;
      m.castShadow = true;
      m.receiveShadow = true;
      this.selectableMeshes.push(m);
      this.root.add(m);
    }

    // Color-code split nucleobases (subtle ChimeraX base-type palette)
    // BASE_SEQUENCE represents NTS (5'→3'); TS carries the Watson–Crick complement.
    const palette: Record<string, [string, string]> = {
      A: ['#D9A179', '#65B2D4'], // TS=T, NTS=A
      T: ['#65B2D4', '#D9A179'], // TS=A, NTS=T
      G: ['#B695C4', '#79C29F'], // TS=C, NTS=G
      C: ['#79C29F', '#B695C4'], // TS=G, NTS=C
    };
    for (let i = 0; i < BP_COUNT; i++) {
      const bp = BP_START + i;
      const ntsBase = BASE_SEQUENCE[i % BASE_SEQUENCE.length];
      const [cTS, cNTS] =
        bp >= 0 && bp <= 2
          ? ['#FFD07A', '#F29F2C'] // Canonical 5'-TGG-3' PAM on NTS (amber) + complement on TS
          : palette[ntsBase] ?? ['#7DB4D2', '#B5A894'];
      _color.set(cTS);
      this.tsBases.setColorAt(i, _color);
      _color.set(cNTS);
      this.ntsBases.setColorAt(i, _color);
    }
    if (this.tsBases.instanceColor) this.tsBases.instanceColor.needsUpdate = true;
    if (this.ntsBases.instanceColor) this.ntsBases.instanceColor.needsUpdate = true;

    // Precision amber PAM lock rings bracketing 5'-NGG-3'
    this.pamBracket = new THREE.Group();
    this.pamBracket.name = 'PAM_Bracket';
    const bracketMat = new THREE.MeshBasicMaterial({
      color: 0xf29f2c,
      transparent: true,
      opacity: 0.55,
    });
    this.materials.push(bracketMat);
    const ringGeo = new THREE.TorusGeometry(0.70, 0.028, 10, 36);
    this.geometries.push(ringGeo);
    const ringA = new THREE.Mesh(ringGeo, bracketMat);
    ringA.rotation.y = Math.PI / 2;
    ringA.position.x = -0.18;
    const ringB = new THREE.Mesh(ringGeo, bracketMat);
    ringB.rotation.y = Math.PI / 2;
    ringB.position.x = 0.72;
    this.pamBracket.add(ringA, ringB);
    this.root.add(this.pamBracket);

    // Cleavage hydrolysis rings at -3/-4 bp upstream of PAM
    const cleaveGeo = new THREE.TorusGeometry(0.28, 0.042, 12, 28);
    this.geometries.push(cleaveGeo);
    const cleaveMat = new THREE.MeshBasicMaterial({
      color: 0xff6b57,
      transparent: true,
      opacity: 0.0,
    });
    this.materials.push(cleaveMat);
    this.cleavageRingTS = new THREE.Mesh(cleaveGeo, cleaveMat);
    this.cleavageRingNTS = new THREE.Mesh(cleaveGeo, cleaveMat);
    this.cleavageRingTS.rotation.y = Math.PI / 2;
    this.cleavageRingNTS.rotation.y = Math.PI / 2;
    this.root.add(this.cleavageRingTS, this.cleavageRingNTS);
  }

  public updatePose(pose: InterpolatedPose, slide: SlideState): void {
    const visible = this.showDna && (pose.dnaVisibility > 0.03 || slide.active);
    this.root.visible = visible;
    if (!visible) return;

    const effVis = slide.active ? 1 : pose.dnaVisibility;
    const rLoop = slide.active ? 0.06 : pose.rLoopOpen;
    const cleave = slide.active ? 0 : pose.cleavageState;
    const slideShiftX = slide.bpOffset * BP_SPACING;

    this.root.position.set(
      DNA_ANCHOR_X + slideShiftX,
      DNA_ANCHOR_Y - (1 - effVis) * 1.1,
      DNA_ANCHOR_Z,
    );

    const pamHighlight = Math.max(pose.pamLockedWeight * 0.65, slide.pamLockStrength);
    this.pamMat.color.lerpColors(this.pamColorBase, this.pamColorActive, pamHighlight * 0.75);
    this.pamMat.emissiveIntensity = 0.35 + pamHighlight * 1.05;
    this.pamBracket.visible = this.showPam;
    const bracketMat = (this.pamBracket.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    bracketMat.opacity = 0.16 + pamHighlight * 0.74;
    const bScale = 1.0 + (1 - pamHighlight) * 0.10;
    this.pamBracket.scale.set(1, bScale, bScale);

    let pamIdx = 0;
    for (let i = 0; i < BP_COUNT; i++) {
      const bp = BP_START + i;
      const inSpacer = bp >= -20 && bp <= -1;
      const bubbleEnv = inSpacer
        ? Math.sin(((bp + 20) / 19) * Math.PI) * rLoop
        : 0;

      const cutShift = bp <= -4 ? -0.36 * cleave : bp >= -3 ? 0.06 * cleave : 0;
      const x = bp * BP_SPACING + cutShift;
      const angle = bp * TWIST_PER_BP + slide.bpOffset * 0.12;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      _pTS.set(
        x,
        cosA * HELIX_RADIUS * (1 - 0.32 * bubbleEnv) + 0.44 * bubbleEnv,
        sinA * HELIX_RADIUS * (1 - 0.32 * bubbleEnv) - 0.08 * bubbleEnv,
      );
      _pNTS.set(
        x,
        -cosA * HELIX_RADIUS - 0.90 * bubbleEnv,
        -sinA * HELIX_RADIUS - 0.94 * bubbleEnv,
      );

      const beadScale = effVis * (bp >= 0 && bp <= 2 ? 1.24 : 1.0);
      _quat.identity();
      _scale.setScalar(beadScale);
      _mat.compose(_pTS, _quat, _scale);
      this.tsBackbone.setMatrixAt(i, _mat);
      _mat.compose(_pNTS, _quat, _scale);
      this.ntsBackbone.setMatrixAt(i, _mat);

      if (i > 0) {
        const isCutGap = bp === -3 && cleave > 0.25;
        const linkThick = isCutGap ? 0.001 : effVis;

        _pMid.addVectors(_prevTS, _pTS).multiplyScalar(0.5);
        _dir.subVectors(_pTS, _prevTS);
        const tsLen = _dir.length();
        if (tsLen > 1e-4) {
          _dir.divideScalar(tsLen);
          _quat.setFromUnitVectors(_up, _dir);
        } else {
          _quat.identity();
        }
        _scale.set(linkThick, tsLen, linkThick);
        _mat.compose(_pMid, _quat, _scale);
        this.tsLinks.setMatrixAt(i - 1, _mat);

        _pMid.addVectors(_prevNTS, _pNTS).multiplyScalar(0.5);
        _dir.subVectors(_pNTS, _prevNTS);
        const ntsLen = _dir.length();
        if (ntsLen > 1e-4) {
          _dir.divideScalar(ntsLen);
          _quat.setFromUnitVectors(_up, _dir);
        } else {
          _quat.identity();
        }
        _scale.set(linkThick, ntsLen, linkThick);
        _mat.compose(_pMid, _quat, _scale);
        this.ntsLinks.setMatrixAt(i - 1, _mat);
      }

      _prevTS.copy(_pTS);
      _prevNTS.copy(_pNTS);

      // Split base-pair plates showing authentic purine/pyrimidine geometry & H-bond separation during R-loop opening!
      _pMid.addVectors(_pTS, _pNTS).multiplyScalar(0.5);
      _dir.subVectors(_pTS, _pNTS);
      const dist = _dir.length();
      if (dist > 1e-4) {
        _dir.divideScalar(dist);
        _quat.setFromUnitVectors(_up, _dir);
      } else {
        _quat.identity();
      }

      const ntsBase = BASE_SEQUENCE[i % BASE_SEQUENCE.length];
      const isPurineNTS = ntsBase === 'A' || ntsBase === 'G';
      const ntsBaseLen = isPurineNTS ? 1.02 : 0.72;
      const tsBaseLen = isPurineNTS ? 0.72 : 1.02;

      // In R-loop bubble, each base stays attached to its own sugar-phosphate backbone rather than stretching across the cavity
      const plateThickness = effVis * (1 - 0.15 * bubbleEnv);
      _pBase.copy(_pTS).addScaledVector(_dir, -0.22 * tsBaseLen);
      _scale.set(plateThickness, tsBaseLen * effVis, plateThickness);
      _mat.compose(_pBase, _quat, _scale);
      this.tsBases.setMatrixAt(i, _mat);

      _pBase.copy(_pNTS).addScaledVector(_dir, 0.22 * ntsBaseLen);
      _scale.set(plateThickness, ntsBaseLen * effVis, plateThickness);
      _mat.compose(_pBase, _quat, _scale);
      this.ntsBases.setMatrixAt(i, _mat);

      if (bp >= 0 && bp <= 2 && pamIdx < 3) {
        _scale.set(this.showPam ? effVis : 0.001, this.showPam ? effVis : 0.001, this.showPam ? effVis : 0.001);
        _mat.compose(_pMid, _quat, _scale);
        this.pamCapMesh.setMatrixAt(pamIdx, _mat);
        pamIdx++;
      }

      if (bp === -3) {
        this.cleavageRingTS.position.set(x - 0.14, _pTS.y, _pTS.z);
        this.cleavageRingNTS.position.set(x - 0.14, _pNTS.y, _pNTS.z);
      }
    }

    this.tsBackbone.instanceMatrix.needsUpdate = true;
    this.ntsBackbone.instanceMatrix.needsUpdate = true;
    this.tsLinks.instanceMatrix.needsUpdate = true;
    this.ntsLinks.instanceMatrix.needsUpdate = true;
    this.tsBases.instanceMatrix.needsUpdate = true;
    this.ntsBases.instanceMatrix.needsUpdate = true;
    this.pamCapMesh.instanceMatrix.needsUpdate = true;

    const cleaveMat = this.cleavageRingTS.material as THREE.MeshBasicMaterial;
    cleaveMat.opacity = cleave > 0.08 ? Math.min(0.92, cleave * 0.95) : 0;
    this.cleavageRingTS.visible = cleave > 0.08;
    this.cleavageRingNTS.visible = cleave > 0.08;
  }

  public setLayerVisibility(vis: Record<LayerId, boolean>): void {
    this.showDna = vis.DNA;
    this.showPam = vis.PAM;
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
