'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  classifyHeight,
  classifyWidth,
  computeKeyboardInset,
  detectPlatform,
  getDefaultViewportMetrics,
  isKeyboardLikelyOpen,
  resolveDensity,
  type ViewportMetrics,
} from '@/lib/viewport';
import type { BoardTheme, DensityPreference, EffectiveDensity } from '@/types/mochi';

interface AdaptiveViewportContextValue {
  metrics: ViewportMetrics;
  densityPreference: DensityPreference;
  effectiveDensity: EffectiveDensity;
  theme: BoardTheme;
  setDensityPreference: (pref: DensityPreference) => void;
  setTheme: (theme: BoardTheme) => void;
}

const AdaptiveViewportContext = createContext<AdaptiveViewportContextValue>({
  metrics: getDefaultViewportMetrics(),
  densityPreference: 'auto',
  effectiveDensity: 'comfortable',
  theme: 'classic',
  setDensityPreference: () => {},
  setTheme: () => {},
});

export function AdaptiveViewportProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [metrics, setMetrics] = useState<ViewportMetrics>(getDefaultViewportMetrics);
  const [densityPreference, setDensityPreferenceState] =
    useState<DensityPreference>('auto');
  const [theme, setThemeState] = useState<BoardTheme>('classic');
  const rafIdRef = useRef<number | null>(null);
  const lastCssRef = useRef<{ vh: number; vw: number; kb: number }>({
    vh: -1,
    vw: -1,
    kb: -1,
  });

  const setDensityPreference = useCallback((pref: DensityPreference) => {
    setDensityPreferenceState(pref);
  }, []);

  const setTheme = useCallback((nextTheme: BoardTheme) => {
    setThemeState(nextTheme);
  }, []);

  const effectiveDensity = useMemo(
    () => resolveDensity(metrics, densityPreference),
    [densityPreference, metrics]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.platform = metrics.platform;
    root.dataset.widthClass = metrics.widthClass;
    root.dataset.heightClass = metrics.heightClass;
    root.dataset.displayMode = metrics.displayMode;
    root.dataset.orientation = metrics.orientation;
    root.dataset.keyboard = metrics.keyboardOpen ? 'open' : 'closed';
    root.dataset.density = effectiveDensity;
    root.dataset.theme = theme;
  }, [effectiveDensity, metrics, theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Cache platform once per load (never changes)
    const platform = detectPlatform(
      window.navigator.userAgent,
      window.navigator.maxTouchPoints || 0
    );
    const standaloneMql = window.matchMedia('(display-mode: standalone)');

    const measure = () => {
      rafIdRef.current = null;
      const vv = window.visualViewport;
      const layoutW = window.innerWidth;
      const layoutH = window.innerHeight;
      const visualW = vv ? Math.round(vv.width) : layoutW;
      const visualH = vv ? Math.round(vv.height) : layoutH;
      const visualOffsetTop = vv ? vv.offsetTop : 0;

      const isStandalone =
        standaloneMql.matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;

      const keyboardInset = computeKeyboardInset(layoutH, visualH, visualOffsetTop);
      const keyboardOpen = isKeyboardLikelyOpen(keyboardInset, platform);
      const effectiveKb = keyboardOpen ? keyboardInset : 0;

      // Guard CSS variable writes so Android scroll frames do zero redundant style recalculation
      const last = lastCssRef.current;
      if (last.vh !== visualH || last.vw !== visualW || last.kb !== effectiveKb) {
        lastCssRef.current = { vh: visualH, vw: visualW, kb: effectiveKb };
        const root = document.documentElement;
        root.style.setProperty('--app-vh', `${visualH}px`);
        root.style.setProperty('--app-vw', `${visualW}px`);
        root.style.setProperty('--keyboard-inset', `${effectiveKb}px`);
      }

      const widthClass = classifyWidth(visualW);
      const heightClass = classifyHeight(visualH);
      const orientation = visualW > visualH ? 'landscape' : 'portrait';
      const displayMode = isStandalone ? 'standalone' : 'browser';

      setMetrics((prev) => {
        if (
          prev.widthClass === widthClass &&
          prev.heightClass === heightClass &&
          prev.platform === platform &&
          prev.displayMode === displayMode &&
          prev.orientation === orientation &&
          prev.keyboardOpen === keyboardOpen &&
          Math.abs(prev.width - visualW) < 24 &&
          Math.abs(prev.height - visualH) < 24
        ) {
          return prev;
        }
        return {
          width: visualW,
          height: visualH,
          widthClass,
          heightClass,
          platform,
          displayMode,
          orientation,
          keyboardOpen,
          keyboardInset: effectiveKb,
        };
      });
    };

    const scheduleMeasure = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(measure);
    };

    measure();

    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('orientationchange', scheduleMeasure, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleMeasure, { passive: true });
    standaloneMql.addEventListener?.('change', scheduleMeasure);

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('orientationchange', scheduleMeasure);
      window.visualViewport?.removeEventListener('resize', scheduleMeasure);
      standaloneMql.removeEventListener?.('change', scheduleMeasure);
    };
  }, []);

  const value = useMemo(
    () => ({
      metrics,
      densityPreference,
      effectiveDensity,
      theme,
      setDensityPreference,
      setTheme,
    }),
    [densityPreference, effectiveDensity, metrics, setDensityPreference, setTheme, theme]
  );

  return (
    <AdaptiveViewportContext.Provider value={value}>
      {children}
    </AdaptiveViewportContext.Provider>
  );
}

export function useAdaptiveViewport() {
  return useContext(AdaptiveViewportContext);
}