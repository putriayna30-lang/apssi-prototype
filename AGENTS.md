<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- ## Database & Migrations
- Database backend menggunakan Supabase PostgreSQL pribadi (eksternal).
- GitHub Copilot / Developer DIPERBOLEHKAN dan DIANJURKAN membuat script migrasi SQL langsung di `supabase/migrations/` atau script SQL mandiri.
- Semua tabel baru harus menerapkan Row Level Security (RLS) ketat dengan policy berbasis `auth.uid()`, relasi keanggotaan klub (`club_members`), atau relasi wali (`player_links`).
- Fungsi-fungsi sensitif harus menggunakan `SECURITY DEFINER` dengan `SET search_path = public`.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->


<!-- PROJECT ARCHITECTURE & COPILOT GUIDELINES -->
## Database & Migrations
- Database backend menggunakan Supabase PostgreSQL pribadi (eksternal).
- GitHub Copilot / Developer DIPERBOLEHKAN dan DIANJURKAN membuat script migrasi SQL langsung di `supabase/migrations/` atau script SQL mandiri.
- Semua tabel baru harus menerapkan Row Level Security (RLS) ketat dengan policy berbasis `auth.uid()`, relasi keanggotaan klub (`club_members`), atau relasi wali (`player_links`).
- Fungsi-fungsi sensitif harus menggunakan `SECURITY DEFINER` dengan `SET search_path = public`.

## Migrated Application Structure
- Framework: TanStack Start v1 (file-based routing di `src/routes/`, server functions di `createServerFn` atau direct Supabase client).
- Role & Permission: Otorisasi dilakukan via tabel `public.user_roles` dan `public.club_members` (bukan dari switcher role UI demo).
- Privasi Pemain: QR Passport hanya memuat token acak `BOLAID:P:<token>`, tidak boleh memuat NIK/data pribadi.
- Multi-tenancy: Pemain dan sesi latihan terikat pada `club_id` milik klub (`public.clubs`).


## Migrated application structure

- Keep the BolaID prototype in TanStack Start file-based routes with shared page, shell, and fixture modules under `src/`; this preserves the archive's route behavior without introducing an unverified data service.
- Organizer access comes only from `public.user_roles` (role `organizer`), checked in RLS via `has_role`; the demo role switcher never grants permissions, so it cannot be used to escalate.
- Match check-ins are written only through the `check_in_player` security-definer function, which validates organizer role, passport token, roster membership and duplicates atomically; clients have no direct insert rights.
- Football Passport QR codes encode only `BOLAID:P:<random token>`, never personal data, so a photographed passport leaks nothing beyond a revocable token.
- Coach access comes only from `public.user_roles` role `coach`, checked via `is_coach` (text comparison, so it works in the same migration that added the enum value); assessments and AI plans are readable and writable only by coaches.
- AI development plans are generated in `src/lib/coach.functions.ts` from `buildPlanInput`, which sends only scores, name-redacted notes, category, age, position and attendance counts; player names, Football IDs, teams and passport tokens never leave the app.
- New players are created only through the `register_player` security-definer function, which validates input and generates the Football ID from a sequence.
- SSBs live in `public.clubs`; `players.club_id` and `training_sessions.club_id` are filled from `team` by a trigger, so existing writers that only set `team` stay correct.
- Parent and player portals read real data only through `public.player_links` (relation `parent`/`self`, assigned by admins, no client writes) via `is_linked_to_*` security-definer helpers; unlinked or signed-out visitors see the labelled demo fixtures.
- Schema changes made in `supabase/migrations/` (private Supabase via Copilot) must also be applied to Lovable Cloud through the Lovable migration tool (recorded in `drizzle/migrations/`); otherwise generated types drift and the preview breaks.
- Render APSSI membership cards through one shared two-sided component and export only in the browser; this keeps coach/admin cards consistent and avoids server-only dependencies.
- KTA design previews are explicitly labelled and never fabricate verification tokens, expiry dates, or membership; production QR requires a separately issued random token.
