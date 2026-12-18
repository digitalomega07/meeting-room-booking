import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { decideNebulaBookingByAdmin } from '@/lib/bookingService';
import { getRequestBaseUrl } from '@/lib/requestUrl';

export const dynamic = 'force-dynamic';

interface AdminDecisionBody {
  id?: number;
  decision?: string;
  note?: string;
}

export async function POST(req: Request) {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }
    if (!userCtx.isAdmin) {
      return NextResponse.json(
        { ok: false, message: 'Forbidden: only admins can manage room approvals.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as AdminDecisionBody;
    const id = Number(body.id);
    const decision = String(body.decision || '').trim();
    if (decision !== 'approve' && decision !== 'reject') {
      return NextResponse.json(
        { ok: false, message: 'Decision must be approve or reject.' },
        { status: 400 }
      );
    }

    const result = await decideNebulaBookingByAdmin(
      id,
      decision,
      String(body.note || ''),
      userCtx,
      getRequestBaseUrl(req)
    );
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
