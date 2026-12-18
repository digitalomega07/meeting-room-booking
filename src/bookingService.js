const crypto = require('crypto');
const {
  ROOMS,
  BUSINESS_START_HOUR,
  BUSINESS_END_HOUR,
  SLOT_MINUTES,
  STARTING_SOON_MINUTES,
  TIMEZONE,
  getConfig,
  findRoom,
} = require('./config');
const { getPool, ensureSchema } = require('./db');
const { sendNebulaApprovalEmail, sendRequesterDecisionEmail } = require('./mailer');

function getIstNowParts() {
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
  const parts = {};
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

function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function addHoursIstDatetime(hours) {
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
  const parts = {};
  for (const p of fmt.formatToParts(future)) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}:${parts.second}`;
}

function toMinuteOfDay(timeStr) {
  const [hh, mm] = String(timeStr).slice(0, 5).split(':').map(Number);
  return hh * 60 + mm;
}

function formatHm(timeStr) {
  return String(timeStr || '').slice(0, 5);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function isValidIsoDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function validateBookingInput(input) {
  const room = findRoom(String(input.roomId || '').trim());
  if (!room) return 'Invalid room selected.';

  const title = String(input.title || '').trim();
  const bookedBy = String(input.bookedBy || '').trim();
  const email = String(input.requesterEmail || '').trim();
  const date = String(input.bookingDate || '').trim();
  const start = String(input.startTime || '').trim();
  const end = String(input.endTime || '').trim();

  if (!title || title.length > 200) return 'Please enter a valid meeting title (1–200 characters).';
  if (!bookedBy || bookedBy.length > 120) return 'Please enter your name (1–120 characters).';
  if (!isValidEmail(email)) return 'Please enter a valid work email address.';
  if (!isValidIsoDate(date)) return 'Invalid booking date.';
  if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return 'Invalid time format.';

  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (sm % SLOT_MINUTES !== 0 || em % SLOT_MINUTES !== 0) {
    return 'Start and end times must align with 30-minute slots.';
  }

  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const minBound = BUSINESS_START_HOUR * 60;
  const maxBound = BUSINESS_END_HOUR * 60;

  if (endMin <= startMin) return 'End time must be after start time.';
  if (startMin < minBound || endMin > maxBound) {
    return `Bookings must be within business hours (${String(BUSINESS_START_HOUR).padStart(2, '0')}:00–${String(BUSINESS_END_HOUR).padStart(2, '0')}:00 IST).`;
  }

  const ist = getIstNowParts();
  if (date < ist.isoDate || (date === ist.isoDate && startMin < ist.minuteOfDay - 1)) {
    return 'Cannot book a date or time slot in the past.';
  }

  return null;
}

async function findApprovedOverlap(conn, roomId, bookingDate, startTime, endTime, excludeId = null, forUpdate = false) {
  const s = startTime.length === 5 ? `${startTime}:00` : startTime;
  const e = endTime.length === 5 ? `${endTime}:00` : endTime;
  let sql = `
    SELECT id, title, booked_by, start_time, end_time
    FROM bookings
    WHERE room_id = ?
      AND booking_date = ?
      AND status = 'approved'
      AND start_time < ?
      AND end_time > ?`;
  const params = [roomId, bookingDate, e, s];

  if (excludeId !== null) {
    sql += ' AND id != ?';
    params.push(excludeId);
  }
  sql += ' ORDER BY start_time ASC LIMIT 1';
  if (forUpdate) sql += ' FOR UPDATE';

  const [rows] = await conn.query(sql, params);
  return rows[0] || null;
}

async function createBooking(input, fallbackBaseUrl = '') {
  const err = validateBookingInput(input);
  if (err) return { ok: false, message: err };

  await ensureSchema();
  const cfg = getConfig();
  const room = findRoom(String(input.roomId).trim());
  const requiresApproval = room.requiresApproval;

  const date = String(input.bookingDate).trim();
  const start = `${String(input.startTime).trim()}:00`;
  const end = `${String(input.endTime).trim()}:00`;
  const title = String(input.title).trim();
  const bookedBy = String(input.bookedBy).trim();
  const requesterEmail = String(input.requesterEmail).trim();

  let rawToken = null;
  let tokenHash = null;
  let expiresAt = null;
  let approverEmail = null;

  if (requiresApproval) {
    if (!isValidEmail(cfg.approverEmail)) {
      return { ok: false, message: 'Approver email is not configured properly on the server.' };
    }
    rawToken = crypto.randomBytes(32).toString('hex');
    tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    expiresAt = addHoursIstDatetime(cfg.approvalTokenTtlHours);
    approverEmail = cfg.approverEmail;
  }

  const createdAt = getIstNowParts().datetimeStr;
  const conn = await getPool().getConnection();

  try {
    await conn.beginTransaction();

    const conflict = await findApprovedOverlap(conn, room.id, date, start, end, null, true);
    if (conflict) {
      await conn.rollback();
      return {
        ok: false,
        message: `Time conflict with existing booking "${conflict.title}" (${formatHm(conflict.start_time)}–${formatHm(conflict.end_time)}).`,
      };
    }

    const status = requiresApproval ? 'pending' : 'approved';
    const [result] = await conn.query(
      `INSERT INTO bookings (
        room_id, room_name, booking_date, start_time, end_time,
        title, booked_by, requester_email, status,
        action_token, token_expires_at, approver_email, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        room.id,
        room.name,
        date,
        start,
        end,
        title,
        bookedBy,
        requesterEmail,
        status,
        tokenHash,
        expiresAt,
        approverEmail,
        createdAt,
      ]
    );

    if (requiresApproval) {
      const bookingRow = {
        id: result.insertId,
        room_id: room.id,
        room_name: room.name,
        booking_date: date,
        start_time: start,
        end_time: end,
        title,
        booked_by: bookedBy,
        requester_email: requesterEmail,
        status: 'pending',
      };
      const mailRes = await sendNebulaApprovalEmail(bookingRow, rawToken, fallbackBaseUrl);
      if (!mailRes.ok) {
        await conn.rollback();
        return { ok: false, message: `Could not send approval email to ${approverEmail}: ${mailRes.message}` };
      }
    }

    await conn.commit();

    if (requiresApproval) {
      return {
        ok: true,
        message: `Nebula request submitted for ${date} (${formatHm(start)}–${formatHm(end)} IST) and emailed to ${approverEmail} for approval.`,
      };
    }
    return {
      ok: true,
      message: `Booked ${room.name} on ${date} (${formatHm(start)}–${formatHm(end)} IST).`,
    };
  } catch (ex) {
    try {
      await conn.rollback();
    } catch (_) {}
    return { ok: false, message: `Database error: ${ex.message}` };
  } finally {
    conn.release();
  }
}

async function getBookingForApproval(id, rawToken) {
  await ensureSchema();
  if (!Number.isInteger(id) || id <= 0 || !/^[a-f0-9]{64}$/.test(String(rawToken || ''))) {
    return { booking: null, error: 'Invalid or malformed approval link.', conflict: null };
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const [rows] = await getPool().query('SELECT * FROM bookings WHERE id = ? LIMIT 1', [id]);
  const row = rows[0];

  if (!row) {
    return { booking: null, error: 'Booking request not found.', conflict: null };
  }
  if (row.status !== 'pending') {
    return { booking: sanitizePublicRow(row), error: `This request has already been ${row.status}.`, conflict: null };
  }
  if (!row.action_token || !timingSafeEqualHex(row.action_token, tokenHash)) {
    return { booking: null, error: 'Invalid approval token.', conflict: null };
  }

  const istNow = getIstNowParts().datetimeStr;
  if (row.token_expires_at && row.token_expires_at < istNow) {
    return { booking: sanitizePublicRow(row), error: 'This approval link has expired.', conflict: null };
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
      ? `Conflict alert: Nebula already has "${conflict.title}" (${formatHm(conflict.start_time)}–${formatHm(conflict.end_time)}) approved on ${row.booking_date}.`
      : null,
  };
}

function timingSafeEqualHex(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function decideNebulaBooking(id, rawToken, decision, note = '', pin = '', fallbackBaseUrl = '') {
  if (decision !== 'approve' && decision !== 'reject') {
    return { ok: false, message: 'Invalid decision action.', booking: null };
  }

  const cfg = getConfig();
  if (cfg.approverPin && !timingSafeEqualHex(cfg.approverPin, String(pin || ''))) {
    return { ok: false, message: 'Incorrect Approver PIN.', booking: null };
  }

  if (!Number.isInteger(id) || id <= 0 || !/^[a-f0-9]{64}$/.test(String(rawToken || ''))) {
    return { ok: false, message: 'Invalid approval token.', booking: null };
  }

  await ensureSchema();
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const cleanNote = String(note || '').trim().slice(0, 255);
  const decidedAt = getIstNowParts().datetimeStr;
  const conn = await getPool().getConnection();

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT * FROM bookings WHERE id = ? FOR UPDATE', [id]);
    const row = rows[0];

    if (!row) {
      await conn.rollback();
      return { ok: false, message: 'Booking request not found.', booking: null };
    }
    if (row.status !== 'pending') {
      await conn.rollback();
      return { ok: false, message: `This request was already ${row.status}.`, booking: sanitizePublicRow(row) };
    }
    if (!row.action_token || !timingSafeEqualHex(row.action_token, tokenHash)) {
      await conn.rollback();
      return { ok: false, message: 'Invalid approval token.', booking: null };
    }
    if (row.token_expires_at && row.token_expires_at < decidedAt) {
      await conn.rollback();
      return { ok: false, message: 'This approval link has expired.', booking: sanitizePublicRow(row) };
    }

    if (decision === 'approve') {
      const conflict = await findApprovedOverlap(
        conn,
        row.room_id,
        row.booking_date,
        row.start_time,
        row.end_time,
        row.id,
        true
      );
      if (conflict) {
        await conn.rollback();
        return {
          ok: false,
          message: `Cannot approve: Nebula already has "${conflict.title}" (${formatHm(conflict.start_time)}–${formatHm(conflict.end_time)}) on ${row.booking_date}.`,
          booking: sanitizePublicRow(row),
        };
      }
    }

    const newStatus = decision === 'approve' ? 'approved' : 'rejected';
    await conn.query(
      `UPDATE bookings
       SET status = ?, action_token = NULL, decision_note = ?, decided_at = ?
       WHERE id = ?`,
      [newStatus, cleanNote || null, decidedAt, id]
    );

    await conn.commit();

    const updated = {
      ...row,
      status: newStatus,
      decision_note: cleanNote,
      decided_at: decidedAt,
    };

    // Best-effort requester email
    sendRequesterDecisionEmail(updated, fallbackBaseUrl);

    return {
      ok: true,
      message:
        newStatus === 'approved'
          ? 'Nebula booking approved and confirmed on the dashboard!'
          : 'Nebula booking request has been rejected.',
      booking: sanitizePublicRow(updated),
    };
  } catch (ex) {
    try {
      await conn.rollback();
    } catch (_) {}
    return { ok: false, message: `Database error: ${ex.message}`, booking: null };
  } finally {
    conn.release();
  }
}

async function cancelBooking(id, verifier) {
  const cleanVerifier = String(verifier || '').trim();
  if (!Number.isInteger(id) || id <= 0 || !cleanVerifier) {
    return { ok: false, message: 'Please enter the booking email (or Approver PIN) to cancel.' };
  }

  await ensureSchema();
  const cfg = getConfig();
  const [rows] = await getPool().query('SELECT * FROM bookings WHERE id = ? LIMIT 1', [id]);
  const row = rows[0];

  if (!row) return { ok: false, message: 'Booking not found.' };
  if (row.status !== 'approved' && row.status !== 'pending') {
    return { ok: false, message: 'Only active or pending bookings can be cancelled.' };
  }

  const matchesEmail = cleanVerifier.toLowerCase() === String(row.requester_email).toLowerCase();
  const matchesPin = cfg.approverPin && timingSafeEqualHex(cfg.approverPin, cleanVerifier);
  if (!matchesEmail && !matchesPin) {
    return { ok: false, message: 'Verification failed. Enter the exact email used to book this room.' };
  }

  await getPool().query(
    `UPDATE bookings SET status = 'cancelled', action_token = NULL, decided_at = ? WHERE id = ?`,
    [getIstNowParts().datetimeStr, id]
  );

  return {
    ok: true,
    message: `Cancelled "${row.title}" (${row.booking_date} ${formatHm(row.start_time)}–${formatHm(row.end_time)}).`,
  };
}

function sanitizePublicRow(row) {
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
    status: row.status,
    decision_note: row.decision_note || '',
    decided_at: row.decided_at || null,
    created_at: row.created_at,
  };
}

function computeRoomDayStatus(dayApprovedRows, targetDate, istNow) {
  let current = null;
  let next = null;

  for (const row of dayApprovedRows) {
    const startMin = toMinuteOfDay(row.start_time);
    const endMin = toMinuteOfDay(row.end_time);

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
    return {
      state: 'occupied',
      now: current,
      next,
    };
  }

  if (next) {
    let startingSoon = false;
    if (targetDate === istNow.isoDate) {
      const diffMin = toMinuteOfDay(next.start_time) - istNow.minuteOfDay;
      startingSoon = diffMin > 0 && diffMin <= STARTING_SOON_MINUTES;
    }
    return {
      state: startingSoon ? 'starting_soon' : 'available',
      now: null,
      next,
    };
  }

  return {
    state: 'available',
    now: null,
    next: null,
  };
}

async function getDashboardPayload(view = 'today') {
  await ensureSchema();
  const cfg = getConfig();
  const ist = getIstNowParts();
  const today = ist.isoDate;
  const tomorrow = addDaysIso(today, 1);
  const weekEnd = addDaysIso(today, 6);

  const [rangeRows] = await getPool().query(
    `SELECT * FROM bookings
     WHERE booking_date BETWEEN ? AND ?
       AND status IN ('approved', 'pending')
     ORDER BY booking_date ASC, start_time ASC`,
    [today, weekEnd]
  );

  const [nebulaRows] = await getPool().query(
    `SELECT * FROM bookings
     WHERE room_id = 'nebula'
     ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END ASC,
              booking_date DESC, start_time DESC, id DESC
     LIMIT 25`
  );

  const bookings = rangeRows.map(sanitizePublicRow);
  const nebulaRequests = nebulaRows.map(sanitizePublicRow);

  let availableNowCount = 0;
  let occupiedNowCount = 0;
  const todayStatuses = {};

  for (const room of ROOMS) {
    const approvedToday = bookings.filter(
      (b) => b.booking_date === today && b.room_id === room.id && b.status === 'approved'
    );
    const st = computeRoomDayStatus(approvedToday, today, ist);
    todayStatuses[room.id] = st;
    if (st.state === 'occupied') occupiedNowCount += 1;
    else availableNowCount += 1;
  }

  const targetDate = view === 'tomorrow' ? tomorrow : today;
  const targetStatuses = {};
  for (const room of ROOMS) {
    const approvedTarget = bookings.filter(
      (b) => b.booking_date === targetDate && b.room_id === room.id && b.status === 'approved'
    );
    targetStatuses[room.id] = computeRoomDayStatus(approvedTarget, targetDate, ist);
  }

  return {
    appName: cfg.appName,
    approverEmail: cfg.approverEmail,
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
  };
}

async function fetchAllBookingsForCsv() {
  await ensureSchema();
  const [rows] = await getPool().query(
    `SELECT id, room_id, room_name, booking_date, start_time, end_time,
            title, booked_by, requester_email, status, decision_note, decided_at, created_at
     FROM bookings
     ORDER BY booking_date DESC, start_time ASC`
  );
  return rows;
}

module.exports = {
  getIstNowParts,
  createBooking,
  getBookingForApproval,
  decideNebulaBooking,
  cancelBooking,
  getDashboardPayload,
  fetchAllBookingsForCsv,
};
