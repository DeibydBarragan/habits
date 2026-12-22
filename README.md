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

1. Copy env and fill in your Supabase project:
   ```bash
   cp .env.example .env.local
   ```
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
2. Run `supabase/schema.sql` in Supabase → SQL Editor (profiles, habit_categories, habits, habit_logs, RLS, anti-cycle trigger, seed categories, `delete_my_account()`).
3. Install and run:
   ```bash
   npm ci
   npm run dev
   ```
   Open http://localhost:3000.

## Routes

| Route | What |
|---|---|
| `/` | Landing (redirects to `/hoy` when signed in) |
| `/hoy` | Today's active habits + flashcard runner |
| `/habitos` | Habits and categories CRUD |
| `/informes` | Per-habit + global reports, editable heatmap |
| `/ajustes` | Profile, language, theme, danger zone |

## Day rules

- A day closes at local midnight. The server uses the device time zone from the `user-tz` cookie and a location header as a fallback. Each entry keeps its local calendar date.
- Active weekdays use ISO numbering (Monday 1 to Sunday 7). Future dates, rest days and days before a habit starts are read-only.
- Missing past entries count as missed. Today's pending or partial work is excluded from compliance until resolved. Manual decisions do not replace measured quantities. Averages include recorded partial amounts.
- Skipping a card leaves its entry unchanged. A chain needs every scheduled step on that day. Its start is estimated from the newest member until independent chains are available.
- Two consecutive successes earn one protection. A protected failure preserves the streak and still affects compliance. Rest days do not extend or break a streak.
- Streaks and records cover the latest 180 local dates. Older calendar months are fetched separately and must load completely before editing.

### Storage compatibility

Phase 1 uses the existing Supabase schema. A partial measurement is stored as `missed` with the reserved numeric flag `__habits_partial_v1` in `habit_logs.counts`. The storage adapter strips this flag before evaluating counters. Explicit decisions remove the flag. Existing records are left intact because their original intent cannot be reconstructed. Multiple counters retain independent units and no new aggregate measurement is calculated.

### Regression checks

Run `npm test` for the R01–R09 scenarios in [the implementation plan](docs/PLAN_IMPLEMENTACION.md). Tests use fixed dates, React in jsdom and simulated Supabase responses. They never write to the configured Supabase instance.

## Scripts

```bash
npm run dev     # develop
npm run build   # production build
npm run start   # serve build
npm run lint    # eslint
npm test        # regression suite
```

## License

See [LICENSE](./LICENSE).
