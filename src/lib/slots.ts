import type { IstNowParts, PublicBooking, RoomId } from './types';

function hmFromMinutes(minutes: number): string {
  if (minutes === 24 * 60) return '00:00'; // midnight, end of the booking day
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function generateStartSlots(): string[] {
  const out: string[] = [];
  for (let minutes = 9 * 60; minutes <= 18 * 60; minutes += 30) {
    out.push(hmFromMinutes(minutes));
  }
  return out;
}

function generateEndSlots(): string[] {
  const out: string[] = [];
  for (let minutes = 9 * 60 + 30; minutes <= 24 * 60; minutes += 30) {
    out.push(hmFromMinutes(minutes));
  }
  return out;
}

export const START_SLOTS = generateStartSlots();
export const END_SLOTS = generateEndSlots();

export function toMinuteOfDay(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

/** 00:00 is midnight at the end of the booking day, i.e. 24:00 in comparisons. */
export function toEndMinuteOfDay(hm: string): number {
  const minutes = toMinuteOfDay(hm);
  return minutes === 0 ? 24 * 60 : minutes;
}

export function displaySlot(hm: string): string {
  return hm === '00:00' ? '00:00 (12 AM)' : hm;
}

/** End times that are valid for a chosen start time (up to 00:00 / 12 AM). */
export function availableEndSlots(startTime: string, slots: string[] = END_SLOTS): string[] {
  const start = toMinuteOfDay(startTime);
  return slots.filter((slot) => {
    const minutes = toEndMinuteOfDay(slot);
    return minutes > start && minutes <= 24 * 60;
  });
}

/** Keeps the end time valid whenever the user changes the start time. */
export function nextEndForStart(
  startTime: string,
  currentEnd: string,
  slots: string[] = END_SLOTS
): string {
  const options = availableEndSlots(startTime, slots);
  if (options.includes(currentEnd)) return currentEnd;

  const halfHourLater = hmFromMinutes(toMinuteOfDay(startTime) + 30);
  return options.includes(halfHourLater)
    ? halfHourLater
    : options[options.length - 1] || currentEnd;
}

/** Approved and pending bookings are the ones that hold a slot. */
export function isActiveBooking(booking: PublicBooking): boolean {
  return booking.status === 'approved' || booking.status === 'pending';
}

export function bookingOverlaps(
  booking: PublicBooking,
  startTime: string,
  endTime: string
): boolean {
  const start = toMinuteOfDay(startTime);
  const end = toEndMinuteOfDay(endTime);
  const bookedStart = toMinuteOfDay(booking.start_time);
  const bookedEnd = toEndMinuteOfDay(booking.end_time);
  return bookedStart < end && bookedEnd > start;
}

/** Finds the active booking that blocks the requested room/date/time. */
export function findBookingConflict(
  bookings: PublicBooking[],
  roomId: RoomId,
  bookingDate: string,
  startTime: string,
  endTime: string
): PublicBooking | null {
  return (
    bookings.find(
      (b) =>
        b.room_id === roomId &&
        b.booking_date === bookingDate &&
        isActiveBooking(b) &&
        bookingOverlaps(b, startTime, endTime)
    ) || null
  );
}

/** Same wording used by the server, so the booking time is always visible. */
export function conflictMessage(conflict: PublicBooking): string {
  return `Time conflict with existing booking "${conflict.title}" (${conflict.start_time}–${conflict.end_time}).`;
}

/** Finds the booking occupying a specific half-hour clock slot. */
export function slotIsBooked(
  slot: string,
  bookings: PublicBooking[]
): PublicBooking | null {
  const minutes = toMinuteOfDay(slot);
  return (
    bookings.find(
      (b) =>
        isActiveBooking(b) &&
        toMinuteOfDay(b.start_time) <= minutes &&
        toEndMinuteOfDay(b.end_time) > minutes
    ) || null
  );
}

export function defaultSlotPair(
  targetDate: string,
  istNow: IstNowParts
): [string, string] {
  if (targetDate !== istNow.isoDate) {
    return ['09:00', '09:30'];
  }
  let nextSlot = Math.ceil((istNow.minuteOfDay + 1) / 30) * 30;
  const minStart = 9 * 60;
  const maxStart = 18 * 60;
  if (nextSlot < minStart) nextSlot = minStart;
  if (nextSlot > maxStart) nextSlot = maxStart;
  const endSlot = Math.min(24 * 60, nextSlot + 30);
  return [hmFromMinutes(nextSlot), hmFromMinutes(endSlot)];
}
