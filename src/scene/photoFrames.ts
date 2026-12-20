import * as THREE from 'three';
import { PHOTO_FRAME_CONFIG } from '../config/constants';

export type BaseMode = 'NORMAL' | 'GALLERY';

export interface PhotoFrameStatus {
  total: number;
  nearestIndex: number;
  nearestTitle: string;
  zoomedIndex: number;
  zoomedTitle: string | null;
}

export interface RemotePhotoInput {
  url: string;
  title: string;
  aspect?: number;
}

export interface PhotoFrameManager {
  update: (dt: number, elapsed: number, baseMode: BaseMode) => void;
  openNearestPhoto: () => PhotoFrameItem | undefined;
  openPhotoByIndex: (index: number) => PhotoFrameItem | undefined;
  closeZoomedPhoto: () => void;
  pickFrameAtNdc: (ndcX: number, ndcY: number) => number;
  loadUserPhotos: (fileList: FileList | File[]) => Promise<number>;
  loadRemotePhotos: (
    photos: RemotePhotoInput[],
    onProgress?: (loadedCount: number, totalCount: number) => void
  ) => Promise<number>;
  getStatus: () => PhotoFrameStatus;
}

interface MemoryCardSpec {
  title: string;
  subtitle: string;
  palette: [string, string, string];
  icon: string;
}

interface FrameItemInput {
  title: string;
  texture: THREE.CanvasTexture;
  aspect: number;
}

export interface PhotoFrameItem {
  group: THREE.Group;
  outerMat: THREE.MeshStandardMaterial;
  photoMat: THREE.MeshBasicMaterial;
  title: string;
  index: number;
  frameW: number;
  frameH: number;
  treeLocalPos: THREE.Vector3;
  treeLocalQuat: THREE.Quaternion;
  currentScale: number;
}

const DEFAULT_MEMORIES: MemoryCardSpec[] = [
  { title: 'Đêm Giáng Sinh An Lành', subtitle: '24 • 12 • Noel Ấm Áp', palette: ['#16324f', '#2a6f97', '#ffd166'], icon: 'tree' },
  { title: 'Ánh Sao Hy Vọng', subtitle: 'Điều Ước Dưới Cây Thông', palette: ['#241744', '#5c2d91', '#ffe07d'], icon: 'star' },
  { title: 'Tuyệt Đẹp Mùa Đông', subtitle: 'Bông Tuyết Đầu Mùa', palette: ['#0f2d46', '#3a7ca5', '#eef8ff'], icon: 'snowflake' },
  { title: 'Quà Tặng Yêu Thương', subtitle: 'Hộp Quà Bất Ngờ', palette: ['#4a1020', '#9b2226', '#f9c74f'], icon: 'gift' },
  { title: 'Cacao Nóng Đêm Lạnh', subtitle: 'Hương Quế & Kẹo Ngọt', palette: ['#3b1f15', '#7f4f24', '#ffccd5'], icon: 'mug' },
  { title: 'Người Tuyết Vui Nhộn', subtitle: 'Nụ Cười Mùa Lễ Hội', palette: ['#1a355b', '#457b9d', '#ff9f1c'], icon: 'snowman' },
  { title: 'Chuông Ngân Đêm Đông', subtitle: 'Jingle Bells', palette: ['#103728', '#2d6a4f', '#ffd166'], icon: 'bell' },
  { title: 'Lò Sưởi Ấm Cúng', subtitle: 'Gia Đình Sum Vầy', palette: ['#461220', '#8c2f39', '#ffb703'], icon: 'hearth' },
  { title: 'Ánh Đèn Phố Noel', subtitle: 'Rực Rỡ Đêm Hội', palette: ['#12263a', '#06bcc1', '#f4d35e'], icon: 'lights' },
  { title: 'Chúc Mừng Năm Mới', subtitle: 'Hạnh Phúc & Bình An', palette: ['#2b193d', '#8338ec', '#ffbe0b'], icon: 'sparkles' },
];

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
): void {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawFestiveIcon(
  ctx: CanvasRenderingContext2D,
  icon: string,
  accent: string
): void {
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'tree': {
      ctx.fillStyle = '#1b6e44';
      for (let i = 0; i < 3; i++) {
        const w = 110 - i * 24;
        const y = 70 - i * 52;
        ctx.beginPath();
        ctx.moveTo(0, y - 82);
        ctx.lineTo(w, y);
        ctx.lineTo(-w, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#6f4528';
      ctx.fillRect(-16, 70, 32, 40);
      ctx.fillStyle = accent;
      drawStarPath(ctx, 0, -108, 5, 24, 10);
      ctx.fill();
      break;
    }
    case 'star': {
      drawStarPath(ctx, 0, -10, 5, 92, 40);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();
      break;
    }
    case 'snowflake': {
      ctx.strokeStyle = '#eef8ff';
      ctx.lineWidth = 7;
      for (let a = 0; a < 6; a++) {
        ctx.save();
        ctx.rotate((a * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -95);
        ctx.moveTo(0, -52);
        ctx.lineTo(-22, -72);
        ctx.moveTo(0, -52);
        ctx.lineTo(22, -72);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'gift': {
      ctx.fillStyle = '#e63946';
      ctx.fillRect(-75, -50, 150, 130);
      ctx.fillStyle = accent;
      ctx.fillRect(-16, -50, 32, 130);
      ctx.fillRect(-75, -2, 150, 28);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(-28, -68, 28, 18, -0.35, 0, Math.PI * 2);
      ctx.ellipse(28, -68, 28, 18, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'mug': {
      ctx.fillStyle = '#d62828';
      ctx.fillRect(-58, -20, 116, 110);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(62, 32, 28, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = '#fff5e4';
      ctx.fillRect(-58, -32, 116, 18);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 5;
      for (const sx of [-24, 0, 24]) {
        ctx.beginPath();
        ctx.moveTo(sx, -48);
        ctx.quadraticCurveTo(sx + 12, -72, sx, -96);
        ctx.stroke();
      }
      break;
    }
    case 'snowman': {
      ctx.fillStyle = '#f8fbff';
      ctx.beginPath();
      ctx.arc(0, 48, 54, 0, Math.PI * 2);
      ctx.arc(0, -32, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d92638';
      ctx.fillRect(-34, -4, 68, 15);
      ctx.fillStyle = '#1b1e28';
      ctx.fillRect(-44, -74, 88, 10);
      ctx.fillRect(-26, -110, 52, 38);
      break;
    }
    case 'bell': {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-64, 52);
      ctx.quadraticCurveTo(-56, -70, 0, -76);
      ctx.quadraticCurveTo(56, -70, 64, 52);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 68, 18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'hearth': {
      ctx.fillStyle = '#fb8500';
      ctx.beginPath();
      ctx.moveTo(0, -90);
      ctx.quadraticCurveTo(75, -15, 45, 70);
      ctx.lineTo(-45, 70);
      ctx.quadraticCurveTo(-75, -15, 0, -90);
      ctx.fill();
      ctx.fillStyle = '#ffdf6b';
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.quadraticCurveTo(38, 10, 22, 68);
      ctx.lineTo(-22, 68);
      ctx.quadraticCurveTo(-38, 10, 0, -38);
      ctx.fill();
      break;
    }
    case 'lights': {
      ctx.strokeStyle = '#a8dadc';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-110, -40);
      ctx.quadraticCurveTo(0, 25, 110, -40);
      ctx.stroke();
      const colors = ['#ff4d6d', '#ffd166', '#4cc9f0', '#80ed99', '#ff9f1c'];
      for (let i = 0; i < 5; i++) {
        const bx = -84 + i * 42;
        const by = -22 + Math.sin((i / 4) * Math.PI) * 28;
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.arc(bx, by + 18, 15, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default: {
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 58;
        const oy = i === 1 ? -35 : 18;
        drawStarPath(ctx, ox, oy, 4, i === 1 ? 48 : 30, i === 1 ? 15 : 10);
        ctx.fill();
      }
      break;
    }
  }
}

function createFestiveCardTexture(
  memory: MemoryCardSpec,
  index: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  const [c1, c2, accent] = memory.palette;

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 640);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 97 + index * 31) % 472) + 20;
      const sy = ((i * 151 + index * 53) % 440) + 20;
      const sr = (i % 3) + 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    const halo = ctx.createRadialGradient(256, 250, 12, 256, 250, 170);
    halo.addColorStop(0, 'rgba(255,255,255,0.28)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(40, 60, 432, 380);

    ctx.save();
    ctx.translate(256, 250);
    drawFestiveIcon(ctx, memory.icon, accent);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 224, 140, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 464, 592);

    ctx.fillStyle = 'rgba(8, 12, 24, 0.58)';
    ctx.fillRect(36, 470, 440, 126);

    ctx.fillStyle = accent;
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(memory.title, 256, 522);

    ctx.fillStyle = '#edf2ff';
    ctx.font = '19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(memory.subtitle, 256, 558);

    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`KHUNG ẢNH #${index + 1}`, 256, 584);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSingleFrameMesh(
  texture: THREE.CanvasTexture,
  title: string,
  index: number,
  aspect = 0.8
): PhotoFrameItem {
  const group = new THREE.Group();

  // Compute balanced photo dimensions matching the image's exact aspect ratio (9:16, 16:9, 1:1, etc.)
  const safeAspect = Math.max(0.35, Math.min(2.8, aspect));
  const targetArea = 0.45;
  let photoH = Math.sqrt(targetArea / safeAspect);
  let photoW = photoH * safeAspect;
  const maxSide = 0.92;
  if (photoW > maxSide || photoH > maxSide) {
    const down = maxSide / Math.max(photoW, photoH);
    photoW *= down;
    photoH *= down;
  }

  const frameW = photoW + 0.14;
  const frameH = photoH + 0.16;
  const depth = 0.055;

  const outerMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.65,
    roughness: 0.28,
    emissive: 0x3b2606,
    emissiveIntensity: 0.25,
  });
  const outerBox = new THREE.Mesh(
    new THREE.BoxGeometry(frameW, frameH, depth),
    outerMat
  );
  outerBox.castShadow = true;
  group.add(outerBox);

  const matBoard = new THREE.Mesh(
    new THREE.BoxGeometry(frameW - 0.07, frameH - 0.07, depth + 0.012),
    new THREE.MeshStandardMaterial({ color: 0xf2ece1, roughness: 0.85 })
  );
  group.add(matBoard);

  // Unlit + toneMapped=false preserves true-to-original photo colors without lighting glare
  const photoMat = new THREE.MeshBasicMaterial({
    map: texture,
    color: 0xd8dde8,
    toneMapped: false,
  });
  const photoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(photoW, photoH),
    photoMat
  );
  photoPlane.position.z = depth / 2 + 0.012;
  group.add(photoPlane);

  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.05, 0.014, 8, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffdf78,
      metalness: 0.85,
      roughness: 0.2,
    })
  );
  hook.position.set(0, frameH / 2 + 0.04, 0);
  group.add(hook);

  return {
    group,
    outerMat,
    photoMat,
    title,
    index,
    frameW,
    frameH,
    treeLocalPos: new THREE.Vector3(),
    treeLocalQuat: new THREE.Quaternion(),
    currentScale: 1,
  };
}

/**
 * Manages all photo frames on the Christmas tree and handles transitions between:
 * - 'NORMAL': Frames hang on the tree branches and rotate with the tree
 * - 'GALLERY': Open 5 fingers -> all photos spread cleanly across the screen
 * - 'ZOOMED': Index + thumb open -> nearest photo glides forward to fill focus
 */
export function createPhotoFrameManager(
  scene: THREE.Scene,
  treeGroup: THREE.Group,
  camera: THREE.PerspectiveCamera
): PhotoFrameManager {
  const frames: PhotoFrameItem[] = [];
  const tempMatrix = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3();

  const camForward = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const targetPos = new THREE.Vector3();
  const targetQuat = new THREE.Quaternion();
  const lookMatrix = new THREE.Matrix4();
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const zoomLight = new THREE.PointLight(0xfff1cc, 0, 8, 1.4);
  scene.add(zoomLight);

  const photoTintTree = new THREE.Color(0xd8dde8);
  const photoTintOriginal = new THREE.Color(0xffffff);

  let zoomedIndex = -1;
  let nearestIndex = 0;

  function computeTreeAnchors(
    count: number
  ): Array<{ pos: THREE.Vector3; quat: THREE.Quaternion }> {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count;
      const y = 1.65 + t * 3.55;
      const radius = 2.42 * (1 - ((y - 1.2) / 5.2) * 0.84) + 0.22;
      const angle = i * goldenAngle * 1.45 + 0.4;

      const pos = new THREE.Vector3(
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius
      );

      const dummy = new THREE.Object3D();
      dummy.position.copy(pos);
      dummy.lookAt(
        Math.cos(angle) * (radius + 3),
        y + 0.35,
        Math.sin(angle) * (radius + 3)
      );
      return { pos, quat: dummy.quaternion.clone() };
    });
  }

  function rebuildFrames(items: FrameItemInput[]): void {
    frames.forEach((f) => {
      scene.remove(f.group);
    });
    frames.length = 0;

    const anchors = computeTreeAnchors(items.length);

    items.forEach((item, i) => {
      const frame = createSingleFrameMesh(
        item.texture,
        item.title,
        i,
        item.aspect
      );
      frame.treeLocalPos.copy(anchors[i].pos);
      frame.treeLocalQuat.copy(anchors[i].quat);

      treeGroup.updateMatrixWorld(true);
      const worldPos = frame.treeLocalPos
        .clone()
        .applyMatrix4(treeGroup.matrixWorld);
      const worldQuat = new THREE.Quaternion();
      treeGroup.getWorldQuaternion(worldQuat);
      worldQuat.multiply(frame.treeLocalQuat);

      frame.group.position.copy(worldPos);
      frame.group.quaternion.copy(worldQuat);
      scene.add(frame.group);
      frames.push(frame);
    });
  }

  const initialItems: FrameItemInput[] = DEFAULT_MEMORIES.map((mem, idx) => ({
    title: mem.title,
    texture: createFestiveCardTexture(mem, idx),
    aspect: 512 / 640,
  }));
  rebuildFrames(initialItems);

  async function loadUserPhotos(fileList: FileList | File[]): Promise<number> {
    const validFiles = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, PHOTO_FRAME_CONFIG.maxUploadPhotos);
    if (!validFiles.length) return 0;

    const loaded = await Promise.all(
      validFiles.map(
        (file, idx) =>
          new Promise<FrameItemInput | null>((resolve) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
              const natW = img.naturalWidth || img.width || 512;
              const natH = img.naturalHeight || img.height || 640;
              const maxDim = PHOTO_FRAME_CONFIG.textureMaxDim;
              const downScale = Math.min(1, maxDim / Math.max(natW, natH));
              const canvasW = Math.max(1, Math.round(natW * downScale));
              const canvasH = Math.max(1, Math.round(natH * downScale));

              const canvas = document.createElement('canvas');
              canvas.width = canvasW;
              canvas.height = canvasH;
              const ctx = canvas.getContext('2d');

              if (ctx) {
                // Draw full image edge-to-edge preserving original aspect ratio (no cropping)
                ctx.drawImage(img, 0, 0, canvasW, canvasH);
              }

              URL.revokeObjectURL(url);
              const tex = new THREE.CanvasTexture(canvas);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = 4;
              const cleanName =
                file.name.replace(/\.[^.]+$/, '') || `Ảnh #${idx + 1}`;
              resolve({
                title: cleanName,
                texture: tex,
                aspect: natW / natH,
              });
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve(null);
            };
            img.src = url;
          })
      )
    );

    const newItems = loaded.filter(
      (item): item is FrameItemInput => item !== null
    );
    if (!newItems.length) return 0;

    const combined: FrameItemInput[] = [...newItems];
    let padIdx = 0;
    while (
      combined.length < Math.min(8, DEFAULT_MEMORIES.length) &&
      padIdx < DEFAULT_MEMORIES.length
    ) {
      combined.push({
        title: DEFAULT_MEMORIES[padIdx].title,
        texture: createFestiveCardTexture(DEFAULT_MEMORIES[padIdx], padIdx),
        aspect: 512 / 640,
      });
      padIdx++;
    }

    zoomedIndex = -1;
    rebuildFrames(combined);
    return newItems.length;
  }

  async function loadRemotePhotos(
    photos: RemotePhotoInput[],
    onProgress?: (loadedCount: number, totalCount: number) => void
  ): Promise<number> {
    const cappedPhotos = photos.slice(0, PHOTO_FRAME_CONFIG.maxUploadPhotos);
    const totalCount = cappedPhotos.length;
    if (!totalCount) return 0;

    let settledCount = 0;
    onProgress?.(0, totalCount);

    const loaded = await Promise.all(
      cappedPhotos.map(
        (photo, idx) =>
          new Promise<FrameItemInput | null>((resolve) => {
            let done = false;
            const finish = (res: FrameItemInput | null) => {
              if (done) return;
              done = true;
              window.clearTimeout(timeoutId);
              settledCount += 1;
              onProgress?.(settledCount, totalCount);
              resolve(res);
            };

            const timeoutId = window.setTimeout(() => finish(null), 15000);
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              const natW = img.naturalWidth || img.width || 512;
              const natH = img.naturalHeight || img.height || 640;
              const maxDim = PHOTO_FRAME_CONFIG.textureMaxDim;
              const downScale = Math.min(1, maxDim / Math.max(natW, natH));
              const canvasW = Math.max(1, Math.round(natW * downScale));
              const canvasH = Math.max(1, Math.round(natH * downScale));

              const canvas = document.createElement('canvas');
              canvas.width = canvasW;
              canvas.height = canvasH;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0, canvasW, canvasH);
              }

              const tex = new THREE.CanvasTexture(canvas);
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = 4;
              finish({
                title: photo.title || `Kỷ niệm #${idx + 1}`,
                texture: tex,
                aspect: photo.aspect || natW / natH,
              });
            };
            img.onerror = () => finish(null);
            img.src = photo.url;
          })
      )
    );

    const newItems = loaded.filter(
      (item): item is FrameItemInput => item !== null
    );
    if (!newItems.length) return 0;

    const combined: FrameItemInput[] = [...newItems];
    let padIdx = 0;
    while (
      combined.length < Math.min(8, DEFAULT_MEMORIES.length) &&
      padIdx < DEFAULT_MEMORIES.length
    ) {
      combined.push({
        title: DEFAULT_MEMORIES[padIdx].title,
        texture: createFestiveCardTexture(DEFAULT_MEMORIES[padIdx], padIdx),
        aspect: 512 / 640,
      });
      padIdx++;
    }

    zoomedIndex = -1;
    rebuildFrames(combined);
    return newItems.length;
  }

  function findNearestFrameIndex(): number {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < frames.length; i++) {
      const dist = frames[i].group.position.distanceToSquared(camera.position);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function openNearestPhoto(): PhotoFrameItem | undefined {
    if (zoomedIndex !== -1) return frames[zoomedIndex];
    zoomedIndex = findNearestFrameIndex();
    return frames[zoomedIndex];
  }

  function openPhotoByIndex(index: number): PhotoFrameItem | undefined {
    if (index < 0 || index >= frames.length) return undefined;
    zoomedIndex = index;
    return frames[zoomedIndex];
  }

  function closeZoomedPhoto(): void {
    zoomedIndex = -1;
  }

  /**
   * Raycasts against all 3D photo frames at normalized device coordinates (-1..1).
   * Returns the matched frame index, or -1 if the user clicked outside all frames.
   */
  function pickFrameAtNdc(ndcX: number, ndcY: number): number {
    if (!frames.length) return -1;
    pointerNdc.set(ndcX, ndcY);
    raycaster.setFromCamera(pointerNdc, camera);
    const groups = frames.map((f) => f.group);
    const hits = raycaster.intersectObjects(groups, true);
    if (!hits.length) return -1;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      const idx = frames.findIndex((f) => f.group === obj);
      if (idx !== -1) return idx;
      obj = obj.parent;
    }
    return -1;
  }

  function getStatus(): PhotoFrameStatus {
    return {
      total: frames.length,
      nearestIndex,
      nearestTitle: frames[nearestIndex]?.title ?? '',
      zoomedIndex,
      zoomedTitle: zoomedIndex >= 0 ? (frames[zoomedIndex]?.title ?? '') : null,
    };
  }

  function update(dt: number, elapsed: number, baseMode: BaseMode): void {
    if (!frames.length) return;

    treeGroup.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    camForward.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    if (zoomedIndex === -1) {
      nearestIndex = findNearestFrameIndex();
    }

    const total = frames.length;
    const isPortrait = camera.aspect < 0.85;
    const isCompactSquare = !isPortrait && camera.aspect < 1.2;
    const cols = isPortrait
      ? total <= 2
        ? total
        : total <= 6
        ? 2
        : 3
      : isCompactSquare
      ? total <= 4
        ? 2
        : total <= 9
        ? 3
        : 4
      : total <= 4
      ? total
      : Math.ceil(total / 2);
    const rows = Math.ceil(total / Math.max(1, cols));

    const galleryDist = PHOTO_FRAME_CONFIG.galleryDistance;
    const visibleHeight =
      2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * galleryDist;
    const visibleWidth = visibleHeight * camera.aspect;
    const widthFill = isPortrait ? 0.88 : isCompactSquare ? 0.84 : 0.82;
    const heightFill = isPortrait ? 0.66 : isCompactSquare ? 0.7 : 0.72;
    const spacingX = Math.min(2.1, (visibleWidth * widthFill) / Math.max(1, cols));
    const spacingY = Math.min(2.35, (visibleHeight * heightFill) / Math.max(1, rows));
    const galleryVerticalBias = isPortrait ? -visibleHeight * 0.025 : 0;

    const lerpAlpha = 1 - Math.exp(-7.5 * dt);

    frames.forEach((frame, i) => {
      let desiredScale = 1.0;

      if (i === zoomedIndex) {
        const zoomDist = PHOTO_FRAME_CONFIG.zoomDistance;
        const zoomVisibleH =
          2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * zoomDist;
        const zoomVisibleW = zoomVisibleH * camera.aspect;

        targetPos.copy(camera.position).addScaledVector(camForward, zoomDist);
        targetPos.y += Math.sin(elapsed * 1.8) * 0.02;

        // Matrix4.lookAt(eye, target, up) orients +Z toward eye (the camera)
        lookMatrix.lookAt(camera.position, targetPos, camUp);
        targetQuat.setFromRotationMatrix(lookMatrix);
        desiredScale = Math.min(
          PHOTO_FRAME_CONFIG.zoomMaxScale,
          (zoomVisibleW * PHOTO_FRAME_CONFIG.zoomViewportWidthRatio) / frame.frameW,
          (zoomVisibleH * PHOTO_FRAME_CONFIG.zoomViewportHeightRatio) / frame.frameH
        );

        zoomLight.position
          .copy(camera.position)
          .addScaledVector(camForward, 1.3);
        zoomLight.intensity = THREE.MathUtils.lerp(
          zoomLight.intensity,
          0.55,
          lerpAlpha
        );
      } else if (baseMode === 'GALLERY') {
        const row = Math.floor(i / cols);
        const col = i % cols;
        const itemsInThisRow = row === rows - 1 ? total - row * cols : cols;

        const offsetX = (col - (itemsInThisRow - 1) / 2) * spacingX;
        const offsetY = ((rows - 1) / 2 - row) * spacingY + galleryVerticalBias;
        const arcFactor = isPortrait ? 0.07 : 0.14;
        const arcZ =
          -Math.abs(offsetX) * arcFactor + Math.sin(elapsed * 1.5 + i * 0.7) * 0.05;

        targetPos
          .copy(camera.position)
          .addScaledVector(camForward, galleryDist + arcZ)
          .addScaledVector(camRight, offsetX)
          .addScaledVector(camUp, offsetY);

        lookMatrix.lookAt(camera.position, targetPos, camUp);
        targetQuat.setFromRotationMatrix(lookMatrix);
        desiredScale = Math.min(
          1.55,
          Math.max(
            0.35,
            Math.min(
              (spacingX * 0.88) / frame.frameW,
              (spacingY * 0.86) / frame.frameH
            )
          )
        );
      } else {
        tempMatrix.makeRotationFromQuaternion(frame.treeLocalQuat);
        tempMatrix.setPosition(frame.treeLocalPos);
        tempMatrix.premultiply(treeGroup.matrixWorld);
        tempMatrix.decompose(tempPos, tempQuat, tempScale);

        targetPos.copy(tempPos);
        targetPos.y += Math.sin(elapsed * 2.0 + i) * 0.02;
        targetQuat.copy(tempQuat);
        desiredScale = i === nearestIndex ? 1.12 : 1.0;
      }

      frame.group.position.lerp(targetPos, lerpAlpha);
      frame.group.quaternion.slerp(targetQuat, lerpAlpha);
      frame.currentScale = THREE.MathUtils.lerp(
        frame.currentScale,
        desiredScale,
        lerpAlpha
      );
      frame.group.scale.setScalar(frame.currentScale);

      const isHighlighted =
        i === zoomedIndex ||
        (baseMode !== 'GALLERY' && zoomedIndex === -1 && i === nearestIndex);
      const targetEmissive =
        i === zoomedIndex || baseMode === 'GALLERY'
          ? 0.22
          : isHighlighted
          ? 0.42 + Math.sin(elapsed * 4) * 0.14
          : 0.16;
      frame.outerMat.emissiveIntensity = THREE.MathUtils.lerp(
        frame.outerMat.emissiveIntensity,
        targetEmissive,
        lerpAlpha
      );
      frame.outerMat.emissive.setHex(isHighlighted ? 0xffb703 : 0x3b2606);
      frame.photoMat.color.lerp(
        i === zoomedIndex || baseMode === 'GALLERY'
          ? photoTintOriginal
          : photoTintTree,
        lerpAlpha
      );
    });

    if (zoomedIndex === -1) {
      zoomLight.intensity = THREE.MathUtils.lerp(
        zoomLight.intensity,
        0,
        lerpAlpha
      );
    }
  }

  return {
    update,
    openNearestPhoto,
    openPhotoByIndex,
    closeZoomedPhoto,
    pickFrameAtNdc,
    loadUserPhotos,
    loadRemotePhotos,
    getStatus,
  };
}

