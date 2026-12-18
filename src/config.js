require('dotenv').config();

const ROOMS = [
  {
    id: 'pixel',
    name: 'Pixel',
    requiresApproval: false,
    tagline: 'Instant Booking · Collaboration Suite',
    accent: 'indigo',
  },
  {
    id: 'quantum',
    name: 'Quantum',
    requiresApproval: false,
    tagline: 'Instant Booking · Strategy Room',
    accent: 'cyan',
  },
  {
    id: 'nova',
    name: 'Nova',
    requiresApproval: false,
    tagline: 'Instant Booking · Focus & Sync',
    accent: 'violet',
  },
  {
    id: 'nebula',
    name: 'Nebula',
    requiresApproval: true,
    tagline: 'Executive Room · Approval Required',
    accent: 'amber',
  },
];

const BUSINESS_START_HOUR = 9;
const BUSINESS_END_HOUR = 19;
const SLOT_MINUTES = 30;
const STARTING_SOON_MINUTES = 15;
const TIMEZONE = 'Asia/Kolkata';

function getConfig() {
  return {
    port: Number(process.env.PORT || 3000),
    appName: process.env.APP_NAME || 'Omega Financial',
    appBaseUrl: (process.env.APP_BASE_URL || '').replace(/\/+$/, ''),
    db: {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      database: process.env.DB_NAME || '',
      user: process.env.DB_USER || '',
      password: process.env.DB_PASS || '',
    },
    approverEmail: (process.env.APPROVER_EMAIL || 'sameer.sheikh@omegafinancial.co.in').trim(),
    approverPin: String(process.env.APPROVER_PIN || ''),
    approvalTokenTtlHours: Math.max(1, Number(process.env.APPROVAL_TOKEN_TTL_HOURS || 48)),
    smtp: {
      host: (process.env.SMTP_HOST || '').trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
      user: (process.env.SMTP_USER || '').trim(),
      pass: String(process.env.SMTP_PASS || ''),
      fromEmail: (process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '').trim(),
      fromName: (process.env.SMTP_FROM_NAME || 'Omega Financial Room Booking').trim(),
    },
  };
}

function findRoom(roomId) {
  return ROOMS.find((r) => r.id === roomId) || null;
}

module.exports = {
  ROOMS,
  BUSINESS_START_HOUR,
  BUSINESS_END_HOUR,
  SLOT_MINUTES,
  STARTING_SOON_MINUTES,
  TIMEZONE,
  getConfig,
  findRoom,
};
