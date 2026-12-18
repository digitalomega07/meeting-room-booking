import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { createBooking, type CreateBookingInput } from '@/lib/bookingService';
import { getRequestBaseUrl } from '@/lib/requestUrl';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as CreateBookingInput;
    const result = await createBooking(body, userCtx, getRequestBaseUrl(req));
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
