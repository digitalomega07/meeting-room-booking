import { Pool, neonConfig } from '@neondatabase/serverless';
import { getConfig } from './config';

if (typeof WebSocket !== 'undefined') {
  neonConfig.webSocketConstructor = WebSocket;
}

const CREATE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id VARCHAR(32) NOT NULL,
  room_name VARCHAR(64) NOT NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  title VARCHAR(200) NOT NULL,
  booked_by VARCHAR(120) NOT NULL,
  requester_email VARCHAR(190) NOT NULL,
  clerk_user_id VARCHAR(128) DEFAULT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'approved'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  action_token CHAR(64) DEFAULT NULL,
  token_expires_at TIMESTAMP DEFAULT NULL,
  approver_email VARCHAR(190) DEFAULT NULL,
  decided_by_user_id VARCHAR(128) DEFAULT NULL,
  decided_by_email VARCHAR(190) DEFAULT NULL,
  decision_note VARCHAR(255) DEFAULT NULL,
  decided_at TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS clerk_user_id VARCHAR(128) DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS decided_by_user_id VARCHAR(128) DEFAULT NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS decided_by_email VARCHAR(190) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_room_date_status ON bookings (room_id, booking_date, status);
CREATE INDEX IF NOT EXISTS idx_action_token ON bookings (action_token);
CREATE INDEX IF NOT EXISTS idx_status_created ON bookings (status, created_at);
CREATE INDEX IF NOT EXISTS idx_clerk_user_id ON bookings (clerk_user_id);

CREATE TABLE IF NOT EXISTS user_approvals (
  clerk_user_id VARCHAR(128) PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note VARCHAR(255) DEFAULT NULL,
  decided_by_user_id VARCHAR(128) DEFAULT NULL,
  decided_by_email VARCHAR(190) DEFAULT NULL,
  decided_at TIMESTAMP DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_approval_status ON user_approvals (status, created_at);
`;

const SCHEMA_VERSION = 2;

declare global {
  var __neonPool: Pool | undefined;
  var __neonSchemaInitPromise: Promise<void> | undefined;
  var __neonSchemaVersion: number | undefined;
}

export function getPool(): Pool {
  if (globalThis.__neonPool) return globalThis.__neonPool;

  const cfg = getConfig();
  if (!cfg.databaseUrl) {
    throw new Error('DATABASE_URL is not configured in environment variables.');
  }

  globalThis.__neonPool = new Pool({ connectionString: cfg.databaseUrl });
  return globalThis.__neonPool;
}

export async function ensureSchema(): Promise<void> {
  if (
    globalThis.__neonSchemaInitPromise &&
    globalThis.__neonSchemaVersion === SCHEMA_VERSION
  ) {
    return globalThis.__neonSchemaInitPromise;
  }

  const p = getPool();
  globalThis.__neonSchemaVersion = SCHEMA_VERSION;
  globalThis.__neonSchemaInitPromise = p
    .query(CREATE_SCHEMA_SQL)
    .then(() => undefined)
    .catch((err) => {
      globalThis.__neonSchemaInitPromise = undefined;
      globalThis.__neonSchemaVersion = undefined;
      throw err;
    });

  return globalThis.__neonSchemaInitPromise;
}
