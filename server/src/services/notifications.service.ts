import { query } from '../db';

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
    const res = await query<{ push_token: string | null }>(
      'SELECT push_token FROM users WHERE id = $1',
      [userId]
    );

    const pushToken = res.rows[0]?.push_token;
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
