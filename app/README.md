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

## Data model (Supabase)

Applied directly to the Supabase project and mirrored in `supabase/migrations/`
in this directory (to reapply: `supabase link --project-ref xmmuneqqylatynfogids && supabase db push`).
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
  dice, death saves, attacks, spellcasting (ability/DC/bonus/spells),
  proficiencies and languages, equipment, features and traits, and the 4
  personality fields (traits, ideals, bonds, flaws).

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

**Note:** the `db/schema.sql` at the repo root is the compendium's full
schema (monsters/spells/classes) and hasn't been applied to this Supabase
project yet — `characters` here is a simplified, independent version (loose
fields: race/class/ability scores/HP/free-text notes), not yet linked to the
compendium. Unifying the two is the natural next step once the guided
Character Builder comes into play.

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
  The admin pastes (or uploads a file with) a JSON array at a time — upsert
  by `slug`, so reimporting doesn't create duplicates. The database already
  ships with a broad subset of the **SRD 5.2 (CC-BY-4.0)** preloaded;
  `app/supabase/seed-data/*.json` has the full catalog (331 monsters, 339
  spells, 440 items) ready to paste into this screen whenever you want to
  fill in the rest.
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
- A "● Live"/"Connecting..." indicator at the top of the board shows the
  connection state.
- While you're dragging a token, an echo UPDATE of your own previous move on
  that same token is ignored so it doesn't fight the drag in progress
  (`draggingIdRef`).

## Known limitations (next steps)

- Campaign invite is just the UUID pasted by hand (no link/email).
- Only the GM creates a token (a player can move/edit their own, not create
  a new one); there's no delete-token button yet (Realtime already handles
  DELETE, the UI just needs to catch up).
- No cursors/presence ("who's online now") or an indication of who's
  dragging what.
- The character sheet doesn't have Realtime yet (only the board does) — it
  can be added the same way (a channel per `character:{id}`) when it makes
  sense.
- The sheet still isn't linked to the compendium (see note above) — race/
  class/background/skills/spells are typed by hand, not picked from a list.
