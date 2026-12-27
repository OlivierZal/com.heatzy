---
paths:
  - 'drivers/heatzy/**'
  - 'types/{bases,capabilities}.mts'
  - 'tests/unit/{device-settings-contract,flow-card-filters,heatzy-device,heatzy-driver}.test.ts'
---

# The driver and its devices

The record is `.claude/decisions/devices.md`.

## Products

- One driver covers every generation. What a product can do is decided at
  pairing and again when the device starts, by
  `HeatzyDriver.getRequiredCapabilities` and `getCapabilitiesOptions`. The
  manifest declares the union.
- Options given at run time are complete objects, and only for a capability
  the device has.
- The one split of dialect here is in the converters: a Glow speaks
  `on_off` and `LOCK_C` where the others speak `mode` and `lock_switch`. Any
  other normalization of the wire belongs in heatzy-api.
- Only the Pro's facade accepts the presence derogation: the converter
  drops it, and `write` sends it for a Pro.
- A value the library reads as `null` clears the capability. Never map an
  unknown value onto the nearest known one, and never skip the write, which
  leaves a stale label standing.
- The driver registers the run listeners of its flow cards from its
  manifest's capabilities. `setCapabilities` lists what can be written.

## Read-backs

- A write that reached the wire is watched for 15 minutes. The first sync
  that reads another value after the first minute writes one line:
  `target_temperature written as 20, read back as 19 after 6 min`.
  com.melcloud writes the same words.
- The watch is armed before the write goes out, since the library syncs the
  device before the write resolves, and dropped when nothing was sent.
- An equal read-back confirms nothing. A short boost that ends reads back as
  `off`, by design.

## Failure lines

- `Write failed:` goes through the SDK's `logFailure`: one line, the chain
  of causes, no stack and no payload. A programming error keeps its object,
  whose stack locates it.
- `HeatzyDevice.log` and `error` prefix every line with the Heatzy id.
