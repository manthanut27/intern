import React from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenContainer,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/notification.service';
import type { NotificationItem, NotificationType } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const NOTIFICATION_ICON_MAP: Record<
  NotificationType,
  { name: IconName; color: string; bg: string }
> = {
  PREAUTH_SUBMITTED: {
    name: 'document-text-outline',
    color: colors.info,
    bg: colors.infoBg,
  },
  PREAUTH_QUERY: {
    name: 'help-circle-outline',
    color: colors.warning,
    bg: colors.warningBg,
  },
  PREAUTH_APPROVED: {
    name: 'checkmark-circle-outline',
    color: colors.success,
    bg: colors.successBg,
  },
  PREAUTH_REJECTED: {
    name: 'close-circle-outline',
    color: colors.error,
    bg: colors.errorBg,
  },
  ENHANCEMENT_DECISION: {
    name: 'trending-up-outline',
    color: colors.info,
    bg: colors.infoBg,
  },
  SETTLEMENT_PENDING: {
    name: 'wallet-outline',
    color: colors.warning,
    bg: colors.warningBg,
  },
  SETTLEMENT_APPROVED: {
    name: 'cash-outline',
    color: colors.success,
    bg: colors.successBg,
  },
  PAYMENT_RECORDED: {
    name: 'card-outline',
    color: colors.success,
    bg: colors.successBg,
  },
  SLA_WARNING: {
    name: 'alarm-outline',
    color: colors.error,
    bg: colors.errorBg,
  },
};

export default function NotificationsScreen(): React.ReactElement {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    data: notifications = [],
    isLoading,
    isRefetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: (_data, notificationId) => {
      queryClient.setQueryData<NotificationItem[]>(['notifications'], (prev) =>
        (prev ?? []).map((item) =>
          item.id === notificationId ? { ...item, read: true } : item,
        ),
      );
    },
  });

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      queryClient.setQueryData<NotificationItem[]>(['notifications'], (prev) =>
        (prev ?? []).map((item) => ({ ...item, read: true })),
      );
    },
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handlePressItem = (item: NotificationItem) => {
    if (!item.read && !markReadMutation.isPending) {
      markReadMutation.mutate(item.id);
    }
  };

  const renderItem = ({ item }: { item: NotificationItem }) => {
    const iconMeta = NOTIFICATION_ICON_MAP[item.type] ?? {
      name: 'notifications-outline' as IconName,
      color: colors.primary,
      bg: colors.primaryLight,
    };

    return (
      <AppCard
        onPress={() => handlePressItem(item)}
        style={[styles.card, !item.read && styles.unreadCard]}
      >
        <View style={styles.row}>
          <View style={[styles.iconCircle, { backgroundColor: iconMeta.bg }]}>
            <Ionicons name={iconMeta.name} size={20} color={iconMeta.color} />
          </View>

          <View style={styles.content}>
            <View style={styles.titleRow}>
              <Text
                style={[styles.title, !item.read && styles.unreadTitle]}
                numberOfLines={2}
              >
                {item.title}
              </Text>
              {!item.read ? <View style={styles.unreadDot} /> : null}
            </View>

            <Text style={styles.message}>{item.message}</Text>

            <Text style={styles.timestamp}>
              {formatDateTimeIST(item.createdAt)}
            </Text>
          </View>
        </View>
      </AppCard>
    );
  };

  return (
    <ScreenContainer
      scroll={false}
      padding={false}
      header={
        <AppHeader
          title="Notifications"
          subtitle={unreadCount > 0 ? `${unreadCount} unread` : undefined}
          showBack
          onBackPress={() => router.back()}
          rightAction={
            unreadCount > 0 ? (
              <Pressable
                onPress={() => markAllMutation.mutate()}
                disabled={markAllMutation.isPending}
                accessibilityRole="button"
                accessibilityLabel="Mark all notifications as read"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.markAllBtn,
                  pressed && styles.markAllPressed,
                ]}
              >
                <Text style={styles.markAllText}>Mark all read</Text>
              </Pressable>
            ) : null
          }
        />
      }
    >
      {isLoading ? (
        <LoadingState message="Loading notifications..." fullScreen />
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error
              ? error.message
              : 'Unable to load notifications.'
          }
          onRetry={() => void refetch()}
        />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={
            notifications.length === 0 ? styles.emptyList : styles.list
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title="No notifications"
              description="No alerts or updates yet."
            />
          }
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    padding: spacing.md,
  },
  unreadCard: {
    borderColor: colors.primary,
    backgroundColor: '#F7FCFC',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    ...typography.label,
    fontWeight: '500',
  },
  unreadTitle: {
    fontWeight: '700',
    color: colors.textPrimary,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
    backgroundColor: colors.primary,
    marginTop: 5,
  },
  message: {
    ...typography.bodySmall,
  },
  timestamp: {
    ...typography.caption,
    marginTop: 2,
  },
  markAllBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
  },
  markAllPressed: {
    backgroundColor: colors.primaryLight,
  },
  markAllText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
});
