<p align="center">
  <img src="./public/omega-financial-logo-transparent.png" alt="Omega Financial" height="68" />
</p>

# Omega Financial · Meeting Room Booking System

A modern, dual-theme (Light & Dark) meeting room booking platform built with **Next.js 15 (App Router)**, **TypeScript**, **Neon PostgreSQL**, **Clerk Authentication**, and **Resend**.

---

## Architecture & User Flow

<p align="center">
  <img src="./docs/architecture-flow.jpg" alt="Omega Financial Meeting Room Booking System Architecture & Flow" width="100%" />
</p>

1. **Auth & Onboarding (Clerk + Neon `user_approvals`):**
   - Unauthenticated visitors to `/` or `/rooms` are redirected to `/sign-in` or `/sign-up`.
   - Configured admins (`ADMIN_EMAILS` or Clerk `publicMetadata.role === "admin"`) are auto-approved.
   - New standard accounts enter `user_approvals` as `pending`, see the **Waiting for admin approval** screen, and trigger Resend emails to both the user and admins until approved (`Approved User` email).
2. **Room Booking (Next.js App Router):**
   - Approved users pick a date (`OmegaDatePicker`) and 30-minute IST slot (`OmegaTimePicker`, `09:00–18:00` check-in, up to `00:00` check-out).
   - **Pixel**, **Quantum**, and **Nova** book immediately (`status = 'approved'`).
   - **Nebula** creates a `pending` request with a 64-character SHA-256 `action_token` for admin review.
3. **Database & Concurrency Locking (Neon PostgreSQL):**
   - Uses `@neondatabase/serverless` with `BEGIN` / `SELECT ... FOR UPDATE` / `COMMIT` transactions across `bookings` and `user_approvals` to prevent double-bookings.
4. **Approvals & Resend Notifications:**
   - Admins approve or reject Nebula bookings inline in the Admin Console or via `/approve` email links.
   - Resend sends mobile-responsive HTML emails with the embedded inline Omega logo for all statuses: `pending`, `approved`, `rejected`, and `cancelled`, as well as user registration and `Approved User` notifications.

---

## Meeting Rooms Showcase

| Pixel · Collaboration Suite (Instant) | Quantum · Strategy Room (Instant) |
| :---: | :---: |
| <img src="./public/rooms/pixel.jpeg" alt="Pixel Room" width="420" /> | <img src="./public/rooms/quantum.jpeg" alt="Quantum Room" width="420" /> |
| **Nova · Focus & Sync (Instant)** | **Nebula · Executive Room (Admin Approval)** |
| <img src="./public/rooms/nova.jpeg" alt="Nova Room" width="420" /> | <img src="./public/rooms/nebula.jpeg" alt="Nebula Room" width="420" /> |

---

## Tech Stack

- **Frontend & API:** Next.js `15.5` (App Router, Turbopack dev), React `19`, TypeScript
- **Database:** Neon PostgreSQL (`@neondatabase/serverless`)
- **Auth & RBAC:** Clerk (`@clerk/nextjs` Core 3)
- **Email:** Resend (`resend`) with inline CID brand logo & mobile-responsive HTML
- **Design System:** Custom Light/Dark CSS matching [omegafinancial.co.in](https://omegafinancial.co.in/) (`#008913`, `#22a958`, `Raleway` + `Inter`)

---

## Project Structure

```text
├── docs/
│   └── architecture-flow.jpg              # End-to-end system & user flow diagram
├── public/
│   ├── favicon.jpeg                       # Site favicon
│   ├── omega-financial-logo-transparent.png
│   └── rooms/                             # Room photographs (pixel, quantum, nova, nebula .jpeg)
├── schema.sql                             # Neon PostgreSQL schema (auto-created on startup)
├── next.config.ts                         # Next.js config (serverExternalPackages)
├── tsconfig.json                          # TypeScript strict config
├── .env.example                           # Environment variable template
└── src/
    ├── middleware.ts                      # Clerk route protection & redirects
    ├── lib/
    │   ├── types.ts                       # Shared TypeScript interfaces
    │   ├── config.ts                      # Room definitions (Pixel, Quantum, Nova, Nebula)
    │   ├── slots.ts                       # 30-min IST slot generation & end-time helpers
    │   ├── db.ts                          # Neon Postgres pool & versioned ensureSchema()
    │   ├── auth.ts                        # Clerk user & admin role resolver
    │   ├── userApprovalService.ts         # Account pending/approved/rejected workflow
    │   ├── mailer.ts                      # Mobile-ready Resend emails for all statuses & approvals
    │   ├── bookingService.ts              # Validation, FOR UPDATE locking, bookings & decisions
    │   └── requestUrl.ts                  # Request origin helper
    ├── components/
    │   ├── BrandMark.tsx                  # Transparent Omega Financial header/auth logo
    │   ├── ThemeToggle.tsx                # Light/Dark switcher persisted in localStorage
    │   ├── DateTimePickers.tsx            # Custom OmegaDatePicker & OmegaTimePicker popovers
    │   ├── StatusPills.tsx                # Room & booking status badges
    │   ├── RoomCard.tsx                   # Dashboard room card & booking form
    │   ├── RoomGallery.tsx                # Visual 4-room gallery (/rooms)
    │   ├── DashboardClient.tsx            # Dashboard, timeline, Admin Consoles & CSV export
    │   ├── PendingApprovalScreen.tsx      # Waiting screen for unapproved new accounts
    │   └── ApproveClient.tsx              # Email-link Nebula approval screen
    └── app/
        ├── globals.css                    # Light & Dark Omega design system
        ├── layout.tsx                     # ClerkProvider, Google Fonts, favicon, theme init
        ├── page.tsx                       # Authenticated dashboard entry
        ├── rooms/page.tsx                 # Visual room gallery entry
        ├── approve/page.tsx               # Token approval confirmation page
        ├── sign-in/[[...sign-in]]/page.tsx
        ├── sign-up/[[...sign-up]]/page.tsx
        └── api/
            ├── health/route.ts            # Neon DB health check & schema init
            ├── dashboard/route.ts         # Live dashboard payload
            ├── bookings/route.ts          # Create booking (instant or pending)
            ├── bookings/[id]/cancel/route.ts
            ├── admin/approvals/route.ts   # Admin-only Nebula approve/reject
            ├── admin/users/route.ts       # Admin-only user account approve/reject
            ├── admin/test-email/route.ts  # Admin-only Resend mobile test sender
            ├── approval/route.ts          # Admin-only token approve/reject
            └── export/route.ts            # Bookings CSV download
```

---

## API Reference

| Endpoint | Method | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | Verifies Neon connection & ensures schema |
| `/api/dashboard?view=` | `GET` | Authenticated | Returns rooms, KPIs, bookings (`today`/`tomorrow`/`week`), approvals |
| `/api/bookings` | `POST` | Approved User | Books Pixel/Quantum/Nova (`approved`) or Nebula (`pending`) |
| `/api/bookings/[id]/cancel` | `POST` | Owner / Admin | Cancels an active or pending booking & sends Resend emails |
| `/api/admin/approvals` | `POST` | Admin (`403`) | Inline approve/reject for pending Nebula bookings |
| `/api/admin/users` | `POST` | Admin (`403`) | Approve/reject new user accounts & send `Approved User` email |
| `/api/admin/test-email` | `POST` | Admin (`403`) | Sends a sample status email via Resend for mobile testing |
| `/api/approval` | `GET`, `POST` | Admin (`403`) | Token-verified lookup & decision for `/approve` links |
| `/api/export` | `GET` | Authenticated | Downloads all bookings as `bookings_YYYY-MM-DD.csv` |

---

## Local Setup & Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env.local` from [.env.example](./.env.example):**
   - `DATABASE_URL` — Neon PostgreSQL connection string (`?sslmode=require`)
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` & `CLERK_SECRET_KEY` — Clerk API keys
   - `ADMIN_EMAILS` — Comma-separated admin email addresses (e.g. `sameer.sheikh@omegafinancial.co.in,atkola12345@gmail.com,digital@omegafinancial.co.in`)
   - `RESEND_API_KEY` & `RESEND_FROM_EMAIL` — Resend API key and verified sender address
3. **Run locally:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
4. **Typecheck & production build:**
   ```bash
   npm run typecheck
   npm run build
   npm start
   ```

---

## Self-Hosting on Hostinger VPS

To migrate away from Clerk, Neon, and Resend to a self-hosted Hostinger VPS setup, see [docs/HOSTINGER_VPS_MIGRATION.md](./docs/HOSTINGER_VPS_MIGRATION.md).
