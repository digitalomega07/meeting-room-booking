'use client';

import { useEffect, useRef, useState } from 'react';
import type { BookingStatus } from '@/lib/types';

function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    };
  }
  return { year: y, month: m, day: d };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDaysIso(iso: string, delta: number): string {
  const { year, month, day } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  return dt.toISOString().slice(0, 10);
}

function formatTriggerDate(iso: string): string {
  if (!iso) return 'Select date';
  const { year, month, day } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function formatMonthYear(year: number, month: number): string {
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

interface OmegaDatePickerProps {
  value: string;
  minDate: string;
  onChange: (nextIso: string) => void;
}

export function OmegaDatePicker({ value, minDate, onChange }: OmegaDatePickerProps) {
  const [open, setOpen] = useState(false);
  const initial = parseIsoDate(value || minDate);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parsed = parseIsoDate(value || minDate);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }, [value, minDate]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(ev: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(ev: KeyboardEvent) {
      if (ev.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const minParsed = parseIsoDate(minDate);
  const canPrevMonth =
    viewYear > minParsed.year ||
    (viewYear === minParsed.year && viewMonth > minParsed.month);

  function goPrevMonth() {
    if (!canPrevMonth) return;
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  const cells: Array<{ iso: string; day: number } | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ iso: toIsoDate(viewYear, viewMonth, d), day: d });
  }

  const tomorrowIso = addDaysIso(minDate, 1);

  return (
    <div className="picker-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`picker-trigger tnum ${open ? 'open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <span className="picker-value">{formatTriggerDate(value)}</span>
        <svg
          className="picker-icon"
          viewBox="0 0 24 24"
          width="15"
          height="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="18" rx="3" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>

      {open ? (
        <div className="picker-popover date-popover" role="dialog" aria-label="Choose date">
          <div className="cal-head">
            <button
              type="button"
              className="cal-nav-btn"
              onClick={goPrevMonth}
              disabled={!canPrevMonth}
              aria-label="Previous month"
            >
              ‹
            </button>
            <span className="cal-month">{formatMonthYear(viewYear, viewMonth)}</span>
            <button
              type="button"
              className="cal-nav-btn"
              onClick={goNextMonth}
              aria-label="Next month"
            >
              ›
            </button>
          </div>

          <div className="cal-weekdays">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="cal-grid tnum">
            {cells.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} />;
              const disabled = cell.iso < minDate;
              const isSelected = cell.iso === value;
              const isToday = cell.iso === minDate;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  className={`cal-day ${isSelected ? 'selected' : ''} ${
                    isToday ? 'today' : ''
                  }`}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="cal-footer">
            <button
              type="button"
              className={`picker-chip ${value === minDate ? 'active' : ''}`}
              onClick={() => {
                onChange(minDate);
                setOpen(false);
              }}
            >
              Today
            </button>
            <button
              type="button"
              className={`picker-chip ${value === tomorrowIso ? 'active' : ''}`}
              onClick={() => {
                onChange(tomorrowIso);
                setOpen(false);
              }}
            >
              Tomorrow
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface OmegaTimePickerProps {
  value: string;
  options: string[];
  formatLabel?: (slot: string) => string;
  /** slot -> "Booking title (start–end)" for times already taken. */
  bookedSlots?: Record<string, string>;
  align?: 'left' | 'right';
  label?: string;
  onChange: (slot: string) => void;
}

export function OmegaTimePicker({
  value,
  options,
  formatLabel,
  bookedSlots,
  align = 'left',
  label = 'Select Time (IST)',
  onChange,
}: OmegaTimePickerProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(ev: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(ev: KeyboardEvent) {
      if (ev.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const currentLabel = formatLabel ? formatLabel(value) : value;

  return (
    <div className="picker-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`picker-trigger tnum ${open ? 'open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="picker-value">{currentLabel}</span>
        <svg
          className="picker-icon"
          viewBox="0 0 24 24"
          width="15"
          height="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open ? (
        <div
          className={`picker-popover time-popover ${
            align === 'right' ? 'align-right' : ''
          }`}
          role="listbox"
          aria-label={label}
        >
          <div className="time-popover-head">{label}</div>
          <div className="time-grid tnum">
            {options.map((slot) => {
              const selected = slot === value;
              const text = formatLabel ? formatLabel(slot) : slot;
              const bookedBy = bookedSlots?.[slot] || null;
              return (
                <button
                  key={slot}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={Boolean(bookedBy) && !selected}
                  title={bookedBy ? `Booked: ${bookedBy}` : undefined}
                  className={`time-slot-pill ${selected ? 'selected' : ''} ${
                    bookedBy ? 'booked' : ''
                  }`}
                  onClick={() => {
                    if (bookedBy) return;
                    onChange(slot);
                    setOpen(false);
                  }}
                >
                  {text}
                  {bookedBy ? <small>Booked</small> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const BOOKING_STATUS_OPTIONS: Array<{
  value: BookingStatus;
  label: string;
  dotColor: string;
}> = [
  { value: 'pending', label: 'Pending', dotColor: '#d97706' },
  { value: 'approved', label: 'Approved', dotColor: '#22a958' },
  { value: 'rejected', label: 'Rejected', dotColor: '#dc2626' },
  { value: 'cancelled', label: 'Cancelled', dotColor: '#64748b' },
];

interface OmegaStatusPickerProps {
  value: BookingStatus;
  onChange: (nextStatus: BookingStatus) => void;
}

export function OmegaStatusPicker({ value, onChange }: OmegaStatusPickerProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(ev: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(ev: KeyboardEvent) {
      if (ev.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const current =
    BOOKING_STATUS_OPTIONS.find((opt) => opt.value === value) ||
    BOOKING_STATUS_OPTIONS[1];

  return (
    <div className="picker-wrap status-picker-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`picker-trigger status-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Test email booking status"
      >
        <span className="status-option-label">
          <span
            className="status-dot"
            style={{ backgroundColor: current.dotColor }}
            aria-hidden="true"
          />
          <span>{current.label}</span>
        </span>
        <svg
          className="picker-icon"
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open ? (
        <div
          className="picker-popover status-popover"
          role="listbox"
          aria-label="Select booking status"
        >
          <div className="time-popover-head">Email Status</div>
          <div className="status-options-list">
            {BOOKING_STATUS_OPTIONS.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`status-option-btn ${selected ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className="status-option-label">
                    <span
                      className="status-dot"
                      style={{ backgroundColor: opt.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </span>
                  {selected ? (
                    <span className="status-check" aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
