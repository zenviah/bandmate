# Bandmate

Bandmate makes it easier to roster band members and choose songs. It is designed for church music teams.

It is a desktop app built with Electron, React and SQLite. The UI reaches data only through an interface layer, so a web version can later swap in an HTTP backend without changing the UI.

## Features

- **Projects:** each project is a single `.bandmate` file. Create one or open an existing one from the start screen, which also lists recent projects. Changes are saved straight away.
- **Members:** each band member has a name and a _frequency_ (a plain number for how often they'd like to play). They also have the roles they can perform (instruments, vocals, sound, …), each with a _proficiency_ number.
- **Roles:** new projects start with common roles, which you can rename or delete, and you can add your own.
- **Songs:** each song has a title, an optional artist/author and lyrics. You can attach files such as chord charts. Attachments are stored inside the project file. Open them with your system's default app, or save a copy.
- **Events:** events are one-off or repeating: daily, weekly on chosen days, or monthly on a day of the month, the nth weekday or the last weekday. A repeating event can have an end date.
- **Event dates:** each date of an event has:
  - a **lineup**: members and their roles, and one person can cover several roles, e.g. Vocals + Acoustic Guitar;
  - an ordered list of **songs**;
  - **notes**.

  You can skip individual dates and restore them later.

- **Upcoming:** shows every event's dates from today onwards, with who is rostered and how many songs are chosen.

## Getting started

Requires Node.js 22.12 or newer. The repo pins Node 24 in `.nvmrc`; Node 24 matches the Node bundled inside Electron 45.

```bash
nvm use          # picks Node 24 from .nvmrc (run `nvm install 24` once if needed)
npm install
npm run dev      # starts the app with hot reload
```

The Electron binary is downloaded the first time the app runs.

| Script                                            | What it does                                                    |
| ------------------------------------------------- | --------------------------------------------------------------- |
| `npm run dev`                                     | Run the app in development mode (hot reload for the UI)         |
| `npm start`                                       | Run the production build (`out/`)                               |
| `npm run build`                                   | Typecheck, then build main, preload and renderer into `out/`    |
| `npm run typecheck`                               | TypeScript checks for the Node side and the web (renderer) side |
| `npm run lint`                                    | ESLint, including the architecture and styling rules below      |
| `npm test`                                        | Unit and integration tests (Vitest, in-memory SQLite)           |
| `npm run test:e2e`                                | Build, then drive the real app with Playwright                  |
| `npm run db:generate`                             | Create a migration after changing `src/backend/db/schema.ts`    |
| `npm run build:linux` / `build:win` / `build:mac` | Package installers into `dist/`                                 |

## Architecture

```
React UI (src/renderer) ──calls──▶ BandmateApi           src/shared/api.ts — the contract
                                     ├─ createIpcApi()    desktop: Electron IPC (now)
                                     └─ createHttpApi()   web: HTTP (later)
preload (src/preload)   exposes one function to the page: invoke(method, args)
main    (src/main)      checks the sender, validates args with zod, calls the implementation:
                          ├─ projects, files   desktop-only: native dialogs, files on disk, OS "open"
                          └─ everything else   createDataApi(db) from src/backend
backend (src/backend)   Drizzle ORM + better-sqlite3 services; no Electron imports
```

- **`src/shared`** is the contract that both sides import:
  - `api.ts` is the `BandmateApi` interface.
  - `types.ts` holds the data that comes back.
  - `schemas.ts` holds the zod schemas for every input.
  - `recurrence.ts` holds the recurring-event rules, which the UI uses to preview dates and the backend uses to create them.
  - `apiInputSchemas` in `schemas.ts` _is_ the list of API methods. The IPC client is generated from it, the main process rejects anything not in it, and TypeScript checks that it matches `BandmateApi`.
- **The renderer cannot reach the backend directly.** It runs sandboxed with no Node access. Its tsconfig has no path to `src/backend`, and ESLint blocks imports of `@backend`, `electron`, `better-sqlite3` and `drizzle-orm` there. Components get data through `useApi()` and the TanStack Query hooks in `src/renderer/src/api/queries.ts`.
- **Errors** cross the boundary as `{ ok: false, error: { code, message } }` and are rethrown in the UI as `ApiError`. Failed changes appear as notifications.
- **Data is JSON-friendly** (dates `YYYY-MM-DD`, times `HH:MM`, UUID ids), so the same contract works over HTTP. File contents are `Uint8Array`.

### Project files

- **Format:** a `.bandmate` file is a SQLite database. `PRAGMA application_id` identifies it as Bandmate's, and `PRAGMA user_version` records its schema version.
- **Upgrades:** opening a file from an older version first makes a backup, `<file>.v<N>.bak`, then upgrades it. Files from a newer version are refused with a clear message.
- **Migrations:** these are SQL files generated by drizzle-kit into `src/backend/db/migrations`. They are bundled into the app and applied in order.

To change the schema, edit `src/backend/db/schema.ts`, run `npm run db:generate`, and commit the new SQL file along with its `meta/` snapshot.

### Recurring events

An event stores its start date, an optional start time and a recurrence rule. The rule is `null` for a one-off event.

**When dates are created:** a date row is created the first time that date is listed (`instances.list({ from, to })`). That means there's no horizon to manage, and every date is a real row before anyone adds a lineup, songs or notes to it.

**Skipping:** skipping a date keeps its row, marked as skipped, so it is never generated again.

**Editing an event's schedule:**

- Future dates that no longer fit are **removed if empty**.
- Future dates that no longer fit but already have a lineup, songs or notes are **kept** and marked _off schedule_.
- Past dates are never touched, except when no date in the series has been used yet. In that case the whole series is rebuilt, which makes setup mistakes easy to fix.
- "Today" always comes from the UI, so the rules stay correct when client and server time zones differ.

Dates are handled as calendar days (UTC midnight internally), so time zones and daylight saving never move a date.

### Styling

All visual styling lives in stylesheets:

- **Per component:** a CSS Module (`Component.module.css`) next to each component, referenced by class name.
- **Shared layout:** `styles/layout.module.css`.
- **App-wide rules and variables:** `styles/global.css`.
- **Library tokens:** Mantine's theme (`theme.ts`) only sets primary colour, font and radius.
- **Not allowed in JSX:** inline `style` attributes and Mantine style or layout props (`mt`, `p`, `c`, `gap`, …). ESLint enforces this in the renderer.
- **Allowed in JSX:** props that pick a theme variant (`variant`, `size`, `color`).
- **Specificity:** Mantine's CSS is imported as a cascade layer, so app stylesheets always win.

## Testing

- `npm test` runs:
  - the recurrence rules, including a time-zone independence check;
  - the backend services against an in-memory database: roles, members, songs and attachments, date creation and schedule edits, multi-role lineups, setlist ordering, cascades;
  - project file checks.
- `npm run test:e2e` builds the app and drives it with Playwright. It creates a project, a member with two roles, a song with a file and a weekly event. Then it rosters the member on two roles for a date, adds the song and notes, and closes and reopens the project to check everything was saved.
  - Native dialogs are stubbed, and the test uses a throwaway settings folder via `BANDMATE_USER_DATA_DIR`.
  - A window appears briefly.
  - To test a packaged build instead, set `BANDMATE_E2E_EXECUTABLE=dist/linux-unpacked/bandmate`.
  - Screenshots are saved to `test-results/screens/`.

## Packaging

`npm run build:linux` produces an AppImage in `dist/`.

- **Windows and macOS:** run `build:win` on Windows and `build:mac` on a Mac, or in CI.
- **Native binary:** better-sqlite3 ships prebuilt Node-API binaries, so there is no native rebuild step.
- **Debian package:** add `deb` to the Linux targets in `electron-builder.yml` once `package.json` has an author email.
- **Icon:** add an app icon in `build/`.

## Moving to a web version

1. Add an HTTP implementation of `BandmateApi`, for example `createHttpApi(baseUrl)`, which POSTs `{ args }` to `/api/<method>`. Choose it in `src/renderer/src/main.tsx` instead of `createIpcApi`.
2. Build a Node server that validates requests with the same `apiInputSchemas` and calls `createDataApi()`. It also implements `projects` (a list of projects stored on the server) and `files` (downloads) in a web-appropriate way.
3. Scope the server's storage by project. Ids are UUIDs, so existing `.bandmate` files can be imported without clashes.
4. The backend services run synchronously on better-sqlite3. An async database driver would need `await`s added to them.
5. Optionally switch `createHashRouter` to `createBrowserRouter`.

## Not yet built

These were left out of the first version:

- lineup templates and auto-suggested lineups;
- rostering hints;
- a printable roster;
- moving a single date to another day or time;
- per-song key and notes in a setlist;
- archiving people and songs instead of deleting them;
- attachment previews and drag-and-drop;
- opening `.bandmate` files by double-clicking.

## License

BSD 3-Clause. See [LICENSE](LICENSE).
