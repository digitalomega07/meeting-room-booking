'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { UserButton } from '@clerk/nextjs';
import type {
  AuthUserContext,
  PublicBooking,
  RoomConfig,
  RoomDayStatus,
  RoomId,
} from '@/lib/types';
import {
  END_SLOTS,
  START_SLOTS,
  availableEndSlots,
  conflictMessage,
  displaySlot,
  findBookingConflict,
  nextEndForStart,
  slotIsBooked,
} from '@/lib/slots';
import { BrandMark } from './BrandMark';
import { OmegaDatePicker, OmegaTimePicker } from './DateTimePickers';
import { RoomPhotoBox } from './RoomPhotoBox';
import { RequestStatusPill, RoomStatusPill } from './StatusPills';
import { ThemeToggle } from './ThemeToggle';

interface RoomGalleryProps {
  rooms: RoomConfig[];
  currentUser: AuthUserContext;
  today: string;
  defaultStart: string;
  defaultEnd: string;
  statuses: Record<RoomId, RoomDayStatus>;
  bookings: PublicBooking[];
  appName: string;
}

export function RoomGallery({
  rooms,
  currentUser,
  today,
  defaultStart,
  defaultEnd,
  statuses,
  bookings,
  appName,
}: RoomGalleryProps) {
  const router = useRouter();
  const panelRef = useRef<HTMLElement | null>(null);
  const [selectedId, setSelectedId] = useState<RoomId | null>(null);
  const [title, setTitle] = useState('');
  const [bookedBy, setBookedBy] = useState(currentUser.fullName);
  const [bookingDate, setBookingDate] = useState(today);
  const [startTime, setStartTime] = useState(defaultStart);
  const [endTime, setEndTime] = useState(defaultEnd);
  const [submitting, setSubmitting] = useState(false);
  const [flash, setFlash] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const selectedRoom = rooms.find((room) => room.id === selectedId) || null;
  const canBook = currentUser.approvalStatus === 'approved';

  useEffect(() => {
    if (canBook) return;
    const timer = setInterval(() => router.refresh(), 20000);
    return () => clearInterval(timer);
  }, [canBook, router]);
  const selectedStatus: RoomDayStatus = selectedId
    ? statuses[selectedId] || { state: 'available', now: null, next: null }
    : { state: 'available', now: null, next: null };
  const dayBookings = selectedId
    ? bookings.filter(
        (b) => b.room_id === selectedId && b.booking_date === bookingDate
      )
    : [];
  const conflict = selectedRoom
    ? findBookingConflict(
        bookings,
        selectedRoom.id,
        bookingDate,
        startTime,
        endTime
      )
    : null;

  const bookedSlots: Record<string, string> = {};
  for (const slot of [...START_SLOTS, ...availableEndSlots(startTime, END_SLOTS)]) {
    const booking = slotIsBooked(slot, dayBookings);
    if (booking) {
      bookedSlots[slot] = `${booking.title} (${booking.start_time}–${booking.end_time})`;
    }
  }

  function selectRoom(roomId: RoomId) {
    setSelectedId(roomId);
    setFlash(null);
    requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleStartChange(nextStart: string) {
    setStartTime(nextStart);
    setEndTime(nextEndForStart(nextStart, endTime, END_SLOTS));
  }

  async function handleSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!selectedRoom || !canBook) return;
    setSubmitting(true);
    setFlash(null);
    try {
      const resp = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: selectedRoom.id,
          title,
          bookedBy,
          bookingDate,
          startTime,
          endTime,
        }),
      });
      const result = (await resp.json()) as { ok: boolean; message?: string };
      if (result.ok) {
        setTitle('');
        setFlash({
          type: 'success',
          message: result.message || `${selectedRoom.name} booked successfully.`,
        });
        router.refresh();
      } else {
        setFlash({
          type: 'error',
          message: result.message || 'Booking request failed.',
        });
      }
    } catch {
      setFlash({ type: 'error', message: 'Network error while submitting booking.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <BrandMark />
            <div>
              <h1 className="brand-title">{appName} · Meeting Rooms</h1>
              <div className="brand-sub">Asia/Kolkata (IST) · 09:00–00:00</div>
            </div>
          </div>
          <div className="topbar-controls">
            <Link href="/" className="btn btn-ghost btn-sm">
              Dashboard
            </Link>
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

        {!canBook ? (
          <div
            className={`alert ${
              currentUser.approvalStatus === 'rejected'
                ? 'alert-error'
                : 'alert-amber'
            }`}
          >
            <span>
              {currentUser.approvalStatus === 'rejected'
                ? 'Your account was not approved. Contact an administrator for help.'
                : 'Your account is awaiting admin approval. You can browse the rooms below, but booking unlocks once an admin approves you.'}
            </span>
          </div>
        ) : null}

        <section className="gallery-intro">
          <div className="gallery-kicker">Welcome, {currentUser.fullName}</div>
          <h2 className="gallery-title">Choose your meeting room</h2>
          <p className="gallery-sub">
            Pick a room below, then set your check-in / check-out time. Last check-in
            is 18:00 (6 PM); end times run through 00:00 (12 AM). Pixel, Quantum and
            Nova confirm instantly; Nebula needs admin approval.
          </p>
        </section>

        <section className="room-gallery" aria-label="Meeting rooms">
          {rooms.map((room) => {
            const status = statuses[room.id] || {
              state: 'available' as const,
              now: null,
              next: null,
            };
            const isSelected = selectedId === room.id;
            return (
              <div
                key={room.id}
                role="button"
                tabIndex={0}
                className={`gallery-card accent-${room.accent} ${
                  isSelected ? 'selected' : ''
                }`}
                onClick={() => selectRoom(room.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectRoom(room.id);
                  }
                }}
                aria-pressed={isSelected}
              >
                <div className="gallery-image-wrap">
                  <RoomPhotoBox
                    room={room}
                    allRooms={rooms}
                    imgClassName="gallery-image"
                    loading="eager"
                  />
                  <span className="gallery-status">
                    <RoomStatusPill state={status.state} />
                  </span>
                </div>
                <div className="gallery-card-body">
                  <div className="gallery-card-title">
                    <h3>{room.name}</h3>
                    {room.requiresApproval ? (
                      <span className="approval-badge">Admin Approval</span>
                    ) : null}
                  </div>
                  <p className="gallery-tagline">{room.tagline}</p>
                  <span className="gallery-cta">
                    {isSelected ? 'Selected · Set your time' : 'Select this room'}
                    <span aria-hidden="true">→</span>
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        {selectedRoom ? (
          <section ref={panelRef} className="panel booking-panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Book {selectedRoom.name}</h2>
                <div className="panel-sub">
                  Set your time in / out below. Slots are in 30-minute blocks (IST).
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedId(null)}
              >
                Change room
              </button>
            </div>

            <div className="booking-layout">
              <div className="booking-preview">
                <div className="booking-preview-media">
                  <RoomPhotoBox
                    room={selectedRoom}
                    allRooms={rooms}
                    loading="eager"
                  />
                </div>
                <div className="booking-preview-info">
                  <RoomStatusPill state={selectedStatus.state} />
                  <div className="gallery-tagline">{selectedRoom.tagline}</div>
                  {selectedStatus.now ? (
                    <div className="slot-meta tnum">
                      In use now: {selectedStatus.now.start_time}–
                      {selectedStatus.now.end_time}
                    </div>
                  ) : null}
                </div>
              </div>

              {canBook ? (
              <form className="book-form" onSubmit={handleSubmit}>
                <div className="field">
                  <label>Meeting Title / Purpose</label>
                  <input
                    type="text"
                    maxLength={200}
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Q4 Portfolio Review"
                  />
                </div>

                <div className="form-row-2">
                  <div className="field">
                    <label>Your Name</label>
                    <input
                      type="text"
                      maxLength={120}
                      required
                      value={bookedBy}
                      onChange={(e) => setBookedBy(e.target.value)}
                      placeholder="Full name"
                    />
                  </div>
                  <div className="field">
                    <label>Work Email</label>
                    <input
                      type="email"
                      value={currentUser.email}
                      readOnly
                      title="Authenticated via Clerk"
                    />
                  </div>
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
                    <label>Time In (IST)</label>
                    <OmegaTimePicker
                      value={startTime}
                      options={START_SLOTS}
                      bookedSlots={bookedSlots}
                      label="Time In (IST)"
                      onChange={handleStartChange}
                    />
                  </div>
                  <div className="field">
                    <label>Time Out (IST)</label>
                    <OmegaTimePicker
                      value={endTime}
                      options={availableEndSlots(startTime, END_SLOTS)}
                      formatLabel={displaySlot}
                      bookedSlots={bookedSlots}
                      align="right"
                      label="Time Out (IST)"
                      onChange={setEndTime}
                    />
                  </div>
                </div>

                <div className="booking-selected-slot tnum">
                  {bookingDate || '—'} · {startTime} → {endTime}
                </div>

                {conflict ? (
                  <div className="alert alert-error booking-conflict">
                    <span>{conflictMessage(conflict)}</span>
                  </div>
                ) : null}

                {dayBookings.length ? (
                  <div className="booking-existing">
                    <div className="slot-kicker">Already booked this day</div>
                    <div className="booking-existing-list">
                      {dayBookings.map((b) => (
                        <div key={b.id} className="booking-existing-item">
                          <span className="tnum">
                            {b.start_time}–{b.end_time}
                          </span>
                          <span>{b.title}</span>
                          <RequestStatusPill status={b.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting || Boolean(conflict)}
                  className={`btn ${
                    selectedRoom.requiresApproval ? 'btn-amber' : 'btn-primary'
                  }`}
                >
                  {submitting
                    ? 'Submitting…'
                    : selectedRoom.requiresApproval
                      ? 'Request Nebula (Admin Approval)'
                      : `Book ${selectedRoom.name}`}
                </button>
              </form>
              ) : (
                <div className="approval-wait">
                  <div className="approval-wait-icon" aria-hidden="true">⏳</div>
                  <h3>Booking is locked</h3>
                  <p>
                    {currentUser.approvalStatus === 'rejected'
                      ? 'Your account was not approved. Contact an administrator to review your access.'
                      : 'An admin needs to approve your account first. Once approved, you can come back here and set your time in / out.'}
                  </p>
                  {dayBookings.length ? (
                    <div className="booking-existing">
                      <div className="slot-kicker">Already booked this day</div>
                      <div className="booking-existing-list">
                        {dayBookings.map((b) => (
                          <div key={b.id} className="booking-existing-item">
                            <span className="tnum">
                              {b.start_time}–{b.end_time}
                            </span>
                            <span>{b.title}</span>
                            <RequestStatusPill status={b.status} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="panel gallery-hint">
            Select a room image above to set its check-in / check-out time.
          </section>
        )}
      </main>

      <footer className="footer" suppressHydrationWarning>
        © {new Date().getFullYear()}{' '}
        <a href="https://omegafinancial.co.in/" target="_blank" rel="noreferrer">
          {appName || 'Omega Financial'}
        </a>
        . All rights reserved.
      </footer>
    </>
  );
}
