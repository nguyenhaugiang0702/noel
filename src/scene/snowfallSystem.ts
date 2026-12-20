import * as THREE from 'three';

export type SnowfallStyleId =
  | 'gentle'
  | 'crystal'
  | 'vortex'
  | 'flurry'
  | 'starlight'
  | 'bokeh';
  | 'starlight';

export interface SnowfallStyleSpec {
  id: SnowfallStyleId;
  label: string;
  textureKind: 'soft' | 'crystal' | 'diamond' | 'bokeh';
  textureKind: 'soft' | 'crystal' | 'diamond';
  /** Base point size in world units */
  size: number;
  /** Base material opacity (0..1) */
  opacity: number;
  /** Subtle luminous tint color */
  colorHex: number;
  /** Multiplier applied to each flake's base fall speed */
  fallSpeedMul: number;
  /** Horizontal sine sway amplitude */
  swayAmp: number;
  /** Horizontal sine sway frequency */
  swayFreq: number;
  /** Steady diagonal breeze velocity on X / Z (world units / sec) */
  driftX: number;
  driftZ: number;
  /** Tangential swirl speed around the central Christmas tree */
  vortexSpeed: number;
  /** Gentle vertical bobbing amplitude (for dreamy/floating dust styles) */
  bobAmp: number;
  /** Gentle opacity shimmer amplitude */
  shimmerAmp: number;
}

export interface SnowBuildTarget {
  x: number;
  y: number;
  z: number;
  strength: number;
}

export interface SnowWindGust {
  strength: number;
  dirX: number;
  dirZ: number;
}

export interface SnowfallSystemHandle {
  /** Soft radial glow texture shared with snowman builder vortex/puffs */
  softGlowTexture: THREE.CanvasTexture;
  /** Advances snowfall physics and automatically switches style on each wind gust */
  update: (
    elapsed: number,
    dt: number,
    buildTarget: SnowBuildTarget | null,
    windGust: SnowWindGust
  ) => void;
  /** Manually switch to the next snowfall style (also called automatically on each wind gust) */
  nextStyle: () => SnowfallStyleSpec;
  /** Current active snowfall style metadata */
  getCurrentStyle: () => SnowfallStyleSpec;
  dispose: () => void;
}

export const SNOWFALL_STYLES: readonly SnowfallStyleSpec[] = [
  {
    id: 'gentle',
    label: 'Tuyết rơi êm dịu',
    textureKind: 'soft',
    size: 0.22,
    opacity: 0.82,
    colorHex: 0xffffff,
    fallSpeedMul: 1.0,
    swayAmp: 0.2,
    swayFreq: 0.75,
    driftX: 0,
    driftZ: 0,
    vortexSpeed: 0,
    bobAmp: 0,
    shimmerAmp: 0.02,
  },
  {
    id: 'crystal',
    label: 'Hoa tuyết 6 cánh lơ lửng',
    textureKind: 'crystal',
    size: 0.35,
    opacity: 0.88,
    colorHex: 0xdff4ff,
    fallSpeedMul: 0.68,
    swayAmp: 0.56,
    swayFreq: 1.15,
    driftX: 0.16,
    driftZ: 0.08,
    vortexSpeed: 0,
    bobAmp: 0.12,
    shimmerAmp: 0.06,
  },
  {
    id: 'vortex',
    label: 'Lốc tuyết xoay quanh cây thông',
    textureKind: 'soft',
    size: 0.24,
    opacity: 0.85,
    colorHex: 0xd6f0ff,
    fallSpeedMul: 0.88,
    swayAmp: 0.18,
    swayFreq: 1.3,
    driftX: 0,
    driftZ: 0,
    vortexSpeed: 1.65,
    bobAmp: 0.08,
    shimmerAmp: 0.05,
  },
  {
    id: 'flurry',
    label: 'Mưa tuyết xiên mùa đông',
    textureKind: 'soft',
    size: 0.2,
    opacity: 0.86,
    colorHex: 0xeef7ff,
    fallSpeedMul: 1.55,
    swayAmp: 0.32,
    swayFreq: 2.1,
    driftX: 1.9,
    driftZ: 0.65,
    vortexSpeed: 0,
    bobAmp: 0,
    shimmerAmp: 0.03,
  },
  {
    id: 'starlight',
    label: 'Bụi tuyết sao ánh kim',
    textureKind: 'diamond',
    size: 0.31,
    opacity: 0.9,
    colorHex: 0xfff2cc,
    fallSpeedMul: 0.48,
    swayAmp: 0.34,
    swayFreq: 0.95,
    driftX: -0.15,
    driftZ: 0.1,
    vortexSpeed: 0.25,
    bobAmp: 0.36,
    shimmerAmp: 0.11,
  },
  {
    id: 'bokeh',
    label: 'Tuyết bông lớn mơ màng',
    textureKind: 'bokeh',
    size: 0.42,
    opacity: 0.68,
    colorHex: 0xfff0f7,
    fallSpeedMul: 0.58,
    swayAmp: 0.44,
    swayFreq: 0.65,
    driftX: 0.22,
    driftZ: -0.14,
    vortexSpeed: 0,
    bobAmp: 0.16,
    shimmerAmp: 0.05,
  },
] as const;

function createSoftPuffTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCrystalSnowflakeTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const radius = half * 0.82;

    // Soft icy halo core
    const halo = ctx.createRadialGradient(half, half, 0, half, half, half);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
    halo.addColorStop(0.35, 'rgba(210, 240, 255, 0.28)');
    halo.addColorStop(1, 'rgba(210, 240, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    // Crisp 6-pointed crystalline branches
    ctx.save();
    ctx.translate(half, half);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(180, 232, 255, 0.9)';
    ctx.shadowBlur = 6;

    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius);
      ctx.stroke();

      // Outer & inner crystal V-branches
      ctx.lineWidth = 2.4;
      for (const [ratio, lenRatio] of [
        [0.45, 0.24],
        [0.72, 0.2],
      ] as const) {
        const y = -radius * ratio;
        const b = radius * lenRatio;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(-b * 0.72, y - b * 0.68);
        ctx.moveTo(0, y);
        ctx.lineTo(b * 0.72, y - b * 0.68);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createDiamondStarTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const outer = half * 0.86;
    const inner = half * 0.18;

    const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    glow.addColorStop(0.32, 'rgba(255, 238, 185, 0.45)');
    glow.addColorStop(1, 'rgba(255, 224, 140, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(255, 232, 160, 0.95)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outer : inner;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createBokehFlakeTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.68)');
    grad.addColorStop(0.78, 'rgba(255, 240, 250, 0.82)');
    grad.addColorStop(0.92, 'rgba(255, 240, 250, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dynamic 3D winter snowfall system that smoothly morphs into a new snowfall
 * pattern (texture, size, color tint & movement physics) every time a winter
 * wind gust sweeps across the scene.
 */
export function createSnowfallSystem(
  scene: THREE.Scene,
  snowCount = 1400
): SnowfallSystemHandle {
  const textures: Record<SnowfallStyleSpec['textureKind'], THREE.CanvasTexture> =
  {
    soft: createSoftPuffTexture(64),
    crystal: createCrystalSnowflakeTexture(128),
    diamond: createDiamondStarTexture(128),
    bokeh: createBokehFlakeTexture(128),
  };

  const snowGeo = new THREE.BufferGeometry();
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  const snowPhases = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 32;
    snowPositions[i * 3 + 1] = Math.random() * 18;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    snowSpeeds[i] = 0.6 + Math.random() * 1.1;
    snowPhases[i] = Math.random() * Math.PI * 2;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));

  let styleIndex = 0;
  let currentSpec: SnowfallStyleSpec = SNOWFALL_STYLES[0];
  let gustSwitchArmed = true;

  // Live smoothly-interpolated physics & visual parameters
  const live = {
    size: currentSpec.size,
    opacity: currentSpec.opacity,
    fallSpeedMul: currentSpec.fallSpeedMul,
    swayAmp: currentSpec.swayAmp,
    swayFreq: currentSpec.swayFreq,
    driftX: currentSpec.driftX,
    driftZ: currentSpec.driftZ,
    vortexSpeed: currentSpec.vortexSpeed,
    bobAmp: currentSpec.bobAmp,
    shimmerAmp: currentSpec.shimmerAmp,
  };
  const liveColor = new THREE.Color(currentSpec.colorHex);
  const targetColor = new THREE.Color(currentSpec.colorHex);

  const snowMat = new THREE.PointsMaterial({
    map: textures[currentSpec.textureKind],
    color: liveColor.clone(),
    size: currentSpec.size,
    transparent: true,
    opacity: currentSpec.opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const snowSystem = new THREE.Points(snowGeo, snowMat);
  scene.add(snowSystem);

  function applyStyle(index: number): SnowfallStyleSpec {
    styleIndex = ((index % SNOWFALL_STYLES.length) + SNOWFALL_STYLES.length) % SNOWFALL_STYLES.length;
    currentSpec = SNOWFALL_STYLES[styleIndex];
    targetColor.setHex(currentSpec.colorHex);
    const nextTex = textures[currentSpec.textureKind];
    if (snowMat.map !== nextTex) {
      snowMat.map = nextTex;
      snowMat.needsUpdate = true;
    }
    return currentSpec;
  }

  function nextStyle(): SnowfallStyleSpec {
    return applyStyle(styleIndex + 1);
  }

  function update(
    elapsed: number,
    dt: number,
    buildTarget: SnowBuildTarget | null,
    windGust: SnowWindGust
  ): void {
    // Automatically morph into the next snowfall style right at the peak of each wind gust
    if (windGust.strength >= 0.72 && gustSwitchArmed) {
      gustSwitchArmed = false;
      nextStyle();
    } else if (windGust.strength <= 0.05) {
      gustSwitchArmed = true;
    }

    // Smoothly blend visual & physics parameters so style transitions feel organic
    const blend = 1 - Math.exp(-3.2 * dt);
    live.size += (currentSpec.size - live.size) * blend;
    live.opacity += (currentSpec.opacity - live.opacity) * blend;
    live.fallSpeedMul += (currentSpec.fallSpeedMul - live.fallSpeedMul) * blend;
    live.swayAmp += (currentSpec.swayAmp - live.swayAmp) * blend;
    live.swayFreq += (currentSpec.swayFreq - live.swayFreq) * blend;
    live.driftX += (currentSpec.driftX - live.driftX) * blend;
    live.driftZ += (currentSpec.driftZ - live.driftZ) * blend;
    live.vortexSpeed += (currentSpec.vortexSpeed - live.vortexSpeed) * blend;
    live.bobAmp += (currentSpec.bobAmp - live.bobAmp) * blend;
    live.shimmerAmp += (currentSpec.shimmerAmp - live.shimmerAmp) * blend;

    liveColor.lerp(targetColor, blend);
    snowMat.color.copy(liveColor);
    snowMat.size = live.size;
    snowMat.opacity = THREE.MathUtils.clamp(
      live.opacity + Math.sin(elapsed * 3.4) * live.shimmerAmp,
      0.25,
      1
    );

    const pos = snowGeo.attributes.position.array as Float32Array;
    const hasVortex = live.vortexSpeed > 0.01;
    const hasBob = live.bobAmp > 0.01;
    const hasWindGust = windGust.strength > 0.01;

    for (let i = 0; i < snowCount; i++) {
      const idx = i * 3;
      const phase = snowPhases[i];
      const isStreamFlake = buildTarget !== null && i % 6 === 0;

      if (isStreamFlake && buildTarget) {
        const dx = buildTarget.x - pos[idx];
        const dz = buildTarget.z - pos[idx + 2];
        const horizDist = Math.hypot(dx, dz);

        if (horizDist < 15 && pos[idx + 1] > buildTarget.y - 0.15) {
          const invDist = 1 / Math.max(0.25, horizDist);
          const pull =
            (1.35 + (1 - Math.min(1, horizDist / 15)) * 2.1) *
            buildTarget.strength;
          const swirl = 1.45 * buildTarget.strength;
          pos[idx] += (dx * invDist * pull - dz * invDist * swirl) * dt;
          pos[idx + 2] += (dz * invDist * pull + dx * invDist * swirl) * dt;
          pos[idx + 1] -= (snowSpeeds[i] * 1.35 + 0.55) * dt;

          if (horizDist < 0.42 && pos[idx + 1] <= buildTarget.y + 0.6) {
            const angle = Math.random() * Math.PI * 2;
            const spawnR = 2.0 + Math.random() * 8.5;
            pos[idx] = buildTarget.x + Math.cos(angle) * spawnR;
            pos[idx + 1] = 13.5 + Math.random() * 5.0;
            pos[idx + 2] = buildTarget.z + Math.sin(angle) * spawnR;
            continue;
          }
        } else {
          pos[idx + 1] -= snowSpeeds[i] * live.fallSpeedMul * dt;
          pos[idx] += Math.sin(elapsed * live.swayFreq + phase) * live.swayAmp * dt;
          pos[idx + 2] +=
            Math.cos(elapsed * live.swayFreq * 0.72 + phase) *
            live.swayAmp *
            0.55 *
            dt;
        }
      } else {
        // Core style-driven fall + organic sway + drift
        let vy = -snowSpeeds[i] * live.fallSpeedMul;
        if (hasBob) {
          vy += Math.sin(elapsed * 1.65 + phase * 1.7) * live.bobAmp;
        }
        pos[idx + 1] += vy * dt;

        pos[idx] +=
          (Math.sin(elapsed * live.swayFreq + phase) * live.swayAmp +
            live.driftX) *
          dt;
        pos[idx + 2] +=
          (Math.cos(elapsed * live.swayFreq * 0.72 + phase) *
            live.swayAmp *
            0.55 +
            live.driftZ) *
          dt;

        // Graceful swirling vortex around the Christmas tree
        if (hasVortex) {
          const rx = pos[idx];
          const rz = pos[idx + 2];
          const dist = Math.hypot(rx, rz);
          if (dist > 0.4) {
            const invDist = 1 / dist;
            const speedScale = 0.65 + Math.min(1, dist / 10) * 0.55;
            pos[idx] += -rz * invDist * live.vortexSpeed * speedScale * dt;
            pos[idx + 2] += rx * invDist * live.vortexSpeed * speedScale * dt;
          }
        }
      }

      // Strong winter wind gust pushing flakes sideways during snowman blow-away
      if (hasWindGust) {
        pos[idx] += windGust.dirX * windGust.strength * 9.5 * dt;
        pos[idx + 2] += windGust.dirZ * windGust.strength * 9.5 * dt;
        pos[idx] += Math.sin(elapsed * 5.2 + i) * windGust.strength * 1.4 * dt;
      }

      // Always keep flakes wrapped smoothly within the 32x32 winter sky volume
      if (pos[idx] > 16) pos[idx] -= 32;
      else if (pos[idx] < -16) pos[idx] += 32;
      if (pos[idx + 2] > 16) pos[idx + 2] -= 32;
      else if (pos[idx + 2] < -16) pos[idx + 2] += 32;

      if (pos[idx + 1] < 0) {
        pos[idx + 1] = 17.5 + Math.random() * 0.6;
        pos[idx] = (Math.random() - 0.5) * 32;
        pos[idx + 2] = (Math.random() - 0.5) * 32;
      } else if (pos[idx + 1] > 18.5) {
        pos[idx + 1] = 1.0;
      }
    }

    snowGeo.attributes.position.needsUpdate = true;
  }

  function dispose(): void {
    scene.remove(snowSystem);
    snowGeo.dispose();
    snowMat.dispose();
    Object.values(textures).forEach((tex) => tex.dispose());
  }

  return {
    softGlowTexture: textures.soft,
    update,
    nextStyle,
    getCurrentStyle: () => currentSpec,
    dispose,
  };
}
