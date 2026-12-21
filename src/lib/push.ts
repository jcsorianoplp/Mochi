import webpush from 'web-push';
import type { PingKind } from '@/types/mochi';

export interface MochiPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  vibrate: number[];
  kind: PingKind;
  forceAlert?: boolean;
  timestamp?: number;
}

export interface StoredSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushSendResult {
  sent: number;
  expired: number;
  failed: number;
}

export function buildPushPayload(
  kind: PingKind,
  senderName: string,
  detail?: string,
  options?: { forceAlert?: boolean }
): MochiPushPayload {
  const safeName = senderName.trim() || 'Your partner';
  const cleanDetail = detail?.trim();
  const forceAlert = options?.forceAlert === true;
  const timestamp = Date.now();

  switch (kind) {
    case 'nudge':
      return {
        kind,
        title: `${safeName} is thinking of you`,
        body: cleanDetail || 'Sent you a gentle squeeze on Mochi 🍡',
        url: '/',
        tag: 'mochi-nudge',
        vibrate: [80, 50, 80, 50, 180],
        forceAlert,
        timestamp,
      };
    case 'status':
      return {
        kind,
        title: `${safeName} updated their status`,
        body: cleanDetail || 'Check Mochi for their latest status ✨',
        url: '/',
        tag: 'mochi-status',
        vibrate: [60, 40, 60],
        forceAlert,
        timestamp,
      };
    case 'doodle':
      return {
        kind,
        title: `New doodle from ${safeName}`,
        body: cleanDetail || 'Updated your shared sticky note 🎨',
        url: '/?action=draw',
        tag: 'mochi-doodle',
        vibrate: [60, 40, 100],
        forceAlert,
        timestamp,
      };
    case 'prompt':
      return {
        kind,
        title: `${safeName} checked in`,
        body: cleanDetail || 'Open Mochi to see what is new ✨',
        url: '/',
        tag: 'mochi-prompt',
        vibrate: [70, 50, 70],
        forceAlert,
        timestamp,
      };
    case 'note':
      return {
        kind,
        title: `📌 Note from ${safeName}`,
        body: cleanDetail || 'Left a new Shared Note on Mochi 📌',
        url: '/?action=note',
        tag: 'mochi-note',
        vibrate: [60, 40, 80],
        forceAlert,
        timestamp,
      };
    case 'task':
      return {
        kind,
        title:
          safeName === 'Mochi Reminder'
            ? '⏰ Mochi Task Reminder'
            : `📋 Task update from ${safeName}`,
        body: cleanDetail || 'Check your shared task tracker on Mochi ✅',
        url: '/?action=tasks',
        tag: 'mochi-task',
        vibrate: [90, 60, 90],
        forceAlert,
        timestamp,
      };
    case 'letter':
      return {
        kind,
        title: `🎁 Special letter from ${safeName}`,
        body: cleanDetail || 'Tap to unwrap your gift on Mochi 💌',
        url: '/?action=letter',
        tag: 'mochi-letter',
        vibrate: [100, 60, 100, 60, 220],
        forceAlert,
        timestamp,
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
): Promise<PushSendResult> {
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
          JSON.stringify(payload),
          {
            TTL: 86400,
            urgency: 'high',
            topic: payload.tag.slice(0, 32),
          }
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