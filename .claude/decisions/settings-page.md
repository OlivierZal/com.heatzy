# The settings page: the record

The dated record behind `.claude/rules/settings-page.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

- The settings page (`settings/`) uses Homey's official `homey-form-*` /
  `homey-button-*` classes; the settings stylesheet only fills documented
  SDK gaps and app-specific design — Homey injects its own class-based
  stylesheet at runtime, which is not in the repo and not available
  offline. The runtime also translates every `data-i18n` element's text
  content itself (the authored English is the fallback), so the page
  runs no translation pass of its own — pinned by the settings suite.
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
