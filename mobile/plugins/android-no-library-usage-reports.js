const { withAndroidManifest } = require('expo/config-plugins')

const USAGE_REPORT_SENDER =
  'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery'

module.exports = function withoutLibraryUsageReports(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest
    manifest.$['xmlns:tools'] ??= 'http://schemas.android.com/tools'
    const [application] = manifest.application
    application.service = [
      ...(application.service ?? []).filter(
        (service) => service.$['android:name'] !== USAGE_REPORT_SENDER
      ),
      { $: { 'android:name': USAGE_REPORT_SENDER, 'tools:node': 'remove' } }
    ]
    return cfg
  })
}
