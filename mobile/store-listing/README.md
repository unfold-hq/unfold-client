# Store listing

Draft listing. Review data handling for the deployed project service and publish the reviewed privacy notice before submitting the listing.

- Name, short and full description: `../fastlane/metadata/android/<language>/`, in the layout fastlane reads.
- Pictures: `images/` in the same folders. They show the app's own pages against a real Unfold Desktop with a made-up project; the frame and the line above it are added.
- Privacy: `privacy.en.md` and `privacy.nl.md`, intended for https://unfoldhq.dev/desktop/privacy.

The Google Play and home screen name is "Unfold Remote". The iOS listing draft uses "Unfold Desktop Remote". "Unfold" alone is taken in both stores by another company, which also owns it as a trademark for software in the United States.

## Google Play

Use the localized icon and feature graphic in each Android listing. After the first app is published, use [the developer icon](google-play/developer-icon.png) and [header](google-play/developer-header.png) for the [Unfold HQ developer profile](https://support.google.com/googleplay/android-developer/answer/9873827).

| Question                    | Answer                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| Package name                | `dev.unfoldhq.remote`, fixed for good at the first upload                                        |
| App or game, price          | App, free                                                                                        |
| Category                    | Tools                                                                                            |
| Contact                     | privacy@unfoldhq.dev, https://unfoldhq.dev/desktop                                               |
| Ads                         | No                                                                                               |
| Target audience             | 18 and over                                                                                      |
| Content rating              | Utility, no to every question                                                                    |
| Data collected or shared    | Review sign-in, project and session data with the server operator before completing Data safety. |
| Data encrypted in transit   | Yes                                                                                              |
| Account in the app          | Optional Android sign-in for projects                                                            |
| App access for the reviewer | Provide pairing steps and a dedicated test account for reviewing project access.                 |

Steps for the reviewer: install Unfold Desktop, open Settings, Mobile, choose Generate QR code, open the app on a phone in the same network, choose Scan code.

Permissions a reviewer asks about: camera for the pairing code, microphone for dictation, photos to attach a picture, notifications for an agent that needs an answer. `usesCleartextTraffic` is on because a computer in a home network has no certificate; the messages inside that connection are encrypted by the app.

### Android releases

The [release workflow](../../.github/workflows/release.yml) defaults to no Play delivery. The Google Play jobs run only after a push publishes a GitHub release. They build the ARM64 bundle separately from the APK and sign it on a fresh runner. Stable releases only create a draft. They never start a public rollout.

1. Create the app in [Play Console](https://play.google.com/console/). Use Play App Signing with a new Google-managed signing key for a new app. For an existing app, confirm its package and registered upload certificate first. The GitHub test APK uses a public debug key. Never register that key. Users switching from the test APK should expect a fresh install and pairing. Save work and check access before removing the test app.
2. Create the GitHub environment `google-play-testing`, restricted to protected `development` and `rc` branches. Store the base64 upload keystore as `PLAY_UPLOAD_KEY_BASE64`, with `PLAY_STORE_PASSWORD` and `PLAY_KEY_PASSWORD` as environment secrets. Set environment variables `PLAY_KEY_ALIAS` and `PLAY_UPLOAD_SHA256` (64 hex digits, no separators). Keep the original key in the organization's secret store.
3. Set repository variable `PLAY_MODE` to `bootstrap`. On the next development alpha, download the signed `play-first-upload` artifact within three days. Upload its bundle manually to internal testing, complete the console requirements, add testers and share the opt-in link. Use a new version code on subsequent releases.
4. Enable the [Google Play Developer API](https://developers.google.com/android-publisher/getting_started). Grant a dedicated service account access only to this app and testing releases. Configure [Workload Identity Federation](https://github.com/google-github-actions/auth) for this repository, workflow, environment and protected branch refs only. Set `PLAY_PROVIDER` and `PLAY_SERVICE_ACCOUNT` in the environment. No Google account key file is required.
5. Set `PLAY_MODE` to `validate` to check the next release and discard the edit. Avoid simultaneous Console edits. Set it to `publish` to submit subsequent development alphas to internal testing. To also submit RC builds from `rc`, configure the default closed track (`alpha`) with testers and set repository variable `PLAY_CLOSED` to `true`. Remove `PLAY_MODE` to stop future delivery. Keep the testing identity separate from production.
6. For stable releases, create a separate `google-play-production` environment limited to protected `main`. Require an independent reviewer, prevent self-review and configure the same upload certificate with a separate federated service account limited to this app and the production workflow. Only then set repository variable `PLAY_STABLE_DRAFTS` to `true`. After approval, the job validates or saves a production **draft**. Review the store listing, data disclosures and release in Play Console before manually starting rollout. A pending draft or staged rollout blocks replacement.

## App Store

| Question      | Answer                                                                           |
| ------------- | -------------------------------------------------------------------------------- |
| Bundle ID     | `dev.unfoldhq.remote`                                                            |
| Name          | Unfold Desktop Remote                                                            |
| Subtitle      | Coding agents on your phone                                                      |
| Category      | Developer Tools                                                                  |
| Keywords      | coding agent,terminal,ssh,git,developer,remote,worktree,code review,desktop,pair |
| Privacy label | Data not collected                                                               |
| Encryption    | Exempt: standard algorithms only, `ITSAppUsesNonExemptEncryption` is false       |

An iPhone build needs a Mac and an Apple Developer account. It has not been made yet.
