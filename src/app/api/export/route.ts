import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { fetchAllBookingsForCsv, getIstNowParts } from '@/lib/bookingService';

export const dynamic = 'force-dynamic';

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export async function GET() {
  try {
    const userCtx = await getAuthContext();
    if (!userCtx) {
      return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
    }

    const rows = await fetchAllBookingsForCsv();
    const filename = `bookings_${getIstNowParts().isoDate}.csv`;
    const headers = [
      'id',
      'room_id',
      'room_name',
      'booking_date',
      'start_time',
      'end_time',
      'title',
      'booked_by',
      'requester_email',
      'status',
      'decided_by_email',
      'decision_note',
      'decided_at',
      'created_at',
    ];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          csvCell(r.room_id),
          csvCell(r.room_name),
          csvCell(r.booking_date),
          csvCell(String(r.start_time).slice(0, 5)),
          csvCell(String(r.end_time).slice(0, 5)),
          csvCell(r.title),
          csvCell(r.booked_by),
          csvCell(r.requester_email),
          csvCell(r.status),
          csvCell(r.decided_by_email || ''),
          csvCell(r.decision_note || ''),
          csvCell(r.decided_at || ''),
          csvCell(r.created_at),
        ].join(',')
      );
    }

    return new Response(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=UTF-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Export failed';
    return new Response(`Export failed: ${message}`, { status: 500 });
  }
}
