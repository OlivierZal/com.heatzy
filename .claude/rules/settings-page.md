---
paths:
  - 'settings/**'
  - 'tests/unit/{device-settings-contract,settings}.test.ts'
---

# The settings page

The record is `.claude/decisions/settings-page.md`.

- `createDirtyGate` of homey-kit is behind both pairs of buttons. Never
  write its logic again at a call site. A gate arms from one source; both of
  this page's arm from a predicate.
- A request body never serves as the form's snapshot: it leaves out what is
  null, so the form would never read as clean.
- `buildSettingsBody` alone says what is pending. A `deviceupdate` refreshes
  everything else, and judges that once its read is back. A choice not
  applied yet is the user's, until Apply or Refresh.
- Once Apply succeeds, the form shows what was saved, whatever a read
  brought back meanwhile.
- A dropdown's option ids stay words in the manifest: `parseFormValue` reads
  a numeric one as a number the driver never declared.
  `tests/unit/device-settings-contract.test.ts` holds it.
- A rejection becomes an alert through `alertRejection`: somebody is in
  front of this page.
- Homey translates every `data-i18n` element by itself. The page runs no
  pass of its own.

## CSS

- Homey appends its own sheet after the page's, so a rule holds only by
  weighing more. Write it with the Homey class its element carries, or the
  Homey container above it: never one class alone, never an id.
- Such a rule sets no block margin on the first or last child of a
  `fieldset.homey-form-fieldset`: Homey's own weighs more there, and zeroes
  it.
- Grey a disabled button through `[class*='homey-button']:disabled`, never
  through a list of classes, which misses a renamed one.
- Read Homey's sheet off a Homey:
  `homey api raw --path /manager/webserver/assets/css/homey.css`.
- Markup that adds `homey-form-*` elements is opened cold on a phone before
  it ships.
