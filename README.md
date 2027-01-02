# Unfold Client

Unfold Client is a soft fork of [Orca](https://github.com/stablyai/orca) by Lovecast Inc. It brings [Unfold](https://github.com/unfold-hq/unfold) to desktop and mobile. This repository maintains both apps independently of the Orca team.

- **Unfold Desktop** runs agents, terminals, worktrees, and reviews on macOS, Windows, and Linux. Create a project with an empty folder or open an existing repository.
- **Unfold Remote** pairs your phone with your computer. Both devices need a direct network connection, such as the same Wi-Fi or a private network.
- **The Unfold plugin** connects to an Unfold server you choose. You can also use the desktop app on its own.

[Release guide](docs/releases.md) · [Desktop downloads](https://unfoldhq.dev/desktop) · [Build both apps](config/scripts/own-app/README.md) · [Mobile setup](mobile/README.md)

## Staying in sync with Orca

Our baseline is [Orca v1.4.329](https://github.com/stablyai/orca/releases/tag/v1.4.329). We aim to keep desktop and mobile workflows compatible with upstream, including local agents, plugins, and direct pairing. A weekly [release check](.github/workflows/orca-parity.yml) compares this baseline with Orca’s latest stable release. We review new releases, test both clients, and document intentional differences. [How we import a release](config/scripts/own-app/README.md#follow-a-new-version).

We keep the `orca` CLI, plugin identifiers, and configuration conventions for compatibility. Unfold uses its own app identifiers and data directories. It does not use Orca's hosted accounts, relay, telemetry, crash reporting, or automatic updates. Install new releases manually.

## License

[MIT](LICENSE). Copyright © 2026 Lovecast Inc. for Orca and © 2026 WebGrip for the Unfold Client changes. Bundled components retain their [own licenses](THIRD-PARTY-NOTICES.md), including the [Apache-2.0 Unfold plugin](resources/plugins/launch/unfold-hq.unfold/LICENSE).
