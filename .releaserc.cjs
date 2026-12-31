const { makeConfig } = require('@webgrip/semantic-release-config')

module.exports = makeConfig({
  forge: 'github',
  draftRelease: true,
  branches: [
    'main',
    { name: 'rc', channel: 'rc', prerelease: 'rc' },
    { name: 'development', channel: 'alpha', prerelease: 'alpha' }
  ]
})
