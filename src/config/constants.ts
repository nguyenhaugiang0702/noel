/**
 * ============================================================================
 * TỔNG HỢP HẰNG SỐ CẤU HÌNH TOÀN DỰ ÁN (NOEL 3D)
 * ----------------------------------------------------------------------------
 * Chỉ cần chỉnh sửa thông số tại file này, toàn bộ cảnh 3D, camera/zoom,
 * nhạc nền, hiệu ứng người tuyết, thư cổ điển, giới hạn chữ & trang Admin
 * sẽ tự động cập nhật đồng bộ.
 * (File thuần TypeScript — dùng an toàn cho cả Client và Server.)
 * ============================================================================
 */

/* ============================================================================
 * 1. CAMERA & ZOOM CẢNH 3D (christmasScene.ts, NoelExperience.tsx)
 * ========================================================================== */
export const SCENE_CAMERA_CONFIG = {
  /** Mặt phẳng cắt gần của camera 3D (đơn vị world) */
  near: 0.1,
  /** Mặt phẳng cắt xa của camera 3D (đơn vị world) */
  far: 180,

  /** Hệ số quán tính xoay/zoom mượt của OrbitControls (càng nhỏ càng mượt) */
  dampingFactor: 0.06,
  /** Khoảng cách zoom VÀO gần cây thông tối đa (càng nhỏ càng zoom sát) */
  minDistance: 5.5,
  /** Góc nhìn chúc xuống tối đa (radian) để camera không chui xuống dưới mặt tuyết */
  maxPolarAngle: Math.PI * 0.49,

  /** Tốc độ tự xoay nhẹ của cây thông 3D khi không mở xem ảnh (radian/giây) */
  treeIdleSpinSpeed: 0.14,

  /** Ngưỡng phân biệt màn hình Mobile / Desktop */
  viewport: {
    /** Chiều rộng (px) <= giá trị này được coi là mobile */
    mobileMaxWidthPx: 768,
    /** Tỷ lệ width/height < giá trị này (màn dọc) được coi là mobile */
    mobileAspectThreshold: 0.85,
    /** Tỷ lệ width/height < giá trị này trên thiết bị cảm ứng được coi là mobile */
    mobileCoarseAspectThreshold: 1.15,
  },

  /** Thông số camera & zoom khi mới load trên Desktop */
  desktop: {
    /** Góc nhìn dọc (Field of View - độ). Nhỏ hơn = zoom sát hơn */
    fov: 48,
    /** Vị trí camera ban đầu khi vừa mở trang (z càng lớn -> đứng càng xa / zoom-out hơn) */
    position: { x: 0, y: 4.1, z: 18 },
    /** Tọa độ tâm điểm mà camera nhìn vào (tâm cây thông) */
    target: { x: 0, y: 3.2, z: 0 },
    /** Khoảng cách zoom RA xa tối đa trên Desktop */
    maxDistance: 22,
    /** Độ dày sương mù đêm Noel trên Desktop */
    fogDensity: 0.028,
  },

  /** Thông số camera & zoom khi mới load trên Mobile */
  mobile: {
    /** Góc nhìn dọc (Field of View - độ) trên điện thoại */
    fov: 54,
    /** Vị trí camera ban đầu trên điện thoại (đứng xa để thấy trọn cây thông, 3 người tuyết & sao) */
    position: { x: 0, y: 5.55, z: 23.85 },
    /** Tọa độ tâm điểm mà camera nhìn vào trên điện thoại */
    target: { x: 0, y: 3.05, z: 0 },
    /** Khoảng cách zoom RA xa tối đa trên Mobile */
    maxDistance: 24,
    /** Độ dày sương mù đêm Noel trên Mobile (mỏng hơn để nhìn rõ khi đứng xa) */
    fogDensity: 0.019,
  },
} as const;

/* ============================================================================
 * 2. KHUNG ẢNH KỶ NIỆM 3D TRÊN CÂY THÔNG (photoFrames.ts, WishModals.tsx, api/rooms)
 * ========================================================================== */
export const PHOTO_FRAME_CONFIG = {
  /** Số ảnh kỷ niệm tối đa được phép tải lên mỗi lần / mỗi phòng cặp đôi */
  maxUploadPhotos: 10,
  /** Dung lượng tối đa (bytes) cho mỗi ảnh sau khi nén gửi lên server (2MB) */
  maxPhotoBytes: 2 * 1024 * 1024,
  /** Kích thước cạnh dài tối đa (px) khi vẽ ảnh lên texture 3D */
  textureMaxDim: 1024,
  /** Khoảng cách từ camera tới khung ảnh khi bấm phóng to xem ảnh */
  zoomDistance: 3.05,
  /** Tỷ lệ phóng to tối đa của khung ảnh khi xem gần */
  zoomMaxScale: 2.25,
  /** Khung ảnh phóng to chiếm tối đa bao nhiêu % chiều rộng vùng nhìn */
  zoomViewportWidthRatio: 0.82,
  /** Khung ảnh phóng to chiếm tối đa bao nhiêu % chiều cao vùng nhìn */
  zoomViewportHeightRatio: 0.64,
  /** Khoảng cách dàn ảnh ở chế độ Gallery */
  galleryDistance: 6.8,
} as const;

/* ============================================================================
 * 3. CHU KỲ NGƯỜI TUYẾT & GIÓ THỔI BAY (snowmanBuilder.ts)
 * ========================================================================== */
export const SNOWMAN_WIND_CYCLE = {
  /** Thời gian chờ (giây) sau khi đắp xong cả 3 người tuyết rồi gió mới thổi bay */
  delayAfterAllBuiltSec: 15,
  /** Thời lượng (giây) cơn gió mùa đông thổi bay 3 người tuyết */
  windBlowDurationSec: 4.2,
  /** Thời gian nghỉ (giây) sau khi gió tan để bắt đầu đắp lại từ đầu */
  rebuildDelaySec: 4.0,
} as const;

/* ============================================================================
 * 4. NHẠC NỀN & ÂM THANH (backgroundMusic.ts, NoelExperience.tsx)
 *    (Nội dung chữ lớp phủ mở màn nằm ở src/config/labelConst.ts -> SOUND_ENTRY_OVERLAY)
 * ========================================================================== */
export const AUDIO_CONFIG = {
  /** API tự động quét danh sách file nhạc trong thư mục public/audio/ */
  tracksEndpoint: '/api/audio-tracks',
  /** Âm lượng nhạc nền mặc định (từ 0.0 đến 1.0) */
  defaultVolume: 0.42,
  /** Thời gian tăng dần âm lượng (ms) khi mới bắt đầu phát nhạc */
  fadeInDurationMs: 600,
  /** Thời gian hiệu ứng mờ dần (ms) khi đóng lớp phủ mở màn */
  overlayFadeOutMs: 360,
  /** Đường dẫn các file âm thanh pháo hoa thật đã cắt riêng tiếng phóng lên & tiếng nổ */
  fireworkSfx: {
    launches: ['/sfx/firework-launch.mp3?v=2', '/sfx/firework-launch-2.mp3?v=2'],
    explosions: [
      '/sfx/firework-explode-1.mp3?v=2',
      '/sfx/firework-explode-2.mp3?v=2',
    ],
    finale: '/sfx/firework-finale.mp3?v=2',
    /** Âm lượng tiếng phóng tên lửa pháo hoa (0..1) */
    launchVolume: 0.65,
    /** Âm lượng tiếng nổ pháo hoa màu (0..1) */
    explodeVolume: 0.85,
    /** Âm lượng tiếng nổ màn kết số ngày yêu nhau & trái tim (0..1) */
    finaleVolume: 0.96,
  },
} as const;

/* ============================================================================
 * 5. GIỚI HẠN NỘI DUNG ĐIỀU ƯỚC & BẦU TRỜI SAO (wishTypes.ts, WishModals.tsx, API)
 * ========================================================================== */
export const WISH_TEXT_LIMITS = {
  /** Số ký tự tối đa cho tên người gửi / người nhận */
  nameMax: 40,
  /** Số ký tự tối đa cho tiêu đề phòng cặp đôi */
  roomTitleMax: 120,
  /** Số ký tự tối đa cho lời chúc công khai ở sảnh chung */
  publicMessageMax: 500,
  /** Số ký tự tối đa cho bức thư trong phòng cặp đôi */
  coupleMessageMax: 2000,
  /** Số ký tự tối thiểu của lời chúc / bức thư */
  minMessageLength: 3,
  /** Số lượng ngôi sao điều ước tối đa hiển thị đồng thời trên bầu trời 3D */
  maxPublicWishesInScene: 36,
} as const;

/* ============================================================================
 * 6. CẤU HÌNH PHÒNG CẶP ĐÔI & HẸN GIỜ MỞ QUÀ (WishModals.tsx, api/rooms)
 * ========================================================================== */
export const COUPLE_ROOM_CONFIG = {
  /** Số giờ mặc định cộng thêm vào thời điểm hiện tại khi mở tùy chọn hẹn giờ */
  defaultUnlockOffsetHours: 2,
  /** Độ dài tối thiểu của mật mã mở phòng đôi */
  passcodeMinLength: 4,
  /** Độ dài tối đa của mật mã mở phòng đôi */
  passcodeMaxLength: 12,
  /** Mã đường dẫn /c/[slug] sử dụng chuẩn UUID v4 (36 ký tự ngẫu nhiên, chống dò link) */
  slugFormat: 'uuid-v4',
  /** Thời lượng (giây) camera 3D lướt điện ảnh quanh cây thông khi vào phòng cặp đôi */
  cinematicEntranceDurationSec: 3.4,
} as const;

/* ============================================================================
 * 6b. NHẠC RIÊNG, GHI ÂM GIỌNG NÓI & SLIDESHOW Ý NGHĨA ẢNH (PHÒNG CẶP ĐÔI)
 * ========================================================================== */
export const COUPLE_MEDIA_CONFIG = {
  /** Dung lượng tối đa (bytes) cho file nhạc MP3/M4A người dùng tải lên (8MB) */
  maxAudioBytes: 8 * 1024 * 1024,
  /** Dung lượng tối đa (bytes) cho đoạn ghi âm giọng nói (4MB) */
  maxVoiceBytes: 4 * 1024 * 1024,
  /** Thời lượng ghi âm giọng nói tối đa (giây) */
  maxVoiceDurationSec: 60,
  /** Số ký tự tối đa cho dòng ý nghĩa / câu chuyện của mỗi tấm ảnh */
  photoCaptionMaxLength: 220,
  /** Tốc độ hiện chữ ý nghĩa tấm ảnh (ms/ký tự) */
  photoCaptionCharDelayMs: 36,
  /** Thời gian dừng đọc (ms) sau khi chữ ý nghĩa tấm ảnh hiện hết rồi mới chuyển ảnh kế */
  photoCaptionHoldAfterDoneMs: 2800,
  /** Thời gian hiển thị (ms) cho tấm ảnh không ghi ý nghĩa riêng trước khi chuyển ảnh kế */
  photoNoCaptionHoldMs: 5200,
  /** Tỷ lệ giảm âm lượng nhạc nền (0..1) khi đang phát giọng nói ghi âm */
  bgmDuckMultiplier: 0.16,
  /** Hệ số tăng tốc gõ chữ khi bật chế độ Tua nhanh cho 10 tấm ảnh */
  photoFastSpeedMultiplier: 3.8,
  /** Thời gian dừng đọc (ms) sau mỗi ảnh khi bật chế độ Tua nhanh */
  photoFastHoldAfterDoneMs: 550,
  /** Thời gian giữ ảnh không caption (ms) khi bật chế độ Tua nhanh */
  photoFastNoCaptionHoldMs: 1100,
} as const;

/* ============================================================================
 * 6c. MÀN BẮN PHÁO HOA 3D TIA SÁNG + SỐ NGÀY YÊU NHAU & TRÁI TIM (fireworksShow.ts)
 * ========================================================================== */
export const FIREWORKS_SHOW_CONFIG = {
  /** Số đợt pháo hoa màu dạng tia bắn mở màn trước màn số ngày yêu nhau (10 lần 10 màu) */
  colorBurstCount: 10,
  /** Khoảng cách thời gian (giây) giữa các quả pháo hoa màu */
  colorBurstIntervalSec: 0.92,
  /** Số lượng tia sáng bắn bung ra ở mỗi quả pháo hoa màu */
  streakRayCount: 136,
  /** Thời gian (giây) tên lửa pháo hoa bay từ sau cây thông lên điểm nổ */
  rocketFlightSec: 0.68,
  /** Thời lượng tồn tại trung bình (giây) của mỗi tia pháo hoa màu trước khi tan hết */
  streakLifeSec: 4.1,
  /** Tỷ lệ (0..1) thời lượng đầu tia sáng giữ rực rỡ trên trời trước khi bắt đầu tan mờ */
  streakHoldRatio: 0.5,
  /** Độ trễ (giây) sau đợt màu thứ 10 rồi mới phóng quả pháo hoa cuối (số ngày + trái tim) */
  finaleLaunchOffsetSec: 1.7,
  /** Thời lượng (giây) vẽ 2 tia sáng thành hình trái tim bao quanh số ngày yêu nhau */
  heartDrawDurationSec: 1.45,
  /** Thời gian (giây) giữ sáng số ngày yêu nhau & trái tim trên bầu trời trước khi tan dần */
  finaleHoldSec: 6.2,
  /** Thời gian (giây) số ngày yêu nhau & trái tim tan ra rơi nhẹ và mờ dần */
  finaleDissolveSec: 4.6,
  /** Độ cao tâm vòng trái tim pháo hoa trên bầu trời (nâng cao để tên dưới không đè ngôi sao ngọn cây) */
  finaleCenterY: 14.8,
  /** Khoảng cách Y (world) đặt tên người gửi phát sáng phía trên vòng trái tim */
  finaleTopNameOffsetY: 4.95,
  /** Khoảng cách Y (world) đặt tên người nhận phát sáng phía dưới vòng trái tim */
  finaleBottomNameOffsetY: -5.05,
  /** Thời gian (giây) di chuyển camera xuống gần mặt đất ngước lên bầu trời */
  cameraGlideInSec: 1.75,
  /** Góc nhìn từ mặt đất ngước lên trời trên Desktop (vẫn thấy trọn cây thông, trái tim & tên trên/dưới) */
  cameraDesktop: {
    position: { x: 0, y: 1.55, z: 19.2 },
    target: { x: 0, y: 9.3, z: -1.0 },
  },
  /** Góc nhìn từ mặt đất ngước lên trời trên Mobile (vẫn thấy trọn cây thông, trái tim & tên trên/dưới) */
  cameraMobile: {
    position: { x: 0, y: 1.75, z: 25.0 },
    target: { x: 0, y: 9.4, z: -1.0 },
  },
} as const;

/* ============================================================================
 * 7. HIỆU ỨNG ĐỌC THƯ CỔ ĐIỂN & BÚT LÔNG NGỖNG (VintageLetterReader.tsx)
 * ========================================================================== */
export const VINTAGE_LETTER_CONFIG = {
  /** Độ trễ ban đầu (ms) trước khi bút lông ngỗng bắt đầu viết chữ đầu tiên */
  initialDelayMs: 440,
  /** Tốc độ viết cơ bản (ms/ký tự) cho thư ngắn (<= 160 ký tự) */
  baseDelayShortMs: 38,
  /** Tốc độ viết cơ bản (ms/ký tự) cho thư trung bình (> 160 ký tự) */
  baseDelayMediumMs: 30,
  /** Tốc độ viết cơ bản (ms/ký tự) cho thư dài (> 400 ký tự) */
  baseDelayLongMs: 30,
  /** Tốc độ viết cơ bản (ms/ký tự) cho thư rất dài (> 900 ký tự) */
  baseDelayVeryLongMs: 35,
  /** Ngưỡng độ dài thư để hiện 2 ký tự/nhịp cho mượt hơn */
  fastStepThresholdChars: 1000,
  /** Cứ mỗi N ký tự sẽ phát ra 1 hạt bụi mực ánh vàng từ đầu ngòi bút */
  sparkleEveryChars: 6,
} as const;

/* ============================================================================
 * 8. CẤU HÌNH TRANG QUẢN TRỊ /ad/giang (WishModals.tsx, api/admin/wishes)
 * ========================================================================== */
export const ADMIN_UI_CONFIG = {
  /** Số dòng tối đa trước khi thu gọn nội dung điều ước và hiện nút "Xem thêm" */
  collapseMaxLines: 5,
  /** Số lượng điều ước tối đa tải về mỗi lần mở bảng quản trị */
  maxFetchWishes: 500,
} as const;

/* ============================================================================
 * 9. GIÁ TRỊ MẶC ĐỊNH CHỐNG SPAM / RATE LIMIT (security.ts)
 *    (Có thể ghi đè trực tiếp bằng biến môi trường trong .env.local)
 * ========================================================================== */
export const RATE_LIMIT_DEFAULTS = {
  /** Số lượt tạo link cặp đôi tối đa trong 1 cửa sổ thời gian (mặc định 5 lượt/giờ) */
  createRoomMax: 5,
  /** Cửa sổ thời gian (ms) cho giới hạn tạo link cặp đôi (1 giờ) */
  createRoomWindowMs: 60 * 60 * 1000,

  /** Số lượt thả điều ước công khai tối đa trong 1 cửa sổ thời gian (mặc định 5 lượt/giờ) */
  publicWishMax: 5,
  /** Cửa sổ thời gian (ms) cho giới hạn thả điều ước công khai (1 giờ) */
  publicWishWindowMs: 60 * 60 * 1000,

  /** Số lần thử nhập mật mã phòng đôi tối đa trong 1 cửa sổ thời gian (mặc định 12 lượt/15 phút) */
  roomUnlockMax: 12,
  /** Cửa sổ thời gian (ms) cho giới hạn thử mật mã phòng đôi (15 phút) */
  roomUnlockWindowMs: 15 * 60 * 1000,
} as const;
