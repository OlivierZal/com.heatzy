# The driver and its devices: the record

The dated record behind `.claude/rules/devices.md`. A rule says what holds
now; an entry here says what was measured, and what was refused, on its
day. When the two disagree, the rule is right and this file is history.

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
