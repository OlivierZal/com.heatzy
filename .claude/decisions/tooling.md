# Tooling and shared packages: the record

The dated record behind `.claude/rules/tooling.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

## The Node to develop on

`.nvmrc` holds `26` since 2026-12-31, by a decision made in configs, whose
record on dependencies has the reasons and the measures. Until then it
named the install floor, 22.23.0. `engines` did not move, and
`.homeybuild` comes out the same to the byte on 22.24.0 and on 26.15.1.

The CI keeps its 22 and 22.20 legs, whose suites are now alone in testing
the app on the Homey's Node. Athom's CLI gains by the move: it asks for
Node 24 or newer, and `npx homey` settled for 4.4.0 under Node 22 where
Node 26 takes 4.10.0.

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

Check real exit codes; never pipe a check's output through `tail`/`grep`
to judge success.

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
`.github/zizmor.yml` and its workflows record).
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

## SonarCloud

- The SonarCloud project runs **CI-based analysis** (the `ci.yml` scan
  step on the `22.20` coverage leg): **Automatic Analysis must stay
  DISABLED** in the project's Administration settings, or the CI scanner
  aborts with `exit 3` and fails the required `Test (Node 22.20)` leg.
  Coverage exclusions are only `tests/**` and `**/*.config.*`:
  `settings/index.mts` runs under happy-dom
  (`tests/unit/settings.test.ts`) and `scripts/bundle.mts` in a temp app
  (`tests/unit/bundle.test.ts`), both held at 100 %.
