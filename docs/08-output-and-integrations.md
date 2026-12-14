# Output, rendering, themes and integrations

Everything on screen is described first as a scene (plain data) and then drawn by one React renderer. That keeps outputs consistent, makes themes declarative, and lets the vMix stream output and NDI reuse the exact same pixels.

**Scene model (`output/model`)**

```ts
type Scene = {
  outputRole: 'main' | 'stage' | 'stream' | 'ndi';
  layers: Layer[];              // background, content, attribution, lower-third, overlay
  transition: { kind: 'cut' | 'fade'; ms: number };
  sceneVersion: number;         // monotonic per output role; a renderer never draws a lower one
  liveVersion: number;          // the LiveState.version this scene reflects; used for blackout/clear overrides
};
type Layer =
  | { kind: 'background'; color?: string; mediaId?: string }
  | { kind: 'text'; role: 'verse' | 'lyric' | 'reference' | 'title' | 'attribution'; text: string; box: Box; style: TextStyleRef }
  | { kind: 'timer'; timerId: string; box: Box; style: TextStyleRef }
  | { kind: 'image'; mediaId: string; box: Box };
```

- The stage scene adds the next lyric line, the timer and the clock; the main scene shows only the content.
- Long verses are split into pages by the hidden **layout renderer**, which loads the same fonts and renderer code as the outputs and answers `layout.paginate` over RPC ([ADR 0011](adr/0011-scene-ordering-and-layout.md)). Main has no text layout, so `output/model` never measures text; it takes `pages` from `LiveContent`. Pagination happens when a card is created, a verse is searched, or the theme changes, never on the Go path. Results are cached by content, theme and role. If an output renderer's own measurement disagrees, it shrinks the text to fit, so a page is never cut off.
- Media is referenced by `mediaId` and served from the managed media folder, never by a path from another machine.

**Renderer behaviour that protects the screen**

- **Blackout and clear are local, and stick.** Each output renderer subscribes to the priority topics `operator.blackout` and `operator.clear` and applies them the moment they arrive, before `output/model` rebuilds the scene. Each carries the `liveVersion` it produces; the renderer keeps the override until a scene with at least that `liveVersion` arrives, so a scene that was already in flight (for example from a Go pressed just before) cannot flash the verse back. NFR-03 holds even when the engine worker is busy.
- **No stale scenes.** A renderer never draws a scene whose `sceneVersion` is lower than the last one it drew.
- **Last scene holds.** If a renderer loses its bus connection, it keeps drawing the last scene it had (and shows a small status dot only in the console, never on the output). On reconnect it gets the current scene at once from the retained `scene.updated` topic.
- **Resume.** After a full app restart, the output windows reopen on their displays and draw the restored scene from the `live_state` snapshot once the operator picks "Resume service" (or at once if the snapshot is under 5 minutes old and auto-resume is on).

**Themes (`output/themes`)** are JSON validated by zod: fonts, sizes, colours, text boxes per role, background, transitions, and per-role overrides. Each theme has an optional **attribution slot** that shows `translation.copyright_text` or `song.copyright` in small text where the license requires it. The editor checks **glyph coverage**: a theme's fonts must contain ɛ, ɔ, Ɛ, Ɔ, combining tone marks and every character used in the song library, or the editor shows which characters would render as boxes. The console has a live preview editor. Built-in themes ship as an original set, not copies of any product's look.

**Windows.** Each output role is a frameless, always-on-top `BrowserWindow` on a chosen display, loading the same `outputs` bundle with `?role=main`. Display hot-plug is handled in main: a lost display moves its output to a preview pane and flags it in `output.status`. In service mode the cursor is hidden on outputs.

**In-service mode.** Turned on when a service is marked live (or by hand):

- Calls Electron `powerSaveBlocker.start('prevent-display-sleep')` so neither the laptop nor the displays sleep, and the screen saver does not start.
- Pauses auto-update and any model downloads, and refuses or queues heavy maintenance jobs (import, backup, restore, prune, re-normalize) until the service ends.
- Checks for a pending Windows Update restart and warns the tech lead before the service.
- Reminds the tech lead to turn on Windows Do Not Disturb (Focus), since notifications can appear over a full-screen output. The app cannot reliably turn it on itself.
- Hides the cursor on outputs.

**Integrations**

| Target | How | Phase |
| --- | --- | --- |
| vMix browser input (stream output) | vMix's Web Browser input loads `http://<host>:<port>/output/stream?token=<install token>` from the local server; scenes arrive over WebSocket; transparent background option so vMix can key verses and lyrics over the Iriun camera shots. vMix's handling of page transparency is checked at the start of M6; if it falls short, a solid lower-third style is the fallback. The same URL also works as an OBS browser source | 2 |
| vMix control | Optional client for vMix's HTTP API (or TCP API) to switch inputs or overlays on cue, for example bring the verse overlay on with Go | 2 |
| NDI | vMix accepts NDI as an input, so this is the higher-quality route to vMix and the path if vMix runs on another computer and the browser input is not enough. Hidden offscreen `BrowserWindow` per NDI output, `paint` event frames sent at 30 fps. `grandiose` has several forks with no clear maintained line, and NDI SDK redistribution has its own terms, so re-check the options at the start of M10 (a maintained fork, or a small native NDI sender in the sidecar) | 3 |
| ProPresenter | Network API client to send text or trigger cues, for churches that keep it | 3 |
| Companion app | `sync-supabase` publishes a sermon record (title, reviewed transcript, verses shown) after the service, with operator review. Single tenant: one Supabase project for this church | 3 |

**Local server security.** The server binds to 127.0.0.1 by default. Every HTTP and WebSocket request must carry the per-install token (generated at first run, shown in the stream URL the console copies for vMix), and WebSocket upgrades check the `Origin` header against the app's own origin and the stream output page, so a web page open on the laptop cannot drive or read the outputs. LAN access (for a stage tablet, or for vMix if it runs on a different computer from this app) is an explicit setting with a pairing code, and paired devices get their own token.

**Companion app notes (M12).** Free Supabase projects pause after a week without activity, so a weekly publish may find the project paused: budget for the paid tier or a scheduled keep-alive. If members read without accounts, published sermons are public: row-level security allows reads of published rows only, and the review screen lets the operator redact names and prayer requests before publishing.

---

[← 07-lyrics-and-twi.md](07-lyrics-and-twi.md) · [Index](README.md) · [09-testing.md →](09-testing.md)
