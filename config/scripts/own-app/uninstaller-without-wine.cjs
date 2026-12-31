const macosVersion = require('app-builder-lib/out/util/macosVersion')

function readUninstallerWithoutWine() {
  macosVersion.isMacOsCatalina = () => true
}

module.exports = { readUninstallerWithoutWine }
