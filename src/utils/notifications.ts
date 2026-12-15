import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { apiClient } from '@/api/client';

// Configure foreground notifications handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
    priority: Notifications.AndroidNotificationPriority.HIGH,
  }),
});

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#10B981',
      });
    }

    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenData.data;

    if (token) {
      await apiClient('/api/users/push-token', {
        method: 'POST',
        body: JSON.stringify({ push_token: token }),
      });
    }

    return token;
  } catch {
    // Non-fatal fallback for simulator / unauthorized push setup
    return null;
  }
}

export async function scheduleSafetyCheckInNotifications(params: {
  timerId: string;
  expiresAtIso: string;
  graceExpiresAtIso: string;
  partnerName: string;
  meetingSpot: string;
}): Promise<string[]> {
  if (Platform.OS === 'web') {
    return [];
  }

  const ids: string[] = [];
  try {
    const expiresDate = new Date(params.expiresAtIso);
    const graceDate = new Date(params.graceExpiresAtIso);
    const now = Date.now();

    if (expiresDate.getTime() > now) {
      const checkInId = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Are you safe? 🚨',
          body: `Your run timer with ${params.partnerName} near ${params.meetingSpot} ended. Tap to check in within 30 min.`,
          sound: 'default',
          data: { type: 'safety_check', timerId: params.timerId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: expiresDate,
        },
      });
      ids.push(checkInId);
    }

    if (graceDate.getTime() > now) {
      const dispatchId = await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Emergency Safety Dispatch 🚨',
          body: 'Safety timer grace period expired! Open RunMate to send your GPS coordinates to your emergency contact.',
          sound: 'default',
          data: { type: 'safety_dispatched', timerId: params.timerId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: graceDate,
        },
      });
      ids.push(dispatchId);
    }
  } catch {
    // Non-fatal on simulators or denied notification permission
  }
  return ids;
}

export async function cancelScheduledSafetyNotifications(notificationIds: string[]): Promise<void> {
  if (Platform.OS === 'web' || notificationIds.length === 0) return;
  await Promise.all(
    notificationIds.map((id) =>
      Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)
    )
  );
}
