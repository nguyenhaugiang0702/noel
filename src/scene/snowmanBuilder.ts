import * as THREE from 'three';
import { SNOWMAN_WIND_CYCLE } from '../config/constants';

export { SNOWMAN_WIND_CYCLE };

export interface SnowmanProgressStatus {
  builtCount: number;
  totalCount: number;
  activeSnowmanIndex: number; // 0-based index of currently building snowman, or -1
  activeProgress: number; // 0..1 for the active snowman
  activeStageLabel: string;
  isOnline: boolean;
}

export interface ActiveSnowTarget {
  x: number;
  y: number;
  z: number;
  strength: number;
}

export interface WindGustState {
  strength: number;
  dirX: number;
  dirZ: number;
}

export interface SnowmanBuilderHandle {
  update: (elapsed: number, dt: number) => void;
  getActiveBuildTarget: () => ActiveSnowTarget | null;
  getWindGust: () => WindGustState;
  getStatus: () => SnowmanProgressStatus;
  dispose: () => void;
}

type HatStyle = 'tophat' | 'beanie' | 'santa';

interface SnowmanPreset {
  name: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  startTime: number; // Online seconds before this snowman starts forming
  buildDuration: number;
  scarfColor: number;
  accentColor: number;
  hatStyle: HatStyle;
  phaseOffset: number;
}

interface PuffParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface VortexParticle {
  angle: number;
  angularSpeed: number;
  heightRatio: number;
  fallSpeed: number;
  radiusOffset: number;
}

interface BuiltSnowmanInstance {
  preset: SnowmanPreset;
  groundY: number;
  rootGroup: THREE.Group;
  bodyPivot: THREE.Group;
  frostRing: THREE.Mesh;
  frostRingMat: THREE.MeshBasicMaterial;
  snowMound: THREE.Mesh;
  bottomGroup: THREE.Group;
  middleGroup: THREE.Group;
  headGroup: THREE.Group;
  scarfGroup: THREE.Group;
  scarfRing: THREE.Mesh;
  scarfTailPivot: THREE.Group;
  buttons: THREE.Mesh[];
  eyes: THREE.Group[];
  cheeks: THREE.Mesh[];
  smilePebbles: THREE.Mesh[];
  noseGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  hatGroup: THREE.Group;
  vortexPoints: THREE.Points;
  vortexGeo: THREE.BufferGeometry;
  vortexMat: THREE.PointsMaterial;
  vortexParticles: VortexParticle[];
  puffPoints: THREE.Points;
  puffGeo: THREE.BufferGeometry;
  puffMat: THREE.PointsMaterial;
  puffParticles: PuffParticle[];
  triggeredPuffs: {
    bottom: boolean;
    middle: boolean;
    head: boolean;
    hat: boolean;
  };
  windPuffTriggered: boolean;
  currentBuildLocalY: number;
  completedAtOnlineTime: number | null;
}

function pickRandomWindAngle(prevAngle?: number): number {
  if (typeof prevAngle !== 'number') {
    return Math.random() * Math.PI * 2;
  }
  // Ensure every new wind gust shifts by 65°..295° so direction visibly changes each cycle
  const delta = (Math.PI * 65) / 180 + Math.random() * ((Math.PI * 230) / 180);
  return (prevAngle + delta) % (Math.PI * 2);
}

const SNOWMAN_PRESETS: SnowmanPreset[] = [
  {
    name: 'Người tuyết #1',
    x: -4.15,
    z: 2.05,
    rotY: 0.56,
    scale: 1.0,
    startTime: 4.5,
    buildDuration: 13.8,
    scarfColor: 0xd92638,
    accentColor: 0xffd166,
    hatStyle: 'tophat',
    phaseOffset: 0.0,
  },
  {
    name: 'Người tuyết #2',
    x: 4.2,
    z: 1.55,
    rotY: -0.58,
    scale: 0.9,
    startTime: 21.0,
    buildDuration: 13.8,
    scarfColor: 0x2ec4b6,
    accentColor: 0xffe599,
    hatStyle: 'beanie',
    phaseOffset: 2.1,
  },
  {
    name: 'Người tuyết #3',
    x: -5.3,
    z: 0.25,
    rotY: 0.74,
    scale: 0.7,
    startTime: 37.5,
    buildDuration: 13.2,
    scarfColor: 0xf4a261,
    accentColor: 0xe63946,
    hatStyle: 'santa',
    phaseOffset: 4.3,
  },
];

// Normalized timeline windows (0..1 of buildDuration) for smooth overlapping assembly
const TIMELINE = {
  mound: [0.0, 0.17] as const,
  bottom: [0.08, 0.32] as const,
  middle: [0.27, 0.49] as const,
  head: [0.44, 0.63] as const,
  scarf: [0.57, 0.72] as const,
  buttons: [0.65, 0.8] as const,
  face: [0.7, 0.85] as const,
  arms: [0.76, 0.91] as const,
  hat: [0.83, 1.0] as const,
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function segmentProgress(
  t: number,
  window: readonly [number, number]
): number {
  return clamp01((t - window[0]) / (window[1] - window[0]));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

function easeOutBack(t: number, overshoot = 1.5): number {
  const x = clamp01(t) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

/**
 * Smooth damped spring squash-and-stretch impulse triggered right after a part lands.
 */
function settleSquash(secondsSinceLanding: number, amplitude = 0.13): number {
  if (secondsSinceLanding <= 0 || secondsSinceLanding > 1.35) return 0;
  return (
    Math.exp(-5.0 * secondsSinceLanding) *
    Math.sin(secondsSinceLanding * Math.PI * 3.1) *
    amplitude
  );
}

function createSoftCircleTexture(
  innerColor: string,
  midColor: string,
  outerColor: string,
  size = 128
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.42, midColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createTwigArm(
  side: -1 | 1,
  twigMat: THREE.MeshStandardMaterial
): THREE.Group {
  const pivot = new THREE.Group();

  // Main branch extending outward from shoulder pivot
  const mainLen = 0.68;
  const mainBranch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.036, mainLen, 8),
    twigMat
  );
  mainBranch.position.set(side * (mainLen * 0.48), 0.1, 0);
  mainBranch.rotation.z = side * -1.24;
  mainBranch.castShadow = true;
  pivot.add(mainBranch);

  // Small forked finger twigs at the end
  const twig1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.018, 0.22, 6),
    twigMat
  );
  twig1.position.set(side * 0.63, 0.25, 0.03);
  twig1.rotation.set(0.18, 0, side * -0.58);
  pivot.add(twig1);

  const twig2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.017, 0.19, 6),
    twigMat
  );
  twig2.position.set(side * 0.66, 0.16, -0.04);
  twig2.rotation.set(-0.22, 0, side * -1.55);
  pivot.add(twig2);

  return pivot;
}

function createHatMesh(
  style: HatStyle,
  scarfColor: number,
  accentColor: number
): THREE.Group {
  const hatGroup = new THREE.Group();

  if (style === 'tophat') {
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0x1e2333,
      roughness: 0.48,
      metalness: 0.08,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: scarfColor,
      roughness: 0.55,
    });
    const buckleMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      metalness: 0.72,
      roughness: 0.24,
    });

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.4, 0.042, 24),
      hatMat
    );
    brim.position.y = 0.02;
    brim.castShadow = true;
    hatGroup.add(brim);

    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.265, 0.37, 24),
      hatMat
    );
    crown.position.y = 0.22;
    crown.castShadow = true;
    hatGroup.add(crown);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.268, 0.272, 0.07, 24),
      bandMat
    );
    band.position.y = 0.08;
    hatGroup.add(band);

    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.078, 0.03),
      buckleMat
    );
    buckle.position.set(0, 0.08, 0.265);
    hatGroup.add(buckle);
  } else if (style === 'beanie') {
    const knitMat = new THREE.MeshStandardMaterial({
      color: scarfColor,
      roughness: 0.85,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      roughness: 0.9,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.78,
    });

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.245, 0.058, 12, 26),
      cuffMat
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.05;
    cuff.castShadow = true;
    hatGroup.add(cuff);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
      knitMat
    );
    dome.position.y = -0.05;
    dome.castShadow = true;
    hatGroup.add(dome);

    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.232, 0.026, 10, 24),
      stripeMat
    );
    stripe.rotation.x = Math.PI / 2;
    stripe.position.y = 0.07;
    hatGroup.add(stripe);

    const pomPom = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 14, 14),
      cuffMat
    );
    pomPom.position.y = 0.27;
    pomPom.castShadow = true;
    hatGroup.add(pomPom);
  } else {
    // Festive Santa hat
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xd92638,
      roughness: 0.78,
    });
    const furMat = new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      roughness: 0.92,
    });

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.245, 0.06, 12, 26),
      furMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.05;
    rim.castShadow = true;
    hatGroup.add(rim);

    const lowerCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.255, 0.42, 20),
      redMat
    );
    lowerCone.position.set(0.03, 0.15, -0.02);
    lowerCone.rotation.z = -0.22;
    lowerCone.castShadow = true;
    hatGroup.add(lowerCone);

    const tipCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.105, 0.24, 14),
      redMat
    );
    tipCone.position.set(0.16, 0.29, -0.03);
    tipCone.rotation.z = -1.15;
    hatGroup.add(tipCone);

    const pomPom = new THREE.Mesh(
      new THREE.SphereGeometry(0.084, 14, 14),
      furMat
    );
    pomPom.position.set(0.28, 0.25, -0.04);
    pomPom.castShadow = true;
    hatGroup.add(pomPom);
  }

  return hatGroup;
}

function getStageLabel(localProgress: number): string {
  if (localProgress < 0.12) return 'Tuyết đang gom tụ nền tuyết...';
  if (localProgress < 0.32) return 'Đang đắp phần thân dưới...';
  if (localProgress < 0.5) return 'Đang ghép phần thân giữa...';
  if (localProgress < 0.64) return 'Đang đặt phần đầu người tuyết...';
  if (localProgress < 0.75) return 'Đang quàng khăn ấm...';
  if (localProgress < 0.86) return 'Đang gắn mắt, cúc & mũi cà rốt...';
  if (localProgress < 0.93) return 'Đang lắp đôi tay cành cây...';
  return 'Đang đội mũ hoàn thiện...';
}

/**
 * Manages 3 snowmen that form gradually part-by-part from falling snow
 * as the user stays online, complete with swirling snow funnels, snow puffs,
 * squash-and-stretch settles, and lively idle animations.
 */
export function createSnowmanBuilder(
  scene: THREE.Scene,
  getGroundHeight: (x: number, z: number) => number,
  snowParticleTexture: THREE.CanvasTexture
): SnowmanBuilderHandle {
  const frostRingTexture = createSoftCircleTexture(
    'rgba(220, 244, 255, 0.72)',
    'rgba(150, 212, 255, 0.28)',
    'rgba(120, 190, 255, 0)',
    128
  );

  const sharedSnowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.76,
    metalness: 0.04,
  });
  const sharedCoalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e29,
    roughness: 0.5,
    metalness: 0.1,
  });
  const sharedEyeShineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sharedCheekMat = new THREE.MeshStandardMaterial({
    color: 0xff97b5,
    roughness: 0.82,
    transparent: true,
    opacity: 0.75,
  });
  const sharedCarrotMat = new THREE.MeshStandardMaterial({
    color: 0xff7b24,
    roughness: 0.52,
  });
  const sharedTwigMat = new THREE.MeshStandardMaterial({
    color: 0x5c3d28,
    roughness: 0.9,
  });

  const snowmen: BuiltSnowmanInstance[] = SNOWMAN_PRESETS.map((preset) => {
    const groundY = getGroundHeight(preset.x, preset.z);
    const rootGroup = new THREE.Group();
    rootGroup.position.set(preset.x, groundY, preset.z);
    rootGroup.rotation.y = preset.rotY;
    rootGroup.scale.setScalar(preset.scale);
    scene.add(rootGroup);

    // Subtle icy magic glow disc on the ground during assembly
    const frostRingMat = new THREE.MeshBasicMaterial({
      map: frostRingTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const frostRing = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      frostRingMat
    );
    frostRing.rotation.x = -Math.PI / 2;
    frostRing.position.y = 0.03;
    frostRing.visible = false;
    rootGroup.add(frostRing);

    // Snow drift mound that piles up first from falling snow
    const moundGeo = new THREE.SphereGeometry(
      0.95,
      24,
      14,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.52
    );
    const snowMound = new THREE.Mesh(moundGeo, sharedSnowMat);
    snowMound.position.y = -0.03;
    snowMound.receiveShadow = true;
    snowMound.visible = false;
    rootGroup.add(snowMound);

    const bodyPivot = new THREE.Group();
    rootGroup.add(bodyPivot);

    // Bottom snowball
    const bottomGroup = new THREE.Group();
    bottomGroup.position.set(0, 0.56, 0);
    bottomGroup.visible = false;
    const bottomBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 26, 20),
      sharedSnowMat
    );
    bottomBall.castShadow = true;
    bottomBall.receiveShadow = true;
    bottomGroup.add(bottomBall);
    bodyPivot.add(bottomGroup);

    // Middle torso snowball
    const middleGroup = new THREE.Group();
    middleGroup.position.set(0, 1.42, 0);
    middleGroup.visible = false;
    const middleBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 26, 20),
      sharedSnowMat
    );
    middleBall.castShadow = true;
    middleBall.receiveShadow = true;
    middleGroup.add(middleBall);
    bodyPivot.add(middleGroup);

    // Coal buttons attached to middle torso
    const buttons: THREE.Mesh[] = [];
    const buttonYOffsets = [-0.14, 0.03, 0.19];
    for (const yOff of buttonYOffsets) {
      const zCurve = Math.sqrt(Math.max(0.01, 0.46 * 0.46 - yOff * yOff));
      const btn = new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 12, 12),
        sharedCoalMat
      );
      btn.position.set(0, yOff, zCurve - 0.006);
      btn.visible = false;
      middleGroup.add(btn);
      buttons.push(btn);
    }

    // Scarf around the neck (child of middleGroup so it moves smoothly with torso)
    const scarfMat = new THREE.MeshStandardMaterial({
      color: preset.scarfColor,
      roughness: 0.72,
    });
    const scarfStripeMat = new THREE.MeshStandardMaterial({
      color: preset.accentColor,
      roughness: 0.65,
    });

    const scarfGroup = new THREE.Group();
    scarfGroup.position.set(0, 0.36, 0);
    scarfGroup.visible = false;
    middleGroup.add(scarfGroup);

    const scarfRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.315, 0.072, 12, 26),
      scarfMat
    );
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.castShadow = true;
    scarfGroup.add(scarfRing);

    const scarfTailPivot = new THREE.Group();
    scarfTailPivot.position.set(0.21, -0.02, 0.24);
    scarfGroup.add(scarfTailPivot);

    const scarfTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.42, 0.055),
      scarfMat
    );
    scarfTail.position.set(0.03, -0.21, 0.01);
    scarfTail.rotation.set(0.15, 0, -0.18);
    scarfTail.castShadow = true;
    scarfTailPivot.add(scarfTail);

    const scarfTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.146, 0.055, 0.06),
      scarfStripeMat
    );
    scarfTrim.position.set(0.055, -0.35, 0.03);
    scarfTrim.rotation.set(0.15, 0, -0.18);
    scarfTailPivot.add(scarfTrim);

    // Twig arms pivoted at torso shoulders
    const leftArmPivot = createTwigArm(-1, sharedTwigMat);
    leftArmPivot.position.set(-0.4, 0.12, 0);
    leftArmPivot.visible = false;
    middleGroup.add(leftArmPivot);

    const rightArmPivot = createTwigArm(1, sharedTwigMat);
    rightArmPivot.position.set(0.4, 0.12, 0);
    rightArmPivot.visible = false;
    middleGroup.add(rightArmPivot);

    // Head snowball
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.04, 0);
    headGroup.visible = false;
    const headBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 24, 20),
      sharedSnowMat
    );
    headBall.castShadow = true;
    headBall.receiveShadow = true;
    headGroup.add(headBall);
    bodyPivot.add(headGroup);

    // Eyes with cute specular highlight dot
    const eyes: THREE.Group[] = [];
    for (const xOff of [-0.105, 0.105]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(xOff, 0.085, 0.282);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 12, 12),
        sharedCoalMat
      );
      eyeGroup.add(pupil);
      const shine = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 8, 8),
        sharedEyeShineMat
      );
      shine.position.set(0.013, 0.014, 0.032);
      eyeGroup.add(shine);
      eyeGroup.visible = false;
      headGroup.add(eyeGroup);
      eyes.push(eyeGroup);
    }

    // Rosy cheeks
    const cheeks: THREE.Mesh[] = [];
    for (const xOff of [-0.175, 0.175]) {
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 10, 10),
        sharedCheekMat
      );
      cheek.scale.set(1.25, 0.78, 0.55);
      cheek.position.set(xOff, -0.01, 0.252);
      cheek.visible = false;
      headGroup.add(cheek);
      cheeks.push(cheek);
    }

    // Curved pebble smile
    const smilePebbles: THREE.Mesh[] = [];
    for (let s = 0; s < 5; s++) {
      const ratio = (s - 2) / 2; // -1 .. 1
      const sx = ratio * 0.115;
      const sy = -0.105 + ratio * ratio * 0.036;
      const sz = Math.sqrt(Math.max(0.01, 0.32 * 0.32 - sx * sx - sy * sy));
      const pebble = new THREE.Mesh(
        new THREE.SphereGeometry(0.019, 8, 8),
        sharedCoalMat
      );
      pebble.position.set(sx, sy, sz - 0.004);
      pebble.visible = false;
      headGroup.add(pebble);
      smilePebbles.push(pebble);
    }

    // Carrot nose
    const noseGroup = new THREE.Group();
    noseGroup.position.set(0, 0.0, 0.3);
    noseGroup.visible = false;
    const noseCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.056, 0.3, 14),
      sharedCarrotMat
    );
    noseCone.rotation.x = Math.PI / 2;
    noseCone.position.z = 0.12;
    noseCone.castShadow = true;
    noseGroup.add(noseCone);
    headGroup.add(noseGroup);

    // Hat (child of headGroup so it tilts naturally with head animations)
    const hatGroup = createHatMesh(
      preset.hatStyle,
      preset.scarfColor,
      preset.accentColor
    );
    hatGroup.position.set(0, 0.27, 0);
    hatGroup.visible = false;
    headGroup.add(hatGroup);

    // Local swirling snow vortex particles (descend into the assembling parts)
    const vortexCount = 90;
    const vortexGeo = new THREE.BufferGeometry();
    const vortexPosArray = new Float32Array(vortexCount * 3);
    const vortexParticles: VortexParticle[] = [];
    for (let i = 0; i < vortexCount; i++) {
      vortexParticles.push({
        angle: Math.random() * Math.PI * 2,
        angularSpeed: 1.6 + Math.random() * 1.9,
        heightRatio: Math.random(),
        fallSpeed: 0.24 + Math.random() * 0.26,
        radiusOffset: 0.3 + Math.random() * 0.9,
      });
    }
    vortexGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(vortexPosArray, 3)
    );
    const vortexMat = new THREE.PointsMaterial({
      map: snowParticleTexture,
      color: 0xeaf6ff,
      size: 0.24 * preset.scale,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const vortexPoints = new THREE.Points(vortexGeo, vortexMat);
    vortexPoints.visible = false;
    rootGroup.add(vortexPoints);

    // Snow-puff burst particles triggered when parts settle
    const puffCount = 48;
    const puffGeo = new THREE.BufferGeometry();
    const puffPosArray = new Float32Array(puffCount * 3);
    const puffParticles: PuffParticle[] = [];
    for (let i = 0; i < puffCount; i++) {
      puffParticles.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 99,
        life: 1,
      });
      puffPosArray[i * 3 + 1] = -10;
    }
    puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPosArray, 3));
    const puffMat = new THREE.PointsMaterial({
      map: snowParticleTexture,
      color: 0xffffff,
      size: 0.28 * preset.scale,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const puffPoints = new THREE.Points(puffGeo, puffMat);
    puffPoints.visible = false;
    rootGroup.add(puffPoints);

    return {
      preset,
      groundY,
      rootGroup,
      bodyPivot,
      frostRing,
      frostRingMat,
      snowMound,
      bottomGroup,
      middleGroup,
      headGroup,
      scarfGroup,
      scarfRing,
      scarfTailPivot,
      buttons,
      eyes,
      cheeks,
      smilePebbles,
      noseGroup,
      leftArmPivot,
      rightArmPivot,
      hatGroup,
      vortexPoints,
      vortexGeo,
      vortexMat,
      vortexParticles,
      puffPoints,
      puffGeo,
      puffMat,
      puffParticles,
      triggeredPuffs: {
        bottom: false,
        middle: false,
        head: false,
        hat: false,
      },
      windPuffTriggered: false,
      currentBuildLocalY: 0.4,
      completedAtOnlineTime: null,
    };
  });

  const firstBuildStart = Math.min(
    ...SNOWMAN_PRESETS.map((p) => p.startTime)
  );
  const allBuiltTime = Math.max(
    ...SNOWMAN_PRESETS.map((p) => p.startTime + p.buildDuration)
  );
  const windStartTime =
    allBuiltTime + SNOWMAN_WIND_CYCLE.delayAfterAllBuiltSec;
  const windEndTime = windStartTime + SNOWMAN_WIND_CYCLE.windBlowDurationSec;
  const rebuildStartTime = windEndTime + SNOWMAN_WIND_CYCLE.rebuildDelaySec;

  function computeStaggerOffsets(dirX: number, dirZ: number): number[] {
    const order = SNOWMAN_PRESETS.map((p, idx) => ({
      idx,
      proj: p.x * dirX + p.z * dirZ,
    })).sort((a, b) => a.proj - b.proj);
    const offsets = new Array<number>(SNOWMAN_PRESETS.length).fill(0);
    const stepValues = [0, 0.07, 0.15];
    order.forEach((entry, rank) => {
      offsets[entry.idx] = stepValues[rank] ?? rank * 0.07;
    });
    return offsets;
  }

  let activeWindAngle = pickRandomWindAngle();
  let activeWindDirX = Math.cos(activeWindAngle);
  let activeWindDirZ = Math.sin(activeWindAngle);
  let staggerOffsets = computeStaggerOffsets(activeWindDirX, activeWindDirZ);
  let windGustActiveLastFrame = false;

  function rollNextWindDirection(): void {
    activeWindAngle = pickRandomWindAngle(activeWindAngle);
    activeWindDirX = Math.cos(activeWindAngle);
    activeWindDirZ = Math.sin(activeWindAngle);
    staggerOffsets = computeStaggerOffsets(activeWindDirX, activeWindDirZ);
  }

  function worldToSnowmanLocalDir(
    rotY: number,
    wx: number,
    wz: number
  ): { lx: number; lz: number } {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    return {
      lx: wx * cos - wz * sin,
      lz: wx * sin + wz * cos,
    };
  }

  function emitSnowPuff(
    sm: BuiltSnowmanInstance,
    originY: number,
    ringRadius: number,
    burstPower: number
  ): void {
    const count = sm.puffParticles.length;
    for (let i = 0; i < count; i++) {
      const p = sm.puffParticles[i];
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const r = ringRadius * (0.55 + Math.random() * 0.55);
      p.x = Math.cos(angle) * r;
      p.y = originY + (Math.random() - 0.4) * 0.14;
      p.z = Math.sin(angle) * r;
      const speed = burstPower * (0.65 + Math.random() * 0.75);
      p.vx = Math.cos(angle) * speed;
      p.vy = 0.55 + Math.random() * 1.15;
      p.vz = Math.sin(angle) * speed;
      p.age = 0;
      p.life = 0.75 + Math.random() * 0.55;
    }
    sm.puffPoints.visible = true;
  }

  function emitWindSnowBurst(
    sm: BuiltSnowmanInstance,
    localWindX: number,
    localWindZ: number
  ): void {
    const count = sm.puffParticles.length;
    for (let i = 0; i < count; i++) {
      const p = sm.puffParticles[i];
      const hRatio = i / Math.max(1, count - 1);
      const jitterAngle = Math.random() * Math.PI * 2;
      const spreadR = 0.15 + Math.random() * 0.42;
      p.x = Math.cos(jitterAngle) * spreadR;
      p.y = 0.25 + hRatio * 2.1 + (Math.random() - 0.5) * 0.18;
      p.z = Math.sin(jitterAngle) * spreadR;
      const windSpeed = 2.6 + Math.random() * 3.4;
      p.vx = localWindX * windSpeed + (Math.random() - 0.5) * 1.1;
      p.vy = 0.9 + Math.random() * 1.5;
      p.vz = localWindZ * windSpeed + (Math.random() - 0.5) * 1.1;
      p.age = 0;
      p.life = 1.4 + Math.random() * 0.95;
    }
    sm.puffPoints.visible = true;
  }

  function updatePuffParticles(
    sm: BuiltSnowmanInstance,
    dt: number,
    localWindX = 0,
    localWindZ = 0,
    windStrength = 0
  ): void {
    if (!sm.puffPoints.visible) return;
    const pos = sm.puffGeo.attributes.position.array as Float32Array;
    let maxAlpha = 0;
    let anyAlive = false;

    for (let i = 0; i < sm.puffParticles.length; i++) {
      const p = sm.puffParticles[i];
      if (p.age < p.life) {
        p.age += dt;
        const lifeRatio = clamp01(p.age / p.life);
        if (windStrength > 0) {
          p.vx += localWindX * windStrength * 6.5 * dt;
          p.vz += localWindZ * windStrength * 6.5 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp((windStrength > 0 ? -0.9 : -2.8) * dt);
        p.vz *= Math.exp((windStrength > 0 ? -0.9 : -2.8) * dt);
        p.vy -= (windStrength > 0 ? 1.15 : 2.2) * dt;
        pos[i * 3] = p.x;
        pos[i * 3 + 1] = Math.max(0.02, p.y);
        pos[i * 3 + 2] = p.z;
        const alpha = Math.sin((1 - lifeRatio) * Math.PI * 0.5);
        if (alpha > maxAlpha) maxAlpha = alpha;
        anyAlive = true;
      } else {
        pos[i * 3 + 1] = -20;
      }
    }

    sm.puffGeo.attributes.position.needsUpdate = true;
    sm.puffMat.opacity = maxAlpha * 0.85;
    if (!anyAlive) {
      sm.puffPoints.visible = false;
    }
  }

  function resetSnowman(sm: BuiltSnowmanInstance): void {
    sm.frostRing.visible = false;
    sm.frostRing.position.set(0, 0.03, 0);
    sm.frostRing.rotation.set(-Math.PI / 2, 0, 0);
    sm.frostRing.scale.set(1, 1, 1);
    sm.frostRingMat.opacity = 0;

    sm.snowMound.visible = false;
    sm.snowMound.position.set(0, -0.03, 0);
    sm.snowMound.rotation.set(0, 0, 0);
    sm.snowMound.scale.set(1, 1, 1);

    sm.bodyPivot.position.set(0, 0, 0);
    sm.bodyPivot.rotation.set(0, 0, 0);
    sm.bodyPivot.scale.set(1, 1, 1);

    sm.bottomGroup.visible = false;
    sm.bottomGroup.position.set(0, 0.56, 0);
    sm.bottomGroup.rotation.set(0, 0, 0);
    sm.bottomGroup.scale.set(1, 1, 1);

    sm.middleGroup.visible = false;
    sm.middleGroup.position.set(0, 1.42, 0);
    sm.middleGroup.rotation.set(0, 0, 0);
    sm.middleGroup.scale.set(1, 1, 1);

    sm.scarfGroup.visible = false;
    sm.scarfGroup.position.set(0, 0.36, 0);
    sm.scarfGroup.rotation.set(0, 0, 0);
    sm.scarfGroup.scale.set(1, 1, 1);
    sm.scarfRing.scale.set(1, 1, 1);
    sm.scarfTailPivot.position.set(0.21, -0.02, 0.24);
    sm.scarfTailPivot.rotation.set(0, 0, 0);
    sm.scarfTailPivot.scale.set(1, 1, 1);

    sm.buttons.forEach((btn) => {
      btn.visible = false;
      btn.scale.set(1, 1, 1);
    });

    sm.leftArmPivot.visible = false;
    sm.leftArmPivot.position.set(-0.4, 0.12, 0);
    sm.leftArmPivot.rotation.set(0, 0, 0);
    sm.leftArmPivot.scale.set(1, 1, 1);

    sm.rightArmPivot.visible = false;
    sm.rightArmPivot.position.set(0.4, 0.12, 0);
    sm.rightArmPivot.rotation.set(0, 0, 0);
    sm.rightArmPivot.scale.set(1, 1, 1);

    sm.headGroup.visible = false;
    sm.headGroup.position.set(0, 2.04, 0);
    sm.headGroup.rotation.set(0, 0, 0);
    sm.headGroup.scale.set(1, 1, 1);

    sm.eyes.forEach((eye) => {
      eye.visible = false;
      eye.scale.set(1, 1, 1);
    });
    sm.cheeks.forEach((cheek) => {
      cheek.visible = false;
      cheek.scale.set(1.25, 0.78, 0.55);
    });
    sm.smilePebbles.forEach((pebble) => {
      pebble.visible = false;
      pebble.scale.set(1, 1, 1);
    });

    sm.noseGroup.visible = false;
    sm.noseGroup.position.set(0, 0, 0.3);
    sm.noseGroup.rotation.set(0, 0, 0);
    sm.noseGroup.scale.set(1, 1, 1);

    sm.hatGroup.visible = false;
    sm.hatGroup.position.set(0, 0.27, 0);
    sm.hatGroup.rotation.set(0, 0, 0);
    sm.hatGroup.scale.set(1, 1, 1);

    sm.vortexPoints.visible = false;
    sm.vortexMat.opacity = 0;

    sm.puffPoints.visible = false;
    sm.puffMat.opacity = 0;
    const puffPos = sm.puffGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < sm.puffParticles.length; i++) {
      sm.puffParticles[i].age = 99;
      puffPos[i * 3 + 1] = -20;
    }
    sm.puffGeo.attributes.position.needsUpdate = true;

    sm.triggeredPuffs.bottom = false;
    sm.triggeredPuffs.middle = false;
    sm.triggeredPuffs.head = false;
    sm.triggeredPuffs.hat = false;
    sm.windPuffTriggered = false;
    sm.currentBuildLocalY = 0.4;
    sm.completedAtOnlineTime = null;
  }

  function updateVortexParticles(
    sm: BuiltSnowmanInstance,
    dt: number,
    activeStrength: number
  ): void {
    if (activeStrength <= 0.005) {
      sm.vortexPoints.visible = false;
      sm.vortexMat.opacity = 0;
      return;
    }

    sm.vortexPoints.visible = true;
    sm.vortexMat.opacity = activeStrength * 0.85;

    const pos = sm.vortexGeo.attributes.position.array as Float32Array;
    const targetY = sm.currentBuildLocalY;

    for (let i = 0; i < sm.vortexParticles.length; i++) {
      const vp = sm.vortexParticles[i];
      vp.heightRatio -= vp.fallSpeed * dt;
      if (vp.heightRatio < 0) {
        vp.heightRatio += 1;
        vp.angle = Math.random() * Math.PI * 2;
      }
      vp.angle += vp.angularSpeed * dt * (1.2 + (1 - vp.heightRatio) * 1.4);

      // Funnel narrows smoothly as flakes descend toward the assembling part
      const y = targetY + vp.heightRatio * 5.6;
      const funnelRadius =
        0.25 + Math.pow(vp.heightRatio, 0.85) * (1.65 + vp.radiusOffset);

      pos[i * 3] = Math.cos(vp.angle) * funnelRadius;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(vp.angle) * funnelRadius;
    }

    sm.vortexGeo.attributes.position.needsUpdate = true;
  }

  let onlineElapsed = 0;
  let isOnline =
    typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  let isTabVisible =
    typeof document === 'undefined' ? true : !document.hidden;

  function handleOnline(): void {
    isOnline = true;
  }
  function handleOffline(): void {
    isOnline = false;
  }
  function handleVisibilityChange(): void {
    isTabVisible = !document.hidden;
  }

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  let activeTarget: ActiveSnowTarget | null = null;
  let windGustState: WindGustState = {
    strength: 0,
    dirX: activeWindDirX,
    dirZ: activeWindDirZ,
  };
  let statusSnapshot: SnowmanProgressStatus = {
    builtCount: 0,
    totalCount: snowmen.length,
    activeSnowmanIndex: -1,
    activeProgress: 0,
    activeStageLabel: '',
    isOnline: true,
  };

  function updateSnowmanAssemblyAndIdle(
    sm: BuiltSnowmanInstance,
    elapsed: number,
    dt: number
  ): { progress: number; isBuilding: boolean; isComplete: boolean } {
    const localTime = onlineElapsed - sm.preset.startTime;
    const duration = sm.preset.buildDuration;

    if (localTime <= 0) {
      updateVortexParticles(sm, dt, 0);
      updatePuffParticles(sm, dt);
      return { progress: 0, isBuilding: false, isComplete: false };
    }

    const progress = clamp01(localTime / duration);
    const isComplete = progress >= 1;
    const isBuilding = !isComplete;

    if (isComplete && sm.completedAtOnlineTime === null) {
      sm.completedAtOnlineTime = onlineElapsed;
    }

    // Track current assembly target height for snow funnel
    if (progress < 0.28) {
      sm.currentBuildLocalY = 0.45;
    } else if (progress < 0.48) {
      sm.currentBuildLocalY = 1.35;
    } else if (progress < 0.65) {
      sm.currentBuildLocalY = 2.0;
    } else if (progress < 0.86) {
      sm.currentBuildLocalY = 1.85;
    } else {
      sm.currentBuildLocalY = 2.38;
    }

    // Smooth fade-in and fade-out for frost ring & swirling snow vortex
    const envelopeIn = easeOutCubic(clamp01(localTime / 1.4));
    const envelopeOut = isComplete
      ? clamp01(1 - (localTime - duration) / 1.8)
      : 1;
    const effectStrength = envelopeIn * envelopeOut;

    if (effectStrength > 0.005) {
      sm.frostRing.visible = true;
      sm.frostRingMat.opacity =
        effectStrength * (0.48 + Math.sin(elapsed * 3.2 + sm.preset.phaseOffset) * 0.12);
      const ringScale = 0.72 + easeOutCubic(clamp01(progress * 2.4)) * 0.42;
      sm.frostRing.scale.setScalar(ringScale);
      sm.frostRing.rotation.z = elapsed * 0.45;
    } else {
      sm.frostRing.visible = false;
    }

    updateVortexParticles(sm, dt, effectStrength);

    // 1. Snow Mound Accumulation
    const pMound = segmentProgress(progress, TIMELINE.mound);
    if (pMound > 0) {
      sm.snowMound.visible = true;
      const e = easeOutCubic(pMound);
      sm.snowMound.scale.set(0.25 + e * 0.75, 0.02 + e * 0.23, 0.25 + e * 0.75);
    }

    // Compute landing times in seconds for coupled squash-and-stretch settles
    const bottomLandT = localTime - TIMELINE.bottom[1] * duration;
    const middleLandT = localTime - TIMELINE.middle[1] * duration;
    const headLandT = localTime - TIMELINE.head[1] * duration;
    const hatLandT = localTime - TIMELINE.hat[1] * duration;

    // 2. Bottom Snowball
    const pBottom = segmentProgress(progress, TIMELINE.bottom);
    if (pBottom > 0) {
      sm.bottomGroup.visible = true;
      const grow = easeOutCubic(pBottom);
      const selfSquash = settleSquash(bottomLandT, 0.1);
      const middleImpactSquash = settleSquash(middleLandT, 0.065);
      const totalSquash = selfSquash + middleImpactSquash;

      const sXZ = grow * (1 + totalSquash * 0.75);
      const sY = grow * (1 - totalSquash);
      sm.bottomGroup.scale.set(sXZ, sY, sXZ);
      sm.bottomGroup.position.y = 0.14 + grow * 0.42 - totalSquash * 0.12;
      sm.bottomGroup.rotation.y = (1 - grow) * 1.4;

      if (pBottom >= 0.96 && !sm.triggeredPuffs.bottom) {
        sm.triggeredPuffs.bottom = true;
        emitSnowPuff(sm, 0.28, 0.58, 1.35);
      }
    }

    // 3. Middle Torso Snowball (spirals down from falling snow and settles onto bottom)
    const pMiddle = segmentProgress(progress, TIMELINE.middle);
    if (pMiddle > 0) {
      sm.middleGroup.visible = true;
      const drop = easeOutCubic(pMiddle);
      const spiralAngle = (1 - drop) * Math.PI * 1.65;
      const spiralR = (1 - drop) * 0.36;

      const selfSquash = settleSquash(middleLandT, 0.13);
      const headImpactSquash = settleSquash(headLandT, 0.06);
      const totalSquash = selfSquash + headImpactSquash;

      const baseScale = 0.18 + drop * 0.82;
      sm.middleGroup.scale.set(
        baseScale * (1 + totalSquash * 0.75),
        baseScale * (1 - totalSquash),
        baseScale * (1 + totalSquash * 0.75)
      );
      sm.middleGroup.position.set(
        Math.cos(spiralAngle) * spiralR,
        1.42 + Math.pow(1 - drop, 1.45) * 2.4 - totalSquash * 0.08,
        Math.sin(spiralAngle) * spiralR
      );
      sm.middleGroup.rotation.y = (1 - drop) * -1.2;

      if (pMiddle >= 0.96 && !sm.triggeredPuffs.middle) {
        sm.triggeredPuffs.middle = true;
        emitSnowPuff(sm, 1.08, 0.44, 1.45);
      }
    }

    // 4. Head Snowball (glides down gracefully with gentle arc)
    const pHead = segmentProgress(progress, TIMELINE.head);
    if (pHead > 0) {
      sm.headGroup.visible = true;
      const drop = easeOutCubic(pHead);
      const driftAngle = (1 - drop) * Math.PI * 1.3;
      const driftR = (1 - drop) * 0.28;

      const selfSquash = settleSquash(headLandT, 0.11);
      const hatImpactSquash = settleSquash(hatLandT, 0.055);
      const totalSquash = selfSquash + hatImpactSquash;

      const baseScale = 0.16 + drop * 0.84;
      sm.headGroup.scale.set(
        baseScale * (1 + totalSquash * 0.7),
        baseScale * (1 - totalSquash),
        baseScale * (1 + totalSquash * 0.7)
      );
      sm.headGroup.position.set(
        Math.sin(driftAngle) * driftR,
        2.04 + Math.pow(1 - drop, 1.5) * 2.1 - totalSquash * 0.05,
        Math.cos(driftAngle) * driftR - driftR
      );
      sm.headGroup.rotation.z = (1 - drop) * 0.26;

      if (pHead >= 0.96 && !sm.triggeredPuffs.head) {
        sm.triggeredPuffs.head = true;
        emitSnowPuff(sm, 1.78, 0.32, 1.2);
      }
    }

    // 5. Scarf wraps smoothly around neck & tail unfurls
    const pScarf = segmentProgress(progress, TIMELINE.scarf);
    if (pScarf > 0) {
      sm.scarfGroup.visible = true;
      const wrapE = easeOutCubic(pScarf);
      sm.scarfRing.scale.set(
        0.2 + wrapE * 0.8,
        0.2 + wrapE * 0.8,
        0.2 + wrapE * 0.8
      );
      sm.scarfGroup.rotation.y = (1 - wrapE) * Math.PI * 1.8;

      const tailP = clamp01((pScarf - 0.35) / 0.65);
      const tailE = easeOutBack(tailP, 1.3);
      sm.scarfTailPivot.scale.set(1, Math.max(0.01, tailE), 1);
      sm.scarfTailPivot.rotation.z =
        (1 - easeOutCubic(tailP)) * 0.65 +
        Math.sin(elapsed * 2.1 + sm.preset.phaseOffset) * 0.065;
    }

    // 6. Coal buttons pop in bottom-to-top
    const pButtons = segmentProgress(progress, TIMELINE.buttons);
    if (pButtons > 0) {
      sm.buttons.forEach((btn, idx) => {
        const bp = clamp01((pButtons - idx * 0.22) / 0.56);
        if (bp > 0) {
          btn.visible = true;
          const s = Math.max(0.001, easeOutBack(bp, 1.8));
          btn.scale.setScalar(s);
        }
      });
    }

    // 7. Face: eyes, rosy cheeks, pebble smile, and spinning carrot nose
    const pFace = segmentProgress(progress, TIMELINE.face);
    if (pFace > 0) {
      sm.eyes.forEach((eye, idx) => {
        const ep = clamp01((pFace - idx * 0.14) / 0.45);
        if (ep > 0) {
          eye.visible = true;
          eye.scale.setScalar(Math.max(0.001, easeOutBack(ep, 1.9)));
        }
      });

      const cheekP = clamp01((pFace - 0.22) / 0.42);
      if (cheekP > 0) {
        const cs = easeOutCubic(cheekP);
        sm.cheeks.forEach((c) => {
          c.visible = true;
          c.scale.set(1.25 * cs, 0.78 * cs, 0.55 * cs);
        });
      }

      sm.smilePebbles.forEach((pebble, idx) => {
        const sp = clamp01((pFace - (0.28 + idx * 0.06)) / 0.32);
        if (sp > 0) {
          pebble.visible = true;
          pebble.scale.setScalar(Math.max(0.001, easeOutBack(sp, 1.6)));
        }
      });

      const noseP = clamp01((pFace - 0.38) / 0.62);
      if (noseP > 0) {
        sm.noseGroup.visible = true;
        const ne = easeOutBack(noseP, 1.5);
        sm.noseGroup.scale.set(
          Math.max(0.001, ne),
          Math.max(0.001, ne),
          Math.max(0.001, ne)
        );
        sm.noseGroup.position.z = 0.2 + easeOutCubic(noseP) * 0.1;
        sm.noseGroup.rotation.z = (1 - easeOutCubic(noseP)) * Math.PI * 2;
      }
    }

    // 8. Twig arms extend out from shoulders with a friendly greeting flourish
    const pArms = segmentProgress(progress, TIMELINE.arms);
    if (pArms > 0) {
      const leftP = clamp01(pArms / 0.78);
      if (leftP > 0) {
        sm.leftArmPivot.visible = true;
        const le = easeOutBack(leftP, 1.35);
        sm.leftArmPivot.scale.setScalar(Math.max(0.001, le));
        sm.leftArmPivot.rotation.z = (1 - easeOutCubic(leftP)) * -0.75;
      }

      const rightP = clamp01((pArms - 0.18) / 0.82);
      if (rightP > 0) {
        sm.rightArmPivot.visible = true;
        const re = easeOutBack(rightP, 1.35);
        sm.rightArmPivot.scale.setScalar(Math.max(0.001, re));
        sm.rightArmPivot.rotation.z = (1 - easeOutCubic(rightP)) * 0.75;
      }
    }

    // 9. Hat floats down gracefully and tilts into place
    const pHat = segmentProgress(progress, TIMELINE.hat);
    if (pHat > 0) {
      sm.hatGroup.visible = true;
      const he = easeOutCubic(pHat);
      const hatSettle = settleSquash(hatLandT, 0.08);
      sm.hatGroup.position.set(
        Math.sin((1 - he) * Math.PI * 1.4) * (1 - he) * 0.26,
        0.27 + Math.pow(1 - he, 1.6) * 1.65 - hatSettle * 0.04,
        0
      );
      const baseTilt = sm.preset.hatStyle === 'santa' ? -0.06 : 0.05;
      sm.hatGroup.rotation.z = baseTilt + Math.sin((1 - he) * Math.PI * 2) * (1 - he) * 0.32;
      sm.hatGroup.rotation.y = (1 - he) * 1.1;
      const hs = 0.45 + he * 0.55;
      sm.hatGroup.scale.set(
        hs * (1 + hatSettle * 0.5),
        hs * (1 - hatSettle * 0.5),
        hs * (1 + hatSettle * 0.5)
      );

      if (pHat >= 0.96 && !sm.triggeredPuffs.hat) {
        sm.triggeredPuffs.hat = true;
        emitSnowPuff(sm, 2.38, 0.34, 1.55);
      }
    }

    // 10. Silky-smooth living idle & celebration animations once completed
    if (isComplete && sm.completedAtOnlineTime !== null) {
      const aliveTime = Math.max(0, onlineElapsed - sm.completedAtOnlineTime);
      const blend = easeInOutSine(clamp01(aliveTime / 1.4));
      const phase = sm.preset.phaseOffset;

      // One-time happy celebration hop right after the hat lands
      let hopY = 0;
      let hopSquash = 0;
      if (aliveTime > 0.15 && aliveTime < 1.15) {
        const ht = (aliveTime - 0.15) / 1.0;
        if (ht < 0.22) {
          // Anticipation crouch
          hopSquash = Math.sin((ht / 0.22) * Math.PI) * 0.09;
        } else if (ht < 0.72) {
          // Smooth parabolic jump
          const airT = (ht - 0.22) / 0.5;
          hopY = Math.sin(airT * Math.PI) * 0.24;
          hopSquash = -Math.sin(airT * Math.PI) * 0.06;
        } else {
          // Cushioned landing
          const landT = (ht - 0.72) / 0.28;
          hopSquash = Math.sin(landT * Math.PI) * 0.08;
        }
      }

      // Periodic playful mini-bounce every ~14s (staggered per snowman)
      const bounceCycle = (aliveTime + phase * 2.2) % 14;
      if (bounceCycle > 6.0 && bounceCycle < 6.75) {
        const bt = (bounceCycle - 6.0) / 0.75;
        hopY += Math.sin(bt * Math.PI) * 0.11 * blend;
        hopSquash += Math.sin(bt * Math.PI * 2) * 0.035 * blend;
      }

      // Cozy gentle breathing + rhythmic body sway
      const breath = Math.sin(elapsed * 1.9 + phase) * 0.018 * blend;
      const swayZ = Math.sin(elapsed * 1.15 + phase) * 0.042 * blend;
      const swayX = Math.cos(elapsed * 0.85 + phase) * 0.016 * blend;

      sm.bodyPivot.position.y = hopY;
      sm.bodyPivot.rotation.z = swayZ;
      sm.bodyPivot.rotation.x = swayX;
      sm.bodyPivot.scale.set(
        1 + hopSquash * 0.65 - breath * 0.5,
        1 - hopSquash + breath,
        1 + hopSquash * 0.65 - breath * 0.5
      );

      // Expressive head look-around & slight nod
      sm.headGroup.rotation.y =
        Math.sin(elapsed * 0.62 + phase * 1.3) * 0.24 * blend;
      sm.headGroup.rotation.x =
        Math.sin(elapsed * 1.25 + phase) * 0.055 * blend;
      sm.headGroup.rotation.z =
        Math.sin(elapsed * 0.95 + phase + 1.0) * 0.05 * blend;

      // Friendly wave gesture on right arm every ~7.5 seconds
      const waveCycle = (aliveTime + phase * 1.7) % 7.8;
      let rightWave = 0;
      if (waveCycle > 1.8 && waveCycle < 4.1) {
        const wt = (waveCycle - 1.8) / 2.3;
        const waveEnv = Math.sin(wt * Math.PI);
        rightWave =
          (0.38 + Math.sin(wt * Math.PI * 5) * 0.24) * waveEnv * blend;
      }

      sm.rightArmPivot.rotation.z =
        rightWave + Math.sin(elapsed * 1.5 + phase) * 0.04 * blend;
      sm.leftArmPivot.rotation.z =
        -Math.sin(elapsed * 1.4 + phase + 0.8) * 0.05 * blend;

      // Scarf tail gentle winter breeze flutter (seamless amplitude blend from assembly)
      sm.scarfTailPivot.rotation.z =
        Math.sin(elapsed * 2.1 + phase) * (0.065 + 0.02 * blend);
      sm.scarfTailPivot.rotation.x =
        Math.cos(elapsed * 1.8 + phase) * 0.05 * blend;
    }

    updatePuffParticles(sm, dt);
    return { progress, isBuilding, isComplete };
  }

  function updateSnowmanWindBlow(
    sm: BuiltSnowmanInstance,
    gustT: number,
    elapsed: number,
    dt: number,
    staggerOffset: number
  ): void {
    const localT = clamp01(
      (gustT - staggerOffset) / Math.max(0.25, 1 - staggerOffset)
    );
    const { lx: localWindX, lz: localWindZ } = worldToSnowmanLocalDir(
      sm.preset.rotY,
      activeWindDirX,
      activeWindDirZ
    );

    sm.frostRing.visible = false;
    sm.vortexPoints.visible = false;
    sm.vortexMat.opacity = 0;

    if (localT >= 0.14 && !sm.windPuffTriggered) {
      sm.windPuffTriggered = true;
      emitWindSnowBurst(sm, localWindX, localWindZ);
    }

    // Early lean & scarf/arm flail before body parts break free
    const leanP = clamp01(localT / 0.28);
    const leanEase = easeInOutSine(leanP);
    sm.bodyPivot.position.set(
      localWindX * leanEase * 0.16,
      0,
      localWindZ * leanEase * 0.16
    );
    sm.bodyPivot.rotation.set(
      localWindZ * leanEase * 0.22,
      0,
      -localWindX * leanEase * 0.26
    );
    sm.bodyPivot.scale.set(1, 1, 1);

    sm.scarfTailPivot.rotation.z =
      -localWindX * (0.45 + leanEase * 0.65) +
      Math.sin(elapsed * 22 + sm.preset.phaseOffset) * 0.28;
    sm.scarfTailPivot.rotation.x =
      localWindZ * 0.45 +
      Math.cos(elapsed * 19 + sm.preset.phaseOffset) * 0.2;
    sm.leftArmPivot.rotation.z =
      -0.4 - leanEase * 0.55 + Math.sin(elapsed * 18) * 0.18;
    sm.rightArmPivot.rotation.z =
      0.4 + leanEase * 0.55 + Math.cos(elapsed * 18) * 0.18;

    // 1. Hat lifts off and spins away first (0.06 .. 0.62)
    const hatT = clamp01((localT - 0.06) / 0.56);
    if (hatT >= 1) {
      sm.hatGroup.visible = false;
    } else if (hatT > 0) {
      const he = hatT * hatT;
      sm.hatGroup.position.set(
        localWindX * he * 5.2,
        0.27 + Math.sin(hatT * Math.PI * 0.72) * 2.1 + he * 1.4,
        localWindZ * he * 5.2
      );
      sm.hatGroup.rotation.set(hatT * 3.8, hatT * 6.5, hatT * 4.2);
      sm.hatGroup.scale.setScalar(Math.max(0.001, 1 - he * 0.92));
    }

    // 2. Head detaches, arcs downwind and disappears (0.18 .. 0.76)
    const headT = clamp01((localT - 0.18) / 0.58);
    if (headT >= 1) {
      sm.headGroup.visible = false;
    } else if (headT > 0) {
      const he = headT * headT;
      sm.headGroup.position.set(
        localWindX * he * 6.2,
        2.04 + Math.sin(headT * Math.PI * 0.8) * 1.15 + he * 0.75,
        localWindZ * he * 6.2
      );
      sm.headGroup.rotation.set(
        localWindZ * headT * 4.0,
        headT * 3.2,
        -localWindX * headT * 4.6
      );
      sm.headGroup.scale.setScalar(Math.max(0.001, 1 - Math.pow(headT, 1.35)));
    }

    // 3. Middle torso + scarf + twig arms sweep downwind (0.28 .. 0.86)
    const midT = clamp01((localT - 0.28) / 0.58);
    if (midT >= 1) {
      sm.middleGroup.visible = false;
    } else if (midT > 0) {
      const me = midT * midT;
      sm.middleGroup.position.set(
        localWindX * me * 6.6,
        1.42 + Math.sin(midT * Math.PI * 0.75) * 0.9 + me * 0.5,
        localWindZ * me * 6.6
      );
      sm.middleGroup.rotation.set(
        localWindZ * midT * 3.2,
        midT * 2.4,
        -localWindX * midT * 3.8
      );
      sm.middleGroup.scale.setScalar(Math.max(0.001, 1 - Math.pow(midT, 1.35)));
    }

    // 4. Bottom snowball rolls/lifts downwind (0.38 .. 0.94)
    const botT = clamp01((localT - 0.38) / 0.56);
    if (botT >= 1) {
      sm.bottomGroup.visible = false;
    } else if (botT > 0) {
      const be = botT * botT;
      sm.bottomGroup.position.set(
        localWindX * be * 5.8,
        0.56 + Math.sin(botT * Math.PI * 0.7) * 0.55 + be * 0.3,
        localWindZ * be * 5.8
      );
      sm.bottomGroup.rotation.set(
        localWindZ * botT * 2.8,
        botT * 1.9,
        -localWindX * botT * 3.2
      );
      sm.bottomGroup.scale.setScalar(Math.max(0.001, 1 - Math.pow(botT, 1.35)));
    }

    // 5. Base snow mound erodes away into the wind (0.45 .. 0.96)
    const moundT = clamp01((localT - 0.45) / 0.51);
    if (moundT >= 1) {
      sm.snowMound.visible = false;
    } else if (moundT > 0) {
      const ms = Math.max(0.001, 1 - easeOutCubic(moundT));
      sm.snowMound.position.set(
        localWindX * moundT * 1.1,
        -0.03,
        localWindZ * moundT * 1.1
      );
      sm.snowMound.scale.set(ms, 0.25 * ms, ms);
    }

    if (localT >= 0.98) {
      sm.snowMound.visible = false;
      sm.bottomGroup.visible = false;
      sm.middleGroup.visible = false;
      sm.headGroup.visible = false;
      sm.hatGroup.visible = false;
    }

    updatePuffParticles(
      sm,
      dt,
      localWindX,
      localWindZ,
      Math.sin(gustT * Math.PI)
    );
  }

  function update(elapsed: number, dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    if (isOnline && isTabVisible) {
      onlineElapsed += safeDt;
    }

    if (onlineElapsed >= rebuildStartTime) {
      for (let i = 0; i < snowmen.length; i++) {
        resetSnowman(snowmen[i]);
      }
      onlineElapsed = firstBuildStart;
      windGustActiveLastFrame = false;
      windGustState = {
        strength: 0,
        dirX: activeWindDirX,
        dirZ: activeWindDirZ,
      };
    }

    let builtCount = 0;
    let activeIdx = -1;
    let activeProg = 0;
    let activeLabel = '';
    let nextActiveTarget: ActiveSnowTarget | null = null;

    if (onlineElapsed < windStartTime) {
      windGustActiveLastFrame = false;
      windGustState = {
        strength: 0,
        dirX: activeWindDirX,
        dirZ: activeWindDirZ,
      };

      for (let i = 0; i < snowmen.length; i++) {
        const sm = snowmen[i];
        const res = updateSnowmanAssemblyAndIdle(sm, elapsed, safeDt);
        if (res.isComplete) {
          builtCount++;
        } else if (res.isBuilding && activeIdx === -1) {
          activeIdx = i;
          activeProg = res.progress;
          activeLabel = getStageLabel(activeProg);
          nextActiveTarget = {
            x: sm.preset.x,
            y: sm.groundY + sm.currentBuildLocalY * sm.preset.scale,
            z: sm.preset.z,
            strength: Math.sin(Math.min(1, res.progress * 3) * Math.PI * 0.5),
          };
        }
      }
    } else if (onlineElapsed < windEndTime) {
      if (!windGustActiveLastFrame) {
        windGustActiveLastFrame = true;
        rollNextWindDirection();
      }
      const gustT = clamp01(
        (onlineElapsed - windStartTime) /
          SNOWMAN_WIND_CYCLE.windBlowDurationSec
      );
      windGustState = {
        strength: Math.sin(gustT * Math.PI),
        dirX: activeWindDirX,
        dirZ: activeWindDirZ,
      };
      activeLabel = 'Gió đang thổi bay người tuyết...';

      for (let i = 0; i < snowmen.length; i++) {
        updateSnowmanWindBlow(
          snowmen[i],
          gustT,
          elapsed,
          safeDt,
          staggerOffsets[i] ?? 0
        );
      }
    } else {
      windGustActiveLastFrame = false;
      windGustState = {
        strength: 0,
        dirX: activeWindDirX,
        dirZ: activeWindDirZ,
      };
      for (let i = 0; i < snowmen.length; i++) {
        updatePuffParticles(snowmen[i], safeDt);
      }
    }

    activeTarget = nextActiveTarget;
    statusSnapshot = {
      builtCount,
      totalCount: snowmen.length,
      activeSnowmanIndex: activeIdx,
      activeProgress: activeProg,
      activeStageLabel: activeLabel,
      isOnline: isOnline && isTabVisible,
    };
  }

  function getActiveBuildTarget(): ActiveSnowTarget | null {
    return activeTarget;
  }

  function getWindGust(): WindGustState {
    return windGustState;
  }

  function getStatus(): SnowmanProgressStatus {
    return statusSnapshot;
  }

  function dispose(): void {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    document.removeEventListener('visibilitychange', handleVisibilityChange);

    snowmen.forEach((sm) => {
      scene.remove(sm.rootGroup);
      sm.vortexGeo.dispose();
      sm.vortexMat.dispose();
      sm.puffGeo.dispose();
      sm.puffMat.dispose();
      sm.frostRingMat.dispose();
      sm.rootGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else if (
            obj.material !== sharedSnowMat &&
            obj.material !== sharedCoalMat &&
            obj.material !== sharedEyeShineMat &&
            obj.material !== sharedCheekMat &&
            obj.material !== sharedCarrotMat &&
            obj.material !== sharedTwigMat
          ) {
            obj.material.dispose();
          }
        }
      });
    });

    sharedSnowMat.dispose();
    sharedCoalMat.dispose();
    sharedEyeShineMat.dispose();
    sharedCheekMat.dispose();
    sharedCarrotMat.dispose();
    sharedTwigMat.dispose();
    frostRingTexture.dispose();
  }

  return {
    update,
    getActiveBuildTarget,
    getWindGust,
    getStatus,
    dispose,
  };
}
