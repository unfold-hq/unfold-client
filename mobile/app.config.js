// Bare expo-notifications defaults to sandbox entitlements while non-dev push-token.ts reports production, silently losing TestFlight/App Store pushes.
// Derive APNs mode from release workflow env; Expo still supplies app.json, including Fastlane version/buildNumber rewrites, for everything else.
const APS_ENVIRONMENT =
  process.env.ORCA_IOS_APS_ENVIRONMENT === 'production' ? 'production' : 'development'

const { phoneAppVersion } = require('../config/scripts/own-app/phone-app-version.cjs')

const releaseOf = (config) => phoneAppVersion(process.env.PHONE_APP_VERSION || config.version)

module.exports = ({ config }) => ({
  ...config,
  version: releaseOf(config).version,
  android: {
    ...config.android,
    permissions:
      process.env.UNFOLD_PHONE_KIND === 'apk'
        ? [...(config.android.permissions ?? []), 'android.permission.REQUEST_INSTALL_PACKAGES']
        : config.android.permissions,
    versionCode: releaseOf(config).androidVersionCode
  },
  // `expo run` installs a dev-client build cached for the current native fingerprint instead of
  // rebuilding; scripts/native-client.mjs populates the cache.
  buildCacheProvider: { plugin: './scripts/native-build-cache.cjs' },
  ios: {
    ...config.ios,
    entitlements: { ...config.ios?.entitlements, 'aps-environment': APS_ENVIRONMENT }
  },
  plugins: (config.plugins ?? []).map((plugin) =>
    plugin === 'expo-notifications'
      ? [
          'expo-notifications',
          {
            enableBackgroundRemoteNotifications: true,
            mode: APS_ENVIRONMENT,
            icon: './assets/notification-icon.png'
          }
        ]
      : plugin
  )
})
