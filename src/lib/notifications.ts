import type { NotificationPrefs } from '@/types/mochi';

export type PushCapabilityState =
  | 'ready'
  | 'native-android'
  | 'native-android-legacy'
  | 'ios-needs-homescreen'
  | 'denied'
  | 'unsupported'
  | 'missing-vapid';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  nudge: true,
  status: true,
  doodle: true,
  prompt: true,
  note: true,
  task: true,
  letter: true,
};

export const DOODLE_PUSH_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes

export function normalizeNotificationPrefs(raw: unknown): NotificationPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    nudge: typeof obj.nudge === 'boolean' ? obj.nudge : true,
    status: typeof obj.status === 'boolean' ? obj.status : true,
    doodle: typeof obj.doodle === 'boolean' ? obj.doodle : true,
    prompt: typeof obj.prompt === 'boolean' ? obj.prompt : true,
    note: typeof obj.note === 'boolean' ? obj.note : true,
    task: typeof obj.task === 'boolean' ? obj.task : true,
    letter: typeof obj.letter === 'boolean' ? obj.letter : true,
  };
}

export function detectPushCapability(input: {
  isIos: boolean;
  isStandalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission | 'unsupported';
  hasVapidKey: boolean;
  isNativeAndroid?: boolean;
  hasNativeAndroidNotifications?: boolean;
}): PushCapabilityState {
  if (input.isNativeAndroid) {
    return input.hasNativeAndroidNotifications
      ? 'native-android'
      : 'native-android-legacy';
  }
  if (!input.hasVapidKey) return 'missing-vapid';
  if (input.isIos && !input.isStandalone) return 'ios-needs-homescreen';
  if (!input.hasServiceWorker || !input.hasPushManager || !input.hasNotification) {
    return 'unsupported';
  }
  if (input.permission === 'denied') return 'denied';
  return 'ready';
}

export function shouldSendDoodlePush(
  lastSentAtMs: number,
  nowMs: number,
  cooldownMs = DOODLE_PUSH_COOLDOWN_MS
): boolean {
  if (lastSentAtMs <= 0) return true;
  return nowMs - lastSentAtMs >= cooldownMs;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof window !== 'undefined'
      ? window.atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}