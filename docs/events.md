# Zoujj Events

Event-wise profiles let Zoujj run matchmaking events such as the Gulshan Ravi event on 27 December 2026. Attendees register through an event link, land in that event's own directory, and can only see and contact people from the same event. The admin manages each event, reviews its applicants, and can move any attendee into the main directory later.

The database side lives in `supabase/migrations/055_events.sql`. Shared types and helpers live in `src/lib/events.ts`.

## Data model

### Table `public.zoujj_events`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid, primary key | default `gen_random_uuid()` |
| `slug` | text, not null, unique | lowercase URL key, for example `gulshan-ravi-27-dec` |
| `name` | text, not null | display name on the landing page and admin |
| `city` | text, not null | |
| `venue` | text, not null | |
| `event_date` | date, not null | |
| `time_label` | text, nullable | optional, for example `3:00 PM to 8:00 PM` |
| `description` | text, nullable | optional pitch shown on the landing page |
| `contact_limit` | int, not null, default 5 | outgoing requests allowed per attendee without package credits |
| `registration_open` | boolean, not null, default true | controls whether new signups can join this event |
| `created_by` | uuid, nullable | references `auth.users(id)` |
| `created_at` | timestamptz, not null, default now() | |
| `updated_at` | timestamptz, not null, default now() | |

Naming note: the spec called this table `events`, but `public.events` already exists since migration 001 as the activity and audit log table. The new table is therefore `public.zoujj_events`, and `profiles.event_id` references it. All member and admin access goes through the RPCs below, so the internal table name is not part of the RPC contract.

RLS is enabled and forced on `zoujj_events`. Only admins can select directly (`is_admin()` policy). Direct grants are revoked from `public`, `anon` and `authenticated`, with only `select` granted to `authenticated` (governed by RLS) and full access to `service_role`. Public landing pages read through `event_by_slug`.

### Column `profiles.event_id`

`profiles.event_id` is `uuid`, nullable, referencing `zoujj_events(id) on delete set null`, and is indexed as `profiles_event_id_idx`.

- Non-null `event_id`: the profile is an event member and only appears to other members of the same event.
- Null `event_id`: the profile is a main directory member, with unchanged behaviour.

The `guard_profile_privileged` trigger protects the column from untrusted member updates:

- A member with `event_id` already set cannot change it, and cannot clear it to move themselves to main.
- A profile with `event_id` null may set it only to an event whose `registration_open` is true (checked by helper `event_registration_open(p_event uuid)`).
- Service role requests, `zoujj.trusted = on` sessions and the `postgres` / `supabase_admin` roles bypass the guard, which is how the signup service helpers and the admin move RPC write the column.

## RPCs and rules

### Member facing

`event_by_slug(p_slug text)` returns the full event row for the public landing page. It lowercases and trims the input slug. It is executable by `anon`, `authenticated` and `service_role`, and is the only public read path into `zoujj_events`.

`directory_page(...)` keeps the existing signature and filters (city, age range, gender, marital status, education, profession, sect, overseas, keyset cursor, limit) and adds one event condition: `p.event_id is not distinct from v_me_event`, where `v_me_event` is the caller's own `profiles.event_id`. Both null means main members see main members. Event members see only profiles with the same event id, and never main members or members of other events. All existing visibility, moderation, blocking, completion, tier and admin-managed shortlist rules are unchanged.

`member_profile(p_id uuid)` keeps the existing output and adds `event_id uuid` and `is_admin_managed boolean`. It adds the same `event_id is not distinct from` caller check, so a profile from another event returns no row and is treated exactly like an invisible profile. The UI can use the returned `event_id` to label the profile as part of an event.

`send_contact_request(p_recipient uuid)` keeps all existing rules (completion, rate limit, opposite gender, tier match, admin-only big packages, compatibility questions answered, duplicate request check) and adds:

- Cross-event requests are refused. The recipient's `event_id` must match the sender's `event_id` (`is distinct from`), and an event member can never request a main member or a member of another event.
- If the recipient already offered a free share, the request is free and the event limit does not apply.
- If the sender has paid package credits (`contact_credits >= 1`), the existing package debit rules apply unchanged and the event limit is not consulted.
- Otherwise, if the sender is an event member (`event_id` is not null), the event's `contact_limit` applies. The sender's profile row is locked (`for update`) to serialize quota checks, and usage counts the sender's outgoing `contact_requests` whose status is not `admin_rejected` or `rejected`. If `contact_limit` is zero or less, or usage has reached the limit, the RPC raises `event contact limit reached` with hint `event_contact_limit`.
- A request sent through the event quota is stored with `charged_from = 'free'` and written to the audit log with `via = 'event_quota'`, including `event_id`, `event_used` and `event_limit`.
- A main member with no credits and no free share still gets the existing `no contact points` error.

If the sender is an event member with credits, credits are spent first. The event allowance only kicks in once their credits are exhausted. There is no separate "event credits" counter; usage is derived live from `contact_requests`.

### Admin RPCs

All admin RPCs call `assert_admin()` and are executable only by `authenticated` and `service_role`, with `public` and `anon` revoked.

`admin_events_list()` returns every event with all columns plus `applicant_count` (count of profiles with that `event_id`), ordered by `event_date desc, created_at desc`. It powers `/admin/events` and the detail page lookup.

`admin_event_upsert(p_id uuid default null, p_slug text, p_name text, p_city text, p_venue text, p_event_date date, p_time_label text, p_description text, p_contact_limit int default 5, p_registration_open boolean default true)` creates an event when `p_id` is null and updates it otherwise, returning the event uuid. It trims inputs, lowercases the slug, requires non-empty slug, name, city, venue and event date, and requires `contact_limit >= 1`. On update it sets `updated_at = now()` and raises `event not found` for an unknown id. Each create or update writes an audit row of type `admin.event_create` or `admin.event_update` with `event_id` and `slug`.

`admin_event_applicants(p_event uuid)` returns one row per profile with that `event_id`: `id`, `full_name`, `email` (profile email, falling back to the auth user email), `gender`, `city`, `area`, `status`, `is_complete`, `is_visible`, `package_tier`, `request_count` (outgoing requests not `admin_rejected` or `rejected`) and `created_at`, newest first.

`admin_event_move_to_main(p_user uuid)` turns an event member into a main member. It locks and reads the profile, raises `member not found` if missing, sets `zoujj.trusted = on` for the current transaction and sets `event_id = null, updated_at = now()`, then restores the setting and writes an audit row of type `admin.event_move_to_main` targeting the user, with `from_event_id` in the meta. Nothing else on the profile, photos, requests, credits or package changes. To move someone back into an event there is no admin RPC: `event_id` would have to be set while null through the event signup or registration path, and only while that event's registration is open.

## Routes and UI

`/events/[slug]` is the public landing page. It validates the slug, loads the event via `event_by_slug`, and shows the event name, formatted date, optional time label, venue, city, a pitch (the event description, or a default pitch built from the city), and the event-only visibility note. When registration is open it shows a "Register for this event" button linking to `/signup?event=<slug>`. When registration is closed it shows a closed notice instead. Unknown or invalid slugs render the not found page. The component is `src/app/events/[slug]/page.tsx`.

`/signup?event=<slug>` carries the event through account creation. The signup page validates the slug, looks up and displays the event name ("Registering for ..."), and after email/password signup or Google OAuth routes the user through `/registration/event?slug=...&next=...`. That route calls `applyEventToUser`, which resolves the slug server side with the service client and sets `profiles.event_id` only when the profile's `event_id` is currently null, so an existing membership is never overwritten. Unknown slugs are ignored and never block the redirect. `src/app/registration/event-param.ts`, `apply-event.ts` and `admin_event_upsert` style validation keep slugs to lowercase letters, numbers and single hyphens, up to 60 characters.

`/api/website-registration` accepts an optional `event_slug` in the payload. It validates and resolves the slug, stores it with the registration, and sets `event_id` on the profile when the registration is accepted into a profile.

`/admin/events` is the events manager. It lists every event with date, venue, city, registration status and applicant count, and includes a collapsible "Create event" form. The admin nav labels this item "Events".

`/admin/events/[id]` is the event detail page. It contains the edit form for all event fields (including the registration open toggle) and the applicants table with profile complete, directory visible, account status, request count, join date, and a "Move to main directory" button with a confirmation prompt.

`/admin/audit` is the old audit log page that previously lived at `/admin/events`. It lists audit rows with type filters and pagination, and its admin nav item is labelled "Audit log". Event create, update and move-to-main actions appear there under the `admin.` filter.

`/lounge/members` shows an event banner (event name, date, venue and city, plus the note that the member can only see and connect with fellow attendees) when the signed-in member has `event_id` set. The directory rows themselves are scoped by `directory_page`, so the page simply loads the member's event row for the banner. Main members see the unchanged directory.

The WordPress plugin `wordpress/wp-content/plugins/zoujj-profile-popup/zoujj-profile-popup.php` provides a `[zoujj_event_button slug="gulshan-ravi-27-dec" label="Register for the Gulshan Ravi event"]` shortcode that renders a button linking to the event landing page on the app domain, so popup and header CTAs can point at an event.

## Creating the Gulshan Ravi event from the admin

1. Sign in with an admin account and open `/admin/events`.
2. Expand "Create event".
3. Fill the form:
   - Event name: `Zoujj Matchmaking Event, Gulshan Ravi`
   - Slug: `gulshan-ravi-27-dec` (leaving it blank would generate a slug from the name, but the short explicit slug is what the share link should use)
   - Event date: `2026-12-27`
   - Time label: optional, for example `3:00 PM to 8:00 PM`
   - City: `Lahore`
   - Venue: the confirmed venue name
   - Contact limit: `5` (the default) or the agreed allowance
   - Registration open: checked
   - Description: optional short pitch for the landing page
4. Click "Create event". The event appears in the list with an applicant count of 0.
5. Open the event via "Manage" to confirm details or edit them later. Changes update the landing page, signup link and attendee directory.

If the slug is already taken the form returns a message asking for a different slug. The database enforces slug uniqueness.

## Generating the share link

There is no separate link generator button. The share link is built from the event slug, and the slug is shown in monospace on the admin events list and detail pages.

- Landing page share link: `https://app.zoujj.com/events/gulshan-ravi-27-dec`
- Direct signup link (same target the landing page button uses): `https://app.zoujj.com/signup?event=gulshan-ravi-27-dec`

The landing page path comes from `eventPath(slug)` in `src/lib/events.ts` and the signup path from `signupPathForEvent(slug)`. For local or preview runs use that deployment's base URL with the same paths. The landing page link is the recommended one to share because it shows the event date, venue and pitch before the attendee clicks "Register for this event". The WordPress shortcode renders the same landing page link. When submitting through the website registration API, send `event_slug` set to the slug so the registration is stored against the event.

## How moving a member to main works

Moving a member to main is only available to admins, from `/admin/events/[id]`.

1. Open `/admin/events`, click "Manage" on the event, and find the attendee in the Applicants table.
2. Click "Move to main directory" and confirm the prompt. The prompt states that the member leaves the event, appears in the main directory, and keeps their profile and requests.
3. The button posts to the `moveEventApplicantToMain` server action, which calls `admin_event_move_to_main(p_user)`.

In the database the RPC locks the profile, sets `zoujj.trusted = on`, sets `profiles.event_id = null` and `updated_at = now()`, turns the trusted flag off, and writes an `admin.event_move_to_main` audit row with the previous event id. From then on:

- `directory_page` compares `event_id is not distinct from NULL`, so the member is shown to and can see main members only.
- `member_profile` and `send_contact_request` follow the same null comparison, so the member no longer sees or can request event attendees, and event attendees no longer see or can request them.
- Their photos, profile data, package tier, credits, existing contact requests and shortlist status are untouched. Any remaining event quota is replaced by the normal main directory rules (package credits or free mutual share).
- The event's applicant count drops by one, and the member is removed from that event's applicant list.
- The admin can reverse it manually only through the event registration path while that event's registration is open, since members cannot change their own `event_id` once set.

## Related files

- `supabase/migrations/055_events.sql`: table, column, guard trigger, event-scoped and admin RPCs.
- `src/lib/events.ts`: `ZoujjEvent` and `EventApplicant` types, `EVENT_TABLE`, slug validation, `slugifyEventName`, `eventPath`, `signupPathForEvent`, `formatEventDate`, `isEventProfile`.
- `src/app/events/[slug]/`: public landing page, loading and not found states.
- `src/app/(auth)/signup/`: event parameter handling on the signup page and server actions.
- `src/app/registration/`: event param parser, event resolution and apply helpers, post-auth event route.
- `src/app/api/website-registration/route.ts`: optional `event_slug` on website registrations.
- `src/app/lounge/members/page.tsx`: event banner and event-scoped directory.
- `src/app/admin/events/`: events manager, detail page, forms and server actions.
- `src/app/admin/audit/page.tsx` and `src/app/admin/layout.tsx`: moved audit log and admin nav links.
- `wordpress/wp-content/plugins/zoujj-profile-popup/zoujj-profile-popup.php`: `zoujj_event_button` shortcode.
