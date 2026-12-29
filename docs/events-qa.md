# Zoujj Events — QA report

Review only. No code, migration or config files were changed by QA.

**Snapshot reviewed:** 15 Dec 2026, ~17:23 PKT, working tree with the event work uncommitted.
`supabase/migrations/055_events.sql` was edited during the review (at 17:17:32 a
`zoujj_events: member read` policy was added at lines 58–63). Everything below reflects
that post-edit file. `tests/events/verify-events.sql` appeared at 17:22:51; it was not
executed (needs a live Supabase/Postgres) and is not assessed for coverage here.

Spec reference: `C:\Users\Hanzlah\Desktop\zoujj-events-spec.md`.

---

## 1. What each piece does and whether it matches the spec

### 1.1 Database — `supabase/migrations/055_events.sql`

| Spec item | Implementation | Verdict |
|---|---|---|
| `events` table + columns | Created as `public.zoujj_events` (lines 33–47) with every spec column and default. Renamed because `public.events` already exists as the audit/activity table (lines 3–12). | Matches, with documented, justified rename |
| `profiles.event_id uuid null ... on delete set null` | Lines 69–70, index line 72 | Matches |
| `event_by_slug(p_slug text)` | Lines 513–528; lowercase/trim match; granted to `anon`, `authenticated`, `service_role` | Matches |
| `event_directory_page(...)` **or** extend `directory_page` | Spec allows the alternative; `directory_page` (lines 144–218) keeps the 040 signature/columns and adds `p.event_id is not distinct from v_me_event` (line 192) | Matches |
| `directory_page` only returns same event (null↔null for main) | Line 192, caller event read at line 169 | Matches |
| `member_profile(p_id)` refuses cross-event + returns `event_id` | Lines 223–340; returns `event_id` (line 317), caller-match filter (line 335), all 054 columns preserved | Matches (but no `event_name`, see G2) |
| `send_contact_request` refuses cross-event + event contact limit | Lines 344–509; cross-event refusal at line 384; event quota branch lines 430–450; limit error lines 443–444; quota request written with `charged_from='free'` and audit meta lines 468–480 | Matches |
| `admin_events_list()` with applicant counts | Lines 530–549; `assert_admin` line 538; count line 544 | Matches |
| `admin_event_upsert(...)` admin only | Lines 551–628; `assert_admin` line 572; validation + audit `admin.event_create` / `admin.event_update` | Matches |
| `admin_event_applicants(p_event)` | Lines 630–667; returns status, `is_complete`, `is_visible`, `request_count` (+ `gender`, `area`, `package_tier`, `email` fallback) | Matches |
| `admin_event_move_to_main(p_user)` | Lines 669–693; `assert_admin` 674, sets `zoujj.trusted` 682–687, clears `event_id` 684, audit `admin.event_move_to_main` | Matches |
| Guard: members cannot leave/switch events | `guard_profile_privileged` lines 90–139; event_id block lines 128–136. Exact 041 body preserved (compared with `041_referrals.sql:217–256`) | Mostly matches; service-role paths bypass it (G6/S1) |
| RLS on the new table | Admin read policy 54–56; member read policy 58–63 (added mid-review so lounge banner reads work); grants 65–67 | Matches |
| Safe to re-run | Table `if not exists`, policies dropped first, `member_profile` dropped+created, other functions `create or replace` | Matches |

Preserved-base check: `directory_page` is 040 + the one event predicate; `member_profile` is
054 + `event_id` + the one event predicate; `send_contact_request` is 043 + the `event_id`
checks and quota branch. No existing filter, visibility, shortlist, tier, QA or rate-limit
rule was dropped.

Naming/table: the spec named the table `events`, but `public.events` is the existing
audit log (confirmed in `001_init.sql:56–63` and `017_admin.sql:179`). `zoujj_events` is
used consistently by `src/lib/events.ts:5`, `apply-event.ts:17`,
`website-registration.ts:43`, and both lounge pages. No table-name mismatch found.

### 1.2 Lib — `src/lib/events.ts`

- `EVENT_TABLE`, slug regex/max length (1–60, lowercase alphanumeric + single hyphens),
  `slugifyEventName`, `eventPath`, `signupPathForEvent` (`/signup?event=<slug>`),
  `isValidEventSlug`, UTC-safe `formatEventDate`, `isEventProfile`, `ZoujjEvent` and
  `EventApplicant` types. Matches spec. `EventApplicantStatus` is `"active" | "suspended"`,
  which matches `account_status` in `017_admin.sql:8`.

### 1.3 Landing page — `src/app/events/[slug]/`

- `page.tsx`: public server page calling `event_by_slug` (lines 26–34, 150–165); shows
  name, date (+ optional time label), venue, city, description or generated pitch,
  metadata/OG tags, "Register for this event" button linking to `/signup?event=<slug>`
  (lines 238–242), closed-registration state (256–269), login link (271–279), and the
  event-only visibility note. Unknown/invalid slug → `notFound()` (153).
- `loading.tsx`, `not-found.tsx` present.
- Verdict: matches the spec. Registered in middleware as public (`src/middleware.ts:5–6`,
  only `/lounge` and `/admin` are protected; `/events` is not an auth page).

### 1.4 Signup and registration — `src/app/(auth)/signup/`, `src/app/registration/`

- `signup/page.tsx`: reads `?event=`, validates with `parseEventSlug` (line 19), looks up
  and shows the event name (34–41, 157–161), and carries the slug:
  - email/password with confirmation: `emailRedirectTo` → `/auth/callback?next=/registration/event?slug=...&next=...` (59–75);
  - email/password with session (auto-confirm): calls `applySignupEvent(event, access_token)` then pushes `next` (82–87);
  - Google OAuth: `next` carries `/registration/event?slug=...&next=...` (92–108).
- `signup/actions.ts`: `applySignupEvent` resolves the user from cookies or the passed
  access token via service client, then `applyEventToUser` (12–41). `getSignupEventName`
  (44–51) powers the label. Errors never break signup.
- `registration/event/route.ts`: post-auth GET route; applies the slug, then redirects to
  safe `next` (19–35). Handled by `/auth/callback` which redirects to `${origin}${next}`
  (`src/app/auth/callback/route.ts:8,19`).
- `registration/apply-event.ts`: server-only service-role resolve + update of
  `profiles.event_id` only when currently null (lines 11–49, `.is("event_id", null)` at 43).
- `registration/event-param.ts`: 1–60 char slug validation.
- Verdict: carries the slug for new signups (including confirmation and OAuth). Two gaps:
  logged-in users are bounced off `/signup` without applying the event (G4), and
  `registration_open` is not checked (G5).

### 1.5 Website registration — `src/app/api/website-registration/route.ts`, `src/lib/website-registration.ts`, accept paths

- API route validates the bearer secret (11–15), validates fields (19–20), accepts optional
  `payload.event_slug`, validates it, resolves the event id with the service client, stores
  `event_slug` + `event_id` inside `website_registrations.details`, then upserts and syncs
  (22–36). Matches spec.
- `src/lib/website-registration.ts`: `parseRegistrationEventSlug` (17–21),
  `registrationEventSlug` (24–29), `resolveEventIdBySlug` (36–56, direct table then RPC
  fallback), `applyRegistrationEvent` (64–80, service-role `profiles.update({event_id})`).
- Applied on acceptance in all four app paths:
  - lounge self-accept: `src/app/lounge/website-registration/actions.ts:42–49` (details
    captured before `accept_website_registration` clears them — `048_website_registrations.sql:86–87`);
  - admin popup apply: `src/app/admin/popup-profiles/actions.ts:57–61,118–128`;
  - admin create managed member (submission approval): `src/app/admin/actions.ts:653–664`;
  - admin create full managed member: `src/app/admin/actions.ts:774–778,811–815`.
- `websiteRegistrationPrefill` ignores unknown keys, so `event_slug`/`event_id` do not
  pollute the admin prefill form.
- Verdict: matches spec; caveats in G5, G6, G7, and backfill limitation below.

### 1.6 Directory UI — `src/app/lounge/members/page.tsx`, `src/app/lounge/page.tsx`

- Members page reads own `event_id` (line 89), loads the event row for the banner
  (95–104), still calls `directory_page` (111–116 — DB scopes the rows), renders the event
  banner with name/date/venue/city and event-only note (165–191), and event-aware empty
  state (242). Verdict: matches spec. The banner works only because of the `member read`
  RLS policy added at 055:58–63 — with the earlier admin-only policy the select returned no
  row and the banner silently never rendered (this was fixed during the review).
- Lounge home reads own `event_id` and shows a "Your event" card with a
  "Browse event members" button (136–145, 182–204). Extra, consistent with spec.

### 1.7 Member profile and request UI — `src/app/lounge/members/[id]/page.tsx`, `request-button.tsx`

- Reads `member_profile` (`page.tsx:116–121`), reads own event membership
  (129–143), computes `sameEvent` / `differentGroup` (143–148), labels the profile as an
  event member when same event (276–280), blocks the Contact section for a different group
  (313–316), offers free share only within the group (155), and computes an "event contact
  allowance" from `profiles.event_contact_used` / `profiles.event_contact_limit`
  (157–166).
- `request-button.tsx` accepts the allowance prop (83, 89) and renders a Hinglish
  allowance line (99–101, 107, 120).
- **Does not work for the core event-quota case** — see blocker B1: those two profile
  columns do not exist, so the allowance is always null and zero-credit event members are
  shown the "No contact points left" card (page.tsx:430–442) instead of `RequestButton`.
- `event_name` is declared in `Detail` (line 65) and used at 278, but `member_profile`
  does not return it, so the badge always reads the fallback "Event member".

### 1.8 Admin events manager — `src/app/admin/events/`

- `page.tsx`: calls `admin_events_list` (12), lists events with date/venue/city/status/
  applicant count, links to detail, collapsible create form (26–35). Matches spec.
- `[id]/page.tsx`: validates uuid, calls `admin_events_list` + `admin_event_applicants`
  (47–50), finds the event from the list (55–56), renders edit form keyed on `updated_at`
  (100–104), applicants table with Complete/Directory/Status/Requests/Joined and
  "Move to main directory" button (123–183). Matches spec.
- `event-forms.tsx`: create/edit form with slug (auto-generated from name on server if
  blank), date, time label, city, venue, contact limit 1–100, registration toggle,
  description (48–161); move-to-main button with confirm dialog (163–196).
- `actions.ts`: admin gate + rate limit (12–16), `upsertEvent` validates id/name/slug/date/
  city/venue/limit and calls `admin_event_upsert` (41–96), `moveEventApplicantToMain`
  calls `admin_event_move_to_main` (98–117), revalidates admin/event/lounge paths.
- Verdict: matches spec. Create stays on the list and refreshes via `revalidatePath`.

### 1.9 Audit log and admin nav — `src/app/admin/audit/page.tsx`, `src/app/admin/layout.tsx`

- Audit log page moved to `/admin/audit` with `PageProps<"/admin/audit">`, filter links and
  pagination pointed at `/admin/audit` (lines 9, 22, 42). Old `/admin/events` now hosts the
  events manager.
- Admin nav adds Events and points Audit log at `/admin/audit` (`layout.tsx:8,13`).
- Verdict: route move and nav match spec. But other admin overview links were not updated —
  see G3.

### 1.10 WordPress plugin — `wordpress/wp-content/plugins/zoujj-profile-popup/zoujj-profile-popup.php` (v1.7.0)

- Slug validation/cleaning (68–75).
- `[zoujj_event_button slug="..." label="..."]` shortcode rendering a styled link to
  `https://app.zoujj.com/events/<slug>` (78–88, CSS 239–244). This is the CTA link to the
  event landing page.
- Popup JS reads `?event=<slug>` from the current page URL into `ZJ_EVENT` (654) and
  appends `event_slug` to the save AJAX payload (919). Server validates and stores
  `_zj_event_slug` post meta (1036–1037) and includes `event_slug` in the sync payload to
  `https://app.zoujj.com/api/website-registration` (1053–1058).
- Verdict: popup attribution and a manual CTA shortcode match the spec. The built-in
  header/mobile/float CTAs are still plain `/signup` / `/login` links
  (322–323, 348, 366), not event-aware; only the shortcode can link to the landing page.
  Slug length cap is 80 here vs 60 in the app (G8).

---

## 2. Integration gaps

### G1 — BLOCKER: UI expects `profiles.event_contact_used` and `profiles.event_contact_limit`, which the migration never creates

- `src/app/lounge/members/[id]/page.tsx:129–133` selects
  `"event_id, event_contact_used, event_contact_limit"` from `profiles`.
- `055_events.sql` adds only `event_id` to `profiles` (lines 69–70); a repo-wide search
  finds `event_contact_used` / `event_contact_limit` nowhere in SQL (only the error hint
  string `event_contact_limit` at 055:444).
- PostgREST returns an error for the first query, so the page falls back to
  `select("event_id")` (page.tsx:135–142). `event_contact_used` / `event_contact_limit`
  are then `undefined`, so `eventContactAllowance` is always `null` (159–164) and
  `hasEventAllowanceLeft` is always `false` (165–166).
- A new event member has `package_tier = 'free'` (default since `037_packages_privacy_tiers.sql:99`,
  rank 0 in `src/lib/payments.ts:7–13`) and `contact_credits = 0`, so `getPoints` returns
  `total = 0`. The condition at page.tsx:430
  (`points.total < 1 && !share?.they_offered && !hasEventAllowanceLeft`) is true, and the
  page renders the "No contact points left" card (431–442) instead of `RequestButton`
  (444–450).
- Net effect: **an event member with no paid credits can never send a contact request from
  the UI**, even though `send_contact_request` (055:430–450) would allow up to the event's
  `contact_limit`. The headline spec rule ("Event members get `contact_limit` outgoing
  requests unless their paid package grants credits") is effectively unreachable in the
  product. The allowance line in `request-button.tsx:99–101` is dead code for the same
  reason.
- Related: `parseRpcError` in `src/app/lounge/requests/actions.ts:18–51` has no case for
  `event contact limit reached` / hint `event_contact_limit`, so if the RPC error is ever
  surfaced it becomes the generic "Something went wrong. Please try again." (line 50).

Fix direction (for owners, not QA): either add computed/returned quota fields (e.g. a
small RPC or columns updated by trigger, or return them from `member_profile`) and have
the page consume those, or make the page treat an event member without credits as having
the event allowance without querying nonexistent columns. Then extend the no-points
condition so it does not hide `RequestButton` for event members who still have quota.

### G2 — `member_profile` does not return `event_name` the UI declares and displays

`Detail.event_name` (`members/[id]/page.tsx:65`) is never returned by the RPC
(055:224–237 returns `event_id` and `is_admin_managed`, not `event_name`). Line 278 always
renders "Event member". Spec only required the event id; the UI over-reached. Cosmetic,
non-blocking.

### G3 — Admin overview still links to `/admin/events` for the audit log

- `src/app/admin/page.tsx:184`: "All managed alerts" → `/admin/events?type=managed_account.`
- `src/app/admin/page.tsx:286`: "Audit log ›" → `/admin/events`

Both now land on the events manager, which ignores `?type=`. Should point to
`/admin/audit` (and `/admin/audit?type=managed_account.`). `admin/page.tsx` was not in the
listed ownership set, so it was not updated. Not a blocker for the events feature itself,
but a regression to the audit workflow.

### G4 — Logged-in members clicking "Register for this event" are bounced without joining the event

- Landing page always renders the button to `/signup?event=<slug>` (events/[slug]/page.tsx:164–165, 238–242).
- `src/lib/supabase/middleware.ts:6,40–46` redirects any authenticated user visiting
  `/signup` to `safeRedirectPath(next)` (default `/lounge`), discarding the `event` query
  parameter and never calling `applyEventToUser`.
- Result: an existing main member who follows an event link and clicks "Register for this
  event" ends up in `/lounge` still in the main directory. Only brand-new signups (or
  someone manually visiting `/registration/event?slug=...` while logged in) can join
  through this path. The Google OAuth "sign in with existing account" path by contrast does
  apply the event, so behaviour is inconsistent.

### G5 — `registration_open = false` is not enforced by the service-role event paths

- The guard trigger only checks `event_registration_open` for untrusted updates
  (055:128–135).
- Every app write path uses the service client, which bypasses the trigger's check
  (service role short-circuit at 055:101–105):
  - `src/app/registration/apply-event.ts:11–26` resolves any slug with no
    `registration_open` filter; `applyEventToUser` (33–49) updates unconditionally;
  - `src/app/registration/event/route.ts:22–27` and `src/app/(auth)/signup/actions.ts:36`
    call it;
  - `src/lib/website-registration.ts:36–56,64–80` and
    `src/app/api/website-registration/route.ts:22–30` also resolve/apply without checking
    `registration_open`.
- Result: a closed event still accepts signups/registrations via direct link or API
  (landing page hides the button, but `/signup?event=slug` and `/registration/event?...`
  still work), and website registrations for a closed event still get `event_id` when
  accepted. This contradicts the "Registration for this event is closed." state on the
  landing page.

### G6 — Service-role website registration can move an existing event member to another event

`applyRegistrationEvent` (`src/lib/website-registration.ts:64–80`) runs
`db.from("profiles").update({ event_id: eventId }).eq("id", memberId)` with **no**
`.is("event_id", null)` and with the service client, bypassing the guard that forbids
switching events (055:128–136). Compare `applyEventToUser`
(`src/app/registration/apply-event.ts:39–43`), which correctly keeps a null-only filter.
Affected call sites: lounge self-accept (`lounge/website-registration/actions.ts:46`),
admin popup apply (`admin/popup-profiles/actions.ts:125`), admin create managed/full
(`admin/actions.ts:660,812`). In practice a free member already in Event A who accepts a
website registration carrying Event B's slug is silently moved to Event B; an admin
approving a popup submission for an existing event member can do the same. The spec says
membership must not be switchable from the member side.

### G7 — Website registration review page shows internal event keys to the member

`website_registrations.details` now carries `event_slug` and `event_id`
(`api/website-registration/route.ts:22–29`), and
`src/app/lounge/website-registration/page.tsx:34–36` renders every entry of `details`
(`key.replaceAll("_"," ")`). Members therefore see raw rows "Event slug
<slug>" and "Event id <uuid>" in the review list. Cosmetic, but the page should filter
those keys (or store them outside `details`). `website-registration-prefill.ts` already
ignores them.

### G8 — WordPress slug length limit differs from the app (80 vs 60)

Plugin `zj_event_slug_valid` allows up to 80 chars
(`zoujj-profile-popup.php:68–71`), while app validation rejects anything over 60
(`src/lib/events.ts:11,14`, used by `parseEventSlug` and
`parseRegistrationEventSlug`). A 61–80 char slug is accepted and stored by WordPress and
sent to the API, then silently dropped by the API (`payload.event_slug` ignored) — the
attendee lands in the main directory with no error.

### G9 — Backfill / resync of website registrations cannot add an event slug

`api/website-registration/route.ts:31–33` upserts with `ignoreDuplicates: true`, and
WordPress skips resync once `_zj_app_saved` is set
(`zoujj-profile-popup.php:1048`). Any submission stored in the app before the event-slug
support (or one synced before `_zj_event_slug` was saved on the WP side) can never gain
the slug on retry. Only relevant for submissions made across the deploy boundary.

### G10 — Docs drift (non-blocking)

`docs/events.md:29` still says "Only admins can select directly (`is_admin()` policy)" for
`zoujj_events`, but 055 now also has the authenticated `member read` policy (lines 58–63).
`docs/events.md:81` says all signups route through `/registration/event`; the auto-confirm
email/password path calls `applySignupEvent` directly from the client
(`signup/page.tsx:82–87`).

---

## 3. Security checks

### 3.1 Can a member forge `event_id`?

- **Event member (event_id already set):** cannot change it to another event, cannot clear
  it to main. Guard at 055:128–136 raises `cannot modify event_id` for any change where
  old is not null. Trigger is `before update on public.profiles` (`001_init.sql:90–92`),
  applied whenever the request is not service-role/trusted/postgres (055:101–105).
- **Main member (event_id null):** **can** self-assign any open event id via a direct
  PostgREST update. `profiles: own write` RLS (`001_init.sql:102`) allows updating the own
  row; the guard explicitly permits `old.event_id is null and new.event_id is not null`
  when `event_registration_open(new.event_id)` is true (055:129–132). Event ids are
  public: `event_by_slug` is granted to `anon`/`authenticated` (055:527–528) and returns
  `id`. So any authenticated user can join any event whose `registration_open` is true
  without using the event link or signup; they cannot join a closed or unknown event, and
  cannot leave once joined. If event membership is meant to be gated by the event link /
  registration flow (it currently is not a private/invite-only model), consider closing
  this by moving the null→event write behind a server-only RPC/service path instead of
  allowing it in the guard for end users. Severity: medium (no cross-event data leak; the
  joiner becomes a legitimate member of an open event).
- **Service-role paths:** `lib/website-registration.ts:75` can overwrite an existing
  `event_id` (G6). `apply-event.ts:43` only fills null, correct. Admin move-to-main runs
  under `zoujj.trusted` inside `admin_event_move_to_main` after `assert_admin` (055:674,
  682–687).
- **Insert path:** `handle_new_user` (`041_referrals.sql:124–152`) inserts profiles with
  no `event_id` and no user-metadata event handling; `guard_profile_privileged` is
  UPDATE-only (`001_init.sql:90–92`). Members have no INSERT policy on profiles. So no
  insert-time forgery through the client. (Note: `signup/page.tsx:73` puts `event_slug` in
  auth metadata but nothing consumes it; the event is applied only by the app code.)

### 3.2 Can an event member see the main directory?

No, by RPC design:
- `directory_page` filters `p.event_id is not distinct from v_me_event` (055:192); for an
  event member `v_me_event` is a uuid, so main profiles (`null`) and other events are
  excluded.
- `member_profile` has the same filter (055:335); a main profile returns zero rows and
  the page calls `notFound()` (`members/[id]/page.tsx:121–122`).
- `send_contact_request` refuses when `me_p.event_id is distinct from rec_p.event_id`
  (055:384), independent of visibility.
- The event member's own `profiles` SELECT is restricted to own row/admin
  (`004_directory.sql:46,51`), so no direct table read of the main directory either.
- Existing connections/requests created before an admin moves someone to main still exist
  in `contact_requests` and on `/lounge/requests`; but profile viewing/requesting is
  scoped by the new `event_id`s. That follows the spec's "nothing else changes", though
  the moved member and their old event contacts lose profile access to each other
  (member_profile row filter). Worth confirming as intended.

### 3.3 Can a main member see event members?

No: same three filters. `p.event_id is not distinct from null` matches only null rows in
`directory_page` (055:192) and `member_profile` (055:335); cross-group `send_contact_request`
is refused at 055:384. `differentGroup` UI copy at `members/[id]/page.tsx:313–316` is
defensive only (cross-event RPC returns no row). Test coverage for these DB checks exists
in `tests/events/verify-events.sql` (not executed here).

### 3.4 Can an event member request outside their event?

No: `send_contact_request` requires `me_p.event_id is not distinct from rec_p.event_id`
(055:384) before any quota/credit logic, so a request to a main member or another event's
member raises `not available`. Free-share (`contact_shares`) does not bypass it because
the group check runs earlier. Event quota is additionally enforced at 055:430–450 with
the sender row locked (`for update`, 055:435) and counts non-rejected outgoing requests.

Observation on quota accounting (not a security hole): `v_event_used` counts **all**
outgoing requests not `admin_rejected`/`rejected`, including ones previously paid with
package credits (`055:431–434`). A member who had credits, spent them on event members,
and later has zero credits will find those credit-paid sends already counted against
`contact_limit`. That is defensible ("outgoing requests allowed per attendee") but differs
from the code comment that implies the event limit is independent of package sends; confirm
product intent.

### 3.5 RLS and data exposure

- `zoujj_events`: RLS enabled and forced (055:51–52). Policy `admin read` (54–56) and
  `member read for select to authenticated using (true)` (58–63). Revoke all from
  public/anon/authenticated, grant select to authenticated, all to service_role (65–67).
  Anon reads only through `security definer` `event_by_slug`. The blanket authenticated
  read is fine for this public-info table but exposes `created_by` (admin user uuid) to any
  signed-in member; `event_by_slug` also returns `created_by` to anon (055:513–518). Low
  exposure; consider dropping `created_by` from the public return if it matters.
- Lounge banner queries `from("zoujj_events")` with the member's user client
  (`lounge/members/page.tsx:97–103`, `lounge/page.tsx:141–143`) are permitted by the
  added member-read policy. Before 17:17 this was a silent-failure gap; now resolved.
- Admin RPCs: `admin_events_list` (055:538), `admin_event_upsert` (572),
  `admin_event_applicants` (638), `admin_event_move_to_main` (674) all call
  `public.assert_admin()` (`017_admin.sql:171–175`), and execute is revoked from public/anon
  while granted to authenticated with the in-function check.
- `applySignupEvent` server action (`signup/actions.ts:12–41`) uses the caller's own
  session/token to resolve `userId`, so it cannot target another user's profile. Its
  service-role lookup of event names is public info.
- `website-registration` API route authenticates with a constant-time secret comparison
  (`route.ts:12–15`).

---

## 4. Route checks (quick matrix)

| Check | Result | Evidence |
|---|---|---|
| Audit moved from `/admin/events` to `/admin/audit` | Yes | `src/app/admin/audit/page.tsx:9,22,42`; old `admin/events/page.tsx` is now the events manager |
| Admin nav updated | Yes | `src/app/admin/layout.tsx:8` Events, `:13` Audit log → `/admin/audit` |
| Other links to audit updated | **No** | `src/app/admin/page.tsx:184,286` still `/admin/events` (G3) |
| Events detail route `/admin/events/[id]` | Yes | `src/app/admin/events/[id]/page.tsx` |
| Landing `/events/[slug]` public | Yes | `src/app/events/[slug]/page.tsx`; middleware protects only `/lounge`, `/admin` |
| Signup carries slug | Mostly | `signup/page.tsx:19,59–108`; `registration/event/route.ts`; `auth/callback/route.ts:8,19`; logged-in bounce gap G4 |
| Website registration carries slug | Yes | WP → API `event_slug` (`route.ts:22–30`); applied on all accept paths; gaps G5/G6/G7/G8/G9 |
| `/lounge/members` banner + event-only directory | Yes (after 17:17 RLS fix) | `members/page.tsx:89–116,165–191`; 055:58–63,192 |
| WordPress popup attribution + CTA link | Partial | shortcode + popup `?event=` capture work; built-in header CTAs not event-aware, 80-char slug cap (G8) |

---

## 5. Blocking issues ranked by severity

1. **BLOCKER — Event contact allowance is unusable in the UI (G1).**
   `members/[id]/page.tsx:129–142,158–166,430–450` queries two nonexistent columns
   (`event_contact_used`, `event_contact_limit`; 055 only adds `event_id` at lines 69–70)
   and falls back to hiding `RequestButton` behind "No contact points left" for every
   zero-credit event member. Event attendees cannot send contact requests in the product
   despite the RPC supporting `contact_limit`. Also map the `event contact limit reached`
   error in `lounge/requests/actions.ts:18–51`.

2. **HIGH — Existing/logged-in members cannot join an event via the event link (G4).**
   `/signup?event=slug` is intercepted for authenticated users by
   `middleware.ts:40–46`, which redirects to `/lounge` and drops the slug; the landing
   page CTA (`events/[slug]/page.tsx:238–242`) therefore does nothing for any existing
   Zoujj member. New signups only.

3. **MEDIUM — `registration_open` is ignored by all service-role event application
   paths (G5).** `apply-event.ts:11–26`, `registration/event/route.ts:22–27`,
   `signup/actions.ts:36`, and `website-registration.ts:36–56,64–80` resolve/apply events
   without checking `registration_open`, so closed events still accept attendees via
   direct URLs/API and website-registration acceptance.

4. **MEDIUM — Website-registration application bypasses the "cannot switch events"
   rule (G6).** `website-registration.ts:75` overwrites a non-null `profiles.event_id`
   with the service client. Add `.is("event_id", null)` or resolve/refuse explicitly, so
   an accepted registration cannot move an existing event member to another event.

5. **MEDIUM — Admin overview audit links now point at the events manager (G3).**
   `src/app/admin/page.tsx:184` and `:286` need to target `/admin/audit` (including
   `?type=managed_account.`).

6. **LOW — Minor mismatches to clean up:**
   - `member_profile` missing `event_name` the UI displays (`members/[id]/page.tsx:65,278`;
     055:224–237) — badge always says "Event member".
   - WordPress allows 80-char slugs vs app's 60 (`plugin:68–71` vs `lib/events.ts:11,14`) — G8.
   - `/lounge/website-registration` review page shows raw `event_slug` / `event_id` rows
     (`page.tsx:34–36`) — G7.
   - Member main→open-event self-assignment via direct profile update (055:129–132 +
     `001_init.sql:102`) if event joining should require the event link — §3.1.
   - WordPress built-in header/mobile/float CTAs are still plain signup links; only the
     `[zoujj_event_button]` shortcode links to the landing page — §1.10.
   - `docs/events.md:29,81` drift (G10).
   - Operational: no seed/insert for the actual Gulshan Ravi 27 Dec event exists in
     055; it must be created in `/admin/events` (slug e.g. `gulshan-ravi-27-dec`) after
     applying the migration.
   - Existing website registrations cannot be backfilled with a slug due to
     `ignoreDuplicates` (G9).

**Not verified at runtime:** migration application against a real database, RLS/PostgREST
response shapes, the server-action token fallback in `applySignupEvent`, and browser
behaviour of the landing/signup/admin/WordPress flows. Findings are from static review of
the working tree at the snapshot above.
