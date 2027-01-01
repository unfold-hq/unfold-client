import { releaseNumber } from '../../../../src/shared/own-release/release-number.ts'

const DOWNLOADS = 'https://unfoldhq.dev/desktop/download'
const PAGE = 'https://unfoldhq.dev/desktop'
const ABOUT = 'Desktop app to run coding agents next to each other'

const UNPACK_WITHOUT_INSTALLING = [
  'Expand-7zipArchive "$dir\\`$PLUGINSDIR\\app-64.7z" "$dir"',
  'Remove-Item "$dir\\`$*", "$dir\\Uninstall*" -Force -Recurse'
]

const addressOf = ({ name }) => `${DOWNLOADS}/${name}`
const fileFor = (files, system) => files.find((file) => file.system === system)

const REPOSITORY = 'https://github.com/unfold-hq/unfold'

const describeFile = (file) => ({
  system: file.system,
  url: addressOf(file),
  bytes: file.bytes,
  sha256: file.sha256
})

function channelsFor(packages) {
  return [
    {
      name: 'Homebrew',
      system: 'mac',
      command: `brew tap unfold-hq/unfold ${REPOSITORY} && brew install --cask unfold-hq/unfold/unfold-desktop`
    },
    {
      name: 'Scoop',
      system: 'windows',
      command: `scoop bucket add unfold ${REPOSITORY}; scoop install unfold-desktop`
    },
    ...packages.map((file) => ({ name: file.label, ...describeFile(file) }))
  ]
}

export function releaseFor({ version, date, files, packages }) {
  return {
    version,
    build: releaseNumber(version),
    date,
    files: files.map(describeFile),
    channels: channelsFor(packages)
  }
}

export function scoopManifest({ version, files }) {
  const { name, sha256 } = fileFor(files, 'windows')
  return {
    version,
    description: ABOUT,
    homepage: PAGE,
    license: {
      identifier: 'MIT',
      url: 'https://github.com/unfold-hq/unfold-client/blob/main/LICENSE'
    },
    architecture: {
      '64bit': {
        url: `${addressOf({ name })}#/installer.7z`,
        hash: sha256,
        installer: { script: UNPACK_WITHOUT_INSTALLING }
      }
    },
    bin: 'resources\\bin\\orca.exe',
    shortcuts: [['Unfold.exe', 'Unfold Desktop']],
    checkver: {
      url: `${DOWNLOADS}/release.json`,
      jsonpath: '$.version'
    }
  }
}

export function homebrewCask({ version, files }) {
  const { name, sha256 } = fileFor(files, 'mac')
  const address = addressOf({ name }).replace(version, '#{version}')
  return `cask "unfold-desktop" do
  version "${version}"
  sha256 "${sha256}"

  url "${address}"
  name "Unfold Desktop"
  desc "${ABOUT}"
  homepage "${PAGE}"

  livecheck do
    url "${DOWNLOADS}/release.json"
    strategy :json do |json|
      json["version"]
    end
  end

  depends_on arch: :arm64
  depends_on :macos

  app "Unfold.app"

  zap trash: [
    "~/Library/Application Support/unfold-desktop",
    "~/Library/Logs/unfold-desktop",
    "~/Library/Preferences/dev.unfoldhq.desk.plist",
    "~/Library/Saved Application State/dev.unfoldhq.desk.savedState",
  ]
end
`
}
