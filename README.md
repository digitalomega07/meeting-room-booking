# Omega Financial · Meeting Room Booking (Next.js + TypeScript + Neon + Clerk)

A modern dual-theme (Light & Dark) meeting room booking application built with **Next.js (App Router)**, **TypeScript**, **Neon PostgreSQL**, and **Clerk Authentication**.

## Features
- **4 Rooms**:
  - **Pixel**, **Quantum**, **Nova**: Instant booking with real-time overlap protection.
  - **Nebula**: Approval-gated booking requiring review by one of the **2 Admins**.
- **Role-Based Access via Clerk**:
  - **2 Admins**: Can book rooms, cancel any booking, and **Approve / Reject** Nebula requests directly inside the dashboard (or via email link `/approve`).
  - **Standard Users**: Can view live room schedules, book rooms (instant for Pixel/Quantum/Nova, approval-pending for Nebula), and cancel their own bookings.
- **Neon PostgreSQL Persistence**:
  - Uses `@neondatabase/serverless` with `SELECT ... FOR UPDATE` row locking to prevent double-bookings and auto-creates the `bookings` table on startup.
- **Interactive Dashboard**:
  - Live IST (`Asia/Kolkata`) clock, `Today` / `Tomorrow` / `Week` views, `09:00–00:00 IST` timeline, Light/Dark theme switcher, CSV export, and 30-second auto-refresh.

---

## Project Structure

```text
├── schema.sql                             # Neon PostgreSQL schema (also auto-created)
├── next.config.ts                         # Next.js config (serverExternalPackages)
├── tsconfig.json                          # TypeScript config
├── .env.example                           # Environment variable template
└── src/
    ├── middleware.ts                      # Clerk auth route protection
    ├── lib/
    │   ├── types.ts                       # Shared TypeScript interfaces
    │   ├── config.ts                      # Room definitions (Pixel, Quantum, Nova, Nebula)
    │   ├── db.ts                          # Neon Postgres pool & schema setup
    │   ├── auth.ts                        # Clerk user & 2-admin role resolver
    │   ├── mailer.ts                      # Resend status emails (pending, approved, rejected, cancelled)
    │   ├── bookingService.ts              # Validation, overlap locking, booking & approvals
    │   └── requestUrl.ts                  # Request origin helper
    ├── components/
    │   ├── ThemeToggle.tsx                # Light/Dark switcher
    │   ├── StatusPills.tsx                # Status badges
    │   ├── RoomCard.tsx                   # Room status + booking form
    │   ├── DashboardClient.tsx            # Interactive dashboard & Admin Approval Console
    │   └── ApproveClient.tsx              # Email-link approval screen
    └── app/
        ├── globals.css                    # Light & Dark design system
        ├── layout.tsx                     # ClerkProvider + theme init
        ├── page.tsx                       # Authenticated dashboard entry
        ├── approve/page.tsx               # Token approval confirmation page
        ├── sign-in/[[...sign-in]]/page.tsx
        ├── sign-up/[[...sign-up]]/page.tsx
        └── api/
            ├── health/route.ts            # Neon DB health check
            ├── dashboard/route.ts         # Dashboard JSON payload
            ├── bookings/route.ts          # Create booking
            ├── bookings/[id]/cancel/route.ts
            ├── admin/approvals/route.ts   # Admin-only inline approve/reject
            ├── approval/route.ts          # Admin-only token approve/reject
            └── export/route.ts            # CSV export
```

---

## Local Setup

1. **Copy environment variables**:
   ```bash
   cp .env.example .env.local
   ```
2. **Configure Neon**:
   - Create a project in [Neon](https://neon.tech) and paste the connection string into `DATABASE_URL` in `.env.local`.
   - *(Optional)* Run `schema.sql` in Neon SQL Editor, or let `ensureSchema()` create the `bookings` table automatically on first request.
3. **Configure Clerk**:
   - Create an application in [Clerk](https://clerk.com) and set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in `.env.local`.
4. **Configure the 2 Admins**:
   - Set `ADMIN_EMAILS=admin1@example.com,admin2@example.com` in `.env.local` **or** set `{ "role": "admin" }` in those 2 users' `publicMetadata` in the Clerk Dashboard.
5. **Install & Run**:
   ```bash
   npm install
   npm run dev
   ```
   Open `http://localhost:3000`.
