# VTT App (prototype)

Next.js (App Router) full-stack: real login (Google via Supabase Auth),
real Postgres (Supabase, RLS enabled), persistent uploads for maps/tokens
(Supabase Storage), and **real-time sync** (Supabase Realtime) — the DM and
players see token position, lock, and fog change live, with no reload.

Supabase project: `dnd-vtt` (`xmmuneqqylatynfogids`, region `sa-east-1`).

## Running locally

```bash
npm install
cp .env.local.example .env.local   # fill in NEXT_PUBLIC_SUPABASE_ANON_KEY (Project Settings -> API)
npm run dev
```

## Setting up Google login (manual step, outside my reach)

Real authentication via Google requires OAuth credentials that only you can
create (there's no API for it). Without it, the "Sign in with Google" button
on the login screen won't work.

1. **Google Cloud Console** → [APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials)
   → *Create Credentials* → *OAuth client ID* → type **Web application**.
   - *Authorized redirect URIs*: `https://xmmuneqqylatynfogids.supabase.co/auth/v1/callback`
   - *Authorized JavaScript origins*: `http://localhost:3000` (and later the production domain)
   - Copy the **Client ID** and **Client Secret** generated.
2. **Supabase Dashboard** → project `dnd-vtt` → *Authentication* → *Providers*
   → **Google** → enable and paste the Client ID/Secret from step 1 → *Save*.
3. Still in *Authentication* → *URL Configuration*: add
   `http://localhost:3000/auth/callback` (and later the production URL) to
   *Redirect URLs*.
4. Done — `npm run dev` and Google login should work.

## Access control (invite-only)

Only invited Google emails can use the site, always as players. Only the owner
(`is_site_admin`) creates campaigns and manages invites. Migration:
`supabase/migrations/20261215120000_invite_only_access.sql` (apply it by hand to
production, as a single file, after review).

- **Invite someone:** sign in as the owner, open `/admin/invites` (also linked from
  Admin and from the campaigns header), type the person's Google email and press
  Invite. Emails are stored in lowercase. Then send them the campaign code (the
  campaign UUID) so they can join as a player.
- **Revoke someone:** remove the email on the same page (with confirmation). Their
  next request signs them out (`/login?error=revoked`) and RLS hides every
  campaign, member list and profile from them at once. Their characters and
  memberships stay in the database; inviting the email again restores access.
- **Not invited:** the Google sign-in is refused at account creation (database
  trigger on `auth.users`) and the login page says "This site is invite-only".
- **Safety nets:** the owner invite is seeded by the migration before the gate is
  created (the migration aborts if any site admin has no invite), a site admin
  always passes `has_site_invite()` and their invite row cannot be deleted. Users
  cannot update `profiles` directly (usernames change through `choose_username`), and read only their own
  profile, the admin's view of all, and people who share a campaign with them.
- **Only Google can sign up:** the signup trigger also requires
  `raw_app_meta_data->>'provider' = 'google'`. GoTrue fills it before the insert
  (verified locally for email signups, which carry `email`; the Google OAuth flow
  itself could not be simulated locally). If invited Google users are refused after
  deploy, remove the line marked `PROVIDER CHECK` in
  `enforce_site_invite_on_signup()`.
- **Manual step for the owner (production):** in the Supabase dashboard turn Email
  and Phone providers off (and keep Confirm email on if Email is ever re-enabled).
  `supabase/config.toml` keeps Email on only for local E2E tests.
- **Emergency unlock** (keeps the rest): `insert into public.site_invites (email)
  values ('fernandocardoso1009@gmail.com') on conflict do nothing;`
- **Rollback:** the full SQL is in the header comment of the migration (drop the
  gate trigger and functions, restore the previous `is_campaign_*` and policies,
  drop `site_invites`). Run it as postgres, in that order.

## UI conventions

The look is dark and quiet: the map is the star, the interface steps back. Tokens live in
`tailwind.config.ts`; screens are migrated from `zinc` to tokens a few at a time (done so far:
login, welcome, campaigns, campaign, admin, invites, profile, token panel, combat, the map
toolbar, the Table/Compendium tabs, the character sheet and the admin forms).

- **Colors.** `ink` (page), `slate` (panels, `slate-hover`), `bone` (text), `mist` (secondary
  text), `line` (subtle border) and `line-strong` (input border), `teal` (visible to everyone and
  the primary action), `danger` (fills; use `danger-soft` for error text). Text on `ink` and
  `slate` is at least 4.5:1 for every text token (ratios are in the config comment).
- **Identity: light in the fog.** The one idea is fog of war, as in the logo (a d20 with one lit
  face): a dark grid with a few lit cells. Entry pages (login, welcome, campaigns, campaign) use
  it and nothing else does, so the board and the sheets stay plain. Pieces: `.table-band` (grid
  that fades out at the top of a page, `<div aria-hidden className="table-band" />` before
  `<main>`), `LitGrid` (the login hero, reveals once, off under reduced motion), `Wordmark` and
  `DieMark`, `TokenMark` (a campaign as a round token with a monogram), `.section-rule` (title
  plus hairline) and `.row-link` (teal edge on hover, like a selected token), `text-display` for
  the one big title per entry page, and `fog` and `glow` colors (decoration only). Ember stays
  reserved for the game master.
- **Panels.** Never write `rounded-md border border-line bg-slate` by hand. `.panel` is the
  surface for content (lists, forms, sheet blocks, combat panels): slate, a faint light from the
  top and four registration marks inset in the corners, like a map frame. `.panel-bar` is the same
  surface kept flat for control bars (toolbars, tabs, banners, collapsible settings). Both are in
  the components layer, so a utility like `border-teal/40` still overrides them. Link rows inside
  a panel use `.row-link`.
- **Ember is only for the game master.** `ember` marks what players must never see: the hidden
  layer, monster HP, fog. Never use it for decoration or for a generic warning.
- **Type.** Titles use Bricolage Grotesque (`font-display`, applied to h1 to h3), reading text uses
  Source Sans 3 (`font-sans`), both through `next/font/google` in `src/app/layout.tsx`. Scale:
  `text-title`, `text-section`, `text-body`, `text-aux`. Keep paragraphs in `max-w-measure`
  (under 80 characters per line). Use `tabular-nums` (or `num`) for HP, AC and initiative.
- **Components** in `src/components/ui/`: `Button` (primary, secondary, danger, `loading`),
  `Field` (visible label, hint and error wired with `id` and `aria-describedby`), `Notice`
  (info, success, error; errors are `role="alert"`), `CopyButton` (shows "Copied" for 2 s and
  falls back to a selectable field). Class recipes are in `ui/styles.ts` for links that look
  like buttons. Touch targets are at least 44 px.
- **Forms.** Every control has a visible `<label>` (use `Field`; a placeholder is never the label).
  An error is its own message next to the field (`aria-invalid` + `aria-describedby`) or a
  `Notice` under the button, says what failed and what to do, and never shows `error.message`:
  use `describeFailureNow` / `describeFailure` in `src/lib/formMessages.ts` (pure, tested) with a
  verb phrase such as "create the character". Buttons use one verb per action and show the state:
  `Save changes` becomes `Saving...` and then `Saved` (`saveButtonState`); `Create x` becomes
  `Creating...`. Creating something takes you to it, or shows a success `Notice` with an "Open"
  link. Native controls use the shared recipes in `ui/styles.ts`: `inputClasses`, `selectClasses`
  (token chevron), `fileInputClasses`, `checkRowClasses` and `checkBoxClasses`, `compactInputClasses`
  for dense rows. Targets are 44 px on touch screens (`Button size="sm"` drops to 36 px from `md`
  up). A file input is cleared after use by changing its `key`. **Destructive actions never use
  `window.confirm`:** render `ConfirmInline` where the button was (it names the consequence,
  focuses Cancel and closes on Esc). Numbers (AC, HP, scores, bonuses) use `.num`.
- **Pick lists.** Categorized sheet fields (Race, Class, Background, Alignment) use `Combobox`
  (`ui/Combobox.tsx`), not free text, in the "New character" form and in the sheet's Identity section.
  Options come from the compendium (`species`, `class`, `background` entries) plus the nine 5.5e
  alignments, built by pure code in `src/lib/characterOptions.ts` (dedupe by name, 2024 over 2014,
  sorted, capped at 100 rows with a search) and loaded once per page by `src/lib/characterPickLists.ts`
  (four queries, no per-option query). Only public packs and packs linked to the campaign are offered
  (players cannot read the links, so for them the database's own pack rule applies). The sheet still
  stores the displayed name as text: "Other..." allows any value, and a stored value outside the list
  stays selectable as "Current value", so old sheets are never changed by opening them.
- **Next step rail.** `FirstSessionChecklist` (game master only, top of the campaign page) is the
  one highlighted element: the next pending step with one button, the rest as a compact list. The
  state comes from `deriveFirstSession` in `src/lib/firstSession.ts` (pure, tested); the page
  only reads the counts. When map, sheets, tokens and reveal are done it becomes "You are
  ready" and can be dismissed (remembered in `localStorage`). On the map, `MapBanners` shows tips
  and the fog warning to the game master and the player sees why the map is black. Parts that
  are only for the game master (fog) use `ember` through local classes, not the shared ui/.
- **Tokens.** "Add token" is a primary button in the Table panel (not hidden in a details). After
  "Add to map" the board asks for a click on a cell (Esc puts the token on the free cell nearest
  the middle, `findFreeCell` in `src/lib/tokenPlacement.ts`). Selecting a token opens a Token
  panel: everyone sees the facts; only the game master can edit (the database lets an owner move
  a token and nothing else, see `tokens_guard_owner_columns`). Hidden (GM layer) tokens use ember.
- **Map toolbar** (`BoardToolbar.tsx`, wording and state rules in `src/lib/mapToolbar.ts`, pure and
  tested). Three labelled groups that never change: Grid (Calibrate grid), Fog of war (Fog: On/Off
  switch, Reveal area, Hide area, Brush, Reveal all, Hide all, Undo) and Zoom. Under them sits ONE
  reserved hint line (`aria-live="polite"`), so turning a mode on never changes the height of the
  toolbar or moves the map. **Mode rule:** a mode (Calibrate grid, Reveal area, Hide area) is a
  pressed button (`aria-pressed`), only one at a time, and its hint says the effect on players
  ("Drag over the map to reveal an area to players. Esc to stop."). Esc, the Stop button in the hint
  line, or picking another tool leaves it. Esc first cancels a drag in progress, then the mode.
  Changes that affect every player at once (Reveal all, Hide all) ask inline in the hint line
  ("Reveal the whole map to players? Reveal / Cancel"; focus goes to Cancel, Esc cancels), never
  `window.confirm`. Fog modes and the fog switch are ember (game master only); Calibrate grid and the
  live dot are teal. Undo keeps the last 10 fog states on the client (`src/lib/fogHistory.ts`), is
  `aria-disabled` with a reason in its title when empty, and a reload starts a new history. The
  Fog switch writes the same column as the Map settings checkbox (`saveFogEnabled`). Below `md` the
  game master groups hide behind a "Map tools" button (44 px targets) and close after a tool is picked;
  zoom and the hint line stay visible. Token quick controls no longer float over the map (they covered
  neighbouring tokens): selecting a token shows a ring and the Token panel has every action.
- **Combat.** One vocabulary for the flow, in `src/lib/combatFlow.ts` (pure, tested): "Set up
  combat" (creates the combat in preparation), "Roll initiative" (progress "n of m rolled"),
  "Start round 1", "Next turn" and "Previous turn", "End combat" (asks to confirm, like "Remove
  from combat"). In preparation the tracker lists the three steps with the next one marked and
  gives it the only teal button. Players read "Combat is being prepared." and see the order
  once round 1 starts. The tracker has a visible "Initiative" column header and marks the
  current turn (teal bar, "Current turn" text, `aria-current`). Ember in combat is only what
  players must not see: exact monster HP and AC, hidden monsters ("Monsters start hidden.
  Players will not see them until you reveal them." and "Reveal all monsters", which uses the
  same token visibility write as the token panel) and "GM roll (only you see this)" in the
  chat. Teal is the primary action and what everyone sees (current turn, active conditions).
  Players only get health bands, never numbers. The combatant panel order is: summary and
  quick damage and heal, statblock (inline, rollable actions), conditions, remove. Builder
  errors name the cause (`builderSaveError`) and an empty search tells an empty compendium from
  "No matches for ...". HP, AC and initiative use `num`. The chat tag changed only in the UI:
  the stored visibility value is still `gm`.
- **Move approval** (`MoveApprovalBar`, `MoveGhosts`, rules in `src/lib/moveRequests.ts`, pure and tested). On a map that
  requires approval (the default; the game master's bar has the switch) a player's drag of their own token does not move
  it: it sends a request and shows a dashed teal ghost on the destination (teal: everyone involved sees it, not ember).
  The game master's bar is one slim row that never changes height: the setting, the current request with Approve and
  Decline (A and D; Shift+A approves all), and an "All n" list with Approve all. Turning
  approval off while requests wait asks inline. Players get "Move declined" over the map. A destination the player cannot
  see is refused at once ("You can only move to cells you can see."); what the database also refuses is in the design doc.
- **Attack a target.** With a target chosen (statblock for the GM, "Attack with <character>" in the
  tracker for players) the attack rolls on the server against the target's AC, with Advantage or
  Disadvantage suggested from conditions (Auto, overridable with Normal, Advantage, Disadvantage; the
  card keeps the reasons). The card shows hit or miss, critical and the damage rolled; the target's HP
  changes only when the GM confirms in the tracker (Full, Half or Nothing, per-part resistance
  suggestion). That confirmation panel is GM only and ember; the table never receives resistances,
  multipliers or HP, and sees a result line (`The attack lands.` or `X takes N damage.`) only if the GM
  chooses "Show result to table". Spec: `docs/superpowers/specs/2026-12-03-combate-ataque-alvo-design.md`.
- **Movement** only answers an action (opening, copying, confirming). No entrance animations,
  decorative gradients, uppercase "eyebrow" labels or arrows on buttons.
- **Words.** English, sentence case, one verb for the whole flow ("Save changes", then
  "Saved"; "Create campaign"; "Join campaign"). The campaign's code is always the "invite
  code". Errors say what went wrong and what to do, never the raw database message. Empty
  states invite the next action.
- **Delete campaign** (`DeleteCampaign`, game master only, "Danger zone" at the end of the campaign
  page). The inline confirmation lists what goes away and asks for the exact campaign name
  (`campaignNameMatches` in `src/lib/campaignDelete.ts`: extra spaces ignored, letter case counts);
  the final button stays off until it matches. The delete uses `select()` so a delete ignored by RLS
  shows an error instead of a false success, and success redirects to `/campaigns?deleted=<name>`
  with a success notice. Foreign keys cascade, so no migration is involved.

## Usernames

Every user picks a username on first entry; it replaces the email everywhere other
people can see (chat, sheets, rosters, tokens). Migration:
`supabase/migrations/20261216120000_usernames.sql` (apply by hand to production after
review, after the invite-only migration). The username is stored in
`profiles.display_name`.

- **Rules** (enforced by the database, mirrored in `src/lib/username.ts`): 3 to 24
  characters after trimming and collapsing repeated spaces; only A-Z, a-z, digits,
  space, hyphen, underscore and the Latin-1 letters U+00C0 to U+00FF (without the
  multiplication and division signs), so no Cyrillic, Greek, dotless i or other
  lookalikes; no `@`; not reserved (`admin`, `dm`, `gm`, `system`, `moderator`,
  `mestre`, `narrador`, `everyone`, `all`). Reserved names are compared after
  `username_fold()` (lower case, accents mapped to ASCII with an explicit table that
  is identical in SQL and in `src/lib/username.ts`), so "Admin" with an accent is
  reserved too. One list of test vectors (`src/lib/username.vectors.json`) runs in
  vitest and, through a generated file, in pgTAP.
- **Uniqueness:** case-insensitive and ignoring outer spaces, via a unique index on
  `lower(btrim(display_name))`. Accents are NOT folded: "Jose" and the accented
  "José" are different names (owner decision). The chat uses names for whispers, so
  they must be unique. Future alternative: use `username_fold(display_name)` as the
  unique key so accent variants collide too (check for existing duplicates first).
- **First entry:** signup (`handle_new_user`) never uses the email. It creates a
  provisional name (cleaned Google name, with an id suffix on collision, or
  `player-xxxxxx`) and `username_set = false`. The proxy sends such users to
  `/welcome` for every page except `/welcome`, `/login` and `/auth`; there is no skip.
  After choosing, they go back to the page they wanted (`next` is accepted only if it
  is an internal path).
- **Changing it:** `/profile` (link in the campaigns header) shows the current
  name and the account email (only to the owner of the account), and lets the user
  pick a new name. Success shows "Saved".
- **Only path:** `choose_username(p_name)` (RPC, invited users only). Direct
  `UPDATE` on `profiles` is revoked for everyone but the database owner. Errors come
  back as `invalid_username` (hint `has_at_sign`, `bad_chars`, `too_short`,
  `too_long`), `username_reserved` and `username_taken`.
- **Availability check:** `is_username_available(p_name)` returns only true or false
  (never an email or an owner) and is callable only by invited users. It does reveal
  that a name exists; accepted because names are not secret and the site is invite-only.
- **Existing profiles** get `username_set = true` when their current name already
  follows the rules and is unique; otherwise (email used as name, odd characters,
  duplicates) they get a provisional name and are asked to choose. The repair is
  `repair_usernames()` (called by the migration, not by clients, no backup table
  because the old values would be e-mails). It is covered by pgTAP.
- **Signup safety:** `handle_new_user` retries on name collisions and, if anything at
  all fails while generating a name, falls back to `player-<17 hex of the id>`, so a
  name problem never blocks a Google signup. The concurrent-signup race (two signups
  with the same Google name at the same moment) was checked by hand with two open
  transactions (second one got `Race Name-<suffix>`); pgTAP cannot run it.
- **Deploy order:** apply the migrations first, then the app. Rollback order: revert the
  app first, then the SQL. If `session_state()` is missing or fails, the proxy falls
  back to `has_site_invite()` (the invite gate keeps working, the username redirect is
  skipped).
- **Rollback** (run as postgres; the full SQL is in the migration header):
  ```sql
  begin;
  drop function public.choose_username(text);
  drop function public.is_username_available(text);
  drop function public.session_state();
  drop index public.profiles_username_unique;
  create or replace function public.handle_new_user() returns trigger
    language plpgsql security definer set search_path = public as $f$
    begin
      insert into public.profiles (id, email, display_name)
      values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email));
      return new;
    end; $f$;
  drop function public.provisional_username(text, uuid);
  drop function public.repair_usernames();
  drop function public.username_fold(text);
  drop function public.username_problem(text);
  drop function public.normalize_username(text);
  alter table public.profiles drop column username_set;
  commit;
  ```
  After a rollback also revert the app (the proxy calls `session_state()`).

## Profile e-mails are not readable through the API

Migration `supabase/migrations/20261216130000_hide_profile_emails.sql`. Before it, any
invited user could read the e-mail of every campaign mate by querying `profiles`
directly. Now `email` has no SELECT grant for `anon` or `authenticated` (not even the
site admin): `authenticated` has column-level SELECT on `id, display_name,
username_set, is_site_admin, created_at` only.

- Each user sees their own e-mail on `/profile`, taken from the auth session.
- The site admin lists e-mails through `admin_list_profiles()` (SECURITY DEFINER,
  refuses non-admins with 42501), used by `/admin/invites`.
- **A new column on `profiles` needs an explicit grant**
  (`grant select (new_column) on public.profiles to authenticated;`), and
  `select *` on `profiles` from the client fails with 42501.
- Rollback: SQL in the migration header (drop the function, restore table SELECT).
  Roll back the app first (the new invites page calls the function).

## Data model (Supabase)

Applied directly to the Supabase project and mirrored in `supabase/migrations/`
in this directory. **Do not use `supabase db push` on production.** The
migration versions recorded in the production database do not match the local
file names (several were applied with a different timestamp), so `db push`
would try to re-run old migrations. Apply each new migration on its own, as a
single file, in the order of the file names.
Tables:

- `profiles` — mirror of `auth.users`, created automatically on signup via a trigger.
- `campaigns` / `campaign_members` — a campaign has one DM (`role = 'dm'`)
  and players (`role = 'player'`). Invite at this stage = the campaign's own
  UUID (paste it into "Join").
- `maps` — one map per campaign: grid (`grid_cols`/`grid_rows`/`grid_cell_size_px`),
  fog of war (`fog_enabled`, `fog_revealed_cells: [[col,row], ...]`), image in
  `image_path` (bucket `maps`).
- `tokens` — per map: `kind` (player/monster/npc/custom), position
  (`grid_col`/`grid_row`, always integers = "locked" to the grid), `locked`
  (only the DM can unlock it), `owner_user_id` (the owning player, can drag
  it while unlocked), `visible_to_players` (the DM's hidden layer — see
  below), image in `image_path` (bucket `tokens`) or `color` as a fallback.
- `characters` — one sheet per row, with an **optional** `owner_user_id` (the
  DM can create a sheet without an owner yet and assign one later). RLS
  restricts read/write to the owner and the campaign's DM — no other player
  can see anyone else's sheet, not even via the API. Fields in D&D format:
  ability scores + saving throws with proficiency, all 18 skills (with
  proficiency/expertise), AC/initiative/HP (current, max, temporary)/hit
  dice, death saves, attacks, spellcasting (ability/spells),
  proficiencies and languages, equipment, features and traits, and the 4
  personality fields (traits, ideals, bonds, flaws). The proficiency bonus,
  spell save DC, spell attack bonus and all modifiers are **computed** from
  level and ability scores; the table stores only manual adjustments
  (`proficiency_bonus_adjust`, `spell_save_dc_adjust`, `spell_attack_adjust`
  and `roll_adjustments`). The three integer adjustment columns and
  `initiative_bonus` are range-checked by the database (-20 to 20), while
  values inside `roll_adjustments` are clamped to -20..20 by the app. When Max
  HP is edited, current HP follows it if current HP was 0 or equal to the old
  Max HP. A sheet's `campaign_id` is immutable (enforced by a trigger). The table is in the `supabase_realtime` publication.

- `character_spells` - a sheet's spells: `spell_slug` (compendium), `prepared`
  and `roll_config` (damage dice and saving throw the player confirmed).
- `character_items` - a sheet's inventory: `item_slug` or `custom_name`,
  `quantity`, `equipped`, `attuned`, `proficient` and `bonus`. There is one row
  per added item (quantity is a field), so the Add button in the picker may
  add another row for the same item (known UX limit).
- `character_spell_slots` - spell slots per sheet and level (`max`, `used`).
  `character_items` has an index on `character_id`.
- Atomic functions `spend_spell_slot(p_character_id, p_level)`,
  `restore_spell_slots(p_character_id)` and
  `set_spell_slot_max(p_character_id, p_level, p_max)` spend, restore and
  resize slots in a single statement (security invoker, so RLS still applies;
  `set_spell_slot_max` clamps `used` against the stored value and validates
  level 1-9 and max 0-9). `characters.armor_class`
  no longer exists: the play view computes the armor class from equipped items
  plus `characters.armor_class_adjust`.
- `chat_messages` - the campaign's table log: plain messages, dice rolls,
  secret (GM-only) rolls and whispers. See "Table log" below.

RLS enabled everywhere: members only see data from their own campaign; only
the DM creates/edits maps and tokens; a token's owner can move/edit it while
it's unlocked; a character sheet is only visible to its owner and the DM; a
hidden token (`visible_to_players = false`) is only visible to the DM (or to
the token's owner, if it has one). See `mcp__Supabase__get_advisors` for the
security linter result (clean, except for 2 intentionally accepted warnings —
the `is_campaign_member`/`is_campaign_dm` functions need to be callable by
`authenticated` for the RLS policies to work).

- `profiles.is_site_admin` — site-owner flag (`true` only for
  `fernandocardoso1009@gmail.com`, set by hand in the migration; no
  self-service, promoting another admin means another migration/manual
  UPDATE).
- `compendium_sources` — Markdown documents (books/adventures/other) the
  admin uploads through the `/admin` panel, with content in the private
  `compendium` bucket (not public like `maps`/`tokens` — they may be the
  admin's personal copies of commercial books). RLS: only accounts with
  `is_site_admin = true` can read/write, both the table and the bucket.

### Compendium packs (phase B)

Every compendium row belongs to a **pack** (`compendium_packs`), and the pack
decides who can read it. `compendium_monsters`, `compendium_spells`,
`compendium_items` and the new generic `compendium_entries` all carry a
`pack_id`; reading is allowed only for packs the caller can read, so the
policies of those tables no longer say "any signed-in member".

- Two fixed packs exist and cannot be deleted: `srd-5-2-1` (SRD 5.2.1,
  CC-BY-4.0, `public`) and `homebrew` (`own`, `public`). Existing rows whose
  `source` starts with `SRD` went to the SRD pack; everything else, and every
  row inserted without a `pack_id` lands in `homebrew`. The importer at
  `/admin/compendium` always sends the pack you pick.
- `visibility` is `public` (every signed-in user), `campaigns` (only members of
  the campaigns linked in `compendium_pack_campaigns`) or `private` (only the
  site admin). The site admin reads everything.
- A personal copy of a book (`license` `personal-copy` or `other`) is **never
  public**: the database refuses `visibility = 'public'` for it, refuses
  `in_repo`, and requires a `slug_prefix` so its slugs cannot clash with the
  SRD. Use `private` (admin only) or `campaigns` (only the linked campaigns).
- A monster from a pack can only be put on a map (token) in a campaign that can
  read that pack; a trigger on `tokens` raises `monster not available in this
  campaign` otherwise.

The site admin manages packs at `/admin/compendium`, under **Packs**:

1. `New pack` takes a slug, a name, the edition, the license, the visibility,
   a slug prefix, the attribution and notes. The database rules above show up
   as `Could not save. <reason>` (for example, a `personal-copy` pack that is
   `public`, or without a prefix). Use license `own` or `cc-by-4.0` for content
   that may live in the repository, and `personal-copy` for a book you own.
2. Open the pack and, when its visibility is `campaigns`, use `Link campaign`
   to choose which campaigns can read it (`Unlink` to stop). The two fixed
   packs keep their license and prefix.
3. `Export JSON` downloads one category of the pack in the format the importer
   reads. Exports of `personal-copy` and `other` packs carry the notice
   `Private content. Do not commit this file.`

To move existing rows into a pack by hand, SQL still works (SQL editor or
`psql` as the owner role), but the importer's `Move entries between packs`
option does the same from the screen:

```sql
update compendium_monsters
   set pack_id = (select id from compendium_packs where slug = 'my-book')
 where slug in ('mybook_some_monster');
```

To stop sharing, delete the row from `compendium_pack_campaigns` or set the pack
back to `private`. A limit worth knowing: the `monster_slug` stored on a token
is readable by the campaign's players, so a player can see the slug (the name) of a monster
from a private pack that the GM placed on the map, but never its stat block.

**Note:** the `db/schema.sql` at the repo root is a historical reference for
a compendium design (generic `rules_entities` plus typed projections). It was
never applied to this Supabase project, and the app does not use it: the app
uses the typed tables listed above (`compendium_monsters`, `compendium_spells`,
`compendium_items`, and a simplified `characters` with loose fields, not yet
linked to the compendium). Unifying the sheet and the compendium is the
natural next step once the guided Character Builder comes into play.


### Importing into the compendium (phase C)

`/admin/compendium` (site admin only) imports JSON into a pack in two steps.
Nothing is written before you confirm.

1. Pick the **Pack**, optionally a **Default category** (used by records that
   have no `category` or `kind`), then paste JSON or choose a file. Accepted
   shapes: an array, `{"monsters": [...]}`, `{"spells": [...]}`,
   `{"items": [...]}`, or `{"pack": "...", "entries": [...]}` with mixed
   categories. Limits: 10 MB and 5000 records per file.
2. `Preview` reads the file in the browser, validates every record with the
   strict Zod schemas in `src/lib/compendium/schemas/`, and compares it with
   what is already in the database. It reports
   `N new, N updates, N unchanged, N invalid, N conflicts, N warnings` and lists
   the first 50 messages. `conflict` is a slug that lives in another pack
   (tick `Move entries between packs` to move it); warnings are possible
   duplicates (same name and edition) and relations to slugs that do not
   exist. Invalid records are never written. A pack with a `slug_prefix`
   requires every slug to start with it, and generates it when the record has
   no slug.
3. `Import N entries` writes `new` and `update` records in parts of up to 200
   (fewer when the rows are large), one part after another, as the signed-in
   admin (RLS lets only site admins write). If a part fails, the screen says
   which one and how many entries were saved; fix the file and import again,
   it is safe. Files of 1,400+ records (the SRD monsters and items) work the
   same way, with no server upload involved.

The format of each category and the checklist live in
`docs/compendium-templates/README.md`.
### Browsing and searching the compendium (phase F)

`/compendium` lists the 27 kinds by group (Character, Rules, Bestiary, Items and
Spells, DM). Pick a kind, type in the search box (prefix match on name, Portuguese
name, tags and summary, accents ignored, so `fire` finds `Fireball` and `bola`
finds an entry with `name_pt` `Bola de Fogo`), and narrow with the filters of that
kind (level, class, CR range, rarity, option type, and so on). The edition filter
defaults to 5.5e (2024), is remembered in the browser, and can be set to all
editions. Results come 50 per page. Classes show the 20-level table; feats,
backgrounds, species, languages and the other categories show labeled fields.
An entry whose data does not pass its schema shows "This entry has invalid data."
(the site admin also sees the raw JSON). Entries from the SRD pack show the
CC-BY-4.0 attribution; `/credits` has the full text.

On the map page, the side column has a **Compendium** tab (players and DM):
search every kind at once, read an entry, **Send to chat** (posts a
`[[kind:slug|Name]]` link; clicking it in anyone's log opens the entry in their
panel if their campaign can read that pack), and, for the DM, **Add to
encounter** on a monster.

### Senses and vision settings (vision phase F1a)
- **Sheet.** The edit form has a "Senses" section (Darkvision, Blindsight, Tremorsense,
  Truesight and Devil's Sight, final values in feet from 0 to 1000; a larger number shows an
  error and is not saved). Play mode shows them next to Speed. `src/lib/senses.ts` (pure,
  tested) holds the format, `formatSenses` and `deriveSenses`, which never stacks ranges.
- **Token.** Selecting a token shows a "Vision" panel after the token panel. The game master
  picks the linked character (the token owner follows the sheet's owner) and sees the senses
  with their origin: "From sheet", "From compendium" or "Custom senses" (only a token with
  no source can be typed by hand). The owner sees the same panel read only; other players
  get no panel, so a monster's senses never appear in a player's interface. The database
  copies the senses to `tokens.senses` with triggers when the sheet or the monster changes.
- **Map settings.** "Vision: Manual | Dynamic" and, in Dynamic, "Ambient light: Bright | Dim |
  Dark" (game master only, ember). Existing maps stay Manual and Bright, and a Manual map
  draws exactly the fog as before.

### Dynamic vision on the board (vision phase F1b)
- Pure rules live in `src/lib`: `vision.ts` (light and perception), `visionInputs.ts` (rows to
  rules, token modes, counter), `visionPaint.ts` (masks per role), each with tests.
- **Vision toolbar group** (game master only, ember, only on a Dynamic map): "View as" (DM or one
  player), "Preview vision" (what the selected token perceives, any token), "Show lighting" and
  a counter such as "2 tokens with vision" (ember with a title when player tokens have no
  character linked). Only one tool is active at a time; Esc or Stop returns to the DM view.
- Players see the fog first, then what their character perceives (memory, gray, dim). Tokens
  they do not see are not drawn; allies show dashed; Tremorsense shows a pulsing ring only.
- Dynamic vision is drawn in the browser; tokens in revealed fog cells still reach the player's
  browser. Keep a creature hidden (not visible to players) when it must stay secret.

### Lights and vision marks (vision phase F2)
- **Lights tool** (game master only, ember, in the `Vision` toolbar group). On a Manual map the
  group shows a muted `Lights` button and the line "Lights need Dynamic vision. Turn it on in Map
  settings, under Vision."; clicking it opens Map settings. On a Dynamic map `Lights` opens the
  lights panel in the side column: Candle 5/5, Torch 20/20, Lantern 30/30, Light spell 20/20,
  Daylight 60/60 (bright/dim ft), Darkness (radius, magical) and Custom (`Bright (ft)`,
  `Dim (ft)`). `Place light` then "Click a cell to place the light. Esc to cancel."; each light
  can be moved or removed from the list. Light markers show only on the game master's own view
  (never in "View as" or "Preview vision").
- Sunlight over the whole map is the map's `Ambient light: Bright`; a Daylight light is the
  60 ft spell, not a global light. Magical darkness beats any light and Darkvision inside it.
- **Token marks** in the token's Vision panel: `Light` (Off or a preset) and `Flying` for the game
  master and for the owner of an unlocked token; `Invisible` and `Ethereal` for the game master only
  (ember block). A token hidden from players never lights anything for players. Combat `Blinded`
  makes a token perceive only its own cell (and Blindsight).
- Players only receive the lights that reach a cell the fog has already revealed. The light's name is
  a game master note kept in a separate table players cannot read.
- Vision ranges are circles (Euclidean), not squares: 60 ft of Darkvision is a disc of radius 12
  squares, with a soft edge. Players' browsers still receive an invisible token's row; hide it from
  players to keep it secret.

## What's in the prototype

- Google login, campaigns with DM/Player roles.
- The DM uploads a map (image) and **calibrates the grid by dragging a
  rectangle over 3×3 squares already printed on the map** (the "Calibrate
  grid (3×3)" button). The app divides the dragged width/height by 3 to
  find the cell size in pixels (D&D 5.5e default = square grid, 1 cell =
  5 feet) and uses the corner of the drag to compute the grid's offset — so
  the lines fall exactly on the grid drawn in the map art, even if it
  doesn't start at the image's corner (0,0). Total columns/rows are derived
  from the image's real size, not typed in by hand.
- Fog of war: the DM paints revealed/hidden cells; players only see the map
  and tokens inside revealed cells.
- Customizable tokens (color or custom image) for players/monsters/NPCs,
  draggable with automatic **snap-to-grid** (always aligns to the nearest
  cell, respecting the calibration above) and a **lock** the DM toggles per
  token — locked, only the DM can move it; unlocked, the owner can too.
- **The DM's hidden layer**: when creating a token (or later, via the 👁/🙈
  icon that appears on hover), the DM can mark it as not visible to
  players — useful for traps, hidden monsters, or notes on the map. It's a
  real restriction (RLS), not just visual: players don't even receive the
  token's row via the API/Realtime, not just "hidden on screen."
- **Smart character sheet**: it opens in play mode, where every rollable
  value (ability checks, saving throws, skills, initiative, attacks, spell
  attack, death saves) is a button that calls `roll_dice` and shows up in the
  table log. A Normal/Advantage/Disadvantage selector resets after a d20
  roll; Shift-click rolls with advantage and Alt-click with disadvantage. The
  `Secret` checkbox makes the roll GM-only and the `Show math` switch shows
  how each value is computed. Quick controls (Damage, Heal, Temp HP, death
  saves) save only the columns that changed. The `Edit` button opens the
  sectioned edit form, which saves only the fields you changed, so it does not
  undo concurrent changes made in play mode. The sheet updates in real time.
  The armor class is computed from equipped items plus the `Armor class
  adjustment` field. Spells (with slots and a `Cast` button that picks the slot
  level, spends it atomically and posts a message to the table log) and
  equipment are picked from the compendium; `Spell notes` and `Equipment
  notes` stay as free text. The roll modifier is computed in the browser, so a
  player could roll with a wrong bonus; the log always shows the full
  expression, so the GM sees what was used.
- **Character sheets in D&D format**: any member creates their own; the DM
  can also create one (with or without an owner yet — it can be assigned
  later, right from the sheet). Each sheet is only visible and editable by
  its owner and the DM — the campaign's other players can't see it, either
  in the listing or by hitting the direct link.
- **Admin panel** (`/admin`, the link only shows up for site admins):
  uploads a `.md` file (book, adventure, or other), lists the documents, and
  edits the content directly in a textarea (saves back to Storage), renames,
  reclassifies, or deletes.
- **Structured compendium** (`/compendium` for any member to browse and
  search; `/admin/compendium` for the site admin to import): monsters,
  spells, and items in their own tables (`compendium_monsters`,
  `compendium_spells`, `compendium_items`), not just raw Markdown anymore.
  The admin picks a **pack**, pastes (or uploads) a JSON file, checks a
  **preview** and then confirms: upsert by `slug`, so reimporting doesn't
  create duplicates (see "Importing" below). The database already
  ships with a broad subset of the **SRD 5.2 (CC-BY-4.0)** preloaded;
  `app/supabase/seed-data/*.json` has the full catalog (331 monsters, 339
  spells, 333 items) ready to import into the SRD pack whenever you want to
  fill in the rest. The item seed was cleaned: the 107 plain-slug duplicates
  of `srd_*` items were removed. Importing through `/admin/compendium` is an
  upsert by slug and never deletes the plain duplicates; only the migration
  `20261115120000_compendium_items_dedupe.sql` removes them from an existing
  database. The spells that are missing from
  production (`seed-data/spells.json`) must be imported the same way, because
  the sheet's spell picker only offers what is in the compendium.
- **Tokens follow D&D size rules**: when creating a monster/NPC token, the
  DM picks the creature's size (or links it to a compendium monster, which
  fills it in automatically) and the token occupies 0.5×0.5 (Tiny), 1×1
  (Small/Medium), 2×2 (Large), 3×3 (Huge), or 4×4 (Gargantuan) cells — the
  rule is enforced by a database trigger, not just in the UI. Every token is
  round (already was). Tiny tokens are centered in their cell instead of
  pinned to the corner.
- **Maps of any size**: the grid was never locked to 20×20 — it was always
  derived from the image's real size. What changed is that a map is now born
  with columns/rows already calculated from the uploaded image (instead of
  the table's fallback value), so the settings screen no longer shows an
  incorrect "20×20" before the first calibration.

## Table log

A side panel ("Table log") on the campaign page and on the board shows the
campaign's log in real time. Any member types a message or a roll and everyone
who is allowed to see it gets it immediately. History is stored and loaded in
pages of 50 messages ("Load older"). The panel can be closed and remembers that
per browser. The DM also has a "Clear log" button.

Commands:

| Input | Effect |
|---|---|
| plain text | Public message |
| `/r <expression>` or `/roll <expression>` | Public roll |
| `/gr <expression>` | Secret roll: only the roller and the DM see it |
| `/w <name> <text>` | Whisper to a member; the DM does not see whispers between players |

The name in `/w` is matched against the members' display names (the longest
full name that fits wins, otherwise a first name that belongs to exactly one
member). There are also quick buttons for d4, d6, d8, d10, d12, d20 and d100.

Dice expression grammar:

| Form | Example | Meaning |
|---|---|---|
| Dice | `2d6`, `d20` | N dice with X sides, N defaults to 1 |
| Constant | `+5`, `-1` | Added or subtracted |
| Sum of terms | `1d20+2d4+3` | Any mix of dice and constants |
| Keep highest | `2d20kh1`, `4d6kh3` | Advantage, ability score generation |
| Keep lowest | `2d20kl1` | Disadvantage |
| Label | `1d20+5 # Stealth` | Free text after `#` |

Limits: at most 100 dice per term, 2 to 1000 sides, constants up to 10000, at
most 20 terms, and an expression of at most 200 characters. Messages are at
most 2000 characters. Out-of-range input is rejected with an error below the
input field. Not supported: exploding dice, rerolls, success counting,
parentheses and multiplication.

How it is enforced:

- Rolls are made by the database. The client sends only the parsed terms to
  the `roll_dice` function, which re-validates them, draws each die with
  `gen_random_bytes`, builds the canonical expression and inserts the row. The
  roll shows up as soon as the call returns; the realtime copy is dropped as a
  duplicate by id.
- Clients can insert only plain messages, and only the columns `campaign_id`,
  `author_user_id`, `kind`, `body`, `visibility` and `recipient_user_id`. They
  cannot set `id`, `created_at` or `roll`, and cannot update or delete rows, so
  a roll cannot be forged through the API.
- Reads follow RLS: `public` for every member, `gm` for the author and the DM,
  `whisper` for the author and the recipient. Realtime respects the same rules.
- The DM clears the whole log through the `clear_chat_log` function (there is
  no DELETE policy). It also removes whispers the DM cannot read.

Source: `src/lib/dice.ts`, `src/lib/chat.ts`, `src/lib/useCampaignChat.ts`,
`src/components/chat/`, and the migration
`supabase/migrations/20261112120000_chat_messages.sql`.

## Testing

```bash
npm test            # unit tests (Vitest): dice, chat and the sheet rules
npm run typecheck   # tsc --noEmit
```

Database tests (pgTAP: 38 assertions for `chat_messages`, `roll_dice` and
`clear_chat_log`, 30 for the `characters` smart sheet columns, constraints and
RLS, 6 for the immutable `characters.campaign_id` and 89 for the spells,
items and slots tables, `armor_class_adjust`, and the slot functions) run
against a local Supabase stack and need Docker:

```bash
npx supabase start
npx supabase db reset
npx supabase test db
```

Browser tests (Playwright, `e2e/`) open the real app as game master and as player
on the local stack:

```bash
npx supabase start -x studio,mailpit,logflare,vector,supavisor,edge-runtime,imgproxy
npx playwright install chromium   # once
npm run test:e2e                  # Node 22 or later
```

They reset a test campaign (`e2e/seed.ts`, two users, two maps, the SRD
compendium) and build the app with the addresses of the local stack, whatever
`.env.local` says, so they never reach production. Google login does not work on
the local stack; `e2e/session.ts` signs the test users in. To look around by hand,
run `npx tsx e2e/seed.ts --books` and see `e2e/ids.ts`.

CI (`.github/workflows/ci.yml`) runs the type check, the unit tests, the pgTAP
tests and the browser tests.

## Adventure package validator (phase A1)

Local-only tooling for the adventure and Book package format
(`docs/adventure-templates/`, spec `docs/superpowers/specs/2026-12-02-aventuras-books-design.md`).
The CLI touches no database, no Supabase and no network. The installer (phase A2) is described in
the next section.

```bash
npm run adventure:validate -- path/to/adventure.dndmod
npm run adventure:validate -- path/to/unzipped-folder
npm run adventure:validate -- ../docs/adventure-templates   # JSON files only, images not checked
```

Options: `--lang en|pt` (message language, default `en`), `--json` (machine-readable output),
`--no-warnings`. Exit code: `0` no errors (warnings do not count), `1` validation errors,
`2` unreadable input or bad usage. Each problem prints as
`ERROR adventure.json scenes[1].grid.cols: expected 15 columns ... (code grid_cols)`.

Code lives in `src/lib/adventures/`: `schemas.ts` (strict Zod mirror of the JSON Schemas),
`validate.ts` (cross-field checks: unique keys, scene/encounter/token/section references, grid
formula via `gridDimsFor`, token footprint, fog bounds, slug prefixes against
`compendium_prefixes`, image files vs `assets`, size limits, no monster HP in the file, external
URLs), `zip.ts` (`.dndmod` reader on `fflate`, with size and path guards), `imageInfo.ts`
(PNG/JPEG/WebP header reader) and `nodeLoader.ts` (CLI). Tests: `npm test`
(`src/lib/adventures/*.test.ts`) run the docs example through both Zod and the JSON Schemas (`ajv`).
Format rules: single map per scene, square grid only, Book is read-only, slug prefix `bk_`.
Never commit real book content; `*.dndmod` is git-ignored.

## Adventure installer (phase A2)

The game master opens `/campaigns/{id}/adventures/install` (also linked from the maps section and
the first-session checklist), picks a `.dndmod`, and the browser validates it with the A1 code.
The page then previews what will be created (scenes with grid and fog, visible and hidden tokens,
monsters found or missing in the compendium, Book links that do not resolve, and the diff against
what is already installed). Errors block the Install button; warnings do not. On confirm it
hashes the images, uploads them to the private `adventure-assets` bucket, and calls the
`install_adventure` RPC.

- Migration: `supabase/migrations/20261221120000_adventures_install.sql` (rollback in its header).
  Deploy rule: apply it by hand to production as a single file, after review. Never automatically.
- **Missing compendium report.** After a file or library item is validated, the page asks the compendium (with
  the game master's own session, so RLS decides what counts) about every slug the package references:
  `monster_slug` of tokens and reinforcements, and `[[kind:slug]]` links in any text (scene notes, pins,
  encounters, Book, handouts), covering monsters, spells, items and the 24 generic categories. Pure collection and
  formatting in `src/lib/adventures/compendiumRefs.ts` (tests in `compendiumRefs.test.ts`), queries in
  `installClient.ts` (`loadRefStatuses`, chunks of 100), UI in `MissingCompendiumReport.tsx` (grouped by
  category, where each is used, "Copy list"; a green notice when nothing is missing). It never blocks Install:
  `install_adventure` only warns (`monster_missing`, `monster_pack_not_in_campaign`). The CLI does the same
  offline with `--compendium-slugs slugs.json` (see `docs/adventure-templates/README.md`).
- Maps and tokens of an installed adventure use signed URLs (1 hour, refreshed every 50 minutes).
  `maps.visible_to_players` hides a scene and everything on it from players; the game master
  toggles it in the map page. Installed scenes start hidden except the starting one.
- Reinstalling the same slug is additive by `key`: it never deletes, moves, re-hides or changes
  fog of anything. A scene the game master deleted is not restored.
- Versions are compared as integers (1.10.0 is newer than 1.9.0). An older file only adds new
  keys and warns `version_downgrade`; it never replaces the Book or the adventure details. A Book
  slug owned by another install of the campaign is refused.
- Hiding a map is not retroactive for a player who already loaded it: the player's board checks
  the map again when the tab regains focus and shows a friendly message when it is gone.
- Do not delete rows of `adventure_installs` to reset an adventure: that erases the idempotency
  memory and the next install recreates everything.
- The database repeats the structural validation (`adventure_validate`); it does not lint Markdown
  links, the browser validator does.
- "Set up combat" on an installed map adds every monster, hidden ones included. The combat panel
  shows an ember warning about it.
- Pure logic: `src/lib/adventures/install.ts` (tests in `install.test.ts`); browser I/O:
  `installClient.ts`. pgTAP: `supabase/tests/adventure_install.test.sql` embeds the docs example
  (a Vitest guard fails if it drifts from `docs/adventure-templates/`).

## Adventure library

The site owner uploads an adventure package once; every game master can then install it in any
campaign from a list, without sending the file again, including campaigns that are already
running (installing stays additive and idempotent, see the installer above).

- Owner: `/admin/adventures` (linked from Admin). Pick a `.dndmod` or `.zip`; it is validated in the
  browser with the A1 code and previewed before anything is saved. Sending a new version of the
  same slug replaces the file and the row. Each adventure has Details (scenes, monsters, Book
  outline) and a Remove button with inline confirmation. Removing does not touch campaigns that
  already installed it. The page warns that every game master can install and download what is in
  the library.
- Game master: `/campaigns/{id}/adventures/install` shows the library first. Each row says whether
  it is installed in this campaign, installed in the same version, or has a new version. Install
  downloads the package with your own session, checks it against the library entry (hash, slug,
  version), validates it and shows the same preview as a file. "Or upload a file" stays below.
- Migration: `supabase/migrations/20261222120000_adventure_library.sql` (rollback in its header).
  Deploy rule: apply by hand to production as a single file, after review. It only adds a table
  (`adventure_library`), a private bucket (`adventure-library`, 300 MB, zip only), their policies and
  one SECURITY INVOKER helper. `install_adventure` and its policies are untouched.
- Permissions: only a site admin writes. A site admin or the game master of at least one campaign
  reads the table (the invite gate is explicit in `adventure_library_reader()`); a package object is
  readable only when a library row points at it. Players who are not game masters anywhere, people
  without a campaign, revoked users and anon read nothing. Any game master downloads every package,
  personal-copy ones included. Today only the owner creates campaigns, so game masters are the owner
  and the masters of older campaigns; reopening campaign creation widens that. A future
  `shared_with_gms` column could restrict a package to chosen masters (not implemented).
- The bucket limit is 300 MB but the Supabase project-wide upload limit (50 MB locally in
  `config.toml` and on the free plan) also applies: raise it for packages with large maps.
- Pure logic: `src/lib/adventures/library.ts` (tests in `library.test.ts`); browser I/O in
  `installClient.ts` (`loadFromLibrary`, `saveToLibrary`, `removeFromLibrary`). pgTAP:
  `supabase/tests/adventure_library.test.sql`.

## Real-time (Supabase Realtime)

`Board.tsx` opens one channel per map (`board:{mapId}`) via `postgres_changes`
on the `tokens` (filtered by `map_id=eq.{mapId}`) and `maps` (filtered by
`id=eq.{mapId}`) tables. No custom WebSocket server — it's Supabase's
Realtime, respecting the same RLS policies already in place (a client only
receives events for rows it would be allowed to `select`). Both tables had
to be added to the `supabase_realtime` publication (migration
`20260916161500_enable_realtime_maps_tokens.sql`).

- Creating/moving/locking/unlocking/deleting a token propagates to the rest
  of the table instantly.
- Painting fog propagates (debounced 600ms so it doesn't flood on every
  dragged pixel).
- The character sheet uses a channel `character:{id}:{random suffix}` on
  `characters` (UPDATE filtered by `id`, plus DELETE), with the same random
  topic suffix as the table log. The sheet shows "Connecting...", "Live" or
  "Reconnecting..." and refetches the row on reconnect.
- The sheet's spells, items and spell slots use a channel
  `inventory:{characterId}:{random suffix}` on `character_spells`,
  `character_items` and `character_spell_slots` (INSERT and UPDATE filtered by `character_id`; DELETE
  events cannot be filtered by column, so they are checked against the rows in
  memory), and refetch the three lists on reconnect. Realtime DELETE events expose only
  the primary keys of deleted rows to any authenticated subscriber (a known
  Supabase limit; the same goes for the other channels).
- The table log uses a second channel, `campaign:{campaignId}:{random suffix}`, on
  `chat_messages` (INSERT filtered by `campaign_id`, plus DELETE). The topic
  gets a random suffix per hook instance because the browser Supabase client
  is a singleton and `channel(topic)` returns an existing channel with the
  same topic; after navigating between pages the old channel is still
  leaving and would be reused without ever subscribing. `postgres_changes`
  does not depend on the topic name. On reconnect it replaces the list with
  the latest page, so a log cleared while offline disappears. The panel shows
  "Connecting...", "Live" or "Reconnecting...".
- A "● Live"/"Connecting..." indicator at the top of the board shows the
  connection state.
- While you're dragging a token, an echo UPDATE of your own previous move on
  that same token is ignored so it doesn't fight the drag in progress
  (`draggingIdRef`).

## Known limitations (next steps)

- Deleting a campaign leaves its files behind in Storage (buckets `maps`, `tokens` and
  `adventure-assets`). The storage delete policies check `is_campaign_dm` / `is_campaign_member`
  of the campaign in the file path, which stops working once the campaign row is gone, and
  removing the files first could leave a campaign without images if the row delete then fails.
  So the client does not clean up; a server-side job (service role) that removes the
  `{campaign_id}/` prefix of each bucket is the proper fix.
- Invite-only access, known limits (informational): the `maps` and `tokens` storage
  buckets are public, so image URLs work for anyone who has the URL; the Realtime
  broadcast channels have no auth of their own; the proxy calls `has_site_invite`
  once per request (no cache); a removed invite keeps the refresh token valid until
  the proxy signs the user out, but RLS already blocks every read and write; and
  the production Auth settings (Email and Phone off, Confirm email) are a manual
  step in the dashboard, not part of the migration.
- Campaign invite is just the UUID pasted by hand (no link/email).
- The sheet's race, class, background and skills are still typed by hand, not
  picked from a compendium list (spells and items are picked from it).
- Only the GM creates a token (a player can move/edit their own, not create
  a new one); there's no delete-token button yet (Realtime already handles
  DELETE, the UI just needs to catch up).
- No cursors/presence ("who's online now") or an indication of who's
  dragging what.

## Book tab (phase A3)

The game master reads the Book of an installed adventure beside the map. Read only; there is no
migration: it reads the tables the installer already fills (`books`, `book_sections`,
`adventure_objects`, `adventure_installs.assets`), which only the game master of the campaign can
read (policies `dm manages ...`, proved by `supabase/tests/adventure_install.test.sql`).

- **Game master only, nothing for players.** The map page asks for the Book only when the user is
  the game master and passes `book` to `MapTable`; for a player nothing is queried and the tab, the
  panel and the scene notes do not exist. "View as player" (dynamic vision) unmounts them too, so
  the screen matches a player's. With the Book tab open the side column widens to 28rem from xl.
- Tab `Book` (`components/vtt/book/BookPanel.tsx`): search (prefix match on `book_sections.search`,
  `/` focuses it), "For this scene" (sections with the scene key of the open map, plus the one the
  scene names), a collapsible index by level, and a reader with Previous and Next. A book selector
  appears when the campaign has more than one.
- Blocks (`BookBlockView.tsx`): `markdown` through `CompendiumMarkdown` with `bookLinks` (the Book
  parser also accepts `[[scene:key|Text]]`, `[[encounter:key|Text]]` and `[[section:key|Text]]`; HTML
  stays text; elsewhere those links stay plain text), `read_aloud` in a box, `image` through a
  one hour signed URL of `adventure-assets` (click to enlarge, Esc closes), `handout` as a card. There
  is no "Show to players" and `shareable` is ignored: sharing, prepared encounters and `book_shares`
  are phase A4.
- Links: compendium links open the Compendium tab; `section` opens the section; `scene` goes to the
  map of that scene or says "Not installed" when the game master deleted it; `encounter` says
  prepared encounters are not available yet.
- "Send to table log": publishes the read-aloud text as a public chat message of the game master
  (links and formatting become plain words, so a monster link is not clickable for players). Over
  2000 characters (the chat limit) it is refused with a notice and nothing is sent.
- "Scene notes" (Table tab, game master): Intro, Purpose, Outcomes and the pins of the scene from
  `adventure_objects.gm_data`, each with "Open in Book" when it names a section. Pins have no layer
  on the board yet.
- Pure logic with tests: `lib/adventures/book.ts` (outline, scene sections, snippets, log text),
  `sceneGm.ts`, queries in `bookQuery.ts`.
- What a player can read of the compendium (monsters included) is audited in
  `docs/superpowers/specs/2026-12-03-auditoria-spoilers-compendio.md`.
