# dzy-gym-tracker

An offline-first gym and strength training tracker. Log workouts set by set, build
reusable routines, and watch your lifts and bodyweight trend over time.

Everything is stored locally in the browser with IndexedDB — no account, no server,
no network calls. It installs as a PWA and works with the phone in airplane mode.

## Features

**Logging**
- Start an empty session or launch one from a routine with sets pre-filled
- Log weight, reps and RPE per set; mark warm-up sets so they stay out of your stats
- The previous session's numbers sit next to each set as a target
- Rest timer that starts automatically on set completion, with vibration when it ends
- Reorder exercises mid-session, rename the session, discard or finish it
- An unfinished workout survives a reload or an accidental tab close

**Routines**
- Reusable templates with target sets, reps, weight and rest per exercise
- Start a logged session from any routine in one tap
- Repeat any past workout as a new session

**Exercise library**
- 60 seeded exercises across 8 muscle groups, plus your own custom ones
- Per-exercise personal records: heaviest set, best estimated 1RM, best session volume
- Progress chart per exercise (top set / estimated 1RM / volume) and full session history
- Deleting an exercise that appears in logged workouts archives it instead, so history
  never breaks

**Progress**
- Weekly volume over 4 / 12 / 26 weeks
- Volume and set count broken down by muscle group
- Strength trend for your most-trained lifts
- Training streaks, totals and weekly averages
- "New PR" badges on the session summary when a workout beats your previous best

**Body**
- Bodyweight and body-fat logging, one entry per day, with a trend chart

**Data & display**
- kg / lb toggle — weights are stored in kilograms and converted for display, so
  switching units never rewrites your history
- Light / dark / system theme
- Export your whole log to JSON; import with either merge or replace

## Getting started

```bash
npm install
npm run dev
```

Then open the printed URL. The exercise library seeds itself on first run.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the test suite once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Typecheck only |
| `npm run icons` | Regenerate the PNG app icons from `public/icon.svg` |

## Architecture

```
src/
  db/         schema, IndexedDB wrapper, repositories, seed data
  lib/        units, dates, ids, and the stats engine (volume, PRs, streaks)
  store/      React context holding app state and all mutations
  routes/     one file per screen
  components/ shared UI: charts, modals, pickers, set rows, toasts
  styles/     design tokens and component CSS
```

A few decisions worth knowing about:

- **Weight is stored in kilograms, always.** Unit preference is a display concern
  applied at the UI boundary, so changing it leaves stored data untouched.
- **`dataRef` in the store is the source of truth**, with React state mirroring it.
  Completing a set fires three mutations from one handler (commit weight, commit
  reps, mark complete); reading through a `setState` updater would give all three
  the same pre-batch snapshot and the last write would win.
- **No chart library.** Every chart plots a single measure, so the SVG is
  hand-rolled and categories are carried by direct labels rather than by color.
  There is deliberately no categorical color ramp — one would have to clear
  colorblind-separation checks first.
- **No router, state or icon library.** The app is small enough that these are a
  few dozen lines each, and the offline bundle stays under 70 kB gzipped.

## Testing

```bash
npm test
```

Covers the stats engine (volume, 1RM estimates, PRs, streaks, aggregation), unit
conversion and formatting, the repository layer against a real IndexedDB
implementation, hash-route parsing, and full user flows through the rendered app —
logging a workout end to end, session persistence across a remount, routine
creation, and settings persistence.

## Browser support

Any modern browser with IndexedDB. Private/incognito windows sometimes block it;
the app detects this and says so rather than failing silently.
