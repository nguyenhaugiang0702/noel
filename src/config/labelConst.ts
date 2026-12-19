/**
 * ============================================================================
 * TỔNG HỢP TIÊU ĐỀ, MÔ TẢ & NHÃN CHỮ TOÀN DỰ ÁN (NOEL 3D)
 * ----------------------------------------------------------------------------
 * Chuyên lưu toàn bộ title, description (SEO/OpenGraph), nội dung lớp phủ,
 * tiêu đề/mô tả modal và các đoạn chữ cứng dùng lặp lại trong giao diện.
 * Chỉ cần sửa tại file này để cập nhật đồng bộ toàn trang.
 * ============================================================================
 */

/* ============================================================================
 * 1. TIÊU ĐỀ & MÔ TẢ TRANG (SEO Metadata & OpenGraph)
 * ========================================================================== */
export const SITE_METADATA_LABELS = {
  /** Metadata trang chủ sảnh chung (/) */
  home: {
    title: 'Noel 3D — Cây Thông Giáng Sinh & Ngôi Sao Điều Ước Đôi',
    description:
      'Cây thông Noel 3D lung linh, người tuyết tạo dần từ tuyết rơi và không gian thả ngôi sao điều ước dành riêng cho các cặp đôi.',
  },

  /** Metadata khi đường dẫn phòng cặp đôi (/c/[slug]) không hợp lệ */
  coupleRoomInvalid: {
    title: 'Không gian Giáng Sinh Đôi — Noel 3D',
  },

  /** Metadata khi không tìm thấy phòng cặp đôi (/c/[slug]) */
  coupleRoomNotFound: {
    title: 'Lời Chúc Giáng Sinh Riêng — Noel 3D',
    description:
      'Mở cây thông Noel 3D và khám phá ngôi sao điều ước dành riêng cho bạn.',
  },

  /** Tiêu đề mặc định của phòng đôi khi người tạo không nhập tiêu đề riêng */
  coupleRoomFallbackTitle: (pairLabel: string) => `🎄 Noel của ${pairLabel}`,

  /** Mô tả mặc định khi chia sẻ link phòng đôi qua Zalo / Messenger / Facebook */
  coupleRoomDescription: (senderName: string, receiverName: string) =>
    `${senderName} vừa gửi cho ${receiverName} một không gian cây thông Noel 3D kèm ngôi sao điều ước bí mật.`,

  /** Nội dung trên ảnh xem trước OpenGraph (/c/[slug]/opengraph-image) */
  coupleRoomOg: {
    /** Nhãn thương hiệu phía trên ảnh OG */
    badge: 'NOEL 3D • NGÔI SAO ĐIỀU ƯỚC',
    /** Tên người gửi mặc định nếu không tìm thấy phòng */
    defaultSender: 'Người thương',
    /** Tên người nhận mặc định nếu không tìm thấy phòng */
    defaultReceiver: 'Bạn',
    /** Tiêu đề mặc định trên ảnh OG khi phòng không có tiêu đề riêng */
    defaultHeadline: 'Lời Chúc Giáng Sinh Bí Mật',
    /** Dòng nút kêu gọi hành động ở đáy ảnh OG */
    cta: 'Chạm để mở cây thông 3D & đọc điều ước dành riêng cho bạn',
  },

  /** Metadata trang quản trị (/ad/giang) */
  admin: {
    title: 'Admin — Quản lý Noel 3D',
  },
} as const;

/* ============================================================================
 * 2. LỚP PHỦ CHẠM ĐỂ KÍCH HOẠT ÂM THANH (NoelExperience.tsx, backgroundMusic.ts)
 * ========================================================================== */
export const SOUND_ENTRY_OVERLAY = {
  /** Nhãn trang trí phía trên tiêu đề */
  badge: '✨ Merry Christmas ✨',
  /** Tiêu đề chính trên lớp phủ mở màn */
  title: 'Chạm vào màn hình để mở không gian Giáng Sinh',
  /** Dòng mô tả phụ giải thích việc tự động bật nhạc nền */
  subtitle: 'Âm nhạc Noel sẽ tự động phát để trải nghiệm trọn vẹn hơn',
  /** Nút/dòng kêu gọi hành động (CTA) */
  cta: '🎵 Chạm bất kỳ đâu để bắt đầu',
} as const;

/* ============================================================================
 * 3. THANH ĐIỀU KHIỂN PHÍA TRÊN CẢNH 3D (HUD — NoelExperience.tsx)
 * ========================================================================== */
export const HUD_LABELS = {
  /** Nút mở modal chia sẻ link & QR trong phòng đôi */
  shareQr: 'Chia sẻ / QR',
  /** Nút quay về sảnh chung từ phòng đôi */
  publicHall: 'Sảnh chung',
  /** Nút mở modal tạo link cặp đôi */
  createCoupleLink: 'Tạo link cặp đôi',
  /** Nút mở modal thả điều ước công khai */
  releaseWish: 'Thả điều ước',
  /** Nút tải ảnh local lên cây thông */
  addPhotos: 'Thêm ảnh',
  /** Tooltip khi rê chuột vào nút Thêm ảnh */
  addPhotosTooltip: 'Tải ảnh của bạn lên khung ảnh trên cây thông',
  /** Nút dàn đều toàn bộ 10 khung ảnh ra trước màn hình */
  showAllPhotos: 'Show hết ảnh',
  /** Tooltip nút dàn hết ảnh */
  showAllPhotosTooltip: 'Dàn đều tất cả khung ảnh kỷ niệm ra trước màn hình',
  /** Nút đưa toàn bộ khung ảnh quay lại treo lên cây thông */
  returnPhotosToTree: 'Treo lại cây thông',
  /** Tooltip nút đưa ảnh về lại cây thông */
  returnPhotosToTreeTooltip: 'Đưa toàn bộ khung ảnh quay về treo trên cây thông Noel',
  /** Nút mở modal quản trị trên màn /ad/giang */
  adminManage: 'Quản lý điều ước',
  /** Nhãn nút âm thanh khi đang bật */
  musicOn: 'Nhạc: Bật',
  /** Nhãn nút âm thanh khi đang tắt */
  musicOff: 'Nhạc: Tắt',
  /** Tooltip tắt âm thanh */
  musicTurnOffTooltip: 'Tắt nhạc nền và âm thanh chuông Noel',
  /** Tooltip bật âm thanh */
  musicTurnOnTooltip: 'Bật nhạc nền và âm thanh chuông Noel',
  /** Tooltip chuyển bài nhạc nền */
  nextTrackTooltip: (current: number, total: number) =>
    `Chuyển bài nhạc nền (đang chọn bài ${current}/${total})`,
  /** Nút gom menu trên giao diện mobile & desktop */
  mobileMenuOpen: 'Tiện ích',
  mobileMenuClose: 'Đóng',
  mobileMenuAria: 'Mở danh sách chức năng',
  /** Nút mở lại hướng dẫn từng bước trong menu Tiện ích */
  openGuide: 'Hướng dẫn',
  openGuideTooltip: 'Xem lại hướng dẫn sử dụng từng bước',
  /** Nút mở modal test thử màn bắn pháo hoa 10 màu (trái tim hoặc vòng chúc Giáng Sinh) */
  testFireworks: 'Thử bắn pháo hoa',
  testFireworksTooltip:
    'Xem trước màn pháo hoa 10 màu 3D: trái tim số ngày yêu nhau hoặc vòng nguyệt quế chúc Giáng Sinh',
} as const;

/* ============================================================================
 * 4. TEXT DÙNG CHUNG / LẶP LẠI NHIỀU NƠI (WishModals.tsx, NoelExperience.tsx)
 * ========================================================================== */
export const COMMON_LABELS = {
  /** Aria-label cho nút ✕ đóng modal */
  closeAria: 'Đóng',
  /** Nút Huỷ chung trong các form modal */
  cancel: 'Huỷ',
  /** Nút Xóa chung */
  deleteBtn: '🗑️ Xóa',
  /** Trạng thái nút đang xóa */
  deletingBtn: 'Đang xóa...',
  /** Nút/link quay về cây thông sảnh chung (dùng ở RoomLockOverlay & RoomError) */
  backToPublicTree: '← Về cây thông Giáng Sinh chung',
  /** Thông báo lặp khi ảnh chọn không đọc được / sai định dạng */
  photoUnsupportedError:
    'Một số ảnh không thể đọc hoặc định dạng chưa hỗ trợ (hãy dùng JPG, PNG, WebP).',
  /** Thông báo lặp khi nén/xử lý ảnh thất bại */
  photoProcessError: 'Không thể xử lý ảnh vừa chọn. Vui lòng thử ảnh khác.',
  /** Thông báo lỗi kết nối mạng dùng chung */
  networkErrorRetry: 'Lỗi kết nối mạng. Vui lòng thử lại.',
  /** Văn bản alt chung cho mã QR phòng đôi */
  qrAltCouple: 'Mã QR không gian Noel cặp đôi',
  /** Nút sao chép link */
  copyLink: '📋 Copy Link',
  /** Trạng thái đã sao chép link */
  copiedLink: '✓ Đã sao chép!',
  /** Nút tải ảnh mã QR */
  downloadQr: '⬇️ Tải mã QR',
} as const;

/* ============================================================================
 * 5. TIÊU ĐỀ, MÔ TẢ & TRẠNG THÁI CÁC MODAL (WishModals.tsx, NoelExperience.tsx)
 * ========================================================================== */
export const MODAL_LABELS = {
  /** Modal thả ngôi sao điều ước công khai */
  wishComposer: {
    title: '✨ Thả ngôi sao điều ước lên bầu trời',
    subtitle:
      'Lời chúc công khai sẽ hóa thành ngôi sao phát sáng trôi quanh cây thông Noel.',
    submitBtn: '✨ Thả ngôi sao ngay',
    submittingBtn: 'Đang thả sao...',
    busyOverlay: 'Đang thả ngôi sao điều ước...',
  },

  /** Modal tạo không gian Noel cặp đôi & màn hình QR sau khi tạo */
  coupleCreator: {
    title: '💌 Tạo không gian Noel riêng cho 2 người',
    subtitle:
      'Tạo link bí mật treo sẵn ảnh kỷ niệm & ngôi sao điều ước riêng — không cần đăng nhập.',
    successTitle: '🎁 Không gian Noel đôi đã sẵn sàng!',
    successSubtitle:
      'Gửi đường link hoặc mã QR này qua Zalo/Messenger để người ấy mở cây thông 3D, xem ảnh kỷ niệm & đọc bức thư Giáng Sinh nhé!',
    submitBtn: '💌 Tạo link & Mã QR cho người thương',
    submittingBtn: 'Đang tạo link...',
    openSpaceCta: '🎄 Mở không gian 3D ngay →',
    busyWithPhotosOverlay: 'Đang tải ảnh kỷ niệm & tạo mã QR...',
    busyDefaultOverlay: 'Đang tạo không gian Noel & mã QR...',
    previewFireworksBtn: 'Bắn thử',
    previewFireworksWithDaysTooltip: (days: number) =>
      `Tạm ẩn modal để xem trước pháo hoa 10 màu & trái tim ${days} ngày (tự mở lại khi xong/dừng)`,
    previewFireworksNoDateTooltip:
      'Tạm ẩn modal để xem trước pháo hoa 10 màu & vòng nguyệt quế chúc Giáng Sinh (chọn ngày để bắn trái tim tình yêu)',
    anniversaryFireworksHintWithDays: (days: number) =>
      `🎆 Có ngày quen nhau: pháo hoa sẽ vẽ trái tim tình yêu số ${days} kèm tên 2 bạn phát sáng trên/dưới (bỏ trống ngày sẽ vẽ vòng chúc Noel).`,
    anniversaryFireworksHintEmpty:
      '🎄 Không chọn ngày quen nhau: pháo hoa sẽ vẽ vòng nguyệt quế chúc Giáng Sinh (Merry Christmas) kèm tên 2 bạn phát sáng trên/dưới.',
  },

  /** Modal đọc bức thư / điều ước */
  wishReader: {
    singleLetterBadge: 'Bức thư Giáng Sinh',
    letterCounter: (index: number, total: number) =>
      `Bức thư #${index}/${total}`,
    prevBtn: '‹ Thư trước',
    nextBtn: 'Thư sau ›',
    writeOwnWishBtn: '🪶 Viết điều ước của bạn',
    deletingOverlay: 'Đang xóa điều ước...',
  },

  /** Modal chia sẻ link / QR phòng đôi đang mở */
  roomShare: {
    title: '🔗 Chia sẻ không gian Noel đôi',
  },

  /** Màn hình khóa mật mã / hẹn giờ mở quà của phòng đôi */
  roomLock: {
    defaultTitle: (senderName: string, receiverName: string) =>
      `Giáng Sinh của ${senderName} & ${receiverName}`,
    timeSubtitle: (senderName: string, receiverName: string) =>
      `${senderName} đã chuẩn bị một món quà Noel bí mật dành riêng cho ${receiverName}. Hãy chờ đến đúng khoảnh khắc mở quà nhé!`,
    passcodeSubtitle: (senderName: string, receiverName: string) =>
      `${senderName} đã khóa không gian Noel dành cho ${receiverName} bằng mật mã kỷ niệm.`,
    submitBtn: '🎄 Mở không gian Noel',
    submittingBtn: 'Đang mở khóa...',
    busyOverlay: 'Đang mở khóa không gian Noel...',
  },

  /** Modal báo lỗi khi không mở được phòng đôi */
  roomError: {
    title: 'Không mở được không gian Noel',
  },

  /** Modal tải ảnh local treo lên cây thông sảnh chung */
  treePhotoUpload: {
    title: '🖼️ Treo ảnh kỷ niệm lên cây thông',
    subtitle:
      'Chọn tối đa 10 ảnh (5 ảnh mỗi hàng • 2 hàng). Bấm vào từng ảnh để xem preview lớn trước khi treo.',
    submitBtn: (count: number) => `🎄 Treo ${count || ''} ảnh lên cây thông`,
    submittingBtn: 'Đang treo ảnh...',
    busyOverlay: 'Đang treo ảnh kỷ niệm lên cây thông...',
  },

  /** Modal chọn ngày giờ hẹn mở quà */
  unlockDatePicker: {
    title: '⏳ Chọn ngày & giờ mở quà',
    closeAria: 'Đóng lịch',
    clearBtn: '✕ Bỏ hẹn giờ',
    confirmBtn: '✓ Xác nhận',
  },

  /** Modal thử bắn pháo hoa 10 màu: trái tim (có ngày) hoặc vòng chúc Noel (bỏ trống) */
  fireworksTest: {
    title: '🎆 Thử bắn pháo hoa đêm Noel',
    subtitle:
      'Nhập số ngày yêu nhau để vẽ pháo hoa trái tim tình yêu, hoặc bỏ trống để vẽ vòng nguyệt quế chúc Giáng Sinh 3D.',
    daysLabel: '❤️ Số ngày yêu nhau (để trống nếu muốn vẽ chúc Noel)',
    daysPlaceholder: 'VD: 365 (để trống để vẽ vòng chúc Noel)',
    senderNameLabel: '✨ Tên phía trên (tuỳ chọn)',
    senderNamePlaceholder: 'VD: Minh',
    receiverNameLabel: '🎄 Tên phía dưới (tuỳ chọn)',
    receiverNamePlaceholder: 'VD: Thảo',
    calendarHintLabel: 'Hoặc chọn ngày bắt đầu yêu để tự tính số ngày',
    calendarPlaceholder: 'Chọn ngày kỷ niệm từ lịch...',
    submitBtn: '🎆 Bắn pháo hoa ngay',
    note: 'Màn bắn thử sẽ phát 10 quả pháo hoa 10 màu rồi vẽ trái tim (nếu nhập số ngày) hoặc vòng nguyệt quế chúc Giáng Sinh (nếu bỏ trống), kèm tên phát sáng trên/dưới nếu có. Bạn có thể bấm "⏹ Dừng pháo hoa" bất cứ lúc nào.',
  },

  /** Modal quản trị trên màn hình /ad/giang */
  adminWishes: {
    title: '🛡️ Quản lý điều ước & Couple (Admin)',
    subtitle: (
      totalWishes: number,
      publicCount: number,
      coupleCount: number,
      coupleRoomsCount: number
    ) =>
      `Tổng cộng ${totalWishes} điều ước (${publicCount} công khai • ${coupleCount} couple / ${coupleRoomsCount} phòng) • Chọn từng mục hoặc xóa hàng loạt.`,
    loadingText: 'Đang tải danh sách điều ước...',
    emptyText: 'Chưa có điều ước nào trong mục này.',
    emptyOrphanRoomsText: (coupleRoomsCount: number) =>
      `Còn ${coupleRoomsCount} phòng couple trống (chưa có thư). Bạn có thể bấm "Xóa hết Phòng đôi" để dọn sạch.`,
    expandBtn: 'Xem thêm ▾',
    collapseBtn: 'Thu gọn ▴',
    deletingOverlay: 'Đang xóa dữ liệu trên Supabase...',
  },
} as const;

/* ============================================================================
 * 6. NHÃN CHỮ TRONG GIẤY THƯ CỔ ĐIỂN CHÂU ÂU (VintageLetterReader.tsx)
 * ========================================================================== */
export const VINTAGE_LETTER_LABELS = {
  /** Lời mở đầu bức thư khi có tên người nhận */
  salutationWithRecipient: (recipientName: string) =>
    `Gửi ${recipientName} thương mến,`,
  /** Lời mở đầu bức thư mặc định khi không ghi người nhận */
  salutationDefault: 'Gửi mùa Giáng Sinh diệu kỳ,',
  /** Dòng chữ phía trên chữ ký người gửi */
  signaturePrefix: 'Thương gửi từ,',
  /** Tiền tố ngày tháng ở góc phải đầu thư */
  datePrefix: 'Đêm Giáng Sinh',
  /** Tooltip khi rê chuột lên tờ giấy trong lúc bút đang viết */
  revealAllTooltip: 'Chạm vào giấy để hiện toàn bộ bức thư ngay',
  /** Nút hiện toàn bộ chữ ngay lập tức */
  revealAllBtn: '⏩ Hiện nhanh',
  /** Nút chạy lại hiệu ứng bút lông ngỗng viết thư từ đầu */
  replayBtn: '🪶 Viết lại',
} as const;

/* ============================================================================
 * 7. TRẢI NGHIỆM ĐIỆN ẢNH PHÒNG ĐÔI (Album Ảnh + Nhạc Riêng + Ghi Âm + Pháo Hoa)
 * ========================================================================== */
export const COUPLE_EXPERIENCE_LABELS = {
  /** Nút nổi ở đáy màn hình 3D mời người nhận mở bức thư */
  openLetterCta: (senderName: string, receiverName: string) =>
    `💌 Mở bức thư ${senderName} gửi ${receiverName}`,
  /** Huy hiệu đếm số ngày yêu nhau */
  anniversaryBadge: (senderName: string, receiverName: string, days: number) =>
    `❤️ ${senderName} & ${receiverName} • ${days} ngày bên nhau`,
  /** Nút bắn pháo hoa sau khi cây bút viết xong chữ ký cuối thư */
  fireworksBtn: '🎆 Thắp pháo hoa đêm Noel',
  /** Nút bắn lại pháo hoa hiện trực tiếp ngoài màn hình chính khi đã bắn hoặc đọc rồi */
  fireworksReplayDockBtn: '🎆 Bắn pháo hoa',
  /** Nút dừng màn bắn pháo hoa khi đang trình chiếu */
  stopFireworksBtn: '⏹ Dừng pháo hoa',
  /** Tiêu đề khối tải nhạc nền riêng trong modal tạo link đôi */
  audioSectionTitle: '🎵 Tải tệp nhạc nền riêng (.mp3 / .m4a, tuỳ chọn)',
  /** Tiêu đề khối ghi âm giọng nói */
  voiceSectionTitle: '🎙️ Ghi âm lời chúc giọng nói (tối đa 60s, tuỳ chọn)',
  voiceStartBtn: '🎙️ Bắt đầu ghi âm',
  voiceStopBtn: '⏹ Dừng ghi',
  voiceRetakeBtn: '🔄 Ghi lại',
  voiceDeleteBtn: '🗑️ Xóa',
  voicePlayerTitle: (senderName: string) =>
    `🎧 Nghe lời chúc giọng nói từ ${senderName}`,
  /** Nhãn ngày bắt đầu yêu nhau */
  anniversaryLabel: '❤️ Ngày bắt đầu yêu nhau (tuỳ chọn)',
  /** Nhãn viết ý nghĩa từng ảnh */
  photoCaptionPlaceholder: (index: number) =>
    `Viết ý nghĩa / kỷ niệm của tấm ảnh #${index} (tuỳ chọn)...`,
  /** Nút xem trước bản nháp trước khi tạo link */
  previewDraftBtn: '👁️ Xem trước',
  /** Tab chuyển đổi gọn trên mobile khi mở màn hình thư + album ảnh */
  mobileTabPhotos: '📷 Kỷ niệm',
  mobileTabLetter: '📜 Bức thư',
  /** Tiêu đề nhỏ trên khung Polaroid slideshow */
  slideshowHeader: 'Kỷ niệm của chúng mình',
  slideshowDefaultCaption: 'Khoảnh khắc ấm áp mùa Giáng Sinh cùng nhau ✨',
  /** Nút điều khiển tốc độ / bỏ qua trên khung 10 tấm ảnh (tương tự bức thư) */
  slideshowFastOffBtn: '⏩ Tua nhanh',
  slideshowFastOnBtn: '⚡ Đang tua nhanh',
  slideshowSkipAllBtn: '⏭️ Hiện nhanh',
  slideshowReplayAllBtn: '🔄 Xem lại',
  /** Màn chờ album ảnh trong lúc bức thư đang được viết ở Bước 1 */
  albumWaitingTitle: (count: number) => `Album ${count} khoảnh khắc kỷ niệm`,
  albumWaitingSubtitle:
    'Hãy đọc trọn bức thư trước nhé — từng tấm ảnh sẽ lần lượt hiện ra ngay khi nét bút cuối cùng dừng lại ✨',
  albumReturnToLetterBtn: '← Quay lại đọc bức thư',
  /** Nhãn tiến trình 3 hồi ở thanh footer dưới modal đọc thư */
  stepLetterWriting:
    '✒️ Bước 1/2: Bút đang viết bức thư... (chạm trang giấy để hiện nhanh)',
  stepLetterOnlyWriting:
    '✒️ Bút đang viết thư... (chạm trang giấy để hiện nhanh)',
  stepStartPhotosBtn: (count: number) => `🎞️ Xem ${count} tấm ảnh kỷ niệm →`,
  stepPhotosPlaying: (current: number, total: number) =>
    `🎞️ Bước 2/2: Đang trình chiếu kỷ niệm ${current}/${total}...`,
  stepPreviewDoneHint: (count: number) =>
    `✨ Đã trình chiếu xong thư & ${count} kỷ niệm (nút pháo hoa sẽ hiện ở link thật)`,
} as const;

/* ============================================================================
 * 8. HƯỚNG DẪN TỪNG BƯỚC (OnboardingTour.tsx — có thể xem hoặc bỏ qua)
 * ========================================================================== */
export const ONBOARDING_TOUR_LABELS = {
  progressText: 'Bước {{current}} / {{total}}',
  skipBtn: 'Bỏ qua',
  prevBtn: '← Trước',
  nextBtn: 'Tiếp theo →',
  finishBtn: 'Bắt đầu ngay ✨',
  publicSteps: [
    {
      title: '🎄 Khám phá cây thông Noel 3D',
      description:
        'Kéo để xoay 360°, cuộn hoặc chụm 2 ngón để phóng to/thu nhỏ. Chạm vào khung ảnh trên cây để xem rõ từng ảnh, hoặc chạm ngôi sao đang bay để mở bức thư cổ điển.',
      targetSelector: null,
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '☰ Mở danh sách Tiện ích',
      description:
        'Mọi tính năng chính đều được gom gọn trong nút Tiện ích này để giữ không gian cây thông luôn thoáng đẹp.',
      targetSelector: '[data-tour="hud-menu"]',
      requiresMenuOpen: false,
      side: 'left' as const,
      align: 'start' as const,
    },
    {
      title: '💌 Tạo link cặp đôi riêng tư',
      description:
        'Tạo phòng Giáng Sinh bí mật gửi người thương hoặc bạn bè kèm bức thư viết tay, tối đa 10 ảnh kỷ niệm (có ý nghĩa riêng), nhạc MP3, giọng nói và pháo hoa 3D (trái tim tình yêu nếu chọn ngày quen nhau, hoặc vòng nguyệt quế chúc Giáng Sinh nếu bỏ trống).',
      targetSelector: '[data-tour="couple-create"]',
      requiresMenuOpen: true,
      side: 'left' as const,
      align: 'center' as const,
    },
    {
      title: '✨ Thả điều ước lên bầu trời',
      description:
        'Viết điều ước Giáng Sinh và thả thành ngôi sao phát sáng bay lượn quanh cây thông ở sảnh chung.',
      targetSelector: '[data-tour="release-wish"]',
      requiresMenuOpen: true,
      side: 'left' as const,
      align: 'center' as const,
    },
    {
      title: '🖼️ Show hết 10 ảnh & Treo lại cây thông',
      description:
        'Bấm "Show hết ảnh" để dàn toàn bộ 10 khung ảnh ra trước màn hình và "Treo lại cây thông" để thu gọn về vị trí cũ.',
      targetSelector: '[data-tour="show-all-photos"]',
      requiresMenuOpen: true,
      side: 'left' as const,
      align: 'center' as const,
    },
    {
      title: '🎆 Thử bắn pháo hoa 3D',
      description:
        'Bấm "Thử bắn pháo hoa" để xem trước pháo hoa 10 màu: nhập số ngày yêu nhau để vẽ trái tim tình yêu kèm số ngày phát sáng, hoặc bỏ trống để vẽ vòng nguyệt quế chúc Giáng Sinh (Merry Christmas) cùng tên trên/dưới tuỳ chọn!',
      targetSelector: '[data-tour="test-fireworks"]',
      requiresMenuOpen: true,
      side: 'left' as const,
      align: 'center' as const,
    },
  ],
  coupleSteps: [
    {
      title: '🎄 Món quà Giáng Sinh dành riêng cho bạn',
      description:
        'Kéo để xoay 360° ngắm cây thông tuyết rơi và chạm vào từng khung ảnh treo trên cây để phóng to xem trọn ảnh gốc không bị chói.',
      targetSelector: null,
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '💌 Mở bức thư & 10 ảnh kỷ niệm',
      description:
        'Nhấn vào đây để xem bút lông ngỗng viết bức thư dành riêng cho bạn, nghe lời chúc giọng nói, ngắm lần lượt 10 kỷ niệm và mở màn pháo hoa 3D (trái tim số ngày yêu nhau hoặc vòng nguyệt quế chúc Giáng Sinh kèm tên 2 bạn phát sáng)!',
      targetSelector: '[data-tour="open-letter"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '☰ Menu Tiện ích góc trên',
      description:
        'Tất cả điều khiển phụ (dàn ảnh, chia sẻ QR, thử pháo hoa, bật/tắt nhạc) đều nằm gọn tại nút này.',
      targetSelector: '[data-tour="hud-menu"]',
      requiresMenuOpen: false,
      side: 'left' as const,
      align: 'start' as const,
    },
    {
      title: '🖼️ Dàn hết 10 ảnh & Chia sẻ QR',
      description:
        'Bấm "Show hết ảnh" để dàn đều cả 10 tấm ảnh kỷ niệm ra màn hình và "Treo lại cây thông" để thu về bất cứ lúc nào.',
      targetSelector: '[data-tour="show-all-photos"]',
      requiresMenuOpen: true,
      side: 'left' as const,
      align: 'center' as const,
    },
    {
      title: '🎆 Thử bắn pháo hoa 3D',
      description:
        'Mở "Thử bắn pháo hoa" để bắn lại hoặc thử nghiệm màn pháo hoa trái tim số ngày yêu nhau hay vòng nguyệt quế chúc Giáng Sinh kèm tên phát sáng trên/dưới. Bấm "❓ Hướng dẫn" góc trên để xem lại bất cứ lúc nào!',
      targetSelector: '[data-tour="test-fireworks"]',
      requiresMenuOpen: true,
      side: 'left' as const,
      align: 'center' as const,
    },
  ],
  /** Hướng dẫn chi tiết trong Modal Thả điều ước công khai */
  wishFormSteps: [
    {
      title: '✍️ Tên của bạn & người nhận',
      description:
        'Nhập tên của bạn (bắt buộc) và tên người muốn gửi lời chúc (tuỳ chọn). Tên sẽ hiển thị trên lời mở đầu và chữ ký của bức thư cổ điển.',
      targetSelector: '[data-tour="wish-names"]',
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '📜 Nội dung điều ước công khai',
      description:
        'Viết lời chúc Giáng Sinh (tối đa 500 ký tự, ô nhập tự giãn dòng theo độ dài). Lưu ý: điều ước ở sảnh chung sẽ hiển thị công khai cho mọi người cùng mở đọc.',
      targetSelector: '[data-tour="wish-message"]',
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '⭐ Chọn màu ngôi sao phát sáng',
      description:
        'Chọn màu ánh sáng cho ngôi sao điều ước sẽ bay lượn quanh cây thông 3D và màu hào quang khi ai đó chạm vào để đọc.',
      targetSelector: '[data-tour="wish-color"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '✨ Thả điều ước lên bầu trời',
      description:
        'Kiểm tra xong bấm "Thả lên bầu trời" — ngôi sao của bạn sẽ bay vút lên quanh cây thông ngay lập tức (giới hạn 5 lượt/giờ để chống spam).',
      targetSelector: '[data-tour="wish-submit"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'end' as const,
    },
  ],
  /** Hướng dẫn chi tiết trong Modal Tạo link cặp đôi riêng tư */
  coupleFormSteps: [
    {
      title: '💌 Nhập tên bạn & người nhận',
      description:
        'Điền tên của bạn và tên người nhận (bắt buộc). Hai tên này sẽ hiện trên lời chào bức thư, tiêu đề không gian riêng và phát sáng liền nét ở trên/dưới màn pháo hoa 3D.',
      targetSelector: '[data-tour="couple-names"]',
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '❤️ Tiêu đề & Ngày bắt đầu yêu nhau',
      description:
        'Đặt tiêu đề phòng riêng và tuỳ chọn ngày bắt đầu yêu nhau (chọn nhanh tháng/năm). Có chọn ngày sẽ bắn pháo hoa trái tim tình yêu kèm số ngày phát sáng liền nét; không chọn ngày sẽ vẽ vòng nguyệt quế chúc Giáng Sinh (Merry Christmas) kèm tên 2 bạn trên/dưới. Bấm "🎆 Bắn thử" bên cạnh để tạm ẩn form và xem trước — xong hoặc dừng sẽ tự mở lại form!',
      targetSelector: '[data-tour="couple-anniversary"]',
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '✒️ Bức thư gửi người ấy',
      description:
        'Viết bức thư Giáng Sinh ngọt ngào nhất (tối đa 2.000 ký tự). Khi người thương mở link, cây bút lông ngỗng châu Âu sẽ tự viết tay từng dòng lên tờ giấy cổ điển.',
      targetSelector: '[data-tour="couple-message"]',
      requiresMenuOpen: false,
      side: 'bottom' as const,
      align: 'center' as const,
    },
    {
      title: '⭐ Màu ngôi sao điều ước',
      description:
        'Chọn sắc màu chủ đạo cho ngôi sao bay quanh cây thông riêng và màu ánh sáng khi người ấy mở bức thư.',
      targetSelector: '[data-tour="couple-color"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '🖼️ Tải 10 ảnh kỷ niệm & viết ý nghĩa riêng',
      description:
        'Chọn tối đa 10 tấm ảnh đẹp nhất (tự nén mượt & hiện trọn ảnh không cắt). Sau khi thêm ảnh, bạn có thể viết dòng kỷ niệm riêng (tối đa 220 ký tự) cho từng tấm để chạy chữ sau khi đọc xong thư!',
      targetSelector: '[data-tour="couple-photos"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '🎵 Tải nhạc nền riêng (.mp3 / .m4a)',
      description:
        'Tải lên bài hát kỷ niệm của 2 bạn (tối đa 8MB). Bài hát sẽ tự phát và lặp lại liên tục trong phòng đôi (nếu bỏ trống sẽ dùng nhạc Giáng Sinh mặc định).',
      targetSelector: '[data-tour="couple-audio"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '🎙️ Ghi âm lời chúc giọng nói (60s)',
      description:
        'Bấm ghi âm trực tiếp lời chúc bằng giọng thật của bạn (tối đa 60 giây) hoặc chọn file có sẵn. Khi người thương bấm nghe, nhạc nền sẽ tự nhỏ xuống trên cả điện thoại và PC.',
      targetSelector: '[data-tour="couple-voice"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '🔐 Tuỳ chọn Mật mã & Hẹn giờ mở quà',
      description:
        'Chỉ bấm mở mục này nếu bạn muốn đặt mật mã kỷ niệm (4–12 ký tự) hoặc hẹn giờ đếm ngược (+2 tiếng mặc định). Nếu không chọn (hoặc đóng lại), người nhận mở link sẽ xem được ngay!',
      targetSelector: '[data-tour="couple-advanced"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'center' as const,
    },
    {
      title: '👁️ Xem trước & Tạo link bí mật',
      description:
        'Bấm "👁️ Xem trước" để kiểm tra thử bức thư + album ảnh trước khi gửi, sau đó bấm "✨ Tạo link bí mật" để nhận đường link riêng tư khó dò và mã QR gửi người thương nhé!',
      targetSelector: '[data-tour="couple-actions"]',
      requiresMenuOpen: false,
      side: 'top' as const,
      align: 'end' as const,
    },
  ],
} as const;
