import { redirect } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';
import { SignIn } from '@clerk/nextjs';
import { BrandMark } from '@/components/BrandMark';

export const dynamic = 'force-dynamic';

export default async function SignInPage() {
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
            Sign in to book Pixel, Quantum, Nova, or Nebula
          </div>
        </div>
      </div>
      <SignIn />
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
