import './style.css';
import * as THREE from 'three';
import { createChristmasScene } from './scene/christmasScene.js';
import { createPhotoFrameManager } from './scene/photoFrames.js';
import { createGestureController } from './gestures/gestureController.js';
import { createVirtualHandVisualizer } from './ui/virtualHandHud.js';
import { createChristmasChime } from './audio/christmasChime.js';

const sceneContainer = document.getElementById('scene-container');
const modeBadge = document.getElementById('mode-badge');
const statusText = document.getElementById('status-text');
const nearestInfo = document.getElementById('nearest-info');
const handCanvas = document.getElementById('hand-canvas');
const handPoseLabel = document.getElementById('hand-pose-label');

const photoUploadInput = document.getElementById('photo-upload');
const btnSound = document.getElementById('btn-sound');
const btnWebcam = document.getElementById('btn-webcam');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
const simulatorPanel = document.getElementById('simulator-panel');
const webcamBox = document.getElementById('webcam-box');
const webcamVideo = document.getElementById('webcam-video');

// Initialize 3D scene & photo frames
const christmas = createChristmasScene(sceneContainer);
const photoManager = createPhotoFrameManager(christmas.scene, christmas.treeGroup, christmas.camera);
const handViz = createVirtualHandVisualizer(handCanvas);
const chime = createChristmasChime();

// App state
let baseMode = 'NORMAL'; // 'NORMAL' | 'GALLERY'
let waveSpinVelocity = 0; // Added by hand wave / Left-Right keys
const IDLE_SPIN_SPEED = 0.14;

const POSE_LABELS = {
  FIST: 'Nắm tay (Cú đấm)',
  OPEN_FIVE: 'Xòe 5 ngón',
  PINCH_OPEN: 'Trỏ & Cái: MỞ',
  PINCH_CLOSE: 'Trỏ & Cái: KHÉP',
  WAVE: 'Quơ tay xoay cây',
};

function highlightActiveButton(buttonId) {
  document.querySelectorAll('.gesture-btn').forEach((el) => el.classList.remove('active'));
  if (buttonId) {
    document.getElementById(buttonId)?.classList.add('active');
  }
}

const gestureController = createGestureController({
  onWave: (impulse) => {
    waveSpinVelocity = THREE.MathUtils.clamp(waveSpinVelocity + impulse * 1.35, -7.5, 7.5);
    highlightActiveButton(impulse < 0 ? 'btn-wave-left' : 'btn-wave-right');
  },
  onFist: () => {
    baseMode = 'NORMAL';
    photoManager.closeZoomedPhoto();
    waveSpinVelocity *= 0.25;
    chime.playFist();
    highlightActiveButton('btn-fist');
  },
  onOpenFive: () => {
    baseMode = 'GALLERY';
    photoManager.closeZoomedPhoto();
    chime.playOpenFive();
    highlightActiveButton('btn-open-five');
  },
  onPinchOpen: () => {
    photoManager.openNearestPhoto();
    chime.playPinchOpen();
    highlightActiveButton('btn-pinch-open');
  },
  onPinchClose: () => {
    photoManager.closeZoomedPhoto();
    chime.playPinchClose();
    highlightActiveButton('btn-pinch-close');
  },
  onPoseVisual: (poseName, waveVel) => {
    handViz.setPose(poseName, waveVel);
    handPoseLabel.textContent = POSE_LABELS[poseName] || 'Sẵn sàng';
  },
  onStatus: (text, mode) => {
    statusText.textContent = text;
    if (mode === 'webcam') {
      modeBadge.textContent = 'WEBCAM AI';
      modeBadge.classList.add('webcam');
    } else {
      modeBadge.textContent = 'GIẢ LẬP PHÍM';
      modeBadge.classList.remove('webcam');
    }
  },
});

// UI Button bindings for direct click testing alongside keyboard keys
document.getElementById('btn-wave-left').addEventListener('click', () => {
  gestureController.triggerWave(-2.2);
});
document.getElementById('btn-wave-right').addEventListener('click', () => {
  gestureController.triggerWave(2.2);
});
document.getElementById('btn-fist').addEventListener('click', () => {
  gestureController.triggerFist();
});
document.getElementById('btn-open-five').addEventListener('click', () => {
  gestureController.triggerOpenFive();
});
document.getElementById('btn-pinch-open').addEventListener('click', () => {
  gestureController.triggerPinchOpen();
});
document.getElementById('btn-pinch-close').addEventListener('click', () => {
  gestureController.triggerPinchClose();
});

// Custom photo upload
photoUploadInput.addEventListener('change', async (e) => {
  const files = e.target.files;
  if (!files || !files.length) return;
  const count = await photoManager.loadUserPhotos(files);
  if (count > 0) {
    statusText.textContent = `Đã gắn ${count} ảnh của bạn lên cây thông Noel!`;
  }
  photoUploadInput.value = '';
});

// Sound toggle
btnSound.addEventListener('click', () => {
  const on = chime.toggle();
  btnSound.innerHTML = on ? '<span>🔔</span> Chuông: Bật' : '<span>🔔</span> Chuông: Tắt';
  btnSound.classList.toggle('active-toggle', on);
});

// Webcam toggle (gracefully handles missing webcam)
btnWebcam.addEventListener('click', async () => {
  btnWebcam.disabled = true;
  const active = await gestureController.toggleWebcam(webcamVideo);
  btnWebcam.disabled = false;
  btnWebcam.innerHTML = active ? '<span>📷</span> Tắt Webcam' : '<span>📷</span> Bật Webcam';
  btnWebcam.classList.toggle('active-toggle', active);
  webcamBox.classList.toggle('hidden', !active);
});

// Toggle bottom simulator panel visibility
let panelVisible = true;
btnTogglePanel.addEventListener('click', () => {
  panelVisible = !panelVisible;
  simulatorPanel.classList.toggle('collapsed', !panelVisible);
  btnTogglePanel.innerHTML = panelVisible
    ? '<span>⌨️</span> Ẩn bảng phím'
    : '<span>⌨️</span> Hiện bảng phím';
});

// Main animation loop
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  gestureController.update(dt);

  // Rotate Christmas tree: wave velocity + calm idle rotation (paused when zoomed in on a photo)
  const frameStatus = photoManager.getStatus();
  const isZoomed = frameStatus.zoomedIndex !== -1;
  const baseSpin = isZoomed ? 0 : IDLE_SPIN_SPEED;
  christmas.treeGroup.rotation.y += (baseSpin + waveSpinVelocity) * dt;
  waveSpinVelocity *= Math.exp(-2.8 * dt);

  christmas.updateEnvironment(elapsed, dt);
  photoManager.update(dt, elapsed, baseMode);
  handViz.draw(dt);

  // Update nearest/zoomed photo indicator
  if (isZoomed) {
    nearestInfo.textContent = `Đang mở ảnh #${frameStatus.zoomedIndex + 1} — ${frameStatus.zoomedTitle} (Nhấn C / ↓ để đóng)`;
  } else if (baseMode === 'GALLERY') {
    nearestInfo.textContent = `Đang hiển thị toàn bộ ${frameStatus.total} ảnh • Gần nhất: #${frameStatus.nearestIndex + 1} — ${frameStatus.nearestTitle}`;
  } else {
    nearestInfo.textContent = `Ảnh gần nhất: #${frameStatus.nearestIndex + 1} — ${frameStatus.nearestTitle} (Nhấn O / ↑ để mở)`;
  }

  christmas.controls.update();
  christmas.renderer.render(christmas.scene, christmas.camera);
}

animate();

