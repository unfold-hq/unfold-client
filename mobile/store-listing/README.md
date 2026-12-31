# Store listing

What a store asks for, ready to copy. Nothing here publishes anything.

- Name, short and full description: `../fastlane/metadata/android/<language>/`, in the layout fastlane reads.
- Pictures: `images/` in the same folders. They show the app's own pages against a real Unfold Desktop with a made-up project; the frame and the line above it are added.
- Privacy: `privacy.en.md` and `privacy.nl.md`, published at https://unfoldhq.dev/desktop/privacy.

The store name is "Unfold Desktop Remote". On the home screen the app is "Unfold Remote". "Unfold" alone is taken in both stores by another company, which also owns it as a trademark for software in the United States.

## Google Play

| Question                    | Answer                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Package name                | `dev.unfoldhq.remote`, fixed for good at the first upload                                                          |
| App or game, price          | App, free                                                                                                          |
| Category                    | Tools                                                                                                              |
| Contact                     | privacy@unfoldhq.dev, https://unfoldhq.dev/desktop                                                                 |
| Ads                         | No                                                                                                                 |
| Target audience             | 18 and over                                                                                                        |
| Content rating              | Utility, no to every question                                                                                      |
| Data collected or shared    | None. Work data goes from the phone to the user's own computer, encrypted end to end, and to nobody else           |
| Data encrypted in transit   | Yes                                                                                                                |
| Account in the app          | None                                                                                                               |
| App access for the reviewer | The app needs a computer with Unfold Desktop. Give the download address, the steps below and a film of the pairing |

Steps for the reviewer: install Unfold Desktop, open Settings, Mobile, choose Generate QR code, open the app on a phone in the same network, choose Scan code.

Permissions a reviewer asks about: camera for the pairing code, microphone for dictation, photos to attach a picture, notifications for an agent that needs an answer. `usesCleartextTraffic` is on because a computer in a home network has no certificate; the messages inside that connection are encrypted by the app.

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
