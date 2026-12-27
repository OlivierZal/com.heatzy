---
paths:
  - 'scripts/bundle.mts'
  - '.homeycompose/**'
  - '/app.json'
  - 'locales/**'
  - '/api.mts'
  - 'settings/index.{html,mts}'
  - 'tests/unit/{bundle,locales}.test.ts'
---

# Packaging, and how the page loads

The record is `.claude/decisions/packaging.md`.

## The build

- The Homey CLI copies the tree into `.homeybuild`, then runs
  `npm run build`, which emits the bundles and the compiled code there.
  Emit nothing in the source tree: written there, a bundle comes too late
  for the copy, and a store install answers 404.
- The CLI merges each source locale into the generated file and never
  removes a text. `tests/unit/locales.test.ts` holds the two together.

## Loading

- The page loads a classic script, `<script defer src="index.js">`. Never a
  static `<script type="module">`, which stalls a cold open. Change that
  mechanism only on new evidence from a phone.
- A phone keeps the page across versions of the app, so the names of the
  bundles are a contract: never rename or drop one, add beside it.
- `index.mjs` is a second classic bundle with a `globalThis.onHomeyReady`
  footer, not a module: the older pages load it as a classic script and
  declare no `onHomeyReady` of their own. com.melcloud's is a real module.
- `onHomeyReady` stands inline in the page and waits ten seconds at most
  for the bundle.

## Freshness

- The packaging stamps every local reference of the packaged page with a
  hash of the file (`?v=`). Never write a stamp by hand. A reference in a
  comment is matched too: delete a dead one.
- The page compares its stamps with `GET /webview-hashes` when it boots and
  when it returns to the foreground, then loads itself again once. Never
  add a message from the app in its place: it leaves as the restart has
  just disconnected the page.
- `api.mts` hands the manifest's address to the kit's reader, which
  requires it: only the caller knows where the bundler wrote the file.
