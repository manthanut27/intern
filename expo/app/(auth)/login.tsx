import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  AppCard,
  AppIcon,
  FormInput,
  PrimaryButton,
  ScreenContainer,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { loginSchema } from '@/features/auth/auth.schema';
import { getHomeRouteForRole } from '@/features/auth/role-routing';
import { useAuthStore } from '@/store/auth.store';

interface SeededAccountInfo {
  role: string;
  name: string;
  username: string;
  password: string;
}

const LOGIN_INFO_ACCOUNTS: SeededAccountInfo[] = [
  {
    role: 'Hospital Desk',
    name: 'Ananya Desai',
    username: 'desk_hosp_a',
    password: 'Demo@123',
  },
  {
    role: 'Medical Officer',
    name: 'Dr. Arjun Sen',
    username: 'mo_dr_sen',
    password: 'Demo@123',
  },
  {
    role: 'Claims Manager',
    name: 'Neha Gupta',
    username: 'cm_neha',
    password: 'Demo@123',
  },
  {
    role: 'Member',
    name: 'Aarav Sharma',
    username: 'member_aarav',
    password: 'Demo@123',
  },
];

export default function LoginScreen(): React.ReactElement {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const authError = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [infoExpanded, setInfoExpanded] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    password?: string;
  }>({});

  const handleSelectAccount = (account: SeededAccountInfo) => {
    setUsername(account.username);
    setPassword(account.password);
    setFieldErrors({});
    if (authError) {
      clearError();
    }
  };

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    if (fieldErrors.username) {
      setFieldErrors((prev) => ({ ...prev, username: undefined }));
    }
    if (authError) {
      clearError();
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (authError) {
      clearError();
    }
  };

  const handleSubmit = async () => {
    const parsed = loginSchema.safeParse({ username, password });
    if (!parsed.success) {
      const nextErrors: { username?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'username' && !nextErrors.username) {
          nextErrors.username = issue.message;
        }
        if (key === 'password' && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    const ok = await login({
      username: parsed.data.username,
      password: parsed.data.password,
    });

    if (ok) {
      const currentUser = useAuthStore.getState().user;
      if (currentUser && currentUser.role !== 'ADMIN') {
        router.replace(getHomeRouteForRole(currentUser.role) as Href);
      }
    }
  };

  return (
    <ScreenContainer
      scroll
      keyboardAvoiding
      backgroundColor="#f1f7f4"
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.brandHeader}>
        <View style={styles.logoContainer}>
          <AppIcon name="shield-pulse" size={32} color="#6ee7b7" animation="pulse" />
        </View>
        <View style={styles.brandAccentBar} />
        <Text style={styles.appTitle}>Health Cashless Pre-Auth</Text>
      </View>

      <AppCard style={styles.formCard} elevated>
        {authError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <AppIcon
              name="alert-circle"
              size={20}
              color={colors.error}
              style={styles.errorIcon}
              animation="pop"
            />
            <Text style={styles.errorBannerText}>{authError}</Text>
          </View>
        ) : null}

        <View style={styles.fields}>
          <FormInput
            label="Email or Username"
            required
            placeholder="Enter username or email"
            value={username}
            onChangeText={handleUsernameChange}
            error={fieldErrors.username}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            returnKeyType="next"
            disabled={isLoading}
            leftIcon={
              <AppIcon name="person-outline" size={18} color={colors.textMuted} />
            }
          />

          <FormInput
            label="Password"
            required
            placeholder="Enter password"
            value={password}
            onChangeText={handlePasswordChange}
            error={fieldErrors.password}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password"
            returnKeyType="done"
            onSubmitEditing={() => void handleSubmit()}
            disabled={isLoading}
            leftIcon={
              <AppIcon
                name="lock-closed-outline"
                size={18}
                color={colors.textMuted}
              />
            }
          />
        </View>

        <View style={styles.submitWrap}>
          <PrimaryButton
            title="Sign In"
            onPress={() => void handleSubmit()}
            loading={isLoading}
            fullWidth
          />
        </View>
      </AppCard>

      <AppCard style={styles.infoCard}>
        <Pressable
          onPress={() => setInfoExpanded((prev) => !prev)}
          style={styles.infoHeader}
          accessibilityRole="button"
        >
          <View style={styles.infoTitleRow}>
            <AppIcon
              name="information-circle-outline"
              size={20}
              color={colors.primary}
            />
            <Text style={styles.infoTitle}>Login Information</Text>
          </View>
          <AppIcon
            name={infoExpanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.textSecondary}
          />
        </Pressable>

        {infoExpanded ? (
          <View style={styles.infoBody}>
            <Text style={styles.infoNote} numberOfLines={1}>
              Tap to fill · Auto-locks after 30m idle · Admin web-only
            </Text>
            <View style={styles.accountList}>
              {LOGIN_INFO_ACCOUNTS.map((account) => (
                <Pressable
                  key={account.username}
                  onPress={() => handleSelectAccount(account)}
                  disabled={isLoading}
                  style={({ pressed }) => [
                    styles.accountRow,
                    pressed && styles.accountRowPressed,
                  ]}
                >
                  <View style={styles.accountLeft}>
                    <Text style={styles.accountRole}>{account.role}</Text>
                    <Text style={styles.accountName}>{account.name}</Text>
                  </View>
                  <View style={styles.accountRight}>
                    <Text style={styles.accountCreds}>
                      {account.username} / {account.password}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.xl,
  },
  brandHeader: {
    alignItems: 'center',
    backgroundColor: '#042219',
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: '#064030',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  logoContainer: {
    width: 64,
    height: 64,
    borderRadius: radii.xl,
    backgroundColor: '#064030',
    borderWidth: 1,
    borderColor: 'rgba(110, 231, 183, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  brandAccentBar: {
    width: 36,
    height: 3,
    borderRadius: radii.full,
    backgroundColor: '#6ee7b7',
    marginBottom: spacing.sm,
  },
  appTitle: {
    ...typography.h1,
    color: '#ffffff',
    textAlign: 'center',
  },
  formCard: {
    backgroundColor: '#ffffff',
    gap: spacing.lg,
  },
  infoCard: {
    gap: spacing.md,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  infoTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  infoBody: {
    gap: spacing.sm,
  },
  infoNote: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  accountList: {
    gap: spacing.xs,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  accountRowPressed: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  accountLeft: {
    flex: 1,
  },
  accountRole: {
    ...typography.label,
    fontSize: 13,
    color: colors.textPrimary,
  },
  accountName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  accountRight: {
    alignItems: 'flex-end',
  },
  accountCreds: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorIcon: {
    marginTop: 1,
  },
  errorBannerText: {
    flex: 1,
    ...typography.bodySmall,
    color: colors.error,
    fontWeight: '500',
  },
  fields: {
    gap: spacing.lg,
  },
  submitWrap: {
    marginTop: spacing.xs,
  },
});
