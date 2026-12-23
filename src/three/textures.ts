// src/three/textures.ts
// Zero-dependency procedural CanvasTextures for cryo-EM micro-relief, contact shadow,
// studio backdrop dome gradient, soft solvent ion mote sprite, and laboratory stage reticle.

import * as THREE from 'three';

/**
 * Generates a tileable grayscale cellular/frosted bump map mimicking cryo-EM electron density surface micro-relief.
 */
export function createDensityBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 620; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 18;
    const bright = rand() > 0.45 ? 210 : 52;
    const alpha = 0.08 + rand() * 0.16;

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const cx = x + ox * size;
        const cy = y + oy * size;
        if (cx < -r || cx > size + r || cy < -r || cy > size + r) continue;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(${bright},${bright},${bright},${alpha})`);
        grad.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow texture for grounding the macromolecular complex over the stage.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.49);
  grad.addColorStop(0, 'rgba(2, 4, 9, 0.78)');
  grad.addColorStop(0.5, 'rgba(4, 8, 16, 0.36)');
  grad.addColorStop(1, 'rgba(4, 8, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a calibrated scientific circular stage reticle texture with fine degree ticks and subtle specular sheen.
 */
export function createStageReticleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);

  const floorGrad = ctx.createRadialGradient(c, c, size * 0.02, c, c, size * 0.49);
  floorGrad.addColorStop(0, 'rgba(38, 54, 78, 0.58)');
  floorGrad.addColorStop(0.55, 'rgba(18, 27, 40, 0.36)');
  floorGrad.addColorStop(1, 'rgba(7, 10, 16, 0.0)');
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.arc(c, c, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  const radii = [0.14, 0.25, 0.36, 0.44, 0.47];
  radii.forEach((rf, idx) => {
    ctx.strokeStyle =
      idx === 4
        ? 'rgba(138, 178, 224, 0.34)'
        : idx === 3
          ? 'rgba(138, 178, 224, 0.20)'
          : 'rgba(120, 155, 195, 0.11)';
    ctx.lineWidth = idx === 4 ? 2.2 : 1.15;
    ctx.beginPath();
    ctx.arc(c, c, size * rf, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Crisp Angstrom degree ticks
  for (let deg = 0; deg < 360; deg += 3) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    const rOuter = size * 0.47;
    const rInner = size * (isMajor ? 0.435 : isMid ? 0.450 : 0.460);
    ctx.strokeStyle = isMajor ? 'rgba(180, 210, 240, 0.42)' : 'rgba(130, 165, 205, 0.15)';
    ctx.lineWidth = isMajor ? 2 : 0.9;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(rad) * rInner, c + Math.sin(rad) * rInner);
    ctx.lineTo(c + Math.cos(rad) * rOuter, c + Math.sin(rad) * rOuter);
    ctx.stroke();
  }

  // Orthogonal scale axes
  ctx.strokeStyle = 'rgba(130, 165, 205, 0.10)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(c - size * 0.44, c);
  ctx.lineTo(c + size * 0.44, c);
  ctx.moveTo(c, c - size * 0.44);
  ctx.lineTo(c, c + size * 0.44);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle radial darkroom studio backdrop texture for deep atmospheric figure-ground contrast.
 */
export function createBackdropGradientTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#070B12');
  g.addColorStop(0.32, '#0D1522');
  g.addColorStop(0.55, '#132033');
  g.addColorStop(0.80, '#0B111A');
  g.addColorStop(1, '#05080D');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // Subtle warm-blue studio halo behind the molecular focal zone
  const halo = ctx.createRadialGradient(width * 0.5, height * 0.48, 8, width * 0.5, height * 0.48, width * 0.46);
  halo.addColorStop(0, 'rgba(58, 92, 134, 0.24)');
  halo.addColorStop(0.55, 'rgba(26, 42, 66, 0.08)');
  halo.addColorStop(1, 'rgba(8, 12, 18, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp, soft bokeh circle sprite for suspended solvent/ion depth motes.
 */
export function createSolventMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(220, 236, 255, 0.95)');
  g.addColorStop(0.35, 'rgba(165, 200, 240, 0.35)');
  g.addColorStop(1, 'rgba(120, 160, 210, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
