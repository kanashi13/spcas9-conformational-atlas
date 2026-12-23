// src/three/Scene.ts
// Complete Three.js studio scene controller with RoomEnvironment PBR reflections, software-WebGL guard,
// coalesced requestRender / afterDraw loop, damped camera presets, and raycasted domain picking.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Cas9StateDefinition, LayerId, SlideState } from '../core/types';
import { sampleCyclePose } from '../core/Interpolator';
import { createCycleState, stepCycleState, getNearestState, type CycleMachineState } from '../core/StateMachine';
import { createSlideState, stepSlideState } from '../core/SlideSim';
import { APP_CONFIG, CAMERA_PRESETS, type CameraPreset } from '../config';
import {
  createBackdropGradientTexture,
  createContactShadowTexture,
  createDensityBumpTexture,
  createSolventMoteTexture,
  createStageReticleTexture,
} from './textures';
import { Cas9Model, type RenderStyle } from './Cas9Model';
import { DNAModel } from './DNAModel';

export interface SceneTelemetry {
  progress: number;
  stateIndex: number;
  stateId: string;
  hnhAngleDeg: number;
  hnhRotationDeg: number;
  rLoopOpen: number;
  cleavageState: number;
  playing: boolean;
  loopRange: [number, number] | null;
  slideActive: boolean;
  slideBpOffset: number;
  slidePausedOnPam: boolean;
  pamLockStrength: number;
}

export interface SceneCallbacks {
  onTelemetry: (t: SceneTelemetry) => void;
  onSelectLayer: (id: LayerId | null) => void;
  onContextLost?: () => void;
}

const _camTargetGoal = new THREE.Vector3();
const _camPosGoal = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class Cas9SceneController {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly isSoftwareGl: boolean;
  private readonly cas9: Cas9Model;
  private readonly dna: DNAModel;
  private readonly textures: THREE.Texture[] = [];
  private readonly stageGeos: THREE.BufferGeometry[] = [];
  private readonly stageMats: THREE.Material[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  private states: Cas9StateDefinition[];
  private machine: CycleMachineState;
  private slide: SlideState;
  private callbacks: SceneCallbacks;

  private activeCameraGoal: CameraPreset | null = null;
  private renderBusy = false;
  private renderDirty = false;
  private frameId = 0;
  private lastTickTime = 0;
  private lastTelemetryTime = 0;
  private disposed = false;
  private needsContinuousTick = false;

  private readonly resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    states: Cas9StateDefinition[],
    callbacks: SceneCallbacks,
  ) {
    this.container = container;
    this.states = states;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.machine = createCycleState(APP_CONFIG.defaultStateIndex, Math.max(0, states.length - 1));
    this.slide = createSlideState();

    // Renderer configured with modern PBR color pipeline & software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.setAttribute('data-testid', 'spcas9-canvas');
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D SpCas9 conformational viewer');
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene atmospheric gradient backdrop with subtle matching horizon fog
    this.scene = new THREE.Scene();
    const bgTex = createBackdropGradientTexture();
    this.scene.background = bgTex;
    this.textures.push(bgTex);
    this.scene.fog = new THREE.Fog('#0B121D', 26, 62);

    // Camera framed responsively for both landscape desktop and portrait mobile
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 140);
    const scaleDist = aspect < 1 ? Math.min(2.15, 1.08 / aspect) : 1.0;
    this.camera.position.set(
      CAMERA_PRESETS.overview.position[0],
      CAMERA_PRESETS.overview.position[1] * (aspect < 1 ? 1.18 : 1),
      CAMERA_PRESETS.overview.position[2] * scaleDist,
    );

    // Studio environment reflection via procedural RoomEnvironment (zero external HDRs)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.56;
    this.textures.push(envTex);
    pmrem.dispose();

    // Dramatic museum-grade warm/cool/violet cryo-EM lighting rig
    const hemi = new THREE.HemisphereLight('#B8D6F5', '#1C1A28', 0.44);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFE8C4', 1.95);
    keyLight.position.set(9.0, 12.0, 9.5);
    keyLight.castShadow = !this.isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      const d = 10.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(keyLight);

    // Crisp steel-blue silhouette rim light
    const rimLight = new THREE.DirectionalLight('#7CC2FA', 1.38);
    rimLight.position.set(-10.0, 6.2, -9.0);
    this.scene.add(rimLight);

    // Subtle warm-amber catalytic rim from PAM side
    const pamRim = new THREE.DirectionalLight('#FFCE88', 0.55);
    pamRim.position.set(10.5, 2.0, -6.5);
    this.scene.add(pamRim);

    // Very soft cool-plum under-bounce for sculpted cavities
    const underFill = new THREE.DirectionalLight('#7E6CA3', 0.34);
    underFill.position.set(-4.0, -8.5, 6.5);
    this.scene.add(underFill);

    // Procedural textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const bumpTex = createDensityBumpTexture(maxAniso);
    const shadowTex = createContactShadowTexture();
    const stageTex = createStageReticleTexture(maxAniso);
    const moteTex = createSolventMoteTexture();
    this.textures.push(bumpTex, shadowTex, stageTex, moteTex);

    // Recessed scientific stage, radial contact shadow & suspended ambient solvent motes
    this.buildStage(stageTex, shadowTex);
    this.buildSolventMotes(moteTex);

    // Hero macromolecular models
    this.cas9 = new Cas9Model(bumpTex);
    this.dna = new DNAModel();
    this.scene.add(this.cas9.root, this.dna.root);

    // OrbitControls (damping off on software WebGL for deterministic on-demand response)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.overview.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 46;
    this.controls.maxPolarAngle = Math.PI * 0.84;
    this.controls.update();

    this.controls.addEventListener('change', () => {
      if (!this.disposed) this.requestRender();
    });
    this.controls.addEventListener('start', () => {
      // User manual orbit immediately cancels scripted camera preset glides
      this.activeCameraGoal = null;
    });

    // Pointer pick listeners
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Apply initial pose & emit initial telemetry
    this.applyPoseToScene();
    this.emitTelemetry(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.requestRender();
  }

  private buildStage(stageTex: THREE.CanvasTexture, shadowTex: THREE.CanvasTexture): void {
    const stageY = -3.35;

    // Reticle stage disc
    const reticleGeo = new THREE.PlaneGeometry(17.5, 17.5);
    const reticleMat = new THREE.MeshBasicMaterial({
      map: stageTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const reticle = new THREE.Mesh(reticleGeo, reticleMat);
    reticle.rotation.x = -Math.PI / 2;
    reticle.position.y = stageY;
    this.scene.add(reticle);

    // Soft contact shadow directly underneath complex (offset +0.02 to prevent Z-fighting)
    const shadowGeo = new THREE.PlaneGeometry(12.2, 8.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = stageY + 0.02;
    this.scene.add(shadowPlane);

    // Subtle crisp metallic stage bevel ring
    const ringGeo = new THREE.TorusGeometry(APP_CONFIG.stageRadius, 0.028, 10, 96);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#465872',
      roughness: 0.42,
      metalness: 0.65,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = stageY - 0.02;
    this.scene.add(ring);

    this.stageGeos.push(reticleGeo, shadowGeo, ringGeo);
    this.stageMats.push(reticleMat, shadowMat, ringMat);
  }

  private buildSolventMotes(moteTex: THREE.CanvasTexture): void {
    const count = 190;
    const positions = new Float32Array(count * 3);
    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const r = 6.2 + rand() * 14.5;
      const theta = rand() * Math.PI * 2;
      const y = (rand() - 0.38) * 11.5;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: moteTex,
      size: 0.24,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color('#B5D4F7'),
    });
    const points = new THREE.Points(geo, mat);
    points.name = 'SolventMotes';
    this.scene.add(points);
    this.stageGeos.push(geo);
    this.stageMats.push(mat);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const prevAspect = this.camera.aspect || 1;
    const nextAspect = width / height;
    this.camera.aspect = nextAspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);

    if ((prevAspect >= 1 && nextAspect < 1) || (prevAspect < 1 && nextAspect >= 1)) {
      const base = CAMERA_PRESETS.overview;
      const scaleDist = nextAspect < 1 ? Math.min(2.15, 1.08 / nextAspect) : 1.0;
      this.camera.position.set(
        base.position[0],
        base.position[1] * (nextAspect < 1 ? 1.18 : 1),
        base.position[2] * scaleDist,
      );
      this.controls.target.set(...base.target);
      this.controls.update();
    }
    this.requestRender();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved > 5) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const targets = [...this.cas9.selectableMeshes, ...this.dna.selectableMeshes];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const layerId = hits[0].object.userData.layerId as LayerId | undefined;
      if (layerId) {
        this.callbacks.onSelectLayer(layerId);
        return;
      }
    }
    this.callbacks.onSelectLayer(null);
  };

  private applyPoseToScene(): void {
    const pose = sampleCyclePose(this.states, this.machine.progress, APP_CONFIG.checkpointIndex);
    this.cas9.updatePose(pose);
    this.dna.updatePose(pose, this.slide);
  }

  private emitTelemetry(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastTelemetryTime < 90) return; // Throttle React HUD updates <= ~11Hz
    this.lastTelemetryTime = now;

    const pose = sampleCyclePose(this.states, this.machine.progress, APP_CONFIG.checkpointIndex);
    const nearest = getNearestState(this.states, this.machine.progress);

    this.callbacks.onTelemetry({
      progress: pose.progress,
      stateIndex: nearest.index,
      stateId: nearest.id,
      hnhAngleDeg: pose.hnhAngleFromCheckpointDeg,
      hnhRotationDeg: pose.hnhRotationDeg,
      rLoopOpen: pose.rLoopOpen,
      cleavageState: pose.cleavageState,
      playing: this.machine.playing,
      loopRange: this.machine.loopRange,
      slideActive: this.slide.active,
      slideBpOffset: this.slide.bpOffset,
      slidePausedOnPam: this.slide.pausedOnPam,
      pamLockStrength: this.slide.pamLockStrength,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = window.requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.stepSimulation();
      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      const finish = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (this.renderDirty || this.needsContinuousTick) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(finish);
      } else {
        finish();
      }
    });
  }

  private stepSimulation(): void {
    const now = performance.now();
    const dt = this.lastTickTime === 0 ? 0.016 : Math.min(0.08, (now - this.lastTickTime) / 1000);
    this.lastTickTime = now;

    let active = false;

    const prevProg = this.machine.progress;
    this.machine = stepCycleState(this.machine, dt, this.states.length);
    if (this.machine.playing || Math.abs(this.machine.progress - prevProg) > 1e-4) {
      active = true;
    }

    const prevSlideBp = this.slide.bpOffset;
    const prevPaused = this.slide.pausedOnPam;
    this.slide = stepSlideState(this.slide, dt);
    if ((this.slide.active && !this.slide.pausedOnPam) || Math.abs(this.slide.bpOffset - prevSlideBp) > 1e-4) {
      active = true;
    }
    const pamJustPaused = !prevPaused && this.slide.pausedOnPam;

    // Smoothly glide camera toward preset target when active
    if (this.activeCameraGoal) {
      _camPosGoal.set(...this.activeCameraGoal.position);
      _camTargetGoal.set(...this.activeCameraGoal.target);
      const lambda = this.isSoftwareGl ? 18 : 6.5;
      const alpha = 1 - Math.exp(-lambda * dt);
      this.camera.position.lerp(_camPosGoal, alpha);
      this.controls.target.lerp(_camTargetGoal, alpha);
      if (
        this.camera.position.distanceTo(_camPosGoal) < 0.03 &&
        this.controls.target.distanceTo(_camTargetGoal) < 0.03
      ) {
        this.camera.position.copy(_camPosGoal);
        this.controls.target.copy(_camTargetGoal);
        this.activeCameraGoal = null;
      } else {
        active = true;
      }
    }

    this.applyPoseToScene();
    this.emitTelemetry(pamJustPaused || !active);
    this.needsContinuousTick = active;
  }

  // ---- Public imperative controls (zero React canvas teardown) ----

  public setCallbacks(cb: SceneCallbacks): void {
    this.callbacks = cb;
  }

  public setCycleState(next: CycleMachineState): void {
    this.machine = next;
    this.lastTickTime = performance.now();
    this.applyPoseToScene();
    this.emitTelemetry(true);
    this.needsContinuousTick = true;
    this.requestRender();
  }

  public getCycleState(): CycleMachineState {
    return this.machine;
  }

  public setSlideState(next: SlideState): void {
    this.slide = next;
    this.lastTickTime = performance.now();
    this.applyPoseToScene();
    this.emitTelemetry(true);
    this.needsContinuousTick = true;
    this.requestRender();
  }

  public getSlideState(): SlideState {
    return this.slide;
  }

  public setLayerVisibility(vis: Record<LayerId, boolean>): void {
    this.cas9.setLayerVisibility(vis);
    this.dna.setLayerVisibility(vis);
    this.applyPoseToScene();
    this.requestRender();
  }

  public setSelectedLayer(id: LayerId | null): void {
    this.cas9.setSelectedLayer(id);
    this.requestRender();
  }

  public setRenderStyle(style: RenderStyle): void {
    this.cas9.setRenderStyle(style);
    this.requestRender();
  }

  public goToCameraPreset(presetId: CameraPreset['id']): void {
    const base = CAMERA_PRESETS[presetId];
    const aspect = this.camera.aspect || 1;
    const scaleDist = aspect < 1 ? Math.min(2.15, 1.08 / aspect) : 1.0;
    this.activeCameraGoal = {
      ...base,
      position: [
        base.position[0],
        base.position[1] * (aspect < 1 ? 1.18 : 1),
        base.position[2] * scaleDist,
      ],
    };
    this.lastTickTime = performance.now();
    this.needsContinuousTick = true;
    this.requestRender();
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    this.controls.dispose();
    this.cas9.dispose();
    this.dna.dispose();
    this.stageGeos.forEach((g) => g.dispose());
    this.stageMats.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
