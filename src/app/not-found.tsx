import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="approve-shell">
      <section className="panel">
        <h1 className="panel-title" style={{ marginBottom: 8 }}>
          Page Not Found
        </h1>
        <p className="panel-sub" style={{ marginBottom: 16 }}>
          The page you requested does not exist.
        </p>
        <Link href="/" className="btn btn-primary">
          Back to Dashboard
        </Link>
      </section>
    </main>
  );
}
