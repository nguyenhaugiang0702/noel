import * as THREE from 'three';
import {
  STAR_COLOR_SPECS,
  type WishItem,
} from '../lib/wishTypes';

export type WishSkyMode = 'public' | 'couple';

export interface WishLanternManager {
  setWishes: (wishes: WishItem[], mode: WishSkyMode) => void;
  launchWish: (wish: WishItem) => void;
  removeWish: (wishId: string) => void;
  triggerWishOpenBurst: (wishId: string) => void;
  pickWishAtNdc: (ndcX: number, ndcY: number) => WishItem | null;
  setHoveredWishId: (id: string | null) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface LanternInstance {
  wish: WishItem;
  group: THREE.Group;
  coreGroup: THREE.Group;
  halo: THREE.Sprite;
  haloMat: THREE.SpriteMaterial;
  outerRing: THREE.Sprite;
  outerRingMat: THREE.SpriteMaterial;
  ringMesh: THREE.Mesh | null;
  labelSprite: THREE.Sprite | null;
  labelMat: THREE.SpriteMaterial | null;
  hitMesh: THREE.Mesh;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  baseY: number;
  bobPhase: number;
  bobAmp: number;
  baseScale: number;
  currentScale: number;
  // Launch spiral animation state
  launchProgress: number; // 0..1 (1 = settled in orbit)
  launchStartPos: THREE.Vector3;
  openFlare: number; // 0..1 temporary radiant pulse when opened
  isFeatured: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function createStarHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.24, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle 4-point star flare
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, half * 0.82, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Translucent luminous outer beacon ring texture tinted per wish star color
 * so floating wish stars stand out clearly from falling snow at any camera angle.
 */
function createOuterRingTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    // Soft translucent glass fill inside the ring + luminous ring band
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
    grad.addColorStop(0.54, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(0.66, 'rgba(255, 255, 255, 0.48)');
    grad.addColorStop(0.73, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.79, 'rgba(255, 255, 255, 0.42)');
    grad.addColorStop(0.9, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Crisp translucent circle rim for clear visual silhouette
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createLabelTexture(text: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Rounded glass pill
    const padX = 16;
    const padY = 12;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = h / 2;

    ctx.fillStyle = 'rgba(8, 17, 36, 0.78)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + w - r, padY);
    ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
    ctx.lineTo(padX + w, padY + h - r);
    ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
    ctx.lineTo(padX + r, padY + h);
    ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
    ctx.lineTo(padX, padY + r);
    ctx.quadraticCurveTo(padX, padY, padX + r, padY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9eb';
    ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const truncated = text.length > 22 ? `${text.slice(0, 21)}…` : text;
    ctx.fillText(truncated, canvas.width / 2, canvas.height / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders floating interactive 3D Wish Stars / Lanterns orbiting the Christmas tree.
 * Supports smooth spiral launch animations with stardust trails and click/tap raycasting.
 */
export function createWishLanternManager(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
): WishLanternManager {
  const containerGroup = new THREE.Group();
  scene.add(containerGroup);

  const haloTex = createStarHaloTexture();
  const outerRingTex = createOuterRingTexture();
  const coreGeoA = new THREE.OctahedronGeometry(0.155, 0);
  const coreGeoB = new THREE.OctahedronGeometry(0.12, 0);
  const ringGeo = new THREE.TorusGeometry(0.245, 0.015, 8, 28);
  const hitGeo = new THREE.SphereGeometry(0.62, 10, 10);
  const hitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  const lanterns: LanternInstance[] = [];
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let hoveredWishId: string | null = null;
  let currentMode: WishSkyMode = 'public';

  // Stardust burst particle system used during wish release
  const burstCount = 120;
  const burstGeo = new THREE.BufferGeometry();
  const burstPos = new Float32Array(burstCount * 3);
  const burstParticles: BurstParticle[] = [];
  for (let i = 0; i < burstCount; i++) {
    burstParticles.push({
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 99,
      life: 1,
    });
    burstPos[i * 3 + 1] = -50;
  }
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  const burstMat = new THREE.PointsMaterial({
    map: haloTex,
    color: 0xffe49e,
    size: 0.24,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.visible = false;
  scene.add(burstPoints);

  let nextBurstCursor = 0;

  function emitStardust(
    origin: THREE.Vector3,
    count: number,
    colorHex: number,
    spread = 0.75
  ): void {
    burstMat.color.setHex(colorHex);
    burstPoints.visible = true;
    for (let i = 0; i < count; i++) {
      const p = burstParticles[nextBurstCursor];
      nextBurstCursor = (nextBurstCursor + 1) % burstCount;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = spread * (0.35 + Math.random() * 0.9);
      p.x = origin.x + (Math.random() - 0.5) * 0.14;
      p.y = origin.y + (Math.random() - 0.5) * 0.14;
      p.z = origin.z + (Math.random() - 0.5) * 0.14;
      p.vx = Math.sin(phi) * Math.cos(theta) * speed;
      p.vy = Math.abs(Math.cos(phi)) * speed * 0.8 + 0.25;
      p.vz = Math.sin(phi) * Math.sin(theta) * speed;
      p.age = 0;
      p.life = 0.9 + Math.random() * 0.85;
    }
  }

  function computeOrbitSlot(
    index: number,
    total: number,
    mode: WishSkyMode
  ): { radius: number; angle: number; baseY: number; speed: number } {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    if (mode === 'couple') {
      const spread = Math.max(1, total);
      const angle = (index / spread) * Math.PI * 2 + 0.45;
      const tier = index % 3;
      const radius = 3.15 + tier * 0.65;
      const baseY = 4.35 + ((index * 0.72) % 2.15);
      const speed = 0.16 + (index % 3) * 0.025;
      return { radius, angle, baseY, speed };
    }

    const ratio = total > 1 ? index / Math.max(1, total - 1) : 0;
    const angle = index * goldenAngle * 1.65 + 0.3;
    const radius = 3.85 + (index % 5) * 0.95 + ratio * 0.7;
    const baseY = 3.7 + ((index * 1.13) % 4.3);
    const speed = (index % 2 === 0 ? 1 : -1) * (0.065 + (index % 4) * 0.015);
    return { radius, angle, baseY, speed };
  }

  function createLanternMesh(
    wish: WishItem,
    index: number,
    total: number,
    mode: WishSkyMode,
    launchNow: boolean
  ): LanternInstance {
    const spec = STAR_COLOR_SPECS[wish.starColor] ?? STAR_COLOR_SPECS.gold;
    const isFeatured = mode === 'couple' || launchNow;
    const group = new THREE.Group();
    const coreGroup = new THREE.Group();
    group.add(coreGroup);

    const coreMat = new THREE.MeshStandardMaterial({
      color: spec.threeColor,
      emissive: spec.threeGlow,
      emissiveIntensity: isFeatured ? 1.85 : 1.45,
      metalness: 0.35,
      roughness: 0.18,
    });

    const octA = new THREE.Mesh(coreGeoA, coreMat);
    coreGroup.add(octA);

    const octB = new THREE.Mesh(coreGeoB, coreMat);
    octB.rotation.set(Math.PI / 4, Math.PI / 4, 0);
    coreGroup.add(octB);

    let ringMesh: THREE.Mesh | null = null;
    if (isFeatured) {
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xffe8a3,
        emissive: spec.threeGlow,
        emissiveIntensity: 0.95,
        metalness: 0.75,
        roughness: 0.2,
      });
      ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI * 0.36;
      group.add(ringMesh);
    }

    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: spec.threeColor,
      transparent: true,
      opacity: isFeatured ? 0.95 : 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    const haloSize = isFeatured ? 1.55 : 1.08;
    halo.scale.set(haloSize, haloSize, 1);
    group.add(halo);

    // Translucent color-matched outer ring so every wish star stands out clearly
    const outerRingMat = new THREE.SpriteMaterial({
      map: outerRingTex,
      color: spec.threeColor,
      transparent: true,
      opacity: isFeatured ? 0.62 : 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerRing = new THREE.Sprite(outerRingMat);
    const outerRingSize = isFeatured ? 1.24 : 1.02;
    outerRing.scale.set(outerRingSize, outerRingSize, 1);
    group.add(outerRing);

    // Floating name label (always visible in couple rooms, or visible on hover in public mode)
    const labelText = wish.recipientName
      ? `${wish.authorName} → ${wish.recipientName}`
      : wish.authorName;
    const labelTex = createLabelTexture(labelText, spec.hex);
    const labelMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      opacity: mode === 'couple' ? 0.92 : 0,
      depthWrite: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(1.5, 0.34, 1);
    labelSprite.position.set(0, -0.44, 0);
    labelSprite.visible = mode === 'couple';
    group.add(labelSprite);

    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.wishId = wish.id;
    group.add(hitMesh);

    const slot = computeOrbitSlot(index, total, mode);
    const baseScale = isFeatured ? 1.18 : 0.86;
    const startPos = new THREE.Vector3(
      (Math.random() - 0.5) * 1.1,
      0.95,
      3.85
    );

    if (launchNow) {
      group.position.copy(startPos);
      group.scale.setScalar(0.2);
    } else {
      group.position.set(
        Math.cos(slot.angle) * slot.radius,
        slot.baseY,
        Math.sin(slot.angle) * slot.radius
      );
      group.scale.setScalar(baseScale);
    }

    containerGroup.add(group);

    return {
      wish,
      group,
      coreGroup,
      halo,
      haloMat,
      outerRing,
      outerRingMat,
      ringMesh,
      labelSprite,
      labelMat,
      hitMesh,
      orbitRadius: slot.radius,
      orbitAngle: slot.angle,
      orbitSpeed: slot.speed,
      baseY: slot.baseY,
      bobPhase: index * 1.17 + Math.random() * 2,
      bobAmp: isFeatured ? 0.22 : 0.16,
      baseScale,
      currentScale: launchNow ? 0.2 : baseScale,
      launchProgress: launchNow ? 0 : 1,
      launchStartPos: startPos,
      openFlare: 0,
      isFeatured,
    };
  }

  function disposeSingleLantern(item: LanternInstance): void {
    containerGroup.remove(item.group);
    item.coreGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
        obj.material.dispose();
      }
    });
    if (item.ringMesh && item.ringMesh.material instanceof THREE.Material) {
      item.ringMesh.material.dispose();
    }
    item.haloMat.dispose();
    item.outerRingMat.dispose();
    if (item.labelMat) {
      item.labelMat.map?.dispose();
      item.labelMat.dispose();
    }
  }

  function clearLanterns(): void {
    lanterns.forEach(disposeSingleLantern);
    lanterns.length = 0;
  }

  function setWishes(wishes: WishItem[], mode: WishSkyMode): void {
    currentMode = mode;
    clearLanterns();
    const capped = wishes.slice(0, mode === 'couple' ? 30 : 36);
    capped.forEach((wish, idx) => {
      lanterns.push(createLanternMesh(wish, idx, capped.length, mode, false));
    });
  }

  function launchWish(wish: WishItem): void {
    // Avoid duplicates
    const existingIdx = lanterns.findIndex((l) => l.wish.id === wish.id);
    if (existingIdx !== -1) {
      disposeSingleLantern(lanterns[existingIdx]);
      lanterns.splice(existingIdx, 1);
    }

    const total = Math.min(lanterns.length + 1, 36);
    const created = createLanternMesh(wish, 0, total, currentMode, true);
    // Aim newly launched star toward the viewer's front hemisphere so they see it clearly!
    const camAngle = Math.atan2(camera.position.z, camera.position.x);
    created.orbitAngle = camAngle + (Math.random() - 0.5) * 0.7;
    created.orbitRadius = currentMode === 'couple' ? 3.2 : 4.25;
    created.baseY = currentMode === 'couple' ? 5.15 : 5.4;

    lanterns.unshift(created);

    // Keep total count bounded for smooth 60fps on mobile
    while (lanterns.length > 36) {
      const removed = lanterns.pop();
      if (removed) disposeSingleLantern(removed);
    }

    const spec = STAR_COLOR_SPECS[wish.starColor] ?? STAR_COLOR_SPECS.gold;
    emitStardust(created.launchStartPos, 32, spec.threeColor, 1.35);
  }

  function triggerWishOpenBurst(wishId: string): void {
    const item = lanterns.find((l) => l.wish.id === wishId);
    if (!item) return;
    item.openFlare = 0.85;
    const spec = STAR_COLOR_SPECS[item.wish.starColor] ?? STAR_COLOR_SPECS.gold;
    emitStardust(item.group.position, 16, spec.threeColor, 1.35);
  }

  function removeWish(wishId: string): void {
    const idx = lanterns.findIndex((l) => l.wish.id === wishId);
    if (idx === -1) return;
    const removed = lanterns[idx];
    const spec = STAR_COLOR_SPECS[removed.wish.starColor] ?? STAR_COLOR_SPECS.gold;
    emitStardust(removed.group.position, 28, spec.threeColor, 1.45);
    if (hoveredWishId === wishId) hoveredWishId = null;
    disposeSingleLantern(removed);
    lanterns.splice(idx, 1);
  }

  function pickWishAtNdc(ndcX: number, ndcY: number): WishItem | null {
    if (!lanterns.length) return null;
    pointerNdc.set(ndcX, ndcY);
    raycaster.setFromCamera(pointerNdc, camera);
    const targets = lanterns.map((l) => l.hitMesh);
    const hits = raycaster.intersectObjects(targets, false);
    if (!hits.length) return null;

    const hitWishId = hits[0].object.userData?.wishId;
    if (typeof hitWishId !== 'string') return null;
    return lanterns.find((l) => l.wish.id === hitWishId)?.wish ?? null;
  }

  function setHoveredWishId(id: string | null): void {
    hoveredWishId = id;
  }

  const tempTargetPos = new THREE.Vector3();

  function update(dt: number, elapsed: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    const lerpAlpha = 1 - Math.exp(-8 * safeDt);

    for (let i = 0; i < lanterns.length; i++) {
      const item = lanterns[i];
      item.orbitAngle += item.orbitSpeed * safeDt;

      const orbitX = Math.cos(item.orbitAngle) * item.orbitRadius;
      const orbitZ = Math.sin(item.orbitAngle) * item.orbitRadius;
      const orbitY =
        item.baseY + Math.sin(elapsed * 1.45 + item.bobPhase) * item.bobAmp;

      if (item.launchProgress < 1) {
        item.launchProgress = clamp01(item.launchProgress + safeDt / 3.4);
        const e = easeOutCubic(item.launchProgress);
        const spiralTurns = (1 - e) * Math.PI * 2.4;
        const spiralRadius = (1 - e) * 1.15;

        tempTargetPos.set(
          THREE.MathUtils.lerp(item.launchStartPos.x, orbitX, e) +
            Math.cos(spiralTurns) * spiralRadius,
          THREE.MathUtils.lerp(item.launchStartPos.y, orbitY, e) +
            Math.sin(e * Math.PI) * 0.55,
          THREE.MathUtils.lerp(item.launchStartPos.z, orbitZ, e) +
            Math.sin(spiralTurns) * spiralRadius
        );
        item.group.position.copy(tempTargetPos);

        // Emit delicate stardust trail while ascending
        if (Math.random() < 0.45) {
          const spec =
            STAR_COLOR_SPECS[item.wish.starColor] ?? STAR_COLOR_SPECS.gold;
          emitStardust(item.group.position, 2, spec.threeColor, 0.45);
        }

        if (item.launchProgress >= 1) {
          const spec =
            STAR_COLOR_SPECS[item.wish.starColor] ?? STAR_COLOR_SPECS.gold;
          emitStardust(item.group.position, 24, spec.threeColor, 1.1);
        }
      } else {
        item.group.position.set(orbitX, orbitY, orbitZ);
      }

      // Spin core star & outer halo ring
      item.coreGroup.rotation.y += (item.isFeatured ? 1.1 : 0.75) * safeDt;
      item.coreGroup.rotation.x = Math.sin(elapsed * 1.2 + item.bobPhase) * 0.25;
      if (item.ringMesh) {
        item.ringMesh.rotation.z += 0.9 * safeDt;
        item.ringMesh.rotation.y += 0.5 * safeDt;
      }

      const isHovered = hoveredWishId === item.wish.id;
      if (item.openFlare > 0.001) {
        item.openFlare = Math.max(0, item.openFlare - safeDt * 1.45);
      }
      const flareBoost = Math.sin(item.openFlare * Math.PI) * 0.65;

      const launchScaleFactor =
        item.launchProgress < 1 ? 0.3 + easeOutCubic(item.launchProgress) * 0.9 : 1;
      const targetScale =
        item.baseScale *
        launchScaleFactor *
        (isHovered ? 1.32 : 1.0) *
        (1 + flareBoost);
      item.currentScale = THREE.MathUtils.lerp(
        item.currentScale,
        targetScale,
        lerpAlpha
      );
      item.group.scale.setScalar(item.currentScale);

      // Gentle halo twinkle + radiant burst when opened
      const pulse =
        (item.isFeatured ? 1.55 : 1.08) *
        (0.92 + Math.sin(elapsed * 2.8 + item.bobPhase) * 0.14) *
        (isHovered ? 1.22 : 1.0) *
        (1 + flareBoost * 1.15);
      item.halo.scale.set(pulse, pulse, 1);

      // Breathing translucent outer beacon ring (brightens & expands on hover/open)
      const ringBreath = 0.94 + Math.sin(elapsed * 2.1 + item.bobPhase * 1.3) * 0.08;
      const ringBaseSize = item.isFeatured ? 1.24 : 1.02;
      const ringScale =
        ringBaseSize *
        ringBreath *
        (isHovered ? 1.22 : 1.0) *
        (1 + flareBoost * 0.9);
      item.outerRing.scale.set(ringScale, ringScale, 1);
      const targetRingOpacity =
        (item.isFeatured ? 0.62 : 0.52) *
          (0.88 + Math.sin(elapsed * 2.4 + item.bobPhase) * 0.12) *
          (isHovered ? 1.45 : 1.0) +
        flareBoost * 0.45;
      item.outerRingMat.opacity = clamp01(targetRingOpacity);

      // Show floating name badge smoothly on couple rooms or when hovered
      if (item.labelSprite && item.labelMat) {
        const wantLabel = currentMode === 'couple' || isHovered;
        const targetOpacity = wantLabel ? 0.95 : 0;
        item.labelMat.opacity = THREE.MathUtils.lerp(
          item.labelMat.opacity,
          targetOpacity,
          lerpAlpha
        );
        item.labelSprite.visible = item.labelMat.opacity > 0.03;
      }
    }

    // Update stardust burst particles
    if (burstPoints.visible) {
      const pos = burstGeo.attributes.position.array as Float32Array;
      let anyAlive = false;
      let maxAlpha = 0;

      for (let i = 0; i < burstParticles.length; i++) {
        const p = burstParticles[i];
        if (p.age < p.life) {
          p.age += safeDt;
          const lifeRatio = clamp01(p.age / p.life);
          p.x += p.vx * safeDt;
          p.y += p.vy * safeDt;
          p.z += p.vz * safeDt;
          p.vx *= Math.exp(-1.9 * safeDt);
          p.vz *= Math.exp(-1.9 * safeDt);
          p.vy -= 0.75 * safeDt;

          pos[i * 3] = p.x;
          pos[i * 3 + 1] = p.y;
          pos[i * 3 + 2] = p.z;

          const alpha = 1 - lifeRatio;
          if (alpha > maxAlpha) maxAlpha = alpha;
          anyAlive = true;
        } else {
          pos[i * 3 + 1] = -50;
        }
      }

      burstGeo.attributes.position.needsUpdate = true;
      burstMat.opacity = maxAlpha * 0.92;
      if (!anyAlive) {
        burstPoints.visible = false;
      }
    }
  }

  function dispose(): void {
    clearLanterns();
    scene.remove(containerGroup);
    scene.remove(burstPoints);
    coreGeoA.dispose();
    coreGeoB.dispose();
    ringGeo.dispose();
    hitGeo.dispose();
    hitMat.dispose();
    haloTex.dispose();
    outerRingTex.dispose();
    burstGeo.dispose();
    burstMat.dispose();
  }

  return {
    setWishes,
    launchWish,
    removeWish,
    triggerWishOpenBurst,
    pickWishAtNdc,
    setHoveredWishId,
    update,
    dispose,
  };
}

