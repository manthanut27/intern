import { apiClient } from '@/services/api-client';
import { mapNotification, unwrapArray } from '@/services/mappers';
import type { NotificationItem } from '@/types/api';

export async function listNotifications(): Promise<NotificationItem[]> {
  const response = await apiClient.get('/notifications');
  return unwrapArray(response.data, 'notifications').map(mapNotification);
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await apiClient.post(`/notifications/${notificationId}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiClient.post('/notifications/read-all');
}
