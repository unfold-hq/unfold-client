# Releasing Unfold Desktop and Remote

[Build runs](https://github.com/unfold-hq/unfold-client/actions/workflows/release.yml) · [Published downloads](https://github.com/unfold-hq/unfold-client/releases) · [Installer distribution](../config/scripts/own-app/README.md#put-a-release-online) · [Android signing](../mobile/README.md#android-release-signing)

**Desktop and Remote start together at 0.1.0.** The branch selects the channel for both apps. A channel tells testers how far a build has progressed. It is independent of the operating system.

## From the first alpha to stable

| Branch        | Desktop         | Remote          | Who gets it                                      |
| ------------- | --------------- | --------------- | ------------------------------------------------ |
| `development` | `0.1.0-alpha.1` | `0.1.0-alpha.1` | Early testers on GitHub                          |
| `rc`          | `0.1.0-rc.1`    | `0.1.0-rc.1`    | Testers checking a candidate for stable          |
| `main`        | `0.1.0`         | `0.1.0`         | GitHub Latest, then verified stable distribution |

These are the first intended versions. Check the release page for availability. A tag can exist while one build has failed and the release is still a draft.

The [release configuration](../.releaserc.cjs) uses WebGrip semantic-release. The internal `v0.0.0` tag marks the fork boundary. Keep it so older Orca commits stay outside the release calculation. The first feature after the boundary starts the 0.1.0 series. The Orca version in the root package and CLI supports compatibility and has its own lifecycle.

## What runs today

The [workflow](../.github/workflows/release.yml) on development uses a single tag and a single draft for both apps. The first alpha was tagged before the parallel desktop jobs landed. A rebuild uses the selected branch's workflow and checks out the source at the release tag.

```mermaid
flowchart TD
    V["Decide version and create draft"] --> D["Build shared desktop code"]
    V --> A["Android APK"]
    D --> M["macOS arm64 ZIP"]
    D --> W["Windows x64 EXE"]
    D --> L["Linux x64 AppImage, deb, rpm"]
    L --> T["Start the AppImage"]
    M --> P["Verify six files and write SHA256SUMS"]
    W --> P
    T --> P
    A --> P
    P --> G["Publish on GitHub"]
```

All packaging jobs run on Ubuntu. The Linux smoke test starts the AppImage. Test the Windows and Mac builds on their own systems before recommending them. Android release builds without a private signing key use a test key. Treat those APKs as test builds. iOS has a [development setup](../mobile/README.md) but no signed release job. Separate install profiles, TestFlight and automatic store publishing are outside this workflow.

## Promote a tested commit

1. Push a conventional feature or fix to development. Check the version job, the installer jobs and the final publish job. Confirm the prerelease is visible and verify the downloads against `SHA256SUMS`.
2. Pair Remote with Desktop. Check a blank project, an existing repository, a terminal session and reconnecting from the phone. Check the app version and signing identity on each system.
3. After approval, create or fast-forward `rc` at the published alpha's exact commit. Verify the RC downloads again. Promotion rebuilds the tagged source with a new version. A merge commit changes the SHA and fails the promotion check.
4. After RC approval, fast-forward `main` to that published RC commit. Verify the stable release. Follow the [distribution procedure](../config/scripts/own-app/README.md#put-a-release-online) to test the hosted files, Homebrew and Scoop. Publish the stable update feed last. Never point it at prereleases.

### Recover a draft

Open the failed step in Actions. Retry a transient failure on the same run. For a workflow-only correction, run Release on the matching branch with the exact draft version, for example `0.1.0-alpha.1` without the leading v. An empty field asks for a new version decision. Changes to application source require a new tag. Never move a published tag or replace published binaries.

If Gradle reports conflicting SDK paths, check that the build uses the pinned `ANDROID_HOME` without a second runner-provided `ANDROID_SDK_ROOT`. If one job fails, the other jobs can finish and upload files. Publication waits for every required asset.

## Which changes should ship in future

Selective releases are a design proposal. Today a release builds both apps. The proposed split keeps the same alpha, RC and stable progression for both products. An unaffected app keeps its last published version. Show the actual channel and version in download listings and omit any empty channel.

| Change                                      | Desktop targets                                 | Remote targets                                 |
| ------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| Shared Electron UI                          | All three                                       | None                                           |
| Windows launcher or Mac menu bar            | Affected platform                               | None                                           |
| Workspace page served by Desktop to a phone | All three                                       | Only if the native client also changes         |
| Native pairing, home or settings            | None                                            | Android and eventually iOS                     |
| Android build or native Android code        | None                                            | Android                                        |
| Shared protocol                             | Test both ends and ship changed implementations | Check pairing with the prior supported Desktop |
| Documentation only                          | None                                            | None                                           |

Use the shipped dependencies to decide impact. The desktop bundle includes mobile web pages, so a mobile path alone cannot decide which app ships. Before enabling independent versions, track the last tested installer, digest and source commit per platform and channel. Keep the existing download for an unchanged platform and test compatibility across versions.

## Moving existing installations to 0.1.0

A previous Desktop distribution used 0.4.1. Its numeric version is higher than 0.1.0. Existing clients that compare build numbers will not offer the new version automatically. For the switch, test an explicit reinstall with a backed-up profile and verify settings, projects and pairing. Review Android version codes and signing certificates separately. Do not remove user data to reset a release number.

### Cutover checklist

1. Keep the 0.4.1 website downloads, Homebrew cask and Scoop manifest available throughout alpha and RC. Wait for a public, stable `v0.1.0` release with a successful publication job. A tag or draft alone is insufficient.
2. Stage all five Desktop installers alongside 0.4.1. Verify the downloaded bytes against the new SHA256SUMS. Test installation and launch on macOS, Windows and Linux, including the reinstall path above.
3. Switch the download page, Homebrew cask and Scoop manifest to 0.1.0 with the new hashes. Verify the public URLs and package installs. Publish `release.json` last and read it back.
4. If any check fails, keep the old files and restore affected links. Once all checks pass and no active channel references 0.4.1, remove only the superseded 0.4.1 Desktop downloads. Verify the new downloads again.

Keep Git history, release tags, user data and other applications intact.
