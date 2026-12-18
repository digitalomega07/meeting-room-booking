const path = require('path');
const express = require('express');
const { getConfig } = require('./src/config');
const { getPool, ensureSchema } = require('./src/db');
const {
  getIstNowParts,
  createBooking,
  getBookingForApproval,
  decideNebulaBooking,
  cancelBooking,
  getDashboardPayload,
  fetchAllBookingsForCsv,
} = require('./src/bookingService');

const app = express();
const cfg = getConfig();

app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));

function getRequestBaseUrl(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return host ? `${proto}://${host}` : '';
}

function csvCell(value) {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

app.get('/approve', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'approve.html'));
});

app.get('/api/health', async (_req, res) => {
  try {
    await ensureSchema();
    await getPool().query('SELECT 1');
    res.json({ ok: true, db: 'connected', ist: getIstNowParts().datetimeStr });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/dashboard', async (req, res) => {
  try {
    const view = ['today', 'tomorrow', 'week'].includes(req.query.view) ? req.query.view : 'today';
    const payload = await getDashboardPayload(view);
    res.json({ ok: true, ...payload });
  } catch (err) {
    res.status(500).json({ ok: false, message: `Database error: ${err.message}` });
  }
});

app.post('/api/bookings', async (req, res) => {
  try {
    const result = await createBooking(req.body || {}, getRequestBaseUrl(req));
    res.status(result.ok ? 201 : 400).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

app.post('/api/bookings/:id/cancel', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const result = await cancelBooking(id, req.body?.verifier);
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

app.get('/api/approval', async (req, res) => {
  try {
    const id = Number(req.query.id);
    const token = String(req.query.token || '').trim();
    const data = await getBookingForApproval(id, token);
    res.json({
      ok: !data.error,
      requiresPin: Boolean(cfg.approverPin),
      approverEmail: cfg.approverEmail,
      appName: cfg.appName,
      ...data,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/approval', async (req, res) => {
  try {
    const id = Number(req.body?.id);
    const token = String(req.body?.token || '').trim();
    const decision = String(req.body?.decision || '').trim();
    const note = String(req.body?.note || '');
    const pin = String(req.body?.pin || '');

    const result = await decideNebulaBooking(id, token, decision, note, pin, getRequestBaseUrl(req));
    res.status(result.ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
});

app.get('/api/export', async (_req, res) => {
  try {
    const rows = await fetchAllBookingsForCsv();
    const filename = `bookings_${getIstNowParts().isoDate}.csv`;
    const headers = [
      'id', 'room_id', 'room_name', 'booking_date', 'start_time', 'end_time',
      'title', 'booked_by', 'requester_email', 'status', 'decision_note', 'decided_at', 'created_at',
    ];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push([
        r.id,
        csvCell(r.room_id),
        csvCell(r.room_name),
        csvCell(r.booking_date),
        csvCell(String(r.start_time).slice(0, 5)),
        csvCell(String(r.end_time).slice(0, 5)),
        csvCell(r.title),
        csvCell(r.booked_by),
        csvCell(r.requester_email),
        csvCell(r.status),
        csvCell(r.decision_note || ''),
        csvCell(r.decided_at || ''),
        csvCell(r.created_at),
      ].join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=UTF-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\n'));
  } catch (err) {
    res.status(500).send(`Export failed: ${err.message}`);
  }
});

app.listen(cfg.port, () => {
  console.log(`${cfg.appName} Room Booking listening on port ${cfg.port}`);
  ensureSchema().catch((err) => {
    console.warn('Initial DB schema check deferred:', err.message);
  });
});
