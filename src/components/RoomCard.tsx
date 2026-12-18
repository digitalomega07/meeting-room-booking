'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type {
  AuthUserContext,
  DashboardView,
  PublicBooking,
  RoomConfig,
  RoomDayStatus,
} from '@/lib/types';
import {
  availableEndSlots,
  conflictMessage,
  displaySlot,
  findBookingConflict,
  nextEndForStart,
  slotIsBooked,
} from '@/lib/slots';
import { OmegaDatePicker, OmegaTimePicker } from './DateTimePickers';
import { RoomStatusPill } from './StatusPills';

interface RoomCardProps {
  room: RoomConfig;
  status: RoomDayStatus;
  roomBookings: PublicBooking[];
  currentView: DashboardView;
  today: string;
  targetDate: string;
  defaultStart: string;
  defaultEnd: string;
  startSlots: string[];
  endSlots: string[];
  currentUser: AuthUserContext;
  onBookingCreated: (ok: boolean, message: string) => Promise<void> | void;
}

export function RoomCard({
  room,
  status,
  roomBookings,
  currentView,
  today,
  targetDate,
  defaultStart,
  defaultEnd,
  startSlots,
  endSlots,
  currentUser,
  onBookingCreated,
}: RoomCardProps) {
  const [title, setTitle] = useState('');
  const [bookedBy, setBookedBy] = useState(currentUser.fullName);
  const [editingHost, setEditingHost] = useState(false);
  const [bookingDate, setBookingDate] = useState(targetDate);
  const [startTime, setStartTime] = useState(defaultStart);
  const [endTime, setEndTime] = useState(defaultEnd);
  const [submitting, setSubmitting] = useState(false);
  const canBook = currentUser.approvalStatus === 'approved';

  useEffect(() => {
    setBookingDate(targetDate);
  }, [targetDate]);

  useEffect(() => {
    setStartTime(defaultStart);
    setEndTime(defaultEnd);
  }, [defaultStart, defaultEnd]);

  const approvedCount = roomBookings.filter((b) => b.status === 'approved').length;
  const pendingCount = roomBookings.filter((b) => b.status === 'pending').length;

  const dayBookings = roomBookings.filter(
    (b) => b.booking_date === bookingDate
  );
  const conflict = findBookingConflict(
    roomBookings,
    room.id,
    bookingDate,
    startTime,
    endTime
  );
  const bookedSlots: Record<string, string> = {};
  for (const slot of [...startSlots, ...availableEndSlots(startTime, endSlots)]) {
    const booking = slotIsBooked(slot, dayBookings);
    if (booking) {
      bookedSlots[slot] = `${booking.title} (${booking.start_time}–${booking.end_time})`;
    }
  }

  function handleStartChange(nextStart: string) {
    setStartTime(nextStart);
    setEndTime(nextEndForStart(nextStart, endTime, endSlots));
  }

  async function handleSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!canBook) return;
    setSubmitting(true);
    try {
      const resp = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: room.id,
          title,
          bookedBy,
          bookingDate,
          startTime,
          endTime,
        }),
      });
      const res = (await resp.json()) as { ok: boolean; message?: string };
      if (res.ok) {
        setTitle('');
      }
      await onBookingCreated(Boolean(res.ok), res.message || 'Booking request failed.');
    } catch {
      await onBookingCreated(false, 'Network error while submitting booking.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <article className={`room-card accent-${room.accent}`}>
      <div className="room-card-media">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={room.imageUrl}
          alt={`${room.name} meeting room`}
          loading="lazy"
        />
      </div>

      <div className="room-header">
        <div>
          <h2 className="room-name">
            <span className={`room-dot accent-${room.accent}`} aria-hidden="true" />
            {room.name}
            {room.requiresApproval ? (
              <span className="approval-badge">Admin Approval</span>
            ) : null}
          </h2>
          <div className="room-tagline">{room.tagline}</div>
        </div>
        <RoomStatusPill state={status.state} />
      </div>

      <div className="status-split">
        <div className="slot-box">
          <div className="slot-kicker">
            {currentView === 'today' ? 'Now' : 'Day Status'}
          </div>
          {status.now ? (
            <>
              <div className="slot-title" title={status.now.title}>
                {status.now.title}
              </div>
              <div className="slot-meta tnum">
                {status.now.start_time}–{status.now.end_time} · {status.now.booked_by}
              </div>
            </>
          ) : (
            <>
              <div className="slot-title">Free</div>
              <div className="slot-meta tnum">
                {approvedCount} booked
                {pendingCount ? ` · ${pendingCount} pending` : ''}
              </div>
            </>
          )}
        </div>

        <div className="slot-box">
          <div className="slot-kicker">Next</div>
          {status.next ? (
            <>
              <div className="slot-title" title={status.next.title}>
                {status.next.title}
              </div>
              <div className="slot-meta tnum">
                {status.next.start_time}–{status.next.end_time} · {status.next.booked_by}
              </div>
            </>
          ) : (
            <>
              <div className="slot-title">No upcoming meetings</div>
              <div className="slot-meta">Open for remaining slots</div>
            </>
          )}
        </div>
      </div>

      <form className="book-form" onSubmit={handleSubmit}>
        {!canBook ? (
          <div
            className={`alert ${
              currentUser.approvalStatus === 'rejected' ? 'alert-error' : 'alert-amber'
            }`}
          >
            <span>
              {currentUser.approvalStatus === 'rejected'
                ? 'Your account was not approved. Contact an administrator.'
                : 'Awaiting admin approval — booking unlocks once an admin approves your account.'}
            </span>
          </div>
        ) : null}
        <div className="field">
          <label>Meeting Title</label>
          <input
            type="text"
            maxLength={200}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Client Portfolio Review"
          />
        </div>

        <div className="form-row-3">
          <div className="field">
            <label>Date</label>
            <OmegaDatePicker
              value={bookingDate}
              minDate={today}
              onChange={setBookingDate}
            />
          </div>
          <div className="field">
            <label>Start (IST)</label>
            <OmegaTimePicker
              value={startTime}
              options={startSlots}
              bookedSlots={bookedSlots}
              label="Start Time (IST)"
              onChange={handleStartChange}
            />
          </div>
          <div className="field">
            <label>End (IST)</label>
            <OmegaTimePicker
              value={endTime}
              options={availableEndSlots(startTime, endSlots)}
              formatLabel={displaySlot}
              bookedSlots={bookedSlots}
              align="right"
              label="End Time (IST)"
              onChange={setEndTime}
            />
          </div>
        </div>

        {conflict ? (
          <div className="alert alert-error booking-conflict">
            <span>{conflictMessage(conflict)}</span>
          </div>
        ) : null}

        {editingHost ? (
          <div className="field">
            <label>Host Name</label>
            <input
              type="text"
              maxLength={120}
              required
              value={bookedBy}
              onChange={(e) => setBookedBy(e.target.value)}
              placeholder="Full name"
            />
          </div>
        ) : (
          <div className="booking-identity">
            <span>
              Host: <strong>{bookedBy}</strong> ({currentUser.email})
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 9px', fontSize: 11 }}
              onClick={() => setEditingHost(true)}
            >
              Edit host
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !canBook || Boolean(conflict)}
          className={`btn ${room.requiresApproval ? 'btn-amber' : 'btn-primary'}`}
        >
          {!canBook
            ? 'Awaiting Admin Approval'
            : submitting
              ? 'Submitting…'
              : room.requiresApproval
                ? 'Request Nebula Approval'
                : `Book ${room.name}`}
        </button>
      </form>
    </article>
  );
}
