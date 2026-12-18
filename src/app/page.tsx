import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { getDashboardPayload } from '@/lib/bookingService';
import { BrandMark } from '@/components/BrandMark';
import { DashboardClient } from '@/components/DashboardClient';
import { PendingApprovalScreen } from '@/components/PendingApprovalScreen';
import type { DashboardPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const missingVars: string[] = [];
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    missingVars.push('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY');
  }
  if (!process.env.CLERK_SECRET_KEY) {
    missingVars.push('CLERK_SECRET_KEY');
  }
  if (!process.env.DATABASE_URL) {
    missingVars.push('DATABASE_URL');
  }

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
              <div className="brand-sub">
                Next.js + TypeScript + Neon + Clerk
              </div>
            </div>
          </div>
          <div className="alert alert-error">
            <span>
              Environment variables are not configured yet. Create{' '}
              <code>.env.local</code> from <code>.env.example</code> and restart{' '}
              <code>npm run dev</code>.
            </span>
          </div>
          <div className="detail-list">
            {missingVars.map((key) => (
              <div key={key} className="detail-item">
                <span className="detail-key">Missing variable</span>
                <span className="detail-val">
                  <code>{key}</code>
                </span>
              </div>
            ))}
            <div className="detail-item">
              <span className="detail-key">Admin emails (2 admins)</span>
              <span className="detail-val">
                <code>ADMIN_EMAILS</code>
              </span>
            </div>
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

  let initialData: DashboardPayload | null = null;
  let initialError: string | null = null;

  try {
    initialData = await getDashboardPayload('today', userCtx);
  } catch (err) {
    initialError =
      err instanceof Error
        ? `Database connection error: ${err.message}`
        : 'Failed to connect to Neon database.';
  }

  return (
    <DashboardClient
      initialData={initialData}
      initialError={initialError}
      currentUser={userCtx}
    />
  );
}
