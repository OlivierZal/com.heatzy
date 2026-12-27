# Runtime floors: the record

The dated record behind `.claude/rules/runtime-floors.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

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
