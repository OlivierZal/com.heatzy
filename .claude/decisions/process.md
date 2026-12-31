# Process and releases: the record

The dated record behind the "Always" and "Process" sections of `CLAUDE.md`,
and behind the `release` skill.

## The app and its two Node floors

Homey app for Heatzy (pilot-wire electric-heating cloud). ESM only.
`engines` (`^22.23.0 || ^24.18.0 || >=26.4.0`, `.nvmrc` on its lower
bound) is the TOOLCHAIN floor — what the dependency tree needs to
install and run, derived the way configs derives its own (the binding
entry is `eslint-plugin-es-x`, a dependency of `@olivierzal/configs`,
at `^22.23.0 || ^24.18.0 || >=26.4.0`, intersected with
`eslint-plugin-package-json`'s `^22.22.2 || >=24.15.0`), never copied
from a sibling;
the DEVICE floor is the manifest's `compatibility`
(`runtime-floors.md`), and the CI coverage leg deliberately names the measured fleet
floor (22.20). The API layer lives in
[`@olivierzal/heatzy-api`](https://github.com/OlivierZal/heatzy-api)
(GitHub Packages, sibling repo with its own CLAUDE.md) — API bugs are
fixed there, not worked around here.

`.nvmrc` stopped naming a floor on 2026-12-31: it is the Node to develop
on, 26, decided in configs, whose record on dependencies has the reasons
and the measures. The app emits the same `.homeybuild` to the byte on
22.24.0 and on 26.15.1, and the CI keeps its 22 and 22.20 legs, whose
suites are now alone in testing it on the Homey's Node. Athom's CLI gains
by it: it asks for Node 24 or newer, and `npx homey` settled for 4.4.0 under
Node 22 where Node 26 takes 4.10.0.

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
  modules, protocols): that is CONTRIBUTING.md's and `CLAUDE.md`'s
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
