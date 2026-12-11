import webpush from 'web-push';
import type { PingKind } from '@/types/mochi';

export interface MochiPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  vibrate: number[];
}

export interface StoredSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function buildPushPayload(
  kind: PingKind,
  senderName: string,
  detail?: string
): MochiPushPayload {
  const safeName = senderName.trim() || 'Your partner';
  const cleanDetail = detail?.trim();

  switch (kind) {
    case 'nudge':
      return {
        title: `${safeName} is thinking of you`,
        body: cleanDetail || 'Sent you a gentle squeeze on Mochi 🍡',
        url: '/',
        tag: 'mochi-nudge',
        vibrate: [80, 50, 80, 50, 180],
      };
    case 'status':
      return {
        title: `${safeName} updated their status`,
        body: cleanDetail || 'Check Mochi for their latest status ✨',
        url: '/',
        tag: 'mochi-status',
        vibrate: [60, 40, 60],
      };
    case 'doodle':
      return {
        title: `New doodle from ${safeName}`,
        body: cleanDetail || 'Updated your shared sticky note 🎨',
        url: '/',
        tag: 'mochi-doodle',
        vibrate: [60, 40, 100],
      };
    case 'prompt':
      return {
        title: `${safeName} answered today's prompt`,
        body: cleanDetail || 'Reply to reveal both answers ✨',
        url: '/',
        tag: 'mochi-prompt',
        vibrate: [70, 50, 70],
      };
  }
}

export function isSubscriptionExpiredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const statusCode = (err as { statusCode?: number }).statusCode;
  return statusCode === 404 || statusCode === 410;
}

export function isVapidConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
      process.env.VAPID_PRIVATE_KEY &&
      process.env.VAPID_SUBJECT
  );
}

export async function sendPushToSubscriptions(
  subscriptions: StoredSubscription[],
  payload: MochiPushPayload,
  onExpiredEndpoint: (endpoint: string) => Promise<void>
): Promise<{ sent: number; expired: number; failed: number }> {
  if (!isVapidConfigured() || subscriptions.length === 0) {
    return { sent: 0, expired: 0, failed: 0 };
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );

  let sent = 0;
  let expired = 0;
  let failed = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify(payload)
        );
        sent += 1;
      } catch (err) {
        if (isSubscriptionExpiredError(err)) {
          expired += 1;
          await onExpiredEndpoint(sub.endpoint);
        } else {
          failed += 1;
        }
      }
    })
  );

  return { sent, expired, failed };
}
