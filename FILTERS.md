# Directory Filters

The member directory filtering system is config-driven. The members page reads `/src/lib/directory-filters.ts` via `getEnabledFilters()` and renders enabled filters dynamically.

## Current Filters (Always Visible)

These three filters are hardcoded in the form layout and always visible:
- **City** - Select filter with full city list from all provinces, plus "Overseas" (matches country != Pakistan in RPC)
- **Gender** - Select filter (opposite gender by default)
- **Age** (from/to) - Number range on profiles.date_of_birth

## Pre-defined Filters (Hidden, Ready to Enable)

The following filters are already wired to the backend RPC (migration 019) and option lists but remain disabled in the config:

- **Marital Status** - Uses MARITAL options from `/src/lib/options.ts`
- **Education** - Uses EDUCATION options
- **Profession** - Uses PROFESSIONS options
- **Sect** - Uses SECTS options

## How to Enable a Filter

1. Open `/src/lib/directory-filters.ts`
2. Find the filter config entry (e.g., `marital_status`)
3. Change `enabled: false` to `enabled: true`
4. Redeploy - the filter will appear in the UI automatically after City/Gender/Age

**That's it.** No backend change needed - the RPC already accepts these params (added in migration 019). The members page calls `getEnabledFilters()` and renders each enabled filter dynamically, reading params from `f.queryParam ?? f.key`.

## Adding a New Filter

To add a filter that isn't pre-defined:

1. **Add the config entry** in `/src/lib/directory-filters.ts`:
   ```typescript
   {
     key: "religion",
     label: "Religion",
     type: "select",
     enabled: false,
     options: RELIGIONS, // from options.ts
     column: "religion",
   }
   ```

2. **Extend the RPC** (new migration):
   - Add param to `directory_page()`: `p_religion text default null,`
   - Add WHERE clause: `and (p_religion is null or p.religion = p_religion)`

3. **Update the directory page** (`/src/app/lounge/members/page.tsx`):
   - Extract the param: `const religion = one("religion") || null;`
   - Pass to RPC: `p_religion: religion,`
   - Add to `qs()`: `if (religion) p.set("religion", religion);`
   - Add to `filtering`: `|| religion`

4. Set `enabled: true` in the config when ready.

The page already uses `getEnabledFilters()` to render visible filters dynamically.

## Filter Types

- **`text`** - Free text input (e.g., City)
- **`select`** - Dropdown from `options` array
- **`number-range`** - Two number inputs (e.g., Age from/to)

## Backend

The `directory_page` RPC (migration 019) accepts all pre-defined filter params. They're ignored when null, so enabling/disabling a filter in the config has no backend side-effects.

## UI

Filters render from `getEnabledFilters()`. The grid layout adapts automatically. Gender options are dynamic based on the user's own gender (matrimonial matching).
