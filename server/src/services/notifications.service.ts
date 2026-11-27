import { usersCollection } from '../db';

export interface PushNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function sendPushNotification(
  userId: string,
  payload: PushNotificationPayload
): Promise<boolean> {
  try {
    const user = await usersCollection().findOne(
      { id: userId },
      { projection: { _id: 0, push_token: 1 } }
    );

    const pushToken = user?.push_token;
    if (!pushToken) {
      return false;
    }

    if (!pushToken.startsWith('ExponentPushToken[') && !pushToken.startsWith('ExpoPushToken[')) {
      return false;
    }

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: pushToken,
        title: payload.title,
        body: payload.body,
        sound: 'default',
        badge: 1,
        data: payload.data || {},
      }),
    });

    return response.ok;
  } catch {
    // Non-blocking notification dispatch
    return false;
  }
}
