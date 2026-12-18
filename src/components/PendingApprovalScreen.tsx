'use client';

import { useRouter } from 'next/navigation';
import { UserButton } from '@clerk/nextjs';
import type { AuthUserContext } from '@/lib/types';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

export function PendingApprovalScreen({
  currentUser,
}: {
  currentUser: AuthUserContext;
}) {
  const router = useRouter();
  const isRejected = currentUser.approvalStatus === 'rejected';

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <BrandMark />
            <div>
              <h1 className="brand-title">Omega Financial · Meeting Rooms</h1>
              <div className="brand-sub">Account Verification</div>
            </div>
          </div>
          <div className="topbar-controls">
            <ThemeToggle />
            <UserButton />
          </div>
        </div>
      </header>

      <main className="approve-shell">
        <section className="panel" style={{ textAlign: 'center', padding: '32px 26px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <span className={`pill ${isRejected ? 'pill-red' : 'pill-amber'}`}>
              <span className="pill-dot" />
              {isRejected ? 'Account Not Approved' : 'Pending Admin Approval'}
            </span>
          </div>

          <h2 className="panel-title" style={{ fontSize: 21, marginBottom: 10 }}>
            {isRejected
              ? 'Your account was not approved'
              : 'Waiting for admin approval'}
          </h2>

          <p className="panel-sub" style={{ fontSize: 14, lineHeight: 1.6, margin: '0 auto 18px', maxWidth: 440 }}>
            {isRejected
              ? `The account ${currentUser.email} was not approved to book meeting rooms. Please contact an Omega Financial administrator for help.`
              : `Your account (${currentUser.email}) has been created. Please wait for an Omega Financial admin to approve your account before you can book meeting rooms.`}
          </p>

          <div className="detail-list" style={{ textAlign: 'left', marginBottom: 20 }}>
            <div className="detail-item">
              <span className="detail-key">Name</span>
              <span className="detail-val">{currentUser.fullName}</span>
            </div>
            <div className="detail-item">
              <span className="detail-key">Email</span>
              <span className="detail-val">{currentUser.email}</span>
            </div>
            <div className="detail-item">
              <span className="detail-key">Status</span>
              <span className="detail-val" style={{ textTransform: 'capitalize' }}>
                {currentUser.approvalStatus}
              </span>
            </div>
          </div>

          {!isRejected ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => router.refresh()}
            >
              Check Approval Status
            </button>
          ) : null}
        </section>
      </main>
    </>
  );
}
