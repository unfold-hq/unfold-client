import { translate } from '@/i18n/i18n'
import type { UnfoldInput, UnfoldOutput, UnfoldRequestName } from '#shared/unfold/unfold-bridge'

export class UnfoldProblem extends Error {
  constructor(
    message: string,
    /** Why the app's own plugin did not answer; empty when Unfold itself said no. */
    readonly code: string
  ) {
    super(message)
  }
}

type InputOf<K extends UnfoldRequestName> =
  UnfoldInput<K> extends undefined ? [] : [input: UnfoldInput<K>]

/** Asks Unfold through the plugin that goes with the app, which holds the sign-in. */
export async function askUnfold<K extends UnfoldRequestName>(
  name: K,
  ...[input]: InputOf<K>
): Promise<UnfoldOutput<K>> {
  const bridge = window.api.unfold
  if (!bridge) {
    throw new UnfoldProblem(
      translate('unfold.noBridge', 'Open the desktop app to work with Unfold.'),
      'unavailable'
    )
  }
  const answer = await bridge.request({ name, input })
  if (!answer.ok) {
    throw new UnfoldProblem(
      answer.code === 'unknown_method'
        ? translate(
            'unfold.oldPlugin',
            'You installed Unfold’s plugin yourself, and it is older than the app. Update it in Settings, under Plugins.'
          )
        : answer.message,
      answer.code
    )
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the plugin answers per `Requests` in unfold-contract, which goes with the app.
  return answer.output as UnfoldOutput<K>
}
