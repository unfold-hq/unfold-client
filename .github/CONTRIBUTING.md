# Contributing to Unfold Client

Start from [development](https://github.com/unfold-hq/unfold-client/tree/development) and open a pull request against that branch in [unfold-hq/unfold-client](https://github.com/unfold-hq/unfold-client). Merging starts the [alpha release workflow](workflows/release.yml). Use the published installers to verify delivery. The [desktop build guide](../config/scripts/own-app/README.md) explains how the desktop fork is built. Follow the [style guide](../docs/STYLEGUIDE.md) for renderer changes.

## Targeting local tests

Run `pnpm install --frozen-lockfile` in your checkout. For a renderer change use `pnpm tc:web`. Run the relevant test file with `pnpm test <file> --maxWorkers=2`. Keep test windows in the background with `ORCA_BACKGROUND_LAUNCH=1`.

For project navigation, extend the [project walks](../tests/e2e/unfold/projects.spec.ts). Use the [stand-in](../tests/e2e/unfold/unfold-stand-in.ts) for project data so the walk can run without an account or paid work. Run `ORCA_BACKGROUND_LAUNCH=1 pnpm run test:e2e:projects`. The [walks workflow](workflows/walks.yml) exercises the same paths in CI.

For changes to the [project lead](../docs/readme/projectleider.md), verify the selected project after navigation. Check that a draft cannot be sent to a different project and that an empty recipient list cannot start work.

Run `pnpm check:changed` before pushing. Report any failed checks and the steps needed to reproduce them.
