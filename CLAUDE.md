# CLAUDE.md

Homey app for Heatzy (pilot-wire electric-heating cloud). ESM only.
`engines` (`^22.23.0 || ^24.18.0 || >=26.4.0`, `.nvmrc` on its lower
bound) is the TOOLCHAIN floor — what the dependency tree needs to
install and run, derived the way configs derives its own (the binding
entry is `eslint-plugin-es-x`, a dependency of `@olivierzal/configs`,
at `^22.23.0 || ^24.18.0 || >=26.4.0`, intersected with
`eslint-plugin-package-json`'s `^22.22.2 || >=24.15.0`), never copied
from a sibling;
the DEVICE floor is the manifest's `compatibility` (see the floors
below), and the CI coverage leg deliberately names the measured fleet
floor (22.20). The API layer lives in
[`@olivierzal/heatzy-api`](https://github.com/OlivierZal/heatzy-api)
(GitHub Packages, sibling repo with its own CLAUDE.md) — API bugs are
fixed there, not worked around here.

## Commands

Run the FULL suite before any push — CI runs all of it and each step has
caught real failures that the others miss:

- `npm run format` / `npm run format:fix` — prettier (eslint does NOT
  cover formatting).
- `npm run lint` / `npm run lint:fix` — ESLint (needs its 8 GB heap; also
  lints CSS and HTML via the css/html plugins).
- `npm run typecheck` — TypeScript 7 through its explicit path,
  `node ./node_modules/@typescript/native/bin/tsc`. The explicit path
  must stay, here and in `build`. Not because a bare `tsc` runs the
  wrong compiler today: re-measured 2026-11-22, in this tree and in
  fresh installs under npm 10.9.8 and 11.20.0, `.bin/tsc` is the native
  7.x compiler and `tsc6` the only shim of the TypeScript 6 compat
  package (it was the other way round when the layout was adopted, in
  August 2026). Two installed packages declare a `tsc` bin,
  `@typescript/native` and `@typescript/old` (the TypeScript 6 the
  compat package depends on), and npm gives the shim to one of them: the
  explicit path names the package the script means, so a layout change
  fails loudly instead of swapping the compiler behind the shim. Since
  TypeScript 7.0, the npm `typescript` package at 7.x IS the native
  compiler, aliased here as `@typescript/native` and used by both
  scripts for its speed; the TypeScript 6 JS API continues as
  `@typescript/typescript6`, aliased under the `typescript` name for
  tools with a `typescript` peer (typescript-eslint).
- `npm test` / `npm run test:coverage` — vitest; branches are at 100%,
  keep them there.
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

Check real exit codes; never pipe a check's output through `tail`/`grep`
to judge success.

## Homey platform gotchas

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
- The settings page (`settings/`) uses Homey's official `homey-form-*` /
  `homey-button-*` classes; the settings stylesheet only fills documented
  SDK gaps and app-specific design — Homey injects its own class-based
  stylesheet at runtime, which is not in the repo and not available
  offline. The runtime also translates every `data-i18n` element's text
  content itself (the authored English is the fallback), so the page
  runs no translation pass of its own — pinned by the settings suite.
- App-API surface conventions (aligned on com.melcloud): paths are
  kebab-case REST, `get*` for GET — except `is*` for a boolean GET —,
  `update*` for PUT (never `set*`), and a business verb for POST
  (`authenticate` on `/sessions`, `logWebviewBoot` on `/boot-error`),
  breadcrumbs log the verbed form (`'GET /settings/devices'`) through
  the kit's `logSettingsRoute`. The boolean GETs are `isAuthenticated`
  on `/sessions`, `isAccountEmpty` on `/sessions/empty` and
  `isPairingPending` on `/devices/pending`, the app's answers for the
  settings page's account hints (below). Handler renames are
  wire-invisible (routing is method+path).
  `@olivierzal/homey-kit/settings` is the settings page's transport (the
  settings SDK is error-first-callback) and its freshness wiring
  (`watchSettingsFreshness`: the three fixed routes over the kit's
  `watchWebviewFreshness`). The page's error policy stays local:
  `alertRejection(homey)`, the sink handed to the kit's webview
  `fireAndForget`. The surface is
  test-pinned in two halves, one file each — extend BOTH when touching
  a route: `tests/unit/api-contract.test.ts` pins manifest ids ↔
  handlers both ways plus the handlers' function type;
  `tests/unit/api-route-guards.test.ts` pins the call sites (every
  webview path literal must match a declared route).
- A rejection from `authenticate()` is NOT necessarily a credential
  rejection, and the TYPE is the arbiter. The library ENFORCES a
  registry sync after the server accepted the sign-in, and since
  heatzy-api 16.0.0 that failure arrives wrapped as
  `RegistrySyncError` (the sync's own error on `cause`); a refused
  credential is never wrapped — it stays `AuthenticationError`. So
  both entry points classify by `instanceof RegistrySyncError`: the
  app-API handler (`api.mts`) answers `{ isDeviceListStale: true }`
  rather than rejecting, the pairing handler
  (`drivers/heatzy/driver.mts`) continues to the device list, and
  ANYTHING else is a login failure. A failure that is no refusal says so
  in the user's language, `settings.authenticate.unanswered`, on the page
  and in the wizard (`false` there reads as wrong credentials). The
  wizard's handler holds the page's own guard first: it trims the
  username and answers `false` to an empty field without asking Heatzy,
  which answers one as a malformed form (`400 / 9015 form_invalid`,
  measured 2026-12-23 with fabricated input; a username that is no email
  address, or one with a trailing space, is answered `9005`), a failure
  the app would otherwise word as Heatzy not answering. Until
  2026-12-22 both showed the network stack's own line, in English, which
  now stands in the log alone, on the library's line
  (`Sign-in did not complete:`). Neither consults
  `isAuthenticated()` — the retired judge-by-the-session heuristic
  (11.0.0's era) had a CONFIRMED false positive: a transport failure
  during the sign-in round-trip over a PRE-EXISTING live session (a
  user switching accounts) read "signed in, stale list" while the new
  credentials were never accepted. Degrading is
  not the same as going silent: `pushCredentials` opens the devices
  AND alerts `settings.authenticate.staleDevices`, the only place the
  user hears that the list never arrived. The result carries two more
  verdicts, `isAccountEmpty` and `isPairingPending` (the app's
  predicates, below), which the stale one outranks: the route answers
  both `false` with a stale list (a list that could not be refreshed
  explains itself, and whatever it still holds is not judged), and the
  page's `postLoginMessage` ranks `staleDevices` over
  `settings.authenticate.emptyAccount` over `settings.devices.none` —
  one alert per sign-in, the most explanatory. Treating every rejection as
  a credential failure (23.3.4 and earlier) stranded a signed-in user
  on the login form, where their next click spent another real login
  attempt — the library's backoff arms around the sign-in itself, NOT
  around the enforced sync, so nothing local slowed the retries. Same
  rule, same day, in com.melcloud: these two are twins, and a fix on
  one reopens the question for the other.
- The account hints, twins of com.melcloud's empty-account and
  no-device hints: `isAccountEmpty()` on the app holds when the account
  is signed in, its registry is listed and holds no radiator at all —
  the account itself answered that it has nothing to offer;
  `isPairingPending()` when it is signed in, listed, holds at least one
  radiator and no device is paired — it has units to offer and Homey
  holds none. Both read `#isAccountListed()`, the arbiter com.melcloud
  calls `isRegistryListed`: `isAuthenticated()` at call time AND the
  first `onSyncComplete` landed (`#isRegistryListed`, set in `#onSync`
  before anything else and never unset — the library notifies only
  after a resolved cycle, a logout wipes the registry, and a cycle a
  logout raced notifies over a wiped registry the session read then
  refuses). Before it, an empty registry is the boot race (the
  background resume's first sync, longer under login backoff); after
  it, the registry is authoritative, EMPTY INCLUDED, and holds only the
  radiators this SDK models AND whose `/devdata` read succeeded at
  least once — hence the wording "no radiator the app can read". The
  settings page shows them in exactly two ways and nowhere else: the
  `empty_account` / `pairing_pending` hints under the device settings
  legend, toggled at boot for a signed-in account only (a failed probe
  reads false — a hint is an explanation, never a page failure) and
  re-judged on the app's `accountupdate` realtime, which the account
  line's change gate (below) pushes: a page opened across the restored
  session's first sync gets its hint when the sync lands, and the
  pairing hint goes once a radiator is added while the page is open.
  NEVER re-judged on `deviceupdate`: only a paired device emits one, so
  it could only ever hide the pairing hint, at one probe and one
  breadcrumb per radiator per 5 s cycle while the page is open. And the
  post-login alert, `settings.authenticate.emptyAccount` over
  `settings.devices.none` (the latter pointing at the pairing wizard).
  Never an alert at boot — a boot is not a sign-in.
- One account line in the app log,
  `Heatzy: 1 unit listed, 0 added in Homey` (singular and plural
  handled, never JSON — com.melcloud's form, so one grep reads both
  apps; a code span wrapped across lines loses its indentation to
  Prettier, so it stays on one line), written from the sync callback
  when the formatted line differs from the last one written
  (`#accountLine`): the first sync, then whenever a count moves, never
  otherwise — the
  callback fires every registry cycle (5 s) AND after every facade
  write, so an unconditional line is tens of thousands a day. It waits
  for `homey.ready()` before counting the paired devices (the
  background resume's first sync lands during `App#onInit`, when
  `getDrivers()` is still empty — a naive first line would read "0
  added" and a second would follow 5 s later) and runs off the callback
  through `fireAndForget`, because the library AWAITS `onSyncComplete`.
  The same gate pushes the `accountupdate` realtime the settings page's
  hints listen to (above). The label is the fixed word "Heatzy", never
  the username: nothing user-entered is ever logged.
- Dirty-gating: `createDirtyGate` (`@olivierzal/homey-kit/webview`) is
  the ONE primitive behind the
  settings Apply/Refresh pair AND the credentials sign-in/reset pair
  (sign-in arms through `isActionable` only when both credential fields
  are filled; reset is its busy-gated Refresh) — never re-derive its
  invariant at a call site. The gate also freezes the gated
  fieldsets while a request is in flight (container `disabled` +
  `aria-busy`, so a control's own domain `disabled` survives the thaw):
  every success path rewrites the fields, so a mid-flight edit would be
  silently clobbered — pass every region the arming source reads through
  `fieldsetElements`. Arming comes from exactly ONE source, exclusive by
  type: baseline mode (`serialize`, a pure snapshot — never a
  request-body builder: reusing `buildSettingsBody` was the historical
  never-pristine bug, it filters null deltas) or predicate mode
  (`isActionable`, with no baseline to retain stale form state —
  `markSaved` then only re-evaluates); both of this app's pairs arm
  through predicates. Disabled greying styles
  `[class*='homey-button']:disabled` generically, never a per-class list
  (a class list silently missed renamed buttons).
  The kit's own suite locks the behavior — a change to the gate is a kit
  release, adopted here by an exact-pin bump.
- Each `deviceupdate` (one per radiator at every sync, so every few
  seconds while the page is open) refreshes the grouped settings, apart
  from what Apply would send: a choice not applied yet is the user's, and
  Apply or Refresh ends it. The page has ONE definition of a pending
  choice, the request body (`buildSettingsBody`), judged once the read is
  back so a choice made meanwhile counts; one the devices have reached is
  pending no more and follows them again. Once Apply succeeds the form
  shows what was saved, whatever the updates read meanwhile: two reads
  can answer in the wrong order. Until 2026-12-23 every update rewrote
  the whole form, so a choice stood only until the next sync.
  com.melcloud's ATA widget holds the same rule for its own controls.
- The injected sheet resets `fieldset.homey-form-checkbox-set` /
  `-radio-set` with `all: unset`, which leaves `display: inline` — and
  WebKit renders inline fieldsets atomically, so SIBLING sets tile side
  by side (a single set per section hides the bug for years). Restack
  them with a higher-specificity block rule. The sheet can be read off a
  Homey (`homey api raw --path /manager/webserver/assets/css/homey.css`,
  then the six partials it imports; read 2026-12-23): `homey.js` APPENDS
  it to the head once the page has loaded, after the page's own sheet,
  so a tie goes to Homey and a rule holds only by weighing more. Its
  form controls sit at (0,1,1) (`select.homey-form-select`,
  `fieldset.homey-form-fieldset`, each opening on `all: unset`), its
  button colours at (0,2,0)
  (`[class*='homey-button'][class*='-primary']` sets
  `--homey-button-background`), and its heaviest rules at (0,2,1):
  `fieldset.homey-form-fieldset > :first-child` and `> :last-child` zero
  the outer margin, and a select's `:hover`, `:active` and `:focus` set
  its `box-shadow`. No selector names an id (`css/selector-complexity`,
  configs 10.2.0), so a rule chains the Homey class its element carries
  (`button.homey-button-primary-full.danger`, (0,2,1)) or names the
  Homey container above it (`.homey-form-fieldset .account-hint`,
  (0,2,0)), never one class alone — and a rule of that weight that sets
  a block margin must not sit on the first or the last child of a
  `fieldset.homey-form-fieldset`. Any markup change that multiplies
  `homey-form-*` elements needs an on-device cold-open check: the
  injected sheet's resets make untested combinations render arbitrarily.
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

## Driver conventions

- One driver, `drivers/heatzy/`, covers every product generation; there
  are no per-generation driver classes. Capability policy is
  product-gated at pairing (`list_devices`) and again at device init,
  through `HeatzyDriver.getRequiredCapabilities` (V1 exposes the mode
  only, V2/V4 add derogations, timer and lock, Glow adds temperatures,
  Pro adds its measures and detections — the driver manifest declares
  the union, pinned ⊇ per product by the driver suite, so the device
  applies a product's set whole, no manifest filter) and
  `HeatzyDriver.getCapabilitiesOptions` (runtime enum values only — the
  mode vocabularies differ: comfort −1/−2 exist from V4 up, presence is
  Pro-only). Runtime capability options must be complete option objects,
  and only for capabilities the device actually gets.
- Wire converters are product-aware: Glow speaks `on_off`/`LOCK_C`
  where every other generation speaks `mode`/`lock_switch`. That
  dialect split lives in the converters next to the device class; wire
  normalization beyond it belongs in `@olivierzal/heatzy-api`, not
  here. The one product split OUTSIDE the converters is the presence
  derogation: only the Pro facade's `setValues` accepts it, so the
  converter drops it and `write` routes it for a Pro — a presence
  request on any other product writes nothing.
- A reading the SDK does not model reaches the device as `null`
  (heatzy-api 19.0.0: a numeric or `null` Pro `cur_mode`, the
  undocumented derogation codes 4 and 5), and the device CLEARS the
  capability with it: `operational_state` and `heater_operation_mode`
  are typed `| null`, and a `null` derogation never keeps a stored end
  label. Never map an unknown value onto the nearest known one, and
  never skip the write, which would leave a stale label standing.
- Flow-card registration is capability-generic: the driver walks its
  manifest capabilities and registers condition/action run listeners
  mechanically; the settable surface is the driver's `setCapabilities`
  list.
- One read-back line in the device log,
  `target_temperature written as 20, read back as 19 after 6 min`
  (com.melcloud's wording, so one grep reads both
  apps; values as they are, never JSON): a write that reached the wire
  remembers each capability's Homey-domain value — `always_on` applied,
  the coerced value being the one the wire was asked for — for a
  15-minute WINDOW, and the first sync that reads a different value at
  least 60 s (the GRACE) after the write logs it once and forgets the
  write. The watch is armed BEFORE the write goes out and dropped when
  nothing reached the wire: the library awaits the sync observer inside
  `setValues`, after merging the echo, so the first read-back is judged
  before the write resolves — against this write, inside the grace,
  never against the one before it. A read-back within the grace never
  logs: the registry lists every 5 s and a radiator applies a command
  within a cycle or two, so the first syncs legitimately read the old
  value. An equal read-back is no confirmation either — the facade
  merges the write echo into the model right after the write, so
  equality is expected until the next real listing — and the watch
  simply expires. A later write of the same capability replaces its
  watch, and on every product but Glow (which switches through
  `on_off`) a write through `onoff` or `thermostat_mode` — two views of
  the one `mode` register — ends the other view's watch too, the
  capability written keeping the register covered. A derogation that
  ends inside the window (a boost of 1 to 14 minutes) reads back as
  `heater_operation_mode` `off` by design: the line then states what
  the cloud listed, not a dropped write. Diagnostic log only: no
  setting, no route, no locale.
- The device's one cloud-failure line, `Write failed:` after a rejected
  `setValues`, goes through the SDK's `logFailure(this, label, error)`
  (api-core's helper, re-exported by `@olivierzal/heatzy-api` since
  21.2.0, so the core never becomes a direct dependency and the SDK stays
  the one API boundary). A failure the SDK has a class for (an
  `HttpError`, the `APIError` family, a transport failure, a wrapper
  judged by what it wraps) prints as ONE line naming its cause chain, no
  stack — a transient's ten transport frames read as a crash in a report:
  `Write failed: HttpError: Request failed with status code 503`.
  A programming error keeps the error object and its stack, the one
  thing that locates it. The device instance is the logger (its
  `log`/`error` are the SDK's `Logger`), and the label carries no
  payload: the `Requested data:` line just before a write already names
  what was asked, and nothing user-entered is ever logged. That holds
  for the line's PREFIX too since 2026-11-23: `HeatzyDevice.log` and
  `.error` prefix every line with `this.id`, the Heatzy id the SDK's
  own lines carry, where they used `getName()` until a com.melcloud
  report showed what the twin prefix puts in a diagnostic report (the
  name its owner gave the device, on every device line). Only a site
  that logs an error OBJECT from a cloud call takes this form, and
  `#pushUpdate` is the device's only one. Sites that log a programming
  error BY DESIGN keep the object: `Post-update sync failed:` (the sync
  reads the registry, not the cloud — `syncFromDevice` resolves the
  facade's in-memory model and writes Homey's capabilities and store,
  the wire seams `values()`/`setValues()` are never on its path), the
  `#reportFacadeFailure` line (its branch only ever receives what
  `isAPIError` and `NotFoundError` already filtered out) and the kit's
  own lines (`fireAndForget`, `settleAll`), which are API-agnostic. The
  com.melcloud twin documents the same split for the same code.

## Naming & authored-content conventions

- What `@typescript-eslint/naming-convention` cannot see is convention
  too: booleans read as questions even untyped (`isX`/`hasX`), handlers
  as verbs; a name states what the thing IS, never its history. Test
  files are named after the unit under test (`<module>.test.ts`); shared
  test helpers keep their family's names — apps say `assertDefined` and
  `mock(overrides)` (served by `@olivierzal/homey-kit/testing`) where
  the libraries say `defined` and `mock(value?)`: two test families,
  deliberately not unified. `@olivierzal/api-core/testing` resolves
  here only as the SDK's transitive dependency (heatzy-api 17.0.0
  moved the libraries' doubles there) — never import it in this app.
- Static markup and styles live in `.html`/`.css` files. TS builds DOM
  only when the content is programmatic (computed values, per-item
  nodes), via `createElement` — never `innerHTML` (`no-unsafe-dom-html`
  enforces it). Inline style writes are reserved for values CSS cannot
  express; anything static belongs in the stylesheet, following the
  CSS/HTML lint rules' spirit even where no rule captures it.
- The webview runtime floor (es2023: no `Object.groupBy`, no iterator
  helpers, no `v` regex flag) is enforced by a scoped lint block over
  `settings/` — the tsconfig cannot express two runtimes in one
  project. A `tsconfig.webview.json` floor was probed and refused on
  com.melcloud (2026-08-06): tsc checks the import CLOSURE, which
  crosses into node-side code — the same shape exists here
  (`settings/` imports shared `lib/` and `types/` modules).
- That floor is DERIVED, not preventive: the Homey mobile app requires
  iOS 16.4 or later (App Store, read 2026-08-11) and a Homey app only
  ever gets the system WebKit, so the worst legitimate engine is iOS
  16.4's — es2023-complete, short of every es2024 gain (`Object.groupBy`
  and `Promise.withResolvers` need Safari 17.4, the `v` flag 17). es2024
  becomes derivable when that App Store minimum reaches 17.4; Android
  never binds the floor, its System WebView being evergreen.
- The same 16.4 fact binds the STYLESHEET: `css/use-baseline` (the
  `homeyApp` preset's CSS block) holds `settings/index.css` to Baseline
  year 2022 — the last year whose every entry sits inside the 16.4
  WebKit — plus an exact-name allowlist (`color-mix()`, `mask-image`,
  `outline`) for what WebKit had before the floor but Baseline dates
  later, since Baseline dates a feature by the LAST core browser to
  ship it. A policy-crossing configs release (5.0.0), adopted with the
  classification the doctrine asks for: the stylesheet measured 0
  findings under the bound year (2026-09-07), and
  `eslint --print-config` moved for `.css` alone — exactly the option
  object — with every `.ts`/`.mts`/`.html`/`.json`/`.md`/`.yml` config
  byte-identical. A future rejection is settled by MDN's compat data,
  never by a disable: a feature Safari shipped at 16.4 or below enters
  the allowlist in configs (a configs release, adopted here by the pin
  bump), anything later is rewritten. Year and list re-derive with the
  App Store minimum, in configs, together with the es2023 floor.
- TWO floors coexist, on UNRELATED engines — never let one move the
  other. The **webview** floor is the derived one above, held by the
  scoped lint block, and the danger there is APIs, because esbuild
  lowers syntax but NEVER polyfills (`Object.groupBy`, iterator
  helpers…). The `v` flag is the mixed case: under a sub-es2024 target
  esbuild defers the literal to a `new RegExp` call, so an escapee
  throws at RUNTIME, not at parse, inside the feature that runs it —
  narrower blast radius, same ban. The **node-side** floor is the
  Homey's own Node, and it is held by the manifest's `compatibility`
  declaration, not by a check. `engines` in package.json is neither: it
  answers what the TOOLCHAIN needs to install and run, derived from the
  dependency tree (re-derive it when the tree moves, never nudge it by
  hand), and the CI coverage leg running on the measured 22.20 fleet
  floor below it only warns — no `engine-strict` is set, and the two
  floors coexist.
- A floor is declared from WHERE THE CODE RUNS, never from what a
  dependency happens to require, and this app runs on every Homey Pro,
  the 2016-2019 models included. `compatibility: ">=12.9.0"` is
  Athom's own documented Node 22 boundary ("as of Homey v12.9.0, all
  Homey platforms run apps on Node.js v22"), and it already covers the
  `engines` of every shipped dependency. Raising it cannot ask for a
  newer Node: the manifest names a version of Homey, never a model nor
  a version of Node, and the two firmware lines (the 2016-2019 models,
  the later ones) are numbered independently over the same range, both
  on a stable 13.x (13.5.0 on the older line, September 2026). So the
  floor is the LOWEST Node among the models served. A newer one on the
  later models would not move it: code written for that Node would
  install on the older ones too, and fail there. What lifts it is the
  owner's decision to stop serving them, never a firmware.
- Node-side runtime APIs above es2022 are therefore LEGITIMATE:
  `toSorted`/`toReversed` (Node 20), `Object.groupBy` (Node 21) and
  `Promise.withResolvers` (Node 22) all predate the declared engine,
  and `@olivierzal/homey-kit` already calls `toSorted` inside the boot
  path. Never rewrite one away for an engine the manifest does not
  claim — `unicorn/no-array-sort` mandates `toSorted` anyway. The same
  holds for syntax: `files.mts` reads its JSON through import
  attributes, the statically analysable form.

## Tooling boundary (@olivierzal/configs)

The shared tooling lives in `@olivierzal/configs` (exact pin): the
eslint `homeyApp` preset (plugins are the package's dependencies — no
plugin devDeps here), the prettier config (`"prettier"` key in
package.json, no local file), the `tsconfig/app` base and the vitest
`coverageDefaults` bar (`text` + `lcov` reporters, 100 % on all four
axes) spread into `test.coverage`. The configs `swcPlugin` is NOT
adopted: it exists for the decorator transform, and this app declares
no decorator (the library's are compiled in its dist) — the suite runs
on vitest's default transform, like the two siblings'. The overlay keeps
ONLY per-repo verdicts: the lint ignores (`.homeybuild/`, `coverage/`),
the preset's per-app globs (bundled sources, default-export files,
jsdoc files, the webview floor), the app's
wire-naming entries (`LOCK_C`, the Glow lock attribute), the coverage
`include`/`exclude` globs, and tsconfig `outDir`. Do not re-declare
family policy locally — a rule evaluation or version bump happens in
configs, adoption is a reviewed pin bump. `tsconfig.build.json` extends
the LOCAL `./tsconfig.json` and keeps `rootDir`/`exclude` here — the
base is named once, and configs ships exactly two bases (`tsconfig/app`,
`tsconfig/library`), neither carrying a path option, so a build config
declares its own beside the base it inherits through. The bare
`homey-apps-sdk-v3-types` devDependency
beside the `@types/homey` alias is load-bearing, not a leftover, and
the two lines bump together: the alias is what resolves `homey/lib/…`
for TypeScript, the bare name is what satisfies
`import-x/no-extraneous-dependencies` (it checks the RESOLVED package's
real name) for the test files' `homey/lib/…` type imports — measured
2026-09-07: dropping it fails lint on exactly three test files
(`heatzy-device`, `heatzy-driver`, `homey`) while typecheck still
passes, which is why it reads as dead to a grep. Both lines sit at
`^1.8.3` (2026-11-04): the 1.x types are generated from the SDK itself,
`homey` exports `Homey` as the SDK class by name (`import type { Homey }
from 'homey'`), `homey.manifest` is the SDK's `AppManifest` (its
`drivers` and `flow` optional, hence `?? []` at the two read sites),
`api.realtime()` returns a promise and `setTimeout` takes a synchronous
callback — both wrapped in the kit's `fireAndForget` — and `homey-lib`
rides in the lock as the types' transitive, imported by nothing here.
A types bump is checked ONCE with `tsc --noEmit --skipLibCheck false -p .`:
the override file is a `.d.ts`, and that is the run that reports what
an augmentation silently stopped doing (below). The
CI/claude*/dependabot/dependency-review/pr-title/zizmor workflows are
stubs calling the family reusables in OlivierZal/configs, pinned
`@<sha> # vX.Y.Z`; dependency vulnerabilities are GitHub's own —
Dependabot alerts scan continuously and carry the named, reasoned
dismissals (an exception lives on the advisory, so it cannot outlive
it), while `dependency-review` judges what a PR introduces.
`claude-dependabot-fix.yml` went with configs 6.0.0: the fix workflow
was retired (4,296 runs family-wide, zero successes, and a success
path — a push onto the Dependabot branch — the Sonar gate refuses by
design), and the `.github/zizmor.yml` ignore that existed only for it
went too. A red Dependabot bump is a human's to classify.
`.github/zizmor.yml` is back since zizmor 1.31 (2026-10) for one
line-scoped entry: the `claude.yml` stub's `issue_comment`, owner-gated
by the family workflow it calls (the verdict is in configs'
`.github/zizmor.yml` and `CLAUDE.md`).
`validate.yml` and `publish.yml` are stubs since configs 6.0.0 /
homey-kit 6.1.0, over the kit's `reusable-homey-validate.yml` and
`reusable-homey-publish.yml`: the Homey App Store path is Homey
process, so it lives with the kit — a TWO-CHANNEL package from 6.1.0,
pinned by SHA with the release tag as the version comment, the same tag
as the npm pin (configs' `check-pins.sh` polices the pair for the kit
as it does for configs, so a kit adoption moves the `uses:` refs in the
same commit as the pin). The caller keeps its triggers, its grants,
its `HOMEY_PAT` secret and its bundle list (`settings/index.js` and
`.mjs`, the compat pair); the required check reads
`validate / Validate app`. A second job of `publish.yml`, over the
kit's `reusable-homey-build-link.yml` (9.1.0, with the `actions: read`
grant it takes), reads the page of the uploaded build off the publish
job's log and prints it in the run's summary: a release is published
from that page, where the publish job answers the app's. The
composite action is gone since the configs 6.1.0 / homey-kit 6.2.0
adoption — each reusable reaches its
OWN repository's `.github/actions/setup-node-and-install` through
`$/`, GitHub's self-repository syntax (the repository that defines the
workflow, at the running commit; GitHub.com only, runner 2.336.0 or
newer); what used to be this app's own settings on it
(`node-version: '22'`, the `@olivierzal` `registry-url`/`scope` that
makes setup-node write the `.npmrc` the publish action needs,
`require-npm-token: 'true'` with `npm-token` — GitHub Packages needs
auth even for reads) now lives in the reusables.

## Runtime boundary (@olivierzal/homey-kit)

`@olivierzal/homey-kit` (exact pin, a PRODUCTION dependency — the
manifest readers run on the device) owns what used to be copied across
the three apps: the dirty gate, the freshness primitives and the page
runners `runWebview`/`trySetDocumentLanguage` (`/webview`); the
settings transport — the `homeyApi*` verbs and `homeyConfirm` over
their one promisification primitive, `homeyCallback` — and the settings
page's whole freshness handshake, `watchSettingsFreshness`
(`/settings`); the typed element getters, the `homey-form-*`
builders the page composes its DOM with and the form-value reader
`parseFormValue` (`/dom`); the driver-manifest
readers `getDriverSettings`/`getDriverLoginSetting`/
`mergeDeviceSettings`, whose `ManifestDriver` input the SDK's own
`DriverManifest` fits — `this.homey.manifest.drivers` passes straight
through, this app declares no manifest type of its own — and the
`DriverSetting`/`LocalizedStrings` leaf types (the latter reused by
`types/bases.mts` for the capability option titles) (`/manifest`); the
package-time stamp producer, `stampPackagedPages`
with `stampHtml` and `stampReferences` underneath, and the hashes
reader `getWebviewHashes` (`/node`); the app-side seams
`fireAndForget`/`settleAll` (both on the kit's `Logger`),
`getErrorMessage`/`NotFoundError`/`sequential`, the settings-page
breadcrumb `logSettingsRoute`, the `homey.settings` → library
`SettingManager` adapter `createSettingManager`, and the boot-time
changelog announcement `announceChangelog` (with
`NOTIFICATION_DELAY_MS`) over `selectChangelogEntries` (root); and the
test side (`/testing`): the
analysis kernels (`findContractBreach`, `analyzeRouteGuards`) and the
plain helpers (`assertDefined`, `getMockCallArg`, `mock`,
`settleDetached`, `InteropModule`). A change to any of them is a kit
release adopted here by a pin bump — never a local edit, never a
re-derivation. The webview-floor closure is NOT one of them any more:
since 2026-09-14 `tests/unit/webview-floor.test.ts` asks esbuild for
the metafile of the real entry point and checks every input of this
app against `webviewFloorFiles`, both read from
`scripts/webview-perimeter.mts` — the one declaration the bundler and
the lint share. That is the bundler's own answer to what the bundle
emits, neither a text scrape of two config files nor a re-derivation
of the kit's `analyzeWebviewFloor` walk, which this app no longer
imports. What the bundle takes from the family's libraries is floored
by each library's own lint, through a list no test here can read
(`WEBVIEW_FLOOR_FILES` in the library's `eslint.config.ts`). So the
same suite NAMES the library modules the bundle emits, as a set
(2026-12-23: seven of the kit, each read against the kit's list that
day): one that joins it, or leaves it, fails there, and whoever updates
the names reads the newcomer against that list. Outside it a module is
linted for the Homey's Node alone, where a fixer is free to write an
API the page's engine lacks.

What stays local, by measurement rather than omission:

- The page's error policy in `settings/index.mts`: `alertRejection`
  binds `homey` to auto-alert and is the sink handed to the kit's
  webview `fireAndForget`. The kit's node-side seams (`fireAndForget`,
  `settleAll`) take a promise or promises, a logger and a message, and
  are what `app.mts` (both) and `drivers/heatzy/device.mts`
  (`fireAndForget`) use — the app or device instance passes itself, no
  error adapter at any site.
- The settings-key mapper `settingKey` in `app.mts`, with its boundary
  comment and its eslint-disabled assertion: the kit's
  `createSettingManager` has NO identity default by design — a store
  keyed by `string` would be the escape hatch `TypedManagerSettings`
  refuses — so the narrowing stays the app's one visible boundary and
  the kit only wraps it.
- The settings page's form-value verdict. The kit's `parseFormValue`
  reads a finite numeric string as a NUMBER where the former local
  reader kept the string; every control the page builds is a select
  (a checkbox rides `booleanOptions`, a dropdown the manifest's value
  ids), and a dropdown id is a string on the wire — a numeric-looking
  id would be pushed as a number the driver never declared and read as
  divergent from its own stored value forever. So the manifest's
  dropdown ids stay words, pinned by
  `tests/unit/device-settings-contract.test.ts`. The kit's
  `parseNumber` strategy is NOT the hook for that case: it fires only
  for a `type="number"` input carrying both bounds, which this page
  never builds, so this app passes no strategy — the branch has no
  consumer here (2026-09-07).
- The bundler's own decisions in `scripts/bundle.mts`: the esbuild
  options, the compat pair (the `index.mjs` twin as a second IIFE) and
  the pages list handed to the kit's stamp producer.
- The suites' own `describe`/`it`, the webview perimeter
  (`scripts/webview-perimeter.mts`, read by `scripts/bundle.mts`,
  `eslint.config.ts` and `tests/unit/webview-floor.test.ts` alike), the
  route-guard surface table — plus `tests/mock-device-class.ts`, the
  device-class double built around this app's `super` calls,
  re-exported by `tests/helpers.ts`.
- `lib/homey.mts`, the three SDK class re-exports and nothing else.
  (`NotFoundError` moved to the kit: the class only names the error,
  the localized message is passed at the throw site.)
- `homey-override.d.ts` is the SDK's one augmentation seam and nothing
  more — `declare module 'homey' { interface HomeyTypes { app: HeatzyApp } }`
  — kept local because module augmentation cannot be packaged. It types
  `homey.app` only; the managers are narrowed
  app-side in `types/homey.mts`: `ManagerDrivers`/`ManagerSettings`
  EXTEND the SDK manager classes and take only the narrowed member
  signatures from the kit generics
  (`TypedManagerDrivers<HeatzyDriver>['getDrivers']`,
  `TypedManagerSettings<HomeySettings>['get' | 'set' | 'unset']`),
  gathered in `HeatzyHomey extends Homey`, which the App class alone
  re-declares `homey` with — a driver or a device reaches the typed
  managers through `this.homey.app`, so their former `declare … homey`
  lines went, as did the driver's `declare … manifest` (the SDK's
  `DriverManifest` fits the kit's reader). Extending the SDK class and
  the generic side by side does not work — they both declare those
  members, and the conflict silently resolves to the SDK's wider type.
  The 0.3.x form,
  `declare module 'homey' { interface Homey extends HomeyLib { … } }`,
  is DEAD under the 1.x types: `homey` exports
  `Homey` as the SDK class by name, so the block names the class as its
  own base (TS2310) and collides on every member it re-types (TS2717) —
  errors a `.d.ts` under `skipLibCheck` never reports, so the block
  narrowed nothing, in silence (measured 2026-11-04 against 1.8.3, by
  the kit, both ways). Never bring it back.

`api.mts` passes the manifest URL to `getWebviewHashes`: only the caller
knows where the bundler stamped it. The kit made that argument REQUIRED
in 2.0.0 — its former default resolved against the kit's own module in
`node_modules`, a path that never exists, and the reader fails open with
an empty map, so the omission silently disabled the whole handshake.

## Lint doctrine

- Code adapts to the rules, never the reverse. Never add a disable — not
  inline, not through config options or ignore regexes: refactor until
  the rule passes (rename the binding, move the polymorphic default to a
  nullable field, push the logic to a class that uses `this`, route casts
  through the shared typed helpers…). The existing disables are debt:
  remove them when touching the code they guard, never replicate them.
  One counterweight: when every compliant shape reads worse than the
  violation (a rule's own documented exception like a sequential-by-design
  loop, a protocol-imposed form, a rule-pair conflict), the documented
  disable IS the honest form — simplicity outranks disable-count golf.
- A config-level `'off'` with a one-line reason is not a disable: it
  is the triage ledger for opt-in rules that were evaluated and
  refused (tool-ownership overlap, platform floor, absent domain).
  Disables suppress an adopted rule; ledger entries record a verdict —
  re-evaluate one when its stated reason expires (target bump, new
  tooling).
- Zero-warning policy: every enabled rule is at `error`.
- Metric caps (`complexity`, `max-statements` 10, `max-depth`,
  `unicorn/try-complexity` 1…) hold stated bounds, a norm or the tool's
  own default, never a ceiling measured on this code: exceeding one
  means extract/refactor, not bump.
- Class members sort alphabetically (perfectionist), fields before
  methods, public before private. Increments use prefix `++`/`--`.
- All-type exports hoist the keyword (`export type { A, B }`); mixed
  exports keep inline `type` specifiers, mirroring the
  inline-type-imports style. No shipped rule enforces the export side
  (`consistent-type-exports` tolerates inline specifiers once present;
  `import-x/consistent-type-specifier-style` covers imports only): the
  convention is maintained by hand, in review — a bespoke
  `no-restricted-syntax` selector for it was removed by decision
  (2026-07-28).
- Comments state intent or a constraint the code cannot show — never
  history ("was X before"), narration, or the library something came from.
- Beware `no-unnecessary-condition` vs TypeScript's control-flow
  narrowing across `await`: a re-check of externally-mutated state (e.g.
  `signal.aborted`) reads as "always false" — route through an API that
  reads the live value instead (`signal.throwIfAborted()`).

## Repo process

- Companion docs are part of a change's definition of done: whenever a
  PR changes behavior, API surface, requirements or process, the same
  PR updates the affected companion files (README.md, CONTRIBUTING.md,
  SECURITY.md, CLAUDE.md) — never a later sweep; the 2026-08 README
  audit caught exactly the drift this prevents (a shipped Home ATW
  driver absent from its README, a stale `Result` kind list).
- README.md speaks to the app's USER, a Homey owner: what the app does,
  in the words Homey shows, how to get started, and what the UI does
  not say by itself. No technical detail there (build, compiler, tests,
  modules, protocols): that is CONTRIBUTING.md's and this file's
  (owner's rule, 2026-11-22).
- A settling pass closes every substantive wave: before its work is
  released, re-read the wave's own diff for what the churn left behind
  — history-narrating comments, orphaned helpers or config entries,
  factorizations the fix made obvious — and fold the findings into a
  targeted follow-up. Features land first, the pass runs after, so it
  covers them; it is scoped to the wave's diff, never a full re-review.

- `@olivierzal/heatzy-api` is pinned EXACTLY, never with a caret: the
  library's breaking changes are self-published, adoption is an explicit
  reviewed PR per release, and a caret is precisely what held the
  published 11.0.0 auth fix away from users for six days (2026-08). The
  library's own Releasing doctrine mirrors this — publishing is not done
  until the adoption PR lands here.
- `main` is protected (PRs only, squash merges); no merge queue —
  GitHub gates it on ORGANISATION ownership and these repos are
  user-owned (verified 2026-08 against the docs source), so the
  workflows declare no `merge_group` trigger.
- The PR title IS the commit that lands: `squash_merge_commit_title` is
  `PR_TITLE`, so the title is the single source (under the former
  `COMMIT_OR_PR_TITLE`, a one-commit PR silently took its commit subject
  instead). It must follow Conventional Commits, which the required
  `PR title` check enforces (`.github/workflows/pr-title.yml`,
  byte-identical in the SEVEN repos that call the family reusables —
  every repo but `configs`, which hosts them and whose own copy
  differs; md5-verified 2026-08-30, the count having gone stale at five
  when `api-core` joined) — default type set, no scope
  allowlist, and no `subjectPattern`: subjects legitimately open on a
  proper noun. Dependabot's prefixes are pinned to `build(deps)` /
  `build(deps-dev)` rather than inferred, which is what had it land a
  different style in each repo.
  The **subject** casing stays inferred and cannot be pinned:
  `commit-message` accepts only `prefix`, `prefix-development` and
  `include`, so Dependabot keeps matching each repo's own history
  (`Bump undici` in one, `bump temporal-polyfill` in another). Left
  alone by decision (2026-08): a Dependabot commit subject is not a
  contract, the PR title is — and the `PR title` check already holds
  that one.
- After every push, monitor the triggered pipelines to completion — the
  PR checks after a push, the publish run after a release tag — and act
  on the outcome: rerun transient infra failures (a SonarCloud 504 is
  not a finding), fix real ones. Work is not done while its pipeline is
  red or unwatched.
- Copilot reviews every PR, and every review thread (Copilot or human)
  must end RESOLVED: with a code change when the point holds, or with a
  reasoned reply when it does not — verify claims against sources
  before acting either way (Copilot has been wrong about library
  semantics). Resolve the thread once settled; none left dangling.
- Auto-merge is never armed on an authored PR (verdict 2026-09-07:
  api-core#12 had it armed and merged 13 s before Copilot's review
  landed, leaving two threads on a merged PR, one of them real). A PR is
  merged by hand, on its FINAL head, once three things hold at once:
  every check is SUCCESS or SKIPPED, the Sonar PR window is at zero open
  issues with the gate OK, and every review thread is settled. The
  Dependabot lane (`.github/workflows/dependabot.yml` arming
  `gh pr merge --auto` once CI passes) is the one deliberate exception
  and stays as documented.
- SonarCloud must be spotless for a PR to merge — and the quality gate
  passing is necessary, NOT sufficient: the free-tier gate tolerates
  3 % duplication on new code, lets code smells through, and cannot be
  customized, so the real bar is ours, held in review. That bar is
  zero on BOTH windows — new code and overall alike: zero open issues
  of every kind (bugs, code smells, vulnerabilities) across the whole
  project, 0 % duplicated lines across the whole codebase, and 100 %
  coverage (within the exclusions `sonar-project.properties`
  declares). A Sonar finding is handled like a lint error — the code
  adapts, or the divergence is settled as a documented verdict (e.g.
  the `Number.NaN` convention in `eslint.config.ts`) — never merged
  over.
- The SonarCloud project runs **CI-based analysis** (the `ci.yml` scan
  step on the `22.20` coverage leg): **Automatic Analysis must stay
  DISABLED** in the project's Administration settings, or the CI scanner
  aborts with `exit 3` and fails the required `Test (Node 22.20)` leg.
  Coverage exclusions are only `tests/**` and `**/*.config.*`:
  `settings/index.mts` runs under happy-dom
  (`tests/unit/settings.test.ts`) and `scripts/bundle.mts` in a temp app
  (`tests/unit/bundle.test.ts`), both held at 100 %.
- Verify claimed library behavior empirically (headless chromium against
  the real dist/bundle in the scratchpad) rather than from memory.
- Homey App Store releases: write the user-facing changelog entry into
  `.homeychangelog.json` under the NEW version key, in `en` + `fr` and
  those two only — this app ships 2 locales, not the 13 its melcloud
  sibling uses (non-exhaustive store-facing wording). That is a
  DECISION, and it has already been eroded once: 23.3.2 shipped 13
  locales without a word, 23.3.3 copied it, and this very line was
  then "corrected" to match the drift. Both entries were trimmed back
  and the rule restored (2026-08-21) — read the rule, not the
  neighbours. Bump `version` in `.homeycompose/app.json`,
  align `package.json` via `npm version X.Y.Z --no-git-tag-version`,
  run `homey:validate` to regenerate `app.json`, and land it all
  through a PR. Then tag `vX.Y.Z` and publish a GitHub release:
  `publish.yml` fires on release-published (environment `homey`,
  `HOMEY_PAT` secret) and pushes to the App Store via athombv's action;
  its second job then prints, in the run's summary, the page of the
  build to publish from Developer Tools.
  The old `update-version.yml` workflow is deleted debt — it committed
  directly to `main` and fails against the ruleset; never restore or
  dispatch it, the PR + release flow above replaces it.
- Store submissions: a rejected version number cannot be resubmitted —
  bump the patch version.
