import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { sendBookingStatusEmail } from '@/lib/mailer';
import { getIstNowParts } from '@/lib/bookingService';
import { getRequestBaseUrl } from '@/lib/requestUrl';
import type { BookingStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface TestEmailBody {
  to?: string;
  status?: BookingStatus;
}

export async function POST(req: Request) {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }
    if (!userCtx.isAdmin) {
      return NextResponse.json(
        { ok: false, message: 'Forbidden: only admins can send test emails.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as TestEmailBody;
    const recipient = String(body.to || userCtx.email || '').trim();
    const status: BookingStatus =
      body.status === 'pending' ||
      body.status === 'approved' ||
      body.status === 'rejected' ||
      body.status === 'cancelled'
        ? body.status
        : 'approved';

    const today = getIstNowParts().isoDate;
    const result = await sendBookingStatusEmail(
      {
        id: 999,
        room_id: status === 'pending' ? 'nebula' : 'pixel',
        room_name: status === 'pending' ? 'Nebula' : 'Pixel',
        booking_date: today,
        start_time: '15:00',
        end_time: '15:30',
        title: 'Resend Mobile Email Verification',
        booked_by: userCtx.fullName,
        requester_email: recipient,
        status,
        decision_note:
          status === 'rejected' ? 'Sample rejection note for mobile preview.' : null,
        decided_by_email:
          status === 'approved' || status === 'rejected' ? userCtx.email : null,
      },
      {
        fallbackBaseUrl: getRequestBaseUrl(req),
        rawToken: status === 'pending' ? '0'.repeat(64) : null,
        actorEmail: userCtx.email,
      }
    );

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Test email failed';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
