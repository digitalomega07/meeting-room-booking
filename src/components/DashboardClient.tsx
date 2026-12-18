'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import type {
  AuthUserContext,
  DashboardPayload,
  DashboardView,
  PublicBooking,
} from '@/lib/types';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';
import { RoomCard } from './RoomCard';
import { RequestStatusPill } from './StatusPills';
import {
  END_SLOTS,
  START_SLOTS,
  defaultSlotPair,
  toEndMinuteOfDay,
  toMinuteOfDay,
} from '@/lib/slots';

interface DashboardClientProps {
  initialData: DashboardPayload | null;
  initialError: string | null;
  currentUser: AuthUserContext;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function formatDayHeading(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function DashboardClient({
  initialData,
  initialError,
  currentUser,
}: DashboardClientProps) {
  const [currentView, setCurrentView] = useState<DashboardView>('today');
  const [data, setData] = useState<DashboardPayload | null>(initialData);
  const [flash, setFlash] = useState<{ type: 'success' | 'error'; message: string } | null>(
    initialError ? { type: 'error', message: initialError } : null
  );
  const [cancelTarget, setCancelTarget] = useState<PublicBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [adminNotes, setAdminNotes] = useState<Record<number, string>>({});
  const [decidingId, setDecidingId] = useState<number | null>(null);
  const [userNotes, setUserNotes] = useState<Record<string, string>>({});
  const [decidingUserId, setDecidingUserId] = useState<string | null>(null);
  const [testEmailTo, setTestEmailTo] = useState(currentUser.email);
  const [testEmailStatus, setTestEmailStatus] = useState<'pending' | 'approved' | 'rejected' | 'cancelled'>('approved');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  const loadDashboard = useCallback(async (view: DashboardView) => {
    try {
      const resp = await fetch(`/api/dashboard?view=${encodeURIComponent(view)}`, {
        cache: 'no-store',
      });
      const payload = (await resp.json()) as DashboardPayload & {
        ok: boolean;
        message?: string;
      };
      if (!payload.ok) {
        setFlash({
          type: 'error',
          message: payload.message || 'Failed to load dashboard.',
        });
        return;
      }
      setData(payload);
    } catch {
      setFlash({
        type: 'error',
        message: 'Could not connect to server/Neon database. Check DATABASE_URL.',
      });
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const activeTag = document.activeElement ? document.activeElement.tagName : '';
      if (
        !['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag) &&
        cancelTarget === null
      ) {
        void loadDashboard(currentView);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [currentView, cancelTarget, loadDashboard]);

  function showFlash(type: 'success' | 'error', message: string) {
    setFlash({ type, message });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleViewChange(view: DashboardView) {
    setCurrentView(view);
    void loadDashboard(view);
  }

  async function handleBookingCreated(ok: boolean, message: string) {
    showFlash(ok ? 'success' : 'error', message);
    if (ok) {
      await loadDashboard(currentView);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const resp = await fetch(`/api/bookings/${cancelTarget.id}/cancel`, {
        method: 'POST',
      });
      const res = (await resp.json()) as { ok: boolean; message?: string };
      setCancelTarget(null);
      if (res.ok) {
        showFlash('success', res.message || 'Booking cancelled.');
        await loadDashboard(currentView);
      } else {
        showFlash('error', res.message || 'Could not cancel booking.');
      }
    } catch {
      setCancelTarget(null);
      showFlash('error', 'Network error while cancelling booking.');
    } finally {
      setCancelling(false);
    }
  }

  async function handleAdminDecision(bookingId: number, decision: 'approve' | 'reject') {
    setDecidingId(bookingId);
    try {
      const resp = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: bookingId,
          decision,
          note: adminNotes[bookingId] || '',
        }),
      });
      const res = (await resp.json()) as { ok: boolean; message?: string };
      if (res.ok) {
        showFlash('success', res.message || 'Decision saved.');
        await loadDashboard(currentView);
      } else {
        showFlash('error', res.message || 'Failed to save decision.');
      }
    } catch {
      showFlash('error', 'Network error while processing approval.');
    } finally {
      setDecidingId(null);
    }
  }

  async function handleUserDecision(targetUserId: string, decision: 'approve' | 'reject') {
    setDecidingUserId(targetUserId);
    try {
      const resp = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: targetUserId,
          decision,
          note: userNotes[targetUserId] || '',
        }),
      });
      const res = (await resp.json()) as { ok: boolean; message?: string };
      if (res.ok) {
        showFlash('success', res.message || 'User decision saved.');
        await loadDashboard(currentView);
      } else {
        showFlash('error', res.message || 'Failed to save user decision.');
      }
    } catch {
      showFlash('error', 'Network error while processing user approval.');
    } finally {
      setDecidingUserId(null);
    }
  }

  async function handleSendTestEmail() {
    setSendingTestEmail(true);
    try {
      const resp = await fetch('/api/admin/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: testEmailTo, status: testEmailStatus }),
      });
      const res = (await resp.json()) as {
        ok: boolean;
        message?: string;
        sentTo?: string[];
      };
      if (res.ok) {
        showFlash(
          'success',
          `Test "${testEmailStatus}" email sent via Resend to ${(res.sentTo || [testEmailTo]).join(', ')}.`
        );
      } else {
        showFlash('error', res.message || 'Could not send test email.');
      }
    } catch {
      showFlash('error', 'Network error while sending test email.');
    } finally {
      setSendingTestEmail(false);
    }
  }

  const activeUser = data?.currentUser || currentUser;
  const targetDate = data
    ? currentView === 'tomorrow'
      ? data.tomorrow
      : data.today
    : '';
  const [defStart, defEnd] = data
    ? defaultSlotPair(targetDate, data.now)
    : ['09:00', '09:30'];

  const rangeStart = data
    ? currentView === 'tomorrow'
      ? data.tomorrow
      : data.today
    : '';
  const rangeEnd = data
    ? currentView === 'week'
      ? data.weekEnd
      : rangeStart
    : '';
  const filteredBookings = data
    ? data.bookings.filter(
        (b) => b.booking_date >= rangeStart && b.booking_date <= rangeEnd
      )
    : [];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <BrandMark />
            <div>
              <h1 className="brand-title">
                {data?.appName || 'Omega Financial'} · Meeting Rooms
              </h1>
              <div className="brand-sub tnum">
                <span>
                  {data
                    ? `${data.now.displayLabel} · ${data.now.hm} IST`
                    : 'Asia/Kolkata (IST)'}
                </span>
                <span>·</span>
                <span>09:00–00:00</span>
              </div>
            </div>
          </div>

          <div className="topbar-controls">
            <Link href="/rooms" className="btn btn-ghost btn-sm">
              Room Gallery
            </Link>
            <nav className="segmented" aria-label="Dashboard view">
              {(['today', 'tomorrow', 'week'] as DashboardView[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  className={currentView === v ? 'active' : ''}
                  onClick={() => handleViewChange(v)}
                >
                  {v.charAt(0).toUpperCase() + v.slice(1)}
                </button>
              ))}
            </nav>

            <Link href="/rooms" className="btn btn-ghost btn-sm">
              Rooms
            </Link>

            <span
              className={`role-pill ${activeUser.isAdmin ? 'role-admin' : 'role-user'}`}
              title={
                activeUser.isAdmin
                  ? 'Admin: can book rooms and approve/reject Nebula requests'
                  : 'Member: can book rooms and cancel your own bookings'
              }
            >
              {activeUser.isAdmin ? 'Admin' : 'Member'}
            </span>

            <ThemeToggle />
            <UserButton />
          </div>
        </div>
      </header>

      <main className="container">
        {flash ? (
          <div
            className={`alert ${
              flash.type === 'success' ? 'alert-success' : 'alert-error'
            }`}
          >
            <span>{flash.message}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setFlash(null)}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* KPI Summary Strip */}
        <section className="kpi-strip">
          <div className="kpi-card">
            <div className="kpi-label">Available Now</div>
            <div className="kpi-value tnum">
              {data ? `${data.kpis.availableNow} / ${data.kpis.totalRooms}` : '—'}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Occupied Now</div>
            <div className="kpi-value tnum">
              {data ? data.kpis.occupiedNow : '—'}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Nebula Pending</div>
            <div className="kpi-value tnum">
              {data ? data.kpis.pendingNebula : '—'}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Slot Policy</div>
            <div className="kpi-value tnum">30 min · IST</div>
          </div>
        </section>

        {/* Main View */}
        {!data ? (
          <div className="panel">
            <div className="panel-sub">
              Unable to load room data. Configure <code>DATABASE_URL</code> in{' '}
              <code>.env.local</code> and reload.
            </div>
          </div>
        ) : currentView === 'week' ? (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">7-Day Room Schedule</h2>
                <div className="panel-sub">
                  Confirmed and pending bookings across Pixel, Quantum, Nova, and Nebula.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleViewChange('today')}
              >
                + New Booking
              </button>
            </div>

            {Array.from({ length: 7 }, (_, offset) => {
              const iso = addDaysIso(data.today, offset);
              return (
                <div key={iso}>
                  <div className="day-section-title">
                    <span>{formatDayHeading(iso)}</span>
                    {offset === 0 ? (
                      <span className="pill pill-green">Today</span>
                    ) : null}
                  </div>
                  <div className="rooms-grid" style={{ marginBottom: 14 }}>
                    {data.rooms.map((room) => {
                      const items = data.bookings.filter(
                        (b) => b.booking_date === iso && b.room_id === room.id
                      );
                      return (
                        <div
                          key={room.id}
                          className={`room-card accent-${room.accent}`}
                          style={{ padding: '15px 18px', gap: 10 }}
                        >
                          <div className="room-header">
                            <strong style={{ fontSize: 15.5 }}>{room.name}</strong>
                            <span
                              className={`pill ${
                                items.length > 0 ? 'pill-amber' : 'pill-green'
                              }`}
                            >
                              {items.length} slot{items.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          {items.length === 0 ? (
                            <div className="slot-meta">
                              Available all day (09:00–00:00)
                            </div>
                          ) : (
                            <div style={{ display: 'grid', gap: 6 }}>
                              {items.map((b) => (
                                <div
                                  key={b.id}
                                  className="slot-box"
                                  style={{
                                    minHeight: 'auto',
                                    padding: '8px 11px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: 8,
                                  }}
                                >
                                  <div>
                                    <div className="slot-title">{b.title}</div>
                                    <div className="slot-meta tnum">
                                      {b.start_time}–{b.end_time} · {b.booked_by}
                                    </div>
                                  </div>
                                  <RequestStatusPill status={b.status} />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        ) : (
          <>
            <section className="rooms-grid">
              {data.rooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  status={
                    data.targetStatuses[room.id] || {
                      state: 'available',
                      now: null,
                      next: null,
                    }
                  }
                  roomBookings={data.bookings.filter(
                    (b) => b.booking_date === targetDate && b.room_id === room.id
                  )}
                  currentView={currentView}
                  today={data.today}
                  targetDate={targetDate}
                  defaultStart={defStart}
                  defaultEnd={defEnd}
                  startSlots={START_SLOTS}
                  endSlots={END_SLOTS}
                  currentUser={activeUser}
                  onBookingCreated={handleBookingCreated}
                />
              ))}
            </section>

            {currentView === 'today' ? (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2 className="panel-title">Today&apos;s Timeline</h2>
                    <div className="panel-sub tnum">
                      09:00 – 00:00 IST · Green = Confirmed · Dashed = Pending Nebula Approval
                    </div>
                  </div>
                </div>
                <div className="timeline-axis tnum">
                  <span>09:00</span>
                  <span>12:00</span>
                  <span>15:00</span>
                  <span>18:00</span>
                  <span>21:00</span>
                  <span>00:00</span>
                </div>
                {(() => {
                  const startMin = 9 * 60;
                  const totalSpan = 15 * 60;
                  const nowMin = data.now.minuteOfDay;
                  const showNow = nowMin >= startMin && nowMin <= 24 * 60;
                  const nowPct = showNow ? ((nowMin - startMin) / totalSpan) * 100 : 0;

                  return data.rooms.map((room) => {
                    const rows = data.bookings.filter(
                      (b) => b.booking_date === data.today && b.room_id === room.id
                    );
                    return (
                      <div key={room.id} className="timeline-row">
                        <div className="timeline-room-label">{room.name}</div>
                        <div className="timeline-track">
                          <div className="timeline-gridline" style={{ left: '20%' }} />
                          <div className="timeline-gridline" style={{ left: '40%' }} />
                          <div className="timeline-gridline" style={{ left: '60%' }} />
                          <div className="timeline-gridline" style={{ left: '80%' }} />
                          {showNow ? (
                            <div
                              className="timeline-now-line"
                              style={{ left: `${nowPct.toFixed(3)}%` }}
                              title="Current time (IST)"
                            />
                          ) : null}
                          {rows.map((b) => {
                            const s = toMinuteOfDay(b.start_time);
                            const e = toEndMinuteOfDay(b.end_time);
                            const left = Math.max(0, ((s - startMin) / totalSpan) * 100);
                            const width = Math.max(1.5, ((e - s) / totalSpan) * 100);
                            const cls =
                              b.status === 'pending' ? 'blk-pending' : 'blk-approved';
                            const tip = `${b.title} (${b.start_time}–${b.end_time} · ${b.booked_by})`;
                            return (
                              <div
                                key={b.id}
                                className={`timeline-block ${cls}`}
                                style={{
                                  left: `${left.toFixed(3)}%`,
                                  width: `${width.toFixed(3)}%`,
                                }}
                                title={tip}
                              >
                                {b.title}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  });
                })()}
              </section>
            ) : null}
          </>
        )}

        {/* Nebula Approval Status & Admin Controls */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                Nebula Approvals {activeUser.isAdmin ? '· Admin Console' : ''}
              </h2>
              <div className="panel-sub">
                {activeUser.isAdmin
                  ? 'Approve or reject pending Nebula room requests.'
                  : 'Nebula bookings require approval from an Omega Financial admin.'}
              </div>
            </div>
            {activeUser.isAdmin ? (
              <div className="admin-actions">
                <input
                  type="email"
                  className="admin-note-input"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="Email for mobile test"
                />
                <select
                  className="admin-note-input"
                  style={{ minWidth: 110 }}
                  value={testEmailStatus}
                  onChange={(e) =>
                    setTestEmailStatus(
                      e.target.value as 'pending' | 'approved' | 'rejected' | 'cancelled'
                    )
                  }
                >
                  <option value="pending">pending</option>
                  <option value="approved">approved</option>
                  <option value="rejected">rejected</option>
                  <option value="cancelled">cancelled</option>
                </select>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={sendingTestEmail}
                  onClick={() => void handleSendTestEmail()}
                >
                  {sendingTestEmail ? 'Sending…' : 'Send Test Email'}
                </button>
              </div>
            ) : null}
          </div>

          {!data || !data.nebulaRequests.length ? (
            <div className="panel-sub">No Nebula booking requests yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date &amp; Time (IST)</th>
                    <th>Meeting Title</th>
                    <th>Requested By</th>
                    <th>Status</th>
                    <th>Approver Note</th>
                    {activeUser.isAdmin ? <th>Admin Action</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {data.nebulaRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="tnum">
                        <strong>{r.booking_date}</strong>
                        <br />
                        <span className="panel-sub">
                          {r.start_time}–{r.end_time}
                        </span>
                      </td>
                      <td>{r.title}</td>
                      <td>
                        {r.booked_by}
                        <br />
                        <span className="panel-sub">{r.requester_email}</span>
                      </td>
                      <td>
                        <RequestStatusPill status={r.status} />
                      </td>
                      <td className="panel-sub">
                        {r.decision_note ? r.decision_note : '—'}
                        {r.decided_by_email ? (
                          <div style={{ fontSize: 11, marginTop: 2 }}>
                            by {r.decided_by_email}
                          </div>
                        ) : null}
                      </td>
                      {activeUser.isAdmin ? (
                        <td>
                          {r.status === 'pending' ? (
                            <div className="admin-actions">
                              <input
                                type="text"
                                className="admin-note-input"
                                maxLength={255}
                                placeholder="Optional note"
                                value={adminNotes[r.id] || ''}
                                onChange={(e) =>
                                  setAdminNotes((prev) => ({
                                    ...prev,
                                    [r.id]: e.target.value,
                                  }))
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                disabled={decidingId === r.id}
                                onClick={() => void handleAdminDecision(r.id, 'approve')}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={decidingId === r.id}
                                onClick={() => void handleAdminDecision(r.id, 'reject')}
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="panel-sub">Reviewed</span>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* New-user account approvals */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                User Approvals {activeUser.isAdmin ? '· Admin Console' : ''}
              </h2>
              <div className="panel-sub">
                {activeUser.isAdmin
                  ? 'Approve new accounts before they are allowed to book meeting rooms.'
                  : activeUser.approvalStatus === 'pending'
                    ? 'Your account is awaiting admin approval. You can browse rooms, but booking opens once an admin approves you.'
                    : activeUser.approvalStatus === 'rejected'
                      ? 'Your account was not approved. Please contact an administrator.'
                      : 'Your account is approved. You can book meeting rooms.'}
              </div>
            </div>
          </div>

          {activeUser.isAdmin ? (
            !data || !data.userApprovals.length ? (
              <div className="panel-sub">No user accounts found yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Requested</th>
                      <th>Review Note</th>
                      <th>Admin Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.userApprovals.map((u) => (
                      <tr key={u.userId}>
                        <td>
                          <strong>{u.fullName}</strong>
                          {u.decidedByEmail ? (
                            <div className="panel-sub">by {u.decidedByEmail}</div>
                          ) : null}
                        </td>
                        <td className="panel-sub">{u.email}</td>
                        <td>
                          <RequestStatusPill status={u.status} />
                        </td>
                        <td className="panel-sub tnum">{u.createdAt || '—'}</td>
                        <td className="panel-sub">{u.decisionNote || '—'}</td>
                        <td>
                          {u.status === 'pending' ? (
                            <div className="admin-actions">
                              <input
                                type="text"
                                className="admin-note-input"
                                maxLength={255}
                                placeholder="Optional note"
                                value={userNotes[u.userId] || ''}
                                onChange={(e) =>
                                  setUserNotes((prev) => ({
                                    ...prev,
                                    [u.userId]: e.target.value,
                                  }))
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-success btn-sm"
                                disabled={decidingUserId === u.userId}
                                onClick={() =>
                                  void handleUserDecision(u.userId, 'approve')
                                }
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={decidingUserId === u.userId}
                                onClick={() =>
                                  void handleUserDecision(u.userId, 'reject')
                                }
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="panel-sub">Reviewed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : activeUser.approvalStatus !== 'approved' ? (
            <div
              className={`alert ${
                activeUser.approvalStatus === 'rejected'
                  ? 'alert-error'
                  : 'alert-amber'
              }`}
            >
              <span>
                {activeUser.approvalStatus === 'rejected'
                  ? 'Your account was not approved. Contact an administrator for help.'
                  : 'Your account is pending admin approval. Room booking will unlock automatically once an admin approves you.'}
              </span>
            </div>
          ) : null}
        </section>

        {/* Scheduled Bookings List */}
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                Scheduled Bookings (
                {currentView.charAt(0).toUpperCase() + currentView.slice(1)})
              </h2>
              <div className="panel-sub">
                {activeUser.isAdmin
                  ? 'Admins can cancel any active or pending booking.'
                  : 'You can cancel your own active or pending bookings.'}
              </div>
            </div>
            <a href="/api/export" className="btn btn-ghost btn-sm">
              Export CSV
            </a>
          </div>

          {!filteredBookings.length ? (
            <div className="panel-sub">No confirmed or pending bookings in this view.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Room</th>
                    <th>Date &amp; Time (IST)</th>
                    <th>Title</th>
                    <th>Host</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b) => {
                    const isOwner =
                      (b.clerk_user_id && b.clerk_user_id === activeUser.userId) ||
                      (activeUser.email &&
                        b.requester_email.toLowerCase() ===
                          activeUser.email.toLowerCase());
                    const canCancel = activeUser.isAdmin || isOwner;
                    return (
                      <tr key={b.id}>
                        <td>
                          <strong>{b.room_name}</strong>
                        </td>
                        <td className="tnum">
                          {b.booking_date} · {b.start_time}–{b.end_time}
                        </td>
                        <td>{b.title}</td>
                        <td>{b.booked_by}</td>
                        <td>
                          <RequestStatusPill status={b.status} />
                        </td>
                        <td>
                          {canCancel ? (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setCancelTarget(b)}
                            >
                              Cancel
                            </button>
                          ) : (
                            <span className="panel-sub">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="footer">
        <a href="https://omegafinancial.co.in/" target="_blank" rel="noreferrer">
          {data?.appName || 'Omega Financial'}
        </a>{' '}
        · Meeting Room Booking · Asia/Kolkata (IST)
      </footer>

      {/* Cancel Confirmation Modal */}
      <div
        className={`modal-backdrop ${cancelTarget ? 'open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancelModalTitle"
        onClick={(e) => {
          if (e.target === e.currentTarget && !cancelling) setCancelTarget(null);
        }}
      >
        <div className="modal-card">
          <h3 id="cancelModalTitle" style={{ margin: '0 0 6px', fontSize: 17 }}>
            Cancel Booking
          </h3>
          <p className="panel-sub" style={{ margin: '0 0 16px' }}>
            {cancelTarget
              ? `${cancelTarget.room_name} · ${cancelTarget.title} (${cancelTarget.booking_date} ${cancelTarget.start_time}–${cancelTarget.end_time})`
              : ''}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={cancelling}
              onClick={() => setCancelTarget(null)}
            >
              Keep Booking
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={cancelling}
              onClick={() => void handleConfirmCancel()}
            >
              {cancelling ? 'Cancelling…' : 'Confirm Cancel'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
