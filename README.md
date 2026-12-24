# Field Visits

A phone app for field agents to log shop visits where signal is unreliable. Each visit is saved on the
phone first, then synced to a (fake) server when possible. The list shows today's visits and their sync
status.

Built with Expo, TypeScript, expo-sqlite, NetInfo and Jest.

## Run it

```bash
npm install && npm start
```

Then press `i` for the iOS simulator, `a` for an Android emulator, or scan the QR code with Expo Go.

## Run the tests

```bash
npm test
```

Also available: `npm run typecheck` and `npm run lint`.

## How sync works

1. Saving writes the visit to SQLite as `pending`. Only then is the network used.
2. Unsynced visits are sent one at a time: `syncing`, then `synced`, or `failed` with the reason saved.
3. Failed visits are retried up to 4 times, 1 minute apart. A send with no reply fails after 15 seconds.
4. After that, sync waits for a trigger: app launch, returning to the app, a new visit, tapping
   **Retry**, or the phone getting internet back on mobile data or Wi-Fi.

The connection is read from the phone with NetInfo. Wi-Fi without internet counts as offline.

Only one sync runs at a time. The phone creates each visit's ID and the server ignores IDs it already
has, so sending a visit twice does not duplicate it. Visits left as `syncing` when the app is closed go
back to `pending` on the next launch.

The rules are in `src/sync/syncEngine.ts`, which has no UI, SQLite or NetInfo imports. All SQL is in
`src/db/visits.ts`.

## See a failure and a retry

Use a real phone or an Android emulator, because the iOS simulator has no airplane mode.

1. Turn on airplane mode (and turn Wi-Fi off) and log a visit. It shows **Failed** and "No connection".
2. Tap **Retry**. It fails again, because there is still no connection.
3. Turn airplane mode off. The visit syncs by itself.

With Expo Go, keep the app open while offline: reloading it needs the connection to your computer.

## Tradeoffs

- **`useState` instead of a router:** enough for two screens, but there is no deep linking or back swipe.
- **One Retry button for everything:** it also covers earlier days, but you cannot retry a single visit.
- **No signal shows as `failed`, not `pending`:** simpler, but it can look worse than it is.
- **Fixed retry delays:** easy to follow and test. Many phones reconnecting together would need some
  randomness added.

## Known limits

- Sync only runs while the app is open.
- The fake server keeps visits in memory, so it forgets them when the app restarts.
- Visits cannot be edited or deleted, and earlier days cannot be viewed.
- Cancelling the form discards the typed text without asking.
- The tests cover syncing, not the SQL or the screens.
- The current screens have not been run on Android.
- The database has no migrations yet.

## What I'd do next

1. Connect a real API, and stop retrying visits the server rejects as invalid.
2. Sync in the background.
3. Add tests for the SQL and the form.
4. Keep unfinished forms as drafts.

## AI tools used

Claude Code (Claude Opus 5.6) helped with the plan, code, tests, review and this README.

## TODO: to be written by me

- **TODO: manual test results** (device, OS version, what I tried, what happened)
- **TODO: where I pushed back on the plan**
- **TODO: the one thing I'd change**
