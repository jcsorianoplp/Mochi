import type {
  BoardTheme,
  DensityPreference,
  SharedWidgetsData,
  UserWidgetPreferences,
  WidgetConfigItem,
  WidgetId,
  WidgetSize,
  WidgetSurface,
} from '@/types/mochi';

export const WIDGET_PREFS_STORAGE_KEY = 'mochi:widget-prefs:v2';

export interface WidgetCatalogEntry {
  id: WidgetId;
  name: string;
  description: string;
  defaultEnabled: boolean;
  defaultSize: WidgetSize;
}

export const WIDGET_CATALOG: WidgetCatalogEntry[] = [
  {
    id: 'presence',
    name: 'Partner Presence & Ping',
    description: 'Live partner status, your status, and the 1-tap Thinking of You ping.',
    defaultEnabled: true,
    defaultSize: 'standard',
  },
  {
    id: 'mini_note',
    name: 'Shared Note',
    description: 'Pinned note right at the top—appears in your partner notifications & phone widget.',
    defaultEnabled: true,
    defaultSize: 'standard',
  },
  {
    id: 'canvas',
    name: 'Fridge Sticky Note',
    description: 'Shared real-time drawing pad and photo sticker board.',
    defaultEnabled: true,
    defaultSize: 'standard',
  },
  {
    id: 'status_pills',
    name: 'Quick Status Pills',
    description: '1-tap customizable mood and activity status pills.',
    defaultEnabled: true,
    defaultSize: 'standard',
  },
  {
    id: 'task_tracker',
    name: 'Task Tracker & Reminders',
    description: 'Shared tasks with due dates, phone reminders, and Google Calendar sync.',
    defaultEnabled: true,
    defaultSize: 'standard',
  },
];

export const VALID_WIDGET_IDS: WidgetId[] = WIDGET_CATALOG.map((w) => w.id);
export const VALID_WIDGET_SIZES: WidgetSize[] = ['compact', 'standard', 'expanded'];
export const VALID_WIDGET_SURFACES: WidgetSurface[] = [
  'default',
  'cream',
  'blush',
  'matcha',
  'butter',
  'lavender',
];
export const VALID_DENSITIES: DensityPreference[] = [
  'auto',
  'compact',
  'comfortable',
  'spacious',
];
export const VALID_THEMES: BoardTheme[] = [
  'classic',
  'strawberry',
  'matcha',
  'butter',
];

export const WIDGET_SURFACE_META: Record<
  WidgetSurface,
  { label: string; bg: string; border: string; swatch: string }
> = {
  default: {
    label: 'Warm Paper',
    bg: '#FFFDF9',
    border: '#EAE2D6',
    swatch: '#FFFDF9',
  },
  cream: {
    label: 'Cream',
    bg: '#FFF9EC',
    border: '#EFE1BE',
    swatch: '#FFF5DC',
  },
  blush: {
    label: 'Strawberry',
    bg: '#FFF3F5',
    border: '#F6CFD6',
    swatch: '#FADCE1',
  },
  matcha: {
    label: 'Matcha',
    bg: '#F2FAF6',
    border: '#C9E7D9',
    swatch: '#D7F1E4',
  },
  butter: {
    label: 'Butter',
    bg: '#FFFBEA',
    border: '#F3DF9E',
    swatch: '#FFEFA8',
  },
  lavender: {
    label: 'Lavender',
    bg: '#F7F3FD',
    border: '#DFD2F4',
    swatch: '#E7DCFA',
  },
};

export const BOARD_THEME_META: Record<
  BoardTheme,
  { label: string; bg: string; accent: string; swatch: string }
> = {
  classic: {
    label: 'Classic Cream',
    bg: '#FAF7F2',
    accent: '#F4A5AE',
    swatch: '#FAF7F2',
  },
  strawberry: {
    label: 'Strawberry Milk',
    bg: '#FDF2F4',
    accent: '#E46E7D',
    swatch: '#FADCE1',
  },
  matcha: {
    label: 'Matcha Latte',
    bg: '#F2F8F4',
    accent: '#63A586',
    swatch: '#D4ECDF',
  },
  butter: {
    label: 'Honey Butter',
    bg: '#FCF8EB',
    accent: '#E2B44B',
    swatch: '#FCEBB8',
  },
};

export function getDefaultWidgetOptions(
  id: WidgetId
): Record<string, string | number | boolean> {
  switch (id) {
    case 'presence':
      return { showTimestamp: true, showMyStatus: true };
    case 'mini_note':
      return { handwritingFont: true };
    case 'canvas':
      return { showDotGrid: true };
    case 'status_pills':
      return { wrapLayout: false };
    case 'task_tracker':
      return { showCompletedCount: true };
  }
}

export function getDefaultWidgetPreferences(): UserWidgetPreferences {
  return {
    version: 2,
    density: 'auto',
    theme: 'classic',
    widgets: WIDGET_CATALOG.map((entry, idx) => ({
      id: entry.id,
      enabled: entry.defaultEnabled,
      order: idx,
      size: entry.defaultSize,
      surface: 'default',
      options: getDefaultWidgetOptions(entry.id),
    })),
  };
}

export function normalizeWidgetPreferences(raw: unknown): UserWidgetPreferences {
  const defaults = getDefaultWidgetPreferences();
  if (!raw || typeof raw !== 'object') return defaults;

  const obj = raw as Record<string, unknown>;
  const density = VALID_DENSITIES.includes(obj.density as DensityPreference)
    ? (obj.density as DensityPreference)
    : defaults.density;
  const theme = VALID_THEMES.includes(obj.theme as BoardTheme)
    ? (obj.theme as BoardTheme)
    : defaults.theme;

  // Migrate legacy v1 layouts to v2 default order (Notes at top, Task Tracker below Status)
  // while preserving user's density, theme, and per-widget surface/size/options
  const isLegacyVersion = obj.version !== 2;
  const rawList = Array.isArray(obj.widgets) ? obj.widgets : [];
  const byId = new Map<WidgetId, WidgetConfigItem>();

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = rec.id as WidgetId;
    if (!VALID_WIDGET_IDS.includes(id) || byId.has(id)) continue;

    const defaultIdx = WIDGET_CATALOG.findIndex((c) => c.id === id);
    const defaultOptions = getDefaultWidgetOptions(id);
    const mergedOptions: Record<string, string | number | boolean> = {
      ...defaultOptions,
    };
    if (rec.options && typeof rec.options === 'object') {
      for (const [k, v] of Object.entries(rec.options as Record<string, unknown>)) {
        if (
          typeof v === 'string' ||
          typeof v === 'number' ||
          typeof v === 'boolean'
        ) {
          mergedOptions[k] = v;
        }
      }
    }

    byId.set(id, {
      id,
      enabled: typeof rec.enabled === 'boolean' ? rec.enabled : true,
      order: isLegacyVersion
        ? defaultIdx
        : typeof rec.order === 'number' && Number.isFinite(rec.order)
        ? rec.order
        : defaultIdx,
      size: VALID_WIDGET_SIZES.includes(rec.size as WidgetSize)
        ? (rec.size as WidgetSize)
        : 'standard',
      surface: VALID_WIDGET_SURFACES.includes(rec.surface as WidgetSurface)
        ? (rec.surface as WidgetSurface)
        : 'default',
      options: mergedOptions,
    });
  }

  for (const def of defaults.widgets) {
    if (!byId.has(def.id)) {
      byId.set(def.id, { ...def });
    }
  }

  const sorted = Array.from(byId.values())
    .sort((a, b) => a.order - b.order)
    .map((item, index) => ({ ...item, order: index }));

  if (!sorted.some((w) => w.enabled)) {
    const presence = sorted.find((w) => w.id === 'presence') || sorted[0];
    if (presence) presence.enabled = true;
  }

  return {
    version: 2,
    density,
    theme,
    widgets: sorted,
  };
}

export function normalizeSharedWidgets(raw: unknown): SharedWidgetsData {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const rawNote = obj.miniNote;
  if (!rawNote || typeof rawNote !== 'object') return {};
  const noteObj = rawNote as Record<string, unknown>;
  return {
    miniNote: {
      text: typeof noteObj.text === 'string' ? noteObj.text.slice(0, 240) : '',
      updated_by: typeof noteObj.updated_by === 'string' ? noteObj.updated_by : null,
      updated_by_name:
        typeof noteObj.updated_by_name === 'string' ? noteObj.updated_by_name : null,
      updated_at: typeof noteObj.updated_at === 'string' ? noteObj.updated_at : null,
    },
  };
}

export function reorderWidget(
  widgets: WidgetConfigItem[],
  id: WidgetId,
  direction: 'up' | 'down'
): WidgetConfigItem[] {
  const sorted = [...widgets].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((w) => w.id === id);
  if (idx === -1) return sorted;

  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return sorted;

  const copy = [...sorted];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy.map((item, i) => ({ ...item, order: i }));
}

export function toggleWidget(
  widgets: WidgetConfigItem[],
  id: WidgetId
): WidgetConfigItem[] {
  const enabledCount = widgets.filter((w) => w.enabled).length;
  const target = widgets.find((w) => w.id === id);
  if (!target) return widgets;
  if (target.enabled && enabledCount <= 1) return widgets;

  return widgets.map((w) =>
    w.id === id ? { ...w, enabled: !w.enabled } : w
  );
}

export function updateWidgetConfig(
  widgets: WidgetConfigItem[],
  id: WidgetId,
  patch: Partial<Pick<WidgetConfigItem, 'enabled' | 'size' | 'surface'>> & {
    options?: Record<string, string | number | boolean>;
  }
): WidgetConfigItem[] {
  return widgets.map((w) => {
    if (w.id !== id) return w;
    return {
      ...w,
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.size !== undefined ? { size: patch.size } : {}),
      ...(patch.surface !== undefined ? { surface: patch.surface } : {}),
      ...(patch.options
        ? { options: { ...(w.options || {}), ...patch.options } }
        : {}),
    };
  });
}

export function loadCachedWidgetPreferences(
  scopeKey: string
): UserWidgetPreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${WIDGET_PREFS_STORAGE_KEY}:${scopeKey}`);
    if (!raw) return null;
    return normalizeWidgetPreferences(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCachedWidgetPreferences(
  scopeKey: string,
  prefs: UserWidgetPreferences
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${WIDGET_PREFS_STORAGE_KEY}:${scopeKey}`,
      JSON.stringify(prefs)
    );
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export const DEFAULT_WIDGET_CARD_CONFIG = {
  size: 'medium' as const,
  theme: 'classic' as const,
  show: 'combo' as const,
};