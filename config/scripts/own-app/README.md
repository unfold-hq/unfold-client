# Build Unfold Desktop

Unfold Desktop is Orca without any call to its makers, under our own name. By default it sends no usage data. It asks the makers for no updates, news or switches, has no account, relay, sharing or feedback, and loads no runtime or plugin list from them. The phone app follows the same rule.

## Three layers

1. The source: the code of each service is gone. `src/main/without-maker-services.test.ts` states the rule.
2. The addresses: every address of the makers is a name under `.test` in this repository. Nobody can register such a name. `check-no-maker-hosts.mjs` fails when a packed app still holds a real one.
3. The browser engine: Chromium never resolves the makers' names (`unreachable-maker-hosts.ts`), so a page or plugin inside the app cannot reach them either.

GitHub, the model providers and a plugin's own server stay reachable. Those are the person's own choices.

## Names

`app-names.mjs` holds them all. The app is "Unfold Desktop", "Unfold" where a short name is needed, with bundle id `dev.unfoldhq.desk` and data folder `unfold-desktop`. So it runs beside the official Orca without touching its data.

These keep their Orca name on purpose, because plugins, agents and scripts rely on them: the command `orca`, `orca://` links, `ORCA_*` variables, `.orca` folders and plugin ids.

`make-icons.mjs` draws every icon from Unfold's mark (`pnpm run build:icons`).

## Project context

Open **Context** in the project sidebar and choose **Add context**. Each addition requires a destination. Local references and instructions live in this desktop profile under the folder's repository ID. The app adds instructions to ordinary local chat messages, including first prompts. Slash commands skip them. **Add to draft** inserts a file path or link into the current local chat for review. Removing a reference leaves the original file alone.

Shared instructions and links use the project's existing message to current and future agents. Shared files open the project's browser settings because they require a browser session. Choose **Add files on request** on a server that offers it. Older servers only have automatic attachments. Refresh the panel after adding files. The file delivery label and download link require a plugin that reports them.

**What can this agent access?** shows project MCP settings and the active chat's reported options and skills. Open the chat's server list or use `/mcp` to search server and tool names. Providers that only report a tool count cannot supply individual names. A listing does not grant authorization.

## The walks through the projects

`tests/e2e/unfold/projects.spec.ts` walks through the app as somebody who opens it for the first time: signing in, reading a project, choosing its folder, switching, closing, taking a project off the list, the Tasks page. A stand-in answers in place of Unfold's plugin, so it needs no server and no account.

Run them before you change anything in `components/unfold`, and add a walk for every way through that you add. A walk says what the person sees, never how it is made.

```sh
ORCA_BACKGROUND_LAUNCH=1 pnpm run test:e2e:projects
```

It takes about six minutes with the build. On Linux without a screen, put `xvfb-run` in front.

`.github/workflows/walks.yml` runs them on every pull request that changes the app. The native parts come from the official app. Merge only when they pass.

## The phone app

Unfold Remote (`mobile/`, app id `dev.unfoldhq.remote`) is Orca's phone app under our own name. `src/shared/app-lifecycle/identity/phone-app.ts` holds its name, links and addresses, for the phone and the desktop.

- **Pairing.** The desktop shows a code with the link `unfold-remote://pair`, which only our app opens. The phone also reads a pasted `orca://pair` code, but drops any relay it names (`mobile/src/pairing/pairing.ts`) and refuses to open a relay connection (`refuse-relay-socket.ts`).
- **Reach.** The phone needs the computer's address: the same Wi-Fi, or a private network such as Tailscale.
- **Notifications.** There is no push service, because that needs an account at Google and Apple. Notices arrive while the app is connected.
- **Reports.** A crash report or connection log leaves the phone only when the person shares or copies it. Google's library that reads the pairing code also counts its use; the plugin `android-no-library-usage-reports.js` leaves out the part that sends it.
- **Updates.** The app asks nobody. The license of Orca stays in Settings, About.

`mise run phone-app` builds the Android app and checks it for the makers' addresses. `mobile/README.md` has the details and `mobile/store-listing/` what a store asks for. There is no iPhone app yet: that needs a Mac and an Apple developer account.

## Install on your own Mac

Put the official Orca of the same version in `/Applications` once: it is the shell that Electron and the native programs come from. Then, in this checkout:

```sh
mise trust
mise run install-app
```

This builds the app, checks it for makers' addresses, signs it for this Mac only and puts it at `/Applications/Unfold.app`. An older one goes to the Trash. The official app is not changed. macOS sees each build as a new program, so it asks again for permissions such as notifications and screen recording.

Building the two small native apps, Computer Use and the menu bar, needs Apple's command line tools (`xcode-select --install`).

## Build it somewhere else

A Linux machine can build the app too, and write a patch that turns the official app on a Mac into ours. That Mac then needs no tools, but its Computer Use windows still say Orca, because only a Mac can build that part again.

```sh
S=config/scripts/own-app
pnpm run build:release:javascript:desktop
pnpm run build:mobile-web
pnpm run build:orcad-template --targets linux-x64-glibc
node $S/package-app.mjs --official <official Orca.app> --out <directory>
node $S/check-no-maker-hosts.mjs <directory>
node $S/write-patch.mjs --official <official Orca.app> --ours "<directory>/Unfold.app" --out <patch>
```

On the Mac:

```sh
<patch>/apply-patch.sh "/Applications/Orca.app" "/Applications/Unfold.app"
```

## Release a version

See the [Desktop and Remote release guide](../../../docs/releases.md) for channel selection, versioning, parallel builds, promotion and draft recovery.

The desktop app and the phone app share one version. It is not the version of Orca: the app keeps that one inside (`package.json`, `orca --version`), because plugins and paired computers compare it. `own-version.mjs` reads ours from `UNFOLD_DESKTOP_VERSION`, or from the last tag in a build on your own computer.

The workflows run on GitHub-hosted Ubuntu runners.

- The Mac app is packed, signed and zipped on Linux. A macOS runner checks both Finder version fields against the release version and creates a DMG from that same ZIP. About Unfold and Settings show the version, channel (local for development builds) and short source commit. `sign-app.mjs` uses `codesign` on a Mac and `rcodesign` elsewhere; `mac-signature.mjs` first takes the makers' signature out, because `rcodesign` would keep its rights and its hardened runtime.
- `native/own-app-prebuilt` contains the two Swift helpers. Refresh them on macOS with `prebuilt-parts.mjs record <part>` when their sources change. CI builds the Windows launchers from Rust source.
- `take-server-parts.mjs` takes the compiled parts of the light server from the official Linux app. The package always held those bytes.
- electron-builder asks `fpm` for the deb and the rpm. `fpm-with-nfpm.mjs` answers with `nfpm`, because `fpm` needs `ar` and `rpmbuild`.
- `linux-tools.json` and `android-tools.json` name what the scripts download, with checksums.
- Each job puts its files on the draft release itself (`release-page.mjs`). A file that is not there keeps the release hidden.

Pull requests that change packaging build the apps without publishing.

The commit messages decide the version, so the command refuses a commit that does not follow Conventional Commits. A merge commit may have any text.

### The installers

There is one for Windows, one for Linux and one for Macs with an Apple chip, and a Debian and a Fedora package. The Linux one starts before the release: `try-app.mjs` opens it, waits, reads the first screen and takes a picture. The others start on a real Mac and a real Windows after they are on unfoldhq.dev, by the workflow `on_desktop_installers.yml` of [unfold-hq/unfold](https://github.com/unfold-hq/unfold), before `release.json` tells anyone. `try-windows-installer.ps1` does the same on a Windows of your own: it installs, checks the names Windows shows, lists every name the app looked up, and uninstalls.

- `official-app.json` names the official downloads and their checksums. `fetch-official-app.mjs` refuses any other file.
- `installers.config.cjs` holds the settings of the installers. The Windows one is made on Linux, without Wine.
- The Windows launchers `orca.exe` and `orca-administrator-restart.exe` look for `Unfold.exe`, so `build-windows-launchers.mjs` builds ours. Outside Windows it links with LLVM and the libraries Rust itself ships. Do not go back to the GNU linker of Ubuntu 24.04 (binutils 2.41): it lets Windows move addresses inside thread-local code, so the command works under Wine and stops with 0xC0000005 on every real Windows.
- Nothing is signed by Apple or Microsoft, so a person confirms the first start once.
- The Mac app never uses the login keychain for its own secrets. macOS ties a keychain item to one signed build, so with our signature every release would ask for the login password. The app seals its secrets with a key of its own, `unfold-secret-key.json` in its data folder, readable by the person only (`src/main/host/own-key-storage.ts`), and Chromium gets `use-mock-keychain`. That is weaker than the keychain: a program that can read the person's files can open them, as with an SSH key without a passphrase. With a Developer ID certificate the keychain can come back. What a version up to 0.4.0 sealed is not read again, so the person signs in once more.

The plugin host reports `host-key` for the local Mac key and `os-keyring` for a system key store. If it reports `unavailable`, the bundled Unfold plugin looks for a separate file and misses an existing encrypted login.

## Tell people about a new version

Packaged Desktop checks [published releases](https://github.com/unfold-hq/unfold-client/releases) at startup and hourly. It stays on the installed channel, skips drafts and respects the configured delay for background checks. It downloads the matching installer while you work and checks its byte count and GitHub SHA-256 digest. The digest checks the download against the release. It does not independently authenticate the publisher.

In automatic mode the app waits for five minutes without input, no modal windows, no unfinished local agents and no work that would be interrupted by quitting. It retries in five minutes while busy. Manual checks keep the confirmation step. A veto cancels a pending restart. Use Settings → General to turn off background checks.

| Installation                                | How an update is applied                                                                                                                |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Apple silicon in `/Applications/Unfold.app` | Check app identity, version, signature and terminal protocol. Keep the previous bundle under `mac-releases` until the next preparation. |
| Windows x64 installed by NSIS               | Run the installer after normal shutdown and request a relaunch. Windows can require approval.                                           |
| User-owned Linux x64 AppImage               | Replace the image on its own volume and retain the prior image beside it.                                                               |
| Linux x64 deb or rpm with a package marker  | Hand the verified file to the system package installer. The system controls confirmation and privileges.                                |
| Other desktop installations                 | Check the website manifest daily and offer the download page.                                                                           |

Alpha builds in that last row read `https://unfoldhq.dev/updates/desktop/alpha.json`, built from the reviewed website manifest. Its channel must be `alpha`, and the alpha sequence is compared numerically, so alpha.10 follows alpha.9. Other builds read `/desktop/download/release.json` and compare the build number. Both only offer `https://unfoldhq.dev/desktop`, an address fixed in the app.

The Mac check accepts the same or a newer terminal protocol, because the new app [adopts older daemons](../../../src/main/daemon/providers/lifecycle/daemon-provider-init.ts). A missing, invalid or older protocol blocks the installation and shows why.

### Android Remote

Google Play installs use Play flexible updates. Play can ask for consent to download. The app requests completion while in the background. The standalone ARM64 APK checks the same GitHub release channel and streams the matching asset into Android's package installer. It verifies size and SHA-256 before committing. Android enforces package signing and can require permission and confirmation. Enable notifications to receive the confirmation request. Only the standalone APK build requests the install permission. A Play bundle cannot switch to this route.

Both routes wait at least two minutes after leaving the foreground and recheck process visibility. Android may suspend the app and defer activation. A compatible signing key is necessary for in-place upgrades. Debug builds skip automatic updates. iOS is unchanged.

The first public builds, 2 and 3 of 30 December 2026, had the version of Orca and count as 2 and 3, so they hear about 0.1.0 as well. Homebrew installs 0.1.0 over them; Scoop, apt and dnf see a lower number than 1.4.327 and ask to do that by hand.

## Ship Unfold's own plugin

The panel and status bar of Unfold are the plugin of [unfold-hq/unfold](https://github.com/unfold-hq/unfold), the same bytes its catalogue offers. It is part of the app: it is there and on at the first start, and does nothing until someone enters the address of their Unfold.

`bundle-unfold-plugin.mjs --from <Unfold clone> --catalog origin/development` puts the newest version of the catalogue in `resources/plugins/launch` and refuses bytes that the catalogue does not describe. It also copies what the plugin answers to `src/shared/unfold/unfold-contract.ts`, which the app's own Unfold screens are written against, so a type check says when they no longer fit. The plugin moves along with the app from then on. A person who installed the plugin from the catalogue keeps that one, with its own updates.

## Put a release online

`download-page/` holds what serves the installers on unfoldhq.dev, from a private R2 bucket:

- `worker.mjs` answers `/desktop/<door>/<file>`. The door `download` is open to everyone when the setting `OPEN_TO_EVERYONE` is `yes`. One other door opens only for the address whose SHA-256 is in the setting `DOOR_FINGERPRINT`; the address itself is in no file here.
- `intake.mjs` is online only while installers are brought in. It stores a part only when the checksum of that part is in its setting `PLAN`.
- `describe-installers.mjs` measures the installers and the Debian and Fedora packages, and writes the page behind the secret address, `release.json`, the Scoop manifest and the Homebrew cask in a directory of your choice.

The order: take the files from the release page, describe them, bring them in, try them on Windows, a Mac and Linux from their public address, and put `release.json` online last. From that moment the app tells people.

## Where people get it

| Channel                                                                | State                                                                                                                                                | What it still needs                                                                                                                              |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [unfoldhq.dev/desktop](https://unfoldhq.dev/desktop)                   | the installers and the Debian and Fedora packages                                                                                                    | nothing                                                                                                                                          |
| [GitHub releases](https://github.com/unfold-hq/unfold-client/releases) | Public installers and checksums for published versions                                                                                               | Check each release for Android availability.                                                                                                     |
| Homebrew and Scoop                                                     | `Casks/` and `bucket/` in [unfold-hq/unfold](https://github.com/unfold-hq/unfold), tried on real systems by its workflow `on_desktop_installers.yml` | Homebrew's own list takes only apps that Apple has checked                                                                                       |
| winget                                                                 | not there                                                                                                                                            | a pull request to `microsoft/winget-pkgs` and Microsoft's contributor agreement, signed by the owner                                             |
| Mac without a warning                                                  | not there                                                                                                                                            | an Apple Developer account of the company, then a Developer ID certificate and notarization in `sign-app.mjs` and `installers.config.cjs`        |
| Windows without a warning                                              | not there                                                                                                                                            | Microsoft Artifact Signing, for companies in the EU. Never sign `ripgrep` or `agent-browser-*`: the light server for SSH records their checksums |
| Microsoft Store                                                        | not there                                                                                                                                            | a company account and an MSIX package, or the signed installer                                                                                   |
| apt and dnf repositories                                               | not there                                                                                                                                            | a signing key of our own and a place that serves the lists                                                                                       |
| Snap and AUR                                                           | not there                                                                                                                                            | an account at each                                                                                                                               |
| Flathub                                                                | not possible                                                                                                                                         | it refuses apps that are mostly written by AI                                                                                                    |
| App Store and Google Play                                              | not there                                                                                                                                            | accounts of the company; texts and pictures are in `mobile/store-listing/`                                                                       |

The owner decided on 30 December 2026 that every account waits for the company.

## Follow a new version

The import is one commit, `chore: import Orca <version>`, without the makers' own messages, and makes no release. Commit step 5 as a `feat`, so that people get the new version.

1. Use a disposable clean checkout for each import. Run `import-upstream.mjs --from <Orca clone> --commit <tag> --into <checkout>` from a separate copy of this folder. The script replaces the checkout contents. Generate the current baseline and the candidate release with the same scripts.
2. Commit the difference between the two generated trees and cherry-pick that commit onto a branch from `main`. Resolve conflicts and update the baseline link in the root README.
3. Look for new addresses: `check-no-maker-hosts.mjs` on the official app lists them. Add new ones to `maker-hosts.mjs`.
4. Run the typecheck and the tests of the touched folders, build and check, the phone app too.
5. Put the new downloads and their checksums in `official-app.json`.
6. Start it in a closed network and compare what it asks for with the official app. Use a fresh profile for each build, allow only loopback traffic, and record attempted destinations for the same interval after the window loads. Include child processes such as the GitLab CLI. Repeat with the previous Unfold release to identify changes introduced by the import.
7. Test a Mac upgrade with a disposable profile and a local test server. Sign in once, change a setting and restart. Replace the app at the same path and start it twice more. Verify authenticated requests without another login, the saved setting, and the unchanged private key and its permissions. Both version fields in the main bundle must show the Unfold build version. Keep the upstream version in the packaged JavaScript manifest for compatibility.

The makers' own updater stays off: `looksForUpdates()` in `src/main/updater/releases/looks-for-updates.ts` is its one switch.

## Review retained upstream code

[The fork inventory](upstream-exceptions.json) records files outside the application import graph and exports with no reader. Reserved features may support future Unfold work. Disabled features stay disconnected by design. Neither state grants runtime access or turns a feature on.

Run `pnpm check:unused-export-ratchet` after an import. A file exemption uses its full path. An export exemption also requires its exact name. Remove entries when a file becomes reachable, an export acquires a reader or upstream removes it. Duplicate and stale entries fail the check. Review new findings individually and keep the upstream baselines separate. Check the actual data flow before connecting accounts, sharing or diagnostics.

The Linux package omits the upstream package repository resources. Unfold ships its own installers and does not enroll the machine in Orca's update repositories.

## Optional desktop measurements

In project view, a connected user can enable measurements in Settings. Choose separately for each connected server account. With multiple servers connected, project actions go only to the project’s server. App-wide measurements pause. Older versions of the plugin or server may not support it. Only fixed action names, outcomes and rounded elapsed milliseconds leave the renderer, with the current consent revision. No session identifiers, text, filenames or paths are collected. Switching off deletes the account’s samples on the server when confirmed.

Samples wait in memory for up to 15 seconds, with a limit of 50 per batch. Offline or excess samples can be lost. Frame timings use two animation callbacks as a presentation estimate. Output samples start at the visible chat commit when its journal grows, at most once per second. Startup measures renderer navigation through the first measurement mount. Neither measures process launch or agent readiness. The personal dashboard includes today and six previous UTC days. Shared results cover seven completed days and require five people per action and outcome.

## GitHub Packages

Every published release has one [installer package](https://github.com/orgs/unfold-hq/packages/container/package/unfold-client) version. The version omits the leading `v` from the release tag. Each installer and `SHA256SUMS` is a separate file. To download all files for a release with [ORAS](https://oras.land/), use an empty directory and run `oras pull ghcr.io/unfold-hq/unfold-client:0.1.0-alpha.5`. Verify them with `sha256sum -c SHA256SUMS`.

The [Release workflow](../../../.github/workflows/release.yml) checks the files against the published asset digests and checksum list before uploading. It reads back the registry manifest and compares every file name and digest. If the registry cannot serve the manifest yet, the job retries the read up to five times over 62 seconds. A mismatch fails immediately. A failed package upload leaves the release available. To retry or publish an older release, run Release on development with only `package_version` set. Drafts are excluded. This path does not build the app or create a release.
