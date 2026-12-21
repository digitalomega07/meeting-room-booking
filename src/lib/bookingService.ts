import crypto from 'crypto';
import type { Pool, PoolClient } from '@neondatabase/serverless';
import {
  ROOMS,
  BUSINESS_START_HOUR,
  BUSINESS_END_HOUR,
  SLOT_MINUTES,
  STARTING_SOON_MINUTES,
  TIMEZONE,
  getConfig,
  findRoom,
} from './config';
import { ensureSchema, getPool } from './db';
import { listUserApprovals } from './userApprovalService';
import { sendBookingStatusEmail } from './mailer';
import type {
  ApprovalLookupResult,
  AuthUserContext,
  BookingStatus,
  DashboardPayload,
  DashboardView,
  IstNowParts,
  PublicBooking,
  RoomDayStatus,
  RoomId,
} from './types';

interface BookingDbRow {
  id: number;
  room_id: RoomId;
  room_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  title: string;
  booked_by: string;
  requester_email: string;
  clerk_user_id: string | null;
  status: BookingStatus;
  action_token: string | null;
  token_expires_at: string | null;
  approver_email: string | null;
  decided_by_user_id: string | null;
  decided_by_email: string | null;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
}

interface AdminDecisionResult {
  ok: boolean;
  message: string;
  booking: PublicBooking | null;
  email?: { delivered: boolean; sentTo: string[]; message: string };
}

const BOOKING_SELECT_COLUMNS = `
  id,
  room_id,
  room_name,
  TO_CHAR(booking_date, 'YYYY-MM-DD') AS booking_date,
  TO_CHAR(start_time, 'HH24:MI') AS start_time,
  TO_CHAR(end_time, 'HH24:MI') AS end_time,
  title,
  booked_by,
  requester_email,
  clerk_user_id,
  status,
  action_token,
  TO_CHAR(token_expires_at, 'YYYY-MM-DD HH24:MI:SS') AS token_expires_at,
  approver_email,
  decided_by_user_id,
  decided_by_email,
  decision_note,
  TO_CHAR(decided_at, 'YYYY-MM-DD HH24:MI:SS') AS decided_at,
  TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at
`;

export function getIstNowParts(): IstNowParts {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(now)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const hour = parts.hour === '24' ? '00' : parts.hour;
  const isoDate = `${parts.year}-${parts.month}-${parts.day}`;
  const hm = `${hour}:${parts.minute}`;
  const hms = `${hm}:${parts.second}`;

  const displayLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(now);

  return {
    isoDate,
    hm,
    hms,
    datetimeStr: `${isoDate} ${hms}`,
    minuteOfDay: Number(hour) * 60 + Number(parts.minute),
    displayLabel,
  };
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function addHoursIstDatetime(hours: number): string {
  const future = new Date(Date.now() + hours * 3600 * 1000);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(future)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}:${parts.second}`;
}

function toMinuteOfDay(timeStr: string): number {
  const [hh, mm] = String(timeStr).slice(0, 5).split(':').map(Number);
  return hh * 60 + mm;
}

/** 00:00 means midnight at the end of the booking day, not the start of it. */
function toEndMinuteOfDay(timeStr: string): number {
  const minutes = toMinuteOfDay(timeStr);
  return minutes === 0 ? 24 * 60 : minutes;
}

function formatHm(timeStr: string): string {
  return String(timeStr || '').slice(0, 5);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizePublicRow(row: BookingDbRow): PublicBooking {
  return {
    id: row.id,
    room_id: row.room_id,
    room_name: row.room_name,
    booking_date: row.booking_date,
    start_time: formatHm(row.start_time),
    end_time: formatHm(row.end_time),
    title: row.title,
    booked_by: row.booked_by,
    requester_email: row.requester_email,
    clerk_user_id: row.clerk_user_id,
    status: row.status,
    decision_note: row.decision_note || '',
    decided_by_email: row.decided_by_email || null,
    decided_at: row.decided_at || null,
    created_at: row.created_at,
  };
}

export interface CreateBookingInput {
  roomId?: string;
  title?: string;
  bookedBy?: string;
  bookingDate?: string;
  startTime?: string;
  endTime?: string;
}

function validateBookingInput(input: CreateBookingInput, userCtx: AuthUserContext): string | null {
  const room = findRoom(String(input.roomId || '').trim());
  if (!room) return 'Invalid room selected.';

  const title = String(input.title || '').trim();
  const bookedBy = String(input.bookedBy || userCtx.fullName || '').trim();
  const date = String(input.bookingDate || '').trim();
  const start = String(input.startTime || '').trim();
  const end = String(input.endTime || '').trim();

  if (!title || title.length > 200) return 'Please enter a valid meeting title (1–200 characters).';
  if (!bookedBy || bookedBy.length > 120) return 'Please enter your name (1–120 characters).';
  if (!isValidEmail(userCtx.email)) return 'Your account must have a valid email address.';
  if (!isValidIsoDate(date)) return 'Invalid booking date.';
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return 'Invalid time format.';

  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (sm % SLOT_MINUTES !== 0 || em % SLOT_MINUTES !== 0) {
    return 'Start and end times must align with 30-minute slots.';
  }

  const startMin = sh * 60 + sm;
  const endMin = toEndMinuteOfDay(end);
  const minBound = BUSINESS_START_HOUR * 60;
  const lastStart = BUSINESS_END_HOUR * 60;
  const maxEnd = 24 * 60; // 00:00 is midnight at the end of the booking day.

  if (endMin <= startMin) return 'End time must be after start time.';
  if (startMin < minBound || startMin > lastStart || endMin > maxEnd) {
    return `Bookings must start between ${String(BUSINESS_START_HOUR).padStart(2, '0')}:00 and ${String(BUSINESS_END_HOUR).padStart(2, '0')}:00 IST and end by 00:00 IST.`;
  }

  const ist = getIstNowParts();
  if (date < ist.isoDate || (date === ist.isoDate && startMin < ist.minuteOfDay - 1)) {
    return 'Cannot book a date or time slot in the past.';
  }

  return null;
}

/** Serializes booking writes for one room/day so two users cannot take the same slot. */
async function lockRoomDate(
  db: Pool | PoolClient,
  roomId: RoomId,
  bookingDate: string
): Promise<void> {
  await db.query(
    `SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))`,
    [roomId, bookingDate]
  );
}

/** Pending requests may overlap; only approved bookings reserve a slot. */
async function findApprovedOverlap(
  db: Pool | PoolClient,
  roomId: RoomId,
  bookingDate: string,
  startTime: string,
  endTime: string,
  excludeId: number | null = null,
  forUpdate = false
): Promise<Pick<BookingDbRow, 'id' | 'title' | 'booked_by' | 'start_time' | 'end_time'> | null> {
  type OverlapRow = Pick<BookingDbRow, 'id' | 'title' | 'booked_by' | 'start_time' | 'end_time'>;

  const startMin = toMinuteOfDay(startTime);
  const endMin = toEndMinuteOfDay(endTime);
  const params: unknown[] = [roomId, bookingDate];

  let sql = `
    SELECT id, title, booked_by,
           TO_CHAR(start_time, 'HH24:MI') AS start_time,
           TO_CHAR(end_time, 'HH24:MI') AS end_time
    FROM bookings
    WHERE room_id = $1
      AND booking_date = $2::date
      AND status = 'approved'`;

  if (excludeId !== null) {
    params.push(excludeId);
    sql += ` AND id <> $${params.length}`;
  }
  sql += ' ORDER BY start_time ASC';
  if (forUpdate) sql += ' FOR UPDATE';

  const res = await db.query<OverlapRow>(sql, params);
  // Compare in JS so 00:00 is treated as 24:00 (end of the same booking day).
  for (const row of res.rows) {
    const rowStart = toMinuteOfDay(row.start_time);
    const rowEnd = toEndMinuteOfDay(row.end_time);
    if (rowStart < endMin && rowEnd > startMin) return row;
  }
  return null;
}

export async function createBooking(
  input: CreateBookingInput,
  userCtx: AuthUserContext,
  fallbackBaseUrl = ''
): Promise<{ ok: boolean; message: string }> {
  if (userCtx.approvalStatus !== 'approved') {
    return {
      ok: false,
      message:
        userCtx.approvalStatus === 'rejected'
          ? 'Your account was not approved. Contact an administrator.'
          : 'Your account is awaiting admin approval. You can browse rooms, but booking is disabled until an admin approves you.',
    };
  }

  const err = validateBookingInput(input, userCtx);
  if (err) return { ok: false, message: err };

  await ensureSchema();
  const cfg = getConfig();
  const room = findRoom(String(input.roomId).trim())!;
  const requiresApproval = room.requiresApproval;

  const date = String(input.bookingDate).trim();
  const start = `${String(input.startTime).trim()}:00`;
  const end = `${String(input.endTime).trim()}:00`;
  const title = String(input.title).trim();
  const bookedBy = String(input.bookedBy || userCtx.fullName).trim();
  const requesterEmail = userCtx.email;

  let rawToken: string | null = null;
  let tokenHash: string | null = null;
  let expiresAt: string | null = null;
  let approverEmail: string | null = null;

  if (requiresApproval) {
    rawToken = crypto.randomBytes(32).toString('hex');
    tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    expiresAt = addHoursIstDatetime(cfg.approvalTokenTtlHours);
    approverEmail = cfg.adminEmails[0] || null;
  }

  const createdAt = getIstNowParts().datetimeStr;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await lockRoomDate(client, room.id, date);

    const conflict = await findApprovedOverlap(client, room.id, date, start, end, null, true);
    if (conflict) {
      await client.query('ROLLBACK');
      return {
        ok: false,
        message: `Time conflict with existing booking "${conflict.title}" (${formatHm(conflict.start_time)}–${formatHm(conflict.end_time)}).`,
      };
    }

    const status: BookingStatus = requiresApproval ? 'pending' : 'approved';
    const insertRes = await client.query<{ id: number }>(
      `INSERT INTO bookings (
        room_id, room_name, booking_date, start_time, end_time,
        title, booked_by, requester_email, clerk_user_id, status,
        action_token, token_expires_at, approver_email, created_at
      ) VALUES ($1, $2, $3::date, $4::time, $5::time, $6, $7, $8, $9, $10, $11, $12::timestamp, $13, $14::timestamp)
      RETURNING id`,
      [
        room.id,
        room.name,
        date,
        start,
        end,
        title,
        bookedBy,
        requesterEmail,
        userCtx.userId,
        status,
        tokenHash,
        expiresAt,
        approverEmail,
        createdAt,
      ]
    );

    await client.query('COMMIT');

    const bookingPayload = {
      id: insertRes.rows[0].id,
      room_id: room.id,
      room_name: room.name,
      booking_date: date,
      start_time: start,
      end_time: end,
      title,
      booked_by: bookedBy,
      requester_email: requesterEmail,
      status,
    };

    if (requiresApproval && rawToken) {
      const mailRes = await sendBookingStatusEmail(bookingPayload, {
        fallbackBaseUrl,
        rawToken,
      });
      const suffix = mailRes.ok
        ? 'Pending confirmation & approval emails sent via Resend.'
        : 'Submitted to the Admin Approval queue for review.';
      return {
        ok: true,
        message: `Nebula request submitted for ${date} (${formatHm(start)}–${formatHm(end)} IST). ${suffix}`,
      };
    }

    const mailRes = await sendBookingStatusEmail(bookingPayload, {
      fallbackBaseUrl,
    });
    const emailNote = mailRes.ok ? ' Confirmation email sent.' : '';
    return {
      ok: true,
      message: `Booked ${room.name} on ${date} (${formatHm(start)}–${formatHm(end)} IST).${emailNote}`,
    };
  } catch (ex) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    const msg = ex instanceof Error ? ex.message : 'Unknown database error';
    return { ok: false, message: `Database error: ${msg}` };
  } finally {
    client.release();
  }
}

export async function getBookingForApproval(id: number, rawToken: string): Promise<ApprovalLookupResult> {
  await ensureSchema();
  if (!Number.isInteger(id) || id <= 0 || !/^[a-f0-9]{64}$/.test(String(rawToken || ''))) {
    return { booking: null, error: 'Invalid or malformed approval link.', conflict: null };
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const res = await getPool().query<BookingDbRow>(
    `SELECT ${BOOKING_SELECT_COLUMNS} FROM bookings WHERE id = $1 LIMIT 1`,
    [id]
  );
  const row = res.rows[0];

  if (!row) {
    return { booking: null, error: 'Booking request not found.', conflict: null };
  }
  if (row.status !== 'pending') {
    return {
      booking: sanitizePublicRow(row),
      error: `This request has already been ${row.status}.`,
      conflict: null,
    };
  }
  if (!row.action_token || !timingSafeEqualHex(row.action_token, tokenHash)) {
    return { booking: null, error: 'Invalid approval token.', conflict: null };
  }

  const istNow = getIstNowParts().datetimeStr;
  if (row.token_expires_at && row.token_expires_at < istNow) {
    return {
      booking: sanitizePublicRow(row),
      error: 'This approval link has expired.',
      conflict: null,
    };
  }

  const conflict = await findApprovedOverlap(
    getPool(),
    row.room_id,
    row.booking_date,
    row.start_time,
    row.end_time,
    row.id,
    false
  );

  return {
    booking: sanitizePublicRow(row),
    error: null,
    conflict: conflict
      ? `Conflict alert: this room already has "${conflict.title}" (${formatHm(conflict.start_time)}–${formatHm(conflict.end_time)}) on ${row.booking_date}.`
      : null,
  };
}

async function applyAdminDecision(
  id: number,
  decision: 'approve' | 'reject',
  note: string,
  adminCtx: AuthUserContext,
  rawToken: string | null,
  fallbackBaseUrl = ''
): Promise<AdminDecisionResult> {
  if (!adminCtx.isAdmin) {
    return { ok: false, message: 'Only admins can approve or reject room requests.', booking: null };
  }
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: 'Invalid booking ID.', booking: null };
  }
  if (rawToken !== null && !/^[a-f0-9]{64}$/.test(rawToken)) {
    return { ok: false, message: 'Invalid approval token.', booking: null };
  }

  await ensureSchema();
  const tokenHash = rawToken ? crypto.createHash('sha256').update(rawToken).digest('hex') : null;
  const cleanNote = String(note || '').trim().slice(0, 255);
  const decidedAt = getIstNowParts().datetimeStr;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    // Lock the room/day first, before locking the request row, to avoid deadlocks
    // with concurrent booking writes that take the same lock in the same order.
    const target = await client.query<{
      room_id: RoomId;
      booking_date: string;
    }>(
      `SELECT room_id, TO_CHAR(booking_date, 'YYYY-MM-DD') AS booking_date
       FROM bookings WHERE id = $1`,
      [id]
    );
    if (target.rows[0]) {
      await lockRoomDate(client, target.rows[0].room_id, target.rows[0].booking_date);
    }

    const res = await client.query<BookingDbRow>(
      `SELECT ${BOOKING_SELECT_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
      [id]
    );
    const row = res.rows[0];

    if (!row) {
      await client.query('ROLLBACK');
      return { ok: false, message: 'Booking request not found.', booking: null };
    }
    if (row.status !== 'pending') {
      await client.query('ROLLBACK');
      return {
        ok: false,
        message: `This request was already ${row.status}.`,
        booking: sanitizePublicRow(row),
      };
    }

    if (tokenHash !== null) {
      if (!row.action_token || !timingSafeEqualHex(row.action_token, tokenHash)) {
        await client.query('ROLLBACK');
        return { ok: false, message: 'Invalid approval token.', booking: null };
      }
      if (row.token_expires_at && row.token_expires_at < decidedAt) {
        await client.query('ROLLBACK');
        return {
          ok: false,
          message: 'This approval link has expired.',
          booking: sanitizePublicRow(row),
        };
      }
    }

    if (decision === 'approve') {
      const conflict = await findApprovedOverlap(
        client,
        row.room_id,
        row.booking_date,
        row.start_time,
        row.end_time,
        row.id,
        true
      );
      if (conflict) {
        await client.query('ROLLBACK');
        return {
          ok: false,
          message: `Cannot approve: this room already has "${conflict.title}" (${formatHm(conflict.start_time)}–${formatHm(conflict.end_time)}) on ${row.booking_date}.`,
          booking: sanitizePublicRow(row),
        };
      }
    }

    const newStatus: BookingStatus = decision === 'approve' ? 'approved' : 'rejected';
    await client.query(
      `UPDATE bookings
       SET status = $1,
           action_token = NULL,
           decision_note = $2,
           decided_by_user_id = $3,
           decided_by_email = $4,
           decided_at = $5::timestamp
       WHERE id = $6`,
      [
        newStatus,
        cleanNote || null,
        adminCtx.userId,
        adminCtx.email?.toLowerCase() || null,
        decidedAt,
        id,
      ]
    );

    await client.query('COMMIT');

    const updated: BookingDbRow = {
      ...row,
      status: newStatus,
      decision_note: cleanNote,
      decided_by_user_id: adminCtx.userId,
      decided_by_email: adminCtx.email?.toLowerCase() || null,
      decided_at: decidedAt,
    };

    const mailRes = await sendBookingStatusEmail(updated, {
      fallbackBaseUrl,
      actorEmail: adminCtx.email,
    });
    const attempted = mailRes.attempted || mailRes.sentTo;
    const delivered =
      mailRes.ok && attempted.length > 0 && attempted.every((e) => mailRes.sentTo.includes(e));
    if (!delivered) {
      console.error(
        `Approval email not fully delivered for booking ${id}: ${mailRes.message} (attempted: ${attempted.join(', ') || 'none'}; sent: ${mailRes.sentTo.join(', ') || 'none'})`
      );
    }

    const baseMsg =
      newStatus === 'approved'
        ? 'Nebula booking approved and confirmed on the dashboard!'
        : 'Nebula booking request has been rejected.';
    const mailNote = delivered
      ? ' Confirmation email sent.'
      : ` Notification email failed: ${mailRes.message}`;

    return {
      ok: true,
      message: `${baseMsg}${mailNote}`,
      booking: sanitizePublicRow(updated),
      email: {
        delivered,
        sentTo: mailRes.sentTo,
        message: mailRes.message,
      },
    };
  } catch (ex) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    const msg = ex instanceof Error ? ex.message : 'Unknown database error';
    return { ok: false, message: `Database error: ${msg}`, booking: null };
  } finally {
    client.release();
  }
}

export async function decideNebulaBookingByAdmin(
  id: number,
  decision: 'approve' | 'reject',
  note: string,
  adminCtx: AuthUserContext,
  fallbackBaseUrl = ''
) {
  return applyAdminDecision(id, decision, note, adminCtx, null, fallbackBaseUrl);
}

export async function decideNebulaBookingByToken(
  id: number,
  rawToken: string,
  decision: 'approve' | 'reject',
  note: string,
  adminCtx: AuthUserContext,
  fallbackBaseUrl = ''
) {
  return applyAdminDecision(id, decision, note, adminCtx, rawToken, fallbackBaseUrl);
}

export async function cancelBooking(
  id: number,
  userCtx: AuthUserContext,
  fallbackBaseUrl = ''
): Promise<{ ok: boolean; message: string }> {
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, message: 'Invalid booking ID.' };
  }

  await ensureSchema();
  const res = await getPool().query<BookingDbRow>(
    `SELECT ${BOOKING_SELECT_COLUMNS} FROM bookings WHERE id = $1 LIMIT 1`,
    [id]
  );
  const row = res.rows[0];

  if (!row) return { ok: false, message: 'Booking not found.' };
  if (row.status !== 'approved' && row.status !== 'pending') {
    return { ok: false, message: 'Only active or pending bookings can be cancelled.' };
  }

  const isOwnerById = Boolean(row.clerk_user_id && row.clerk_user_id === userCtx.userId);
  const isOwnerByEmail =
    Boolean(userCtx.email) &&
    row.requester_email.toLowerCase() === userCtx.email.toLowerCase();

  if (!userCtx.isAdmin && !isOwnerById && !isOwnerByEmail) {
    return {
      ok: false,
      message: 'You can only cancel your own bookings (admins can cancel any booking).',
    };
  }

  await getPool().query(
    `UPDATE bookings
     SET status = 'cancelled', action_token = NULL, decided_at = $1::timestamp
     WHERE id = $2`,
    [getIstNowParts().datetimeStr, id]
  );

  const mailRes = await sendBookingStatusEmail(
    { ...row, status: 'cancelled' },
    { fallbackBaseUrl, actorEmail: userCtx.email }
  );

  const mailNote = mailRes.ok
    ? ' Cancellation email sent.'
    : ` Cancellation email failed: ${mailRes.message}`;

  return {
    ok: true,
    message: `Cancelled "${row.title}" (${row.booking_date} ${formatHm(row.start_time)}–${formatHm(row.end_time)}).${mailNote}`,
  };
}

function computeRoomDayStatus(
  dayApprovedRows: PublicBooking[],
  targetDate: string,
  istNow: IstNowParts
): RoomDayStatus {
  let current: PublicBooking | null = null;
  let next: PublicBooking | null = null;

  for (const row of dayApprovedRows) {
    const startMin = toMinuteOfDay(row.start_time);
    const endMin = toEndMinuteOfDay(row.end_time);

    if (targetDate === istNow.isoDate) {
      if (startMin <= istNow.minuteOfDay && istNow.minuteOfDay < endMin) {
        current = row;
        continue;
      }
      if (startMin > istNow.minuteOfDay && !next) {
        next = row;
      }
    } else if (targetDate > istNow.isoDate && !next) {
      next = row;
    }
  }

  if (current) {
    return { state: 'occupied', now: current, next };
  }

  if (next) {
    let startingSoon = false;
    if (targetDate === istNow.isoDate) {
      const diffMin = toMinuteOfDay(next.start_time) - istNow.minuteOfDay;
      startingSoon = diffMin > 0 && diffMin <= STARTING_SOON_MINUTES;
    }
    return { state: startingSoon ? 'starting_soon' : 'available', now: null, next };
  }

  return { state: 'available', now: null, next: null };
}

export async function getDashboardPayload(
  view: DashboardView,
  currentUser: AuthUserContext
): Promise<DashboardPayload> {
  await ensureSchema();
  const cfg = getConfig();
  const ist = getIstNowParts();
  const today = ist.isoDate;
  const tomorrow = addDaysIso(today, 1);
  const weekEnd = addDaysIso(today, 6);

  const rangeRes = await getPool().query<BookingDbRow>(
    `SELECT ${BOOKING_SELECT_COLUMNS}
     FROM bookings
     WHERE booking_date BETWEEN $1::date AND $2::date
       AND status IN ('approved', 'pending')
     ORDER BY booking_date ASC, start_time ASC`,
    [today, weekEnd]
  );

  const nebulaRes = await getPool().query<BookingDbRow>(
    `SELECT ${BOOKING_SELECT_COLUMNS}
     FROM bookings
     WHERE room_id = 'nebula'
     ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END ASC,
              booking_date DESC, start_time DESC, id DESC
     LIMIT 25`
  );

  const bookings = rangeRes.rows.map(sanitizePublicRow);
  const nebulaRequests = nebulaRes.rows.map(sanitizePublicRow);
  const userApprovals = await listUserApprovals();

  let availableNowCount = 0;
  let occupiedNowCount = 0;

  for (const room of ROOMS) {
    const approvedToday = bookings.filter(
      (b) => b.booking_date === today && b.room_id === room.id && b.status === 'approved'
    );
    const st = computeRoomDayStatus(approvedToday, today, ist);
    if (st.state === 'occupied') occupiedNowCount += 1;
    else availableNowCount += 1;
  }

  const targetDate = view === 'tomorrow' ? tomorrow : today;
  const targetStatuses = {} as Record<RoomId, RoomDayStatus>;
  for (const room of ROOMS) {
    const approvedTarget = bookings.filter(
      (b) => b.booking_date === targetDate && b.room_id === room.id && b.status === 'approved'
    );
    targetStatuses[room.id] = computeRoomDayStatus(approvedTarget, targetDate, ist);
  }

  return {
    appName: cfg.appName,
    adminEmails: cfg.adminEmails,
    currentUser,
    now: ist,
    today,
    tomorrow,
    weekEnd,
    rooms: ROOMS,
    kpis: {
      availableNow: availableNowCount,
      totalRooms: ROOMS.length,
      occupiedNow: occupiedNowCount,
      pendingNebula: nebulaRequests.filter((r) => r.status === 'pending').length,
    },
    targetStatuses,
    bookings,
    nebulaRequests,
    userApprovals,
  };
}

export async function fetchAllBookingsForCsv(): Promise<BookingDbRow[]> {
  await ensureSchema();
  const res = await getPool().query<BookingDbRow>(
    `SELECT ${BOOKING_SELECT_COLUMNS}
     FROM bookings
     ORDER BY booking_date DESC, start_time ASC`
  );
  return res.rows;
}
