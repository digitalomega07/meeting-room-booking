const nodemailer = require('nodemailer');
const { getConfig } = require('./config');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatHm(timeStr) {
  return String(timeStr || '').slice(0, 5);
}

function formatPrettyDate(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function createTransporter(smtpCfg) {
  return nodemailer.createTransport({
    host: smtpCfg.host,
    port: smtpCfg.port,
    secure: smtpCfg.secure,
    auth: {
      user: smtpCfg.user,
      pass: smtpCfg.pass,
    },
  });
}

function isSmtpConfigured(smtpCfg) {
  return Boolean(smtpCfg.host && smtpCfg.port && smtpCfg.user && smtpCfg.pass && smtpCfg.fromEmail);
}

async function sendNebulaApprovalEmail(booking, rawToken, fallbackBaseUrl = '') {
  const cfg = getConfig();
  if (!isSmtpConfigured(cfg.smtp)) {
    return { ok: false, message: 'SMTP settings are not configured in environment variables (.env).' };
  }

  const baseUrl = (cfg.appBaseUrl || fallbackBaseUrl || '').replace(/\/+$/, '');
  const approveUrl = `${baseUrl}/approve?id=${encodeURIComponent(booking.id)}&action=approve&token=${encodeURIComponent(rawToken)}`;
  const rejectUrl = `${baseUrl}/approve?id=${encodeURIComponent(booking.id)}&action=reject&token=${encodeURIComponent(rawToken)}`;

  const prettyDate = formatPrettyDate(booking.booking_date);
  const timeWindow = `${formatHm(booking.start_time)} – ${formatHm(booking.end_time)} IST`;
  const subject = `[${cfg.appName}] Nebula Room Request · ${prettyDate} (${timeWindow})`;

  const text = [
    'New Nebula Room Booking Request',
    '--------------------------------',
    'Room: Nebula',
    `Title: ${booking.title}`,
    `Requested By: ${booking.booked_by} (${booking.requester_email})`,
    `Date: ${prettyDate}`,
    `Time: ${timeWindow}`,
    '',
    `Approve: ${approveUrl}`,
    `Reject:  ${rejectUrl}`,
  ].join('\n');

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr>
      <td style="padding:24px 28px;background:linear-gradient(135deg,#0f172a,#1e293b);color:#ffffff;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#fbbf24;font-weight:700;">${escapeHtml(cfg.appName)} · Room Approval Needed</div>
        <h2 style="margin:6px 0 0;font-size:20px;">Nebula Booking Request</h2>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <p style="margin:0 0 18px;font-size:14px;color:#4b5563;">
          A team member has requested to book the <strong>Nebula</strong> room. Review the details below and take action:
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px;margin-bottom:22px;">
          <tr><td style="padding:6px 12px;font-size:13px;color:#6b7280;width:130px;">Room</td><td style="padding:6px 12px;font-size:14px;font-weight:600;">Nebula</td></tr>
          <tr><td style="padding:6px 12px;font-size:13px;color:#6b7280;">Meeting Title</td><td style="padding:6px 12px;font-size:14px;font-weight:600;">${escapeHtml(booking.title)}</td></tr>
          <tr><td style="padding:6px 12px;font-size:13px;color:#6b7280;">Requested By</td><td style="padding:6px 12px;font-size:14px;">${escapeHtml(booking.booked_by)} (<a href="mailto:${escapeHtml(booking.requester_email)}" style="color:#2563eb;text-decoration:none;">${escapeHtml(booking.requester_email)}</a>)</td></tr>
          <tr><td style="padding:6px 12px;font-size:13px;color:#6b7280;">Date</td><td style="padding:6px 12px;font-size:14px;font-weight:600;">${escapeHtml(prettyDate)}</td></tr>
          <tr><td style="padding:6px 12px;font-size:13px;color:#6b7280;">Time</td><td style="padding:6px 12px;font-size:14px;font-weight:600;">${escapeHtml(timeWindow)}</td></tr>
        </table>
        <table role="presentation" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding-right:12px;">
              <a href="${escapeHtml(approveUrl)}" style="display:inline-block;padding:12px 22px;background:#059669;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">Approve Booking</a>
            </td>
            <td>
              <a href="${escapeHtml(rejectUrl)}" style="display:inline-block;padding:12px 22px;background:#dc2626;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px;">Reject Request</a>
            </td>
          </tr>
        </table>
        <p style="margin:20px 0 0;font-size:12px;color:#9ca3af;">
          Clicking a button opens the confirmation screen on the web app so automated email security scanners cannot trigger accidental actions.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const transporter = createTransporter(cfg.smtp);
    await transporter.sendMail({
      from: `"${cfg.smtp.fromName}" <${cfg.smtp.fromEmail}>`,
      to: cfg.approverEmail,
      subject,
      text,
      html,
    });
    return { ok: true, message: 'Approval email sent.' };
  } catch (err) {
    return { ok: false, message: err.message || 'Failed to send SMTP email.' };
  }
}

async function sendRequesterDecisionEmail(booking, fallbackBaseUrl = '') {
  const cfg = getConfig();
  if (!isSmtpConfigured(cfg.smtp) || !booking.requester_email) {
    return;
  }

  const baseUrl = (cfg.appBaseUrl || fallbackBaseUrl || '').replace(/\/+$/, '');
  const approved = booking.status === 'approved';
  const statusLabel = approved ? 'Approved' : 'Rejected';
  const prettyDate = formatPrettyDate(booking.booking_date);
  const timeWindow = `${formatHm(booking.start_time)} – ${formatHm(booking.end_time)} IST`;

  const subject = `[${cfg.appName}] Nebula Request ${statusLabel} · ${prettyDate} (${timeWindow})`;
  const noteText = booking.decision_note ? `\nApprover Note: ${booking.decision_note}\n` : '';
  const text = `Your Nebula room request has been ${statusLabel}.\n\nTitle: ${booking.title}\nDate: ${prettyDate}\nTime: ${timeWindow}${noteText}\nDashboard: ${baseUrl}\n`;

  const badgeBg = approved ? '#dcfce7' : '#fee2e2';
  const badgeColor = approved ? '#065f46' : '#991b1b';
  const noteHtml = booking.decision_note
    ? `<p style="margin:12px 0 0;font-size:13px;color:#4b5563;"><strong>Approver note:</strong> ${escapeHtml(booking.decision_note)}</p>`
    : '';

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr>
      <td style="padding:24px 28px;">
        <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:12px;font-weight:700;">${statusLabel}</span>
        <h2 style="margin:12px 0 8px;font-size:20px;">Nebula Room Request ${statusLabel}</h2>
        <p style="margin:0 0 16px;font-size:14px;color:#4b5563;">
          Your request for <strong>Nebula</strong> (${escapeHtml(cfg.appName)}) has been reviewed by Sameer Sheikh.
        </p>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.7;">
          <div><strong>Meeting:</strong> ${escapeHtml(booking.title)}</div>
          <div><strong>Date:</strong> ${escapeHtml(prettyDate)}</div>
          <div><strong>Time:</strong> ${escapeHtml(timeWindow)}</div>
          ${noteHtml}
        </div>
        <p style="margin:20px 0 0;">
          <a href="${escapeHtml(baseUrl)}" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">Open Room Dashboard</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const transporter = createTransporter(cfg.smtp);
    await transporter.sendMail({
      from: `"${cfg.smtp.fromName}" <${cfg.smtp.fromEmail}>`,
      to: booking.requester_email,
      subject,
      text,
      html,
    });
  } catch (err) {
    // Best-effort requester notification; do not fail already committed decision
    console.error('Failed to send requester decision email:', err.message);
  }
}

module.exports = {
  sendNebulaApprovalEmail,
  sendRequesterDecisionEmail,
};
