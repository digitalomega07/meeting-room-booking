import type { Metadata } from 'next';
import { Inter, Raleway } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const raleway = Raleway({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Omega Financial · Meeting Rooms',
  description:
    'Minimal meeting room booking portal for Omega Financial (Pixel, Quantum, Nova, Nebula).',
  icons: {
    icon: [{ url: '/favicon.jpeg', type: 'image/jpeg' }],
    shortcut: ['/favicon.jpeg'],
    apple: ['/favicon.jpeg'],
  },
};

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var saved = localStorage.getItem('room_theme');
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const hasClerkKey = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  );

  return (
    <html
      lang="en"
      className={`${inter.variable} ${raleway.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {hasClerkKey ? (
          <ClerkProvider
            appearance={{
              variables: {
                colorPrimary: '#008913',
                colorForeground: '#141715',
                colorMutedForeground: '#4d4c4e',
                borderRadius: '10px',
                fontFamily: 'var(--font-sans), sans-serif',
              },
              elements: {
                card: {
                  boxShadow: '0 8px 30px rgba(15, 23, 42, 0.06)',
                  border: '1px solid #e5e7eb',
                },
                formButtonPrimary: {
                  backgroundColor: '#22a958',
                },
              },
            }}
          >
            {children}
          </ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
