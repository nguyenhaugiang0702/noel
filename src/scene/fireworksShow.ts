import * as THREE from 'three';
import { FIREWORKS_SHOW_CONFIG } from '../config/constants';

export interface FireworkTriggerOptions {
  /** Number of days the couple has been together (null -> romantic fallback label) */
  daysTogether?: number | null;
  /** Narrow/portrait mobile screen flag to keep bursts nicely framed */
  isMobile?: boolean;
  /** Optional sound callback right as each rocket launches upward */
  onLaunchSound?: (kind: 'color' | 'finale') => void;
  /** Optional sound callback on each firework explosion */
  onBurstSound?: (kind: 'color' | 'finale' | 'heartDone') => void;
  /** Optional callback fired once the fireworks show & camera glide-out fully complete */
  onFinished?: () => void;
}

export interface FireworksShowController {
  trigger: (options?: FireworkTriggerOptions) => void;
  stop: () => void;
  update: (dt: number, elapsed: number) => void;
  isActive: () => boolean;
  dispose: () => void;
}

interface QueuedLaunch {
  delay: number;
  kind: 'color' | 'finale';
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  primaryHex: number;
  secondaryHex: number;
  daysTogether: number | null;
}

interface ActiveRocket {
  kind: 'color' | 'finale';
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  x: number;
  y: number;
  z: number;
  trailX: number[];
  trailY: number[];
  trailZ: number[];
  age: number;
  duration: number;
  primaryHex: number;
  secondaryHex: number;
  daysTogether: number | null;
}

interface StreakParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  trailX: number[];
  trailY: number[];
  trailZ: number[];
  trailSampleAcc: number;
  r: number;
  g: number;
  b: number;
  age: number;
  life: number;
  holdRatio: number;
  gravity: number;
  drag: number;
  twinklePhase: number;
}

interface FormationSpark {
  // Burst origin
  originX: number;
  originY: number;
  originZ: number;
  // Target shape coordinate
  targetX: number;
  targetY: number;
  targetZ: number;
  // Current live position
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  // Dissolve drift velocity
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
  // Timing relative to formation start
  revealDelay: number;
  flyDuration: number;
  dissolveStart: number;
  dissolveDuration: number;
  twinklePhase: number;
  kind: 'number' | 'heart';
}

interface HeartFinaleState {
  active: boolean;
  age: number;
  cx: number;
  cy: number;
  cz: number;
  drawStart: number;
  drawDuration: number;
  holdEnd: number;
  fadeEnd: number;
  heartScale: number;
  soundHeartDonePlayed: boolean;
  // Precomputed right & left half-heart points (from top cleft -> bottom tip)
  rightCurve: Array<{ x: number; y: number; z: number }>;
  leftCurve: Array<{ x: number; y: number; z: number }>;
  sparks: FormationSpark[];
}

const TRAIL_LEN = 11;
const MAX_BURST_POINTS = 3200;
const MAX_FORMATION_POINTS = 1200;
const MAX_LINE_SEGMENTS = 10500;

/** 10 distinct festive color themes fired before the finale */
const TEN_COLOR_PALETTES: Array<[number, number]> = [
  [0xffd166, 0xff9f1c], // 1. Vàng Kim & Hổ Phách
  [0xff4d7d, 0xff99b8], // 2. Hồng Đào & Đỏ Ruby
  [0x4cc9f0, 0xb8f3ff], // 3. Xanh Băng & Lam Ngọc
  [0xc77dff, 0xff66c4], // 4. Tím Oải Hương & Hồng Sao
  [0x52e5a8, 0xffe66d], // 5. Ngọc Lục Bảo & Vàng Chanh
  [0xff3b4f, 0xfff0f3], // 6. Đỏ Giáng Sinh & Bạc Ánh Trăng
  [0xff7b00, 0xffdd66], // 7. Cam Hoàng Hôn & Vàng Nắng
  [0x4361ee, 0x90e0ef], // 8. Xanh Cô-ban & Lam Băng
  [0xf72585, 0xffd6e0], // 9. Hồng Sen & Vàng Hồng
  [0x06d6a0, 0xa8ffdb], // 10. Xanh Bạc Hà & Ngọc Bích
];

function createSoftGlowTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Evaluates a point along either the right (sign=+1) or left (sign=-1) half
 * of a classic heart curve, where u=0 is the top center cleft and u=1 is the bottom tip.
 */
function evalHeartHalf(
  u: number,
  sign: 1 | -1,
  scale: number
): { x: number; y: number } {
  const theta = u * Math.PI;
  const sinT = Math.sin(theta);
  const hx = sign * 16 * sinT * sinT * sinT;
  const hy =
    13 * Math.cos(theta) -
    5 * Math.cos(2 * theta) -
    2 * Math.cos(3 * theta) -
    Math.cos(4 * theta) +
    2.55; // Re-center vertically around (0, 0)
  return { x: hx * scale, y: hy * scale };
}

/**
 * Renders ONLY the couple's days-together number onto an offscreen canvas and samples
 * crisp 3D spark coordinates centered inside the surrounding glowing heart.
 */
function sampleDaysTextOffsets(
  daysTogether: number | null,
  worldWidth: number
): Array<{ x: number; y: number; z: number; isSubLine: boolean }> {
  if (typeof document === 'undefined') return [];

  const mainText =
    typeof daysTogether === 'number' &&
    Number.isFinite(daysTogether) &&
    daysTogether >= 0
      ? String(Math.round(daysTogether))
      : 'NOEL';

  const canvasW = 380;
  const canvasH = 170;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const digitLen = mainText.length;
  const mainFontSize =
    digitLen <= 2 ? 120 : digitLen === 3 ? 106 : digitLen === 4 ? 88 : 72;

  ctx.font = `900 ${mainFontSize}px "Segoe UI", system-ui, -apple-system, Arial, sans-serif`;
  ctx.fillText(mainText, canvasW / 2, canvasH / 2 + 4);

  const imgData = ctx.getImageData(0, 0, canvasW, canvasH).data;
  const rawPoints: Array<{ px: number; py: number; isSubLine: boolean }> = [];
  const step = 4;

  for (let py = 2; py < canvasH - 2; py += step) {
    for (let px = 2; px < canvasW - 2; px += step) {
      const alpha = imgData[(py * canvasW + px) * 4 + 3];
      if (alpha > 135) {
        rawPoints.push({ px, py, isSubLine: false });
      }
    }
  }

  // Keep a crisp, lush density (~320-380 points) regardless of how many digits exist
  const maxPoints = 370;
  const stride = rawPoints.length > maxPoints ? rawPoints.length / maxPoints : 1;
  const scale = worldWidth / canvasW;
  const sampled: Array<{ x: number; y: number; z: number; isSubLine: boolean }> =
    [];

  for (let i = 0; i < rawPoints.length; i += stride) {
    const pt = rawPoints[Math.floor(i)];
    if (!pt) continue;
    sampled.push({
      x: (pt.px - canvasW / 2) * scale + (Math.random() - 0.5) * 0.025,
      y: -(pt.py - canvasH / 2) * scale + 0.42 + (Math.random() - 0.5) * 0.025,
      z: (Math.random() - 0.5) * 0.16,
      isSubLine: false,
    });
  }

  return sampled;
}

/**
 * Creates a cinematic 3D fireworks system featuring:
 * 1) 5 colorful streaked starburst salvos (curved glowing rays that linger then slowly fade)
 * 2) A grand finale rocket that bursts into the couple's days-together counter
 * 3) Two symmetrical rose-gold comets drawing a glowing heart around the number,
 *    holding radiantly in the night sky before gently dissolving like warm embers.
 */
export function createFireworksShow(scene: THREE.Scene): FireworksShowController {
  const glowTex = createSoftGlowTexture(64);

  // Layer A: Rocket heads + colorful burst tips + heart drawing comet heads
  const burstPos = new Float32Array(MAX_BURST_POINTS * 3);
  const burstCol = new Float32Array(MAX_BURST_POINTS * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));
  burstGeo.setDrawRange(0, 0);

  const burstMat = new THREE.PointsMaterial({
    size: 0.42,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);

  // Layer B: Crisp high-resolution sparks for the days number & heart outline
  const formPos = new Float32Array(MAX_FORMATION_POINTS * 3);
  const formCol = new Float32Array(MAX_FORMATION_POINTS * 3);
  const formGeo = new THREE.BufferGeometry();
  formGeo.setAttribute('position', new THREE.BufferAttribute(formPos, 3));
  formGeo.setAttribute('color', new THREE.BufferAttribute(formCol, 3));
  formGeo.setDrawRange(0, 0);

  const formMat = new THREE.PointsMaterial({
    size: 0.28,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const formPoints = new THREE.Points(formGeo, formMat);
  formPoints.frustumCulled = false;
  scene.add(formPoints);

  // Layer C: Luminous light streaks (tia pháo hoa) & drawn heart curves
  const linePos = new Float32Array(MAX_LINE_SEGMENTS * 2 * 3);
  const lineCol = new Float32Array(MAX_LINE_SEGMENTS * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
  lineGeo.setDrawRange(0, 0);

  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const lineSegments = new THREE.LineSegments(lineGeo, lineMat);
  lineSegments.frustumCulled = false;
  scene.add(lineSegments);

  // Sky flash light that gently illuminates the snow & tree during bursts
  const flashLight = new THREE.PointLight(0xffd166, 0, 34, 1.35);
  flashLight.position.set(0, 12.5, -3);
  scene.add(flashLight);

  const queue: QueuedLaunch[] = [];
  const rockets: ActiveRocket[] = [];
  const streaks: StreakParticle[] = [];
  let launchSoundCb: ((kind: 'color' | 'finale') => void) | undefined;
  let burstSoundCb: ((kind: 'color' | 'finale' | 'heartDone') => void) | undefined;

  const finale: HeartFinaleState = {
    active: false,
    age: 0,
    cx: 0,
    cy: 13.4,
    cz: -3.5,
    drawStart: 0.62,
    drawDuration: FIREWORKS_SHOW_CONFIG.heartDrawDurationSec,
    holdEnd:
      0.62 +
      FIREWORKS_SHOW_CONFIG.heartDrawDurationSec +
      FIREWORKS_SHOW_CONFIG.finaleHoldSec,
    fadeEnd:
      0.62 +
      FIREWORKS_SHOW_CONFIG.heartDrawDurationSec +
      FIREWORKS_SHOW_CONFIG.finaleHoldSec +
      FIREWORKS_SHOW_CONFIG.finaleDissolveSec,
    heartScale: 0.285,
    soundHeartDonePlayed: false,
    rightCurve: [],
    leftCurve: [],
    sparks: [],
  };

  function pushStreakBurst(
    cx: number,
    cy: number,
    cz: number,
    primaryHex: number,
    secondaryHex: number,
    rayCount: number = FIREWORKS_SHOW_CONFIG.streakRayCount,
    speedMin = 5.8,
    speedMax = 10.6
  ): void {
    const c1 = new THREE.Color(primaryHex);
    const c2 = new THREE.Color(secondaryHex);
    const cCore = new THREE.Color(0xfffaf0);

    // Fibonacci sphere distribution for rich, balanced 3D chrysanthemum burst
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < rayCount; i++) {
      const yNorm = 1 - (i / Math.max(1, rayCount - 1)) * 2;
      const ringR = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = goldenAngle * i + (Math.random() - 0.5) * 0.2;
      const dx = Math.cos(theta) * ringR;
      const dy = yNorm + (Math.random() - 0.5) * 0.14;
      const dz = Math.sin(theta) * ringR;
      const invLen = 1 / Math.max(0.001, Math.hypot(dx, dy, dz));

      // Mix wide sweeping outer rays & mid-layer shimmering rays
      const isInner = i % 5 === 0;
      const speed = isInner
        ? speedMin * (0.64 + Math.random() * 0.28)
        : speedMin + Math.random() * (speedMax - speedMin);

      const pick = i % 7 === 0 ? cCore : i % 2 === 0 ? c1 : c2;
      const life =
        FIREWORKS_SHOW_CONFIG.streakLifeSec * (0.9 + Math.random() * 0.25);

      streaks.push({
        x: cx,
        y: cy,
        z: cz,
        vx: dx * invLen * speed,
        vy: dy * invLen * speed + 0.85,
        vz: dz * invLen * speed,
        trailX: new Array<number>(TRAIL_LEN).fill(cx),
        trailY: new Array<number>(TRAIL_LEN).fill(cy),
        trailZ: new Array<number>(TRAIL_LEN).fill(cz),
        trailSampleAcc: 0,
        r: pick.r,
        g: pick.g,
        b: pick.b,
        age: 0,
        life,
        holdRatio: FIREWORKS_SHOW_CONFIG.streakHoldRatio,
        gravity: 1.18 + Math.random() * 0.3,
        drag: 1.52 + Math.random() * 0.22,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }

    flashLight.color.setHex(primaryHex);
    flashLight.position.set(cx, cy, cz);
    flashLight.intensity = 6.6;
  }

  function spawnGrandFinale(
    cx: number,
    cy: number,
    cz: number,
    daysTogether: number | null
  ): void {
    const heartScale = 0.285;
    const drawStart = 0.62;
    const drawDuration = FIREWORKS_SHOW_CONFIG.heartDrawDurationSec;
    const holdEnd = drawStart + drawDuration + FIREWORKS_SHOW_CONFIG.finaleHoldSec;
    const fadeEnd = holdEnd + FIREWORKS_SHOW_CONFIG.finaleDissolveSec;

    finale.active = true;
    finale.age = 0;
    finale.cx = cx;
    finale.cy = cy;
    finale.cz = cz;
    finale.drawStart = drawStart;
    finale.drawDuration = drawDuration;
    finale.holdEnd = holdEnd;
    finale.fadeEnd = fadeEnd;
    finale.heartScale = heartScale;
    finale.soundHeartDonePlayed = false;
    finale.sparks = [];

    // 1. Sample luminous golden-white sparks for the days-together number (centered inside heart)
    const textOffsets = sampleDaysTextOffsets(daysTogether, 5.6);
    const cGoldBright = new THREE.Color(0xfff5cc);
    const cGoldWarm = new THREE.Color(0xffd166);
    const cSubRose = new THREE.Color(0xffd6e6);

    for (let i = 0; i < textOffsets.length; i++) {
      const pt = textOffsets[i];
      const col = pt.isSubLine
        ? i % 2 === 0
          ? cSubRose
          : cGoldBright
        : i % 3 === 0
        ? cGoldBright
        : cGoldWarm;

      const dissolveJitter = Math.random() * 1.7;
      const dissolveStart = holdEnd + dissolveJitter;
      const dissolveDuration = Math.max(1.8, fadeEnd - dissolveStart);

      finale.sparks.push({
        originX: cx,
        originY: cy,
        originZ: cz,
        targetX: cx + pt.x,
        targetY: cy + pt.y,
        targetZ: cz + pt.z,
        x: cx,
        y: cy,
        z: cz,
        prevX: cx,
        prevY: cy,
        prevZ: cz,
        vx: (Math.random() - 0.5) * 0.85,
        vy: -0.25 - Math.random() * 0.45,
        vz: (Math.random() - 0.5) * 0.4,
        r: col.r,
        g: col.g,
        b: col.b,
        revealDelay: Math.random() * 0.08,
        flyDuration: 0.65 + Math.random() * 0.25,
        dissolveStart,
        dissolveDuration,
        twinklePhase: Math.random() * Math.PI * 2,
        kind: 'number',
      });
    }

    // 2. Precompute symmetrical left & right heart curves drawn around the days number
    const curveSteps = 64;
    const rightCurve: Array<{ x: number; y: number; z: number }> = [];
    const leftCurve: Array<{ x: number; y: number; z: number }> = [];

    for (let i = 0; i <= curveSteps; i++) {
      const u = i / curveSteps;
      const pr = evalHeartHalf(u, 1, heartScale);
      const pl = evalHeartHalf(u, -1, heartScale);
      rightCurve.push({ x: cx + pr.x, y: cy + pr.y, z: cz + 0.08 });
      leftCurve.push({ x: cx + pl.x, y: cy + pl.y, z: cz + 0.08 });
    }
    finale.rightCurve = rightCurve;
    finale.leftCurve = leftCurve;

    // 3. Generate ~230 twinkling rose-crimson & warm-gold sparks deposited as the heart draws
    const cHeartCrimson = new THREE.Color(0xff3d77);
    const cHeartBlush = new THREE.Color(0xff9ebb);
    const cHeartGold = new THREE.Color(0xffdf85);
    const sparksPerSide = 115;

    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const sign: 1 | -1 = sideIdx === 0 ? 1 : -1;
      for (let i = 0; i < sparksPerSide; i++) {
        const u = i / Math.max(1, sparksPerSide - 1);
        const hp = evalHeartHalf(u, sign, heartScale);
        // Subtle glowing halo thickness around the heart stroke
        const jitterR = (Math.random() - 0.5) * 0.22;
        const tx = cx + hp.x + jitterR;
        const ty = cy + hp.y + (Math.random() - 0.5) * 0.22;
        const tz = cz + 0.08 + (Math.random() - 0.5) * 0.18;

        const col =
          i % 5 === 0
            ? cHeartGold
            : i % 2 === 0
            ? cHeartCrimson
            : cHeartBlush;

        const revealDelay = drawStart + u * drawDuration;
        // Heart dissolves slightly in gentle waves along with the number
        const dissolveStart = holdEnd + 0.2 + Math.random() * 1.85;
        const dissolveDuration = Math.max(1.8, fadeEnd - dissolveStart + 0.35);

        finale.sparks.push({
          originX: tx,
          originY: ty,
          originZ: tz,
          targetX: tx,
          targetY: ty,
          targetZ: tz,
          x: tx,
          y: ty,
          z: tz,
          prevX: tx,
          prevY: ty,
          prevZ: tz,
          vx: sign * (0.18 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.4,
          vy: -0.22 - Math.random() * 0.52,
          vz: (Math.random() - 0.5) * 0.4,
          r: col.r,
          g: col.g,
          b: col.b,
          revealDelay,
          flyDuration: 0.14,
          dissolveStart,
          dissolveDuration,
          twinklePhase: Math.random() * Math.PI * 2,
          kind: 'heart',
        });
      }
    }

    // Subtle soft celebratory halo rays behind the finale burst
    pushStreakBurst(cx, cy, cz - 0.6, 0xffd166, 0xff6b9d, 38, 5.2, 7.6);
    flashLight.color.setHex(0xffb8d0);
    flashLight.position.set(cx, cy, cz);
    flashLight.intensity = 7.4;
  }

  function trigger(options?: FireworkTriggerOptions): void {
    const daysTogether = options?.daysTogether ?? null;
    const isMobile = Boolean(options?.isMobile);
    launchSoundCb = options?.onLaunchSound;
    burstSoundCb = options?.onBurstSound;

    // Clear any leftover queued launches so re-triggering starts cleanly
    queue.length = 0;

    // 1. Schedule 10 distinct colorful streaked firework salvos across the night sky
    const xScale = isMobile ? 0.64 : 1.0;
    const tenTargets: Array<[number, number, number]> = [
      [-6.0 * xScale, 13.6, -4.4],
      [6.2 * xScale, 14.5, -4.0],
      [-7.6 * xScale, 16.2, -5.6],
      [7.4 * xScale, 15.8, -5.2],
      [-2.2 * xScale, 16.9, -4.8],
      [3.4 * xScale, 13.4, -3.8],
      [-4.8 * xScale, 15.0, -5.0],
      [5.4 * xScale, 16.6, -5.6],
      [-6.8 * xScale, 13.9, -4.2],
      [1.2 * xScale, 16.4, -4.8],
    ];

    const count = FIREWORKS_SHOW_CONFIG.colorBurstCount;
    const interval = FIREWORKS_SHOW_CONFIG.colorBurstIntervalSec;

    for (let i = 0; i < count; i++) {
      const [tx, ty, tz] = tenTargets[i % tenTargets.length];
      const [c1, c2] = TEN_COLOR_PALETTES[i % TEN_COLOR_PALETTES.length];
      queue.push({
        delay: 0.42 + i * interval,
        kind: 'color',
        startX: tx * 0.32,
        startY: 2.2,
        startZ: tz + 0.8,
        targetX: tx,
        targetY: ty,
        targetZ: tz,
        primaryHex: c1,
        secondaryHex: c2,
        daysTogether: null,
      });
    }

    // 2. Schedule the Grand Finale (days-together number + drawn glowing heart) after the 10 color bursts
    const lastColorLaunch = 0.42 + (count - 1) * interval;
    const finaleLaunchDelay =
      lastColorLaunch + FIREWORKS_SHOW_CONFIG.finaleLaunchOffsetSec;

    queue.push({
      delay: finaleLaunchDelay,
      kind: 'finale',
      startX: 0,
      startY: 2.4,
      startZ: -2.6,
      targetX: 0,
      targetY: 13.4,
      targetZ: -3.5,
      primaryHex: 0xffd166,
      secondaryHex: 0xff4d7d,
      daysTogether,
    });
  }

  function update(dt: number, elapsed: number): void {
    // 1. Drain queued rocket launches
    for (let i = queue.length - 1; i >= 0; i--) {
      queue[i].delay -= dt;
      if (queue[i].delay <= 0) {
        const item = queue.splice(i, 1)[0];
        rockets.push({
          kind: item.kind,
          startX: item.startX,
          startY: item.startY,
          startZ: item.startZ,
          targetX: item.targetX,
          targetY: item.targetY,
          targetZ: item.targetZ,
          x: item.startX,
          y: item.startY,
          z: item.startZ,
          trailX: new Array<number>(TRAIL_LEN).fill(item.startX),
          trailY: new Array<number>(TRAIL_LEN).fill(item.startY),
          trailZ: new Array<number>(TRAIL_LEN).fill(item.startZ),
          age: 0,
          duration:
            item.kind === 'finale'
              ? FIREWORKS_SHOW_CONFIG.rocketFlightSec + 0.14
              : FIREWORKS_SHOW_CONFIG.rocketFlightSec,
          primaryHex: item.primaryHex,
          secondaryHex: item.secondaryHex,
          daysTogether: item.daysTogether,
        });
        launchSoundCb?.(item.kind);
      }
    }

    // Decay sky flash light
    if (flashLight.intensity > 0.01) {
      flashLight.intensity *= Math.exp(-4.2 * dt);
    } else {
      flashLight.intensity = 0;
    }

    let burstPtCount = 0;
    let formPtCount = 0;
    let lineSegCount = 0;

    const addBurstPoint = (
      x: number,
      y: number,
      z: number,
      r: number,
      g: number,
      b: number
    ) => {
      if (burstPtCount >= MAX_BURST_POINTS) return;
      const i3 = burstPtCount * 3;
      burstPos[i3] = x;
      burstPos[i3 + 1] = y;
      burstPos[i3 + 2] = z;
      burstCol[i3] = r;
      burstCol[i3 + 1] = g;
      burstCol[i3 + 2] = b;
      burstPtCount++;
    };

    const addFormPoint = (
      x: number,
      y: number,
      z: number,
      r: number,
      g: number,
      b: number
    ) => {
      if (formPtCount >= MAX_FORMATION_POINTS) return;
      const i3 = formPtCount * 3;
      formPos[i3] = x;
      formPos[i3 + 1] = y;
      formPos[i3 + 2] = z;
      formCol[i3] = r;
      formCol[i3 + 1] = g;
      formCol[i3 + 2] = b;
      formPtCount++;
    };

    const addLineSeg = (
      x1: number,
      y1: number,
      z1: number,
      r1: number,
      g1: number,
      b1: number,
      x2: number,
      y2: number,
      z2: number,
      r2: number,
      g2: number,
      b2: number
    ) => {
      if (lineSegCount >= MAX_LINE_SEGMENTS) return;
      const idx = lineSegCount * 6;
      linePos[idx] = x1;
      linePos[idx + 1] = y1;
      linePos[idx + 2] = z1;
      linePos[idx + 3] = x2;
      linePos[idx + 4] = y2;
      linePos[idx + 5] = z2;

      lineCol[idx] = r1;
      lineCol[idx + 1] = g1;
      lineCol[idx + 2] = b1;
      lineCol[idx + 3] = r2;
      lineCol[idx + 4] = g2;
      lineCol[idx + 5] = b2;
      lineSegCount++;
    };

    // 2. Update climbing rockets & draw blazing rocket tails
    for (let i = rockets.length - 1; i >= 0; i--) {
      const rkt = rockets[i];
      rkt.age += dt;
      const t = Math.min(1, rkt.age / rkt.duration);
      const easeOut = 1 - Math.pow(1 - t, 2.2);

      // Slight graceful wind arc during ascent
      const arcX = Math.sin(t * Math.PI) * (rkt.kind === 'finale' ? 0 : 0.35);
      rkt.x = THREE.MathUtils.lerp(rkt.startX, rkt.targetX, t) + arcX;
      rkt.y = THREE.MathUtils.lerp(rkt.startY, rkt.targetY, easeOut);
      rkt.z = THREE.MathUtils.lerp(rkt.startZ, rkt.targetZ, t);

      for (let k = TRAIL_LEN - 1; k > 0; k--) {
        rkt.trailX[k] = rkt.trailX[k - 1];
        rkt.trailY[k] = rkt.trailY[k - 1];
        rkt.trailZ[k] = rkt.trailZ[k - 1];
      }
      rkt.trailX[0] = rkt.x;
      rkt.trailY[0] = rkt.y;
      rkt.trailZ[0] = rkt.z;

      // Bright rocket head
      addBurstPoint(rkt.x, rkt.y, rkt.z, 1.0, 0.94, 0.72);

      // Golden comet tail segments
      for (let k = 0; k < TRAIL_LEN - 1; k++) {
        const a1 = (1 - k / (TRAIL_LEN - 1)) * 0.95;
        const a2 = (1 - (k + 1) / (TRAIL_LEN - 1)) * 0.95;
        addLineSeg(
          rkt.trailX[k],
          rkt.trailY[k],
          rkt.trailZ[k],
          1.0 * a1,
          0.84 * a1,
          0.42 * a1,
          rkt.trailX[k + 1],
          rkt.trailY[k + 1],
          rkt.trailZ[k + 1],
          0.95 * a2,
          0.55 * a2,
          0.18 * a2
        );
      }

      if (t >= 1) {
        rockets.splice(i, 1);
        if (rkt.kind === 'finale') {
          spawnGrandFinale(
            rkt.targetX,
            rkt.targetY,
            rkt.targetZ,
            rkt.daysTogether
          );
          burstSoundCb?.('finale');
        } else {
          pushStreakBurst(
            rkt.targetX,
            rkt.targetY,
            rkt.targetZ,
            rkt.primaryHex,
            rkt.secondaryHex
          );
          burstSoundCb?.('color');
        }
      }
    }

    // 3. Update streaked color firework rays (hang brightly, then slowly dissolve & fade)
    for (let i = streaks.length - 1; i >= 0; i--) {
      const s = streaks[i];
      s.age += dt;
      if (s.age >= s.life) {
        streaks.splice(i, 1);
        continue;
      }

      const dragFactor = Math.exp(-s.drag * dt);
      s.vx *= dragFactor;
      s.vy = s.vy * dragFactor - s.gravity * dt;
      s.vz *= dragFactor;

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      // Sample curved trail history at steady intervals so rays stay long & sweeping
      s.trailSampleAcc += dt;
      if (s.trailSampleAcc >= 0.032) {
        s.trailSampleAcc = 0;
        for (let k = TRAIL_LEN - 1; k > 0; k--) {
          s.trailX[k] = s.trailX[k - 1];
          s.trailY[k] = s.trailY[k - 1];
          s.trailZ[k] = s.trailZ[k - 1];
        }
      }
      s.trailX[0] = s.x;
      s.trailY[0] = s.y;
      s.trailZ[0] = s.z;

      const t = s.age / s.life;
      let fade: number;
      if (t < s.holdRatio) {
        // Stay rich & luminous in the sky for the first half of lifetime
        fade = 1.0 - 0.12 * (t / s.holdRatio);
      } else {
        // Gradually dissolve and fade away
        const dissolveT = (t - s.holdRatio) / (1 - s.holdRatio);
        fade = 0.88 * Math.pow(1 - dissolveT, 1.85);
      }

      const twinkle =
        t > s.holdRatio
          ? 0.62 + 0.38 * Math.sin(elapsed * 24 + s.twinklePhase)
          : 0.88 + 0.12 * Math.sin(elapsed * 16 + s.twinklePhase);
      const lum = Math.max(0, fade * twinkle);

      // Luminous leading tip (slightly hotter white-tinted core)
      const headR = Math.min(1, s.r * 0.72 + 0.28) * lum;
      const headG = Math.min(1, s.g * 0.72 + 0.28) * lum;
      const headB = Math.min(1, s.b * 0.72 + 0.28) * lum;
      addBurstPoint(s.x, s.y, s.z, headR, headG, headB);

      // Multi-segment curved light streak (tia pháo hoa) fading smoothly toward the tail
      for (let k = 0; k < TRAIL_LEN - 1; k++) {
        const w1 = Math.pow(1 - k / (TRAIL_LEN - 1), 1.35) * lum;
        const w2 = Math.pow(1 - (k + 1) / (TRAIL_LEN - 1), 1.35) * lum;
        addLineSeg(
          s.trailX[k],
          s.trailY[k],
          s.trailZ[k],
          s.r * w1,
          s.g * w1,
          s.b * w1,
          s.trailX[k + 1],
          s.trailY[k + 1],
          s.trailZ[k + 1],
          s.r * w2,
          s.g * w2,
          s.b * w2
        );
      }
    }

    // 4. Update Grand Finale: Days-Together Number + Symmetrical Drawn Glowing Heart
    if (finale.active) {
      finale.age += dt;
      const fAge = finale.age;

      // Gentle heartbeat pulse once the heart is drawn
      const drawEnd = finale.drawStart + finale.drawDuration;
      const heartPulse =
        fAge >= drawEnd && fAge < finale.holdEnd + 1.2
          ? 1 + Math.sin((fAge - drawEnd) * 2.5) * 0.022
          : 1;

      // A. Draw the luminous heart outline as 2 symmetrical comets sweep from top -> bottom tip
      if (fAge >= finale.drawStart && fAge < finale.fadeEnd) {
        const drawProgress = Math.min(
          1,
          (fAge - finale.drawStart) / finale.drawDuration
        );
        // Smooth ease-in-out stroke speed like a calligraphic brush in the sky
        const easedDraw =
          drawProgress < 0.5
            ? 2 * drawProgress * drawProgress
            : 1 - Math.pow(-2 * drawProgress + 2, 2) / 2;

        // Play celebratory bottom-tip flare once both comets meet at the heart's point
        if (drawProgress >= 1 && !finale.soundHeartDonePlayed) {
          finale.soundHeartDonePlayed = true;
          const bottomPt = finale.rightCurve[finale.rightCurve.length - 1];
          if (bottomPt) {
            pushStreakBurst(
              bottomPt.x,
              bottomPt.y,
              bottomPt.z,
              0xff5c8a,
              0xffdf80,
              26,
              1.6,
              3.2
            );
          }
          burstSoundCb?.('heartDone');
        }

        // Compute outline fade during the slow dissolve phase
        let outlineAlpha = 1;
        if (fAge > finale.holdEnd) {
          const outFadeT = Math.min(
            1,
            (fAge - finale.holdEnd) / (FIREWORKS_SHOW_CONFIG.finaleDissolveSec * 0.72)
          );
          outlineAlpha = Math.pow(1 - outFadeT, 1.7);
        }

        const curveLen = finale.rightCurve.length - 1;
        const maxFloatIdx = easedDraw * curveLen;
        const drawnCount = Math.floor(maxFloatIdx);
        const shimmer = 0.86 + 0.14 * Math.sin(elapsed * 7.5);

        if (outlineAlpha > 0.01) {
          for (const curve of [finale.rightCurve, finale.leftCurve]) {
            for (let i = 0; i < drawnCount; i++) {
              const p1 = curve[i];
              const p2 = curve[i + 1];
              const sx1 = finale.cx + (p1.x - finale.cx) * heartPulse;
              const sy1 = finale.cy + (p1.y - finale.cy) * heartPulse;
              const sx2 = finale.cx + (p2.x - finale.cx) * heartPulse;
              const sy2 = finale.cy + (p2.y - finale.cy) * heartPulse;

              const segLum = outlineAlpha * shimmer;
              // Vivid rose-crimson heart outline
              addLineSeg(
                sx1,
                sy1,
                p1.z,
                1.0 * segLum,
                0.32 * segLum,
                0.55 * segLum,
                sx2,
                sy2,
                p2.z,
                1.0 * segLum,
                0.48 * segLum,
                0.68 * segLum
              );
              // Warm inner gold shimmer line slightly offset for velvet fullness
              const goldLum = segLum * 0.55;
              addLineSeg(
                sx1,
                sy1,
                p1.z + 0.04,
                1.0 * goldLum,
                0.84 * goldLum,
                0.45 * goldLum,
                sx2,
                sy2,
                p2.z + 0.04,
                1.0 * goldLum,
                0.72 * goldLum,
                0.52 * goldLum
              );
            }

            // Bright leading comet head while actively drawing the heart
            if (drawProgress < 1 && drawnCount < curveLen) {
              const frac = maxFloatIdx - drawnCount;
              const a = curve[drawnCount];
              const b = curve[drawnCount + 1];
              const headX = THREE.MathUtils.lerp(a.x, b.x, frac);
              const headY = THREE.MathUtils.lerp(a.y, b.y, frac);
              const headZ = THREE.MathUtils.lerp(a.z, b.z, frac);
              addBurstPoint(headX, headY, headZ, 1.0, 0.94, 0.82);

              // Connect partial final segment up to the comet tip
              addLineSeg(
                a.x,
                a.y,
                a.z,
                1.0,
                0.5,
                0.7,
                headX,
                headY,
                headZ,
                1.0,
                0.96,
                0.85
              );
            }
          }
        }
      }

      // B. Update all formation sparks (days-together digits + heart stardust)
      let anySparkAlive = false;
      for (let i = 0; i < finale.sparks.length; i++) {
        const sp = finale.sparks[i];
        if (fAge < sp.revealDelay) {
          anySparkAlive = true;
          continue;
        }

        const localAge = fAge - sp.revealDelay;
        const endTime = sp.dissolveStart + sp.dissolveDuration;
        if (fAge >= endTime) continue;

        anySparkAlive = true;
        sp.prevX = sp.x;
        sp.prevY = sp.y;
        sp.prevZ = sp.z;

        let lum = 1;
        let drawMiniStreak = false;

        if (localAge < sp.flyDuration) {
          // Explode outward along luminous golden rays into the exact digit shape
          const t = localAge / sp.flyDuration;
          const ease = 1 - Math.pow(1 - t, 3);
          sp.x = THREE.MathUtils.lerp(sp.originX, sp.targetX, ease);
          sp.y = THREE.MathUtils.lerp(sp.originY, sp.targetY, ease);
          sp.z = THREE.MathUtils.lerp(sp.originZ, sp.targetZ, ease);
          lum = Math.min(1, 0.45 + t * 0.7);
          drawMiniStreak = sp.kind === 'number';
        } else if (fAge < sp.dissolveStart) {
          // Hold phase: stay radiant & legible with subtle organic stardust float + pulse
          const pulse = sp.kind === 'heart' ? heartPulse : 1 + (heartPulse - 1) * 0.45;
          const baseTx = finale.cx + (sp.targetX - finale.cx) * pulse;
          const baseTy = finale.cy + (sp.targetY - finale.cy) * pulse;
          sp.x = baseTx + Math.sin(elapsed * 2.1 + sp.twinklePhase) * 0.022;
          sp.y = baseTy + Math.cos(elapsed * 1.8 + sp.twinklePhase) * 0.022;
          sp.z = sp.targetZ;
          lum = 0.8 + 0.2 * Math.sin(elapsed * 11 + sp.twinklePhase);
        } else {
          // Slow romantic dissolve: drift softly downward like glowing winter embers
          const dT = (fAge - sp.dissolveStart) / sp.dissolveDuration;
          sp.vy -= 0.48 * dt;
          sp.vx *= Math.exp(-0.55 * dt);
          sp.x += (sp.vx + Math.sin(elapsed * 2.4 + sp.twinklePhase) * 0.18) * dt;
          sp.y += sp.vy * dt;
          sp.z += sp.vz * dt;
          const twinkle = 0.6 + 0.4 * Math.sin(elapsed * 20 + sp.twinklePhase);
          lum = Math.pow(1 - dT, 1.65) * twinkle;
          drawMiniStreak = lum > 0.12;
        }

        addFormPoint(sp.x, sp.y, sp.z, sp.r * lum, sp.g * lum, sp.b * lum);

        if (drawMiniStreak) {
          // Stretch subtle light streak behind fast-blooming or drifting embers
          const tailX = sp.x + (sp.prevX - sp.x) * (sp.kind === 'number' && localAge < sp.flyDuration ? 4.2 : 3.2);
          const tailY = sp.y + (sp.prevY - sp.y) * (sp.kind === 'number' && localAge < sp.flyDuration ? 4.2 : 3.2);
          const tailZ = sp.z + (sp.prevZ - sp.z) * 3.0;
          addLineSeg(
            sp.x,
            sp.y,
            sp.z,
            sp.r * lum * 0.85,
            sp.g * lum * 0.85,
            sp.b * lum * 0.85,
            tailX,
            tailY,
            tailZ,
            sp.r * lum * 0.08,
            sp.g * lum * 0.08,
            sp.b * lum * 0.08
          );
        }
      }

      if (!anySparkAlive && fAge >= finale.fadeEnd) {
        finale.active = false;
        finale.sparks = [];
      }
    }

    // Upload active ranges to GPU (skip redundant uploads when completely idle)
    burstGeo.setDrawRange(0, burstPtCount);
    if (burstPtCount > 0) {
      burstGeo.attributes.position.needsUpdate = true;
      burstGeo.attributes.color.needsUpdate = true;
    }

    formGeo.setDrawRange(0, formPtCount);
    if (formPtCount > 0) {
      formGeo.attributes.position.needsUpdate = true;
      formGeo.attributes.color.needsUpdate = true;
    }

    lineGeo.setDrawRange(0, lineSegCount * 2);
    if (lineSegCount > 0) {
      lineGeo.attributes.position.needsUpdate = true;
      lineGeo.attributes.color.needsUpdate = true;
    }
  }

  function stop(): void {
    queue.length = 0;
    rockets.length = 0;
    streaks.length = 0;
    finale.active = false;
    finale.sparks = [];
    launchSoundCb = undefined;
    burstSoundCb = undefined;
    flashLight.intensity = 0;
    burstGeo.setDrawRange(0, 0);
    formGeo.setDrawRange(0, 0);
    lineGeo.setDrawRange(0, 0);
  }

  function isActive(): boolean {
    return (
      queue.length > 0 ||
      rockets.length > 0 ||
      streaks.length > 0 ||
      finale.active
    );
  }

  function dispose(): void {
    stop();
    scene.remove(burstPoints);
    scene.remove(formPoints);
    scene.remove(lineSegments);
    scene.remove(flashLight);
    burstGeo.dispose();
    burstMat.dispose();
    formGeo.dispose();
    formMat.dispose();
    lineGeo.dispose();
    lineMat.dispose();
    glowTex.dispose();
  }

  return {
    trigger,
    stop,
    update,
    isActive,
    dispose,
  };
}
