const { join } = require('node:path')
const base = require('../../electron-builder.config.cjs')
const { ownVersion } = require('./own-version.mjs')
const { readUninstallerWithoutWine } = require('./uninstaller-without-wine.cjs')

const version = ownVersion()
const DISPLAY_NAME = 'Unfold Desktop'
const MAINTAINER = 'WebGrip'
const NOT_BESIDE_THE_OFFICIAL_PACKAGE = ['--conflicts', 'orca-ide']
const installerName = (platform) => `Unfold-Desktop-${version}-${platform}.\${ext}`

const linuxPackage = (settings) => ({
  ...settings,
  packageName: 'unfold-desktop',
  artifactName: installerName('linux'),
  fpm: [...settings.fpm, ...NOT_BESIDE_THE_OFFICIAL_PACKAGE]
})

if (process.platform === 'linux') {
  readUninstallerWithoutWine()
  process.env.CUSTOM_FPM_PATH = join(__dirname, 'fpm-with-nfpm.mjs')
}

module.exports = {
  appId: base.appId,
  extraMetadata: { version },
  productName: base.productName,
  protocols: base.protocols,
  toolsets: base.toolsets,
  electronVersion: base.electronVersion,
  directories: { buildResources: 'resources/build', output: process.env.UNFOLD_INSTALLERS_DIR },
  publish: null,
  win: {
    executableName: base.win.executableName,
    icon: 'resources/build/icon.ico',
    target: ['nsis']
  },
  nsis: {
    ...base.nsis,
    artifactName: installerName('windows'),
    shortcutName: DISPLAY_NAME,
    uninstallDisplayName: DISPLAY_NAME,
    differentialPackage: false
  },
  linux: { ...base.linux, target: ['AppImage'], extraResources: [], maintainer: MAINTAINER },
  appImage: { artifactName: installerName('linux') },
  deb: linuxPackage(base.deb),
  rpm: linuxPackage(base.rpm),
  mac: {
    icon: 'resources/build/icon.icns',
    identity: null,
    artifactName: installerName('mac-${arch}')
  },
  dmg: { ...base.dmg, artifactName: installerName('mac-${arch}') }
}
