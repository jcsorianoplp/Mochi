import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearNativeAndroidWidget,
  getNativeAndroidWidgetStatus,
  hasNativeAndroidWidgetBridge,
  isMochiNativeAndroidApp,
  refreshNativeAndroidWidgets,
  syncNativeAndroidWidget,
} from './native-android';

describe('native Android widget bridge helpers', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('safely reports unavailable on SSR / plain web browsers', async () => {
    expect(isMochiNativeAndroidApp()).toBe(false);
    expect(hasNativeAndroidWidgetBridge()).toBe(false);
    expect(await refreshNativeAndroidWidgets()).toBe(false);
    expect(await getNativeAndroidWidgetStatus()).toEqual({
      available: false,
      hasToken: false,
    });
  });

  it('detects Capacitor Android shell and invokes MochiWidgetBridge plugin methods', async () => {
    const saveWidgetConfig = vi.fn().mockResolvedValue({ saved: true });
    const getWidgetConfig = vi.fn().mockResolvedValue({ hasToken: true });
    const clearWidgetConfig = vi.fn().mockResolvedValue({ cleared: true });
    const refreshWidgets = vi.fn().mockResolvedValue({ refreshed: true });

    (globalThis as { window?: unknown }).window = {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {
          MochiWidgetBridge: {
            saveWidgetConfig,
            getWidgetConfig,
            clearWidgetConfig,
            refreshWidgets,
          },
        },
      },
    };

    expect(isMochiNativeAndroidApp()).toBe(true);
    expect(hasNativeAndroidWidgetBridge()).toBe(true);

    expect(
      await syncNativeAndroidWidget({
        serverUrl: 'https://mochi-six-kohl.vercel.app',
        token: 'mch_test',
        config: { size: 'medium', theme: 'strawberry', show: 'combo' },
      })
    ).toBe(true);
    expect(saveWidgetConfig).toHaveBeenCalledWith({
      serverUrl: 'https://mochi-six-kohl.vercel.app',
      token: 'mch_test',
      size: 'medium',
      theme: 'strawberry',
      show: 'combo',
    });

    expect(await getNativeAndroidWidgetStatus()).toEqual({
      available: true,
      hasToken: true,
    });
    expect(await refreshNativeAndroidWidgets()).toBe(true);
    expect(await clearNativeAndroidWidget()).toBe(true);
  });
});