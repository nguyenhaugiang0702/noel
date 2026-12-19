import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COUPLE_ROOM_CONFIG, SCENE_CAMERA_CONFIG } from '../config/constants';
import {
  type SnowmanProgressStatus,
  createSnowmanBuilder,
} from './snowmanBuilder';
import { createChristmasBenches } from './parkBenchBuilder';

export interface ChristmasSceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  treeGroup: THREE.Group;
  updateEnvironment: (elapsed: number, dt: number) => void;
  startCinematicEntrance: () => void;
  triggerFireworks: () => void;
  getSnowmanStatus: () => SnowmanProgressStatus;
  dispose: () => void;
}

interface FairyLightItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  phase: number;
  baseColor: number;
}

function createRadialGlowTexture(
  innerColor: string,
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
    grad.addColorStop(0.35, innerColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createCandyStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#d92638';
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i + 16 + 128, 128);
      ctx.lineTo(i + 128, 128);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

function createTreeTopStar(): {
  group: THREE.Group;
  halo: THREE.Sprite;
  starMat: THREE.MeshStandardMaterial;
} {
  const shape = new THREE.Shape();
  const outerRadius = 0.68;
  const innerRadius = 0.29;
  const spikes = 5;

  for (let i = 0; i < spikes * 2; i++) {
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = -Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  extrudeGeo.center();

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffdf6b,
    emissive: 0xffb700,
    emissiveIntensity: 1.4,
    metalness: 0.5,
    roughness: 0.2,
  });

  const group = new THREE.Group();
  const starMesh = new THREE.Mesh(extrudeGeo, starMat);
  group.add(starMesh);

  const glowTex = createRadialGlowTexture(
    'rgba(255, 232, 130, 0.95)',
    'rgba(255, 180, 30, 0)'
  );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe07d,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(3.2, 3.2, 1);
  group.add(halo);

  const starLight = new THREE.PointLight(0xffcf56, 3.2, 12, 1.5);
  group.add(starLight);

  return { group, halo, starMat };
}

function createGiftBox(
  width: number,
  height: number,
  depth: number,
  boxColor: number,
  ribbonColor: number
): THREE.Group {
  const group = new THREE.Group();

  const boxGeo = new THREE.BoxGeometry(width, height, depth);
  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.45,
    metalness: 0.1,
  });
  const box = new THREE.Mesh(boxGeo, boxMat);
  box.position.y = height / 2;
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.25,
    metalness: 0.45,
    emissive: ribbonColor,
    emissiveIntensity: 0.12,
  });

  const rib1 = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.03, height + 0.03, width * 0.16),
    ribbonMat
  );
  rib1.position.y = height / 2;
  group.add(rib1);

  const rib2 = new THREE.Mesh(
    new THREE.BoxGeometry(depth * 0.16, height + 0.03, depth + 0.03),
    ribbonMat
  );
  rib2.position.y = height / 2;
  group.add(rib2);

  const loopGeo = new THREE.TorusGeometry(
    Math.min(width, depth) * 0.18,
    0.035,
    8,
    18
  );
  const loop1 = new THREE.Mesh(loopGeo, ribbonMat);
  loop1.position.set(-0.08, height + 0.07, 0);
  loop1.rotation.set(0.4, 0.3, 0.5);
  group.add(loop1);

  const loop2 = new THREE.Mesh(loopGeo, ribbonMat);
  loop2.position.set(0.08, height + 0.07, 0);
  loop2.rotation.set(0.4, -0.3, -0.5);
  group.add(loop2);

  return group;
}

function getGroundHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist <= 3.2) return 0;
  return (
    Math.sin(x * 0.35) * Math.cos(z * 0.35) * 0.25 +
    Math.max(0, dist - 14) * 0.04
  );
}

function createLampPost(): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x222833,
    metalness: 0.75,
    roughness: 0.35,
  });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 0.45, 12),
    ironMat
  );
  base.position.y = 0.225;
  base.castShadow = true;
  group.add(base);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.09, 3.3, 12),
    ironMat
  );
  pole.position.y = 2.05;
  pole.castShadow = true;
  group.add(pole);

  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.16, 0.46, 6),
    new THREE.MeshStandardMaterial({
      color: 0xffeba8,
      emissive: 0xffb347,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    })
  );
  lanternGlass.position.y = 3.9;
  group.add(lanternGlass);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 6), ironMat);
  roof.position.y = 4.24;
  group.add(roof);

  const lampLight = new THREE.PointLight(0xffb85c, 4.5, 14, 1.5);
  lampLight.position.y = 3.9;
  group.add(lampLight);

  return group;
}

function createCandyCane(stripeTex: THREE.CanvasTexture): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1.4, 0),
    new THREE.Vector3(0.12, 1.75, 0),
    new THREE.Vector3(0.38, 1.85, 0),
    new THREE.Vector3(0.56, 1.65, 0),
  ]);
  const geo = new THREE.TubeGeometry(curve, 24, 0.09, 12, false);
  const mat = new THREE.MeshStandardMaterial({
    map: stripeTex,
    roughness: 0.28,
    metalness: 0.1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function createMiniPine(scale = 1): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.15, 0.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x4b3121, roughness: 0.9 })
  );
  trunk.position.y = 0.3;
  group.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x164a35,
    roughness: 0.85,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xeef5ff,
    roughness: 0.75,
  });

  for (let i = 0; i < 3; i++) {
    const r = 0.85 - i * 0.22;
    const h = 1.05 - i * 0.15;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), leafMat);
    cone.position.y = 0.9 + i * 0.55;
    cone.castShadow = true;
    group.add(cone);

    const snowCone = new THREE.Mesh(
      new THREE.ConeGeometry(r * 0.68, h * 0.32, 10),
      snowCapMat
    );
    snowCone.position.y = cone.position.y + h * 0.36;
    group.add(snowCone);
  }

  group.scale.setScalar(scale);
  return group;
}

function isMobileViewport(width: number, height: number): boolean {
  const aspect = width / Math.max(1, height);
  const coarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const { mobileMaxWidthPx, mobileAspectThreshold, mobileCoarseAspectThreshold } =
    SCENE_CAMERA_CONFIG.viewport;
  return (
    width <= mobileMaxWidthPx ||
    aspect < mobileAspectThreshold ||
    (coarsePointer && aspect < mobileCoarseAspectThreshold)
  );
}

/**
 * Initializes the complete Three.js Christmas scene and returns animation/control handles.
 */
export function createChristmasScene(
  container: HTMLElement
): ChristmasSceneHandle {
  const initW = Math.max(1, container.clientWidth);
  const initH = Math.max(1, container.clientHeight);
  const mobileInit = isMobileViewport(initW, initH);
  const initPreset = mobileInit
    ? SCENE_CAMERA_CONFIG.mobile
    : SCENE_CAMERA_CONFIG.desktop;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x061024);
  const fog = new THREE.FogExp2(0x071228, initPreset.fogDensity);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(
    initPreset.fov,
    initW / initH,
    SCENE_CAMERA_CONFIG.near,
    SCENE_CAMERA_CONFIG.far
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(initW, initH);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = SCENE_CAMERA_CONFIG.dampingFactor;
  controls.minDistance = SCENE_CAMERA_CONFIG.minDistance;
  controls.maxDistance = initPreset.maxDistance;
  controls.maxPolarAngle = SCENE_CAMERA_CONFIG.maxPolarAngle;

  controls.target.set(
    initPreset.target.x,
    initPreset.target.y,
    initPreset.target.z
  );
  camera.position.set(
    initPreset.position.x,
    initPreset.position.y,
    initPreset.position.z
  );
  controls.update();

  const hemiLight = new THREE.HemisphereLight(0x7ca7ff, 0x1b2738, 0.72);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xc2dcff, 1.35);
  moonLight.position.set(-10, 18, 12);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 45;
  const d = 14;
  moonLight.shadow.camera.left = -d;
  moonLight.shadow.camera.right = d;
  moonLight.shadow.camera.top = d;
  moonLight.shadow.camera.bottom = -d;
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const warmFill = new THREE.PointLight(0xffaa55, 2.2, 18);
  warmFill.position.set(3.5, 3.2, 5.5);
  scene.add(warmFill);

  const starCount = 1200;
  const starGeo = new THREE.BufferGeometry();
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.48;
    const radius = 55 + Math.random() * 25;
    starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = radius * Math.cos(phi) + 4;
    starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starField = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0xeaf2ff,
      size: 0.28,
      transparent: true,
      opacity: 0.85,
    })
  );
  scene.add(starField);

  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xf7f2d8 })
  );
  moonMesh.position.set(-18, 19, -28);
  scene.add(moonMesh);

  const groundGeo = new THREE.CircleGeometry(42, 72);
  groundGeo.rotateX(-Math.PI / 2);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, getGroundHeight(x, z));
  }
  groundGeo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xdce8f7,
    roughness: 0.85,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  ground.updateMatrixWorld(true);

  const groundRaycaster = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const rayDown = new THREE.Vector3(0, -1, 0);

  function getSurfaceHeight(x: number, z: number): number {
    rayOrigin.set(x, 12, z);
    groundRaycaster.set(rayOrigin, rayDown);
    const hits = groundRaycaster.intersectObject(ground, false);
    return hits.length > 0 ? hits[0].point.y : getGroundHeight(x, z);
  }

  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  const standBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.35, 0.45, 24),
    new THREE.MeshStandardMaterial({
      color: 0x8f1d2c,
      roughness: 0.45,
      metalness: 0.3,
    })
  );
  standBase.position.y = 0.22;
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  treeGroup.add(standBase);

  const standTrim = new THREE.Mesh(
    new THREE.TorusGeometry(1.16, 0.06, 10, 32),
    new THREE.MeshStandardMaterial({
      color: 0xf5c85c,
      metalness: 0.75,
      roughness: 0.25,
    })
  );
  standTrim.rotation.x = Math.PI / 2;
  standTrim.position.y = 0.44;
  treeGroup.add(standTrim);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.48, 1.35, 16),
    new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.9 })
  );
  trunk.position.y = 0.85;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  const tierConfigs = [
    { y: 1.9, radius: 2.55, height: 2.05, color: 0x0f4d32 },
    { y: 2.85, radius: 2.18, height: 1.9, color: 0x125739 },
    { y: 3.72, radius: 1.82, height: 1.72, color: 0x166141 },
    { y: 4.5, radius: 1.44, height: 1.52, color: 0x1a6c49 },
    { y: 5.2, radius: 1.05, height: 1.32, color: 0x1f7752 },
    { y: 5.82, radius: 0.68, height: 1.08, color: 0x24825a },
  ];

  tierConfigs.forEach((cfg, idx) => {
    const coneGeo = new THREE.ConeGeometry(cfg.radius, cfg.height, 28, 4, false);
    const p = coneGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.15) {
        const angle = Math.atan2(vz, vx);
        const ripple = 1 + Math.sin(angle * 7 + idx) * 0.065;
        p.setX(i, vx * ripple);
        p.setZ(i, vz * ripple);
        p.setY(i, vy - Math.abs(Math.sin(angle * 7)) * 0.06);
      }
    }
    coneGeo.computeVertexNormals();

    const cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        roughness: 0.78,
        metalness: 0.05,
      })
    );
    cone.position.y = cfg.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    treeGroup.add(cone);

    const snowGeo = new THREE.ConeGeometry(
      cfg.radius * 0.62,
      cfg.height * 0.25,
      20
    );
    const snowCap = new THREE.Mesh(
      snowGeo,
      new THREE.MeshStandardMaterial({
        color: 0xebf3ff,
        roughness: 0.8,
        transparent: true,
        opacity: 0.72,
      })
    );
    snowCap.position.y = cfg.y + cfg.height * 0.36;
    treeGroup.add(snowCap);
  });

  const treeStar = createTreeTopStar();
  treeStar.group.position.set(0, 6.62, 0);
  treeGroup.add(treeStar.group);

  const fairyLights: FairyLightItem[] = [];
  const lightPalette = [0xffd166, 0xff4d6d, 0x4cc9f0, 0x80ed99, 0xffe599];
  const lightCount = 72;
  const bulbGeo = new THREE.SphereGeometry(0.062, 10, 10);

  for (let i = 0; i < lightCount; i++) {
    const t = i / (lightCount - 1);
    const y = 1.2 + t * 4.85;
    const radiusAtY = 2.45 * (1 - t * 0.84) + 0.08;
    const angle = t * Math.PI * 10.5;

    const color = lightPalette[i % lightPalette.length];
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(
      Math.cos(angle) * radiusAtY,
      y,
      Math.sin(angle) * radiusAtY
    );
    treeGroup.add(bulb);
    fairyLights.push({ mesh: bulb, mat, phase: i * 0.65, baseColor: color });
  }

  const baubleColors = [0xd92638, 0xf5c85c, 0x2ec4b6, 0x3a86ff, 0xff6b9d];
  const baubleGeo = new THREE.SphereGeometry(0.145, 16, 16);
  for (let i = 0; i < 34; i++) {
    const t = 0.08 + (i / 34) * 0.78;
    const y = 1.2 + t * 4.8;
    const radiusAtY = 2.4 * (1 - t * 0.82) + 0.04;
    const angle = i * 2.39996;

    const bauble = new THREE.Mesh(
      baubleGeo,
      new THREE.MeshStandardMaterial({
        color: baubleColors[i % baubleColors.length],
        metalness: 0.78,
        roughness: 0.18,
      })
    );
    bauble.position.set(
      Math.cos(angle) * radiusAtY,
      y,
      Math.sin(angle) * radiusAtY
    );
    bauble.castShadow = true;
    treeGroup.add(bauble);
  }

  const gifts = [
    { x: -1.45, z: 1.25, w: 0.75, h: 0.56, d: 0.75, c: 0xc92a3e, r: 0xf7cf5c, rot: 0.3 },
    { x: -0.78, z: 1.72, w: 0.55, h: 0.42, d: 0.55, c: 0x1d6f42, r: 0xffe07d, rot: -0.25 },
    { x: 1.35, z: 1.38, w: 0.82, h: 0.64, d: 0.7, c: 0x22579b, r: 0xf0f4ff, rot: -0.4 },
    { x: 1.75, z: 0.55, w: 0.52, h: 0.52, d: 0.52, c: 0xd9822b, r: 0xb81d33, rot: 0.5 },
    { x: 0.25, z: -1.65, w: 0.72, h: 0.55, d: 0.72, c: 0x7b2cbf, r: 0xffd166, rot: 0.2 },
    { x: -1.55, z: -0.95, w: 0.65, h: 0.48, d: 0.65, c: 0xe63946, r: 0xffffff, rot: -0.6 },
  ];
  gifts.forEach((g) => {
    const gift = createGiftBox(g.w, g.h, g.d, g.c, g.r);
    gift.position.set(g.x, 0, g.z);
    gift.rotation.y = g.rot;
    treeGroup.add(gift);
  });

  const lampLeft = createLampPost();
  lampLeft.position.set(-4.8, 0, -2.5);
  scene.add(lampLeft);

  const lampRight = createLampPost();
  lampRight.position.set(4.8, 0, -1.8);
  scene.add(lampRight);

  const stripeTex = createCandyStripeTexture();
  const cane1 = createCandyCane(stripeTex);
  cane1.position.set(3.4, 0, 2.7);
  cane1.rotation.y = -0.5;
  scene.add(cane1);

  const cane2 = createCandyCane(stripeTex);
  cane2.position.set(-3.1, 0, 3.4);
  cane2.rotation.y = 0.8;
  cane2.scale.setScalar(0.85);
  scene.add(cane2);

  const miniPines = [
    { x: -8.5, z: -6.5, s: 1.5 },
    { x: -5.5, z: -9.5, s: 1.9 },
    { x: 0.5, z: -11.0, s: 2.1 },
    { x: 6.2, z: -9.0, s: 1.7 },
    { x: 9.2, z: -5.5, s: 1.45 },
    { x: -10.5, z: 1.5, s: 1.3 },
    { x: 10.2, z: 2.2, s: 1.35 },
  ];
  miniPines.forEach((mp) => {
    const pine = createMiniPine(mp.s);
    pine.position.set(mp.x, 0, mp.z);
    scene.add(pine);
  });

  const snowCount = 1400;
  const snowGeo = new THREE.BufferGeometry();
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 32;
    snowPositions[i * 3 + 1] = Math.random() * 18;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 32;
    snowSpeeds[i] = 0.6 + Math.random() * 1.1;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));

  const snowTex = createRadialGlowTexture(
    'rgba(255, 255, 255, 1)',
    'rgba(255, 255, 255, 0)',
    64
  );
  const snowSystem = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      map: snowTex,
      size: 0.22,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(snowSystem);

  const snowmanBuilder = createSnowmanBuilder(scene, getGroundHeight, snowTex);
  const parkBenches = createChristmasBenches(scene, getSurfaceHeight);

  function updateEnvironment(elapsed: number, dt: number): void {
    for (let i = 0; i < fairyLights.length; i++) {
      const fl = fairyLights[i];
      const pulse = 0.8 + 0.75 * Math.sin(elapsed * 3.1 + fl.phase);
      fl.mat.emissiveIntensity = pulse;
    }

    treeStar.group.rotation.y = Math.sin(elapsed * 0.9) * 0.28;
    const starScale = 3.1 + Math.sin(elapsed * 2.4) * 0.35;
    treeStar.halo.scale.set(starScale, starScale, 1);

    parkBenches.update(elapsed);
    snowmanBuilder.update(elapsed, dt);
    const snowTarget = snowmanBuilder.getActiveBuildTarget();
    const windGust = snowmanBuilder.getWindGust();

    const pos = snowGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < snowCount; i++) {
      const idx = i * 3;
      const isStreamFlake = snowTarget !== null && i % 6 === 0;

      if (isStreamFlake && snowTarget) {
        const dx = snowTarget.x - pos[idx];
        const dz = snowTarget.z - pos[idx + 2];
        const horizDist = Math.hypot(dx, dz);

        if (horizDist < 15 && pos[idx + 1] > snowTarget.y - 0.15) {
          const invDist = 1 / Math.max(0.25, horizDist);
          const pull = (1.35 + (1 - Math.min(1, horizDist / 15)) * 2.1) * snowTarget.strength;
          const swirl = 1.45 * snowTarget.strength;
          pos[idx] += (dx * invDist * pull - dz * invDist * swirl) * dt;
          pos[idx + 2] += (dz * invDist * pull + dx * invDist * swirl) * dt;
          pos[idx + 1] -= (snowSpeeds[i] * 1.35 + 0.55) * dt;

          if (horizDist < 0.42 && pos[idx + 1] <= snowTarget.y + 0.6) {
            const angle = Math.random() * Math.PI * 2;
            const spawnR = 2.0 + Math.random() * 8.5;
            pos[idx] = snowTarget.x + Math.cos(angle) * spawnR;
            pos[idx + 1] = 13.5 + Math.random() * 5.0;
            pos[idx + 2] = snowTarget.z + Math.sin(angle) * spawnR;
            continue;
          }
        } else {
          pos[idx + 1] -= snowSpeeds[i] * dt;
          pos[idx] += Math.sin(elapsed * 0.7 + i) * 0.18 * dt;
        }
      } else {
        pos[idx + 1] -= snowSpeeds[i] * dt;
        pos[idx] += Math.sin(elapsed * 0.7 + i) * 0.18 * dt;
      }

      if (windGust.strength > 0.01) {
        pos[idx] += windGust.dirX * windGust.strength * 9.5 * dt;
        pos[idx + 2] += windGust.dirZ * windGust.strength * 9.5 * dt;
        pos[idx] += Math.sin(elapsed * 5.2 + i) * windGust.strength * 1.4 * dt;

        if (pos[idx] > 16) pos[idx] -= 32;
        else if (pos[idx] < -16) pos[idx] += 32;
        if (pos[idx + 2] > 16) pos[idx + 2] -= 32;
        else if (pos[idx + 2] < -16) pos[idx + 2] += 32;
      }

      if (pos[idx + 1] < 0) {
        pos[idx + 1] = 17.5;
        pos[idx] = (Math.random() - 0.5) * 32;
        pos[idx + 2] = (Math.random() - 0.5) * 32;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;

    // Cinematic camera sweep animation (yields immediately if user interacts)
    if (cinematicState.active) {
      cinematicState.elapsed += dt;
      const t = Math.min(1, cinematicState.elapsed / cinematicState.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const angle = THREE.MathUtils.lerp(cinematicState.startAngle, 0, eased);
      const radius = THREE.MathUtils.lerp(
        cinematicState.startRadius,
        cinematicState.endRadius,
        eased
      );
      const camY = THREE.MathUtils.lerp(
        cinematicState.startY,
        cinematicState.endY,
        eased
      );
      camera.position.set(
        cinematicState.targetX + Math.sin(angle) * radius,
        camY,
        cinematicState.targetZ + Math.cos(angle) * radius
      );
      controls.target.set(
        cinematicState.targetX,
        cinematicState.targetY,
        cinematicState.targetZ
      );
      if (t >= 1) {
        cinematicState.active = false;
      }
    }

    // Update 3D Christmas fireworks bursts
    updateFireworks(dt, elapsed);
  }

  // --- Cinematic Entrance State ---
  const cinematicState = {
    active: false,
    elapsed: 0,
    duration: COUPLE_ROOM_CONFIG.cinematicEntranceDurationSec,
    startAngle: 0.95,
    startRadius: 18,
    endRadius: 12,
    startY: 7.4,
    endY: 4.1,
    targetX: 0,
    targetY: 3.2,
    targetZ: 0,
  };

  function cancelCinematic(): void {
    cinematicState.active = false;
  }
  controls.addEventListener('start', cancelCinematic);

  function startCinematicEntrance(): void {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const preset = isMobileViewport(w, h)
      ? SCENE_CAMERA_CONFIG.mobile
      : SCENE_CAMERA_CONFIG.desktop;
    const endRadius = Math.hypot(
      preset.position.x - preset.target.x,
      preset.position.z - preset.target.z
    );
    cinematicState.active = true;
    cinematicState.elapsed = 0;
    cinematicState.duration = COUPLE_ROOM_CONFIG.cinematicEntranceDurationSec;
    cinematicState.startAngle = 0.88;
    cinematicState.startRadius = Math.min(preset.maxDistance, endRadius + 4.5);
    cinematicState.endRadius = endRadius;
    cinematicState.startY = preset.position.y + 3.0;
    cinematicState.endY = preset.position.y;
    cinematicState.targetX = preset.target.x;
    cinematicState.targetY = preset.target.y;
    cinematicState.targetZ = preset.target.z;
  }

  // --- 3D Christmas Fireworks Spectacle ---
  interface FireworkParticle {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    r: number;
    g: number;
    b: number;
    age: number;
    life: number;
  }

  interface QueuedFirework {
    delay: number;
    x: number;
    y: number;
    z: number;
    colorHex: number;
    secondaryHex: number;
  }

  const MAX_FW_PARTICLES = 680;
  const fwParticles: FireworkParticle[] = [];
  const fwQueue: QueuedFirework[] = [];
  const fwPositions = new Float32Array(MAX_FW_PARTICLES * 3);
  const fwColors = new Float32Array(MAX_FW_PARTICLES * 3);
  const fwGeo = new THREE.BufferGeometry();
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPositions, 3));
  fwGeo.setAttribute('color', new THREE.BufferAttribute(fwColors, 3));
  fwGeo.setDrawRange(0, 0);

  const fwGlowTex = createRadialGlowTexture(
    'rgba(255, 255, 255, 1)',
    'rgba(255, 255, 255, 0)',
    64
  );
  const fwMat = new THREE.PointsMaterial({
    size: 0.44,
    map: fwGlowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fwPoints = new THREE.Points(fwGeo, fwMat);
  fwPoints.frustumCulled = false;
  scene.add(fwPoints);

  const fwFlashLight = new THREE.PointLight(0xffd166, 0, 28, 1.4);
  fwFlashLight.position.set(0, 10.5, -2);
  scene.add(fwFlashLight);

  function spawnFireworkBurst(
    cx: number,
    cy: number,
    cz: number,
    primaryHex: number,
    secondaryHex: number
  ): void {
    const c1 = new THREE.Color(primaryHex);
    const c2 = new THREE.Color(secondaryHex);
    const cWhite = new THREE.Color(0xfff9e6);
    const count = 92;

    for (let i = 0; i < count; i++) {
      if (fwParticles.length >= MAX_FW_PARTICLES) {
        fwParticles.shift();
      }
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.6 + Math.random() * 4.4;
      const pick = i % 5 === 0 ? cWhite : i % 2 === 0 ? c1 : c2;

      fwParticles.push({
        x: cx,
        y: cy,
        z: cz,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed + 0.85,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        r: pick.r,
        g: pick.g,
        b: pick.b,
        age: 0,
        life: 1.55 + Math.random() * 0.95,
      });
    }

    fwFlashLight.color.setHex(primaryHex);
    fwFlashLight.position.set(cx, cy, cz);
    fwFlashLight.intensity = 6.5;
  }

  function triggerFireworks(): void {
    const palette: Array<[number, number]> = [
      [0xffd166, 0xff9f1c], // Warm gold
      [0xff6b9d, 0xffc2d4], // Romantic rose
      [0x72efdd, 0x4cc9f0], // Winter ice
      [0xff4d5a, 0xffd166], // Christmas ruby & gold
      [0xd0a2ff, 0xff85ad], // Dreamy lavender & rose
      [0xffdf6b, 0xfff5d6], // Champagne starburst
      [0xff5c8a, 0xffe082], // Finale crimson-gold
    ];
    const spots: Array<[number, number, number]> = [
      [-4.2, 9.8, -3.5],
      [4.5, 10.6, -3.0],
      [0.0, 12.2, -4.5],
      [-5.6, 8.6, 1.5],
      [5.4, 9.2, 1.8],
      [-2.2, 11.4, -2.2],
      [2.4, 11.8, -2.5],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [x, y, z] = spots[i];
      const [c1, c2] = palette[i % palette.length];
      fwQueue.push({
        delay: i * 0.52,
        x,
        y,
        z,
        colorHex: c1,
        secondaryHex: c2,
      });
    }
  }

  function updateFireworks(dt: number, elapsed: number): void {
    for (let i = fwQueue.length - 1; i >= 0; i--) {
      fwQueue[i].delay -= dt;
      if (fwQueue[i].delay <= 0) {
        const item = fwQueue.splice(i, 1)[0];
        spawnFireworkBurst(
          item.x,
          item.y,
          item.z,
          item.colorHex,
          item.secondaryHex
        );
      }
    }

    if (fwFlashLight.intensity > 0.01) {
      fwFlashLight.intensity *= Math.exp(-4.5 * dt);
    } else {
      fwFlashLight.intensity = 0;
    }

    let activeCount = 0;
    const drag = Math.exp(-1.55 * dt);

    for (let i = fwParticles.length - 1; i >= 0; i--) {
      const p = fwParticles[i];
      p.age += dt;
      if (p.age >= p.life) {
        fwParticles.splice(i, 1);
        continue;
      }

      p.vx *= drag;
      p.vy = p.vy * drag - 2.65 * dt;
      p.vz *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.life;
      const fade = Math.pow(1 - t, 1.5);
      const twinkle = 0.72 + Math.sin(elapsed * 22 + i * 1.9) * 0.28;
      const lum = fade * twinkle;

      const i3 = activeCount * 3;
      fwPositions[i3] = p.x;
      fwPositions[i3 + 1] = p.y;
      fwPositions[i3 + 2] = p.z;
      fwColors[i3] = p.r * lum;
      fwColors[i3 + 1] = p.g * lum;
      fwColors[i3 + 2] = p.b * lum;
      activeCount++;
    }

    fwGeo.setDrawRange(0, activeCount);
    if (activeCount > 0 || fwParticles.length === 0) {
      fwGeo.attributes.position.needsUpdate = true;
      fwGeo.attributes.color.needsUpdate = true;
    }
  }

  let wasMobile = mobileInit;

  function handleResize(): void {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;

    const nowMobile = isMobileViewport(w, h);
    const preset = nowMobile
      ? SCENE_CAMERA_CONFIG.mobile
      : SCENE_CAMERA_CONFIG.desktop;
    camera.aspect = w / h;
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
    controls.maxDistance = preset.maxDistance;
    fog.density = preset.fogDensity;

    if (nowMobile !== wasMobile) {
      wasMobile = nowMobile;
      controls.target.set(preset.target.x, preset.target.y, preset.target.z);
      camera.position.set(
        preset.position.x,
        preset.position.y,
        preset.position.z
      );
      controls.update();
    }

    renderer.setSize(w, h);
  }

  window.addEventListener('resize', handleResize);

  return {
    scene,
    camera,
    renderer,
    controls,
    treeGroup,
    updateEnvironment,
    startCinematicEntrance,
    triggerFireworks,
    getSnowmanStatus: snowmanBuilder.getStatus,
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', cancelCinematic);
      fwGeo.dispose();
      fwMat.dispose();
      fwGlowTex.dispose();
      parkBenches.dispose();
      snowmanBuilder.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}

