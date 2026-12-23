// src/three/Cas9Model.ts
// High-detail atomic-surface SpCas9 assembly combining ChimeraX-style ambient-occluded
// molecular density InstancedMesh clouds (~900 pseudo-residues), protruding secondary-structure
// alpha-helix ribbons, catalytic Mg2+ active sites, dynamic L1/L2 peptide linkers, and seamless sgRNA.

import * as THREE from 'three';
import type { DomainId, InterpolatedPose, LayerId, Vec3Tuple } from '../core/types';
import { DOMAIN_IDS, getDomainDescriptor } from '../core/DomainRegistry';

export type RenderStyle = 'hybrid' | 'surface' | 'ribbons';

// Reference centroid anchors (4UN3 PAM-recognized pose, scene units centered around origin)
const DOMAIN_BASE_CENTERS: Record<DomainId, Vec3Tuple> = {
  REC1: [-1.75, 0.35, -0.35],
  REC2: [-3.48, -1.02, 0.98],
  REC3: [-2.92, 1.85, -0.22],
  BH: [-0.85, 0.45, 0.15],
  HNH: [1.35, 1.78, 0.62],
  RuvC: [0.55, -1.05, -0.92],
  PI: [2.85, -0.52, 0.22],
};

interface AtomLobe {
  pos: Vec3Tuple;
  radii: Vec3Tuple;
}

// Anatomical multi-lobe volume envelopes defining authentic SpCas9 silhouettes
const DOMAIN_VOLUMES: Record<Exclude<DomainId, 'BH'>, { count: number; lobes: AtomLobe[]; seed: number; atomScale: [number, number] }> = {
  REC1: {
    seed: 1103,
    count: 165,
    atomScale: [0.22, 0.42],
    lobes: [
      { pos: [0.0, 0.0, 0.0], radii: [1.35, 0.95, 1.02] },
      { pos: [0.78, 0.56, -0.18], radii: [0.85, 0.66, 0.72] },
      { pos: [-0.95, -0.28, 0.22], radii: [0.82, 0.62, 0.70] },
      { pos: [0.18, -0.52, 0.52], radii: [0.78, 0.52, 0.62] },
    ],
  },
  REC2: {
    seed: 2207,
    count: 115,
    atomScale: [0.21, 0.38],
    lobes: [
      { pos: [0.0, 0.0, 0.0], radii: [1.18, 0.78, 0.84] },
      { pos: [-0.66, -0.32, 0.36], radii: [0.72, 0.56, 0.64] },
      { pos: [0.76, 0.30, -0.22], radii: [0.64, 0.52, 0.58] },
    ],
  },
  REC3: {
    seed: 3313,
    count: 145,
    atomScale: [0.22, 0.41],
    lobes: [
      { pos: [0.0, 0.0, 0.0], radii: [1.28, 0.88, 1.05] },
      { pos: [0.62, 0.55, 0.28], radii: [0.76, 0.62, 0.72] },
      { pos: [-0.58, -0.48, 0.46], radii: [0.72, 0.52, 0.62] },
      { pos: [-0.45, 0.42, -0.45], radii: [0.68, 0.56, 0.58] },
    ],
  },
  HNH: {
    seed: 4409,
    count: 120,
    atomScale: [0.19, 0.34],
    lobes: [
      { pos: [0.0, 0.0, 0.0], radii: [1.05, 0.80, 0.78] },
      { pos: [-0.72, -0.22, 0.34], radii: [0.62, 0.46, 0.52] },
      { pos: [0.68, 0.36, -0.26], radii: [0.58, 0.52, 0.52] },
    ],
  },
  RuvC: {
    seed: 5501,
    count: 185,
    atomScale: [0.23, 0.44],
    lobes: [
      { pos: [0.0, 0.0, 0.0], radii: [1.72, 0.82, 1.05] },
      { pos: [-1.35, 0.16, 0.28], radii: [0.82, 0.66, 0.72] },
      { pos: [1.22, 0.20, 0.18], radii: [0.78, 0.62, 0.68] },
      { pos: [0.0, -0.52, -0.35], radii: [1.25, 0.50, 0.66] },
    ],
  },
  PI: {
    seed: 6607,
    count: 140,
    atomScale: [0.20, 0.37],
    lobes: [
      { pos: [0.0, 0.0, 0.0], radii: [1.08, 0.94, 0.96] },
      { pos: [0.46, 0.68, 0.42], radii: [0.72, 0.44, 0.58] },
      { pos: [0.52, -0.60, 0.45], radii: [0.70, 0.44, 0.58] },
    ],
  },
};

// Reusable scratch math objects (zero allocations inside render loop)
const _vAnchorA = new THREE.Vector3();
const _vAnchorB = new THREE.Vector3();
const _vCtrl = new THREE.Vector3();
const _vPt = new THREE.Vector3();
const _vNext = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quatTmp = new THREE.Quaternion();
const _scaleTmp = new THREE.Vector3(1, 1, 1);
const _matTmp = new THREE.Matrix4();
const _colTmp = new THREE.Color();
const _colDark = new THREE.Color();
const _colBright = new THREE.Color();

function makeSeededRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildHelixTube(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  turns: number,
  tubeRadius: number,
  segments = 64,
): THREE.TubeGeometry {
  const axis = new THREE.Vector3().subVectors(end, start);
  const len = axis.length();
  const dir = axis.clone().normalize();
  const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();

  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * turns * Math.PI * 2;
    const p = new THREE.Vector3()
      .copy(start)
      .addScaledVector(dir, t * len)
      .addScaledVector(u, Math.cos(angle) * radius)
      .addScaledVector(v, Math.sin(angle) * radius);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments, tubeRadius, 10, false);
}

function buildSmoothRibbon(points: Vec3Tuple[], tubeRadius: number, tubularSegments = 48): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, tubularSegments, tubeRadius, 12, false);
}

export class Cas9Model {
  public readonly root = new THREE.Group();
  public readonly domainGroups: Record<DomainId, THREE.Group>;
  public readonly sgRnaGroup = new THREE.Group();
  public readonly selectableMeshes: THREE.Object3D[] = [];

  private readonly surfaceMeshes = new Map<DomainId, THREE.InstancedMesh>();
  private readonly ribbonMeshes = new Map<DomainId, THREE.Object3D[]>();
  private readonly surfaceMaterials = new Map<LayerId, THREE.MeshPhysicalMaterial>();
  private readonly ribbonMaterials = new Map<DomainId, THREE.MeshPhysicalMaterial>();
  private readonly extraMaterials: THREE.Material[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  private readonly sharedAtomGeo: THREE.SphereGeometry;
  private readonly linker1Mesh: THREE.InstancedMesh;
  private readonly linker2Mesh: THREE.InstancedMesh;
  private readonly linkerCount = 16;
  private readonly hnhArcGuide: THREE.Line;
  private readonly hnhLocalAnchor1 = new THREE.Vector3(0.45, -0.78, -0.55);
  private readonly hnhLocalAnchor2 = new THREE.Vector3(-0.62, -0.68, -0.35);
  private readonly ruvcLocalAnchor1 = new THREE.Vector3(0.75, 0.55, 0.42);
  private readonly ruvcLocalAnchor2 = new THREE.Vector3(-0.68, 0.65, 0.36);

  private renderStyle: RenderStyle = 'hybrid';
  private selectedLayer: LayerId | null = null;
  private layerVisibility: Record<LayerId, boolean> = {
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

  constructor(bumpTexture: THREE.CanvasTexture) {
    this.root.name = 'SpCas9Complex';

    // Shared slightly faceted organic sphere keeps draw calls ultra-low & crisp under SwiftShader + GPUs
    this.sharedAtomGeo = new THREE.SphereGeometry(1.0, 14, 12);
    this.geometries.push(this.sharedAtomGeo);

    // Initialize PBR surface & ribbon materials for each protein domain + sgRNA
    for (const id of [...DOMAIN_IDS, 'sgRNA'] as LayerId[]) {
      const desc = getDomainDescriptor(id);
      const surfMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffffff'), // Multiplied by per-instance ambient-occluded vertex/instance colors!
        roughness: id === 'sgRNA' ? 0.28 : desc.roughness,
        metalness: desc.metalness,
        clearcoat: desc.clearcoat,
        clearcoatRoughness: 0.30,
        bumpMap: bumpTexture,
        bumpScale: id === 'BH' ? 0.025 : 0.085,
      });
      if (id === 'sgRNA' || id === 'BH') {
        surfMat.color.set(desc.color);
      }
      this.surfaceMaterials.set(id, surfMat);

      if (id !== 'sgRNA') {
        const ribMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(desc.color).lerp(new THREE.Color('#ffffff'), 0.24),
          roughness: 0.24,
          metalness: 0.48,
          clearcoat: 0.45,
          clearcoatRoughness: 0.22,
        });
        this.ribbonMaterials.set(id as DomainId, ribMat);
      }
    }

    this.domainGroups = {
      REC1: this.buildDomainWithSurfaceAndRibbons('REC1', () => this.buildREC1Ribbons()),
      REC2: this.buildDomainWithSurfaceAndRibbons('REC2', () => this.buildREC2Ribbons()),
      REC3: this.buildDomainWithSurfaceAndRibbons('REC3', () => this.buildREC3Ribbons()),
      BH: this.buildBridgeHelix(),
      HNH: this.buildHNH(),
      RuvC: this.buildDomainWithSurfaceAndRibbons('RuvC', () => this.buildRuvCRibbons()),
      PI: this.buildDomainWithSurfaceAndRibbons('PI', () => this.buildPIRibbons()),
    };

    for (const id of DOMAIN_IDS) {
      const g = this.domainGroups[id];
      g.position.set(...DOMAIN_BASE_CENTERS[id]);
      this.root.add(g);
    }

    // Dynamic L1 / L2 flexible peptide linkers (creased brass-ivory chain beads)
    const beadGeo = new THREE.SphereGeometry(0.105, 10, 10);
    this.geometries.push(beadGeo);
    const linkerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#D4C1A3'),
      roughness: 0.36,
      metalness: 0.34,
      clearcoat: 0.25,
    });
    this.extraMaterials.push(linkerMat);

    this.linker1Mesh = new THREE.InstancedMesh(beadGeo, linkerMat, this.linkerCount);
    this.linker2Mesh = new THREE.InstancedMesh(beadGeo, linkerMat, this.linkerCount);
    this.linker1Mesh.frustumCulled = false;
    this.linker2Mesh.frustumCulled = false;
    this.linker1Mesh.name = 'L1Linker';
    this.linker2Mesh.name = 'L2Linker';
    this.root.add(this.linker1Mesh, this.linker2Mesh);

    // Subtle dashed trajectory arc guiding eye along HNH quaternion slerp path
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36;
      arcPts.push(
        new THREE.Vector3(
          THREE.MathUtils.lerp(1.35, -0.17, t) + Math.sin(t * Math.PI) * 0.48,
          THREE.MathUtils.lerp(1.78, 1.70, t) + Math.sin(t * Math.PI) * 0.62,
          THREE.MathUtils.lerp(0.62, 1.34, t) + Math.sin(t * Math.PI) * 0.46,
        ),
      );
    }
    const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
    this.geometries.push(arcGeo);
    const arcMat = new THREE.LineDashedMaterial({
      color: 0xe68466,
      transparent: true,
      opacity: 0.55,
      dashSize: 0.16,
      gapSize: 0.12,
    });
    this.extraMaterials.push(arcMat);
    this.hnhArcGuide = new THREE.Line(arcGeo, arcMat);
    this.hnhArcGuide.computeLineDistances();
    this.root.add(this.hnhArcGuide);

    this.buildSgRNA();
    this.root.add(this.sgRnaGroup);

    this.setRenderStyle('hybrid');
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  /**
   * Generates a packed atomic-surface InstancedMesh cloud with ChimeraX-style baked radial ambient occlusion.
   */
  private createAtomicSurfaceCloud(id: Exclude<DomainId, 'BH'>): THREE.InstancedMesh {
    const spec = DOMAIN_VOLUMES[id];
    const desc = getDomainDescriptor(id);
    const surfMat = this.surfaceMaterials.get(id)!;
    const mesh = new THREE.InstancedMesh(this.sharedAtomGeo, surfMat, spec.count);
    mesh.name = `${id}_Surface`;
    mesh.userData.layerId = id;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const baseColor = new THREE.Color(desc.color);
    _colDark.copy(baseColor).multiplyScalar(0.38);
    _colBright.copy(baseColor).lerp(new THREE.Color('#E8EFF7'), 0.22);

    const rand = makeSeededRand(spec.seed);
    const tmpPos = new THREE.Vector3();
    const tmpScale = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();

    for (let i = 0; i < spec.count; i++) {
      const lobe = spec.lobes[i % spec.lobes.length];
      // Bias strongly toward outer shell (r^0.38) so silhouette is crisp, pebbled, and organic!
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const sqrtOneMinusU2 = Math.sqrt(Math.max(0, 1 - u * u));
      const shellFrac = 0.56 + 0.44 * Math.pow(rand(), 0.36);

      const x = lobe.pos[0] + sqrtOneMinusU2 * Math.cos(theta) * lobe.radii[0] * shellFrac;
      const y = lobe.pos[1] + u * lobe.radii[1] * shellFrac;
      const z = lobe.pos[2] + sqrtOneMinusU2 * Math.sin(theta) * lobe.radii[2] * shellFrac;

      const rad = THREE.MathUtils.lerp(spec.atomScale[0], spec.atomScale[1], rand());
      // Subtle organic squash/stretch per pseudo-residue cluster
      tmpPos.set(x, y, z);
      tmpScale.set(rad * (0.9 + rand() * 0.26), rad * (0.86 + rand() * 0.28), rad * (0.9 + rand() * 0.26));
      tmpQuat.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
      _matTmp.compose(tmpPos, tmpQuat, tmpScale);
      mesh.setMatrixAt(i, _matTmp);

      // Baked ambient occlusion + dorsal highlight (mimics ChimeraX cavity shadowing!)
      const distNorm = Math.min(1, Math.hypot(x / 1.4, y / 1.0, z / 1.1));
      const dorsal = THREE.MathUtils.clamp(0.45 + 0.35 * (y / 1.2) + 0.15 * distNorm, 0, 1);
      const jitter = (rand() - 0.5) * 0.10;
      const ao = THREE.MathUtils.clamp(0.28 + 0.62 * distNorm * dorsal + jitter, 0.08, 1.0);
      _colTmp.copy(_colDark).lerp(_colBright, ao);
      mesh.setColorAt(i, _colTmp);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();

    this.surfaceMeshes.set(id, mesh);
    this.selectableMeshes.push(mesh);
    return mesh;
  }

  private buildDomainWithSurfaceAndRibbons(
    id: Exclude<DomainId, 'BH'>,
    buildRibbons: () => THREE.Object3D[],
  ): THREE.Group {
    const g = new THREE.Group();
    g.name = id;
    g.userData.layerId = id;

    const surface = this.createAtomicSurfaceCloud(id);
    g.add(surface);

    const ribbons = buildRibbons();
    for (const r of ribbons) {
      r.userData.layerId = id;
      r.castShadow = true;
      r.receiveShadow = true;
      g.add(r);
      this.selectableMeshes.push(r);
    }
    this.ribbonMeshes.set(id, ribbons);
    return g;
  }

  private buildREC1Ribbons(): THREE.Object3D[] {
    const m = this.ribbonMaterials.get('REC1')!;
    return [
      new THREE.Mesh(
        this.trackGeo(buildHelixTube(new THREE.Vector3(-1.18, 0.32, 0.72), new THREE.Vector3(0.85, 0.78, 0.56), 0.18, 5.0, 0.078, 56)),
        m,
      ),
      new THREE.Mesh(
        this.trackGeo(buildHelixTube(new THREE.Vector3(-0.78, -0.58, -0.62), new THREE.Vector3(1.02, 0.08, -0.68), 0.17, 4.6, 0.074, 52)),
        m,
      ),
      new THREE.Mesh(
        this.trackGeo(buildSmoothRibbon([[-1.38, 0.08, 0.42], [-0.42, 0.96, 0.30], [0.72, 0.92, -0.18], [1.22, 0.14, -0.48]], 0.085, 42)),
        m,
      ),
    ];
  }

  private buildREC2Ribbons(): THREE.Object3D[] {
    const m = this.ribbonMaterials.get('REC2')!;
    return [
      new THREE.Mesh(
        this.trackGeo(buildHelixTube(new THREE.Vector3(-1.02, 0.08, 0.68), new THREE.Vector3(0.62, 0.58, 0.42), 0.16, 4.4, 0.075, 48)),
        m,
      ),
      new THREE.Mesh(
        this.trackGeo(buildHelixTube(new THREE.Vector3(-0.68, -0.54, 0.42), new THREE.Vector3(0.42, -0.22, 0.72), 0.15, 3.6, 0.068, 42)),
        m,
      ),
      new THREE.Mesh(
        this.trackGeo(buildSmoothRibbon([[-1.15, -0.24, -0.05], [-0.36, -0.82, 0.58], [0.62, -0.54, 0.48], [0.96, 0.22, -0.12]], 0.08, 36)),
        m,
      ),
    ];
  }

  private buildREC3Ribbons(): THREE.Object3D[] {
    const m = this.ribbonMaterials.get('REC3')!;
    return [
      new THREE.Mesh(
        this.trackGeo(buildHelixTube(new THREE.Vector3(-0.92, 0.48, -0.72), new THREE.Vector3(0.82, 0.88, -0.32), 0.17, 4.8, 0.078, 52)),
        m,
      ),
      new THREE.Mesh(
        this.trackGeo(buildHelixTube(new THREE.Vector3(-0.76, -0.32, 0.78), new THREE.Vector3(0.76, -0.12, 0.82), 0.15, 4.0, 0.072, 44)),
        m,
      ),
      new THREE.Mesh(
        this.trackGeo(buildSmoothRibbon([[-1.12, -0.06, 0.72], [-0.14, -0.74, 0.96], [0.88, -0.34, 0.78]], 0.085, 34)),
        m,
      ),
    ];
  }

  private buildBridgeHelix(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'BH';
    g.userData.layerId = 'BH';
    const mat = this.surfaceMaterials.get('BH')!;

    const helix = new THREE.Mesh(
      this.trackGeo(buildHelixTube(new THREE.Vector3(-1.38, -0.26, 0.28), new THREE.Vector3(1.42, 0.22, -0.26), 0.23, 6.8, 0.105, 84)),
      mat,
    );
    const spine = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 2.86, 16)),
      mat,
    );
    spine.rotation.z = -Math.PI / 2 + 0.17;
    spine.rotation.y = 0.19;
    g.add(helix, spine);

    // Conserved arginine side-chain fingers radiating outward from the Bridge Helix
    const studMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F2CF86'),
      roughness: 0.22,
      metalness: 0.72,
      clearcoat: 0.42,
    });
    this.extraMaterials.push(studMat);
    const studGeo = this.trackGeo(new THREE.CapsuleGeometry(0.048, 0.20, 6, 10));
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8;
      const angle = t * Math.PI * 6;
      const stud = new THREE.Mesh(studGeo, studMat);
      stud.position.set(
        THREE.MathUtils.lerp(-1.2, 1.2, t),
        THREE.MathUtils.lerp(-0.22, 0.19, t) + Math.cos(angle) * 0.34,
        THREE.MathUtils.lerp(0.24, -0.22, t) + Math.sin(angle) * 0.34,
      );
      stud.rotation.z = Math.cos(angle);
      stud.rotation.x = Math.sin(angle);
      g.add(stud);
    }

    const parts = [helix, spine];
    parts.forEach((p) => {
      p.userData.layerId = 'BH';
      p.castShadow = true;
      p.receiveShadow = true;
      this.selectableMeshes.push(p);
    });
    this.ribbonMeshes.set('BH', parts);
    return g;
  }

  private buildHNH(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'HNH';
    g.userData.layerId = 'HNH';

    const surface = this.createAtomicSurfaceCloud('HNH');
    g.add(surface);

    const ribMat = this.ribbonMaterials.get('HNH')!;
    const crestHelix = new THREE.Mesh(
      this.trackGeo(buildHelixTube(new THREE.Vector3(-0.78, 0.58, 0.30), new THREE.Vector3(0.86, 0.46, -0.35), 0.15, 4.4, 0.08, 48)),
      ribMat,
    );
    const flankHelix = new THREE.Mesh(
      this.trackGeo(buildHelixTube(new THREE.Vector3(-0.88, -0.18, 0.48), new THREE.Vector3(0.45, -0.58, 0.56), 0.14, 3.8, 0.072, 42)),
      ribMat,
    );

    // Hero ββα-metal catalytic active-site cradle (His840 + coordinated Mg2+ ion)
    const ringMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#FFD2B8'),
      roughness: 0.20,
      metalness: 0.55,
      clearcoat: 0.65,
    });
    const mgMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#4DE8B4'),
      emissive: new THREE.Color('#168C64'),
      emissiveIntensity: 1.1,
      roughness: 0.14,
      metalness: 0.35,
      clearcoat: 0.9,
    });
    this.extraMaterials.push(ringMat, mgMat);

    const activeRing = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.28, 0.048, 14, 32)), ringMat);
    activeRing.position.set(-0.28, -0.18, 0.88);
    const activeOuter = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.42, 0.022, 10, 32)), ringMat);
    activeOuter.position.set(-0.28, -0.18, 0.90);
    const mgIon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.155, 18, 18)), mgMat);
    mgIon.position.set(-0.28, -0.18, 0.96);

    const ribbonParts: THREE.Object3D[] = [crestHelix, flankHelix, activeRing, activeOuter, mgIon];
    ribbonParts.forEach((p) => {
      p.userData.layerId = 'HNH';
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);
      this.selectableMeshes.push(p);
    });
    this.ribbonMeshes.set('HNH', ribbonParts);
    return g;
  }

  private buildRuvCRibbons(): THREE.Object3D[] {
    const m = this.ribbonMaterials.get('RuvC')!;
    const keel = new THREE.Mesh(
      this.trackGeo(buildSmoothRibbon([[-1.72, -0.35, 0.12], [-0.45, -0.86, -0.22], [0.85, -0.80, -0.15], [1.66, -0.22, 0.22]], 0.11, 44)),
      m,
    );
    const h1 = new THREE.Mesh(
      this.trackGeo(buildHelixTube(new THREE.Vector3(-1.38, 0.18, 0.72), new THREE.Vector3(-0.35, 0.42, 0.88), 0.15, 3.6, 0.072, 42)),
      m,
    );
    const h2 = new THREE.Mesh(
      this.trackGeo(buildHelixTube(new THREE.Vector3(0.42, 0.42, 0.85), new THREE.Vector3(1.32, 0.18, 0.68), 0.15, 3.6, 0.072, 42)),
      m,
    );

    const mgMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#4DE8B4'),
      emissive: new THREE.Color('#168C64'),
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.35,
    });
    this.extraMaterials.push(mgMat);
    const ionGeo = this.trackGeo(new THREE.SphereGeometry(0.12, 16, 16));
    const ion1 = new THREE.Mesh(ionGeo, mgMat);
    ion1.position.set(-0.22, 0.35, 1.02);
    const ion2 = new THREE.Mesh(ionGeo, mgMat);
    ion2.position.set(0.24, 0.32, 1.04);
    return [keel, h1, h2, ion1, ion2];
  }

  private buildPIRibbons(): THREE.Object3D[] {
    const m = this.ribbonMaterials.get('PI')!;
    const wrap = new THREE.Mesh(
      this.trackGeo(buildSmoothRibbon([[-0.78, 0.75, -0.35], [0.16, 0.98, 0.25], [0.98, 0.48, 0.62]], 0.095, 34)),
      m,
    );

    // Arg1333 / Arg1335 PAM-reading fingers poised into the 5'-NGG-3' major groove
    const fingerMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#F2B252'),
      emissive: new THREE.Color('#6B3F05'),
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.62,
      clearcoat: 0.5,
    });
    this.extraMaterials.push(fingerMat);
    const f1 = new THREE.Mesh(this.trackGeo(new THREE.CapsuleGeometry(0.075, 0.52, 8, 12)), fingerMat);
    f1.position.set(0.58, 0.26, 0.66);
    f1.rotation.x = Math.PI * 0.42;
    f1.rotation.z = -0.35;
    const f2 = new THREE.Mesh(this.trackGeo(new THREE.CapsuleGeometry(0.075, 0.52, 8, 12)), fingerMat);
    f2.position.set(0.60, -0.22, 0.68);
    f2.rotation.x = Math.PI * 0.58;
    f2.rotation.z = -0.35;

    const jawArc = new THREE.Mesh(
      this.trackGeo(buildHelixTube(new THREE.Vector3(-0.35, -0.68, 0.72), new THREE.Vector3(0.88, -0.52, 0.78), 0.14, 3.6, 0.07, 40)),
      m,
    );
    return [wrap, f1, f2, jawArc];
  }

  private buildSgRNA(): void {
    this.sgRnaGroup.name = 'sgRNA';
    const mat = this.surfaceMaterials.get('sgRNA')!;

    // Single seamless continuous ribbon: 20-nt spacer -> repeat:anti-repeat stem-loop -> nexus scaffold
    const unifiedRibbon = new THREE.Mesh(
      this.trackGeo(
        buildSmoothRibbon(
          [
            [-3.75, -0.02, 0.45],
            [-2.45, 0.06, 0.68],
            [-1.10, 0.02, 0.78],
            [0.35, -0.06, 0.76],
            [1.42, -0.06, 0.56],
            [1.98, 0.18, 0.05],
            [2.38, 0.85, -0.68],
            [2.58, 1.62, -1.18],
            [1.96, 1.88, -1.55],
            [1.56, 1.24, -1.28],
            [1.76, 0.36, -0.88],
            [1.36, -0.42, -1.68],
            [0.12, -0.74, -2.05],
            [-0.84, -0.14, -1.94],
            [-0.54, 0.88, -1.78],
            [-0.12, 1.20, -1.50],
          ],
          0.105,
          148,
        ),
      ),
      mat,
    );
    this.sgRnaGroup.add(unifiedRibbon);

    // Individual RNA phosphate beads & base-pairing teeth along spacer
    const beadGeo = this.trackGeo(new THREE.SphereGeometry(0.115, 10, 10));
    const toothGeo = this.trackGeo(new THREE.BoxGeometry(0.065, 0.055, 0.28));
    for (let i = 0; i < 19; i++) {
      const t = i / 18;
      const x = THREE.MathUtils.lerp(-3.65, 1.32, t);
      const y = THREE.MathUtils.lerp(-0.03, -0.08, t) + Math.sin(t * Math.PI) * 0.09;
      const z = THREE.MathUtils.lerp(0.48, 0.62, t) + Math.sin(t * Math.PI) * 0.16;
      const bead = new THREE.Mesh(beadGeo, mat);
      bead.position.set(x, y, z);
      const tooth = new THREE.Mesh(toothGeo, mat);
      tooth.position.set(x, y - 0.06, z - 0.15);
      tooth.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.08;
      this.sgRnaGroup.add(bead, tooth);
    }

    this.sgRnaGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.layerId = 'sgRNA';
        child.castShadow = true;
        child.receiveShadow = true;
        this.selectableMeshes.push(child);
      }
    });
  }

  public setRenderStyle(style: RenderStyle): void {
    this.renderStyle = style;
    for (const id of DOMAIN_IDS) {
      if (id === 'BH') continue;
      const surf = this.surfaceMeshes.get(id);
      const surfMat = this.surfaceMaterials.get(id)!;
      const ribs = this.ribbonMeshes.get(id) ?? [];

      if (style === 'surface') {
        if (surf) surf.visible = this.layerVisibility[id];
        surfMat.transparent = false;
        surfMat.opacity = 1.0;
        surfMat.depthWrite = true;
        ribs.forEach((r) => {
          r.visible = id === 'HNH' || id === 'PI' || id === 'RuvC'; // keep active-site ions visible
        });
      } else if (style === 'ribbons') {
        if (surf) surf.visible = this.layerVisibility[id];
        surfMat.transparent = true;
        surfMat.opacity = 0.14;
        surfMat.depthWrite = false;
        ribs.forEach((r) => {
          r.visible = true;
        });
      } else {
        // hybrid: rich ChimeraX atomic surface + gleaming exposed secondary-structure helices
        if (surf) surf.visible = this.layerVisibility[id];
        surfMat.transparent = false;
        surfMat.opacity = 1.0;
        surfMat.depthWrite = true;
        ribs.forEach((r) => {
          r.visible = true;
        });
      }
      surfMat.needsUpdate = true;
    }
  }

  public updatePose(pose: InterpolatedPose): void {
    for (const id of DOMAIN_IDS) {
      const g = this.domainGroups[id];
      const base = DOMAIN_BASE_CENTERS[id];
      const tr = pose.domains[id];
      g.position.set(base[0] + tr.pos[0], base[1] + tr.pos[1], base[2] + tr.pos[2]);
      g.quaternion.set(tr.quat[0], tr.quat[1], tr.quat[2], tr.quat[3]);
      g.visible = this.layerVisibility[id];
    }

    const sgScale = Math.max(0.001, pose.sgRnaVisibility);
    this.sgRnaGroup.visible = this.layerVisibility.sgRNA && pose.sgRnaVisibility > 0.03;
    this.sgRnaGroup.scale.setScalar(0.35 + 0.65 * sgScale);
    this.sgRnaGroup.position.y = (1 - sgScale) * 0.45;

    this.hnhArcGuide.visible = this.layerVisibility.HNH && pose.dnaVisibility > 0.2;

    const linkersVisible = this.layerVisibility.HNH && this.layerVisibility.RuvC;
    this.linker1Mesh.visible = linkersVisible;
    this.linker2Mesh.visible = linkersVisible;
    if (linkersVisible) {
      this.updateLinkerChain(
        this.linker1Mesh,
        this.domainGroups.RuvC,
        this.ruvcLocalAnchor1,
        this.domainGroups.HNH,
        this.hnhLocalAnchor1,
        0.55,
      );
      this.updateLinkerChain(
        this.linker2Mesh,
        this.domainGroups.RuvC,
        this.ruvcLocalAnchor2,
        this.domainGroups.HNH,
        this.hnhLocalAnchor2,
        0.48,
      );
    }
  }

  private updateLinkerChain(
    mesh: THREE.InstancedMesh,
    groupA: THREE.Group,
    localA: THREE.Vector3,
    groupB: THREE.Group,
    localB: THREE.Vector3,
    archLift: number,
  ): void {
    groupA.updateMatrix();
    groupB.updateMatrix();
    _vAnchorA.copy(localA).applyMatrix4(groupA.matrix);
    _vAnchorB.copy(localB).applyMatrix4(groupB.matrix);

    _vCtrl.addVectors(_vAnchorA, _vAnchorB).multiplyScalar(0.5);
    _vCtrl.y += archLift;
    _vCtrl.z += 0.22;

    for (let i = 0; i < this.linkerCount; i++) {
      const t = i / (this.linkerCount - 1);
      const omt = 1 - t;
      _vPt.set(
        omt * omt * _vAnchorA.x + 2 * omt * t * _vCtrl.x + t * t * _vAnchorB.x,
        omt * omt * _vAnchorA.y + 2 * omt * t * _vCtrl.y + t * t * _vAnchorB.y,
        omt * omt * _vAnchorA.z + 2 * omt * t * _vCtrl.z + t * t * _vAnchorB.z,
      );

      const t2 = Math.min(1, t + 0.05);
      const omt2 = 1 - t2;
      _vNext.set(
        omt2 * omt2 * _vAnchorA.x + 2 * omt2 * t2 * _vCtrl.x + t2 * t2 * _vAnchorB.x,
        omt2 * omt2 * _vAnchorA.y + 2 * omt2 * t2 * _vCtrl.y + t2 * t2 * _vAnchorB.y,
        omt2 * omt2 * _vAnchorA.z + 2 * omt2 * t2 * _vCtrl.z + t2 * t2 * _vAnchorB.z,
      );

      _vDir.subVectors(_vNext, _vPt);
      if (_vDir.lengthSq() > 1e-6) {
        _vDir.normalize();
        _quatTmp.setFromUnitVectors(_up, _vDir);
      } else {
        _quatTmp.identity();
      }
      const s = 0.86 + Math.sin(t * Math.PI) * 0.24;
      _scaleTmp.set(s, s * 1.18, s);
      _matTmp.compose(_vPt, _quatTmp, _scaleTmp);
      mesh.setMatrixAt(i, _matTmp);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  public setLayerVisibility(vis: Record<LayerId, boolean>): void {
    this.layerVisibility = { ...vis };
    for (const id of DOMAIN_IDS) {
      this.domainGroups[id].visible = vis[id];
    }
    this.sgRnaGroup.visible = vis.sgRNA;
    this.setRenderStyle(this.renderStyle);
  }

  public setSelectedLayer(id: LayerId | null): void {
    this.selectedLayer = id;
    for (const [layerId, mat] of this.surfaceMaterials.entries()) {
      if (this.selectedLayer === null) {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        if (this.renderStyle !== 'ribbons' || layerId === 'sgRNA' || layerId === 'BH') {
          mat.opacity = 1;
          mat.transparent = false;
        }
      } else if (layerId === this.selectedLayer) {
        mat.emissive.set(getDomainDescriptor(layerId).color);
        mat.emissiveIntensity = 0.42;
        mat.opacity = 1;
        mat.transparent = false;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        mat.opacity = this.renderStyle === 'ribbons' ? 0.08 : 0.24;
        mat.transparent = true;
      }
      mat.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.surfaceMaterials.forEach((m) => m.dispose());
    this.ribbonMaterials.forEach((m) => m.dispose());
    this.extraMaterials.forEach((m) => m.dispose());
  }
}
