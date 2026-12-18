import type { RoomConfig, RoomId } from './types';

export const ROOMS: RoomConfig[] = [
  {
    id: 'pixel',
    name: 'Pixel',
    requiresApproval: false,
    tagline: 'Instant Booking · Collaboration Suite',
    accent: 'indigo',
    imageUrl: '/rooms/pixel.jpeg',
  },
  {
    id: 'quantum',
    name: 'Quantum',
    requiresApproval: false,
    tagline: 'Instant Booking · Strategy Room',
    accent: 'cyan',
    imageUrl: '/rooms/quantum.jpeg',
  },
  {
    id: 'nova',
    name: 'Nova',
    requiresApproval: false,
    tagline: 'Instant Booking · Focus & Sync',
    accent: 'violet',
    imageUrl: '/rooms/nova.jpeg',
  },
  {
    id: 'nebula',
    name: 'Nebula',
    requiresApproval: true,
    tagline: 'Executive Room · Admin Approval Required',
    accent: 'amber',
    imageUrl: '/rooms/nebula.jpeg',
  },
];

export const BUSINESS_START_HOUR = 9;
export const BUSINESS_END_HOUR = 18;
export const SLOT_MINUTES = 30;
export const STARTING_SOON_MINUTES = 15;
export const TIMEZONE = 'Asia/Kolkata';

export interface AppConfig {
  appName: string;
  appBaseUrl: string;
  databaseUrl: string;
  adminEmails: string[];
  approvalTokenTtlHours: number;
  resend: {
    apiKey: string;
    fromEmail: string;
  };
}

export function getConfig(): AppConfig {
  const rawAdmins = process.env.ADMIN_EMAILS || process.env.APPROVER_EMAIL || '';
  const adminEmails = rawAdmins
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return {
    appName: process.env.APP_NAME || 'Omega Financial',
    appBaseUrl: (process.env.APP_BASE_URL || '').replace(/\/+$/, ''),
    databaseUrl: (process.env.DATABASE_URL || '').trim(),
    adminEmails,
    approvalTokenTtlHours: Math.max(1, Number(process.env.APPROVAL_TOKEN_TTL_HOURS || 48)),
    resend: {
      apiKey: (process.env.RESEND_API_KEY || '').trim(),
      fromEmail: (
        process.env.RESEND_FROM_EMAIL || 'Omega Financial <onboarding@resend.dev>'
      ).trim(),
    },
  };
}

export function findRoom(roomId: string): RoomConfig | null {
  return ROOMS.find((r) => r.id === (roomId as RoomId)) || null;
}
