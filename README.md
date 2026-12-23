# habits · calm habit tracker

Build good habits and avoid bad ones, one day at a time. Same calm, minimal style as `expenses`, with its own emerald identity.

## Features

- **Habits CRUD with categories**: name, Lucide-icon category, type, choosable color (defaults to the category color, never random), optional chained next habit.
- **Two habit types**: `build` (success = doing it, e.g. "Make the bed") and `avoid` (success = not slipping, e.g. "No energy drinks"). Copy, icons and reports differ ("times done" vs "clean days").
- **Counter mode**: optional daily goal (`target_count` + `unit`, e.g. 8 glasses). Stepper, quick +1 for unambiguous counters, and explicit completion.
- **Streaks per habit**: flame + count + best, freeze earned every 2 straight days, today pending, rest days skipped.
- **Chaining**: each habit has one optional `next_habit_id`. Marking a habit auto-opens the next one. Cycles (A→B→A) rejected in UI and DB.
- **Flashcards with swipe**: big card per habit, drag right = done, left = missed (framer-motion). Buttons + `←/→` keyboard + mouse support. Counter adds `↑/↓`.
- **Reports**: 30-day rate (active days only), current/best streak, editable month heatmap (click a day: done → missed → clear), bar/pie toggle, global overview.
- **Auth & settings**: email + Google (Supabase), ES/EN dictionaries, light/dark toggle, danger zone (reset streaks, delete account).
- **PWA**: installable manifest + emerald icons + minimal service worker.

## Stack

Next.js (App Router + TypeScript) + HeroUI v3 + Tailwind v4 + lucide-react + framer-motion + Supabase (Auth + Postgres + RLS) + Server Actions only (no API routes).

## Getting started

Use Node.js 22.18.0 (`.nvmrc`) and npm. Install the locked dependency tree with `npm ci`. Inter is bundled by `@fontsource-variable/inter` under the [SIL Open Font License](public/inter-license.txt). Builds do not download fonts.

1. Copy env and fill in your Supabase project:
   ```bash
   cp .env.example .env.local
   ```
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
2. For a new database, run `supabase/schema.sql` in Supabase → SQL Editor (profiles, habit_categories, habits, habit_logs, RLS, anti-cycle trigger, seed categories, `delete_my_account()`).
   Apply the SQL files in `supabase/migrations` in timestamp order for a new installation. For an existing project follow the [migration and rollout checklist](docs/RESULTADOS_FASE_3.md). Enable `HABITS_PHASE3=1` on the server after installation and activate accounts individually. The [routine editor](docs/RESULTADOS_FASE_4.md) requires the phase 4 migration.
3. Enable email and optionally Google in Supabase Auth. Set the site URL, then allow the exact `/auth/callback` URL on each origin, including `http://localhost:3000/auth/callback` for development. Keep the default confirmation and recovery links that honor the redirect URL. Open each email link in the same browser that requested it so the PKCE verifier is available. Use only the public client key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Install and run:
   ```bash
   npm ci
   npm run dev
   ```
   Open http://localhost:3000.

## Routes

| Route | What |
|---|---|
| `/` | Landing (redirects to `/hoy` when signed in) |
| `/login`, `/registro` | Sign in, registration, resend and password recovery |
| `/auth/callback`, `/auth/reset` | Session exchange and new password |
| `/hoy` | Today's active habits + flashcard runner |
| `/habitos` | Habits and categories CRUD |
| `/informes` | Date filters, historical edits, habit and routine comparisons, CSV and JSON exports |
| `/ajustes` | Profile, language, theme, danger zone |

## Day rules

- A day closes at local midnight. Activated accounts use the configured profile time zone. Other accounts use the device time zone from the `user-tz` cookie and a location header as a fallback. Each entry keeps its local calendar date.
- Active weekdays use ISO numbering (Monday 1 to Sunday 7). Future dates, rest days and days before a habit starts are read-only.
- Daily goals count missing past entries as missed. Weekly and monthly goals evaluate only closed periods with eligible days. See [guided schedules and reminder setup](docs/RESULTADOS_FASE_6.md). Today's pending or partial work is excluded from compliance until resolved. Manual decisions do not replace measured quantities. Averages include recorded partial amounts.
- Skipping a card leaves its entry unchanged. A chain needs every scheduled step on that day. Imported chains use an estimated start. New routines use dated memberships.
- Two consecutive successes earn one protection. A protected failure preserves the streak and still affects compliance. Rest days do not extend or break a streak.
- Daily streaks and records use the full history until a new goal version starts. Older calendar months are fetched separately and must load completely before editing.

### Storage compatibility

Phase 1 uses the existing Supabase schema. A partial measurement is stored as `missed` with the reserved numeric flag `__habits_partial_v1` in `habit_logs.counts`. The storage adapter strips this flag before evaluating counters. Explicit decisions remove the flag. Existing records are left intact because their original intent cannot be reconstructed. Multiple counters retain independent units and no new aggregate measurement is calculated.

### Regression checks

See [results for phases 1 and 2](docs/RESULTADOS_FASES_1_Y_2.md) and the [implementation plan](docs/PLAN_IMPLEMENTACION.md). Vitest covers the calculation rules, components and server actions. Playwright runs Chromium against a production Next.js build with a local Supabase HTTP double. Both suites use synthetic data.

## Quality checks

```bash
npm ci
npm run lint
npm run typecheck
npm run test:unit
npx playwright install chromium --only-shell
npm run build:e2e
npm run test:e2e
```

Keep ports 43100 and 45432 free for Playwright. The isolated build replaces `.next` and points at loopback even if `.env.local` exists. Run `npm run build` again before `npm start` to serve a regular build. GitHub Actions runs the same checks on pushes and pull requests. The workflow needs no Supabase secrets.

The database types in `lib/supabase/database.types.ts` describe the public schema. After changing it, regenerate the types from the intended project and check the JSON adapters in `lib/domain`.

## License

See [LICENSE](./LICENSE).
