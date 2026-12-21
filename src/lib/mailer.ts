import fs from 'fs';
import path from 'path';
import { Resend } from 'resend';
import { getConfig } from './config';
import type { BookingStatus } from './types';

const LOGO_CID = 'omega-logo';
let cachedLogoBuffer: Buffer | null | undefined;

function getOmegaLogoBuffer(): Buffer | null {
  if (cachedLogoBuffer !== undefined) return cachedLogoBuffer;
  try {
    const logoPath = path.join(
      process.cwd(),
      'public',
      'omega-financial-logo-transparent.png'
    );
    cachedLogoBuffer = fs.readFileSync(logoPath);
  } catch {
    cachedLogoBuffer = null;
  }
  return cachedLogoBuffer;
}

export interface MailBookingPayload {
  id: number;
  room_id: string;
  room_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  title: string;
  booked_by: string;
  requester_email: string;
  status: BookingStatus;
  decision_note?: string | null;
  decided_by_email?: string | null;
}

export interface SendStatusEmailOptions {
  fallbackBaseUrl?: string;
  rawToken?: string | null;
  actorEmail?: string | null;
}

export interface MailResult {
  ok: boolean;
  skipped?: boolean;
  sentTo: string[];
  attempted?: string[];
  message: string;
}

interface StatusEmailStyle {
  label: string;
  badgeBg: string;
  badgeText: string;
  heading: string;
  intro: (booking: MailBookingPayload, actorEmail?: string | null) => string;
}

const STATUS_META: Record<BookingStatus, StatusEmailStyle> = {
  pending: {
    label: 'Pending',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    heading: 'Booking Request Pending Approval',
    intro: (b) =>
      `Your request for <strong>${escapeHtml(b.room_name)}</strong> has been submitted and is currently <strong>pending</strong> admin approval.`,
  },
  approved: {
    label: 'Approved',
    badgeBg: '#dcfce7',
    badgeText: '#007510',
    heading: 'Meeting Room Booking Approved',
    intro: (b) =>
      b.decided_by_email
        ? `Your booking for <strong>${escapeHtml(b.room_name)}</strong> has been <strong>approved</strong> by ${escapeHtml(b.decided_by_email)}.`
        : `Your booking for <strong>${escapeHtml(b.room_name)}</strong> is confirmed with status <strong>approved</strong>.`,
  },
  rejected: {
    label: 'Rejected',
    badgeBg: '#ffe4e6',
    badgeText: '#be123c',
    heading: 'Meeting Room Request Rejected',
    intro: (b) =>
      b.decided_by_email
        ? `Your request for <strong>${escapeHtml(b.room_name)}</strong> was <strong>rejected</strong> by ${escapeHtml(b.decided_by_email)}.`
        : `Your request for <strong>${escapeHtml(b.room_name)}</strong> has been <strong>rejected</strong>.`,
  },
  cancelled: {
    label: 'Cancelled',
    badgeBg: '#f3f4f6',
    badgeText: '#4d4c4e',
    heading: 'Meeting Room Booking Cancelled',
    intro: (b, actorEmail) =>
      actorEmail
        ? `The booking for <strong>${escapeHtml(b.room_name)}</strong> has been <strong>cancelled</strong> by ${escapeHtml(actorEmail)}.`
        : `The booking for <strong>${escapeHtml(b.room_name)}</strong> has been <strong>cancelled</strong>.`,
  },
};

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatHm(timeStr: string): string {
  return String(timeStr || '').slice(0, 5);
}

function formatPrettyDate(isoDate: string): string {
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

export function isResendConfigured(): boolean {
  const cfg = getConfig();
  return Boolean(cfg.resend.apiKey && cfg.resend.fromEmail);
}

function renderEmailShell(params: {
  appName: string;
  preheader: string;
  badgeTextLabel: string;
  badgeBg: string;
  badgeText: string;
  heading: string;
  introHtml: string;
  rowsHtml: string;
  baseUrl: string;
  actionButtonsHtml?: string;
}): string {
  const {
    appName,
    preheader,
    badgeTextLabel,
    badgeBg,
    badgeText,
    heading,
    introHtml,
    rowsHtml,
    baseUrl,
    actionButtonsHtml,
  } = params;

  const ctaHtml =
    actionButtonsHtml ||
    (baseUrl
      ? `<a href="${escapeHtml(baseUrl)}" class="cta-btn" style="display:inline-block;padding:12px 22px;background:#22a958;color:#ffffff;text-decoration:none;border-radius:999px;font-size:14px;font-weight:600;line-height:1.2;">Open Room Dashboard</a>`
      : '');

  const logoHtml = getOmegaLogoBuffer()
    ? `<div style="margin-bottom:12px;"><img src="cid:${LOGO_CID}" alt="${escapeHtml(appName)}" style="height:44px;width:auto;max-width:220px;display:block;border:0;"></div>`
    : `<div style="font-size:11.5px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#008913;">${escapeHtml(appName)} · Meeting Rooms</div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(heading)}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .email-outer { padding: 12px 8px !important; }
      .email-head { padding: 18px 18px !important; }
      .email-body { padding: 18px 18px !important; }
      .detail-label { width: 96px !important; font-size: 12px !important; padding: 7px 10px !important; }
      .detail-value { font-size: 13px !important; padding: 7px 10px !important; }
      .cta-btn { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; margin: 0 0 10px 0 !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#f7f9f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#141715;-webkit-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" class="email-outer" style="background:#f7f9f8;padding:20px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e8e6;text-align:left;">
          <tr>
            <td class="email-head" style="padding:20px 24px;border-bottom:1px solid #e4e8e6;background:#ffffff;">
              ${logoHtml}
              <div>
                <span style="display:inline-block;padding:4px 11px;border-radius:999px;background:${badgeBg};color:${badgeText};font-size:12px;font-weight:700;">${escapeHtml(badgeTextLabel)}</span>
              </div>
              <h2 style="margin:10px 0 0;font-size:19px;line-height:1.3;color:#141715;">${escapeHtml(heading)}</h2>
            </td>
          </tr>
          <tr>
            <td class="email-body" style="padding:20px 24px;">
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4d4c4e;">${introHtml}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6f4;border:1px solid #e4e8e6;border-radius:12px;padding:4px 0;margin-bottom:20px;table-layout:fixed;">
                ${rowsHtml}
              </table>
              <div>${ctaHtml}</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderStatusEmailHtml(params: {
  appName: string;
  booking: MailBookingPayload;
  badgeLabel: string;
  badgeBg: string;
  badgeText: string;
  heading: string;
  introHtml: string;
  baseUrl: string;
  actionButtonsHtml?: string;
}): string {
  const {
    appName,
    booking,
    badgeLabel,
    badgeBg,
    badgeText,
    heading,
    introHtml,
    baseUrl,
    actionButtonsHtml,
  } = params;

  const prettyDate = formatPrettyDate(booking.booking_date);
  const timeWindow = `${formatHm(booking.start_time)} – ${formatHm(booking.end_time)} IST`;
  const preheader = `${booking.room_name} · ${prettyDate} (${timeWindow}) · Status: ${badgeLabel}`;
  const noteRow = booking.decision_note
    ? `<tr><td class="detail-label" style="padding:8px 12px;font-size:12px;color:#7a7a7a;vertical-align:top;width:110px;">Note</td><td class="detail-value" style="padding:8px 12px;font-size:13px;color:#141715;word-break:break-word;">${escapeHtml(booking.decision_note)}</td></tr>`
    : '';

  const rowsHtml = `
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;width:110px;vertical-align:top;">Room</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:600;word-break:break-word;">${escapeHtml(booking.room_name)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Title</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:600;word-break:break-word;">${escapeHtml(booking.title)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Booked By</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;word-break:break-word;">${escapeHtml(booking.booked_by)}<br><span style="font-size:12px;color:#7a7a7a;">${escapeHtml(booking.requester_email)}</span></td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Date</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:600;">${escapeHtml(prettyDate)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Time</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:600;">${escapeHtml(timeWindow)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Status</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:700;text-transform:capitalize;">${escapeHtml(booking.status)}</td></tr>
    ${noteRow}`;

  return renderEmailShell({
    appName,
    preheader,
    badgeTextLabel: `Status: ${badgeLabel}`,
    badgeBg,
    badgeText,
    heading,
    introHtml,
    rowsHtml,
    baseUrl,
    actionButtonsHtml,
  });
}

async function sendEmailViaResend(params: {
  to: string[];
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cfg = getConfig();
  if (!cfg.resend.apiKey) {
    return { ok: false, error: 'RESEND_API_KEY is not configured.' };
  }
  const recipients = Array.from(
    new Set(params.to.map((e) => e.trim()).filter(Boolean))
  );
  if (!recipients.length) {
    return { ok: false, error: 'No valid recipient email address.' };
  }

  try {
    const resend = new Resend(cfg.resend.apiKey);
    const logoBuf = getOmegaLogoBuffer();
    const { error } = await resend.emails.send({
      from: cfg.resend.fromEmail,
      to: recipients,
      subject: params.subject,
      html: params.html,
      text: params.text,
      attachments: logoBuf
        ? [
            {
              filename: 'omega-financial-logo-transparent.png',
              content: logoBuf,
              contentType: 'image/png',
              contentId: LOGO_CID,
            },
          ]
        : undefined,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Resend request failed.',
    };
  }
}

async function sendEmailToRecipients(params: {
  recipients: string[];
  subject: string;
  html: string;
  text: string;
}): Promise<{ sentTo: string[]; errors: string[] }> {
  const unique = Array.from(
    new Set(params.recipients.map((e) => e.trim()).filter(Boolean))
  );
  const sentTo: string[] = [];
  const errors: string[] = [];

  await Promise.all(
    unique.map(async (recipient) => {
      const res = await sendEmailViaResend({
        to: [recipient],
        subject: params.subject,
        html: params.html,
        text: params.text,
      });
      if (res.ok) sentTo.push(recipient);
      else if (res.error) errors.push(`${recipient}: ${res.error}`);
    })
  );

  return { sentTo, errors };
}

export async function sendBookingStatusEmail(
  booking: MailBookingPayload,
  options: SendStatusEmailOptions = {}
): Promise<MailResult> {
  const cfg = getConfig();
  if (!isResendConfigured()) {
    return {
      ok: false,
      skipped: true,
      sentTo: [],
      message: 'RESEND_API_KEY is not configured.',
    };
  }

  const baseUrl = (cfg.appBaseUrl || options.fallbackBaseUrl || '').replace(/\/+$/, '');
  const meta = STATUS_META[booking.status];
  const prettyDate = formatPrettyDate(booking.booking_date);
  const timeWindow = `${formatHm(booking.start_time)} – ${formatHm(booking.end_time)} IST`;
  const sentTo: string[] = [];
  const attempted: string[] = [];
  const errors: string[] = [];

  // 1) Send requester notification for every status: pending, approved, rejected, cancelled
  if (booking.requester_email) {
    attempted.push(booking.requester_email);
    const subject = `[${cfg.appName}] ${booking.room_name} · ${meta.label} · ${prettyDate} (${timeWindow})`;
    const noteLine = booking.decision_note ? `\nNote: ${booking.decision_note}` : '';
    const text = `${meta.heading}\n\nRoom: ${booking.room_name}\nTitle: ${booking.title}\nDate: ${prettyDate}\nTime: ${timeWindow}\nStatus: ${booking.status}${noteLine}\n${baseUrl ? `\nDashboard: ${baseUrl}` : ''}`;

    const html = renderStatusEmailHtml({
      appName: cfg.appName,
      booking,
      badgeLabel: meta.label,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
      heading: meta.heading,
      introHtml: meta.intro(booking, options.actorEmail),
      baseUrl,
    });

    const res = await sendEmailViaResend({
      to: [booking.requester_email],
      subject,
      html,
      text,
    });
    if (res.ok) sentTo.push(booking.requester_email);
    else if (res.error) errors.push(res.error);
  }

  // 2) Notify the 2 admins for EVERY booking lifecycle event:
  //    pending (with Approve/Reject links), approved, rejected, or cancelled (for all rooms)
  if (cfg.adminEmails.length > 0) {
    if (booking.status === 'pending' && options.rawToken) {
      const approveUrl = `${baseUrl}/approve?id=${encodeURIComponent(booking.id)}&action=approve&token=${encodeURIComponent(options.rawToken)}`;
      const rejectUrl = `${baseUrl}/approve?id=${encodeURIComponent(booking.id)}&action=reject&token=${encodeURIComponent(options.rawToken)}`;

      const adminSubject = `[${cfg.appName}] Action Required · ${booking.room_name} Request (${meta.label}) · ${prettyDate}`;
      const adminText = `New ${booking.room_name} Booking Request (Status: pending)\n\nTitle: ${booking.title}\nRequested By: ${booking.booked_by} (${booking.requester_email})\nDate: ${prettyDate}\nTime: ${timeWindow}\n\nApprove: ${approveUrl}\nReject:  ${rejectUrl}`;
      const actionButtonsHtml = `
        <div>
          <a href="${escapeHtml(approveUrl)}" class="cta-btn" style="display:inline-block;margin:0 10px 10px 0;padding:12px 22px;background:#008913;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600;font-size:14px;line-height:1.2;">Approve Booking</a>
          <a href="${escapeHtml(rejectUrl)}" class="cta-btn" style="display:inline-block;margin:0 0 10px 0;padding:12px 22px;background:#dc2626;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600;font-size:14px;line-height:1.2;">Reject Request</a>
        </div>`;

      const adminHtml = renderStatusEmailHtml({
        appName: cfg.appName,
        booking,
        badgeLabel: 'Pending Approval',
        badgeBg: meta.badgeBg,
        badgeText: meta.badgeText,
        heading: `${booking.room_name} Booking Approval Needed`,
        introHtml: `<strong>${escapeHtml(booking.booked_by)}</strong> requested <strong>${escapeHtml(booking.room_name)}</strong>. Review and approve or reject below:`,
        baseUrl,
        actionButtonsHtml,
      });

      attempted.push(...cfg.adminEmails);
      const res = await sendEmailToRecipients({
        recipients: cfg.adminEmails,
        subject: adminSubject,
        html: adminHtml,
        text: adminText,
      });
      sentTo.push(...res.sentTo);
      errors.push(...res.errors);
    } else {
      // Avoid duplicate email when an admin already received the requester copy or performed the decision themselves
      const requesterLower = booking.requester_email.toLowerCase();
      const deciderLower = (booking.decided_by_email || '').toLowerCase();
      const targetAdmins = cfg.adminEmails.filter((em) => {
        const lower = em.toLowerCase();
        if (lower === requesterLower) return false;
        if (deciderLower && lower === deciderLower) return false;
        return true;
      });

      if (targetAdmins.length > 0) {
        const adminHeading =
          booking.status === 'approved'
            ? booking.decided_by_email
              ? `${booking.room_name} Booking Approved`
              : `New Room Booking · ${booking.room_name}`
            : booking.status === 'rejected'
              ? `${booking.room_name} Request Rejected`
              : `${booking.room_name} Booking Cancelled`;

        const adminIntro =
          booking.status === 'approved' && !booking.decided_by_email
            ? `<strong>${escapeHtml(booking.booked_by)}</strong> (${escapeHtml(booking.requester_email)}) booked <strong>${escapeHtml(booking.room_name)}</strong>.`
            : meta.intro(booking, options.actorEmail);

        const adminSubject = `[${cfg.appName}] ${adminHeading} · ${prettyDate} (${timeWindow})`;
        const adminText = `${adminHeading}\n\nRoom: ${booking.room_name}\nTitle: ${booking.title}\nBooked By: ${booking.booked_by} (${booking.requester_email})\nDate: ${prettyDate}\nTime: ${timeWindow}\nStatus: ${booking.status}`;
        const adminHtml = renderStatusEmailHtml({
          appName: cfg.appName,
          booking,
          badgeLabel: meta.label,
          badgeBg: meta.badgeBg,
          badgeText: meta.badgeText,
          heading: adminHeading,
          introHtml: adminIntro,
          baseUrl,
        });

        attempted.push(...targetAdmins);
        const res = await sendEmailToRecipients({
          recipients: targetAdmins,
          subject: adminSubject,
          html: adminHtml,
          text: adminText,
        });
        sentTo.push(...res.sentTo);
        errors.push(...res.errors);
      }
    }
  }

  const normalize = (emails: string[]): string[] =>
    Array.from(new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean)));
  const uniqueAttempted = normalize(attempted);
  const uniqueSentTo = normalize(sentTo);
  const allDelivered = uniqueAttempted.every((email) => uniqueSentTo.includes(email));

  if (uniqueAttempted.length > 0 && uniqueSentTo.length === 0) {
    console.error('Resend email error:', errors.join('; ') || 'No email was delivered.');
    return {
      ok: false,
      sentTo: uniqueSentTo,
      attempted: uniqueAttempted,
      message: errors.join('; ') || 'No email was delivered.',
    };
  }
  if (errors.length > 0) {
    console.warn('Partial Resend email errors:', errors.join('; '));
  }
  return {
    ok: allDelivered && errors.length === 0,
    sentTo: uniqueSentTo,
    attempted: uniqueAttempted,
    message: allDelivered
      ? 'Email sent via Resend.'
      : `Some emails were not delivered: ${errors.join('; ') || 'unknown error'}`,
  };
}

export async function sendNewUserRegistrationEmails(params: {
  email: string;
  fullName: string;
  fallbackBaseUrl?: string;
}): Promise<MailResult> {
  const cfg = getConfig();
  if (!isResendConfigured()) {
    return {
      ok: false,
      skipped: true,
      sentTo: [],
      message: 'RESEND_API_KEY is not configured.',
    };
  }

  const baseUrl = (cfg.appBaseUrl || params.fallbackBaseUrl || '').replace(/\/+$/, '');
  const sentTo: string[] = [];
  const errors: string[] = [];

  const rowsHtml = `
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;width:110px;vertical-align:top;">User</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:600;word-break:break-word;">${escapeHtml(params.fullName)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Email</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;word-break:break-word;">${escapeHtml(params.email)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Status</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:700;color:#92400e;">Pending Admin Approval</td></tr>`;

  // 1) Email the newly registered user
  if (params.email) {
    const userHtml = renderEmailShell({
      appName: cfg.appName,
      preheader: `Account created · Waiting for admin approval to book rooms.`,
      badgeTextLabel: 'Pending Admin Approval',
      badgeBg: '#fef3c7',
      badgeText: '#92400e',
      heading: 'Account Created · Waiting for Approval',
      introHtml: `Hi <strong>${escapeHtml(params.fullName)}</strong>, your ${escapeHtml(cfg.appName)} Meeting Rooms account has been created. Please wait for an admin to approve your account before booking rooms.`,
      rowsHtml,
      baseUrl,
    });

    const userRes = await sendEmailViaResend({
      to: [params.email],
      subject: `[${cfg.appName}] Account Request Received · Pending Admin Approval`,
      html: userHtml,
      text: `Account Created · Waiting for Approval\n\nHi ${params.fullName}, your account (${params.email}) is pending admin approval. You will receive an email once approved.`,
    });
    if (userRes.ok) sentTo.push(params.email);
    else if (userRes.error) errors.push(userRes.error);
  }

  // 2) Email the 2 admins so they can approve the new user immediately
  if (cfg.adminEmails.length > 0) {
    const adminHtml = renderEmailShell({
      appName: cfg.appName,
      preheader: `New user ${params.fullName} (${params.email}) needs admin approval.`,
      badgeTextLabel: 'User Approval Needed',
      badgeBg: '#fef3c7',
      badgeText: '#92400e',
      heading: 'New User Account Approval Needed',
      introHtml: `<strong>${escapeHtml(params.fullName)}</strong> (${escapeHtml(params.email)}) created a new account and is waiting for admin approval to book rooms.`,
      rowsHtml,
      baseUrl,
      actionButtonsHtml: baseUrl
        ? `<a href="${escapeHtml(baseUrl)}" class="cta-btn" style="display:inline-block;padding:12px 22px;background:#008913;color:#ffffff;text-decoration:none;border-radius:999px;font-size:14px;font-weight:600;line-height:1.2;">Review in Admin Console</a>`
        : undefined,
    });

    const adminRes = await sendEmailToRecipients({
      recipients: cfg.adminEmails,
      subject: `[${cfg.appName}] New User Approval Needed · ${params.fullName}`,
      html: adminHtml,
      text: `New User Account Approval Needed\n\nUser: ${params.fullName}\nEmail: ${params.email}\nStatus: Pending Admin Approval\n${baseUrl ? `\nReview in Admin Console: ${baseUrl}` : ''}`,
    });
    sentTo.push(...adminRes.sentTo);
    errors.push(...adminRes.errors);
  }

  if (errors.length > 0 && sentTo.length === 0) {
    console.error('Resend registration email error:', errors.join('; '));
    return { ok: false, sentTo, message: errors.join('; ') };
  }
  return {
    ok: true,
    sentTo: Array.from(new Set(sentTo)),
    message: 'Registration emails sent via Resend.',
  };
}

export async function sendUserApprovalEmail(params: {
  email: string;
  fullName: string;
  approvedByEmail: string;
  decision?: 'approve' | 'reject';
  note?: string;
  fallbackBaseUrl?: string;
}): Promise<MailResult> {
  const cfg = getConfig();
  if (!isResendConfigured()) {
    return {
      ok: false,
      skipped: true,
      sentTo: [],
      message: 'RESEND_API_KEY is not configured.',
    };
  }

  const isApproved = params.decision !== 'reject';
  const baseUrl = (cfg.appBaseUrl || params.fallbackBaseUrl || '').replace(/\/+$/, '');
  const cleanNote = String(params.note || '').trim();
  const noteRow = cleanNote
    ? `<tr><td class="detail-label" style="padding:8px 12px;font-size:12px;color:#7a7a7a;vertical-align:top;width:110px;">Note</td><td class="detail-value" style="padding:8px 12px;font-size:13px;color:#141715;word-break:break-word;">${escapeHtml(cleanNote)}</td></tr>`
    : '';

  const statusLabel = isApproved ? 'Approved User' : 'Account Not Approved';
  const badgeBg = isApproved ? '#dcfce7' : '#ffe4e6';
  const badgeText = isApproved ? '#007510' : '#be123c';
  const actionVerb = isApproved ? 'Approved By' : 'Reviewed By';

  const rowsHtml = `
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;width:110px;vertical-align:top;">User</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:600;word-break:break-word;">${escapeHtml(params.fullName)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Email</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;word-break:break-word;">${escapeHtml(params.email)}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">Status</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;font-weight:700;color:${badgeText};">${statusLabel}</td></tr>
    <tr><td class="detail-label" style="padding:8px 12px;font-size:12.5px;color:#7a7a7a;vertical-align:top;">${actionVerb}</td><td class="detail-value" style="padding:8px 12px;font-size:13.5px;word-break:break-word;">${escapeHtml(params.approvedByEmail)}</td></tr>
    ${noteRow}`;

  const html = renderEmailShell({
    appName: cfg.appName,
    preheader: isApproved
      ? `Approved User · Your ${cfg.appName} Meeting Rooms account is now active.`
      : `Account Not Approved · Your ${cfg.appName} Meeting Rooms request was reviewed.`,
    badgeTextLabel: statusLabel,
    badgeBg,
    badgeText,
    heading: statusLabel,
    introHtml: isApproved
      ? `Hi <strong>${escapeHtml(params.fullName)}</strong>, your ${escapeHtml(cfg.appName)} Meeting Rooms account is now an <strong>approved user</strong>. You can sign in and book Pixel, Quantum, Nova, or Nebula.`
      : `Hi <strong>${escapeHtml(params.fullName)}</strong>, your ${escapeHtml(cfg.appName)} Meeting Rooms account request was not approved. Please contact an administrator if you need access.`,
    rowsHtml,
    baseUrl,
  });

  const subject = isApproved
    ? `[${cfg.appName}] Approved User · Meeting Room Access Enabled`
    : `[${cfg.appName}] Account Request Not Approved`;
  const noteLine = cleanNote ? `\nNote: ${cleanNote}` : '';
  const text = isApproved
    ? `Approved User\n\nHi ${params.fullName}, your ${cfg.appName} Meeting Rooms account (${params.email}) has been approved by ${params.approvedByEmail}.${noteLine}\n${baseUrl ? `\nOpen Dashboard: ${baseUrl}` : ''}`
    : `Account Not Approved\n\nHi ${params.fullName}, your ${cfg.appName} Meeting Rooms account (${params.email}) was reviewed by ${params.approvedByEmail} and not approved.${noteLine}`;

  const sentTo: string[] = [];
  const errors: string[] = [];

  const res = await sendEmailViaResend({
    to: [params.email],
    subject,
    html,
    text,
  });
  if (res.ok) sentTo.push(params.email);
  else if (res.error) errors.push(res.error);

  const otherAdmins = cfg.adminEmails.filter(
    (em) =>
      em.toLowerCase() !== params.approvedByEmail.toLowerCase() &&
      em.toLowerCase() !== params.email.toLowerCase()
  );
  if (otherAdmins.length > 0) {
    const adminHtml = renderEmailShell({
      appName: cfg.appName,
      preheader: `${params.fullName} (${params.email}) was marked ${statusLabel} by ${params.approvedByEmail}.`,
      badgeTextLabel: statusLabel,
      badgeBg,
      badgeText,
      heading: `${statusLabel} · ${params.fullName}`,
      introHtml: `<strong>${escapeHtml(params.approvedByEmail)}</strong> marked <strong>${escapeHtml(params.fullName)}</strong> (${escapeHtml(params.email)}) as <strong>${escapeHtml(statusLabel)}</strong>.`,
      rowsHtml,
      baseUrl,
    });
    const adminRes = await sendEmailToRecipients({
      recipients: otherAdmins,
      subject: `[${cfg.appName}] ${statusLabel} · ${params.fullName}`,
      html: adminHtml,
      text: `${statusLabel}: ${params.fullName} (${params.email}) reviewed by ${params.approvedByEmail}.${noteLine}`,
    });
    sentTo.push(...adminRes.sentTo);
    errors.push(...adminRes.errors);
  }

  if (errors.length > 0 && sentTo.length === 0) {
    console.error('Resend user approval email error:', errors.join('; '));
    return { ok: false, sentTo, message: errors.join('; ') };
  }
  return { ok: true, sentTo, message: 'Approval email sent via Resend.' };
}
