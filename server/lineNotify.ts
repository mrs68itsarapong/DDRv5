import crypto from 'node:crypto';
import type { LineNotificationLog } from '../src/shared/types';

export async function dispatchLineNotification(params: {
  recipient: string;
  requestCode?: string;
  category: 'status_change' | 'security_alert' | 'test';
  message: string;
  lineUserId?: string;
}): Promise<LineNotificationLog> {
  const channelToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const notifyToken = process.env.LINE_NOTIFY_TOKEN;
  let deliveryMode: 'live_line_api' | 'simulated_gateway' = 'simulated_gateway';

  try {
    if (channelToken && params.lineUserId) {
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${channelToken}`,
        },
        body: JSON.stringify({
          to: params.lineUserId,
          messages: [{ type: 'text', text: params.message }],
        }),
      });
      if (res.ok) {
        deliveryMode = 'live_line_api';
      }
    } else if (notifyToken) {
      const res = await fetch('https://notify-api.line.me/api/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Bearer ${notifyToken}`,
        },
        body: new URLSearchParams({ message: params.message }),
      });
      if (res.ok) {
        deliveryMode = 'live_line_api';
      }
    }
  } catch {
    // Keep resilient fallback logging when external LINE gateway is unavailable
  }

  return {
    id: `LINE-${crypto.randomUUID().slice(0, 8)}`,
    recipient: params.recipient,
    requestCode: params.requestCode,
    category: params.category,
    message: params.message,
    deliveryMode,
    timestamp: new Date().toISOString(),
  };
}
