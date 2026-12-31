export function refuseRelaySocket(): never {
  throw new Error('Unfold Remote connects to the computer itself, never through a relay')
}
