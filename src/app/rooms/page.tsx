import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getDashboardPayload } from '@/lib/bookingService';
import { defaultSlotPair } from '@/lib/slots';
import type { DashboardPayload } from '@/lib/types';
import { BrandMark } from '@/components/BrandMark';
import { PendingApprovalScreen } from '@/components/PendingApprovalScreen';
import { RoomGallery } from '@/components/RoomGallery';

export const dynamic = 'force-dynamic';

export default async function RoomsPage() {
  if (
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
    !process.env.CLERK_SECRET_KEY
  ) {
    return (
      <main className="approve-shell">
        <section className="panel">
          <div className="brand" style={{ marginBottom: 16 }}>
            <BrandMark />
            <div>
              <h1 className="brand-title">Omega Financial · Setup Required</h1>
              <div className="brand-sub">Next.js + TypeScript + Neon + Clerk</div>
            </div>
          </div>
          <div className="alert alert-error">
            <span>
              Configure Clerk and Neon in <code>.env.local</code>, then restart{' '}
              <code>npm run dev</code>.
            </span>
          </div>
        </section>
      </main>
    );
  }

  const userCtx = await getAuthContext();
  if (!userCtx) {
    redirect('/sign-in');
  }

  if (!userCtx.isAdmin && userCtx.approvalStatus !== 'approved') {
    return <PendingApprovalScreen currentUser={userCtx} />;
  }

  let data: DashboardPayload | null = null;
  let error: string | null = null;
  try {
    data = await getDashboardPayload('today', userCtx);
  } catch (err) {
    error =
      err instanceof Error
        ? `Database connection error: ${err.message}`
        : 'Failed to connect to Neon database.';
  }

  if (!data) {
    return (
      <main className="approve-shell">
        <section className="panel">
          <div className="brand" style={{ marginBottom: 16 }}>
            <BrandMark />
            <div>
              <h1 className="brand-title">Omega Financial · Meeting Rooms</h1>
              <div className="brand-sub">Unable to load rooms</div>
            </div>
          </div>
          <div className="alert alert-error">
            <span>{error || 'Room data is unavailable right now.'}</span>
          </div>
          <a href="/" className="btn btn-ghost btn-sm">
            Back to dashboard
          </a>
        </section>
      </main>
    );
  }

  const [defaultStart, defaultEnd] = defaultSlotPair(data.today, data.now);

  return (
    <RoomGallery
      rooms={data.rooms}
      currentUser={userCtx}
      today={data.today}
      defaultStart={defaultStart}
      defaultEnd={defaultEnd}
      statuses={data.targetStatuses}
      bookings={data.bookings}
      appName={data.appName}
    />
  );
}
