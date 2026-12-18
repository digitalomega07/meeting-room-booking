import type { BookingStatus, RoomDayStatus } from '@/lib/types';

export function RoomStatusPill({ state }: { state: RoomDayStatus['state'] }) {
  if (state === 'occupied') {
    return (
      <span className="pill pill-red">
        <span className="pill-dot" />
        Occupied
      </span>
    );
  }
  if (state === 'starting_soon') {
    return (
      <span className="pill pill-amber">
        <span className="pill-dot" />
        Starting Soon
      </span>
    );
  }
  return (
    <span className="pill pill-green">
      <span className="pill-dot" />
      Available
    </span>
  );
}

export function RequestStatusPill({ status }: { status: BookingStatus | string }) {
  if (status === 'approved') {
    return (
      <span className="pill pill-green">
        <span className="pill-dot" />
        Approved
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="pill pill-amber">
        <span className="pill-dot" />
        Pending
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="pill pill-red">
        <span className="pill-dot" />
        Rejected
      </span>
    );
  }
  return (
    <span className="pill pill-slate">
      <span className="pill-dot" />
      {status}
    </span>
  );
}
