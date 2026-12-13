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

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      MochiWidgetBridge?: MochiWidgetBridgePlugin;
    };
  };
}

function getBridge(): MochiWidgetBridgePlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as CapacitorWindow).Capacitor;
  return cap?.Plugins?.MochiWidgetBridge || null;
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