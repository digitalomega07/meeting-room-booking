import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { cancelBooking } from '@/lib/bookingService';
import { getRequestBaseUrl } from '@/lib/requestUrl';

export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    const result = await cancelBooking(Number(id), userCtx, getRequestBaseUrl(req));
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
