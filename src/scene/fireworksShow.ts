import * as THREE from 'three';
import { FIREWORKS_SHOW_CONFIG } from '../config/constants';

export interface FireworkTriggerOptions {
  /** Number of days the couple has been together (null -> romantic fallback label) */
  daysTogether?: number | null;
  /** Optional sender name rendered in luminous rose-gold calligraphy above the heart */
  senderName?: string | null;
  /** Optional receiver name rendered in luminous rose-gold calligraphy below the heart */
  receiverName?: string | null;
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
  senderName: string | null;
  receiverName: string | null;
  isMobile: boolean;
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
  senderName: string | null;
  receiverName: string | null;
  isMobile: boolean;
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
  // Target shape coordinate along the drawn heart outline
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
}

type FinaleMode = 'love' | 'noel';

function isLoveDays(
  daysTogether: number | null | undefined
): daysTogether is number {
  return (
    typeof daysTogether === 'number' &&
    Number.isFinite(daysTogether) &&
    daysTogether >= 0
  );
}

interface HeartFinaleState {
  active: boolean;
  mode: FinaleMode;
  age: number;
  cx: number;
  cy: number;
  cz: number;
  drawStart: number;
  drawDuration: number;
  holdEnd: number;
  fadeEnd: number;
  heartScale: number;
  wreathRx: number;
  wreathRy: number;
  soundHeartDonePlayed: boolean;
  hasDaysBanner: boolean;
  daysBaseY: number;
  daysWorldW: number;
  daysWorldH: number;
  hasTopName: boolean;
  hasBottomName: boolean;
  topNameBaseY: number;
  bottomNameBaseY: number;
  nameWorldW: number;
  nameWorldH: number;
  // Precomputed right & left primary curves (heart halves in 'love' mode, outer wreath in 'noel' mode)
  rightCurve: Array<{ x: number; y: number; z: number }>;
  leftCurve: Array<{ x: number; y: number; z: number }>;
  // Precomputed intertwined inner gold garland curves & ribbon bow curves ('noel' mode only)
  innerRightCurve: Array<{ x: number; y: number; z: number }>;
  innerLeftCurve: Array<{ x: number; y: number; z: number }>;
  bowLoops: Array<Array<{ x: number; y: number; z: number }>>;
  bowTails: Array<Array<{ x: number; y: number; z: number }>>;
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
 * Evaluates a point along either the right (sign=+1) or left (sign=-1) half
 * of a braided festive Christmas wreath, where u=0 is top center and u=1 is bottom center.
 */
function evalWreathHalf(
  u: number,
  sign: 1 | -1,
  rx: number,
  ry: number,
  isInnerVine = false
): { x: number; y: number } {
  const theta = u * Math.PI;
  const edgeFade = Math.sin(theta);
  const scallop = Math.sin(10 * theta) * edgeFade;
  const radialMul = isInnerVine
    ? 0.905 - 0.03 * scallop
    : 1.0 + 0.042 * scallop;
  return {
    x: sign * rx * Math.sin(theta) * radialMul,
    y: ry * Math.cos(theta) * radialMul,
  };
}

const LUMINOUS_NAME_CANVAS_W = 1024;
const LUMINOUS_NAME_CANVAS_H = 240;
const LUMINOUS_DAYS_CANVAS_W = 800;
const LUMINOUS_DAYS_CANVAS_H = 380;
const LUMINOUS_NOEL_CANVAS_W = 920;
const LUMINOUS_NOEL_CANVAS_H = 420;

function getLuminousNameFontFamily(): string {
  if (typeof window === 'undefined') {
    return 'Georgia, "Times New Roman", cursive, serif';
  }
  const style = window.getComputedStyle(document.documentElement);
  const scriptFont = style.getPropertyValue('--font-letter-script').trim();
  const serifFont = style.getPropertyValue('--font-letter-serif').trim();
  return [scriptFont, serifFont, '"Segoe UI"', 'Georgia', 'cursive']
    .filter(Boolean)
    .join(', ');
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#fff9e6';
  ctx.shadowColor = 'rgba(255, 206, 128, 0.98)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  const inner = radius * 0.24;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? radius : inner;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCanvasSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(235, 249, 255, 0.94)';
  ctx.lineWidth = Math.max(1.5, radius * 0.13);
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(130, 232, 255, 0.9)';
  ctx.shadowBlur = 10;

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    const branchY = -radius * 0.58;
    const branchLen = radius * 0.28;
    ctx.moveTo(0, branchY);
    ctx.lineTo(-branchLen * 0.72, branchY - branchLen * 0.72);
    ctx.moveTo(0, branchY);
    ctx.lineTo(branchLen * 0.72, branchY - branchLen * 0.72);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Draws crisp, continuous luminous calligraphy matching either the romantic
 * rose-gold heart ('love') or festive golden-emerald Christmas wreath ('noel').
 */
function drawLuminousCalligraphyText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  isHero = false,
  theme: FinaleMode = 'love'
): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isNoel = theme === 'noel';

  // Pass 1: Wide outer luminous aura
  ctx.save();
  ctx.shadowColor = isNoel
    ? 'rgba(255, 192, 56, 0.96)'
    : 'rgba(255, 58, 122, 0.96)';
  ctx.shadowBlur = isHero ? 44 : 36;
  ctx.fillStyle = isNoel
    ? 'rgba(255, 212, 96, 0.36)'
    : 'rgba(255, 88, 146, 0.42)';
  ctx.fillText(text, cx, cy);
  ctx.restore();

  // Pass 2: Warm continuous ribbon contour mirroring the drawn frame lines
  ctx.save();
  ctx.shadowColor = isNoel
    ? 'rgba(64, 224, 158, 0.85)'
    : 'rgba(255, 188, 112, 0.95)';
  ctx.shadowBlur = isHero ? 20 : 16;
  ctx.strokeStyle = isNoel
    ? 'rgba(255, 214, 110, 0.94)'
    : 'rgba(255, 126, 172, 0.92)';
  ctx.lineWidth = isHero ? Math.max(4.2, fontSize * 0.032) : 3.8;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, cx, cy);
  ctx.restore();

  // Pass 3: Radiant gradient core lettering
  ctx.save();
  const fillGrad = ctx.createLinearGradient(
    cx,
    cy - fontSize * 0.56,
    cx,
    cy + fontSize * 0.56
  );
  if (isNoel) {
    fillGrad.addColorStop(0, '#ffffff');
    fillGrad.addColorStop(0.46, '#fff0b3');
    fillGrad.addColorStop(1, '#ffd166');
  } else {
    fillGrad.addColorStop(0, '#fffcf2');
    fillGrad.addColorStop(0.48, '#ffe49e');
    fillGrad.addColorStop(1, '#ffb7d1');
  }
  ctx.fillStyle = fillGrad;
  ctx.shadowColor = 'rgba(255, 232, 162, 0.92)';
  ctx.shadowBlur = isHero ? 10 : 8;
  ctx.fillText(text, cx, cy);
  ctx.restore();

  // Pass 4: Crisp starlight highlight pass for maximum legibility
  ctx.save();
  ctx.globalAlpha = isNoel ? 0.5 : isHero ? 0.48 : 0.44;
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(255, 252, 238, 0.85)';
  ctx.shadowBlur = isHero ? 3 : 2;
  ctx.fillText(text, cx, cy - 1);
  ctx.restore();
}

/**
 * Renders the couple's days-together counter in continuous luminous rose-gold
 * calligraphy matching the drawn heart & couple names.
 */
function createLuminousDaysTexture(
  daysTogether: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const mainText = String(Math.round(daysTogether));

  const canvas = document.createElement('canvas');
  canvas.width = LUMINOUS_DAYS_CANVAS_W;
  canvas.height = LUMINOUS_DAYS_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = LUMINOUS_DAYS_CANVAS_W / 2;
  const cy = LUMINOUS_DAYS_CANVAS_H / 2 + 4;
  const fontFamily = getLuminousNameFontFamily();

  const charLen = mainText.length;
  let fontSize =
    charLen <= 2 ? 210 : charLen === 3 ? 192 : charLen === 4 ? 166 : 142;

  const maxTextWidth = 500;
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  while (fontSize > 68 && ctx.measureText(mainText).width > maxTextWidth) {
    fontSize -= 4;
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
  }

  const measuredW = ctx.measureText(mainText).width;
  drawLuminousCalligraphyText(ctx, mainText, cx, cy, fontSize, true, 'love');

  // Subtle diagonal starlight glints framing the counter inside the heart cavity
  const sparkleDx = Math.min(
    LUMINOUS_DAYS_CANVAS_W / 2 - 72,
    measuredW / 2 + 28
  );
  const sparkleDy = Math.min(
    LUMINOUS_DAYS_CANVAS_H / 2 - 68,
    fontSize * 0.32
  );
  drawFourPointSparkle(ctx, cx + sparkleDx, cy - sparkleDy, 11);
  drawFourPointSparkle(ctx, cx - sparkleDx, cy + sparkleDy, 8.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders a festive luminous Christmas greeting ("Merry Christmas" + "Giáng Sinh An Lành")
 * with golden light divider and delicate snowflakes for non-anniversary rooms.
 */
function createLuminousNoelGreetingTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = LUMINOUS_NOEL_CANVAS_W;
  canvas.height = LUMINOUS_NOEL_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = LUMINOUS_NOEL_CANVAS_W / 2;
  const cy = LUMINOUS_NOEL_CANVAS_H / 2;
  const fontFamily = getLuminousNameFontFamily();

  const mainLine = 'Merry Christmas';
  let mainSize = 114;
  ctx.font = `700 ${mainSize}px ${fontFamily}`;
  while (mainSize > 62 && ctx.measureText(mainLine).width > 740) {
    mainSize -= 3;
    ctx.font = `700 ${mainSize}px ${fontFamily}`;
  }
  drawLuminousCalligraphyText(ctx, mainLine, cx, cy - 52, mainSize, true, 'noel');

  // Delicate luminous gold & emerald divider line with central starlight diamond
  const divY = cy + 16;
  const divHalfW = 195;
  const divGrad = ctx.createLinearGradient(cx - divHalfW, divY, cx + divHalfW, divY);
  divGrad.addColorStop(0, 'rgba(72, 226, 162, 0)');
  divGrad.addColorStop(0.28, 'rgba(255, 220, 128, 0.85)');
  divGrad.addColorStop(0.5, 'rgba(255, 252, 232, 0.98)');
  divGrad.addColorStop(0.72, 'rgba(255, 220, 128, 0.85)');
  divGrad.addColorStop(1, 'rgba(72, 226, 162, 0)');
  ctx.save();
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255, 214, 112, 0.9)';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(cx - divHalfW, divY);
  ctx.lineTo(cx + divHalfW, divY);
  ctx.stroke();
  ctx.restore();
  drawFourPointSparkle(ctx, cx, divY, 9.5);

  const subLine = 'Giáng Sinh An Lành';
  let subSize = 62;
  ctx.font = `700 ${subSize}px ${fontFamily}`;
  while (subSize > 38 && ctx.measureText(subLine).width > 640) {
    subSize -= 2;
    ctx.font = `700 ${subSize}px ${fontFamily}`;
  }
  const subW = ctx.measureText(subLine).width;
  drawLuminousCalligraphyText(ctx, subLine, cx, cy + 78, subSize, false, 'noel');

  // Flanking delicate luminous snowflakes beside the Vietnamese Christmas wish
  const flakeOffset = Math.min(LUMINOUS_NOEL_CANVAS_W / 2 - 74, subW / 2 + 44);
  drawCanvasSnowflake(ctx, cx - flakeOffset, cy + 76, 15);
  drawCanvasSnowflake(ctx, cx + flakeOffset, cy + 76, 15);
  drawFourPointSparkle(ctx, cx + 336, cy - 102, 10);
  drawFourPointSparkle(ctx, cx - 340, cy - 92, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Renders a crisp, full-Vietnamese continuous luminous calligraphy name banner
 * matching either the romantic rose-gold heart ('love') or festive Christmas wreath ('noel').
 */
function createLuminousNameTexture(
  rawText: string,
  theme: FinaleMode = 'love'
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const text = rawText.trim().slice(0, 40);
  if (!text) return null;

  const canvas = document.createElement('canvas');
  canvas.width = LUMINOUS_NAME_CANVAS_W;
  canvas.height = LUMINOUS_NAME_CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = LUMINOUS_NAME_CANVAS_W / 2;
  const cy = LUMINOUS_NAME_CANVAS_H / 2 + 4;
  const fontFamily = getLuminousNameFontFamily();

  let fontSize = text.length <= 8 ? 104 : text.length <= 15 ? 90 : 76;
  const maxTextWidth = 780;
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  while (fontSize > 42 && ctx.measureText(text).width > maxTextWidth) {
    fontSize -= 3;
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
  }

  const measuredW = ctx.measureText(text).width;
  const isNoel = theme === 'noel';

  // Delicate luminous tapered light wings flanking the name when space permits
  const wingInner = measuredW / 2 + 28;
  const wingOuter = Math.min(LUMINOUS_NAME_CANVAS_W / 2 - 44, wingInner + 115);
  if (wingOuter - wingInner >= 34) {
    for (const dir of [-1, 1] as const) {
      const xStart = cx + dir * wingInner;
      const xEnd = cx + dir * wingOuter;
      const grad = ctx.createLinearGradient(xStart, cy, xEnd, cy);
      if (isNoel) {
        grad.addColorStop(0, 'rgba(255, 232, 152, 0.92)');
        grad.addColorStop(0.45, 'rgba(64, 224, 158, 0.72)');
        grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
      } else {
        grad.addColorStop(0, 'rgba(255, 224, 152, 0.9)');
        grad.addColorStop(0.45, 'rgba(255, 118, 168, 0.65)');
        grad.addColorStop(1, 'rgba(255, 77, 125, 0)');
      }
      ctx.save();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.shadowColor = isNoel
        ? 'rgba(64, 224, 158, 0.85)'
        : 'rgba(255, 118, 168, 0.85)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(xStart, cy);
      ctx.lineTo(xEnd, cy);
      ctx.stroke();
      ctx.restore();

      drawFourPointSparkle(ctx, xStart - dir * 5, cy, 8.5);
    }
  }

  drawLuminousCalligraphyText(ctx, text, cx, cy, fontSize, false, theme);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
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

  // Layer B: Crisp twinkling stardust sparks along the glowing heart outline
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

  // Layer D: Continuous luminous rose-gold calligraphy banners (days counter inside heart + names above & below)
  const bannerPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const createBannerMat = () =>
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
  const daysMat = createBannerMat();
  const topNameMat = createBannerMat();
  const bottomNameMat = createBannerMat();
  const daysMesh = new THREE.Mesh(bannerPlaneGeo, daysMat);
  const topNameMesh = new THREE.Mesh(bannerPlaneGeo, topNameMat);
  const bottomNameMesh = new THREE.Mesh(bannerPlaneGeo, bottomNameMat);
  for (const mesh of [daysMesh, topNameMesh, bottomNameMesh]) {
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 12;
    scene.add(mesh);
  }

  function clearFinaleTextures(): void {
    for (const [mesh, mat] of [
      [daysMesh, daysMat],
      [topNameMesh, topNameMat],
      [bottomNameMesh, bottomNameMat],
    ] as const) {
      mesh.visible = false;
      mat.opacity = 0;
      if (mat.map) {
        mat.map.dispose();
        mat.map = null;
        mat.needsUpdate = true;
      }
    }
  }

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
    mode: 'love',
    age: 0,
    cx: 0,
    cy: FIREWORKS_SHOW_CONFIG.finaleCenterY,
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
    wreathRx: 4.65,
    wreathRy: 3.42,
    soundHeartDonePlayed: false,
    hasDaysBanner: false,
    daysBaseY: FIREWORKS_SHOW_CONFIG.finaleCenterY + 0.48,
    daysWorldW: 7.4,
    daysWorldH: 7.4 * (LUMINOUS_DAYS_CANVAS_H / LUMINOUS_DAYS_CANVAS_W),
    hasTopName: false,
    hasBottomName: false,
    topNameBaseY:
      FIREWORKS_SHOW_CONFIG.finaleCenterY +
      FIREWORKS_SHOW_CONFIG.finaleTopNameOffsetY,
    bottomNameBaseY:
      FIREWORKS_SHOW_CONFIG.finaleCenterY +
      FIREWORKS_SHOW_CONFIG.finaleBottomNameOffsetY,
    nameWorldW: 12.2,
    nameWorldH: 12.2 * (LUMINOUS_NAME_CANVAS_H / LUMINOUS_NAME_CANVAS_W),
    rightCurve: [],
    leftCurve: [],
    innerRightCurve: [],
    innerLeftCurve: [],
    bowLoops: [],
    bowTails: [],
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
    daysTogether: number | null,
    senderName: string | null,
    receiverName: string | null,
    isMobile: boolean
  ): void {
    const mode: FinaleMode = isLoveDays(daysTogether) ? 'love' : 'noel';
    const heartScale = 0.285;
    const wreathRx = 4.65;
    const wreathRy = 3.42;
    const drawStart = 0.62;
    const drawDuration = FIREWORKS_SHOW_CONFIG.heartDrawDurationSec;
    const holdEnd = drawStart + drawDuration + FIREWORKS_SHOW_CONFIG.finaleHoldSec;
    const fadeEnd = holdEnd + FIREWORKS_SHOW_CONFIG.finaleDissolveSec;

    clearFinaleTextures();

    const daysWorldW = mode === 'love' ? 7.4 : 7.6;
    const daysWorldH =
      mode === 'love'
        ? daysWorldW * (LUMINOUS_DAYS_CANVAS_H / LUMINOUS_DAYS_CANVAS_W)
        : daysWorldW * (LUMINOUS_NOEL_CANVAS_H / LUMINOUS_NOEL_CANVAS_W);
    const daysBaseY = mode === 'love' ? cy + 0.48 : cy + 0.04;

    const nameWorldW = isMobile ? 10.6 : 12.2;
    const nameWorldH =
      nameWorldW * (LUMINOUS_NAME_CANVAS_H / LUMINOUS_NAME_CANVAS_W);
    const topNameBaseY = cy + FIREWORKS_SHOW_CONFIG.finaleTopNameOffsetY;
    const bottomNameBaseY = cy + FIREWORKS_SHOW_CONFIG.finaleBottomNameOffsetY;

    const daysTex =
      mode === 'love' && isLoveDays(daysTogether)
        ? createLuminousDaysTexture(daysTogether)
        : createLuminousNoelGreetingTexture();
    const topTex = senderName
      ? createLuminousNameTexture(senderName, mode)
      : null;
    const bottomTex = receiverName
      ? createLuminousNameTexture(receiverName, mode)
      : null;

    if (daysTex) {
      daysMat.map = daysTex;
      daysMat.opacity = 0;
      daysMat.needsUpdate = true;
      daysMesh.position.set(cx, daysBaseY, cz + 0.14);
      daysMesh.scale.set(daysWorldW, daysWorldH, 1);
      daysMesh.visible = true;
    }

    if (topTex) {
      topNameMat.map = topTex;
      topNameMat.opacity = 0;
      topNameMat.needsUpdate = true;
      topNameMesh.position.set(cx, topNameBaseY, cz + 0.14);
      topNameMesh.scale.set(nameWorldW, nameWorldH, 1);
      topNameMesh.visible = true;
    }

    if (bottomTex) {
      bottomNameMat.map = bottomTex;
      bottomNameMat.opacity = 0;
      bottomNameMat.needsUpdate = true;
      bottomNameMesh.position.set(cx, bottomNameBaseY, cz + 0.14);
      bottomNameMesh.scale.set(nameWorldW, nameWorldH, 1);
      bottomNameMesh.visible = true;
    }

    finale.active = true;
    finale.mode = mode;
    finale.age = 0;
    finale.cx = cx;
    finale.cy = cy;
    finale.cz = cz;
    finale.drawStart = drawStart;
    finale.drawDuration = drawDuration;
    finale.holdEnd = holdEnd;
    finale.fadeEnd = fadeEnd;
    finale.heartScale = heartScale;
    finale.wreathRx = wreathRx;
    finale.wreathRy = wreathRy;
    finale.soundHeartDonePlayed = false;
    finale.hasDaysBanner = Boolean(daysTex);
    finale.daysBaseY = daysBaseY;
    finale.daysWorldW = daysWorldW;
    finale.daysWorldH = daysWorldH;
    finale.hasTopName = Boolean(topTex);
    finale.hasBottomName = Boolean(bottomTex);
    finale.topNameBaseY = topNameBaseY;
    finale.bottomNameBaseY = bottomNameBaseY;
    finale.nameWorldW = nameWorldW;
    finale.nameWorldH = nameWorldH;
    finale.sparks = [];
    finale.innerRightCurve = [];
    finale.innerLeftCurve = [];
    finale.bowLoops = [];
    finale.bowTails = [];

    // 1. Precompute symmetrical frame curves (Heart for love days, Christmas Wreath for Noel)
    const curveSteps = 64;
    const rightCurve: Array<{ x: number; y: number; z: number }> = [];
    const leftCurve: Array<{ x: number; y: number; z: number }> = [];

    if (mode === 'love') {
      for (let i = 0; i <= curveSteps; i++) {
        const u = i / curveSteps;
        const pr = evalHeartHalf(u, 1, heartScale);
        const pl = evalHeartHalf(u, -1, heartScale);
        rightCurve.push({ x: cx + pr.x, y: cy + pr.y, z: cz + 0.08 });
        leftCurve.push({ x: cx + pl.x, y: cy + pl.y, z: cz + 0.08 });
      }
    } else {
      const innerRight: Array<{ x: number; y: number; z: number }> = [];
      const innerLeft: Array<{ x: number; y: number; z: number }> = [];
      for (let i = 0; i <= curveSteps; i++) {
        const u = i / curveSteps;
        const pr = evalWreathHalf(u, 1, wreathRx, wreathRy, false);
        const pl = evalWreathHalf(u, -1, wreathRx, wreathRy, false);
        const ir = evalWreathHalf(u, 1, wreathRx, wreathRy, true);
        const il = evalWreathHalf(u, -1, wreathRx, wreathRy, true);
        rightCurve.push({ x: cx + pr.x, y: cy + pr.y, z: cz + 0.08 });
        leftCurve.push({ x: cx + pl.x, y: cy + pl.y, z: cz + 0.08 });
        innerRight.push({ x: cx + ir.x, y: cy + ir.y, z: cz + 0.1 });
        innerLeft.push({ x: cx + il.x, y: cy + il.y, z: cz + 0.1 });
      }
      finale.innerRightCurve = innerRight;
      finale.innerLeftCurve = innerLeft;

      // Precompute symmetrical Christmas ribbon bow loops & flowing tails at bottom join
      const bowY = cy - wreathRy;
      for (const sign of [1, -1] as const) {
        const loop: Array<{ x: number; y: number; z: number }> = [];
        const loopSteps = 18;
        for (let i = 0; i <= loopSteps; i++) {
          const s = i / loopSteps;
          const lx = sign * 1.04 * Math.sin(s * Math.PI);
          const ly = 0.37 * Math.sin(s * Math.PI * 2);
          loop.push({ x: cx + lx, y: bowY + ly, z: cz + 0.12 });
        }
        finale.bowLoops.push(loop);

        const tail: Array<{ x: number; y: number; z: number }> = [];
        const tailSteps = 10;
        for (let i = 0; i <= tailSteps; i++) {
          const s = i / tailSteps;
          const tx = sign * (0.12 + 0.68 * s + 0.12 * Math.sin(s * Math.PI));
          const ty = -0.82 * s - 0.08 * Math.sin(s * Math.PI);
          tail.push({ x: cx + tx, y: bowY + ty, z: cz + 0.11 });
        }
        finale.bowTails.push(tail);
      }
    }

    finale.rightCurve = rightCurve;
    finale.leftCurve = leftCurve;

    // 2. Generate ~230 twinkling sparks deposited along the drawn heart or Christmas wreath
    const cHeartCrimson = new THREE.Color(0xff3d77);
    const cHeartBlush = new THREE.Color(0xff9ebb);
    const cHeartGold = new THREE.Color(0xffdf85);
    const cNoelEmerald = new THREE.Color(0x34d399);
    const cNoelGold = new THREE.Color(0xffdf70);
    const cNoelHolly = new THREE.Color(0xff4762);
    const cNoelFrost = new THREE.Color(0xe6f8ff);
    const sparksPerSide = 115;

    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const sign: 1 | -1 = sideIdx === 0 ? 1 : -1;
      for (let i = 0; i < sparksPerSide; i++) {
        const u = i / Math.max(1, sparksPerSide - 1);
        const pt =
          mode === 'love'
            ? evalHeartHalf(u, sign, heartScale)
            : evalWreathHalf(u, sign, wreathRx, wreathRy, i % 3 === 1);
        const jitterSpan = mode === 'love' ? 0.22 : 0.28;
        const tx = cx + pt.x + (Math.random() - 0.5) * jitterSpan;
        const ty = cy + pt.y + (Math.random() - 0.5) * jitterSpan;
        const tz = cz + 0.08 + (Math.random() - 0.5) * 0.18;

        const col =
          mode === 'love'
            ? i % 5 === 0
              ? cHeartGold
              : i % 2 === 0
              ? cHeartCrimson
              : cHeartBlush
            : i % 11 === 0
            ? cNoelHolly
            : i % 4 === 0
            ? cNoelFrost
            : i % 2 === 0
            ? cNoelEmerald
            : cNoelGold;

        const revealDelay = drawStart + u * drawDuration;
        const dissolveStart = holdEnd + 0.2 + Math.random() * 1.85;
        const dissolveDuration = Math.max(1.8, fadeEnd - dissolveStart + 0.35);

        finale.sparks.push({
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
        });
      }
    }

    // Subtle soft celebratory halo rays behind the finale burst
    pushStreakBurst(
      cx,
      cy,
      cz - 0.6,
      0xffd166,
      mode === 'love' ? 0xff6b9d : 0x34d399,
      38,
      5.2,
      7.6
    );
    flashLight.color.setHex(mode === 'love' ? 0xffb8d0 : 0xffe499);
    flashLight.position.set(cx, cy, cz);
    flashLight.intensity = 7.4;
  }

  function trigger(options?: FireworkTriggerOptions): void {
    const daysTogether = options?.daysTogether ?? null;
    const senderName = options?.senderName?.trim() || null;
    const receiverName = options?.receiverName?.trim() || null;
    const isMobile = Boolean(options?.isMobile);
    launchSoundCb = options?.onLaunchSound;
    burstSoundCb = options?.onBurstSound;

    // Clear any leftover queued launches & prior finale banners so re-triggering starts cleanly
    queue.length = 0;
    clearFinaleTextures();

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
        senderName: null,
        receiverName: null,
        isMobile,
      });
    }

    // 2. Schedule the Grand Finale (days-together number + drawn glowing heart + top/bottom names)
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
      targetY: FIREWORKS_SHOW_CONFIG.finaleCenterY,
      targetZ: -3.5,
      primaryHex: 0xffd166,
      secondaryHex: isLoveDays(daysTogether) ? 0xff4d7d : 0x34d399,
      daysTogether,
      senderName,
      receiverName,
      isMobile,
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
          senderName: item.senderName,
          receiverName: item.receiverName,
          isMobile: item.isMobile,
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
            rkt.daysTogether,
            rkt.senderName,
            rkt.receiverName,
            rkt.isMobile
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

        // Play celebratory bottom-join flare once both comets meet
        if (drawProgress >= 1 && !finale.soundHeartDonePlayed) {
          finale.soundHeartDonePlayed = true;
          const bottomPt = finale.rightCurve[finale.rightCurve.length - 1];
          if (bottomPt) {
            pushStreakBurst(
              bottomPt.x,
              bottomPt.y,
              bottomPt.z,
              finale.mode === 'love' ? 0xff5c8a : 0xff4757,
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
          if (finale.mode === 'love') {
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
          } else {
            // Noel mode: Braided glowing Christmas Wreath (emerald pine + intertwined champagne gold)
            for (const curve of [finale.rightCurve, finale.leftCurve]) {
              for (let i = 0; i < drawnCount; i++) {
                const p1 = curve[i];
                const p2 = curve[i + 1];
                const sx1 = finale.cx + (p1.x - finale.cx) * heartPulse;
                const sy1 = finale.cy + (p1.y - finale.cy) * heartPulse;
                const sx2 = finale.cx + (p2.x - finale.cx) * heartPulse;
                const sy2 = finale.cy + (p2.y - finale.cy) * heartPulse;

                const segLum = outlineAlpha * shimmer;
                // Luminous emerald-pine garland outline
                addLineSeg(
                  sx1,
                  sy1,
                  p1.z,
                  0.22 * segLum,
                  0.94 * segLum,
                  0.62 * segLum,
                  sx2,
                  sy2,
                  p2.z,
                  0.46 * segLum,
                  1.0 * segLum,
                  0.72 * segLum
                );
                // Warm golden shimmer highlight layered along the wreath
                const goldLum = segLum * 0.56;
                addLineSeg(
                  sx1,
                  sy1,
                  p1.z + 0.04,
                  1.0 * goldLum,
                  0.86 * goldLum,
                  0.44 * goldLum,
                  sx2,
                  sy2,
                  p2.z + 0.04,
                  1.0 * goldLum,
                  0.92 * goldLum,
                  0.6 * goldLum
                );
              }

              // Bright starlight comet head while actively sweeping the wreath
              if (drawProgress < 1 && drawnCount < curveLen) {
                const frac = maxFloatIdx - drawnCount;
                const a = curve[drawnCount];
                const b = curve[drawnCount + 1];
                const headX = THREE.MathUtils.lerp(a.x, b.x, frac);
                const headY = THREE.MathUtils.lerp(a.y, b.y, frac);
                const headZ = THREE.MathUtils.lerp(a.z, b.z, frac);
                addBurstPoint(headX, headY, headZ, 1.0, 0.97, 0.82);

                addLineSeg(
                  a.x,
                  a.y,
                  a.z,
                  0.55,
                  1.0,
                  0.78,
                  headX,
                  headY,
                  headZ,
                  1.0,
                  0.98,
                  0.86
                );
              }
            }

            // Intertwined inner champagne-gold Christmas garland ribbon
            for (const innerCurve of [
              finale.innerRightCurve,
              finale.innerLeftCurve,
            ]) {
              const innerLen = Math.min(drawnCount, innerCurve.length - 1);
              for (let i = 0; i < innerLen; i++) {
                const p1 = innerCurve[i];
                const p2 = innerCurve[i + 1];
                const sx1 = finale.cx + (p1.x - finale.cx) * heartPulse;
                const sy1 = finale.cy + (p1.y - finale.cy) * heartPulse;
                const sx2 = finale.cx + (p2.x - finale.cx) * heartPulse;
                const sy2 = finale.cy + (p2.y - finale.cy) * heartPulse;
                const gLum = outlineAlpha * shimmer * 0.86;
                addLineSeg(
                  sx1,
                  sy1,
                  p1.z,
                  1.0 * gLum,
                  0.86 * gLum,
                  0.44 * gLum,
                  sx2,
                  sy2,
                  p2.z,
                  1.0 * gLum,
                  0.95 * gLum,
                  0.72 * gLum
                );
              }
            }

            // Radiant 8-point Bethlehem Christmas Star crowning the top of the wreath
            const starInT = Math.min(1, (fAge - finale.drawStart) / 0.55);
            const starEase = 1 - Math.pow(1 - starInT, 3);
            const starLum =
              outlineAlpha *
              starEase *
              (0.88 + 0.12 * Math.sin(elapsed * 9.5));
            if (starLum > 0.02) {
              const starX = finale.cx;
              const starY = finale.cy + (finale.wreathRy + 0.04) * heartPulse;
              const starZ = finale.cz + 0.13;
              const sScale = (0.5 + 0.5 * starEase) * heartPulse;
              const rays: Array<[number, number]> = [
                [0, 0.82 * sScale],
                [0, -0.64 * sScale],
                [0.68 * sScale, 0],
                [-0.68 * sScale, 0],
                [0.42 * sScale, 0.42 * sScale],
                [-0.42 * sScale, 0.42 * sScale],
                [0.42 * sScale, -0.42 * sScale],
                [-0.42 * sScale, -0.42 * sScale],
              ];
              for (const [dx, dy] of rays) {
                addLineSeg(
                  starX,
                  starY,
                  starZ,
                  1.0 * starLum,
                  0.98 * starLum,
                  0.86 * starLum,
                  starX + dx,
                  starY + dy,
                  starZ,
                  1.0 * starLum * 0.82,
                  0.78 * starLum * 0.82,
                  0.32 * starLum * 0.82
                );
              }
              // Inner starlight diamond facets
              const d = 0.22 * sScale;
              const diamond: Array<[number, number]> = [
                [0, d * 1.15],
                [d, 0],
                [0, -d],
                [-d, 0],
              ];
              for (let k = 0; k < 4; k++) {
                const a = diamond[k];
                const b = diamond[(k + 1) % 4];
                addLineSeg(
                  starX + a[0],
                  starY + a[1],
                  starZ + 0.02,
                  1.0 * starLum,
                  0.95 * starLum,
                  0.76 * starLum,
                  starX + b[0],
                  starY + b[1],
                  starZ + 0.02,
                  1.0 * starLum,
                  0.88 * starLum,
                  0.52 * starLum
                );
              }
              addBurstPoint(
                starX,
                starY,
                starZ + 0.02,
                1.0 * starLum,
                0.98 * starLum,
                0.88 * starLum
              );
            }

            // Festive crimson & gold ribbon bow blooming where both comets meet at bottom
            if (drawProgress > 0.82) {
              const bowInT = Math.min(1, (drawProgress - 0.82) / 0.18);
              const bowEase = 1 - Math.pow(1 - bowInT, 3);
              const bowLum = outlineAlpha * bowEase * shimmer;
              if (bowLum > 0.02) {
                const bowAnchorY = finale.cy - finale.wreathRy * heartPulse;
                const bowAnchorZ = finale.cz + 0.13;
                const drawBowCurve = (
                  pts: Array<{ x: number; y: number; z: number }>,
                  goldAccent: boolean
                ) => {
                  for (let i = 0; i < pts.length - 1; i++) {
                    const p1 = pts[i];
                    const p2 = pts[i + 1];
                    const x1 =
                      finale.cx + (p1.x - finale.cx) * bowEase * heartPulse;
                    const y1 =
                      bowAnchorY +
                      (p1.y - (finale.cy - finale.wreathRy)) *
                        bowEase *
                        heartPulse;
                    const x2 =
                      finale.cx + (p2.x - finale.cx) * bowEase * heartPulse;
                    const y2 =
                      bowAnchorY +
                      (p2.y - (finale.cy - finale.wreathRy)) *
                        bowEase *
                        heartPulse;
                    // Vivid festive Christmas crimson ribbon
                    addLineSeg(
                      x1,
                      y1,
                      p1.z,
                      1.0 * bowLum,
                      0.24 * bowLum,
                      0.34 * bowLum,
                      x2,
                      y2,
                      p2.z,
                      1.0 * bowLum,
                      0.38 * bowLum,
                      0.46 * bowLum
                    );
                    if (goldAccent) {
                      const gL = bowLum * 0.62;
                      addLineSeg(
                        x1,
                        y1,
                        p1.z + 0.03,
                        1.0 * gL,
                        0.85 * gL,
                        0.42 * gL,
                        x2,
                        y2,
                        p2.z + 0.03,
                        1.0 * gL,
                        0.85 * gL,
                        0.42 * gL
                      );
                    }
                  }
                };
                for (const loop of finale.bowLoops) drawBowCurve(loop, true);
                for (const tail of finale.bowTails) drawBowCurve(tail, false);
                addBurstPoint(
                  finale.cx,
                  bowAnchorY,
                  bowAnchorZ,
                  1.0 * bowLum,
                  0.88 * bowLum,
                  0.52 * bowLum
                );
              }
            }
          }
        }
      }

      // B. Update heart outline stardust sparks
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
          const t = localAge / sp.flyDuration;
          sp.x = sp.targetX;
          sp.y = sp.targetY;
          sp.z = sp.targetZ;
          lum = Math.min(1, 0.45 + t * 0.7);
        } else if (fAge < sp.dissolveStart) {
          // Hold phase: stay radiant with subtle organic stardust float + pulse
          const baseTx = finale.cx + (sp.targetX - finale.cx) * heartPulse;
          const baseTy = finale.cy + (sp.targetY - finale.cy) * heartPulse;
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
          // Stretch subtle light streak behind drifting winter embers
          const tailX = sp.x + (sp.prevX - sp.x) * 3.2;
          const tailY = sp.y + (sp.prevY - sp.y) * 3.2;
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

      // C. Animate luminous continuous-stroke days-together counter & Vietnamese names
      const dissolveDur = FIREWORKS_SHOW_CONFIG.finaleDissolveSec * 0.78;
      const outFadeT =
        fAge > finale.holdEnd
          ? Math.min(1, (fAge - finale.holdEnd) / dissolveDur)
          : 0;
      const nameFadeOut = Math.pow(1 - outFadeT, 1.55);

      if (finale.hasDaysBanner) {
        const daysStart = 0.06;
        const daysDur = 0.88;
        if (fAge < daysStart || nameFadeOut <= 0.005) {
          daysMat.opacity = 0;
        } else {
          const inT = Math.min(1, (fAge - daysStart) / daysDur);
          const easeIn = 1 - Math.pow(1 - inT, 3);
          const shimmer = 0.92 + 0.08 * Math.sin(elapsed * 4.6 + 0.7);
          const scaleFactor =
            (0.76 + 0.24 * easeIn) * (1 + (heartPulse - 1) * 0.65);
          daysMat.opacity = easeIn * nameFadeOut * shimmer;
          daysMesh.scale.set(
            finale.daysWorldW * scaleFactor,
            finale.daysWorldH * scaleFactor,
            1
          );
          daysMesh.position.set(
            finale.cx,
            finale.daysBaseY - (1 - easeIn) * 0.22 + outFadeT * 0.24,
            finale.cz + 0.14
          );
        }
      }

      if (finale.hasTopName) {
        const topStart = finale.drawStart + 0.12;
        const topDur = 0.85;
        if (fAge < topStart || nameFadeOut <= 0.005) {
          topNameMat.opacity = 0;
        } else {
          const inT = Math.min(1, (fAge - topStart) / topDur);
          const easeIn = 1 - Math.pow(1 - inT, 3);
          const shimmer = 0.91 + 0.09 * Math.sin(elapsed * 4.2);
          const scaleFactor =
            (0.9 + 0.1 * easeIn) * (1 + (heartPulse - 1) * 0.55);
          topNameMat.opacity = easeIn * nameFadeOut * shimmer;
          topNameMesh.scale.set(
            finale.nameWorldW * scaleFactor,
            finale.nameWorldH * scaleFactor,
            1
          );
          topNameMesh.position.set(
            finale.cx,
            finale.topNameBaseY - (1 - easeIn) * 0.35 + outFadeT * 0.48,
            finale.cz + 0.14
          );
        }
      }

      if (finale.hasBottomName) {
        const botStart = drawEnd - 0.35;
        const botDur = 0.85;
        if (fAge < botStart || nameFadeOut <= 0.005) {
          bottomNameMat.opacity = 0;
        } else {
          const inT = Math.min(1, (fAge - botStart) / botDur);
          const easeIn = 1 - Math.pow(1 - inT, 3);
          const shimmer = 0.91 + 0.09 * Math.sin(elapsed * 4.2 + 1.4);
          const scaleFactor =
            (0.9 + 0.1 * easeIn) * (1 + (heartPulse - 1) * 0.55);
          bottomNameMat.opacity = easeIn * nameFadeOut * shimmer;
          bottomNameMesh.scale.set(
            finale.nameWorldW * scaleFactor,
            finale.nameWorldH * scaleFactor,
            1
          );
          bottomNameMesh.position.set(
            finale.cx,
            finale.bottomNameBaseY + (1 - easeIn) * 0.32 - outFadeT * 0.38,
            finale.cz + 0.14
          );
        }
      }

      if (!anySparkAlive && fAge >= finale.fadeEnd) {
        finale.active = false;
        finale.sparks = [];
        clearFinaleTextures();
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
    clearFinaleTextures();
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
    scene.remove(daysMesh);
    scene.remove(topNameMesh);
    scene.remove(bottomNameMesh);
    scene.remove(flashLight);
    burstGeo.dispose();
    burstMat.dispose();
    formGeo.dispose();
    formMat.dispose();
    lineGeo.dispose();
    lineMat.dispose();
    bannerPlaneGeo.dispose();
    daysMat.dispose();
    topNameMat.dispose();
    bottomNameMat.dispose();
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
