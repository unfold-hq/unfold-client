import type { Translate } from '@/i18n/use-translate'
import type { Landing } from './landings'

/** Where work stands on its way in, in one sentence. */
export function landingWords(
  { work, phase, stand, why, checks, after }: Landing,
  t: Translate
): string {
  const { into } = work
  switch (phase) {
    case 'approach':
      return t('unfold.landing.approach', 'Next to go into {{into}}', { into })
    case 'checks':
      return checks
        ? t(
            'unfold.landing.checks',
            'Checks run, {{done}} of {{of}} done. It goes in when they pass.',
            {
              done: checks.done,
              of: checks.of
            }
          )
        : t('unfold.landing.waits', 'It goes in as soon as the checks pass.')
    case 'updating':
      return t('unfold.landing.updating', 'Gets the latest of {{into}} first', { into })
    case 'landing':
      return t('unfold.landing.landing', 'Goes into {{into}} now', { into })
    case 'landed':
      return t('unfold.landing.landed', 'It is in {{into}}', { into })
    case 'round':
      if (stand === 'moved') {
        return t('unfold.landing.moved', 'Something was added since you looked. Look at it again.')
      }
      return stand === 'conflict' && after
        ? t('unfold.landing.conflictAfter', 'No longer fits since “{{title}}” went in', {
            title: after.title
          })
        : why
  }
}
