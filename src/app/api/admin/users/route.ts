import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { getRequestBaseUrl } from '@/lib/requestUrl';
import { decideUserApproval } from '@/lib/userApprovalService';

export const dynamic = 'force-dynamic';

interface UserDecisionBody {
  userId?: string;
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
        { ok: false, message: 'Forbidden: only admins can approve users.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as UserDecisionBody;
    const targetUserId = String(body.userId || '').trim();
    const decision = String(body.decision || '').trim();
    if (!targetUserId) {
      return NextResponse.json(
        { ok: false, message: 'Select a user to review.' },
        { status: 400 }
      );
    }
    if (decision !== 'approve' && decision !== 'reject') {
      return NextResponse.json(
        { ok: false, message: 'Decision must be approve or reject.' },
        { status: 400 }
      );
    }

    const result = await decideUserApproval(
      targetUserId,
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
