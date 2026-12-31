import { useState, type ReactNode } from 'react'
import { Pressable, View, Text } from 'react-native'
import { Globe } from 'lucide-react-native'
import { OrcaLogo } from '../components/icons/OrcaLogo'
import { LIST_LEADING_INSET, ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { spacing, type, typography } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { ORCA_LICENSE } from './orca-license'
import { SettingsScreen, SettingsSection } from './settings-screen-frame'
import {
  PHONE_APP_NAME,
  PHONE_APP_SITE_URL
} from '../../../src/shared/app-lifecycle/identity/phone-app'

export default function AboutScreen({
  onBack,
  openExternal,
  versionLabel,
  onVersionPress,
  children
}: {
  onBack: () => void
  openExternal: (url: string) => Promise<unknown>
  versionLabel: string
  /** The app's hidden crash test counts taps here. */
  onVersionPress?: () => void
  /** The app's update rows, under the links. */
  children?: ReactNode
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const [error, setError] = useState(false)
  const openLink = (url: string) => {
    setError(false)
    void openExternal(url).catch(() => setError(true))
  }

  return (
    <SettingsScreen title={t('settings.aboutScreen.title', 'About')} onBack={onBack}>
      <View style={styles.brand}>
        <OrcaLogo size={28} />
        <Text style={styles.brandName}>{PHONE_APP_NAME}</Text>
        <Text style={styles.brandSub}>
          {t('settings.aboutScreen.whatItDoes', 'Your agents, from your phone')}
        </Text>
      </View>

      <SettingsSection first separatorInset={LIST_LEADING_INSET}>
        <ListRow
          key="website"
          title={PHONE_APP_SITE_URL.replace('https://', '')}
          leading={<Globe size={18} color={colors.textSecondary} />}
          accessibilityLabel={t('settings.aboutScreen.website', 'Unfold website')}
          onPress={() => openLink(PHONE_APP_SITE_URL)}
        />
      </SettingsSection>

      {children}

      {/* Not a control to a screen reader: the taps only open the crash test. */}
      <Pressable accessible={false} onPress={onVersionPress}>
        <Text style={styles.versionText}>{versionLabel}</Text>
      </Pressable>
      {error && (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {t('settings.aboutScreen.openLinkFailed', 'Could not open the link. Try again.')}
        </Text>
      )}
      <Text style={styles.licenseTitle}>
        {t('settings.aboutScreen.builtOnOrca', 'Built on Orca, which has this license:')}
      </Text>
      <Text selectable style={styles.licenseText}>
        {ORCA_LICENSE}
      </Text>
    </SettingsScreen>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  brand: {
    alignItems: 'center',
    paddingVertical: spacing.xl
  },
  brandName: {
    ...type.pageTitle,
    color: colors.textPrimary,
    marginTop: spacing.sm
  },
  brandSub: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: spacing.xs
  },
  versionText: {
    marginTop: spacing.lg,
    textAlign: 'center',
    fontSize: typography.metaSize,
    color: colors.textMuted
  },
  licenseTitle: {
    marginTop: spacing.xl,
    marginHorizontal: spacing.lg,
    fontSize: typography.metaSize,
    color: colors.textSecondary
  },
  licenseText: {
    marginTop: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
    fontSize: typography.metaSize,
    color: colors.textMuted
  },
  errorText: {
    marginTop: spacing.sm,
    textAlign: 'center',
    fontSize: typography.metaSize,
    color: colors.statusRed
  }
}))
