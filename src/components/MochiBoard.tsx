'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, LayoutGrid, Settings } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createDemoBundle } from '@/lib/demo-data';
import { resolveLayoutMode } from '@/lib/viewport';
import { computeRemindAt, getDueUrgency } from '@/lib/tasks';
import {
  loadCachedWidgetPreferences,
  normalizeSharedWidgets,
  normalizeWidgetPreferences,
  saveCachedWidgetPreferences,
} from '@/lib/widgets';
import {
  detectPushCapability,
  normalizeNotificationPrefs,
  shouldSendDoodlePush,
  urlBase64ToUint8Array,
  type PushCapabilityState,
} from '@/lib/notifications';
import { useAdaptiveViewport } from '@/components/AdaptiveViewportProvider';
import {
  clearNativeAndroidWidget,
  getNativeAndroidNotificationStatus,
  hasNativeAndroidNotifications,
  isMochiNativeAndroidApp,
  openAndroidNotificationSettings,
  openUrlInExternalBrowser,
  refreshNativeAndroidWidgets,
  requestNativeAndroidNotificationPermission,
  showNativeAndroidNotification,
} from '@/lib/native-android';
import { PresenceHeader } from '@/components/PresenceHeader';
import { LiveCanvas } from '@/components/LiveCanvas';
import { StatusPills } from '@/components/StatusPills';
import { MiniNoteWidget } from '@/components/widgets/MiniNoteWidget';
import {
  TaskTrackerWidget,
  type TaskInputPayload,
} from '@/components/widgets/TaskTrackerWidget';
import { InstallGuideBanner } from '@/components/InstallGuideBanner';
import { PushPermissionBanner } from '@/components/PushPermissionBanner';
import { AppUpdateBanner } from '@/components/AppUpdateBanner';
import { BottomNavBar, type MochiAppTab } from '@/components/BottomNavBar';
import {
  downloadAndInstallAndroidUpdate,
  fetchLatestAndroidRelease,
  getInstalledAndroidVersion,
  hasNativeAndroidUpdater,
  hasSigningKeyMismatch,
  isUpdateAvailable,
  openAndroidInstallSettings,
  subscribeUpdateDownloadProgress,
  type InstalledAppVersion,
  type LatestAppRelease,
} from '@/lib/app-updater';
import type { PushStatusInfo, TestPushOutcome } from '@/components/SettingsSheet';
import { Bell, CheckCircle2, Gift, Heart } from 'lucide-react';
import {
  getUnopenedUnlockedLetters,
  getWaitingPartnerLetters,
  normalizeLetterPhotos,
} from '@/lib/letters';
import type { LetterComposerSubmitPayload } from '@/components/LetterComposerSheet';
import type {
  AnniversaryLetter,
  CanvasState,
  CanvasStroke,
  DensityPreference,
  DoodleArchiveItem,
  NotificationPrefs,
  PingEvent,
  PingKind,
  Room,
  RoomMember,
  SharedTask,
  SharedWidgetsData,
  StatusPreset,
  UserWidgetPreferences,
  WidgetConfigItem,
} from '@/types/mochi';

const FridgeArchiveSheet = dynamic(
  () => import('@/components/FridgeArchiveSheet').then((m) => m.FridgeArchiveSheet),
  { ssr: false }
);

const GiftLetterModal = dynamic(
  () => import('@/components/GiftLetterModal').then((m) => m.GiftLetterModal),
  { ssr: false }
);

const LetterComposerSheet = dynamic(
  () => import('@/components/LetterComposerSheet').then((m) => m.LetterComposerSheet),
  { ssr: false }
);

const SettingsSheet = dynamic(
  () => import('@/components/SettingsSheet').then((m) => m.SettingsSheet),
  { ssr: false }
);

const WidgetCustomizerSheet = dynamic(
  () =>
    import('@/components/WidgetCustomizerSheet').then((m) => m.WidgetCustomizerSheet),
  { ssr: false }
);

export type ShortcutAction = 'ping' | 'draw' | 'note' | 'tasks' | 'widgets' | 'letter';

interface MochiBoardProps {
  demoMode?: boolean;
  initialAction?: ShortcutAction;
  initialEnablePush?: boolean;
  initialRoom?: Room;
  initialMe?: RoomMember;
  initialPartner?: RoomMember | null;
  initialPresets?: StatusPreset[];
  initialCanvas?: CanvasState;
  initialArchive?: DoodleArchiveItem[];
  initialTasks?: SharedTask[];
  initialLetters?: AnniversaryLetter[];
}

export function MochiBoard({
  demoMode = false,
  initialAction,
  initialEnablePush = false,
  initialRoom,
  initialMe,
  initialPartner = null,
  initialPresets = [],
  initialCanvas,
  initialArchive = [],
  initialTasks = [],
  initialLetters = [],
}: MochiBoardProps) {
  const router = useRouter();
  const { metrics, setDensityPreference, setTheme } = useAdaptiveViewport();
  const demoDefaults = useMemo(() => (demoMode ? createDemoBundle() : null), [demoMode]);

  const [room, setRoom] = useState<Room>(() => initialRoom || demoDefaults!.room);
  const [me, setMe] = useState<RoomMember>(() => initialMe || demoDefaults!.me);
  const [partner, setPartner] = useState<RoomMember | null>(() =>
    demoMode ? demoDefaults!.partner : initialPartner
  );
  const [presets, setPresets] = useState<StatusPreset[]>(() =>
    demoMode ? demoDefaults!.presets : initialPresets
  );
  const [canvasState, setCanvasState] = useState<CanvasState>(
    () => initialCanvas || demoDefaults!.canvas
  );
  const [tasks, setTasks] = useState<SharedTask[]>(() =>
    demoMode ? demoDefaults!.tasks : initialTasks
  );
  const [archive, setArchive] = useState<DoodleArchiveItem[]>(() =>
    demoMode ? demoDefaults!.archive : initialArchive
  );
  const [letters, setLetters] = useState<AnniversaryLetter[]>(() =>
    demoMode
      ? demoDefaults!.letters
      : initialLetters.map((l) => ({ ...l, photos: normalizeLetterPhotos(l.photos) }))
  );
  const [archiveInitialTab, setArchiveInitialTab] = useState<'fridge' | 'letters'>('fridge');
  const [composerOpen, setComposerOpen] = useState(false);
  const [activeGiftLetter, setActiveGiftLetter] = useState<AnniversaryLetter | null>(null);
  const [giftStartUnwrapped, setGiftStartUnwrapped] = useState(false);
  const autoOpenedGiftRef = useRef(false);

  const [sharedWidgets, setSharedWidgets] = useState<SharedWidgetsData>(() =>
    normalizeSharedWidgets((initialRoom || demoDefaults!.room).shared_widgets)
  );
  const [widgetPrefs, setWidgetPrefs] = useState<UserWidgetPreferences>(() =>
    normalizeWidgetPreferences((initialMe || demoDefaults!.me).widget_preferences)
  );
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    normalizeNotificationPrefs((initialMe || demoDefaults!.me).notification_prefs)
  );

  const [pingCooldownSec, setPingCooldownSec] = useState(0);
  const [pingAnimating, setPingAnimating] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(initialAction === 'widgets');
  const [customizeInitialTab, setCustomizeInitialTab] = useState<
    'widgets' | 'display' | 'homescreen'
  >(initialAction === 'widgets' ? 'homescreen' : 'widgets');
  const [activeTab, setActiveTab] = useState<MochiAppTab>(
    initialAction === 'tasks' ? 'tasks' : 'board'
  );
  const [drawModeActive, setDrawModeActive] = useState(initialAction === 'draw');

  const [pushEnabled, setPushEnabled] = useState(false);
  const [nativeNotifEnabled, setNativeNotifEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatusInfo | null>(null);
  const [installedAppVersion, setInstalledAppVersion] =
    useState<InstalledAppVersion | null>(null);
  const [availableUpdate, setAvailableUpdate] = useState<LatestAppRelease | null>(null);
  const [updateDownloading, setUpdateDownloading] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateNeedsPermission, setUpdateNeedsPermission] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [pushPermission, setPushPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');

  const supabase = useMemo(() => (demoMode ? null : createClient()), [demoMode]);
  const canvasSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefsSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDoodlePushAtRef = useRef<number>(0);
  const shortcutHandledRef = useRef<boolean>(false);
  const partnerNameRef = useRef<string>(partner?.display_name || 'Partner');
  const sharedWidgetsRef = useRef<SharedWidgetsData>(sharedWidgets);
  const presetsLengthRef = useRef<number>(presets.length);
  const tasksRef = useRef<SharedTask[]>(tasks);
  const reminderCheckInFlightRef = useRef<boolean>(false);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(
    null
  );

  partnerNameRef.current = partner?.display_name || 'Partner';
  sharedWidgetsRef.current = sharedWidgets;
  presetsLengthRef.current = presets.length;
  tasksRef.current = tasks;

  const prefsScopeKey = demoMode ? 'demo' : me.user_id;

  useEffect(() => {
    const cached = loadCachedWidgetPreferences(prefsScopeKey);
    if (!cached) return;
    const hasDbWidgets =
      !demoMode &&
      me.widget_preferences &&
      me.widget_preferences.version === 2 &&
      Array.isArray(me.widget_preferences.widgets) &&
      me.widget_preferences.widgets.length > 0;
    if (demoMode || !hasDbWidgets) {
      setWidgetPrefs(cached);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode, prefsScopeKey]);

  useEffect(() => {
    setDensityPreference(widgetPrefs.density);
    setTheme(widgetPrefs.theme);
  }, [setDensityPreference, setTheme, widgetPrefs.density, widgetPrefs.theme]);

  // One-time migration: persist upgraded v2 widget layout (Shared Note at top + Tasks tab)
  // so accounts saved under v1 don't stay stuck on the old buried-note layout.
  const migratedPrefsRef = useRef(false);
  useEffect(() => {
    if (demoMode || !supabase || migratedPrefsRef.current) return;
    const rawVersion = initialMe?.widget_preferences?.version;
    if (rawVersion === 2) return;
    migratedPrefsRef.current = true;
    const normalized = normalizeWidgetPreferences(initialMe?.widget_preferences);
    saveCachedWidgetPreferences(prefsScopeKey, normalized);
    void supabase
      .from('room_members')
      .update({ widget_preferences: normalized })
      .eq('user_id', me.user_id);
  }, [demoMode, initialMe?.widget_preferences, me.user_id, prefsScopeKey, supabase]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const triggerHaptic = useCallback((pattern: number[] = [80, 50, 80, 50, 180]) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported browsers (iOS Safari).
      }
    }
  }, []);

  const clearAppBadge = useCallback(() => {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
      nav.clearAppBadge?.().catch(() => {});
      navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_BADGE' });
    } catch {
      // Ignore
    }
  }, []);

  const refreshPushStatus = useCallback(async () => {
    if (demoMode) return;
    try {
      const res = await fetch('/api/push/status');
      if (res.ok) {
        const data = (await res.json()) as PushStatusInfo;
        setPushStatus(data);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [demoMode]);

  const checkDueTaskReminders = useCallback(async () => {
    if (demoMode || reminderCheckInFlightRef.current) return;
    const nowMs = Date.now();
    const hasDueReminder = tasksRef.current.some(
      (t) =>
        !t.completed &&
        t.reminder_enabled &&
        t.remind_at &&
        !t.reminder_sent_at &&
        Date.parse(t.remind_at) <= nowMs
    );
    if (!hasDueReminder) return;

    reminderCheckInFlightRef.current = true;
    try {
      const res = await fetch('/api/tasks/check-reminders', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { notifiedTasks?: number };
        if (data.notifiedTasks && data.notifiedTasks > 0) {
          showToast('Task reminder sent to your phone ⏰');
        }
      }
    } catch {
      // Ignore transient offline errors
    } finally {
      reminderCheckInFlightRef.current = false;
    }
  }, [demoMode, showToast]);

  const pushCapability: PushCapabilityState = useMemo(() => {
    if (typeof window === 'undefined') return 'ready';
    return detectPushCapability({
      isIos: metrics.platform === 'ios',
      isStandalone: metrics.displayMode === 'standalone',
      hasServiceWorker: 'serviceWorker' in navigator,
      hasPushManager: 'PushManager' in window,
      hasNotification: 'Notification' in window,
      permission: pushPermission,
      hasVapidKey: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
      isNativeAndroid: isMochiNativeAndroidApp(),
      hasNativeAndroidNotifications: hasNativeAndroidNotifications(),
    });
  }, [metrics.displayMode, metrics.platform, pushPermission]);

  const nativeNotifEnabledRef = useRef(false);
  nativeNotifEnabledRef.current = nativeNotifEnabled;
  const notificationPrefsRef = useRef(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;

  // Hydrate native Android notification status when running in the APK shell
  useEffect(() => {
    if (demoMode || typeof window === 'undefined' || !hasNativeAndroidNotifications()) {
      return;
    }
    let active = true;
    const savedOptIn =
      window.localStorage.getItem('mochi:native-notif-enabled') !== '0';
    getNativeAndroidNotificationStatus().then((st) => {
      if (!active) return;
      setNativeNotifEnabled(Boolean(st.granted && savedOptIn));
    });
    return () => {
      active = false;
    };
  }, [demoMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('Notification' in window) {
      setPushPermission(Notification.permission);
    } else {
      setPushPermission('unsupported');
    }

    clearAppBadge();
    void checkDueTaskReminders();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        clearAppBadge();
        void checkDueTaskReminders();
        if ('Notification' in window) {
          setPushPermission(Notification.permission);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const reminderTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkDueTaskReminders();
      }
    }, 60000);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then(async (reg) => {
          if ('PushManager' in window) {
            const sub = await reg.pushManager.getSubscription();
            setPushEnabled(Boolean(sub));
            if (sub && !demoMode) {
              const json = sub.toJSON();
              if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
                await fetch('/api/push/subscribe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    endpoint: json.endpoint,
                    keys: json.keys,
                  }),
                }).catch(() => {});
              }
            }
          }
          await refreshPushStatus();
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(reminderTimer);
    };
  }, [checkDueTaskReminders, clearAppBadge, demoMode, refreshPushStatus]);

  // Check for native Android APK updates on app open + listen for download progress
  useEffect(() => {
    if (demoMode || !hasNativeAndroidUpdater()) return;
    let active = true;
    let unsubProgress = () => {};

    subscribeUpdateDownloadProgress((payload) => {
      if (!active) return;
      setUpdateProgress(payload.percent || 0);
    }).then((unsub) => {
      unsubProgress = unsub;
    });

    (async () => {
      const [installed, latest] = await Promise.all([
        getInstalledAndroidVersion(),
        fetchLatestAndroidRelease(),
      ]);
      if (!active) return;
      if (installed) setInstalledAppVersion(installed);
      if (installed && isUpdateAvailable(installed.versionCode, latest)) {
        setAvailableUpdate(latest);
      }
    })();

    return () => {
      active = false;
      unsubProgress();
    };
  }, [demoMode]);

  async function handleStartAppUpdate() {
    if (!availableUpdate?.downloadUrl) return;
    setUpdateDownloading(true);
    setUpdateProgress(0);
    setUpdateError(null);
    setUpdateNeedsPermission(false);
    try {
      const result = await downloadAndInstallAndroidUpdate(availableUpdate.downloadUrl);
      if (result.status === 'needs_permission') {
        setUpdateNeedsPermission(true);
      } else if (result.status === 'installer_opened') {
        showToast('Opening Android installer...');
      } else {
        setUpdateError(result.message || 'Could not download update right now.');
      }
    } finally {
      setUpdateDownloading(false);
    }
  }

  async function handleCheckForUpdates(): Promise<{
    status: 'up-to-date' | 'update-found' | 'reloading' | 'error';
    message: string;
  }> {
    if (hasNativeAndroidUpdater()) {
      const [installed, latest] = await Promise.all([
        getInstalledAndroidVersion(),
        fetchLatestAndroidRelease(),
      ]);
      if (installed) setInstalledAppVersion(installed);
      if (!latest) {
        return { status: 'error', message: 'Could not reach the update server right now.' };
      }
      if (installed && isUpdateAvailable(installed.versionCode, latest)) {
        setAvailableUpdate(latest);
        return {
          status: 'update-found',
          message: `Update v${latest.versionName || latest.versionCode} is ready to install!`,
        };
      }
      return {
        status: 'up-to-date',
        message: installed
          ? `You are on the latest Mochi Android APK (v${installed.versionName}).`
          : 'You are up to date!',
      };
    }

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            window.location.reload();
            return { status: 'reloading', message: 'Installing new web update...' };
          }
        }
      }
      return { status: 'up-to-date', message: 'Mochi is already on the latest version!' };
    } catch {
      return { status: 'error', message: 'Could not check for updates right now.' };
    }
  }

  // Cooldown timer for Send Ping
  useEffect(() => {
    if (pingCooldownSec <= 0) return;
    const t = setTimeout(() => setPingCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [pingCooldownSec]);

  const hydrateArchiveUrls = useCallback(
    async (items: DoodleArchiveItem[]) => {
      if (!supabase || demoMode) return items;
      const hydrated = await Promise.all(
        items.map(async (item) => {
          if (item.signedUrl) return item;
          const { data } = await supabase.storage
            .from('mochi-media')
            .createSignedUrl(item.image_path, 3600);
          return { ...item, signedUrl: data?.signedUrl };
        })
      );
      return hydrated;
    },
    [demoMode, supabase]
  );

  useEffect(() => {
    if (demoMode || archive.length === 0) return;
    let active = true;
    hydrateArchiveUrls(archive).then((hydrated) => {
      if (active) setArchive(hydrated);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode]);

  const hydrateLetterPhotos = useCallback(
    async (items: AnniversaryLetter[]): Promise<AnniversaryLetter[]> => {
      if (!supabase || demoMode) return items;
      return Promise.all(
        items.map(async (letter) => {
          const normalized = normalizeLetterPhotos(letter.photos);
          if (normalized.length === 0) return { ...letter, photos: [] };
          const hydratedPhotos = await Promise.all(
            normalized.map(async (photo) => {
              if (photo.signedUrl || !photo.path) return photo;
              const { data } = await supabase.storage
                .from('mochi-media')
                .createSignedUrl(photo.path, 3600);
              return { ...photo, signedUrl: data?.signedUrl };
            })
          );
          return { ...letter, photos: hydratedPhotos };
        })
      );
    },
    [demoMode, supabase]
  );

  useEffect(() => {
    if (demoMode || letters.length === 0) return;
    let active = true;
    hydrateLetterPhotos(letters).then((hydrated) => {
      if (active) setLetters(hydrated);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode]);

  // Auto-surface unopened unlocked gift letter on initial open or notification tap
  useEffect(() => {
    if (autoOpenedGiftRef.current) return;
    const unopened = getUnopenedUnlockedLetters(letters, me.user_id);
    if (unopened.length > 0 && (!demoMode || initialAction === 'letter')) {
      autoOpenedGiftRef.current = true;
      setGiftStartUnwrapped(false);
      setActiveGiftLetter(unopened[0]);
      triggerHaptic([80, 40, 120]);
    } else if (initialAction === 'letter') {
      autoOpenedGiftRef.current = true;
      setArchiveInitialTab('letters');
      setArchiveOpen(true);
    }
  }, [demoMode, initialAction, letters, me.user_id, triggerHaptic]);

  useEffect(() => {
    if (!supabase || demoMode) return;

    const channel = supabase
      .channel(`room:${room.id}`, {
        config: { broadcast: { self: false } },
      })
      .on('broadcast', { event: 'stroke_commit' }, ({ payload }) => {
        const stroke = payload?.stroke as CanvasStroke | undefined;
        if (!stroke) return;
        setCanvasState((prev) => {
          if (prev.strokes.some((s) => s.id === stroke.id)) return prev;
          return {
            ...prev,
            strokes: [...prev.strokes, stroke],
            updated_by: stroke.authorId,
            updated_at: new Date().toISOString(),
          };
        });
      })
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` },
        (payload) => {
          const row = payload.new as Room | undefined;
          if (!row?.id) return;
          setRoom(row);
          setSharedWidgets(normalizeSharedWidgets(row.shared_widgets));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${room.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { user_id?: string } | undefined;
            if (oldRow?.user_id && oldRow.user_id !== me.user_id) {
              setPartner(null);
              showToast('Your partner left this Mochi space');
            }
            return;
          }
          const row = payload.new as RoomMember | undefined;
          if (!row?.user_id) return;
          if (row.user_id === me.user_id) {
            setMe(row);
            if (row.notification_prefs) {
              setNotificationPrefs(normalizeNotificationPrefs(row.notification_prefs));
            }
          } else {
            setPartner(row);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'canvas_state', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const row = payload.new as CanvasState | undefined;
          if (!row) return;
          if (row.updated_by && row.updated_by === me.user_id) return;
          setCanvasState(row);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_tasks', filter: `room_id=eq.${room.id}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string } | undefined;
            if (!oldRow?.id) return;
            setTasks((prev) => prev.filter((t) => t.id !== oldRow.id));
            return;
          }
          const nextRow = payload.new as SharedTask | undefined;
          if (!nextRow?.id) return;
          setTasks((prev) => {
            const exists = prev.some((t) => t.id === nextRow.id);
            if (exists) {
              return prev.map((t) => (t.id === nextRow.id ? nextRow : t));
            }
            return [nextRow, ...prev];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'pings', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const ping = payload.new as PingEvent | undefined;
          if (!ping || ping.sender_id === me.user_id) return;
          const pName = partnerNameRef.current;
          const allowNative =
            nativeNotifEnabledRef.current &&
            hasNativeAndroidNotifications() &&
            notificationPrefsRef.current[ping.kind] !== false;

          if (ping.kind === 'nudge') {
            triggerHaptic([80, 50, 80, 50, 180]);
            setPingAnimating(true);
            setTimeout(() => setPingAnimating(false), 900);
            showToast(`${pName} is thinking of you 💗`);
            if (allowNative) {
              void showNativeAndroidNotification({
                title: `${pName} is thinking of you`,
                body: 'Sent you a gentle squeeze on Mochi 🍡',
                tag: 'mochi-nudge',
              });
            }
          } else if (ping.kind === 'status' && ping.message) {
            showToast(`${pName}: ${ping.message}`);
            if (allowNative) {
              void showNativeAndroidNotification({
                title: `${pName} updated their status`,
                body: ping.message,
                tag: 'mochi-status',
              });
            }
          } else if (ping.kind === 'doodle') {
            showToast(`${pName} updated the sticky note 🎨`);
            if (allowNative) {
              void showNativeAndroidNotification({
                title: `New doodle from ${pName}`,
                body: 'Updated your shared sticky note 🎨',
                action: 'draw',
                tag: 'mochi-doodle',
              });
            }
          } else if (ping.kind === 'note') {
            showToast(
              ping.message
                ? `📌 ${pName}: ${ping.message}`
                : `${pName} updated the shared note 📌`
            );
            if (allowNative) {
              void showNativeAndroidNotification({
                title: `📌 Note from ${pName}`,
                body: ping.message || 'Left a new Shared Note on Mochi 📌',
                action: 'note',
                tag: 'mochi-note',
              });
            }
          } else if (ping.kind === 'task') {
            showToast(
              ping.message
                ? `📋 ${pName}: ${ping.message}`
                : `${pName} updated your shared tasks 📋`
            );
            if (allowNative) {
              void showNativeAndroidNotification({
                title: `📋 Task update from ${pName}`,
                body: ping.message || 'Check your shared task tracker ✅',
                action: 'tasks',
                tag: 'mochi-task',
              });
            }
          } else if (ping.kind === 'letter') {
            triggerHaptic([100, 60, 100, 60, 220]);
            showToast(
              ping.message
                ? `🎁 ${pName}: ${ping.message}`
                : `🎁 ${pName} sent you a special letter!`
            );
            if (allowNative) {
              void showNativeAndroidNotification({
                title: `🎁 Special letter from ${pName}`,
                body: ping.message || 'Tap to unwrap your gift on Mochi 💌',
                action: 'letter',
                tag: 'mochi-letter',
              });
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'anniversary_letters', filter: `room_id=eq.${room.id}` },
        async (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string } | undefined;
            if (!oldRow?.id) return;
            setLetters((prev) => prev.filter((l) => l.id !== oldRow.id));
            return;
          }
          const rawRow = payload.new as AnniversaryLetter | undefined;
          if (!rawRow?.id) return;
          const [hydrated] = await hydrateLetterPhotos([
            { ...rawRow, photos: normalizeLetterPhotos(rawRow.photos) },
          ]);
          setLetters((prev) => {
            const exists = prev.some((l) => l.id === hydrated.id);
            if (exists) {
              return prev.map((l) => (l.id === hydrated.id ? hydrated : l));
            }
            return [hydrated, ...prev];
          });
          if (
            hydrated.sender_id !== me.user_id &&
            Boolean(hydrated.unlocked_at) &&
            !hydrated.opened_at
          ) {
            setGiftStartUnwrapped(false);
            setActiveGiftLetter(hydrated);
            triggerHaptic([80, 40, 120, 40, 200]);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'doodle_archive', filter: `room_id=eq.${room.id}` },
        async () => {
          const { data } = await supabase
            .from('doodle_archive')
            .select('*')
            .eq('room_id', room.id)
            .order('created_at', { ascending: false })
            .limit(24);
          if (data) {
            const hydrated = await hydrateArchiveUrls(data as DoodleArchiveItem[]);
            setArchive(hydrated);
          }
        }
      )
      .subscribe();

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [
    demoMode,
    hydrateArchiveUrls,
    hydrateLetterPhotos,
    me.user_id,
    room.id,
    showToast,
    supabase,
    triggerHaptic,
  ]);
  const notifyPartnerPush = useCallback(
    async (
      kind: PingKind,
      detail?: string,
      opts?: { includeSelf?: boolean; onlySelf?: boolean; forceAlert?: boolean }
    ): Promise<{
      ok: boolean;
      sent: number;
      failed: number;
      skipped?: string;
      reason?: string;
    }> => {
      if (demoMode) return { ok: true, sent: 0, failed: 0, skipped: 'demo' };
      try {
        const res = await fetch('/api/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind,
            detail,
            includeSelf: opts?.includeSelf,
            onlySelf: opts?.onlySelf,
            forceAlert: opts?.forceAlert,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            sent: 0,
            failed: 1,
            reason: data.error || 'Push API error',
          };
        }
        return {
          ok: Boolean(data.ok),
          sent: Number(data.sent || 0),
          failed: Number(data.failed || 0),
          skipped: data.skipped,
          reason: data.reason,
        };
      } catch {
        return { ok: false, sent: 0, failed: 1, reason: 'Network error sending push' };
      }
    },
    [demoMode]
  );

  const handleSendPing = useCallback(async () => {
    if (pingCooldownSec > 0) return;
    setPingCooldownSec(5);
    setPingAnimating(true);
    setTimeout(() => setPingAnimating(false), 900);
    triggerHaptic([60, 40, 120]);

    if (demoMode) {
      showToast(`Sent a gentle ping to ${partnerNameRef.current || 'Mina'} 💗`);
      setTimeout(() => {
        showToast(`${partnerNameRef.current || 'Mina'} squeezed you back! 🍓`);
      }, 1600);
      return;
    }

    showToast('Thinking-of-you ping sent 💗');
    await Promise.all([
      supabase!.from('pings').insert({
        room_id: room.id,
        sender_id: me.user_id,
        kind: 'nudge',
        message: 'Thinking of you',
      }),
      notifyPartnerPush('nudge'),
    ]);
  }, [
    demoMode,
    me.user_id,
    notifyPartnerPush,
    pingCooldownSec,
    room.id,
    showToast,
    supabase,
    triggerHaptic,
  ]);

  useEffect(() => {
    if (shortcutHandledRef.current || !initialAction) return;
    shortcutHandledRef.current = true;
    if (initialAction === 'ping') {
      void handleSendPing();
    }
  }, [handleSendPing, initialAction]);

  const handleChangeWidgetPrefs = useCallback(
    (next: UserWidgetPreferences) => {
      setWidgetPrefs(next);
      saveCachedWidgetPreferences(prefsScopeKey, next);

      if (demoMode || !supabase) return;
      if (prefsSaveTimerRef.current) {
        clearTimeout(prefsSaveTimerRef.current);
      }
      prefsSaveTimerRef.current = setTimeout(async () => {
        await supabase
          .from('room_members')
          .update({ widget_preferences: next })
          .eq('user_id', me.user_id);
      }, 400);
    },
    [demoMode, me.user_id, prefsScopeKey, supabase]
  );

  const handleChangeDensity = useCallback(
    (density: DensityPreference) => {
      setWidgetPrefs((prev) => {
        const next = { ...prev, density };
        saveCachedWidgetPreferences(prefsScopeKey, next);
        if (!demoMode && supabase) {
          if (prefsSaveTimerRef.current) clearTimeout(prefsSaveTimerRef.current);
          prefsSaveTimerRef.current = setTimeout(async () => {
            await supabase
              .from('room_members')
              .update({ widget_preferences: next })
              .eq('user_id', me.user_id);
          }, 400);
        }
        return next;
      });
    },
    [demoMode, me.user_id, prefsScopeKey, supabase]
  );

  const handleCanvasModeChange = useCallback((mode: 'view' | 'draw') => {
    setDrawModeActive(mode === 'draw');
  }, []);

  const handleCommitCanvas = useCallback(
    (next: CanvasState, reason: 'stroke' | 'other' = 'other') => {
      setCanvasState(next);
      if (demoMode || !supabase) return;

      if (canvasSaveTimerRef.current) {
        clearTimeout(canvasSaveTimerRef.current);
      }
      canvasSaveTimerRef.current = setTimeout(async () => {
        await supabase
          .from('canvas_state')
          .update({
            strokes: next.strokes,
            stickers: next.stickers,
            paper_color: next.paper_color,
            updated_by: me.user_id,
            updated_at: new Date().toISOString(),
          })
          .eq('room_id', room.id);

        if (reason === 'stroke') {
          const now = Date.now();
          if (shouldSendDoodlePush(lastDoodlePushAtRef.current, now)) {
            lastDoodlePushAtRef.current = now;
            void notifyPartnerPush('doodle', 'Left a new doodle on your sticky note 🎨');
          }
        }
      }, 350);
    },
    [demoMode, me.user_id, notifyPartnerPush, room.id, supabase]
  );

  const handleBroadcastStroke = useCallback(
    (stroke: CanvasStroke) => {
      if (demoMode || !channelRef.current) return;
      channelRef.current.send({
        type: 'broadcast',
        event: 'stroke_commit',
        payload: { stroke },
      });
    },
    [demoMode]
  );

  const handleSaveMiniNote = useCallback(
    async (text: string) => {
      const cleaned = text.slice(0, 240);
      const nextShared: SharedWidgetsData = {
        ...sharedWidgetsRef.current,
        miniNote: {
          text: cleaned,
          updated_by: me.user_id,
          updated_by_name: me.display_name,
          updated_at: new Date().toISOString(),
        },
      };
      setSharedWidgets(nextShared);

      if (demoMode) {
        showToast(cleaned ? 'Shared Note updated 📌' : 'Shared Note cleared');
        return;
      }
      if (!supabase) return;

      const { error } = await supabase
        .from('rooms')
        .update({ shared_widgets: nextShared })
        .eq('id', room.id);

      if (error) {
        showToast('Could not save shared note right now');
        return;
      }

      showToast(cleaned ? 'Shared Note sent & synced 📌' : 'Shared Note cleared');
      if (cleaned) {
        await Promise.all([
          supabase.from('pings').insert({
            room_id: room.id,
            sender_id: me.user_id,
            kind: 'note',
            message: cleaned.slice(0, 140),
          }),
          notifyPartnerPush('note', cleaned.slice(0, 160)),
        ]);
      }
      void refreshNativeAndroidWidgets();
    },
    [demoMode, me.display_name, me.user_id, notifyPartnerPush, room.id, showToast, supabase]
  );

  const handleCreateTask = useCallback(
    async (payload: TaskInputPayload) => {
      const nowIso = new Date().toISOString();
      const remindAt = computeRemindAt(
        payload.due_at,
        payload.reminder_offset_minutes,
        payload.reminder_enabled
      );

      if (demoMode) {
        const created: SharedTask = {
          id: `demo-task-${Date.now()}`,
          room_id: room.id,
          created_by: me.user_id,
          assigned_to: payload.assigned_to,
          title: payload.title,
          notes: payload.notes,
          due_at: payload.due_at,
          reminder_enabled: payload.reminder_enabled,
          reminder_offset_minutes: payload.reminder_offset_minutes,
          remind_at: remindAt,
          reminder_sent_at: null,
          completed: false,
          completed_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        setTasks((prev) => [created, ...prev]);
        showToast('Task added 📋');
        return;
      }

      if (!supabase) return;
      const { data, error } = await supabase
        .from('shared_tasks')
        .insert({
          room_id: room.id,
          created_by: me.user_id,
          assigned_to: payload.assigned_to,
          title: payload.title,
          notes: payload.notes,
          due_at: payload.due_at,
          reminder_enabled: payload.reminder_enabled,
          reminder_offset_minutes: payload.reminder_offset_minutes,
          remind_at: remindAt,
          reminder_sent_at: null,
        })
        .select('*')
        .single();

      if (error || !data) {
        showToast('Could not add task right now');
        return;
      }

      const typed = data as SharedTask;
      setTasks((prev) =>
        prev.some((t) => t.id === typed.id) ? prev : [typed, ...prev]
      );
      showToast('Task added 📋');

      if (payload.notifyPartner) {
        const detail = `Added task: ${payload.title}`;
        await Promise.all([
          supabase.from('pings').insert({
            room_id: room.id,
            sender_id: me.user_id,
            kind: 'task',
            message: detail.slice(0, 140),
          }),
          notifyPartnerPush('task', detail.slice(0, 140)),
        ]);
      }
      void refreshNativeAndroidWidgets();
      void checkDueTaskReminders();
    },
    [
      checkDueTaskReminders,
      demoMode,
      me.user_id,
      notifyPartnerPush,
      room.id,
      showToast,
      supabase,
    ]
  );

  const handleUpdateTask = useCallback(
    async (id: string, payload: TaskInputPayload) => {
      const nowIso = new Date().toISOString();
      const remindAt = computeRemindAt(
        payload.due_at,
        payload.reminder_offset_minutes,
        payload.reminder_enabled
      );

      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                title: payload.title,
                notes: payload.notes,
                due_at: payload.due_at,
                reminder_enabled: payload.reminder_enabled,
                reminder_offset_minutes: payload.reminder_offset_minutes,
                remind_at: remindAt,
                reminder_sent_at: null,
                assigned_to: payload.assigned_to,
                updated_at: nowIso,
              }
            : t
        )
      );

      if (demoMode) {
        showToast('Task updated ✓');
        return;
      }
      if (!supabase) return;

      const { error } = await supabase
        .from('shared_tasks')
        .update({
          title: payload.title,
          notes: payload.notes,
          due_at: payload.due_at,
          reminder_enabled: payload.reminder_enabled,
          reminder_offset_minutes: payload.reminder_offset_minutes,
          remind_at: remindAt,
          reminder_sent_at: null,
          assigned_to: payload.assigned_to,
          updated_at: nowIso,
        })
        .eq('id', id);

      if (error) {
        showToast('Could not update task right now');
        return;
      }

      showToast('Task updated ✓');
      if (payload.notifyPartner) {
        const detail = `Updated task: ${payload.title}`;
        await Promise.all([
          supabase.from('pings').insert({
            room_id: room.id,
            sender_id: me.user_id,
            kind: 'task',
            message: detail.slice(0, 140),
          }),
          notifyPartnerPush('task', detail.slice(0, 140)),
        ]);
      }
      void refreshNativeAndroidWidgets();
      void checkDueTaskReminders();
    },
    [
      checkDueTaskReminders,
      demoMode,
      me.user_id,
      notifyPartnerPush,
      room.id,
      showToast,
      supabase,
    ]
  );

  const handleToggleTask = useCallback(
    async (task: SharedTask) => {
      const nextCompleted = !task.completed;
      const nowIso = new Date().toISOString();

      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? {
                ...t,
                completed: nextCompleted,
                completed_at: nextCompleted ? nowIso : null,
                updated_at: nowIso,
              }
            : t
        )
      );

      if (demoMode) {
        showToast(nextCompleted ? 'Task completed 🎉' : 'Task reopened');
        return;
      }
      if (!supabase) return;

      await supabase
        .from('shared_tasks')
        .update({
          completed: nextCompleted,
          completed_at: nextCompleted ? nowIso : null,
          updated_at: nowIso,
        })
        .eq('id', task.id);

      showToast(nextCompleted ? 'Task completed 🎉' : 'Task reopened');
      void refreshNativeAndroidWidgets();
    },
    [demoMode, showToast, supabase]
  );

  const handleDeleteTask = useCallback(
    async (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (demoMode || !supabase) {
        showToast('Task removed');
        return;
      }
      await supabase.from('shared_tasks').delete().eq('id', id);
      showToast('Task removed');
      void refreshNativeAndroidWidgets();
    },
    [demoMode, showToast, supabase]
  );

  const handleUploadSticker = useCallback(
    async (blob: Blob, stickerId: string) => {
      const path = `${room.id}/stickers/${stickerId}.webp`;
      if (demoMode || !supabase) {
        return { path, signedUrl: '' };
      }
      const { error } = await supabase.storage
        .from('mochi-media')
        .upload(path, blob, { contentType: 'image/webp', upsert: true });
      if (error) throw error;

      const { data } = await supabase.storage
        .from('mochi-media')
        .createSignedUrl(path, 3600);

      return { path, signedUrl: data?.signedUrl || '' };
    },
    [demoMode, room.id, supabase]
  );

  const resolveStickerUrl = useCallback(
    async (path: string) => {
      if (!supabase || demoMode || !path) return null;
      const { data } = await supabase.storage
        .from('mochi-media')
        .createSignedUrl(path, 3600);
      return data?.signedUrl || null;
    },
    [demoMode, supabase]
  );

  const handleSaveToFridge = useCallback(
    async (pngBlob: Blob, dataUrl: string) => {
      if (demoMode) {
        const item: DoodleArchiveItem = {
          id: `demo-arch-${Date.now()}`,
          room_id: room.id,
          image_path: '',
          signedUrl: dataUrl,
          caption: '',
          saved_by: me.user_id,
          created_at: new Date().toISOString(),
        };
        setArchive((prev) => [item, ...prev]);
        showToast('Pinned to Fridge Archive 🧲');
        return;
      }

      if (!supabase) return;
      const filename = `${room.id}/archive/${Date.now()}.png`;
      const { error: uploadError } = await supabase.storage
        .from('mochi-media')
        .upload(filename, pngBlob, { contentType: 'image/png', upsert: false });
      if (uploadError) {
        showToast('Could not save doodle right now');
        return;
      }

      const { data: inserted } = await supabase
        .from('doodle_archive')
        .insert({
          room_id: room.id,
          image_path: filename,
          caption: '',
          saved_by: me.user_id,
        })
        .select()
        .single();

      if (inserted) {
        const [hydrated] = await hydrateArchiveUrls([inserted as DoodleArchiveItem]);
        setArchive((prev) => [hydrated, ...prev]);
      }

      showToast('Pinned to Fridge Archive 🧲');
      void notifyPartnerPush('doodle', 'Pinned a new doodle to your Fridge Archive 🧲');
    },
    [demoMode, hydrateArchiveUrls, me.user_id, notifyPartnerPush, room.id, showToast, supabase]
  );

  const handleDeleteArchive = useCallback(
    async (item: DoodleArchiveItem) => {
      setArchive((prev) => prev.filter((a) => a.id !== item.id));
      if (demoMode || !supabase) return;
      await supabase.from('doodle_archive').delete().eq('id', item.id);
      if (item.image_path) {
        await supabase.storage.from('mochi-media').remove([item.image_path]);
      }
    },
    [demoMode, supabase]
  );

  const handleSelectPreset = useCallback(
    async (preset: StatusPreset) => {
      const nowIso = new Date().toISOString();
      setMe((prev) => ({
        ...prev,
        status_emoji: preset.emoji,
        status_label: preset.label,
        status_updated_at: nowIso,
      }));

      if (demoMode) {
        showToast(`Status set: ${preset.emoji} ${preset.label}`);
        return;
      }

      if (!supabase) return;
      await supabase
        .from('room_members')
        .update({
          status_emoji: preset.emoji,
          status_label: preset.label,
          status_updated_at: nowIso,
        })
        .eq('user_id', me.user_id);

      void notifyPartnerPush('status', `${preset.emoji} ${preset.label}`);
      void refreshNativeAndroidWidgets();
    },
    [demoMode, me.user_id, notifyPartnerPush, showToast, supabase]
  );

  const handleAddPreset = useCallback(
    async (emoji: string, label: string) => {
      if (demoMode) {
        const next: StatusPreset = {
          id: `demo-p-${Date.now()}`,
          room_id: room.id,
          user_id: me.user_id,
          emoji,
          label,
          sort_order: presetsLengthRef.current,
        };
        setPresets((prev) => [...prev, next]);
        return;
      }

      if (!supabase) return;
      const { data } = await supabase
        .from('status_presets')
        .insert({
          room_id: room.id,
          user_id: me.user_id,
          emoji,
          label,
          sort_order: presetsLengthRef.current,
        })
        .select()
        .single();

      if (data) {
        setPresets((prev) => [...prev, data as StatusPreset]);
      }
    },
    [demoMode, me.user_id, room.id, supabase]
  );

  const handleDeletePreset = useCallback(
    async (id: string) => {
      setPresets((prev) => prev.filter((p) => p.id !== id));
      if (demoMode || !supabase) return;
      await supabase.from('status_presets').delete().eq('id', id);
    },
    [demoMode, supabase]
  );

  const handleOpenArchive = useCallback(() => {
    setArchiveInitialTab('fridge');
    setArchiveOpen(true);
  }, []);

  const handleOpenLetter = useCallback(
    (letter: AnniversaryLetter, replayGift: boolean) => {
      setArchiveOpen(false);
      setGiftStartUnwrapped(!replayGift && Boolean(letter.opened_at));
      setActiveGiftLetter(letter);
    },
    []
  );

  const handleMarkLetterOpened = useCallback(
    async (letter: AnniversaryLetter) => {
      if (letter.opened_at) return;
      const nowIso = new Date().toISOString();
      setLetters((prev) =>
        prev.map((l) => (l.id === letter.id ? { ...l, opened_at: nowIso } : l))
      );
      setActiveGiftLetter((prev) =>
        prev && prev.id === letter.id ? { ...prev, opened_at: nowIso } : prev
      );
      if (demoMode || !supabase) return;
      await supabase
        .from('anniversary_letters')
        .update({ opened_at: nowIso })
        .eq('id', letter.id);
    },
    [demoMode, supabase]
  );

  const handleSendLetter = useCallback(
    async (
      payload: LetterComposerSubmitPayload
    ): Promise<{ ok: boolean; message?: string }> => {
      const nowIso = new Date().toISOString();
      const partnerWaiting = getWaitingPartnerLetters(letters, me.user_id);

      if (demoMode) {
        const unlockedNow =
          payload.delivery_mode === 'instant' || partnerWaiting.length > 0
            ? nowIso
            : null;
        const created: AnniversaryLetter = {
          id: `demo-letter-${Date.now()}`,
          room_id: room.id,
          sender_id: me.user_id,
          title: payload.title,
          occasion_label: payload.occasion_label,
          body: payload.body,
          photos: payload.photos.map((p) => ({
            id: p.id,
            path: '',
            caption: p.caption,
            rotation: p.rotation,
            signedUrl: p.previewUrl,
          })),
          gift_theme: payload.gift_theme,
          delivery_mode: payload.delivery_mode,
          sent_at: nowIso,
          unlocked_at: unlockedNow,
          opened_at: null,
          created_at: nowIso,
        };
        setLetters((prev) => [
          created,
          ...prev.map((l) =>
            partnerWaiting.some((w) => w.id === l.id)
              ? { ...l, unlocked_at: nowIso }
              : l
          ),
        ]);
        showToast(
          unlockedNow
            ? 'Gift wrapped & saved to Fridge → Letters 🎁'
            : 'Wrapped & waiting to open together 🔒'
        );
        return { ok: true };
      }

      if (!supabase) {
        return { ok: false, message: 'Supabase client unavailable.' };
      }

      const letterId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const uploadedPhotos = [];
      for (const photo of payload.photos) {
        const path = `${room.id}/letters/${letterId}/${photo.id}.webp`;
        const { error: uploadError } = await supabase.storage
          .from('mochi-media')
          .upload(path, photo.blob, { contentType: 'image/webp', upsert: true });
        if (uploadError) {
          return { ok: false, message: `Photo upload failed: ${uploadError.message}` };
        }
        uploadedPhotos.push({
          id: photo.id,
          path,
          caption: photo.caption.trim().slice(0, 60),
          rotation: photo.rotation,
        });
      }

      const { data: inserted, error: insertError } = await supabase
        .from('anniversary_letters')
        .insert({
          id: letterId,
          room_id: room.id,
          sender_id: me.user_id,
          title: payload.title,
          occasion_label: payload.occasion_label,
          body: payload.body,
          photos: uploadedPhotos,
          gift_theme: payload.gift_theme,
          delivery_mode: payload.delivery_mode,
        })
        .select('*')
        .single();

      if (insertError || !inserted) {
        return {
          ok: false,
          message: insertError?.message || 'Could not save your letter right now.',
        };
      }

      // Re-fetch so trigger-set unlocked_at is reflected immediately
      const { data: refreshed } = await supabase
        .from('anniversary_letters')
        .select('*')
        .eq('room_id', room.id)
        .order('sent_at', { ascending: false })
        .limit(50);

      if (refreshed) {
        const hydrated = await hydrateLetterPhotos(refreshed as AnniversaryLetter[]);
        setLetters(hydrated);
      }

      const unlockedTogether = partnerWaiting.length > 0;
      const isWaiting = payload.delivery_mode === 'wait_together' && !unlockedTogether;
      const pushDetail = unlockedTogether
        ? 'Both anniversary gifts are unlocked! Tap to unwrap together ✨'
        : isWaiting
        ? 'Wrapped a letter to open together! Write yours to unlock both 💌'
        : `${payload.occasion_label}: ${payload.title}`;

      await Promise.all([
        supabase.from('pings').insert({
          room_id: room.id,
          sender_id: me.user_id,
          kind: 'letter',
          message: pushDetail.slice(0, 140),
        }),
        notifyPartnerPush('letter', pushDetail.slice(0, 160)),
      ]);

      showToast(
        unlockedTogether
          ? 'Both gifts unlocked together! 🎁✨'
          : isWaiting
          ? 'Wrapped & waiting for partner 🔒'
          : 'Gift letter sent & saved to Fridge 🎁'
      );
      return { ok: true };
    },
    [demoMode, hydrateLetterPhotos, letters, me.user_id, notifyPartnerPush, room.id, showToast, supabase]
  );

  const handleUnlockLetterNow = useCallback(
    async (letter: AnniversaryLetter) => {
      const nowIso = new Date().toISOString();
      setLetters((prev) =>
        prev.map((l) => (l.id === letter.id ? { ...l, unlocked_at: nowIso } : l))
      );
      if (demoMode || !supabase) {
        showToast('Gift unlocked! 🎁');
        return;
      }
      await supabase
        .from('anniversary_letters')
        .update({ unlocked_at: nowIso })
        .eq('id', letter.id);
      void notifyPartnerPush('letter', `${letter.occasion_label}: ${letter.title}`);
      showToast('Gift unlocked & sent to partner 🎁');
    },
    [demoMode, notifyPartnerPush, showToast, supabase]
  );

  const handleDeleteLetter = useCallback(
    async (letter: AnniversaryLetter) => {
      setLetters((prev) => prev.filter((l) => l.id !== letter.id));
      if (demoMode || !supabase) {
        showToast('Letter removed');
        return;
      }
      await supabase.from('anniversary_letters').delete().eq('id', letter.id);
      const paths = letter.photos.map((p) => p.path).filter(Boolean);
      if (paths.length > 0) {
        await supabase.storage.from('mochi-media').remove(paths);
      }
      showToast('Letter removed');
    },
    [demoMode, showToast, supabase]
  );

  const handleOpenCustomize = useCallback(() => {
    setCustomizeInitialTab('widgets');
    setCustomizeOpen(true);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true);
    void refreshPushStatus();
  }, [refreshPushStatus]);

  const handleChangeTab = useCallback((nextTab: MochiAppTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'tasks') {
      setDrawModeActive(false);
    }
  }, []);

  const handleClearCompletedTasks = useCallback(async () => {
    setTasks((prev) => prev.filter((t) => !t.completed));
    if (demoMode || !supabase) {
      showToast('Cleared completed tasks');
      return;
    }
    await supabase
      .from('shared_tasks')
      .delete()
      .eq('room_id', room.id)
      .eq('completed', true);
    showToast('Cleared completed tasks');
    void refreshNativeAndroidWidgets();
  }, [demoMode, room.id, showToast, supabase]);

  async function handleOpenChromePushSetup() {
    const baseUrl =
      typeof window !== 'undefined' &&
      window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://mochi-six-kohl.vercel.app';
    await openUrlInExternalBrowser(`${baseUrl}/?enable_push=1`);
  }

  async function handleTogglePush() {
    if (demoMode || typeof window === 'undefined') return;

    if (pushCapability === 'native-android') {
      setPushBusy(true);
      try {
        if (nativeNotifEnabled) {
          window.localStorage.setItem('mochi:native-notif-enabled', '0');
          setNativeNotifEnabled(false);
          showToast('Native APK alerts paused');
          return;
        }
        const perm = await requestNativeAndroidNotificationPermission();
        if (!perm.granted) {
          if (!perm.notificationsEnabled) {
            await openAndroidNotificationSettings();
            showToast('Allow notifications for Mochi in Android Settings');
          } else {
            showToast('Notification permission was declined');
          }
          return;
        }
        window.localStorage.setItem('mochi:native-notif-enabled', '1');
        setNativeNotifEnabled(true);
        showToast('Native Android notifications enabled 🔔');
        void showNativeAndroidNotification({
          title: '🍡 Mochi Notifications On!',
          body: 'You will get pings, Shared Notes, tasks & gifts right here.',
          tag: 'mochi-welcome',
        });
      } finally {
        setPushBusy(false);
      }
      return;
    }

    if (!pushEnabled && pushCapability === 'ios-needs-homescreen') {
      showToast('Add Mochi to iPhone Home Screen first to enable alerts');
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('Open Mochi in Chrome to enable 24/7 lock-screen push');
      return;
    }

    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (pushEnabled) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const endpoint = sub.endpoint;
          await sub.unsubscribe();
          await fetch('/api/push/subscribe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint }),
          });
        }
        setPushEnabled(false);
        showToast('Phone notifications paused');
        await refreshPushStatus();
      } else {
        const permission = await Notification.requestPermission();
        setPushPermission(permission);
        if (permission !== 'granted') {
          showToast('Notification permission was declined');
          return;
        }
        const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!vapidPublicKey) {
          showToast('VAPID public key is not configured yet');
          return;
        }
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
          });
        }
        const json = sub.toJSON();
        const res = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: json.endpoint,
            keys: json.keys,
          }),
        });
        if (!res.ok) throw new Error('Failed to register push subscription');
        setPushEnabled(true);
        showToast('Real phone alerts enabled 🔔');
        await refreshPushStatus();
      }
    } catch {
      showToast('Could not update notification settings');
    } finally {
      setPushBusy(false);
    }
  }

  async function handleSendTestPush(): Promise<TestPushOutcome> {
    let nativeShown = false;
    if (nativeNotifEnabled && hasNativeAndroidNotifications()) {
      nativeShown = await showNativeAndroidNotification({
        title: '🍡 Mochi Test Alert',
        body: 'Native Android notifications are working!',
        tag: 'mochi-test',
      });
    }

    const shouldTryWebPush = pushEnabled || (pushStatus?.myDeviceCount ?? 0) > 0;
    if (!shouldTryWebPush) {
      if (nativeShown) {
        return {
          ok: true,
          sent: 1,
          message: 'Native alert shown! Link Chrome above if you also want alerts when Mochi is closed.',
        };
      }
      return {
        ok: false,
        sent: 0,
        message: 'No active push device yet. Enable notifications or link Chrome above.',
      };
    }

    const res = await notifyPartnerPush('nudge', 'Test ping from Mochi 🍡', {
      onlySelf: true,
      forceAlert: true,
    });
    await refreshPushStatus();

    if (res.sent > 0) {
      return {
        ok: true,
        sent: res.sent,
        message: nativeShown
          ? `Delivered native alert + Web Push to ${res.sent} device${res.sent === 1 ? '' : 's'}! Check your notification tray 🔔`
          : `Delivered to ${res.sent} device${res.sent === 1 ? '' : 's'}! Check your notification tray 🔔`,
      };
    }
    if (nativeShown) {
      return {
        ok: true,
        sent: 1,
        message: 'Native alert shown! (Web Push did not deliver—re-open Chrome push setup if needed.)',
      };
    }
    return {
      ok: false,
      sent: 0,
      message:
        res.reason ||
        'No active device received the test alert. Try toggling Notifications off and back on.',
    };
  }

  async function handleUpdateNotificationPrefs(next: NotificationPrefs) {
    setNotificationPrefs(next);
    if (demoMode || !supabase) return;
    await supabase
      .from('room_members')
      .update({ notification_prefs: next })
      .eq('user_id', me.user_id);
  }

  async function handleUpdateProfile(displayName: string, avatarEmoji: string) {
    setMe((prev) => ({
      ...prev,
      display_name: displayName,
      avatar_emoji: avatarEmoji,
    }));
    if (demoMode || !supabase) return;
    await supabase
      .from('room_members')
      .update({ display_name: displayName, avatar_emoji: avatarEmoji })
      .eq('user_id', me.user_id);
  }

  async function handleChangePassword(
    newPassword: string
  ): Promise<{ ok: boolean; message: string }> {
    if (demoMode || !supabase) {
      return { ok: false, message: 'Sign in to change your password.' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, message: error.message };
    }
    showToast('Password updated ✓');
    return { ok: true, message: 'Password updated! Use it next time you sign in.' };
  }

  async function handleLeaveRoom(): Promise<{ ok: boolean; message?: string }> {
    if (demoMode || !supabase) {
      return { ok: false, message: 'Sign in to leave a space.' };
    }
    const { error } = await supabase.rpc('leave_mochi_room');
    if (error) {
      return { ok: false, message: error.message };
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(`mochi:widget-prefs:v2:${me.user_id}`);
      } catch {
        // Ignore storage errors
      }
    }
    void clearNativeAndroidWidget();
    setSettingsOpen(false);
    router.push('/onboarding');
    router.refresh();
    return { ok: true };
  }

  async function handleSignOut() {
    if (demoMode) {
      router.push('/login');
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push('/login');
    router.refresh();
  }

  const boardWidgets = useMemo(
    () =>
      [...widgetPrefs.widgets]
        .filter((w) => w.enabled && w.id !== 'task_tracker')
        .sort((a, b) => a.order - b.order),
    [widgetPrefs.widgets]
  );

  const taskTabConfig = useMemo(
    () => widgetPrefs.widgets.find((w) => w.id === 'task_tracker'),
    [widgetPrefs.widgets]
  );

  const { openTaskCount, overdueTaskCount } = useMemo(() => {
    const now = new Date();
    let open = 0;
    let overdue = 0;
    for (const t of tasks) {
      if (t.completed) continue;
      open += 1;
      if (getDueUrgency(t.due_at, false, now) === 'overdue') {
        overdue += 1;
      }
    }
    return { openTaskCount: open, overdueTaskCount: overdue };
  }, [tasks]);

  const unopenedLetters = useMemo(
    () => getUnopenedUnlockedLetters(letters, me.user_id),
    [letters, me.user_id]
  );

  const waitingPartnerLetters = useMemo(
    () => getWaitingPartnerLetters(letters, me.user_id),
    [letters, me.user_id]
  );

  const hasPresenceWidget = boardWidgets.some((w) => w.id === 'presence');

  const layoutMode = useMemo(
    () =>
      resolveLayoutMode({
        width: metrics.width,
        height: metrics.height,
        keyboardOpen: metrics.keyboardOpen,
        enabledWidgetCount: boardWidgets.length,
        drawModeActive,
      }),
    [
      boardWidgets.length,
      drawModeActive,
      metrics.height,
      metrics.keyboardOpen,
      metrics.width,
    ]
  );

  const renderWidget = (config: WidgetConfigItem) => {
    switch (config.id) {
      case 'presence':
        return (
          <PresenceHeader
            key="presence"
            me={me}
            partner={partner}
            inviteCode={room.invite_code}
            pingCooldownSec={pingCooldownSec}
            pingAnimating={pingAnimating}
            onSendPing={handleSendPing}
            onOpenArchive={handleOpenArchive}
            onOpenCustomize={handleOpenCustomize}
            onOpenSettings={handleOpenSettings}
            archiveCount={archive.length}
            unopenedLetterCount={unopenedLetters.length}
            size={config.size}
            surface={config.surface}
            showTimestamp={config.options?.showTimestamp !== false}
          />
        );
      case 'mini_note':
        return (
          <MiniNoteWidget
            key="mini_note"
            note={sharedWidgets.miniNote || null}
            size={config.size}
            surface={config.surface}
            handwritingFont={config.options?.handwritingFont !== false}
            autoFocusEdit={initialAction === 'note'}
            onSaveNote={handleSaveMiniNote}
          />
        );
      case 'canvas':
        return (
          <LiveCanvas
            key="canvas"
            canvasState={canvasState}
            me={me}
            partner={partner}
            demoMode={demoMode}
            size={config.size}
            surface={config.surface}
            showDotGrid={config.options?.showDotGrid !== false}
            forceDrawMode={initialAction === 'draw'}
            onModeChange={handleCanvasModeChange}
            onCommitState={handleCommitCanvas}
            onBroadcastStroke={handleBroadcastStroke}
            onUploadSticker={handleUploadSticker}
            onSaveToFridge={handleSaveToFridge}
            resolveStickerUrl={resolveStickerUrl}
          />
        );
      case 'status_pills':
        return (
          <StatusPills
            key="status_pills"
            presets={presets}
            activeEmoji={me.status_emoji}
            activeLabel={me.status_label}
            accentColor={me.accent_color}
            onSelectPreset={handleSelectPreset}
            onAddPreset={handleAddPreset}
            onDeletePreset={handleDeletePreset}
            size={config.size}
            surface={config.surface}
            wrapLayout={config.options?.wrapLayout === true}
          />
        );
      case 'task_tracker':
        return null;
    }
  };

  const isMultiColumn =
    activeTab === 'board' &&
    (layoutMode === 'tablet-grid' || layoutMode === 'split-landscape');

  const presenceWidget = boardWidgets.find((w) => w.id === 'presence');
  const canvasWidget = boardWidgets.find((w) => w.id === 'canvas');
  const sideWidgets = boardWidgets.filter(
    (w) => w.id !== 'presence' && w.id !== 'canvas'
  );

  const containerMaxWidth =
    activeTab === 'tasks'
      ? layoutMode === 'tablet-grid' || layoutMode === 'split-landscape'
        ? 'max-w-xl'
        : 'max-w-md'
      : layoutMode === 'tablet-grid'
      ? 'max-w-4xl'
      : layoutMode === 'split-landscape'
      ? 'max-w-3xl'
      : 'max-w-md';

  const containerHeightClass = 'min-h-[var(--app-vh)] overflow-y-auto';

  return (
    <main
      className={`w-full ${containerMaxWidth} ${containerHeightClass} mx-auto flex flex-col safe-area-page-nav gap-[var(--board-gap)] relative`}
    >
      {demoMode && (
        <div className="flex items-center justify-between px-3 py-1.5 rounded-full bg-[#FFF8D6] border border-[#F2DC96] text-[11px] font-semibold text-[#6E5312] shrink-0">
          <span>Demo Mode · Interactive Preview</span>
          <Link href="/login" className="underline">
            Sign In / Pair
          </Link>
        </div>
      )}

      <AppUpdateBanner
        release={availableUpdate}
        downloading={updateDownloading}
        progressPercent={updateProgress}
        needsPermission={updateNeedsPermission}
        signingMismatch={hasSigningKeyMismatch(installedAppVersion, availableUpdate)}
        errorMessage={updateError}
        onStartUpdate={handleStartAppUpdate}
        onOpenInstallSettings={async () => {
          await openAndroidInstallSettings();
        }}
        onDismiss={() => setAvailableUpdate(null)}
      />

      {unopenedLetters.length > 0 && !activeGiftLetter && (
        <button
          type="button"
          onClick={() => handleOpenLetter(unopenedLetters[0], true)}
          className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FFF0F2] border-2 border-[#F4A5AE] flex items-center justify-between gap-2 text-left shadow-xs active:scale-[0.99] transition shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="w-4 h-4 text-[#E46E7D] animate-bounce shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#8F2D3B] truncate">
                Unopened Gift from {partner?.avatar_emoji || '🍓'} {partner?.display_name || 'Partner'}!
              </p>
              <p className="text-[11px] text-[#B84A5B] truncate">
                {unopenedLetters[0].occasion_label} · Tap to unwrap your letter
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-[#2D2926] text-white text-[11px] font-semibold shrink-0">
            Open
          </span>
        </button>
      )}

      {waitingPartnerLetters.length > 0 && unopenedLetters.length === 0 && (
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FFF8D6] border border-[#EBCB6F] flex items-center justify-between gap-2 text-left shadow-xs active:scale-[0.99] transition shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Heart className="w-4 h-4 text-[#D49A2A] fill-[#EBCB6F] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#6E5312] truncate">
                {partner?.display_name || 'Partner'} wrapped a letter to open together!
              </p>
              <p className="text-[11px] text-[#8B6415] truncate">
                Write yours to unlock both gifts at the same time
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-xl bg-[#2D2926] text-white text-[11px] font-semibold shrink-0">
            Write
          </span>
        </button>
      )}

      <InstallGuideBanner />

      {initialEnablePush && !demoMode && (
        <div
          className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2.5 shadow-xs shrink-0 ${
            pushEnabled
              ? 'bg-[#F0FAF5] border-[#A7D7C5] text-[#2F6F54]'
              : 'bg-[#FFFDF9] border-[#A7D7C5] text-[#2D2926]'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {pushEnabled ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#2F6F54]" />
            ) : (
              <Bell className="w-4 h-4 shrink-0 mt-0.5 text-[#2F6F54]" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold">
                {pushEnabled
                  ? '24/7 Lock-Screen Push is Active!'
                  : 'Finish 24/7 Lock-Screen Push Setup'}
              </p>
              <p className="text-[11px] opacity-85 leading-snug">
                {pushEnabled
                  ? 'You can close Chrome and go back to your Mochi app. Alerts will arrive even when Mochi is closed.'
                  : 'Tap Enable to link Chrome push notifications to your Mochi account (zero Firebase setup).'}
              </p>
            </div>
          </div>
          {!pushEnabled && (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleTogglePush}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {pushBusy ? '...' : 'Enable'}
            </button>
          )}
        </div>
      )}

      <PushPermissionBanner
        demoMode={demoMode}
        pushEnabled={pushEnabled || nativeNotifEnabled}
        pushBusy={pushBusy}
        capability={pushCapability}
        hasSubscribedDevice={(pushStatus?.myDeviceCount ?? 0) > 0}
        onEnablePush={handleTogglePush}
        onOpenChromePushSetup={handleOpenChromePushSetup}
      />

      {activeTab === 'board' ? (
        <div key="tab-board" className="flex-1 flex flex-col gap-[var(--board-gap)] min-h-0 animate-panel-reveal">
          {!hasPresenceWidget && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] shrink-0">
              <span className="text-xs font-bold text-[#2D2926]">🍡 {room.name}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenArchive}
                  aria-label="Open Fridge Archive"
                  className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center"
                >
                  <Archive className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenCustomize}
                  aria-label="Customize Widgets"
                  className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenSettings}
                  aria-label="Open Settings"
                  className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {isMultiColumn ? (
            <div className="flex-1 flex flex-col gap-[var(--board-gap)] min-h-0">
              {presenceWidget && renderWidget(presenceWidget)}

              <div className="flex-1 grid grid-cols-12 gap-[var(--board-gap)] items-stretch min-h-0">
                {canvasWidget && (
                  <div
                    className={`${
                      sideWidgets.length > 0 ? 'col-span-7' : 'col-span-12'
                    } flex flex-col min-h-[300px]`}
                  >
                    {renderWidget(canvasWidget)}
                  </div>
                )}

                {sideWidgets.length > 0 && (
                  <div
                    className={`${
                      canvasWidget
                        ? 'col-span-5 flex flex-col gap-[var(--board-gap)]'
                        : 'col-span-12 grid grid-cols-2 gap-[var(--board-gap)] items-start'
                    }`}
                  >
                    {sideWidgets.map((w) => renderWidget(w))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-[var(--board-gap)] min-h-0">
              {boardWidgets.map((w) => renderWidget(w))}
            </div>
          )}
        </div>
      ) : (
        <div key="tab-tasks" className="flex-1 flex flex-col gap-3 min-h-0 animate-panel-reveal">
          {/* Slim top bar on Tasks tab for quick partner status & Settings/Widgets access */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] shadow-2xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-base shrink-0">
                {partner?.avatar_emoji || '🍡'}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#2D2926] truncate">
                  {partner
                    ? `${partner.display_name} · ${partner.status_emoji} ${partner.status_label}`
                    : room.name}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenCustomize}
                aria-label="Customize Widgets"
                className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#E46E7D] flex items-center justify-center active:scale-95 transition-transform"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleOpenSettings}
                aria-label="Open Settings"
                className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] flex items-center justify-center active:scale-95 transition-transform"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          <TaskTrackerWidget
            tasks={tasks}
            roomName={room.name}
            meName={me.display_name}
            partnerName={partner?.display_name || null}
            demoMode={demoMode}
            surface={taskTabConfig?.surface || 'default'}
            showCompletedCount={taskTabConfig?.options?.showCompletedCount !== false}
            onCreateTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onToggleTask={handleToggleTask}
            onDeleteTask={handleDeleteTask}
            onClearCompletedTasks={handleClearCompletedTasks}
          />
        </div>
      )}

      <BottomNavBar
        activeTab={activeTab}
        onChangeTab={handleChangeTab}
        openTaskCount={openTaskCount}
        overdueTaskCount={overdueTaskCount}
        hidden={metrics.keyboardOpen}
      />

      {toastMessage && (
        <div className="pointer-events-none fixed safe-area-toast left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold shadow-lg animate-float-heart whitespace-nowrap max-w-[90vw] truncate">
          {toastMessage}
        </div>
      )}

      {archiveOpen && (
        <FridgeArchiveSheet
          open={archiveOpen}
          onClose={() => setArchiveOpen(false)}
          archive={archive}
          letters={letters}
          me={me}
          partner={partner}
          initialTab={archiveInitialTab}
          onDeleteArchive={handleDeleteArchive}
          onOpenComposer={() => {
            setArchiveOpen(false);
            setComposerOpen(true);
          }}
          onOpenLetter={handleOpenLetter}
          onUnlockLetterNow={handleUnlockLetterNow}
          onDeleteLetter={handleDeleteLetter}
        />
      )}

      {composerOpen && (
        <LetterComposerSheet
          open={composerOpen}
          onClose={() => setComposerOpen(false)}
          partnerHasWaitingLetter={waitingPartnerLetters.length > 0}
          partnerName={partner?.display_name || null}
          onSendLetter={handleSendLetter}
        />
      )}

      {activeGiftLetter && (
        <GiftLetterModal
          letter={activeGiftLetter}
          senderName={
            activeGiftLetter.sender_id === me.user_id
              ? me.display_name
              : partner?.display_name || 'Partner'
          }
          senderAvatar={
            activeGiftLetter.sender_id === me.user_id
              ? me.avatar_emoji
              : partner?.avatar_emoji || '🍓'
          }
          startUnwrapped={giftStartUnwrapped}
          onMarkOpened={handleMarkLetterOpened}
          onClose={() => setActiveGiftLetter(null)}
        />
      )}

      {customizeOpen && (
        <WidgetCustomizerSheet
          open={customizeOpen}
          onClose={() => setCustomizeOpen(false)}
          prefs={widgetPrefs}
          layoutMode={layoutMode}
          demoMode={demoMode}
          initialTab={customizeInitialTab}
          onChangePrefs={handleChangeWidgetPrefs}
        />
      )}

      {settingsOpen && (
        <SettingsSheet
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          room={room}
          me={me}
          demoMode={demoMode}
          pushEnabled={pushEnabled}
          nativeNotifEnabled={nativeNotifEnabled}
          pushBusy={pushBusy}
          pushCapability={pushCapability}
          pushStatus={pushStatus}
          notificationPrefs={notificationPrefs}
          densityPreference={widgetPrefs.density}
          onChangeDensity={handleChangeDensity}
          onOpenCustomize={handleOpenCustomize}
          onTogglePush={handleTogglePush}
          onSendTestPush={handleSendTestPush}
          onOpenChromePushSetup={handleOpenChromePushSetup}
          onOpenAndroidNotifSettings={async () => {
            await openAndroidNotificationSettings();
          }}
          onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
          onUpdateProfile={handleUpdateProfile}
          installedAppVersion={installedAppVersion}
          onCheckForUpdates={handleCheckForUpdates}
          onChangePassword={handleChangePassword}
          onLeaveRoom={handleLeaveRoom}
          onSignOut={handleSignOut}
        />
      )}
    </main>
  );
}