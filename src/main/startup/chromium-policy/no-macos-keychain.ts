import { app } from 'electron'
import { keepsOwnKey } from '../../host/own-key-storage'

/** Chromium makes and reads its own login keychain item, which macOS puts behind a password prompt, unless told not to. */
export function keepChromiumOffMacosKeychain(): void {
  if (keepsOwnKey()) {
    app.commandLine.appendSwitch('use-mock-keychain')
  }
}
