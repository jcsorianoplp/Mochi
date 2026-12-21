import type { WidgetCardConfig } from '@/types/mochi';

export interface NativeAndroidWidgetConfig extends WidgetCardConfig {
  serverUrl: string;
  token: string;
}

interface MochiWidgetBridgePlugin {
  saveWidgetConfig(options: {
    serverUrl: string;
    token?: string;
    size: string;
    theme: string;
    show: string;
  }): Promise<{ saved: boolean }>;
  getWidgetConfig(): Promise<{
    hasToken: boolean;
    serverUrl?: string;
    size?: string;
    theme?: string;
    show?: string;
  }>;
  clearWidgetConfig(): Promise<{ cleared: boolean }>;
  refreshWidgets(): Promise<{ refreshed: boolean }>;
}

interface MochiNotificationsPlugin {
  getPermissionStatus(): Promise<{
    granted: boolean;
    notificationsEnabled: boolean;
    sdkInt?: number;
  }>;
  requestPermission(): Promise<{
    granted: boolean;
    notificationsEnabled: boolean;
    sdkInt?: number;
  }>;
  openNotificationSettings(): Promise<{ opened: boolean }>;
  showNotification(options: {
    title: string;
    body: string;
    action?: string;
    tag?: string;
  }): Promise<{ shown: boolean; reason?: string }>;
  openInExternalBrowser(options: { url: string }): Promise<{ opened: boolean }>;
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      MochiWidgetBridge?: MochiWidgetBridgePlugin;
      MochiNotifications?: MochiNotificationsPlugin;
    };
  };
}

function getBridge(): MochiWidgetBridgePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  return cap?.Plugins?.MochiWidgetBridge || null;
}

function getNotificationsPlugin(): MochiNotificationsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  return cap?.Plugins?.MochiNotifications || null;
}

export function isMochiNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  if (!cap) return false;
  const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
  const platform = typeof cap.getPlatform === 'function' ? cap.getPlatform() : '';
  return isNative && platform === 'android';
}

export function hasNativeAndroidWidgetBridge(): boolean {
  return Boolean(getBridge());
}

export async function syncNativeAndroidWidget(options: {
  serverUrl: string;
  token?: string;
  config: WidgetCardConfig;
}): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    const res = await bridge.saveWidgetConfig({
      serverUrl: options.serverUrl,
      ...(options.token ? { token: options.token } : {}),
      size: options.config.size,
      theme: options.config.theme,
      show: options.config.show,
    });
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function getNativeAndroidWidgetStatus(): Promise<{
  available: boolean;
  hasToken: boolean;
}> {
  const bridge = getBridge();
  if (!bridge) return { available: false, hasToken: false };
  try {
    const res = await bridge.getWidgetConfig();
    return { available: true, hasToken: Boolean(res?.hasToken) };
  } catch {
    return { available: true, hasToken: false };
  }
}

export async function clearNativeAndroidWidget(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    const res = await bridge.clearWidgetConfig();
    return Boolean(res?.cleared);
  } catch {
    return false;
  }
}

export async function refreshNativeAndroidWidgets(): Promise<boolean> {
  const bridge = getBridge();
  if (!bridge) return false;
  try {
    const res = await bridge.refreshWidgets();
    return Boolean(res?.refreshed);
  } catch {
    return false;
  }
}

export function hasNativeAndroidNotifications(): boolean {
  return Boolean(getNotificationsPlugin());
}

export async function getNativeAndroidNotificationStatus(): Promise<{
  available: boolean;
  granted: boolean;
  notificationsEnabled: boolean;
}> {
  const plugin = getNotificationsPlugin();
  if (!plugin) {
    return { available: false, granted: false, notificationsEnabled: false };
  }
  try {
    const res = await plugin.getPermissionStatus();
    return {
      available: true,
      granted: Boolean(res?.granted),
      notificationsEnabled: Boolean(res?.notificationsEnabled),
    };
  } catch {
    return { available: true, granted: false, notificationsEnabled: false };
  }
}

export async function requestNativeAndroidNotificationPermission(): Promise<{
  granted: boolean;
  notificationsEnabled: boolean;
}> {
  const plugin = getNotificationsPlugin();
  if (!plugin) {
    return { granted: false, notificationsEnabled: false };
  }
  try {
    const res = await plugin.requestPermission();
    return {
      granted: Boolean(res?.granted),
      notificationsEnabled: Boolean(res?.notificationsEnabled),
    };
  } catch {
    return { granted: false, notificationsEnabled: false };
  }
}

export async function showNativeAndroidNotification(options: {
  title: string;
  body: string;
  action?: string;
  tag?: string;
}): Promise<boolean> {
  const plugin = getNotificationsPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.showNotification(options);
    return Boolean(res?.shown);
  } catch {
    return false;
  }
}

export async function openAndroidNotificationSettings(): Promise<boolean> {
  const plugin = getNotificationsPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openNotificationSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openUrlInExternalBrowser(url: string): Promise<boolean> {
  const plugin = getNotificationsPlugin();
  if (plugin) {
    try {
      const res = await plugin.openInExternalBrowser({ url });
      return Boolean(res?.opened);
    } catch {
      // Fall through to window.open
    }
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}