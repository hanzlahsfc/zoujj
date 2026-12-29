# Zoujj — Matchmaking Platform

A privacy-first matchmaking platform for serious marriage profiles: member onboarding, profile management, matchmaking compatibility Q&A, contact requests, packages and payments, referrals, events, and an admin dashboard.

Built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS 4**, and **Supabase** (Postgres, Auth, Storage, Row Level Security).

## Features

- **Member accounts** — email/password auth, TOTP authenticator MFA, profile completeness gating
- **Profile wizard** — step-wise profile form with draft auto-save, partner preferences, privacy controls, photo visibility options
- **Directory & profiles** — filtered member directory, privacy-masked names until a connection is accepted
- **Matchmaking flow** — contact requests, compatibility Q&A, mutually approved WhatsApp sharing, blocks, shortlists
- **Packages & payments** — member packages, advance/remaining pricing, payment receipt upload and admin review; payment details and QR are configured via environment variables
- **Admin dashboard** — create and manage full profiles, publish profiles from WhatsApp text templates, moderation, payments, reports (Excel/CSV), events, staff attribution and audit logs
- **Events** — event landing pages with entry-fee payment instructions and registration
- **Referrals** — invite links, referral codes, shareable QR cards and tracking
- **Profile PDF** — print-ready Classic and Maroon Gold Card templates
- **Arabic-script support** — bilingual English / Urdu form labels and RTL text
- **WordPress companion** — website profile popup and WhatsApp chat popup plugin under `wordpress/`

## Tech Stack

- Next.js 16, React 19, TypeScript
- Tailwind CSS 4
- Supabase (Postgres + RLS, Auth, Storage, RPC functions)
- Server Actions
- Vercel deployment
- SQL migrations in `supabase/migrations/` and offline database tests in `supabase/tests/`

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` (see `.env.example`):

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>   # server-only, never expose to the browser
   WEBSITE_REGISTRATION_SECRET=<random-secret>     # optional, for website popup submissions
   NEXT_PUBLIC_META_PIXEL_ID=<pixel-id>            # optional

   # Payment details shown on package/event payment screens
   NEXT_PUBLIC_PAYMENT_EASYPAISA_NUMBER=
   NEXT_PUBLIC_PAYMENT_EASYPAISA_TITLE=
   NEXT_PUBLIC_PAYMENT_EASYPAISA_QR_URL=
   ```

3. Link a Supabase project and apply migrations (the remote project uses the Supabase CLI):

   ```bash
   supabase link --project-ref <project-ref>
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

Open `http://localhost:3000`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm run test:db` | Run offline PGlite migration + RLS smoke tests |

## Project Structure

```
src/
  app/                 App Router pages (auth, lounge, admin, events, API routes)
  components/          Shared UI, profile card, PDF template, partner preference fields
  lib/                 Supabase clients, payments, options, matching/preferences helpers
  app/lounge/          Member area: profile wizard, directory, packages, referrals, security
  app/admin/           Admin dashboard: members, payments, reports, events, website leads
  app/events/[slug]/   Public event landing and registration
supabase/
  migrations/          Ordered SQL schema, RPC functions and RLS policies
  tests/               Offline PGlite test suite
  config.toml          Local Supabase configuration
wordpress/             WordPress popup plugin used on the marketing site
docs/                  Technical notes for events and directory filters
public/                Static assets (fonts, brand imagery)
```

## Security Notes

- Row Level Security is enforced across member data; public profile fields are exposed through narrow `SECURITY DEFINER` RPC functions.
- Service-role keys and payment details are provided through server/deployment environment variables, never committed.
- Member names are masked as initials until a contact request is accepted.
- Payment receipts and member photos are stored in private Supabase Storage buckets with signed URL access.
