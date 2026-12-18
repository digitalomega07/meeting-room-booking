# Omega Financial · Meeting Room Booking (JavaScript / Node.js + MySQL)

A modern, dual-theme (Light & Dark) meeting room booking web application designed for **Hostinger Web Apps** (GitHub auto-deploy or ZIP upload) with **MySQL** persistence and **Nodemailer** email approvals.

## Features
- **4 Rooms**:
  - **Pixel**, **Quantum**, **Nova**: Instant booking with real-time overlap protection.
  - **Nebula**: Approval-gated booking routed to `sameer.sheikh@omegafinancial.co.in` via email with **Approve** / **Reject** action buttons.
- **Modern Light & Dark UI + Theme Switcher**: Crisp design system with a header theme toggle persisted in `localStorage`, live IST clock, `Today` / `Tomorrow` / `Week` views, and automatic 30-second live refresh.
- **Interactive Timeline**: `09:00–19:00 IST` timeline with live current-time marker, solid confirmed blocks, and dashed amber pending Nebula blocks.
- **Safe Email Approvals**: Links open a 1-click confirmation screen (`/approve`) protected with one-time SHA-256 tokens and MySQL `FOR UPDATE` row locking against email link-scanners and race-condition double-bookings.

---

## Project Structure

```text
nebula-room-booking-node/
├── server.js               # Express server & API routes
├── package.json            # Dependencies (express, mysql2, nodemailer, dotenv)
├── schema.sql              # MySQL table schema (also auto-created on startup)
├── .env.example            # Environment variables template
├── src/
│   ├── config.js           # Room definitions, IST/slot settings, env loader
│   ├── db.js               # MySQL connection pool & auto-schema setup
│   ├── mailer.js           # Nodemailer HTML + text email templates
│   └── bookingService.js   # Validation, overlap locking, booking & approval workflow
└── public/
    ├── index.html          # Main dashboard shell
    ├── approve.html        # Approver confirmation page
    ├── style.css           # Modern Light & Dark theme design system
    ├── app.js              # Live AJAX dashboard, timeline, cancel modal, theme toggle
    └── approve.js          # Approval confirmation logic & theme toggle
```

---

## Deploying to Hostinger **Web App**

### 1. Create a MySQL Database in Hostinger hPanel
1. In **Hostinger hPanel** → **Databases → Management**, create a MySQL database and user.
2. Save the **Database Name**, **Username**, **Password**, and **MySQL Host** (check if Hostinger provides `localhost` or a specific MySQL hostname/IP if using Remote MySQL).
3. *(Optional)* Import `schema.sql` in **phpMyAdmin → SQL** — or let the Node.js server auto-create the `bookings` table on startup.

### 2. Deploy via Hostinger **Web Apps**
1. In Hostinger hPanel → **Websites → Web Apps → + Create site → Web App**.
2. Choose **Connect GitHub / GitLab** (push this folder to your repository) or **Upload a ZIP file** of `nebula-room-booking-node/` (excluding `node_modules` and `.env`).
3. Ensure Hostinger detects **Node.js** (`npm install` and `npm start` → `node server.js`).

### 3. Add Environment Variables in Hostinger Web App Settings
In your Web App's **Environment Variables** section, add:
- `APP_NAME` = `Omega Financial`
- `APP_BASE_URL` = `https://rooms.omegafinancial.co.in` *(your live domain, no trailing slash)*
- `DB_HOST` = *(your Hostinger MySQL host, e.g. `localhost` or the MySQL IP/host from hPanel)*
- `DB_PORT` = `3306`
- `DB_NAME` = *(your database name)*
- `DB_USER` = *(your database username)*
- `DB_PASS` = *(your database password)*
- `APPROVER_EMAIL` = `sameer.sheikh@omegafinancial.co.in`
- `APPROVER_PIN` = *(leave empty for 1-click confirmation, or set a PIN)*
- `SMTP_HOST` = `smtp.office365.com` *(or `smtp.gmail.com` / `smtp.hostinger.com`)*
- `SMTP_PORT` = `587` *(use `465` with `SMTP_SECURE=true` for SSL)*
- `SMTP_SECURE` = `false`
- `SMTP_USER` = `bookings@omegafinancial.co.in`
- `SMTP_PASS` = *(your SMTP password / App Password)*
- `SMTP_FROM_EMAIL` = `bookings@omegafinancial.co.in`
- `SMTP_FROM_NAME` = `Omega Financial Room Booking`

### 4. Verify Live
- Visit `https://<your-domain>/api/health` — it should return `{"ok":true,"db":"connected",...}`.
- Open `https://<your-domain>/` to test the Light/Dark theme switch, instant bookings for **Pixel / Quantum / Nova**, and **Nebula** approval emails to `sameer.sheikh@omegafinancial.co.in`.

---

## Running Locally
```bash
cp .env.example .env
# Fill in DB_* and SMTP_* in .env
npm install
npm start
```
Then open `http://localhost:3000`.
