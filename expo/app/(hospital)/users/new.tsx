import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { z } from 'zod';
import {
  AppCard,
  AppHeader,
  AppIcon,
  FormInput,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { createHospitalUser } from '@/services/user.service';
import { useAuthStore } from '@/store/auth.store';

const addUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(150, 'Full name is too long'),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(100, 'Username is too long')
      .regex(/^\S+$/, 'Username cannot contain spaces'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string().min(1, 'Please confirm the password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export default function AddHospitalUserScreen(): React.ReactElement {
  const router = useRouter();
  const currentUser = useAuthStore((s) => s.user);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    username?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const clearFieldError = (field: keyof typeof fieldErrors) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const handleSubmit = async () => {
    const parsed = addUserSchema.safeParse({
      name,
      username,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: typeof fieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof typeof fieldErrors;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setSubmitting(true);

    try {
      const created = await createHospitalUser({
        name: parsed.data.name,
        username: parsed.data.username,
        password: parsed.data.password,
      });

      setPassword('');
      setConfirmPassword('');
      router.replace({
        pathname: '/(hospital)/users',
        params: { created: created.username },
      } as never);
    } catch (err) {
      setSubmitError(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <AppHeader
      title="Add Hospital User"
      subtitle={currentUser?.hospitalName || undefined}
      showBack
      onBackPress={() => router.back()}
    />
  );

  return (
    <ScreenContainer header={header} keyboardAvoiding>
      <AppCard style={styles.card}>
        <View style={styles.scopeBox}>
          <View style={styles.scopeRow}>
            <Text style={styles.scopeLabel}>Role</Text>
            <Text style={styles.scopeValue}>Hospital Desk</Text>
          </View>
          <View style={styles.scopeRow}>
            <Text style={styles.scopeLabel}>Hospital</Text>
            <Text style={styles.scopeValue}>
              {currentUser?.hospitalName ?? 'Assigned Hospital'}
            </Text>
          </View>
        </View>

        {submitError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <AppIcon name="alert-circle" size={18} color={colors.error} />
            <Text style={styles.errorText}>{submitError}</Text>
          </View>
        ) : null}

        <FormInput
          label="Full Name"
          required
          placeholder="Enter full name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            clearFieldError('name');
          }}
          error={fieldErrors.name}
          disabled={submitting}
          returnKeyType="next"
        />

        <FormInput
          label="Username"
          required
          placeholder="Enter unique username"
          value={username}
          onChangeText={(v) => {
            setUsername(v);
            clearFieldError('username');
          }}
          error={fieldErrors.username}
          autoCapitalize="none"
          autoCorrect={false}
          disabled={submitting}
          returnKeyType="next"
        />

        <FormInput
          label="Password"
          required
          placeholder="Minimum 6 characters"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            clearFieldError('password');
          }}
          error={fieldErrors.password}
          secureTextEntry
          autoCapitalize="none"
          disabled={submitting}
          returnKeyType="next"
        />

        <FormInput
          label="Confirm Password"
          required
          placeholder="Re-enter password"
          value={confirmPassword}
          onChangeText={(v) => {
            setConfirmPassword(v);
            clearFieldError('confirmPassword');
          }}
          error={fieldErrors.confirmPassword}
          secureTextEntry
          autoCapitalize="none"
          disabled={submitting}
          returnKeyType="done"
          onSubmitEditing={() => void handleSubmit()}
        />

        <View style={styles.actions}>
          <SecondaryButton
            title="Cancel"
            onPress={() => router.back()}
            disabled={submitting}
            style={styles.flexOne}
          />
          <PrimaryButton
            title="Create User"
            onPress={() => void handleSubmit()}
            loading={submitting}
            disabled={submitting}
            style={styles.flexOne}
          />
        </View>
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  scopeBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  scopeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  scopeLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  scopeValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radii.md,
    padding: spacing.md,
  },
  errorText: {
    flex: 1,
    ...typography.bodySmall,
    color: colors.error,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flexOne: {
    flex: 1,
  },
});
