# ADR 0011: Scene ordering by version, and pagination in a layout renderer

- Status: Accepted
- Date: 2026-12-13
- Amends: [ADR 0006](0006-control-plane-compute-plane.md)
- Addresses: architecture review 2, findings 2, 3 and 9 ([16-architecture-review-2.md](../16-architecture-review-2.md))

## Context
Two gaps came out of moving `output-model` to main. Main is Node and has no text layout, so it cannot paginate verses with the renderer's font metrics. And priority blackout or clear could reach a renderer before an older `scene.updated`, so the renderer would go black and then draw the stale scene: the verse flashes up again. `Scene.version` was also defined as `LiveState.version`, which breaks when a theme, page or timer changes the scene alone.

## Decision
**Ordering.**
- `Scene` carries its own `sceneVersion` (monotonic per output role) and `liveVersion` (the `LiveState.version` it reflects).
- `operator.blackout` and `operator.clear` are the only priority topics that reach renderers. `service` stamps each with the `liveVersion` it produces before it is forwarded.
- A renderer applies blackout or clear at once and keeps that local override until a scene arrives whose `liveVersion` is at least the override's. It never draws a scene with a lower `sceneVersion` than the last one it drew.
- `operator.go` goes to `service` only, as a priority message; renderers get the result as `scene.updated`. Go stays main-only work and fits in 150 ms.

**Pagination.**
- A hidden **layout renderer** (an offscreen `BrowserWindow` loading the outputs bundle with `?role=layout`, same fonts and renderer code) answers the RPC `layout.paginate({ content, themeId, role }) → { pages: string[], fit: 'ok' | 'shrunk' }`.
- `queue` (for cards), the console (for manual search) and `service` (when the theme changes) call it off the Go path. Results are cached by `(contentHash, themeId, role)`.
- `LiveContent` for verses holds `pages: string[]` and `page`, so Go needs no layout and `operator.page` is bounded by `pages.length`.
- Each output renderer measures again on draw and shrinks text to fit if its result disagrees, so a page is never cut off.

## Consequences
- One more hidden renderer process (light; no GPU work beyond text).
- Cards appear only after pagination, which adds a few milliseconds; the queue shows the card with its first page as soon as it is ready.
- Bus tests cover Go followed at once by blackout with the scene delayed: the verse must never show.
