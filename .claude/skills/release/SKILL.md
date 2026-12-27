---
name: release
description: Release com.heatzy to the Homey App Store, from the changelog entry to the page of the build.
disable-model-invocation: true
---

# Release to the Homey App Store

1. Check that the release carries something a user can observe. Otherwise
   cut none: it burns a version number and a review of the store.
2. Choose the version. A number the store has rejected cannot be used
   again: take the next patch.
3. Write its entry in `.homeychangelog.json`, under the new version, in
   English and in French and in no other language: what a user will notice,
   in their words, without listing everything.
4. Bump `version` in `.homeycompose/app.json`, then align `package.json`
   with `npm version X.Y.Z --no-git-tag-version`.
5. Run `npm run homey:validate`, which generates `app.json` again, then the
   full suite.
6. Open the pull request, and have it merged.
7. Publish the GitHub release `vX.Y.Z` on that commit of `main`.
   `publish.yml` uploads the app to the store.
8. Follow that run to its end. Its second job prints the page of the build
   in the run's summary: the version goes public from there, by hand.

Never bring back `update-version.yml`, which pushed to `main` by itself.
