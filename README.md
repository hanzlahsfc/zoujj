# Zoujj

Member portal and companion WordPress plugins for Zoujj, a matrimonial matchmaking service. The public marketing site is [zoujj.com](https://zoujj.com); the member app is [app.zoujj.com](https://app.zoujj.com).

## Screenshots

Public pages only. No member profiles, payment details, or account data are shown.

![Zoujj marketing homepage](docs/screenshots/marketing-home.png)

![Member app sign-in](docs/screenshots/app-login.png)

![Member app sign-up](docs/screenshots/app-signup.png)

![Public packages page](docs/screenshots/app-packages.png)

## Features

- **Privacy controls** — members can hide a profile from the directory, choose photo visibility (including blurred or hidden until a request is accepted), and block other members. Names are masked until a contact request is accepted. Mobile numbers stay hidden until both sides agree to share WhatsApp.
- **Account security** — Google sign-in, email/password sign-in, optional email one-time sign-in, and TOTP authenticator MFA with recovery codes.
- **Profile review** — admins moderate photos, review auto-filled profiles before they appear in the directory, and can lock admin-managed profiles. Paid packages can include in-person field verification as a service.
- **Member matching** — step-by-step profile form with draft save, partner preferences, a filtered private directory, contact requests, compatibility Q&A, and shortlists for managed clients.
- **Packages and payments** — DIY and managed packages, receipt upload, and admin payment review. Account numbers and QR images are loaded from environment variables, not stored in this repository.
- **Admin tools** — member management, WhatsApp text intake, website popup leads, events, referrals, audit log, and Excel/CSV reports.
- **Events** — public event landing pages with registration scoped to that event's directory.
- **WordPress companion** — profile popup and WhatsApp chat popup used on the marketing site (`wordpress/` and `wp-content-mu-zoujj-whatsapp-popup.php`).
- **English and Urdu** — bilingual form labels and RTL text where the product uses them.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS 4
- Supabase: Postgres, Auth, Storage, Row Level Security, and SQL RPC functions
- Server Actions and a small set of API routes
- WordPress plugins for the marketing site
- Offline database tests with PGlite (`npm run test:db`)

## Architecture

```
zoujj.com (WordPress)
  profile popup  -->  POST /api/website-registration  -->  Next.js app
  WhatsApp popup

app.zoujj.com (Next.js)
  /login, /signup, /mfa     Auth
  /packages, /legal         Public pages
  /events/[slug]            Event landing and registration
  /lounge/*                 Member area (profile, directory, requests, Q&A, packages, referrals, security)
  /admin/*                  Staff dashboard

Supabase
  Auth sessions
  Postgres + RLS + RPC
  Private storage for photos and payment receipts
```

The browser talks to Supabase with the public anon key. Privileged admin and registration work uses the service role key on the server only. Member-facing profile reads go through narrow database functions so private fields are not exposed by default.

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example env file and fill in values from your own Supabase project:

   ```bash
   cp .env.example .env.local
   ```

   Required to run the app:

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only)

   Optional, depending on what you are testing:

   - `SUPABASE_INTERNAL_URL`
   - `WEBSITE_REGISTRATION_SECRET`
   - `NEXT_PUBLIC_META_PIXEL_ID`
   - `NEXT_PUBLIC_PAYMENT_EASYPAISA_NUMBER`
   - `NEXT_PUBLIC_PAYMENT_EASYPAISA_TITLE`
   - `NEXT_PUBLIC_PAYMENT_EASYPAISA_QR_URL`

3. Apply the SQL files in `supabase/migrations/` to that Supabase project, in filename order. The repo includes `supabase/config.toml` for the Supabase CLI.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000). Unauthenticated visitors are sent to `/login`. Public pages include `/packages`, `/legal`, and `/events/[slug]`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm run test:db` | Apply migrations in PGlite and run the SQL smoke tests |

## Project structure

```
src/app/                 App Router pages and API routes
src/app/lounge/          Member area
src/app/admin/           Admin dashboard
src/components/          Shared UI, profile cards, PDF export
src/lib/                 Supabase clients, payments, matching, photos
supabase/migrations/     Schema, RPC functions, and RLS policies
supabase/tests/          Offline PGlite tests
wordpress/               Marketing-site profile popup plugin
docs/                    Event notes, directory filter notes, screenshots
public/                  Static brand assets
```

## Security notes

- Row Level Security is enabled on member data. Public profile fields are returned through `SECURITY DEFINER` functions.
- The service role key and payment details belong in environment variables. Do not commit `.env.local` or live payment values.
- Profile photos and payment receipts are stored in private buckets and served with signed URLs.
- This repository is the application source. Live member records stay in the hosted database, not in git.
