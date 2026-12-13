import { describe, expect, it } from 'vitest';
import {
  classifyHeight,
  classifyWidth,
  computeKeyboardInset,
  detectPlatform,
  isKeyboardLikelyOpen,
  resolveDensity,
  resolveLayoutMode,
} from './viewport';

describe('viewport adaptive helpers', () => {
  it('classifies width and height classes accurately', () => {
    expect(classifyWidth(320)).toBe('xs');
    expect(classifyWidth(375)).toBe('sm');
    expect(classifyWidth(430)).toBe('md');
    expect(classifyWidth(820)).toBe('lg');
    expect(classifyWidth(1280)).toBe('xl');

    expect(classifyHeight(640)).toBe('short');
    expect(classifyHeight(780)).toBe('regular');
    expect(classifyHeight(932)).toBe('tall');
  });

  it('detects iOS, iPadOS, Android, and desktop user agents', () => {
    expect(
      detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)')
    ).toBe('ios');
    expect(
      detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)
    ).toBe('ios');
    expect(
      detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36')
    ).toBe('android');
    expect(
      detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0)
    ).toBe('desktop');
  });

  it('computes keyboard inset and open threshold cleanly', () => {
    expect(computeKeyboardInset(844, 520, 0)).toBe(324);
    expect(computeKeyboardInset(844, 844, 0)).toBe(0);
    expect(computeKeyboardInset(844, 900, 0)).toBe(0);

    expect(isKeyboardLikelyOpen(280, 'ios')).toBe(true);
    expect(isKeyboardLikelyOpen(80, 'android')).toBe(false);
    expect(isKeyboardLikelyOpen(300, 'desktop')).toBe(false);
  });

  it('resolves layout mode across iPhone SE, Pro Max, landscape, and iPad', () => {
    // iPhone SE (375x667) -> single-compact (scroll-safe)
    expect(
      resolveLayoutMode({
        width: 375,
        height: 667,
        keyboardOpen: false,
        enabledWidgetCount: 4,
      })
    ).toBe('single-compact');

    // iPhone 16 Pro Max (430x932) with 4 widgets -> single-fit
    expect(
      resolveLayoutMode({
        width: 430,
        height: 932,
        keyboardOpen: false,
        enabledWidgetCount: 4,
      })
    ).toBe('single-fit');

    // Tall phone with 5 widgets (Mini-Note enabled) -> single-compact (scroll-safe)
    expect(
      resolveLayoutMode({
        width: 430,
        height: 932,
        keyboardOpen: false,
        enabledWidgetCount: 5,
      })
    ).toBe('single-compact');

    // Landscape phone (844x390 -> >= 768 goes tablet-grid; 667x375 -> split-landscape)
    expect(
      resolveLayoutMode({
        width: 667,
        height: 375,
        keyboardOpen: false,
        enabledWidgetCount: 4,
      })
    ).toBe('split-landscape');

    // iPad / Foldable unfolded (820x1180) -> tablet-grid
    expect(
      resolveLayoutMode({
        width: 820,
        height: 1180,
        keyboardOpen: false,
        enabledWidgetCount: 5,
      })
    ).toBe('tablet-grid');
  });

  it('respects auto density and explicit manual density overrides', () => {
    expect(
      resolveDensity(
        { widthClass: 'xs', heightClass: 'short', orientation: 'portrait' },
        'auto'
      )
    ).toBe('compact');
    expect(
      resolveDensity(
        { widthClass: 'sm', heightClass: 'regular', orientation: 'portrait' },
        'auto'
      )
    ).toBe('comfortable');
    expect(
      resolveDensity(
        { widthClass: 'lg', heightClass: 'tall', orientation: 'portrait' },
        'auto'
      )
    ).toBe('spacious');
    expect(
      resolveDensity(
        { widthClass: 'xs', heightClass: 'short', orientation: 'portrait' },
        'spacious'
      )
    ).toBe('spacious');
  });
});