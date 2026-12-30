# AGENTS.md

Guidelines for AI coding agents working in the three.js repository. Also read [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md), especially the [AI Policy](.github/CONTRIBUTING.md#ai-policy).

## Scope and Expectations

- **Target `dev`**: Base branches and pull requests on `dev`.
- **Solve real, reproduced problems**: Do not scan the codebase for hypothetical bugs or submit speculative fixes without reproducing and verifying the issue.
- **Keep diffs minimal**: Change only what is needed. Avoid unrelated stylistic refactors, unnecessary abstractions, or speculative defensive checks.
- **Never commit `build/` or `docs/`**: Both directories are auto-generated and rejected by CI in pull requests. If you run `npm run build` locally to test, discard changes to `build/` before committing.

## Repository Layout

- `src/` — Core library (`src/renderers/` for WebGL & WebGPU, `src/nodes/` for TSL / node system).
- `examples/jsm/` — Addons (controls, loaders, post-processing, etc.).
- `examples/` — HTML examples (indexed in `examples/files.json`).
- `test/unit/` — Vitest unit tests (must import from `src/`, never `build/`).
- `build/`, `docs/` — Generated artifacts; do not edit or commit.

## Code Style and Performance

- **MDCS formatting**: Tabs for indentation, single quotes, spaces inside parentheses/brackets (see `eslint.config.js`). Match surrounding code and run ESLint before finishing.
- **JSDoc**: Use `@return` (not `@returns`), `@augments` (not `@extends`), and include types on `@param` and `@return` tags.
- **Hot paths**: Avoid per-frame allocations in render, math, and update loops. Reuse module-scoped scratch objects (e.g. `_v1`, `_m1`) following existing file patterns.
- **Stable object shapes**: Declare fields up front in constructors with consistent types; avoid dynamically adding or deleting properties.
- **Bundle size and tree-shaking**: Keep `src/` additions lean and free of unintended top-level side effects (CI checks bundle size and tree-shaking on `src/` PRs).

## Verification

Run the checks relevant to your changes:

- `npx eslint <path>` — Lint specific modified files (or `npm run lint`, `npm run lint-addons`, `npm run lint-examples`, `npm run lint-editor`, `npm run lint-test`, `npm run lint-tsl`, `npm run lint-utils`).
- `npm run test-unit` — Core unit tests.
- `npm run test-unit-addons` — Addon unit tests.
- `npm run test` — Runs `lint`, `test-unit`, and `test-unit-addons`.
- `npm run build && npm run test-treeshake` — Verify build and tree-shaking when modifying `src/` (revert `build/` afterward).
- `npm run test-e2e-cov` — Verify example coverage when adding or removing examples.

## Pull Requests

- Follow [.github/pull_request_template.md](.github/pull_request_template.md).
- Keep the PR description clear and concise — state the problem and the fix directly without verbose boilerplate.
- Reference related issues (`Related issue: #XXXX`).
