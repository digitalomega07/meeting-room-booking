'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import type { PublicBooking } from '@/lib/types';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

interface ApprovalApiResponse {
  ok: boolean;
  appName?: string;
  currentAdminEmail?: string;
  booking?: PublicBooking | null;
  error?: string | null;
  conflict?: string | null;
}

function BookingDetails({ booking }: { booking: PublicBooking }) {
  return (
    <div className="detail-list">
      <div className="detail-item">
        <span className="detail-key">Room</span>
        <span className="detail-val">{booking.room_name}</span>
      </div>
      <div className="detail-item">
        <span className="detail-key">Meeting Title</span>
        <span className="detail-val">{booking.title}</span>
      </div>
      <div className="detail-item">
        <span className="detail-key">Requested By</span>
        <span className="detail-val">{booking.booked_by}</span>
      </div>
      <div className="detail-item">
        <span className="detail-key">Requester Email</span>
        <span className="detail-val">{booking.requester_email}</span>
      </div>
      <div className="detail-item">
        <span className="detail-key">Date</span>
        <span className="detail-val tnum">{booking.booking_date}</span>
      </div>
      <div className="detail-item">
        <span className="detail-key">Time</span>
        <span className="detail-val tnum">
          {booking.start_time} – {booking.end_time} IST
        </span>
      </div>
      <div className="detail-item">
        <span className="detail-key">Status</span>
        <span className="detail-val">{booking.status}</span>
      </div>
    </div>
  );
}

export function ApproveClient() {
  const params = useSearchParams();
  const id = params.get('id') || '';
  const token = params.get('token') || '';
  const intendedAction = params.get('action') === 'reject' ? 'reject' : 'approve';

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ApprovalApiResponse | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{
    message: string;
    booking: PublicBooking | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const resp = await fetch(
          `/api/approval?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`,
          { cache: 'no-store' }
        );
        const json = (await resp.json()) as ApprovalApiResponse;
        if (active) setData(json);
      } catch {
        if (active) {
          setData({ ok: false, error: 'Failed to load approval details from server.' });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, token]);

  async function handleDecision(decision: 'approve' | 'reject') {
    setSubmitting(true);
    setDecisionError(null);
    try {
      const resp = await fetch('/api/approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: Number(id), token, decision, note }),
      });
      const res = (await resp.json()) as {
        ok: boolean;
        message?: string;
        booking?: PublicBooking | null;
      };
      if (res.ok) {
        setCompleted({
          message: res.message || 'Decision saved.',
          booking: res.booking || null,
        });
      } else {
        setDecisionError(res.message || 'Could not process decision.');
      }
    } catch {
      setDecisionError('Network error while saving decision.');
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
              <h1 className="brand-title">
                {data?.appName || 'Omega Financial'} · Nebula Approval
              </h1>
              <div className="brand-sub">Executive Room Authorization</div>
            </div>
          </div>
          <div className="topbar-controls">
            <Link href="/" className="btn btn-ghost btn-sm">
              Back to Dashboard
            </Link>
            <ThemeToggle />
            <UserButton />
          </div>
        </div>
      </header>

      <main className="approve-shell">
        <section className="panel">
          {loading ? (
            <div className="panel-sub">Loading approval request…</div>
          ) : completed ? (
            <>
              <div className="alert alert-success">
                <span>{completed.message}</span>
              </div>
              {completed.booking ? (
                <BookingDetails booking={completed.booking} />
              ) : null}
              <Link href="/" className="btn btn-primary">
                View Updated Dashboard
              </Link>
            </>
          ) : data?.error || !data?.booking ? (
            <>
              <div className="alert alert-error">
                <span>{data?.error || 'Unable to load booking request.'}</span>
              </div>
              {data?.booking ? <BookingDetails booking={data.booking} /> : null}
              <Link href="/" className="btn btn-primary">
                Open Room Dashboard
              </Link>
            </>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <h2 className="panel-title" style={{ fontSize: 20 }}>
                  Nebula Booking Request
                </h2>
                <span className="approval-badge">
                  Admin: {data.currentAdminEmail}
                </span>
              </div>

              <BookingDetails booking={data.booking} />

              {data.conflict ? (
                <div className="alert alert-error">
                  <span>{data.conflict}</span>
                </div>
              ) : null}

              {decisionError ? (
                <div className="alert alert-error">
                  <span>{decisionError}</span>
                </div>
              ) : null}

              <div style={{ display: 'grid', gap: 14 }}>
                <div className="field">
                  <label htmlFor="decisionNote">Note for Requester (optional)</label>
                  <input
                    id="decisionNote"
                    type="text"
                    maxLength={255}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g., Approved — please wrap up by 16:00"
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {intendedAction === 'approve' ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={submitting || Boolean(data.conflict)}
                        onClick={() => void handleDecision('approve')}
                      >
                        Confirm Approval
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={submitting}
                        onClick={() => void handleDecision('reject')}
                      >
                        Reject Instead
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={submitting}
                        onClick={() => void handleDecision('reject')}
                      >
                        Confirm Rejection
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={submitting || Boolean(data.conflict)}
                        onClick={() => void handleDecision('approve')}
                      >
                        Approve Instead
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </>
  );
}
