---
paths:
  - '/{api,app}.mts'
  - 'drivers/heatzy/driver.mts'
  - 'settings/index.mts'
  - 'types/api.mts'
  - 'tests/unit/{api,api-contract,api-route-guards,app}.test.ts'
---

# The app API, sign-ins and hints

The record is `.claude/decisions/app-api.md`.

## Routes

- Paths are kebab-case REST: `get*` for GET, `is*` for a boolean one,
  `update*` for PUT, a verb for POST.
- A change to a route extends two suites: `api-contract.test.ts` for the
  manifest and its handlers, `api-route-guards.test.ts` for the calls the
  page makes.

## Sign-ins

- The type of the error says what became of a sign-in, never
  `isAuthenticated()`. `RegistrySyncError`: accepted, and only the list of
  radiators is stale, so go on and say so. Anything else is a failure, and
  only a refusal is worded as wrong credentials.
- The wizard trims the username and answers `false` to an empty field
  without asking Heatzy, which would answer a malformed form.
- A sign-in alerts once, the most explanatory first: a stale list, then an
  account with no radiator, then radiators not added yet.

## Hints and the account line

- `isAccountEmpty()` and `isPairingPending()` answer on a listed registry
  alone. Before the first sync, an empty one is only the start of the app.
- The hints show at boot and are judged again on `accountupdate`, never on
  `deviceupdate`, which comes once per radiator every five seconds. Never
  alert at boot.
- The account line is written when a count changes, once `homey.ready()`
  has resolved, and pushes `accountupdate`. The sync callback fires every
  five seconds and after every write: never log in it without that gate.
- The line names the app, never the account's username.
