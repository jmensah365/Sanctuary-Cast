# Installer proof (step 0, throwaway)

Proves, before any real code exists, that an Electron app with a native module packages into a
per-user NSIS installer that needs no admin rights (ENV-03, step 0 of
[docs/14-mvp-build-plan.md](../../docs/14-mvp-build-plan.md)). Step 11 reuses this setup; delete
this folder then.

What the app checks when it starts: `better-sqlite3` loads inside Electron, a WAL database opens
in the per-user data folder, a row is written and read back, and FTS5 is compiled in (step 6
needs it). It shows PASS or FAIL in a window.

## Get the installer

CI builds it on every push: open the latest **CI** run in the repo's Actions tab, scroll to
**Artifacts**, and download `installer-proof`. It holds the `.exe` and `smoke.json`, which shows
the same check already passed on a clean Windows machine in CI.

## Test on the church laptop

1. Run `sanctuary-cast-installer-proof-…-setup.exe`. Windows SmartScreen may warn because the
   installer is not code-signed yet: choose **More info**, then **Run anyway**. No admin prompt
   should appear.
2. The app opens by itself. A green **PASS** line means the proof worked. Send a screenshot.
3. Uninstall from **Settings > Apps** when done.

## Notes

- `npmRebuild` is off: `better-sqlite3` 13 ships Node-API prebuilds for `win32-x64`, which load
  in Electron without a C++ toolchain. If a later native module lacks prebuilds, turn it back on
  (CI's `windows-latest` has the build tools).
- Build locally on Windows: `pnpm install`, then `pnpm spike:installer`. Output is in `release/`.
