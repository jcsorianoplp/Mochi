import { describe, expect, it } from 'vitest';
import {
  detectPushCapability,
  normalizeNotificationPrefs,
  shouldSendDoodlePush,
} from './notifications';

describe('notifications capability and prefs helpers', () => {
  it('detects iOS Safari tab requires Home Screen install', () => {
    expect(
      detectPushCapability({
        isIos: true,
        isStandalone: false,
        hasServiceWorker: true,
        hasPushManager: false,
        hasNotification: false,
        permission: 'unsupported',
        hasVapidKey: true,
      })
    ).toBe('ios-needs-homescreen');
  });

  it('detects ready state on installed iOS PWA and Android Chrome', () => {
    expect(
      detectPushCapability({
        isIos: true,
        isStandalone: true,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'default',
        hasVapidKey: true,
      })
    ).toBe('ready');

    expect(
      detectPushCapability({
        isIos: false,
        isStandalone: false,
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
        permission: 'denied',
        hasVapidKey: true,
      })
    ).toBe('denied');

    expect(
      detectPushCapability({
        isIos: false,
        isStandalone: false,
        hasServiceWorker: false,
        hasPushManager: false,
        hasNotification: false,
        permission: 'unsupported',
        hasVapidKey: true,
        isNativeAndroid: true,
        hasNativeAndroidNotifications: true,
      })
    ).toBe('native-android');

    expect(
      detectPushCapability({
        isIos: false,
        isStandalone: false,
        hasServiceWorker: false,
        hasPushManager: false,
        hasNotification: false,
        permission: 'unsupported',
        hasVapidKey: true,
        isNativeAndroid: true,
        hasNativeAndroidNotifications: false,
      })
    ).toBe('native-android-legacy');
  });

  it('normalizes notification preferences including task alerts and throttles doodle pushes', () => {
    expect(normalizeNotificationPrefs({ status: false, note: false, task: false })).toEqual({
      nudge: true,
      status: false,
      doodle: true,
      prompt: true,
      note: false,
      task: false,
      letter: true,
    });

    expect(shouldSendDoodlePush(0, 1000)).toBe(true);
    expect(shouldSendDoodlePush(1000, 60_000, 180_000)).toBe(false);
    expect(shouldSendDoodlePush(1000, 182_000, 180_000)).toBe(true);
  });
});