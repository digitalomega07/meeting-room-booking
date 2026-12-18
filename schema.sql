-- Neon PostgreSQL Schema (also auto-created on startup if missing)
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

CREATE INDEX IF NOT EXISTS idx_room_date_status
  ON bookings (room_id, booking_date, status);

CREATE INDEX IF NOT EXISTS idx_action_token
  ON bookings (action_token);

CREATE INDEX IF NOT EXISTS idx_status_created
  ON bookings (status, created_at);

CREATE INDEX IF NOT EXISTS idx_clerk_user_id
  ON bookings (clerk_user_id);

-- New accounts stay pending until an admin approves them in the dashboard.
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

CREATE INDEX IF NOT EXISTS idx_user_approval_status
  ON user_approvals (status, created_at);
