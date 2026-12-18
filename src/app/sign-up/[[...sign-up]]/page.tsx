import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { SignUp } from '@clerk/nextjs';
import { BrandMark } from '@/components/BrandMark';

export const dynamic = 'force-dynamic';

export default async function SignUpPage() {
  const { userId } = await auth();
  if (userId) {
    redirect('/');
  }

  return (
    <main className="auth-shell">
      <div className="auth-brand-card">
        <BrandMark size="auth" />
        <div>
          <h1 className="brand-title" style={{ fontSize: 18 }}>
            Meeting Rooms Portal
          </h1>
          <div className="brand-sub" style={{ justifyContent: 'center' }}>
            Create your account to request meeting room access
          </div>
        </div>
        <div className="auth-approval-note">
          New accounts require admin approval. Once you sign up, please wait for an
          admin to approve your account before booking rooms.
        </div>
      </div>
      <SignUp />
      <a
        href="https://omegafinancial.co.in/"
        target="_blank"
        rel="noreferrer"
        className="auth-site-link"
      >
        omegafinancial.co.in
      </a>
    </main>
  );
}
