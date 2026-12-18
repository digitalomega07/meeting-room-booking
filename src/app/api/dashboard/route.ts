import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { getDashboardPayload } from '@/lib/bookingService';
import type { DashboardView } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawView = searchParams.get('view') || 'today';
    const view: DashboardView =
      rawView === 'tomorrow' || rawView === 'week' ? rawView : 'today';

    const payload = await getDashboardPayload(view, userCtx);
    return NextResponse.json({ ok: true, ...payload });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ ok: false, message: `Database error: ${message}` }, { status: 500 });
  }
}
