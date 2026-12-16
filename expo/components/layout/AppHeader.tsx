import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { colors, layout, radii, ROLE_THEMES, spacing, typography } from '@/constants/theme';
import { useAuthStore } from '@/store/auth.store';

export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  isOffline?: boolean;
  unreadCount?: number;
  onNotificationPress?: () => void;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Top application bar with optional back navigation, hospital/role subtitle,
 * offline indicator pill, and notification bell with unread badge.
 */
export function AppHeader({
  title,
  subtitle,
  showBack = false,
  onBackPress,
  isOffline = false,
  unreadCount = 0,
  onNotificationPress,
  rightAction,
  style,
  testID,
}: AppHeaderProps): React.ReactElement {
  const role = useAuthStore((s) => s.user?.role);
  const roleTheme = role ? ROLE_THEMES[role] : undefined;
  const iconColor = roleTheme ? colors.white : colors.textPrimary;
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        roleTheme && {
          backgroundColor: roleTheme.headerBg,
          borderBottomWidth: 2,
          borderBottomColor: roleTheme.headerBorder,
        },
        style,
      ]}
    >
      <View style={styles.left}>
        {showBack ? (
          <Pressable
            onPress={onBackPress}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && (roleTheme ? styles.iconPressedDark : styles.iconPressed),
            ]}
          >
            <AppIcon name="arrow-back" size={22} color={iconColor} />
          </Pressable>
        ) : null}
        <View style={styles.titleBlock}>
          <Text
            style={[styles.title, roleTheme && styles.titleOnDark]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, roleTheme && styles.subtitleOnDark]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.right}>
        {isOffline ? (
          <View
            style={styles.offlinePill}
            accessibilityRole="text"
            accessibilityLabel="Offline mode"
          >
            <AppIcon name="cloud-offline-outline" size={14} color={colors.warning} />
            <Text style={styles.offlineText}>Offline</Text>
          </View>
        ) : null}

        {rightAction}

        {onNotificationPress ? (
          <Pressable
            onPress={onNotificationPress}
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
            }
            hitSlop={8}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && (roleTheme ? styles.iconPressedDark : styles.iconPressed),
            ]}
          >
            <AppIcon
              name="notifications-outline"
              size={22}
              color={iconColor}
              animation={unreadCount > 0 ? 'tremor' : 'none'}
            />
            {unreadCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{badgeText}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: layout.headerHeight,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    ...typography.h3,
  },
  titleOnDark: {
    color: colors.white,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 1,
  },
  subtitleOnDark: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  iconPressedDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warningBg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
  },
  offlineText: {
    ...typography.caption,
    color: colors.warning,
    fontSize: 11,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: radii.full,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
});
