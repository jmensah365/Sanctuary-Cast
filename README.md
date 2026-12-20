# Sanctuary Cast

A church service presentation app (working name): live sermon audio becomes Bible verse cards
that an operator sends to the projector, plus a manual song library, running offline on one
Windows laptop.

The design spec lives in [docs/](docs/README.md); the order of work is
[docs/14-mvp-build-plan.md](docs/14-mvp-build-plan.md).

## Getting started

Works on Windows and macOS (Apple Silicon) for development; Windows is the only packaged target for now ([ADR 0014](docs/adr/0014-mac-ready-windows-first.md)). Needs Node 24 (see `.nvmrc`; 22.18 or later works) and pnpm (`corepack enable`).

```sh
pnpm install
pnpm check          # format check, lint (ESLint + module boundaries), type-check, tests
```

| Command                | What it does                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `pnpm lint`            | ESLint, then `dependency-cruiser` module-boundary rules                               |
| `pnpm typecheck`       | `tsc` in strict mode over every package                                               |
| `pnpm test`            | Vitest unit tests                                                                     |
| `pnpm format`          | Prettier                                                                              |
| `pnpm eval:fixtures`   | Load and validate every test fixture, print counts                                    |
| `pnpm assets`          | Download large files (models, audio fixtures) into `.assets/` and check their SHA-256 |
| `pnpm spike:installer` | Build the step 0 installer proof (Windows)                                            |

## Layout

See [docs/02-repo-layout.md](docs/02-repo-layout.md). Day-one packages live in `packages/`, the
Electron app in `apps/desktop`. Module folders inside a package are exported on their own
sub-path (for example `@sanctuary-cast/scripture/ref`); deep imports are blocked.

## Module boundaries

`.dependency-cruiser.cjs` fails the build when:

- `contracts` imports anything, or `kernel` imports anything but `contracts`;
- a pure module folder (`scripture/ref`, `service/service`, `service/queue`, `output/model`, and
  later `lyrics/core`, `lyrics/twi`) imports anything but `contracts` and `kernel`, or touches
  Node, Electron or npm packages;
- a module folder imports another feature module, in its own package or another;
- a package reaches into another by relative path, or imports `apps/`;
- there is a cycle.

`tools/boundary-selftest` proves each rule fires on a deliberate violation.

## Large files

Nothing large goes in Git. List each file in `tools/fetch-assets/assets.manifest.json` with its
URL and SHA-256; `pnpm assets` downloads and checks them, `pnpm assets:verify` checks only.
