import { Suspense } from 'react';
import { ApproveClient } from '@/components/ApproveClient';

export const dynamic = 'force-dynamic';

export default function ApprovePage() {
  return (
    <Suspense
      fallback={
        <main className="approve-shell">
          <section className="panel">
            <div className="panel-sub">Loading approval request…</div>
          </section>
        </main>
      }
    >
      <ApproveClient />
    </Suspense>
  );
}
