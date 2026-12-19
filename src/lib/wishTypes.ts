import { WISH_TEXT_LIMITS } from '../config/constants';

export { WISH_TEXT_LIMITS };

export type StarColor =
  | 'gold'
  | 'red'
  | 'rose'
  | 'amber'
  | 'emerald'
  | 'ice'
  | 'lavender'
  | 'pearl';

export interface StarColorSpec {
  id: StarColor;
  label: string;
  hex: string;
  glowHex: string;
  threeColor: number;
  threeGlow: number;
}

export const STAR_COLOR_SPECS: Record<StarColor, StarColorSpec> = {
  gold: {
    id: 'gold',
    label: 'Vàng ấm',
    hex: '#ffd166',
    glowHex: '#ffb703',
    threeColor: 0xffe082,
    threeGlow: 0xffb703,
  },
  red: {
    id: 'red',
    label: 'Đỏ Giáng Sinh',
    hex: '#ff4d5a',
    glowHex: '#e63946',
    threeColor: 0xff5964,
    threeGlow: 0xd92638,
  },
  rose: {
    id: 'rose',
    label: 'Hồng lãng mạn',
    hex: '#ff7aa2',
    glowHex: '#ff4d6d',
    threeColor: 0xff85ad,
    threeGlow: 0xff4d6d,
  },
  amber: {
    id: 'amber',
    label: 'Cam ấm áp',
    hex: '#ff9f5a',
    glowHex: '#f77f00',
    threeColor: 0xffaa66,
    threeGlow: 0xf77f00,
  },
  emerald: {
    id: 'emerald',
    label: 'Xanh thông',
    hex: '#80ed99',
    glowHex: '#38b000',
    threeColor: 0x80ed99,
    threeGlow: 0x2ec4b6,
  },
  ice: {
    id: 'ice',
    label: 'Xanh băng',
    hex: '#72efdd',
    glowHex: '#4cc9f0',
    threeColor: 0x90f1ef,
    threeGlow: 0x4cc9f0,
  },
  lavender: {
    id: 'lavender',
    label: 'Tím mộng mơ',
    hex: '#d0a2ff',
    glowHex: '#9d4edd',
    threeColor: 0xd8b4fe,
    threeGlow: 0x9d4edd,
  },
  pearl: {
    id: 'pearl',
    label: 'Trắng ánh trăng',
    hex: '#f0f7ff',
    glowHex: '#90e0ef',
    threeColor: 0xf5faff,
    threeGlow: 0xa8dadc,
  },
};

export const STAR_COLOR_LIST: StarColorSpec[] = [
  STAR_COLOR_SPECS.gold,
  STAR_COLOR_SPECS.red,
  STAR_COLOR_SPECS.rose,
  STAR_COLOR_SPECS.amber,
  STAR_COLOR_SPECS.emerald,
  STAR_COLOR_SPECS.ice,
  STAR_COLOR_SPECS.lavender,
  STAR_COLOR_SPECS.pearl,
];

export function isValidStarColor(value: unknown): value is StarColor {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(STAR_COLOR_SPECS, value)
  );
}

export interface CouplePhotoItem {
  url: string;
  title: string;
  aspect: number;
  caption?: string;
}

export interface WishItem {
  id: string;
  authorName: string;
  recipientName: string | null;
  message: string;
  starColor: StarColor;
  isPublic: boolean;
  createdAt: string;
}

export interface CoupleRoomSummary {
  slug: string;
  senderName: string;
  receiverName: string;
  title: string | null;
  hasPasscode: boolean;
  unlockAt: string | null;
  photoUrls: CouplePhotoItem[];
  audioUrl: string | null;
  voiceUrl: string | null;
  anniversaryDate: string | null;
  createdAt: string;
}

export type RoomApiResponse =
  | {
    configured: boolean;
    notFound?: boolean;
    locked: true;
    lockReason: 'time' | 'passcode';
    room: {
      slug: string;
      senderName: string;
      receiverName: string;
      title: string | null;
      hasPasscode: boolean;
      unlockAt: string | null;
    };
  }
  | {
    configured: boolean;
    notFound?: boolean;
    locked: false;
    room: CoupleRoomSummary;
    wishes: WishItem[];
  };

