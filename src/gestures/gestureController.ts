import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { GesturePoseName } from '../ui/virtualHandHud';

export type GestureInputMode = 'simulator' | 'webcam';

export interface GestureCallbacks {
  onWave: (directionImpulse: number) => void;
  onFist: () => void;
  onOpenFive: () => void;
  onPinchOpen: () => void;
  onPinchClose: () => void;
  onPoseVisual: (poseName: GesturePoseName, waveVel: number) => void;
  onStatus: (text: string, mode: GestureInputMode) => void;
}

export interface GestureController {
  update: (dt: number) => void;
  toggleWebcam: (previewVideoElement: HTMLVideoElement) => Promise<boolean>;
  stopWebcam: () => void;
  isWebcamActive: () => boolean;
  triggerFist: () => void;
  triggerOpenFive: () => void;
  triggerPinchOpen: () => void;
  triggerPinchClose: () => void;
  triggerWave: (dir: number) => void;
  setPinchOpenState: (isOpen: boolean) => void;
  dispose: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Unified Hand Gesture Controller supporting:
 * 1. Full Keyboard Simulation (active by default when no webcam is present)
 * 2. Optional Real Webcam Hand Tracking via @mediapipe/tasks-vision
 */
export function createGestureController(
  callbacks: GestureCallbacks
): GestureController {
  const {
    onWave,
    onFist,
    onOpenFive,
    onPinchOpen,
    onPinchClose,
    onPoseVisual,
    onStatus,
  } = callbacks;

  const heldKeys = new Set<string>();
  let pinchOpenState = false;
  let webcamActive = false;
  let videoEl: HTMLVideoElement | null = null;
  let handLandmarker: HandLandmarker | null = null;
  let mediaStream: MediaStream | null = null;
  let lastVideoTime = -1;
  let prevWristX: number | null = null;
  let lastGestureSent = '';
  let gestureCooldownUntil = 0;

  function triggerFist(source = 'Phím'): void {
    pinchOpenState = false;
    onFist();
    onPoseVisual('FIST', 0);
    onStatus(
      `[${source}] Nắm tay (Cú đấm) → Cây thông trở lại bình thường`,
      'simulator'
    );
  }

  function triggerOpenFive(source = 'Phím'): void {
    onOpenFive();
    onPoseVisual('OPEN_FIVE', 0);
    onStatus(
      `[${source}] Xòe 5 ngón → Hiển thị tất cả ảnh lên màn hình`,
      'simulator'
    );
  }

  function triggerPinchOpen(source = 'Phím'): void {
    pinchOpenState = true;
    onPinchOpen();
    onPoseVisual('PINCH_OPEN', 0);
    onStatus(
      `[${source}] Ngón trỏ & cái MỞ → Mở ảnh gần nhất`,
      'simulator'
    );
  }

  function triggerPinchClose(source = 'Phím'): void {
    pinchOpenState = false;
    onPinchClose();
    onPoseVisual('PINCH_CLOSE', 0);
    onStatus(`[${source}] Ngón trỏ & cái KHÉP → Đóng ảnh`, 'simulator');
  }

  function triggerWave(dir: number, source = 'Phím'): void {
    onWave(dir);
    onPoseVisual('WAVE', dir * 2.5);
    onStatus(
      `[${source}] Quơ tay ${dir < 0 ? 'trái' : 'phải'} → Xoay cây thông`,
      webcamActive ? 'webcam' : 'simulator'
    );
  }

  function handleKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
    ) {
      return;
    }

    const code = e.code;
    if (
      ['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(
        code
      )
    ) {
      e.preventDefault();
    }

    heldKeys.add(code);

    if (e.repeat) return;

    switch (code) {
      case 'Space':
      case 'Digit1':
      case 'Numpad1':
        triggerFist('Phím');
        break;
      case 'Digit5':
      case 'Numpad5':
      case 'KeyG':
        triggerOpenFive('Phím');
        break;
      case 'KeyO':
      case 'ArrowUp':
        triggerPinchOpen('Phím');
        break;
      case 'KeyC':
      case 'ArrowDown':
        triggerPinchClose('Phím');
        break;
      case 'KeyF':
      case 'Enter':
        if (pinchOpenState) triggerPinchClose('Phím');
        else triggerPinchOpen('Phím');
        break;
      case 'ArrowLeft':
      case 'KeyA':
        triggerWave(-1.6, 'Phím');
        break;
      case 'ArrowRight':
      case 'KeyD':
        triggerWave(1.6, 'Phím');
        break;
      default:
        break;
    }
  }

  function handleKeyUp(e: KeyboardEvent): void {
    heldKeys.delete(e.code);
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);

  function classifyHandLandmarks(
    lm: NormalizedLandmark[],
    nowMs: number
  ): void {
    const wrist = lm[0];
    const middleMcp = lm[9];
    const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));

    if (prevWristX !== null) {
      const dx = wrist.x - prevWristX;
      if (Math.abs(dx) > 0.018) {
        const impulse = clamp(-dx * 42, -3.5, 3.5);
        onWave(impulse);
        onPoseVisual('WAVE', impulse * 1.4);
      }
    }
    prevWristX = wrist.x;

    const indexExt = dist2D(lm[8], wrist) > dist2D(lm[6], wrist) * 1.12;
    const middleExt = dist2D(lm[12], wrist) > dist2D(lm[10], wrist) * 1.12;
    const ringExt = dist2D(lm[16], wrist) > dist2D(lm[14], wrist) * 1.12;
    const pinkyExt = dist2D(lm[20], wrist) > dist2D(lm[18], wrist) * 1.12;
    const thumbExt = dist2D(lm[4], lm[17]) > palmSize * 0.92;

    const extendedCount =
      (thumbExt ? 1 : 0) +
      (indexExt ? 1 : 0) +
      (middleExt ? 1 : 0) +
      (ringExt ? 1 : 0) +
      (pinkyExt ? 1 : 0);

    if (nowMs < gestureCooldownUntil) return;

    if (
      extendedCount === 0 ||
      (!indexExt && !middleExt && !ringExt && !pinkyExt && !thumbExt)
    ) {
      if (lastGestureSent !== 'FIST') {
        lastGestureSent = 'FIST';
        gestureCooldownUntil = nowMs + 350;
        triggerFist('Webcam');
      }
      return;
    }

    if (thumbExt && indexExt && middleExt && ringExt && pinkyExt) {
      if (lastGestureSent !== 'OPEN_FIVE') {
        lastGestureSent = 'OPEN_FIVE';
        gestureCooldownUntil = nowMs + 450;
        triggerOpenFive('Webcam');
      }
      return;
    }

    if (!middleExt && !ringExt && !pinkyExt) {
      const pinchDist = dist2D(lm[4], lm[8]) / palmSize;
      if (pinchDist > 0.45 && lastGestureSent !== 'PINCH_OPEN') {
        lastGestureSent = 'PINCH_OPEN';
        gestureCooldownUntil = nowMs + 350;
        triggerPinchOpen('Webcam');
      } else if (pinchDist < 0.24 && lastGestureSent !== 'PINCH_CLOSE') {
        lastGestureSent = 'PINCH_CLOSE';
        gestureCooldownUntil = nowMs + 350;
        triggerPinchClose('Webcam');
      }
    }
  }

  function stopWebcam(): void {
    webcamActive = false;
    prevWristX = null;
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
    onStatus('Chế độ Giả lập phím đang hoạt động', 'simulator');
  }

  async function toggleWebcam(
    previewVideoElement: HTMLVideoElement
  ): Promise<boolean> {
    if (webcamActive) {
      stopWebcam();
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const isSecure = typeof window !== 'undefined' && window.isSecureContext;
      onStatus(
        isSecure
          ? 'Trình duyệt không hỗ trợ Camera — đang dùng Giả lập phím'
          : 'Cần mở bằng HTTPS (npm run dev:https) để điện thoại cho phép dùng Cam trước!',
        'simulator'
      );
      return false;
    }

    try {
      onStatus('Đang mở Cam trước...', 'simulator');
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
      } catch {
        // Fallback if device rejects ideal constraints
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      videoEl = previewVideoElement;
      videoEl.setAttribute('playsinline', 'true');
      videoEl.muted = true;
      videoEl.srcObject = mediaStream;
      await videoEl.play();

      onStatus('Đang tải mô hình nhận diện bàn tay...', 'webcam');
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm'
      );

      try {
        handLandmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
        });
      } catch {
        // Mobile browsers often reject secondary WebGL GPU delegates alongside Three.js
        handLandmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
        });
      }

      webcamActive = true;
      prevWristX = null;
      lastGestureSent = '';
      onStatus(
        'Đã bật Cam trước nhận diện cử chỉ tay!',
        'webcam'
      );
      return true;
    } catch (err: unknown) {
      stopWebcam();
      const errName = err instanceof Error ? err.name : '';
      const errMsg = err instanceof Error ? err.message : '';
      const reason =
        errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
          ? 'Không tìm thấy Camera'
          : errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Chưa cấp quyền Camera trên trình duyệt'
          : errName === 'NotReadableError'
          ? 'Camera đang bị ứng dụng khác chiếm dụng'
          : `Lỗi Camera (${errName || errMsg || 'không xác định'})`;
      onStatus(`${reason} — đang dùng chế độ Giả lập`, 'simulator');
      return false;
    }
  }

  function update(dt: number): void {
    if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) {
      onWave(-4.5 * dt);
      onPoseVisual('WAVE', -1.8);
    }
    if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) {
      onWave(4.5 * dt);
      onPoseVisual('WAVE', 1.8);
    }

    if (webcamActive && handLandmarker && videoEl && videoEl.readyState >= 2) {
      const now = performance.now();
      if (videoEl.currentTime !== lastVideoTime) {
        lastVideoTime = videoEl.currentTime;
        const result = handLandmarker.detectForVideo(videoEl, now);
        if (result?.landmarks?.length > 0) {
          classifyHandLandmarks(result.landmarks[0], now);
        } else {
          prevWristX = null;
        }
      }
    }
  }

  return {
    update,
    toggleWebcam,
    stopWebcam,
    isWebcamActive: () => webcamActive,
    triggerFist: () => triggerFist('Nút bấm'),
    triggerOpenFive: () => triggerOpenFive('Nút bấm'),
    triggerPinchOpen: () => triggerPinchOpen('Nút bấm'),
    triggerPinchClose: () => triggerPinchClose('Nút bấm'),
    triggerWave: (dir: number) => triggerWave(dir, 'Nút bấm'),
    setPinchOpenState: (isOpen: boolean) => {
      pinchOpenState = isOpen;
    },
    dispose: () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      stopWebcam();
    },
  };
}

