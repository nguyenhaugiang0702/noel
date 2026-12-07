/**
 * Unified Hand Gesture Controller supporting:
 * 1. Full Keyboard Simulation (active by default when no webcam is present)
 * 2. Optional Real Webcam Hand Tracking via @mediapipe/tasks-vision
 */
export function createGestureController(callbacks) {
  const {
    onWave,       // (directionImpulse) => void
    onFist,       // () => void
    onOpenFive,   // () => void
    onPinchOpen,  // () => void
    onPinchClose, // () => void
    onPoseVisual, // (poseName, waveVel) => void
    onStatus,     // (text, mode) => void
  } = callbacks;

  const heldKeys = new Set();
  let pinchOpenState = false;
  let webcamActive = false;
  let videoEl = null;
  let handLandmarker = null;
  let mediaStream = null;
  let lastVideoTime = -1;
  let prevWristX = null;
  let lastGestureSent = '';
  let gestureCooldownUntil = 0;

  function triggerFist(source = 'Phím') {
    pinchOpenState = false;
    onFist();
    onPoseVisual('FIST', 0);
    onStatus(`[${source}] Nắm tay (Cú đấm) → Cây thông trở lại bình thường`, 'simulator');
  }

  function triggerOpenFive(source = 'Phím') {
    onOpenFive();
    onPoseVisual('OPEN_FIVE', 0);
    onStatus(`[${source}] Xòe 5 ngón → Hiển thị tất cả ảnh lên màn hình`, 'simulator');
  }

  function triggerPinchOpen(source = 'Phím') {
    pinchOpenState = true;
    onPinchOpen();
    onPoseVisual('PINCH_OPEN', 0);
    onStatus(`[${source}] Ngón trỏ & cái MỞ → Mở ảnh gần nhất`, 'simulator');
  }

  function triggerPinchClose(source = 'Phím') {
    pinchOpenState = false;
    onPinchClose();
    onPoseVisual('PINCH_CLOSE', 0);
    onStatus(`[${source}] Ngón trỏ & cái KHÉP → Đóng ảnh`, 'simulator');
  }

  function triggerWave(dir, source = 'Phím') {
    onWave(dir);
    onPoseVisual('WAVE', dir * 2.5);
    onStatus(
      `[${source}] Quơ tay ${dir < 0 ? 'trái' : 'phải'} → Xoay cây thông`,
      webcamActive ? 'webcam' : 'simulator'
    );
  }

  // =============================================
  // KEYBOARD SIMULATOR (Giả lập thành phím)
  // =============================================
  function handleKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

    const code = e.code;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(code)) {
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

  function handleKeyUp(e) {
    heldKeys.delete(e.code);
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);

  // =============================================
  // OPTIONAL MEDIAPIPE WEBCAM HAND TRACKING
  // =============================================
  function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function classifyHandLandmarks(lm, nowMs) {
    const wrist = lm[0];
    const middleMcp = lm[9];
    const palmSize = Math.max(0.05, dist2D(wrist, middleMcp));

    // Check wrist horizontal wave velocity
    if (prevWristX !== null) {
      const dx = wrist.x - prevWristX;
      if (Math.abs(dx) > 0.018) {
        // Webcam is mirrored visually, invert dx so waving right spins naturally
        const impulse = THREE_CLAMP(-dx * 42, -3.5, 3.5);
        onWave(impulse);
        onPoseVisual('WAVE', impulse * 1.4);
      }
    }
    prevWristX = wrist.x;

    // Determine which fingers are extended (tip farther from wrist than PIP joint)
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

    // 1. Fist: all fingers curled
    if (extendedCount === 0 || (!indexExt && !middleExt && !ringExt && !pinkyExt && !thumbExt)) {
      if (lastGestureSent !== 'FIST') {
        lastGestureSent = 'FIST';
        gestureCooldownUntil = nowMs + 350;
        triggerFist('Webcam');
      }
      return;
    }

    // 2. Open 5 fingers: all 5 extended
    if (thumbExt && indexExt && middleExt && ringExt && pinkyExt) {
      if (lastGestureSent !== 'OPEN_FIVE') {
        lastGestureSent = 'OPEN_FIVE';
        gestureCooldownUntil = nowMs + 450;
        triggerOpenFive('Webcam');
      }
      return;
    }

    // 3. Index + Thumb Open/Close detection (when middle/ring/pinky are not all spread)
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

  function THREE_CLAMP(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  async function toggleWebcam(previewVideoElement) {
    if (webcamActive) {
      stopWebcam();
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onStatus('Trình duyệt không hỗ trợ Webcam — đang dùng Giả lập phím', 'simulator');
      return false;
    }

    try {
      onStatus('Đang kiểm tra Webcam...', 'simulator');
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });

      videoEl = previewVideoElement;
      videoEl.srcObject = mediaStream;
      await videoEl.play();

      onStatus('Đang tải mô hình nhận diện bàn tay...', 'webcam');
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      handLandmarker = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
      });

      webcamActive = true;
      prevWristX = null;
      lastGestureSent = '';
      onStatus('Đã bật Webcam nhận diện cử chỉ tay! (Vẫn hỗ trợ phím)', 'webcam');
      return true;
    } catch (err) {
      stopWebcam();
      const reason =
        err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError'
          ? 'Không tìm thấy Webcam trên PC'
          : err?.name === 'NotAllowedError'
          ? 'Chưa cấp quyền Webcam'
          : 'Không thể khởi động Webcam';
      onStatus(`${reason} — đang dùng chế độ Giả lập phím`, 'simulator');
      return false;
    }
  }

  function stopWebcam() {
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

  function update(dt) {
    // Continuous wave rotation while ArrowLeft/ArrowRight or A/D are held
    if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) {
      onWave(-4.5 * dt);
      onPoseVisual('WAVE', -1.8);
    }
    if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) {
      onWave(4.5 * dt);
      onPoseVisual('WAVE', 1.8);
    }

    // Webcam detection loop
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
    triggerWave: (dir) => triggerWave(dir, 'Nút bấm'),
    dispose: () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      stopWebcam();
    },
  };
}

