# ADR 0001: Electron over Tauri

- Status: Accepted
- Date: 2026-12-13

## Context
The app needs several full-screen output windows, offscreen rendering for NDI, and native bindings for NDI (`grandiose`) and SQLite. Tauri would mean splitting logic between Rust and JavaScript.

## Decision
Use Electron with React. Keep the whole app stack in TypeScript on Node.

## Consequences
- One language for app logic; NDI and SQLite bindings available in Node.
- Larger install size and memory than Tauri; heavy ML work must stay out of the main process (see ADR 0002).
