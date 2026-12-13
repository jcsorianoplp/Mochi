import type { DensityPreference, EffectiveDensity } from '@/types/mochi';

export type WidthClass = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type HeightClass = 'short' | 'regular' | 'tall';
export type DevicePlatform = 'ios' | 'android' | 'desktop';
export type DisplayMode = 'standalone' | 'browser';
export type Orientation = 'portrait' | 'landscape';
export type BoardLayoutMode =
  | 'single-compact'
  | 'single-fit'
  | 'split-landscape'
  | 'tablet-grid';

export interface ViewportMetrics {
  width: number;
  height: number;
  widthClass: WidthClass;
  heightClass: HeightClass;
  platform: DevicePlatform;
  displayMode: DisplayMode;
  orientation: Orientation;
  keyboardOpen: boolean;
  keyboardInset: number;
}

export function classifyWidth(width: number): WidthClass {
  if (width < 360) return 'xs';
  if (width < 430) return 'sm';
  if (width < 768) return 'md';
  if (width < 1024) return 'lg';
  return 'xl';
}

export function classifyHeight(height: number): HeightClass {
  if (height < 690) return 'short';
  if (height <= 850) return 'regular';
  return 'tall';
}

export function detectPlatform(
  userAgent: string,
  maxTouchPoints = 0
): DevicePlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  // iPadOS 13+ reports Macintosh with multi-touch points
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'desktop';
}

export function computeKeyboardInset(
  layoutHeight: number,
  visualHeight: number,
  visualOffsetTop = 0
): number {
  const inset = Math.round(layoutHeight - visualHeight - visualOffsetTop);
  return inset > 0 ? inset : 0;
}

export function isKeyboardLikelyOpen(
  keyboardInset: number,
  platform: DevicePlatform
): boolean {
  if (platform === 'desktop') return false;
  return keyboardInset >= 120;
}

export function resolveDensity(
  metrics: Pick<ViewportMetrics, 'widthClass' | 'heightClass' | 'orientation'>,
  preference: DensityPreference
): EffectiveDensity {
  if (preference !== 'auto') {
    return preference;
  }
  if (
    metrics.widthClass === 'xs' ||
    metrics.heightClass === 'short' ||
    (metrics.orientation === 'landscape' && metrics.widthClass !== 'lg' && metrics.widthClass !== 'xl')
  ) {
    return 'compact';
  }
  if (
    metrics.widthClass === 'lg' ||
    metrics.widthClass === 'xl' ||
    (metrics.widthClass === 'md' && metrics.heightClass === 'tall')
  ) {
    return 'spacious';
  }
  return 'comfortable';
}

export function resolveLayoutMode(input: {
  width: number;
  height: number;
  keyboardOpen: boolean;
  enabledWidgetCount: number;
  drawModeActive?: boolean;
}): BoardLayoutMode {
  if (input.width >= 768) {
    return 'tablet-grid';
  }
  if (input.width >= 560 && input.height < 540 && !input.keyboardOpen) {
    return 'split-landscape';
  }
  if (
    input.height < 700 ||
    input.width < 360 ||
    input.keyboardOpen ||
    input.enabledWidgetCount > 4 ||
    input.drawModeActive
  ) {
    return 'single-compact';
  }
  return 'single-fit';
}

export function getDefaultViewportMetrics(): ViewportMetrics {
  return {
    width: 390,
    height: 844,
    widthClass: 'sm',
    heightClass: 'regular',
    platform: 'desktop',
    displayMode: 'browser',
    orientation: 'portrait',
    keyboardOpen: false,
    keyboardInset: 0,
  };
}