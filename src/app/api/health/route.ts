import { NextResponse } from 'next/server';
import { ensureSchema, getPool } from '@/lib/db';
import { getIstNowParts } from '@/lib/bookingService';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureSchema();
    await getPool().query('SELECT 1');
    return NextResponse.json({
      ok: true,
      db: 'connected',
      ist: getIstNowParts().datetimeStr,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Database connection failed';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
