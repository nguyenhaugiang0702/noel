'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import {
  type ChristmasSceneHandle,
  createChristmasScene,
} from '../scene/christmasScene';
import {
  type BaseMode,
  type PhotoFrameManager,
  createPhotoFrameManager,
} from '../scene/photoFrames';
import {
  type WishLanternManager,
  createWishLanternManager,
} from '../scene/wishLanterns';
import {
  type ChristmasChime,
  createChristmasChime,
} from '../audio/christmasChime';
import {
  AUDIO_TRACKS_ENDPOINT,
  type BackgroundMusicController,
  createBackgroundMusic,
} from '../audio/backgroundMusic';
import {
  COMMON_LABELS,
  COUPLE_EXPERIENCE_LABELS,
  HUD_LABELS,
  MODAL_LABELS,
  SOUND_ENTRY_OVERLAY,
} from '../config/labelConst';
import {
  type CoupleRoomSummary,
  type RoomApiResponse,
  type WishItem,
} from '../lib/wishTypes';
import {
  hasCompletedTour,
  hasFiredFireworksForRoom,
  hasReadWish,
  markFireworksFiredForRoom,
  markTourCompleted,
  markWishRead,
} from '../lib/wishReadProgress';
import OnboardingTour from './OnboardingTour';
import {
  type AdminDeleteScope,
  AdminWishesModal,
  CoupleCreatorModal,
  type FireworksPreviewPayload,
  FireworksTestModal,
  RoomLockOverlay,
  RoomShareModal,
  TreePhotoUploadModal,
  WishComposerModal,
  WishReaderModal,
  computeDaysTogether,
} from './WishModals';
import {
  AUDIO_CONFIG,
  COUPLE_MEDIA_CONFIG,
  SCENE_CAMERA_CONFIG,
  WISH_TEXT_LIMITS,
} from '../config/constants';
import CursorSnowEffect from './CursorSnowEffect';

const IDLE_SPIN_SPEED = SCENE_CAMERA_CONFIG.treeIdleSpinSpeed;

interface LockedRoomMeta {
  slug: string;
  lockReason: 'time' | 'passcode';
  senderName: string;
  receiverName: string;
  title: string | null;
  unlockAt: string | null;
}

export interface NoelExperienceProps {
  roomSlug?: string;
  adminToken?: string;
}

export default function NoelExperience({
  roomSlug,
  adminToken,
}: NoelExperienceProps) {
  const isCoupleRoom = Boolean(roomSlug);
  const isAdmin = Boolean(adminToken);

  const sceneContainerRef = useRef<HTMLDivElement | null>(null);
  const christmasRef = useRef<ChristmasSceneHandle | null>(null);
  const photoMgrRef = useRef<PhotoFrameManager | null>(null);
  const wishMgrRef = useRef<WishLanternManager | null>(null);
  const chimeRef = useRef<ChristmasChime | null>(null);
  const bgmRef = useRef<BackgroundMusicController | null>(null);
  const hasCustomRoomAudioRef = useRef(false);
  const userMutedRef = useRef(false);
  const overlayTimerRef = useRef<number | null>(null);

  const [soundOn, setSoundOn] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [trackCount, setTrackCount] = useState(0);
  const [photoLayoutMode, setPhotoLayoutMode] = useState<BaseMode>('NORMAL');
  const photoLayoutModeRef = useRef<BaseMode>('NORMAL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const hudMenuRef = useRef<HTMLDivElement | null>(null);
  const [showSoundOverlay, setShowSoundOverlay] = useState(true);
  const [overlayClosing, setOverlayClosing] = useState(false);

  // Wishes & Couple Room state
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const [wishes, setWishes] = useState<WishItem[]>([]);
  const [coupleRoom, setCoupleRoom] = useState<CoupleRoomSummary | null>(null);
  const [roomPhotosReady, setRoomPhotosReady] = useState(!isCoupleRoom);
  const [roomPhotoLoadProgress, setRoomPhotoLoadProgress] = useState<{
    loaded: number;
    total: number;
  } | null>(null);
  const photoLoadSeqRef = useRef(0);
  const [lockedMeta, setLockedMeta] = useState<LockedRoomMeta | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Modal controls
  const [showWishComposer, setShowWishComposer] = useState(false);
  const [showCoupleCreator, setShowCoupleCreator] = useState(false);
  const [hideCoupleModalForFireworks, setHideCoupleModalForFireworks] =
    useState(false);
  const restoreCoupleModalAfterFireworksRef = useRef(false);
  const [showPhotoUploader, setShowPhotoUploader] = useState(false);
  const [showFireworksTest, setShowFireworksTest] = useState(false);
  const [showRoomShare, setShowRoomShare] = useState(false);
  const [showAdminManager, setShowAdminManager] = useState(false);
  const [deletingWishId, setDeletingWishId] = useState<string | null>(null);
  const [readingWishId, setReadingWishId] = useState<string | null>(null);
  const [hasFiredFireworks, setHasFiredFireworks] = useState(false);
  const [hasReadPrimaryWish, setHasReadPrimaryWish] = useState(false);
  const [fireworksRunning, setFireworksRunning] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const tourAutoCheckedRef = useRef(false);

  // Hydrate local fireworks & read-wish flags on client mount or when room/wishes update
  useEffect(() => {
    if (!roomSlug) {
      setHasFiredFireworks(false);
      setHasReadPrimaryWish(false);
      return;
    }
    setHasFiredFireworks(hasFiredFireworksForRoom(roomSlug));
    const firstId = wishes[0]?.id;
    setHasReadPrimaryWish(Boolean(firstId && hasReadWish(firstId)));
  }, [roomSlug, wishes, readingWishId]);

  // Auto-open step-by-step onboarding tour once for first-time visitors (skippable anytime)
  useEffect(() => {
    if (tourAutoCheckedRef.current) return;
    if (showSoundOverlay || lockedMeta || roomError || fireworksRunning) return;
    if (isCoupleRoom && (!coupleRoom || !roomPhotosReady)) return;
    if (
      readingWishId ||
      showWishComposer ||
      showCoupleCreator ||
      showPhotoUploader ||
      showFireworksTest ||
      showRoomShare ||
      showAdminManager
    ) {
      return;
    }

    const scope: 'public' | 'couple' = isCoupleRoom ? 'couple' : 'public';
    tourAutoCheckedRef.current = true;
    if (hasCompletedTour(scope)) return;

    const delayMs = isCoupleRoom ? 1100 : 520;
    const timer = window.setTimeout(() => {
      setMobileMenuOpen(false);
      setShowTour(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    showSoundOverlay,
    lockedMeta,
    roomError,
    fireworksRunning,
    isCoupleRoom,
    coupleRoom,
    roomPhotosReady,
    readingWishId,
    showWishComposer,
    showCoupleCreator,
    showPhotoUploader,
    showFireworksTest,
    showRoomShare,
    showAdminManager,
  ]);

  const applyUnlockedRoomData = useCallback(
    (room: CoupleRoomSummary, roomWishes: WishItem[]) => {
      setLockedMeta(null);
      setRoomError(null);
      setCoupleRoom(room);
      setWishes(roomWishes);

      wishMgrRef.current?.setWishes(roomWishes, 'couple');

      const loadSeq = ++photoLoadSeqRef.current;
      if (room.photoUrls.length > 0 && photoMgrRef.current) {
        setRoomPhotosReady(false);
        setRoomPhotoLoadProgress({
          loaded: 0,
          total: room.photoUrls.length,
        });
        photoMgrRef.current
          .loadRemotePhotos(room.photoUrls, (loaded, total) => {
            if (photoLoadSeqRef.current === loadSeq) {
              setRoomPhotoLoadProgress({ loaded, total });
            }
          })
          .catch(() => {})
          .finally(() => {
            if (photoLoadSeqRef.current !== loadSeq) return;
            // Wait one animation frame after rebuildFrames so all textures paint onto the tree first
            requestAnimationFrame(() => {
              if (photoLoadSeqRef.current !== loadSeq) return;
              setRoomPhotoLoadProgress(null);
              setRoomPhotosReady(true);
            });
          });
      } else {
        setRoomPhotoLoadProgress(null);
        setRoomPhotosReady(true);
      }

      if (room.audioUrl && bgmRef.current) {
        hasCustomRoomAudioRef.current = true;
        setTrackCount(1);
        setTrackIndex(0);
        void bgmRef.current.setTracks([room.audioUrl]).then((playing) => {
          if (!userMutedRef.current && playing) {
            setSoundOn(true);
          }
        });
      }
    },
    []
  );

  const loadRoomData = useCallback(async () => {
    if (!roomSlug) return;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomSlug)}`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as RoomApiResponse & { error?: string };

      if (data.configured === false) {
        setSupabaseConfigured(false);
        setRoomError(
          data.error ||
            'Chưa cấu hình khóa Supabase trong .env.local nên chưa thể tải phòng cặp đôi.'
        );
        return;
      }

      if (!res.ok || data.notFound) {
        setRoomError(
          data.error || 'Không tìm thấy không gian Noel cặp đôi này.'
        );
        return;
      }

      if (data.locked) {
        photoLoadSeqRef.current += 1;
        setCoupleRoom(null);
        setRoomPhotosReady(false);
        setRoomPhotoLoadProgress(null);
        setWishes([]);
        wishMgrRef.current?.setWishes([], 'couple');
        setLockedMeta({
          slug: data.room.slug,
          lockReason: data.lockReason,
          senderName: data.room.senderName,
          receiverName: data.room.receiverName,
          title: data.room.title,
          unlockAt: data.room.unlockAt,
        });
        return;
      }

      applyUnlockedRoomData(data.room, data.wishes);
    } catch {
      setRoomError('Không thể kết nối máy chủ để tải không gian Noel.');
    }
  }, [roomSlug, applyUnlockedRoomData]);

  const loadPublicWishes = useCallback(async () => {
    try {
      const res = await fetch('/api/public-wishes', { cache: 'no-store' });
      const data = (await res.json()) as {
        configured?: boolean;
        wishes?: WishItem[];
      };

      const isConfigured = data.configured !== false;
      setSupabaseConfigured(isConfigured);

      const loaded = Array.isArray(data.wishes) ? data.wishes : [];

      setWishes(loaded);
      wishMgrRef.current?.setWishes(loaded, 'public');
    } catch {
      setWishes([]);
      wishMgrRef.current?.setWishes([], 'public');
    }
  }, []);

  useEffect(() => {
    const container = sceneContainerRef.current;
    if (!container) return;

    const christmas = createChristmasScene(container);
    const photoManager = createPhotoFrameManager(
      christmas.scene,
      christmas.treeGroup,
      christmas.camera
    );
    const wishManager = createWishLanternManager(
      christmas.scene,
      christmas.camera
    );
    let disposed = false;
    let pausedByVisibility = false;

    const chime = createChristmasChime();
    const bgm = createBackgroundMusic([], undefined, (index) => {
      if (!disposed) setTrackIndex(index);
    });

    christmasRef.current = christmas;
    photoMgrRef.current = photoManager;
    wishMgrRef.current = wishManager;
    chimeRef.current = chime;
    bgmRef.current = bgm;
    hasCustomRoomAudioRef.current = false;

    fetch(AUDIO_TRACKS_ENDPOINT, { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ tracks?: unknown }>) : null))
      .then((data) => {
        if (
          disposed ||
          hasCustomRoomAudioRef.current ||
          !data ||
          !Array.isArray(data.tracks)
        ) {
          return;
        }
        const loaded = data.tracks.filter(
          (item): item is string => typeof item === 'string' && item.length > 0
        );
        setTrackCount(loaded.length);
        void bgm.setTracks(loaded).then((playing) => {
          if (!disposed && !userMutedRef.current && playing) {
            setSoundOn(true);
          }
        });
      })
      .catch(() => {});

    function handleVisibilityChange(): void {
      if (disposed) return;
      if (document.hidden) {
        if (bgm.isPlaying()) {
          pausedByVisibility = true;
          bgm.pause();
        }
        return;
      }
      if (pausedByVisibility) {
        pausedByVisibility = false;
        if (!userMutedRef.current) {
          void bgm.play().then((started) => {
            if (!disposed && !userMutedRef.current) {
              chime.setEnabled(started, false);
              setSoundOn(started);
            }
          });
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    const clock = new THREE.Clock();
    let rafId = 0;

    // Pointer tap/click on 3D wish stars and 3D photo frames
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

      // Ignore drag gestures used for OrbitControls rotation & lock clicks during fireworks show
      if (moved > 8 || christmas.isFireworksActive()) return;

      const ndc = toNdc(e.clientX, e.clientY);
      const currentStatus = photoManager.getStatus();
      const currentlyZoomed = currentStatus.zoomedIndex;

      if (currentlyZoomed !== -1) {
        const hitIndex = photoManager.pickFrameAtNdc(ndc.x, ndc.y);
        if (hitIndex !== currentlyZoomed) {
          photoManager.closeZoomedPhoto();
          chime.playPinchClose();
        }
        return;
      }

      // 1. Check 3D Wish Stars first so tapping floating wishes feels responsive
      const hitWish = wishManager.pickWishAtNdc(ndc.x, ndc.y);
      if (hitWish) {
        wishManager.triggerWishOpenBurst(hitWish.id);
        chime.playWishOpen();
        setReadingWishId(hitWish.id);
        return;
      }

      // 2. Otherwise check 3D Photo Frames
      const hitIndex = photoManager.pickFrameAtNdc(ndc.x, ndc.y);
      if (hitIndex !== -1) {
        const opened = photoManager.openPhotoByIndex(hitIndex);
        if (opened) {
          chime.playPinchOpen();
        }
      }
    }

    function handlePointerMove(e: PointerEvent): void {
      if (e.pointerType !== 'mouse') return;
      const ndc = toNdc(e.clientX, e.clientY);
      const hitWish = wishManager.pickWishAtNdc(ndc.x, ndc.y);
      wishManager.setHoveredWishId(hitWish?.id ?? null);
      if (hitWish) {
        domEl.style.cursor = 'pointer';
        return;
      }
      const hitIndex = photoManager.pickFrameAtNdc(ndc.x, ndc.y);
      domEl.style.cursor = hitIndex !== -1 ? 'pointer' : 'grab';
    }

    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointermove', handlePointerMove);

    // Fetch initial wishes / couple room now that 3D managers are ready
    if (roomSlug) {
      loadRoomData();
    } else {
      loadPublicWishes();
    }

    function animate() {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      const frameStatus = photoManager.getStatus();
      const isZoomed = frameStatus.zoomedIndex !== -1;
      if (!isZoomed) {
        christmas.treeGroup.rotation.y += IDLE_SPIN_SPEED * dt;
      }

      christmas.updateEnvironment(elapsed, dt);
      photoManager.update(dt, elapsed, photoLayoutModeRef.current);
      wishManager.update(dt, elapsed);

      christmas.controls.update();
      christmas.renderer.render(christmas.scene, christmas.camera);
    }

    animate();

    return () => {
      disposed = true;
      photoLoadSeqRef.current += 1;
      cancelAnimationFrame(rafId);
      if (overlayTimerRef.current !== null) {
        window.clearTimeout(overlayTimerRef.current);
        overlayTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointermove', handlePointerMove);
      bgm.dispose();
      chime.dispose();
      wishManager.dispose();
      christmas.dispose();
      christmasRef.current = null;
      photoMgrRef.current = null;
      wishMgrRef.current = null;
      chimeRef.current = null;
      bgmRef.current = null;
      setSoundOn(false);
      setTrackIndex(0);
      setTrackCount(0);
    };
  }, [roomSlug, loadRoomData, loadPublicWishes]);

  async function handleApplyTreePhotos(files: File[]): Promise<void> {
    if (!files.length || !photoMgrRef.current) return;
    await photoMgrRef.current.loadUserPhotos(files);
  }

  function handleShowAllPhotos(): void {
    photoMgrRef.current?.closeZoomedPhoto();
    photoLayoutModeRef.current = 'GALLERY';
    setPhotoLayoutMode('GALLERY');
    setMobileMenuOpen(false);
    chimeRef.current?.playPinchOpen();
  }

  function handleReturnPhotosToTree(): void {
    photoMgrRef.current?.closeZoomedPhoto();
    photoLayoutModeRef.current = 'NORMAL';
    setPhotoLayoutMode('NORMAL');
    setMobileMenuOpen(false);
    chimeRef.current?.playPinchClose();
  }

  // Close HUD menu automatically when tapping outside it (keep open while tour highlights menu items)
  useEffect(() => {
    if (!mobileMenuOpen || showTour) return;
    function handleOutsidePointerDown(e: PointerEvent): void {
      if (
        hudMenuRef.current &&
        e.target instanceof Node &&
        !hudMenuRef.current.contains(e.target)
      ) {
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener('pointerdown', handleOutsidePointerDown);
    return () =>
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [mobileMenuOpen, showTour]);

  function handleEnterExperience(): void {
    if (overlayClosing) return;
    setOverlayClosing(true);
    userMutedRef.current = false;

    const chime = chimeRef.current;
    const bgm = bgmRef.current;
    chime?.setEnabled(true, true);

    if (bgm) {
      void bgm.play().then((started) => {
        if (!userMutedRef.current) {
          setSoundOn(started || Boolean(chimeRef.current?.isEnabled()));
        }
      });
    } else if (chime) {
      setSoundOn(true);
    }

    if (isCoupleRoom) {
      christmasRef.current?.startCinematicEntrance();
    }

    overlayTimerRef.current = window.setTimeout(() => {
      overlayTimerRef.current = null;
      setShowSoundOverlay(false);
      setOverlayClosing(false);
    }, AUDIO_CONFIG.overlayFadeOutMs);
  }

  const handleVoicePlayStateChange = useCallback((playing: boolean) => {
    bgmRef.current?.setVolumeMultiplier(
      playing ? COUPLE_MEDIA_CONFIG.bgmDuckMultiplier : 1
    );
  }, []);

  const coupleDaysTogether = useMemo(
    () =>
      coupleRoom?.anniversaryDate
        ? computeDaysTogether(coupleRoom.anniversaryDate)
        : null,
    [coupleRoom?.anniversaryDate]
  );

  const launchFireworksShow = useCallback(
    (payload: FireworksPreviewPayload, markRoomProgress: boolean) => {
      if (fireworksRunning) return;
      // Return any spread gallery photos back onto the tree so the sky stays unobstructed
      photoMgrRef.current?.closeZoomedPhoto();
      if (photoLayoutModeRef.current === 'GALLERY') {
        photoLayoutModeRef.current = 'NORMAL';
        setPhotoLayoutMode('NORMAL');
      }
      setMobileMenuOpen(false);
      if (markRoomProgress) {
        if (roomSlug) {
          markFireworksFiredForRoom(roomSlug);
          setHasFiredFireworks(true);
        }
        if (wishes[0]?.id) {
          markWishRead(wishes[0].id);
          setHasReadPrimaryWish(true);
        }
      }
      setFireworksRunning(true);
      if (!userMutedRef.current) {
        chimeRef.current?.setEnabled(true, false);
        // Gently lower BGM slightly during fireworks so launch whistles & booms pop clearly
        bgmRef.current?.setVolumeMultiplier(0.55);
      } else {
        chimeRef.current?.preloadFireworkSfx();
      }
      christmasRef.current?.triggerFireworks({
        daysTogether: payload.days,
        senderName: payload.senderName ?? null,
        receiverName: payload.receiverName ?? null,
        onLaunchSound: (kind) => {
          chimeRef.current?.playFireworkLaunch(kind === 'finale');
        },
        onBurstSound: (kind) => {
          if (kind === 'finale') {
            chimeRef.current?.playFireworkFinale();
          } else if (kind === 'heartDone') {
            chimeRef.current?.playFireworkHeartFlare();
          } else {
            chimeRef.current?.playFireworkPop();
          }
        },
        onFinished: () => {
          setFireworksRunning(false);
          bgmRef.current?.setVolumeMultiplier(1);
          if (restoreCoupleModalAfterFireworksRef.current) {
            restoreCoupleModalAfterFireworksRef.current = false;
            setHideCoupleModalForFireworks(false);
          }
        },
      });
    },
    [fireworksRunning, roomSlug, wishes]
  );

  const handleTriggerFireworks = useCallback(() => {
    launchFireworksShow(
      {
        days: coupleDaysTogether,
        senderName: coupleRoom?.senderName ?? null,
        receiverName: coupleRoom?.receiverName ?? null,
      },
      true
    );
  }, [
    coupleDaysTogether,
    coupleRoom?.receiverName,
    coupleRoom?.senderName,
    launchFireworksShow,
  ]);

  const handleTestFireworksLaunch = useCallback(
    (payload: FireworksPreviewPayload) => {
      launchFireworksShow(payload, false);
    },
    [launchFireworksShow]
  );

  const handlePreviewFireworksFromCoupleModal = useCallback(
    (payload: FireworksPreviewPayload) => {
      if (fireworksRunning) return;
      restoreCoupleModalAfterFireworksRef.current = true;
      setHideCoupleModalForFireworks(true);
      launchFireworksShow(payload, false);
    },
    [fireworksRunning, launchFireworksShow]
  );

  const handleStopFireworks = useCallback(() => {
    christmasRef.current?.stopFireworks();
    chimeRef.current?.stopFireworkSfx();
    bgmRef.current?.setVolumeMultiplier(1);
    setFireworksRunning(false);
    if (restoreCoupleModalAfterFireworksRef.current) {
      restoreCoupleModalAfterFireworksRef.current = false;
      setHideCoupleModalForFireworks(false);
    }
  }, []);

  const coupleAnniversaryText = useMemo(() => {
    if (!coupleRoom || coupleDaysTogether === null) return null;
    return COUPLE_EXPERIENCE_LABELS.anniversaryBadge(
      coupleRoom.senderName,
      coupleRoom.receiverName,
      coupleDaysTogether
    );
  }, [coupleRoom, coupleDaysTogether]);

  async function handleSoundToggle(): Promise<void> {
    const chime = chimeRef.current;
    const bgm = bgmRef.current;
    if (!chime || !bgm) return;

    if (soundOn) {
      userMutedRef.current = true;
      bgm.pause();
      chime.setEnabled(false);
      setSoundOn(false);
      return;
    }

    userMutedRef.current = false;
    await bgm.play();
    chime.setEnabled(true, true);
    setSoundOn(true);
  }

  async function handleNextTrack(): Promise<void> {
    const bgm = bgmRef.current;
    if (!bgm) return;

    userMutedRef.current = false;
    chimeRef.current?.setEnabled(true, false);
    const started = await bgm.nextTrack();
    if (!userMutedRef.current) {
      setSoundOn(started || Boolean(chimeRef.current?.isEnabled()));
    }
  }

  function handleWishCreated(wish: WishItem): void {
    setWishes((prev) =>
      [wish, ...prev].slice(0, WISH_TEXT_LIMITS.maxPublicWishesInScene)
    );
    wishMgrRef.current?.launchWish(wish);
    chimeRef.current?.playWishLaunch();
  }

  function applyLocalWishRemoval(wishId: string): void {
    wishMgrRef.current?.removeWish(wishId);
    setWishes((prev) => {
      const idx = prev.findIndex((w) => w.id === wishId);
      const nextList = prev.filter((w) => w.id !== wishId);
      if (readingWishId === wishId) {
        if (nextList.length === 0) {
          setReadingWishId(null);
        } else {
          const nextPick = nextList[Math.min(idx, nextList.length - 1)];
          setReadingWishId(nextPick?.id ?? null);
        }
      }
      return nextList;
    });
  }

  function applyLocalBulkWishRemoval(
    wishIds: string[],
    deletedScope?: AdminDeleteScope
  ): void {
    if (deletedScope === 'public' || deletedScope === 'all') {
      wishMgrRef.current?.setWishes([], isCoupleRoom ? 'couple' : 'public');
      setWishes([]);
      setReadingWishId(null);
      return;
    }

    if (wishIds.length === 0) return;
    const removedSet = new Set(wishIds);
    for (const id of removedSet) {
      wishMgrRef.current?.removeWish(id);
    }
    setWishes((prev) => {
      const nextList = prev.filter((w) => !removedSet.has(w.id));
      if (readingWishId && removedSet.has(readingWishId)) {
        setReadingWishId(nextList[0]?.id ?? null);
      }
      return nextList;
    });
  }

  async function handleAdminDeleteWish(wishId: string): Promise<void> {
    if (!adminToken) return;
    setDeletingWishId(wishId);
    try {
      const res = await fetch(
        `/api/admin/wishes/${encodeURIComponent(wishId)}`,
        {
          method: 'DELETE',
          headers: { 'x-admin-token': adminToken },
        }
      );
      const data = (await res.json()) as { deleted?: boolean };
      if (res.ok && data.deleted) {
        applyLocalWishRemoval(wishId);
      }
    } finally {
      setDeletingWishId(null);
    }
  }

  return (
    <>
      <div id="scene-container" ref={sceneContainerRef} />
      <CursorSnowEffect />

      <header className="hud-top">
        {!fireworksRunning && (
          <button
            type="button"
            className="btn glass hud-guide-btn"
            title={HUD_LABELS.openGuideTooltip}
            onClick={() => {
              setMobileMenuOpen(false);
              setShowTour(true);
            }}
          >
            <span>❓</span>
            <span>{HUD_LABELS.openGuide}</span>
          </button>
        )}

        <div className="hud-menu-wrap" ref={hudMenuRef}>
          <button
            type="button"
            data-tour="hud-menu"
            className={`btn glass hud-mobile-toggle ${
              mobileMenuOpen ? 'is-open' : ''
            }`}
            aria-expanded={mobileMenuOpen}
            aria-label={HUD_LABELS.mobileMenuAria}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            <span>{mobileMenuOpen ? '✕' : '☰'}</span>
            <span>
              {mobileMenuOpen
                ? HUD_LABELS.mobileMenuClose
                : HUD_LABELS.mobileMenuOpen}
            </span>
          </button>

          <div
            className={`action-bar ${mobileMenuOpen ? 'is-mobile-open' : ''}`}
          >
            {isCoupleRoom ? (
              <>
                {coupleRoom && (
                  <button
                    className="btn glass"
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowRoomShare(true);
                    }}
                  >
                    <span>🔗</span> {HUD_LABELS.shareQr}
                  </button>
                )}
                <Link
                  href="/"
                  className="btn glass"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span>🎄</span> {HUD_LABELS.publicHall}
                </Link>
              </>
            ) : (
              <>
                <button
                  className="btn btn-rose"
                  type="button"
                  data-tour="couple-create"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setHideCoupleModalForFireworks(false);
                    setShowCoupleCreator(true);
                  }}
                >
                  <span>💌</span> {HUD_LABELS.createCoupleLink}
                </button>
                <button
                  className="btn btn-gold"
                  type="button"
                  data-tour="release-wish"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowWishComposer(true);
                  }}
                >
                  <span>✨</span> {HUD_LABELS.releaseWish}
                </button>
                <button
                  className="btn glass"
                  type="button"
                  title={HUD_LABELS.addPhotosTooltip}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowPhotoUploader(true);
                  }}
                >
                  <span>🖼️</span> {HUD_LABELS.addPhotos}
                </button>
              </>
            )}

            {isAdmin && (
              <button
                className="btn btn-danger"
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowAdminManager(true);
                }}
              >
                <span>🛡️</span> {HUD_LABELS.adminManage}
              </button>
            )}

            <button
              className={`btn glass ${
                photoLayoutMode === 'GALLERY' ? 'active-toggle' : ''
              }`}
              type="button"
              data-tour="show-all-photos"
              aria-pressed={photoLayoutMode === 'GALLERY'}
              title={HUD_LABELS.showAllPhotosTooltip}
              onClick={handleShowAllPhotos}
            >
              <span>🖼️</span> {HUD_LABELS.showAllPhotos}
            </button>

            <button
              className={`btn glass ${
                photoLayoutMode === 'NORMAL' ? 'active-toggle' : ''
              }`}
              type="button"
              aria-pressed={photoLayoutMode === 'NORMAL'}
              title={HUD_LABELS.returnPhotosToTreeTooltip}
              onClick={handleReturnPhotosToTree}
            >
              <span>🎄</span> {HUD_LABELS.returnPhotosToTree}
            </button>

            <button
              className="btn glass"
              type="button"
              data-tour="test-fireworks"
              disabled={fireworksRunning}
              title={HUD_LABELS.testFireworksTooltip}
              onClick={() => {
                setMobileMenuOpen(false);
                setShowFireworksTest(true);
              }}
            >
              <span>🎆</span> {HUD_LABELS.testFireworks}
            </button>

            <button
              className={`btn glass ${soundOn ? 'active-toggle' : ''}`}
              type="button"
              aria-pressed={soundOn}
              title={
                soundOn
                  ? HUD_LABELS.musicTurnOffTooltip
                  : HUD_LABELS.musicTurnOnTooltip
              }
              onClick={handleSoundToggle}
            >
              <span>{soundOn ? '🎵' : '🔇'}</span>{' '}
              {soundOn ? HUD_LABELS.musicOn : HUD_LABELS.musicOff}
            </button>

            {trackCount > 1 && (
              <button
                className="btn glass"
                type="button"
                title={HUD_LABELS.nextTrackTooltip(trackIndex + 1, trackCount)}
                onClick={handleNextTrack}
              >
                <span>⏭️</span> {trackIndex + 1}/{trackCount}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Floating Romantic Anniversary Badge & Open Letter CTA on Couple Room */}
      {isCoupleRoom &&
        coupleRoom &&
        !lockedMeta &&
        !roomError &&
        !showSoundOverlay &&
        !readingWishId &&
        !showRoomShare &&
        !fireworksRunning && (
          <>
            {coupleAnniversaryText && photoLayoutMode !== 'GALLERY' && (
              <div className="couple-anniversary-floating glass">
                {coupleAnniversaryText}
              </div>
            )}

            {wishes.length > 0 && (
              <div className="couple-open-letter-dock">
                {roomPhotosReady ? (
                  <>
                    <button
                      type="button"
                      data-tour="open-letter"
                      className="couple-open-letter-cta"
                      onClick={() => {
                        const firstWish = wishes[0];
                        if (!firstWish) return;
                        wishMgrRef.current?.triggerWishOpenBurst(firstWish.id);
                        chimeRef.current?.playWishOpen();
                        setReadingWishId(firstWish.id);
                      }}
                    >
                      <span className="couple-cta-glow" aria-hidden="true" />
                      <span>
                        {COUPLE_EXPERIENCE_LABELS.openLetterCta(
                          coupleRoom.senderName,
                          coupleRoom.receiverName
                        )}
                      </span>
                    </button>

                    {(hasFiredFireworks || hasReadPrimaryWish) && (
                      <button
                        type="button"
                        className="couple-fireworks-dock-btn"
                        onClick={handleTriggerFireworks}
                      >
                        <span>
                          {COUPLE_EXPERIENCE_LABELS.fireworksReplayDockBtn}
                        </span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="couple-photos-loading-pill glass" role="status">
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    <span>
                      Đang treo ảnh kỷ niệm lên cây thông
                      {roomPhotoLoadProgress
                        ? ` (${roomPhotoLoadProgress.loaded}/${roomPhotoLoadProgress.total})`
                        : '...'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}

      {/* Floating Stop Fireworks Button while spectacle is playing */}
      {fireworksRunning && (
        <div className="couple-open-letter-dock">
          <button
            type="button"
            className="fireworks-stop-btn"
            onClick={handleStopFireworks}
          >
            <span>{COUPLE_EXPERIENCE_LABELS.stopFireworksBtn}</span>
          </button>
        </div>
      )}

      {/* Modals & Room Gates */}
      {!isCoupleRoom && showWishComposer && (
        <WishComposerModal
          supabaseConfigured={supabaseConfigured}
          onClose={() => setShowWishComposer(false)}
          onWishCreated={handleWishCreated}
        />
      )}

      {showCoupleCreator && (
        <CoupleCreatorModal
          supabaseConfigured={supabaseConfigured}
          hidden={hideCoupleModalForFireworks}
          fireworksRunning={fireworksRunning}
          onPreviewFireworks={handlePreviewFireworksFromCoupleModal}
          onClose={() => {
            restoreCoupleModalAfterFireworksRef.current = false;
            setHideCoupleModalForFireworks(false);
            setShowCoupleCreator(false);
          }}
        />
      )}

      {showPhotoUploader && (
        <TreePhotoUploadModal
          onClose={() => setShowPhotoUploader(false)}
          onApplyPhotos={handleApplyTreePhotos}
        />
      )}

      {showFireworksTest && (
        <FireworksTestModal
          defaultDays={coupleDaysTogether}
          defaultSenderName={coupleRoom?.senderName ?? ''}
          defaultReceiverName={coupleRoom?.receiverName ?? ''}
          onClose={() => setShowFireworksTest(false)}
          onLaunch={handleTestFireworksLaunch}
        />
      )}

      {showRoomShare && coupleRoom && (
        <RoomShareModal
          room={coupleRoom}
          onClose={() => setShowRoomShare(false)}
        />
      )}

      {readingWishId && wishes.length > 0 && (
        <WishReaderModal
          wishes={wishes}
          activeWishId={readingWishId}
          couplePhotos={isCoupleRoom ? coupleRoom?.photoUrls : undefined}
          voiceUrl={isCoupleRoom ? coupleRoom?.voiceUrl : null}
          anniversaryText={isCoupleRoom ? coupleAnniversaryText : null}
          fireworksAlreadyUnlocked={isCoupleRoom && hasFiredFireworks}
          canDelete={isAdmin}
          deletingId={deletingWishId}
          onDeleteWish={handleAdminDeleteWish}
          onSelectWish={(id) => {
            wishMgrRef.current?.triggerWishOpenBurst(id);
            chimeRef.current?.playWishOpen();
            setReadingWishId(id);
          }}
          onClose={() => setReadingWishId(null)}
          onOpenReply={
            isCoupleRoom ? undefined : () => setShowWishComposer(true)
          }
          onVoicePlayStateChange={handleVoicePlayStateChange}
          onTriggerFireworks={handleTriggerFireworks}
        />
      )}

      {showAdminManager && adminToken && (
        <AdminWishesModal
          adminToken={adminToken}
          onClose={() => setShowAdminManager(false)}
          onWishesDeleted={applyLocalBulkWishRemoval}
        />
      )}

      {lockedMeta && (
        <RoomLockOverlay
          slug={lockedMeta.slug}
          lockReason={lockedMeta.lockReason}
          senderName={lockedMeta.senderName}
          receiverName={lockedMeta.receiverName}
          title={lockedMeta.title}
          unlockAt={lockedMeta.unlockAt}
          onUnlocked={(room, unlockedWishes) =>
            applyUnlockedRoomData(room, unlockedWishes)
          }
          onTimeReached={loadRoomData}
        />
      )}

      {showTour && !showSoundOverlay && !lockedMeta && !roomError && (
        <OnboardingTour
          mode={isCoupleRoom ? 'couple' : 'public'}
          onSetMenuOpen={setMobileMenuOpen}
          onFinish={() => {
            markTourCompleted(isCoupleRoom ? 'couple' : 'public');
            setShowTour(false);
          }}
          onSkip={() => {
            markTourCompleted(isCoupleRoom ? 'couple' : 'public');
            setShowTour(false);
          }}
        />
      )}

      {showSoundOverlay && !lockedMeta && !roomError && (
        <button
          type="button"
          className={`sound-entry-overlay ${overlayClosing ? 'is-closing' : ''}`}
          onClick={handleEnterExperience}
        >
          <div className="sound-entry-card glass">
            <span className="sound-entry-badge">{SOUND_ENTRY_OVERLAY.badge}</span>
            <h2 className="sound-entry-title">{SOUND_ENTRY_OVERLAY.title}</h2>
            <p className="sound-entry-subtitle">
              {SOUND_ENTRY_OVERLAY.subtitle}
            </p>
            <span className="sound-entry-cta">{SOUND_ENTRY_OVERLAY.cta}</span>
          </div>
        </button>
      )}

      {roomError && (
        <div className="modal-backdrop lock-backdrop">
          <div className="modal-card lock-card glass" role="dialog" aria-modal="true">
            <div className="modal-header lock-header">
              <div className="lock-header-inner">
                <div className="lock-icon">🎄</div>
                <h2>{MODAL_LABELS.roomError.title}</h2>
              </div>
            </div>
            <div className="modal-body lock-body">
              <p className="modal-subtitle">{roomError}</p>
            </div>
            <div className="modal-footer lock-footer">
              <div className="modal-actions modal-actions-center">
                <Link href="/" className="btn btn-gold">
                  {COMMON_LABELS.backToPublicTree}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
