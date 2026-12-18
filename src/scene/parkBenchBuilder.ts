import * as THREE from 'three';

export interface ParkBenchHandle {
  update: (elapsed: number) => void;
  dispose: () => void;
}

interface BenchPreset {
  x: number;
  z: number;
  rotY: number;
  cushionSide: -1 | 1;
  phaseOffset: number;
}

interface GarlandBulb {
  mat: THREE.MeshStandardMaterial;
  phase: number;
}

const BENCH_PRESETS: readonly BenchPreset[] = [
  {
    x: -6.55,
    z: -1.45,
    rotY: 0.82,
    cushionSide: 1,
    phaseOffset: 0,
  },
  {
    x: 6.15,
    z: -0.95,
    rotY: -0.88,
    cushionSide: -1,
    phaseOffset: 2.3,
  },
];

const BULB_COLORS = [0xffd166, 0xffe599, 0xff6b8b] as const;

/**
 * Builds two detailed snowy wrought-iron and cedar Christmas park benches
 * flanking the plaza lamp posts with twinkling garland lights and cushions.
 */
export function createChristmasBenches(
  scene: THREE.Scene,
  getGroundHeight: (x: number, z: number) => number
): ParkBenchHandle {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const benchGroups: THREE.Group[] = [];
  const bulbs: GarlandBulb[] = [];

  function trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    geometries.push(geo);
    return geo;
  }

  function trackMat<T extends THREE.Material>(mat: T): T {
    materials.push(mat);
    return mat;
  }

  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b472a,
      roughness: 0.72,
      metalness: 0.06,
    })
  );

  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x202632,
      metalness: 0.78,
      roughness: 0.32,
    })
  );

  const snowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeef5ff,
      roughness: 0.82,
    })
  );

  const cushionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb81d33,
      roughness: 0.85,
    })
  );

  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5c85c,
      metalness: 0.55,
      roughness: 0.3,
    })
  );

  const pineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16553a,
      roughness: 0.85,
    })
  );

  // Shared geometries
  const seatSlatGeo = trackGeo(new THREE.BoxGeometry(1.72, 0.055, 0.115));
  const backSlatGeo = trackGeo(new THREE.BoxGeometry(1.72, 0.09, 0.045));
  const legGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.57, 0.065));
  const underBarGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.055, 0.54));
  const stretcherGeo = trackGeo(new THREE.BoxGeometry(1.66, 0.045, 0.045));
  const backStrutGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.62, 0.055));
  const cushionGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.09, 0.4));
  const cushionFoldGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.04, 0.42));
  const trimStripGeo = trackGeo(new THREE.BoxGeometry(0.49, 0.02, 0.07));
  const snowUnitSphereGeo = trackGeo(new THREE.SphereGeometry(0.5, 12, 10));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 10));

  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.47, 0.25),
    new THREE.Vector3(0, 0.64, 0.28),
    new THREE.Vector3(0, 0.68, 0.08),
    new THREE.Vector3(0, 0.66, -0.18),
    new THREE.Vector3(0, 0.72, -0.25),
  ]);
  const armGeo = trackGeo(new THREE.TubeGeometry(armCurve, 18, 0.028, 8, false));

  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.82, 0.99, -0.29),
    new THREE.Vector3(-0.54, 0.92, -0.26),
    new THREE.Vector3(-0.27, 0.99, -0.29),
    new THREE.Vector3(0, 0.92, -0.26),
    new THREE.Vector3(0.27, 0.99, -0.29),
    new THREE.Vector3(0.54, 0.92, -0.26),
    new THREE.Vector3(0.82, 0.99, -0.29),
  ]);
  const garlandGeo = trackGeo(
    new THREE.TubeGeometry(garlandCurve, 28, 0.038, 8, false)
  );

  function addSnowCap(
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0
  ): void {
    const cap = new THREE.Mesh(snowUnitSphereGeo, snowMat);
    cap.position.set(x, y, z);
    cap.scale.set(sx, sy, sz);
    cap.rotation.x = rx;
    cap.receiveShadow = true;
    parent.add(cap);
  }

  for (const preset of BENCH_PRESETS) {
    const group = new THREE.Group();

    // Seat slats (slightly contoured forward/upward)
    const seatZPositions = [0.2, 0.07, -0.06, -0.19];
    const seatYOffsets = [0.465, 0.455, 0.452, 0.46];
    const seatTilts = [0.05, 0.02, -0.02, -0.06];

    for (let i = 0; i < seatZPositions.length; i++) {
      const slat = new THREE.Mesh(seatSlatGeo, woodMat);
      slat.position.set(0, seatYOffsets[i], seatZPositions[i]);
      slat.rotation.x = seatTilts[i];
      slat.castShadow = true;
      slat.receiveShadow = true;
      group.add(slat);
    }

    // Reclined backrest slats
    const backHeights = [0.64, 0.79, 0.94];
    const backZ = [-0.245, -0.275, -0.305];
    for (let i = 0; i < backHeights.length; i++) {
      const slat = new THREE.Mesh(backSlatGeo, woodMat);
      slat.position.set(0, backHeights[i], backZ[i]);
      slat.rotation.x = -0.2;
      slat.castShadow = true;
      slat.receiveShadow = true;
      group.add(slat);
    }

    // Iron leg/support assemblies (left, center, right)
    const supportXPositions = [-0.81, 0, 0.81];
    for (const sx of supportXPositions) {
      const frontLeg = new THREE.Mesh(legGeo, ironMat);
      frontLeg.position.set(sx, 0.185, 0.22);
      frontLeg.castShadow = true;
      frontLeg.receiveShadow = true;
      group.add(frontLeg);

      const backLeg = new THREE.Mesh(legGeo, ironMat);
      backLeg.position.set(sx, 0.185, -0.22);
      backLeg.castShadow = true;
      backLeg.receiveShadow = true;
      group.add(backLeg);

      const underBar = new THREE.Mesh(underBarGeo, ironMat);
      underBar.position.set(sx, 0.425, 0);
      underBar.castShadow = true;
      group.add(underBar);

      const backStrut = new THREE.Mesh(backStrutGeo, ironMat);
      backStrut.position.set(sx, 0.73, -0.275);
      backStrut.rotation.x = -0.2;
      backStrut.castShadow = true;
      group.add(backStrut);
    }

    // Lower iron stretcher bar tying all legs together
    const stretcher = new THREE.Mesh(stretcherGeo, ironMat);
    stretcher.position.set(0, 0.18, 0);
    stretcher.castShadow = true;
    group.add(stretcher);

    // Scrolled wrought-iron armrests on left and right ends
    for (const side of [-1, 1] as const) {
      const arm = new THREE.Mesh(armGeo, ironMat);
      arm.position.x = side * 0.84;
      arm.castShadow = true;
      group.add(arm);

      // Soft snow cap on each armrest
      addSnowCap(group, side * 0.84, 0.7, 0.08, 0.09, 0.045, 0.22);
    }

    // Snow dusting along top of backrest and seat edge
    addSnowCap(group, -0.45, 1.0, -0.32, 0.56, 0.055, 0.11, -0.2);
    addSnowCap(group, 0.36, 1.0, -0.32, 0.64, 0.06, 0.11, -0.2);
    addSnowCap(group, -preset.cushionSide * 0.52, 0.495, 0.16, 0.46, 0.045, 0.15);

    // Folded cozy crimson blanket & cushion with gold trim
    const cushionX = preset.cushionSide * 0.48;
    const cushionBase = new THREE.Mesh(cushionGeo, cushionMat);
    cushionBase.position.set(cushionX, 0.515, 0.02);
    cushionBase.rotation.y = preset.cushionSide * -0.06;
    cushionBase.castShadow = true;
    cushionBase.receiveShadow = true;
    group.add(cushionBase);

    const cushionFold = new THREE.Mesh(cushionFoldGeo, cushionMat);
    cushionFold.position.set(cushionX, 0.57, 0.01);
    cushionFold.rotation.y = preset.cushionSide * -0.06;
    cushionFold.castShadow = true;
    group.add(cushionFold);

    const goldTrim = new THREE.Mesh(trimStripGeo, goldTrimMat);
    goldTrim.position.set(cushionX, 0.592, 0.04);
    goldTrim.rotation.y = preset.cushionSide * -0.06;
    group.add(goldTrim);

    // Mini pine garland draped along the top backrest
    const garland = new THREE.Mesh(garlandGeo, pineMat);
    garland.castShadow = true;
    group.add(garland);

    // 7 twinkling fairy bulbs along the garland
    for (let i = 0; i < 7; i++) {
      const t = 0.06 + (i / 6) * 0.88;
      const pt = garlandCurve.getPoint(t);
      const color = BULB_COLORS[i % BULB_COLORS.length];
      const bulbMat = trackMat(
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 1.2,
          roughness: 0.25,
        })
      );
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(pt.x, pt.y - 0.02, pt.z + 0.032);
      group.add(bulb);
      bulbs.push({
        mat: bulbMat,
        phase: preset.phaseOffset + i * 0.85,
      });
    }

    const cosY = Math.cos(preset.rotY);
    const sinY = Math.sin(preset.rotY);
    const footprintPoints: readonly [number, number][] = [
      [0, 0],
      [-0.81, 0.22],
      [0.81, 0.22],
      [-0.81, -0.22],
      [0.81, -0.22],
    ];
    let maxGroundY = -Infinity;
    for (const [lx, lz] of footprintPoints) {
      const wx = preset.x + lx * cosY + lz * sinY;
      const wz = preset.z - lx * sinY + lz * cosY;
      const y = getGroundHeight(wx, wz);
      if (y > maxGroundY) maxGroundY = y;
    }

    group.position.set(preset.x, maxGroundY, preset.z);
    group.rotation.y = preset.rotY;

    scene.add(group);
    benchGroups.push(group);
  }

  function update(elapsed: number): void {
    for (let i = 0; i < bulbs.length; i++) {
      const b = bulbs[i];
      b.mat.emissiveIntensity =
        0.9 + 0.65 * Math.sin(elapsed * 2.8 + b.phase);
    }
  }

  function dispose(): void {
    for (const group of benchGroups) {
      scene.remove(group);
    }
    benchGroups.length = 0;
    bulbs.length = 0;
    for (const geo of geometries) {
      geo.dispose();
    }
    for (const mat of materials) {
      mat.dispose();
    }
  }

  return { update, dispose };
}
