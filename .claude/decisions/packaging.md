# Packaging and the life of the settings page: the record

The dated record behind `.claude/rules/packaging.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

## The build and its stamps

- `npm run build` — esbuild bundle (`scripts/bundle.mts`) + `tsc`
  emit, BOTH into `.homeybuild`. The Homey CLI runs `npm run build`
  when it detects TypeScript (`devDependencies.typescript`; it
  validates `outDir: .homeybuild`) — but only AFTER its pre-process
  copy into `.homeybuild`, so the source tree stays sources-only and
  everything the package needs must be emitted there: tsc does it via
  `outDir`, and `bundle.mts` emits the settings webview bundles there
  too (source-tree outfiles would land too late to be copied, and a
  store install would 404 the bundles). The CLI's own build invocation
  is therefore sufficient for install, run, validate and publish alike;
  a standalone suite run (no `.homeybuild` page copy) still proves the
  bundles compile.
- Cache-busting `?v=` — a PACKAGE-TIME transform: `bundle.mts` hands
  its pages list to the kit's `stampPackagedPages`
  (`@olivierzal/homey-kit/node`), which stamps every local asset
  reference of the `.homeybuild` page copy with a content hash
  (`?v=<hash>`) and emits the `webview-hashes.json` manifest beside it,
  so phone webviews (which cache assets across app versions) refetch an
  asset exactly when its bytes change. The committed source HTML
  carries NO stamps — never hand-add a `?v=` there, and nothing needs
  re-committing when a webview source changes. Stamps exist only in
  the packaged app, within attribute/import reference contexts
  (`href="`/`src="`) — matched WHEREVER they appear, HTML comments
  included: a commented reference to a missing file fails the
  packaging pass, and one to a real file would be stamped by the
  builder yet invisible to the page-side DOM query, splitting the two
  identities into an endless refetch handshake. Delete a dead
  reference, never comment it out. Only a tree with NO page copy at
  all (the standalone suite run) stamps nothing: a partial tree (a
  mistyped page path in the CLI flow), an unreadable copy or a copy
  with no local reference fails the pass rather than shipping a
  release with a silently disabled handshake.
- `npm run homey:validate` — Homey validation at publish level; may
  rewrite files (see locales below), re-stage if it does.
- `npm run homey:start` — `homey app run --remote` for on-device testing.
  The `homey:*` wrappers are plain CLI calls: the CLI's own
  `npm run build` (post-copy) emits everything the package needs into
  `.homeybuild`, so no pre-build step is required anywhere.

## The generated files

- `.homeycompose/` is the SOURCE for `app.json` and `locales/*.json`; the
  Homey CLI regenerates those outputs on every preprocess and writes them
  WITHOUT a trailing newline. Commit the CLI-generated form verbatim — do
  not "fix" the missing newline, and never edit generated files directly.
  For the locales the CLI MERGES each source into the generated file it
  finds and never removes a text (`HomeyCompose._composeLocales`, read in
  homey 4.6.3): one written in a generated locale alone survives every
  build until that file is generated afresh, and one its source dropped
  keeps shipping. `tests/unit/locales.test.ts` holds the generated
  locales to their sources, through the kit's `findLocaleDrift`.
- `homey:validate` acts as a pre-push formatter hook of sorts: if it
  touches files, amend before pushing.

## How the page loads

- Settings webview lifecycle: the bundle is a CLASSIC IIFE (esbuild
  `format: 'iife'` with a `globalName`), loaded via
  `<script defer src="index.js">` — NOT an ES module. A STATIC
  `<script type="module">` stalls the whole boot on a cold open (the SDK
  fires `onHomeyReady` only after `load`, so a stalled module fetch
  blocks even that), while classic scripts — like the stylesheets — load
  cold. The HTML declares the docs' canonical global
  `function onHomeyReady(homey)` inline (it must exist at parse time),
  which polls the bundle's global and calls its `start(homey)` once the
  bundle is up; the poll's timeout ends the overlay if the bundle never
  loads, and the init path calls `Homey.ready()` in a `finally` so a
  hanging data fetch cannot spin forever. Do not churn the loading
  mechanism without new on-device evidence: classic `defer` is the
  cold-verified form.
- Phone webviews also cache the HTML ITSELF across app versions, so
  shipped bundle filenames are a COMPAT CONTRACT: `scripts/bundle.mts`
  builds the settings entry twice — `index.js` (IIFE) for the current
  HTML, plus an `index.mjs` twin for every cached older HTML. A second cache layer covers the HTML
  itself (phone webviews cache the page across app versions,
  force-close included): each bundle carries a freshness handshake —
  the page's identity is the document-order join of its `?v=` stamps (a CSS-only ship moves it too), `GET /webview-hashes` serves the
  live hashes (the manifest the kit's `stampPackagedPages` emits into
  the packaged app from `bundle.mts`, read back by `getWebviewHashes`
  — both `@olivierzal/homey-kit/node`; `api.mts` passes the manifest
  URL, the kit's required argument), and a mismatch triggers ONE
  refetch of the document through a never-cached address
  (`?fresh=<identity>` — a bare reload can be re-served the same stale
  document from the HTTP cache; sessionStorage guard,
  `watchSettingsFreshness` from `@olivierzal/homey-kit/settings` — the
  settings page's whole handshake, entry, hashes route and breadcrumb,
  over the kit's `watchWebviewFreshness`), whose
  fresh stamps pull the fresh assets;
  a mismatch that survives its refetch is reported to
  `POST /boot-error`. The guarantee lives in the BOOT check, and which
  surface needs it was measured on device (2026-08-07): the web-app
  settings page is destroyed and REMOUNTED when the app restarts, and
  mobile widgets reload too — both are fresh for free. Only the mobile
  settings page survives an app restart, so it alone never boots again;
  that is why the watcher re-checks on RETURN TO THE FOREGROUND
  (`visibilitychange`), the trigger that covers it. The
  `webview_hashes_changed` realtime event the app used to emit at its
  own boot guaranteed NOTHING on its own: it fired at the end of
  `onInit`, i.e. exactly when the restart had just disconnected every
  open page, so its audience was absent by construction (measured: an
  open mobile page produced no request and no breadcrumb). Kit 6.0.0
  dropped the channel and this app stopped emitting it; never re-add a
  poke as a substitute for the visibility trigger. Every failure
  path stays open: an unstamped page, an absent route or denied
  storage must never take a working webview down. Heatzy
  divergence from com.melcloud: the cached-HTML era here loaded
  `index.mjs` as a CLASSIC `defer` script (never `type="module"`), so
  the shipped `index.mjs` twin is a SECOND IIFE with a
  `globalThis.onHomeyReady` footer — NOT plain ESM (a classic script
  would choke on `export`, and those cached pages declare no inline
  `onHomeyReady`, so the footer provides it). Never rename or drop a
  shipped bundle filename; add alongside.

## The manifest URL

`api.mts` passes the manifest URL to `getWebviewHashes`: only the caller
knows where the bundler stamped it. The kit made that argument REQUIRED
in 2.0.0 — its former default resolved against the kit's own module in
`node_modules`, a path that never exists, and the reader fails open with
an empty map, so the omission silently disabled the whole handshake.
