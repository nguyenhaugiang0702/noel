import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Creates a soft radial glow texture on an offscreen canvas for stars, halos, and snow.
 */
function createRadialGlowTexture(innerColor, outerColor, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a procedurally striped texture for candy canes and gift ribbons.
 */
function createCandyStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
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
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

/**
 * Builds the 5-pointed 3D star mesh placed on top of the Christmas tree.
 */
function createTreeTopStar() {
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

  const glowTex = createRadialGlowTexture('rgba(255, 232, 130, 0.95)', 'rgba(255, 180, 30, 0)');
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

/**
 * Builds a decorative wrapped gift box with crossing ribbons and top bow.
 */
function createGiftBox(width, height, depth, boxColor, ribbonColor) {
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

  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, height + 0.03, width * 0.16), ribbonMat);
  rib1.position.y = height / 2;
  group.add(rib1);

  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(depth * 0.16, height + 0.03, depth + 0.03), ribbonMat);
  rib2.position.y = height / 2;
  group.add(rib2);

  // Bow loops on top
  const loopGeo = new THREE.TorusGeometry(Math.min(width, depth) * 0.18, 0.035, 8, 18);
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

/**
 * Builds a cheerful snowman with scarf, top hat, carrot nose, and twig arms.
 */
function createSnowman() {
  const group = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.78,
    metalness: 0.04,
  });

  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.65, 24, 20), snowMat);
  bottom.position.y = 0.55;
  bottom.castShadow = true;
  bottom.receiveShadow = true;
  group.add(bottom);

  const middle = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 20), snowMat);
  middle.position.y = 1.42;
  middle.castShadow = true;
  group.add(middle);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 20), snowMat);
  head.position.y = 2.04;
  head.castShadow = true;
  group.add(head);

  // Scarf
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd92638, roughness: 0.7 });
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.07, 10, 24), scarfMat);
  scarfRing.position.y = 1.78;
  scarfRing.rotation.x = Math.PI / 2;
  group.add(scarfRing);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.06), scarfMat);
  scarfTail.position.set(0.22, 1.56, 0.24);
  scarfTail.rotation.set(0.2, 0, -0.25);
  group.add(scarfTail);

  // Carrot nose
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xff7b24, roughness: 0.55 });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 12), carrotMat);
  nose.position.set(0, 2.03, 0.42);
  nose.rotation.x = Math.PI / 2;
  group.add(nose);

  // Coal eyes & buttons
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1b1e28, roughness: 0.6 });
  for (const xOff of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), coalMat);
    eye.position.set(xOff, 2.13, 0.28);
    group.add(eye);
  }
  for (const yOff of [1.28, 1.46, 1.62]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), coalMat);
    btn.position.set(0, yOff, 0.43);
    group.add(btn);
  }

  // Top hat
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x1e2230, roughness: 0.5 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 20), hatMat);
  brim.position.y = 2.31;
  group.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.36, 20), hatMat);
  crown.position.y = 2.51;
  group.add(crown);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.06, 20), scarfMat);
  hatBand.position.y = 2.36;
  group.add(hatBand);

  // Twig arms
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.72, 8), twigMat);
    arm.position.set(side * 0.62, 1.54, 0);
    arm.rotation.z = side * -0.92;
    group.add(arm);
  }

  return group;
}

/**
 * Builds a warm glowing vintage street lamp post.
 */
function createLampPost() {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x222833,
    metalness: 0.75,
    roughness: 0.35,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.45, 12), ironMat);
  base.position.y = 0.225;
  base.castShadow = true;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.3, 12), ironMat);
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

/**
 * Builds a giant decorative candy cane pillar.
 */
function createCandyCane(stripeTex) {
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

/**
 * Builds a small background snow-dusted pine tree.
 */
function createMiniPine(scale = 1) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.15, 0.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x4b3121, roughness: 0.9 })
  );
  trunk.position.y = 0.3;
  group.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x164a35, roughness: 0.85 });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xeef5ff, roughness: 0.75 });

  for (let i = 0; i < 3; i++) {
    const r = 0.85 - i * 0.22;
    const h = 1.05 - i * 0.15;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), leafMat);
    cone.position.y = 0.9 + i * 0.55;
    cone.castShadow = true;
    group.add(cone);

    const snowCone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.68, h * 0.32, 10), snowCapMat);
    snowCone.position.y = cone.position.y + h * 0.36;
    group.add(snowCone);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Initializes the complete Three.js Christmas scene and returns animation/control handles.
 */
export function createChristmasScene(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x061024);
  scene.fog = new THREE.FogExp2(0x071228, 0.028);

  const camera = new THREE.PerspectiveCamera(
    48,
    container.clientWidth / container.clientHeight,
    0.1,
    160
  );
  camera.position.set(0, 4.1, 11.8);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(0, 3.2, 0);
  controls.minDistance = 5.5;
  controls.maxDistance = 22;
  controls.maxPolarAngle = Math.PI * 0.49;

  // Atmospheric lighting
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

  // Starfield sky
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

  // Glowing Moon
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xf7f2d8 })
  );
  moonMesh.position.set(-18, 19, -28);
  scene.add(moonMesh);

  // Undulating snowy ground
  const groundGeo = new THREE.CircleGeometry(42, 72);
  groundGeo.rotateX(-Math.PI / 2);
  const posAttr = groundGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const dist = Math.hypot(x, z);
    if (dist > 3.2) {
      const wave = Math.sin(x * 0.35) * Math.cos(z * 0.35) * 0.25 + Math.max(0, dist - 14) * 0.04;
      posAttr.setY(i, wave);
    }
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

  // =============================================
  // MAIN CHRISTMAS TREE GROUP (Rotates on wave!)
  // =============================================
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // Tree Stand & Trunk
  const standBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.35, 0.45, 24),
    new THREE.MeshStandardMaterial({ color: 0x8f1d2c, roughness: 0.45, metalness: 0.3 })
  );
  standBase.position.y = 0.22;
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  treeGroup.add(standBase);

  const standTrim = new THREE.Mesh(
    new THREE.TorusGeometry(1.16, 0.06, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xf5c85c, metalness: 0.75, roughness: 0.25 })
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

  // Multi-tiered pine foliage with subtle vertex jitter & snow tips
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

    // Subtle frosted snow collar on upper edge of each tier
    const snowGeo = new THREE.ConeGeometry(cfg.radius * 0.62, cfg.height * 0.25, 20);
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

  // Glowing 3D Star at the crown
  const treeStar = createTreeTopStar();
  treeStar.group.position.set(0, 6.62, 0);
  treeGroup.add(treeStar.group);

  // Spiral Fairy Lights & Metallic Ornaments on the tree
  const fairyLights = [];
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
    bulb.position.set(Math.cos(angle) * radiusAtY, y, Math.sin(angle) * radiusAtY);
    treeGroup.add(bulb);
    fairyLights.push({ mesh: bulb, mat, phase: i * 0.65, baseColor: color });
  }

  // Shiny Ornaments (baubles)
  const baubleColors = [0xd92638, 0xf5c85c, 0x2ec4b6, 0x3a86ff, 0xff6b9d];
  const baubleGeo = new THREE.SphereGeometry(0.145, 16, 16);
  for (let i = 0; i < 34; i++) {
    const t = 0.08 + (i / 34) * 0.78;
    const y = 1.2 + t * 4.8;
    const radiusAtY = 2.4 * (1 - t * 0.82) + 0.04;
    const angle = i * 2.39996; // Golden angle spread

    const bauble = new THREE.Mesh(
      baubleGeo,
      new THREE.MeshStandardMaterial({
        color: baubleColors[i % baubleColors.length],
        metalness: 0.78,
        roughness: 0.18,
      })
    );
    bauble.position.set(Math.cos(angle) * radiusAtY, y, Math.sin(angle) * radiusAtY);
    bauble.castShadow = true;
    treeGroup.add(bauble);
  }

  // Gift boxes placed around the base of the tree (part of treeGroup or scene)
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

  // =============================================
  // SURROUNDING CHRISTMAS DECORATIONS
  // =============================================
  const snowman = createSnowman();
  snowman.position.set(-4.3, 0, 2.3);
  snowman.rotation.y = 0.58;
  scene.add(snowman);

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

  // Background snow-dusted mini pine ring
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

  // =============================================
  // FALLING SNOW PARTICLES
  // =============================================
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

  const snowTex = createRadialGlowTexture('rgba(255, 255, 255, 1)', 'rgba(255, 255, 255, 0)', 64);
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

  function updateEnvironment(elapsed, dt) {
    // Twinkle fairy lights
    for (let i = 0; i < fairyLights.length; i++) {
      const fl = fairyLights[i];
      const pulse = 0.8 + 0.75 * Math.sin(elapsed * 3.1 + fl.phase);
      fl.mat.emissiveIntensity = pulse;
    }

    // Star gentle rotation & glow breathe
    treeStar.group.rotation.y = Math.sin(elapsed * 0.9) * 0.28;
    const starScale = 3.1 + Math.sin(elapsed * 2.4) * 0.35;
    treeStar.halo.scale.set(starScale, starScale, 1);

    // Snowman cheerful gentle sway
    snowman.rotation.z = Math.sin(elapsed * 1.2) * 0.025;

    // Snowfall drift
    const pos = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i++) {
      const idx = i * 3;
      pos[idx + 1] -= snowSpeeds[i] * dt;
      pos[idx] += Math.sin(elapsed * 0.7 + i) * 0.18 * dt;
      if (pos[idx + 1] < 0) {
        pos[idx + 1] = 17.5;
        pos[idx] = (Math.random() - 0.5) * 32;
        pos[idx + 2] = (Math.random() - 0.5) * 32;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;
  }

  function handleResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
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
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    },
  };
}

