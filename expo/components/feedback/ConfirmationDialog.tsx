import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, shadows, spacing, typography } from '@/constants/theme';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';

export interface ConfirmationDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
}

/**
 * Modal confirmation dialog supporting destructive actions and loading state.
 */
export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
  testID,
}: ConfirmationDialogProps): React.ReactElement {
  return (
    <Modal
      testID={testID}
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!loading) {
          onCancel();
        }
      }}
    >
      <Pressable
        style={styles.backdrop}
        onPress={() => {
          if (!loading) {
            onCancel();
          }
        }}
      >
        <Pressable style={styles.dialog} onPress={() => undefined}>
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: destructive
                  ? colors.errorBg
                  : colors.primaryLight,
              },
            ]}
          >
            <Ionicons
              name={destructive ? 'warning-outline' : 'help-circle-outline'}
              size={26}
              color={destructive ? colors.error : colors.primary}
            />
          </View>

          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.actions}>
            <View style={styles.actionItem}>
              <SecondaryButton
                title={cancelLabel}
                onPress={onCancel}
                disabled={loading}
                fullWidth
              />
            </View>
            <View style={styles.actionItem}>
              <PrimaryButton
                title={confirmLabel}
                onPress={onConfirm}
                loading={loading}
                variant={destructive ? 'danger' : 'primary'}
                fullWidth
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
    alignItems: 'center',
    ...shadows.lg,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  message: {
    ...typography.bodySmall,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
  },
  actionItem: {
    flex: 1,
  },
});
