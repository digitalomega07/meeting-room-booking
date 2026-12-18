import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { getConfig } from '@/lib/config';
import {
  decideNebulaBookingByToken,
  getBookingForApproval,
} from '@/lib/bookingService';
import { getRequestBaseUrl } from '@/lib/requestUrl';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!userCtx.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Forbidden: only the 2 designated admins can access room approvals.',
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));
    const token = String(searchParams.get('token') || '').trim();
    const cfg = getConfig();
    const data = await getBookingForApproval(id, token);

    return NextResponse.json({
      ok: !data.error,
      appName: cfg.appName,
      currentAdminEmail: userCtx.email,
      ...data,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

interface TokenApprovalBody {
  id?: number;
  token?: string;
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
        { ok: false, message: 'Forbidden: only admins can approve or reject requests.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as TokenApprovalBody;
    const id = Number(body.id);
    const token = String(body.token || '').trim();
    const decision = String(body.decision || '').trim();
    if (decision !== 'approve' && decision !== 'reject') {
      return NextResponse.json(
        { ok: false, message: 'Invalid decision action.' },
        { status: 400 }
      );
    }

    const result = await decideNebulaBookingByToken(
      id,
      token,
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
