# Client dependency updates

The [runner](https://github.com/unfold-hq/unfold-cluster) reads the [fork configuration](../renovate.json) from the default branch and targets `development`. Keep fork processing enabled. Issues are disabled, so review proposals in [pull requests](https://github.com/unfold-hq/unfold-client/pulls).

Patch releases wait one day and minor releases wait three days. Review Electron and packaging updates separately from general dependencies. The bot opens at most two pull requests per hour and keeps at most two open. All groups require review.

A push to `main` starts the [release workflow](../.github/workflows/release.yml). Check the complete unreleased commit range with the [release rules](../.releaserc.cjs) before merging a configuration change there.
