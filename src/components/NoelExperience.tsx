'use client';

import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createChristmasScene } from '../scene/christmasScene';
import {
  type BaseMode,
  type PhotoFrameManager,
  createPhotoFrameManager,
} from '../scene/photoFrames';
import {
  type GestureController,
  type GestureInputMode,
  createGestureController,
} from '../gestures/gestureController';
import {
  type GesturePoseName,
  createVirtualHandVisualizer,
} from '../ui/virtualHandHud';
import {
  type ChristmasChime,
  createChristmasChime,
} from '../audio/christmasChime';

const IDLE_SPIN_SPEED = 0.14;

const POSE_LABELS: Record<GesturePoseName, string> = {
  FIST: 'Nắm tay (Cú đấm)',
  OPEN_FIVE: 'Xòe 5 ngón',
  PINCH_OPEN: 'Trỏ & Cái: MỞ',
  PINCH_CLOSE: 'Trỏ & Cái: KHÉP',
  WAVE: 'Quơ tay xoay cây',
  IDLE: 'Sẵn sàng',
};

export default function NoelExperience() {
  const sceneContainerRef = useRef<HTMLDivElement | null>(null);
  const handCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);

  const gestureCtrlRef = useRef<GestureController | null>(null);
  const photoMgrRef = useRef<PhotoFrameManager | null>(null);
  const chimeRef = useRef<ChristmasChime | null>(null);
  const lastNearestTextRef = useRef('');
  const lastSnowmanTextRef = useRef('');

  const [mode, setMode] = useState<GestureInputMode>('simulator');
  const [statusText, setStatusText] = useState(
    'Sẵn sàng! Dùng bàn phím bên dưới để giả lập cử chỉ tay.'
  );
  const [nearestInfo, setNearestInfo] = useState(
    'Ảnh gần nhất: #1 — Đêm Giáng Sinh An Lành'
  );
  const [snowmanInfo, setSnowmanInfo] = useState(
    '⛄ Tuyết đang rơi nhẹ... sắp gom thành người tuyết'
  );
  const [handPoseLabel, setHandPoseLabel] = useState('Sẵn sàng');
  const [activeBtn, setActiveBtn] = useState('');
  const [soundOn, setSoundOn] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamLoading, setWebcamLoading] = useState(false);
  const [panelVisible, setPanelVisible] = useState(true);

  useEffect(() => {
    const container = sceneContainerRef.current;
    const handCanvas = handCanvasRef.current;
    if (!container || !handCanvas) return;

    const christmas = createChristmasScene(container);
    const photoManager = createPhotoFrameManager(
      christmas.scene,
      christmas.treeGroup,
      christmas.camera
    );
    const handViz = createVirtualHandVisualizer(handCanvas);
    const chime = createChristmasChime();

    photoMgrRef.current = photoManager;
    chimeRef.current = chime;

    let baseMode: BaseMode = 'NORMAL';
    let waveSpinVelocity = 0;

    const gestureController = createGestureController({
      onWave: (impulse) => {
        waveSpinVelocity = THREE.MathUtils.clamp(
          waveSpinVelocity + impulse * 1.35,
          -7.5,
          7.5
        );
        setActiveBtn(impulse < 0 ? 'btn-wave-left' : 'btn-wave-right');
      },
      onFist: () => {
        baseMode = 'NORMAL';
        photoManager.closeZoomedPhoto();
        waveSpinVelocity *= 0.25;
        chime.playFist();
        setActiveBtn('btn-fist');
      },
      onOpenFive: () => {
        baseMode = 'GALLERY';
        photoManager.closeZoomedPhoto();
        chime.playOpenFive();
        setActiveBtn('btn-open-five');
      },
      onPinchOpen: () => {
        photoManager.openNearestPhoto();
        chime.playPinchOpen();
        setActiveBtn('btn-pinch-open');
      },
      onPinchClose: () => {
        photoManager.closeZoomedPhoto();
        chime.playPinchClose();
        setActiveBtn('btn-pinch-close');
      },
      onPoseVisual: (poseName, waveVel) => {
        handViz.setPose(poseName, waveVel);
        setHandPoseLabel(POSE_LABELS[poseName] || 'Sẵn sàng');
      },
      onStatus: (text, newMode) => {
        setStatusText(text);
        setMode(newMode);
      },
    });

    gestureCtrlRef.current = gestureController;

    const clock = new THREE.Clock();
    let rafId = 0;

    // Pointer tap/click on 3D photo frames (works with both touch on mobile and mouse click)
    const domEl = christmas.renderer.domElement;
    let pointerDownInfo: { x: number; y: number; id: number } | null = null;

    function toNdc(clientX: number, clientY: number): { x: number; y: number } {
      const rect = domEl.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
      };
    }

    function handlePointerDown(e: PointerEvent): void {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pointerDownInfo = { x: e.clientX, y: e.clientY, id: e.pointerId };
    }

    function handlePointerUp(e: PointerEvent): void {
      if (!pointerDownInfo || pointerDownInfo.id !== e.pointerId) return;
      const moved = Math.hypot(
        e.clientX - pointerDownInfo.x,
        e.clientY - pointerDownInfo.y
      );
      pointerDownInfo = null;

      // Ignore drag gestures used for OrbitControls rotation
      if (moved > 8) return;

      const ndc = toNdc(e.clientX, e.clientY);
      const hitIndex = photoManager.pickFrameAtNdc(ndc.x, ndc.y);
      const currentStatus = photoManager.getStatus();
      const currentlyZoomed = currentStatus.zoomedIndex;

      if (currentlyZoomed !== -1) {
        if (baseMode === 'GALLERY' && hitIndex !== -1 && hitIndex !== currentlyZoomed) {
          const opened = photoManager.openPhotoByIndex(hitIndex);
          if (opened) {
            gestureController.setPinchOpenState(true);
            chime.playPinchOpen();
            handViz.setPose('PINCH_OPEN', 0);
            setHandPoseLabel(POSE_LABELS.PINCH_OPEN);
            setActiveBtn('btn-pinch-open');
            setStatusText(`[Chạm ảnh] Mở ảnh #${hitIndex + 1} — ${opened.title}`);
          }
          return;
        }

        if (hitIndex !== currentlyZoomed) {
          photoManager.closeZoomedPhoto();
          gestureController.setPinchOpenState(false);
          chime.playPinchClose();
          handViz.setPose('PINCH_CLOSE', 0);
          setHandPoseLabel(POSE_LABELS.PINCH_CLOSE);
          setActiveBtn('btn-pinch-close');
          setStatusText('[Chạm ra ngoài] Đóng ảnh');
        }
        return;
      }

      if (hitIndex !== -1) {
        const opened = photoManager.openPhotoByIndex(hitIndex);
        if (opened) {
          gestureController.setPinchOpenState(true);
          chime.playPinchOpen();
          handViz.setPose('PINCH_OPEN', 0);
          setHandPoseLabel(POSE_LABELS.PINCH_OPEN);
          setActiveBtn('btn-pinch-open');
          setStatusText(`[Chạm ảnh] Mở ảnh #${hitIndex + 1} — ${opened.title}`);
        }
      }
    }

    function handlePointerMove(e: PointerEvent): void {
      if (e.pointerType !== 'mouse') return;
      const ndc = toNdc(e.clientX, e.clientY);
      const hitIndex = photoManager.pickFrameAtNdc(ndc.x, ndc.y);
      domEl.style.cursor = hitIndex !== -1 ? 'pointer' : 'grab';
    }

    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointermove', handlePointerMove);

    function animate() {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      gestureController.update(dt);

      const frameStatus = photoManager.getStatus();
      const isZoomed = frameStatus.zoomedIndex !== -1;
      const baseSpin = isZoomed ? 0 : IDLE_SPIN_SPEED;
      christmas.treeGroup.rotation.y += (baseSpin + waveSpinVelocity) * dt;
      waveSpinVelocity *= Math.exp(-2.8 * dt);

      christmas.updateEnvironment(elapsed, dt);
      photoManager.update(dt, elapsed, baseMode);
      handViz.draw(dt);

      let nextInfo: string;
      if (isZoomed) {
        nextInfo = `Đang mở ảnh #${frameStatus.zoomedIndex + 1} — ${frameStatus.zoomedTitle} (Nhấn C / ↓ để đóng)`;
      } else if (baseMode === 'GALLERY') {
        nextInfo = `Đang hiển thị toàn bộ ${frameStatus.total} ảnh • Gần nhất: #${frameStatus.nearestIndex + 1} — ${frameStatus.nearestTitle}`;
      } else {
        nextInfo = `Ảnh gần nhất: #${frameStatus.nearestIndex + 1} — ${frameStatus.nearestTitle} (Nhấn O / ↑ để mở)`;
      }

      if (nextInfo !== lastNearestTextRef.current) {
        lastNearestTextRef.current = nextInfo;
        setNearestInfo(nextInfo);
      }

      const smStatus = christmas.getSnowmanStatus();
      let nextSnowmanInfo: string;
      if (smStatus.builtCount >= smStatus.totalCount) {
        nextSnowmanInfo = `⛄ Đã tạo hoàn thiện ${smStatus.builtCount}/${smStatus.totalCount} người tuyết từ tuyết rơi`;
      } else if (smStatus.activeSnowmanIndex !== -1) {
        const pct = Math.min(
          99,
          Math.floor((smStatus.activeProgress * 100) / 5) * 5
        );
        nextSnowmanInfo = `⛄ Người tuyết #${smStatus.activeSnowmanIndex + 1}/${smStatus.totalCount} (${pct}%) — ${smStatus.activeStageLabel}`;
      } else if (!smStatus.isOnline) {
        nextSnowmanInfo = `⛄ Đang tạm dừng tạo người tuyết (${smStatus.builtCount}/${smStatus.totalCount}) — Offline`;
      } else if (smStatus.builtCount === 0) {
        nextSnowmanInfo = '⛄ Tuyết đang rơi nhẹ... sắp gom thành người tuyết';
      } else {
        nextSnowmanInfo = `⛄ Đã hoàn thiện ${smStatus.builtCount}/${smStatus.totalCount} người tuyết — tuyết đang tích tụ tiếp...`;
      }

      if (nextSnowmanInfo !== lastSnowmanTextRef.current) {
        lastSnowmanTextRef.current = nextSnowmanInfo;
        setSnowmanInfo(nextSnowmanInfo);
      }

      christmas.controls.update();
      christmas.renderer.render(christmas.scene, christmas.camera);
    }

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointermove', handlePointerMove);
      gestureController.dispose();
      christmas.dispose();
      gestureCtrlRef.current = null;
      photoMgrRef.current = null;
      chimeRef.current = null;
    };
  }, []);

  async function handlePhotoUpload(
    e: ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const files = e.target.files;
    if (!files?.length || !photoMgrRef.current) return;
    const count = await photoMgrRef.current.loadUserPhotos(files);
    if (count > 0) {
      setStatusText(`Đã gắn ${count} ảnh của bạn lên cây thông Noel!`);
    }
    e.target.value = '';
  }

  function handleSoundToggle(): void {
    if (!chimeRef.current) return;
    setSoundOn(chimeRef.current.toggle());
  }

  async function handleWebcamToggle(): Promise<void> {
    if (!gestureCtrlRef.current || !webcamVideoRef.current) return;
    setWebcamLoading(true);
    // Keep video element rendered (not display:none) while starting stream on mobile Safari/Chrome
    if (!webcamActive) setWebcamActive(true);
    const active = await gestureCtrlRef.current.toggleWebcam(
      webcamVideoRef.current
    );
    setWebcamLoading(false);
    setWebcamActive(active);
  }

  return (
    <>
      <div id="scene-container" ref={sceneContainerRef} />

      <header className="hud-top">
        <div className="brand-card glass">
          <div className="brand-row">
            <span className={`badge-mode ${mode === 'webcam' ? 'webcam' : ''}`}>
              {mode === 'webcam' ? 'WEBCAM AI' : 'GIẢ LẬP PHÍM'}
            </span>
            <h1>Cây Thông Noel 3D</h1>
          </div>
          <p className="status-line">{statusText}</p>
          <p className="nearest-line">{nearestInfo}</p>
          <p className="snowman-line">{snowmanInfo}</p>
        </div>

        <div className="action-bar">
          <label
            className="btn btn-gold"
            htmlFor="photo-upload"
            title="Tải ảnh của bạn lên khung ảnh trên cây thông"
          >
            <span>🖼️</span> Thêm ảnh của bạn
          </label>
          <input
            id="photo-upload"
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={handlePhotoUpload}
          />

          <button
            className={`btn glass ${soundOn ? 'active-toggle' : ''}`}
            type="button"
            onClick={handleSoundToggle}
          >
            <span>🔔</span> {soundOn ? 'Chuông: Bật' : 'Chuông: Tắt'}
          </button>

          <button
            className={`btn glass ${webcamActive ? 'active-toggle' : ''}`}
            type="button"
            disabled={webcamLoading}
            onClick={handleWebcamToggle}
          >
            <span>📷</span> {webcamActive ? 'Tắt Webcam' : 'Bật Webcam'}
          </button>

          <button
            className="btn glass"
            type="button"
            onClick={() => setPanelVisible((v) => !v)}
          >
            <span>⌨️</span> {panelVisible ? 'Ẩn bảng phím' : 'Hiện bảng phím'}
          </button>
        </div>
      </header>

      <div className={`webcam-preview glass ${webcamActive ? '' : 'hidden'}`}>
        <video ref={webcamVideoRef} autoPlay playsInline muted />
        <span className="webcam-label">Webcam đang bật</span>
      </div>

      <aside
        className={`simulator-panel glass ${panelVisible ? '' : 'collapsed'}`}
      >
        <div className="hand-preview">
          <canvas
            id="hand-canvas"
            ref={handCanvasRef}
            width={128}
            height={128}
          />
          <div className="hand-caption">{handPoseLabel}</div>
        </div>

        <div className="controls-grid">
          <div className="panel-title">
            <strong>Giả lập cử chỉ tay bằng bàn phím</strong>
            <span className="hint">Bấm phím hoặc click trực tiếp</span>
          </div>

          <div className="gesture-buttons">
            <button
              className={`gesture-btn ${activeBtn === 'btn-wave-left' ? 'active' : ''}`}
              type="button"
              onClick={() => gestureCtrlRef.current?.triggerWave(-2.2)}
            >
              <kbd>←</kbd> <kbd>A</kbd>
              <div className="g-info">
                <strong>Quơ tay trái</strong>
                <span>Xoay cây ngược chiều</span>
              </div>
            </button>

            <button
              className={`gesture-btn ${activeBtn === 'btn-wave-right' ? 'active' : ''}`}
              type="button"
              onClick={() => gestureCtrlRef.current?.triggerWave(2.2)}
            >
              <kbd>→</kbd> <kbd>D</kbd>
              <div className="g-info">
                <strong>Quơ tay phải</strong>
                <span>Xoay cây thuận chiều</span>
              </div>
            </button>

            <button
              className={`gesture-btn ${activeBtn === 'btn-fist' ? 'active' : ''}`}
              type="button"
              onClick={() => gestureCtrlRef.current?.triggerFist()}
            >
              <kbd>Space</kbd> <kbd>1</kbd>
              <div className="g-info">
                <strong>Nắm tay (Cú đấm)</strong>
                <span>Cây thông như thường</span>
              </div>
            </button>

            <button
              className={`gesture-btn ${activeBtn === 'btn-open-five' ? 'active' : ''}`}
              type="button"
              onClick={() => gestureCtrlRef.current?.triggerOpenFive()}
            >
              <kbd>5</kbd> <kbd>G</kbd>
              <div className="g-info">
                <strong>Xòe tay 5 ngón</strong>
                <span>Show tất cả ảnh trên MH</span>
              </div>
            </button>

            <button
              className={`gesture-btn ${activeBtn === 'btn-pinch-open' ? 'active' : ''}`}
              type="button"
              onClick={() => gestureCtrlRef.current?.triggerPinchOpen()}
            >
              <kbd>O</kbd> <kbd>↑</kbd>
              <div className="g-info">
                <strong>Trỏ &amp; Cái: MỞ</strong>
                <span>Mở ảnh gần nhất</span>
              </div>
            </button>

            <button
              className={`gesture-btn ${activeBtn === 'btn-pinch-close' ? 'active' : ''}`}
              type="button"
              onClick={() => gestureCtrlRef.current?.triggerPinchClose()}
            >
              <kbd>C</kbd> <kbd>↓</kbd>
              <div className="g-info">
                <strong>Trỏ &amp; Cái: KHÉP</strong>
                <span>
                  Đóng ảnh (hoặc <kbd>F</kbd>)
                </span>
              </div>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

