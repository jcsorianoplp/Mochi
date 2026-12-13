'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, LayoutGrid, Settings } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createDemoBundle, DEMO_PARTNER_ID } from '@/lib/demo-data';
import { getLocalDateString } from '@/lib/prompts';
import { resolveLayoutMode } from '@/lib/viewport';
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
import { refreshNativeAndroidWidgets } from '@/lib/native-android';
import { PresenceHeader } from '@/components/PresenceHeader';
import { LiveCanvas } from '@/components/LiveCanvas';
import { StatusPills } from '@/components/StatusPills';
import { DailyPromptCard } from '@/components/DailyPromptCard';
import { MiniNoteWidget } from '@/components/widgets/MiniNoteWidget';
import { InstallGuideBanner } from '@/components/InstallGuideBanner';
import { PushPermissionBanner } from '@/components/PushPermissionBanner';
import { AppUpdateBanner } from '@/components/AppUpdateBanner';
import {
  downloadAndInstallAndroidUpdate,
  fetchLatestAndroidRelease,
  getInstalledAndroidVersion,
  hasNativeAndroidUpdater,
  isUpdateAvailable,
  openAndroidInstallSettings,
  subscribeUpdateDownloadProgress,
  type InstalledAppVersion,
  type LatestAppRelease,
} from '@/lib/app-updater';
import type { PushStatusInfo, TestPushOutcome } from '@/components/SettingsSheet';
import type {
  CanvasState,
  CanvasStroke,
  DailyPromptState,
  DensityPreference,
  DoodleArchiveItem,
  NotificationPrefs,
  PingEvent,
  PingKind,
  PromptJournalEntry,
  Room,
  RoomMember,
  SharedWidgetsData,
  StatusPreset,
  UserWidgetPreferences,
  WidgetConfigItem,
} from '@/types/mochi';

const FridgeArchiveSheet = dynamic(
  () => import('@/components/FridgeArchiveSheet').then((m) => m.FridgeArchiveSheet),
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

export type ShortcutAction = 'ping' | 'draw' | 'note' | 'prompt' | 'widgets';

interface MochiBoardProps {
  demoMode?: boolean;
  initialAction?: ShortcutAction;
  initialRoom?: Room;
  initialMe?: RoomMember;
  initialPartner?: RoomMember | null;
  initialPresets?: StatusPreset[];
  initialCanvas?: CanvasState;
  initialPrompt?: DailyPromptState | null;
  initialArchive?: DoodleArchiveItem[];
}

export function MochiBoard({
  demoMode = false,
  initialAction,
  initialRoom,
  initialMe,
  initialPartner = null,
  initialPresets = [],
  initialCanvas,
  initialPrompt = null,
  initialArchive = [],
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
  const [promptState, setPromptState] = useState<DailyPromptState | null>(() =>
    demoMode ? demoDefaults!.prompt : initialPrompt
  );
  const [archive, setArchive] = useState<DoodleArchiveItem[]>(() =>
    demoMode ? demoDefaults!.archive : initialArchive
  );
  const [journal, setJournal] = useState<PromptJournalEntry[]>(() =>
    demoMode ? demoDefaults!.journal : []
  );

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
  const [customizeInitialTab, setCustomizeInitialTab] = useState<'widgets' | 'display' | 'homescreen'>(initialAction === 'widgets' ? 'homescreen' : 'widgets');
  const [drawModeActive, setDrawModeActive] = useState(initialAction === 'draw');

  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatusInfo | null>(null);
  const [installedAppVersion, setInstalledAppVersion] = useState<InstalledAppVersion | null>(null);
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
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(
    null
  );

  const prefsScopeKey = demoMode ? 'demo' : me.user_id;

  useEffect(() => {
    const cached = loadCachedWidgetPreferences(prefsScopeKey);
    if (!cached) return;
    const hasDbWidgets =
      !demoMode &&
      me.widget_preferences &&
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
    });
  }, [metrics.displayMode, metrics.platform, pushPermission]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('Notification' in window) {
      setPushPermission(Notification.permission);
    } else {
      setPushPermission('unsupported');
    }

    clearAppBadge();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        clearAppBadge();
        if ('Notification' in window) {
          setPushPermission(Notification.permission);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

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
    };
  }, [clearAppBadge, demoMode, refreshPushStatus]);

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

    // Web / iPhone PWA: check Service Worker for fresh deployment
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

  const refreshPromptState = useCallback(async () => {
    if (!supabase || demoMode) return;
    const todayDate = getLocalDateString(room.timezone || 'Asia/Manila');
    const { data } = await supabase.rpc('get_daily_prompt_state', { p_date: todayDate });
    if (data) setPromptState(data as DailyPromptState);
  }, [demoMode, room.timezone, supabase]);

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
        { event: 'INSERT', schema: 'public', table: 'pings', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const ping = payload.new as PingEvent | undefined;
          if (!ping || ping.sender_id === me.user_id) return;
          if (ping.kind === 'nudge') {
            triggerHaptic([80, 50, 80, 50, 180]);
            setPingAnimating(true);
            setTimeout(() => setPingAnimating(false), 900);
            showToast(`${partner?.display_name || 'Partner'} is thinking of you 💗`);
          } else if (ping.kind === 'status' && ping.message) {
            showToast(`${partner?.display_name || 'Partner'}: ${ping.message}`);
          } else if (ping.kind === 'doodle') {
            showToast(`${partner?.display_name || 'Partner'} updated the sticky note 🎨`);
          } else if (ping.kind === 'note') {
            showToast(`${partner?.display_name || 'Partner'} pinned a mini-note 📌`);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'prompt_responses', filter: `room_id=eq.${room.id}` },
        () => {
          refreshPromptState();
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
    me.user_id,
    partner?.display_name,
    refreshPromptState,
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
      showToast(`Sent a gentle ping to ${partner?.display_name || 'Mina'} 💗`);
      setTimeout(() => {
        showToast(`${partner?.display_name || 'Mina'} squeezed you back! 🍓`);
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
    partner?.display_name,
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

  function handleChangeWidgetPrefs(next: UserWidgetPreferences) {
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
  }

  function handleChangeDensity(density: DensityPreference) {
    handleChangeWidgetPrefs({
      ...widgetPrefs,
      density,
    });
  }

  function handleCommitCanvas(next: CanvasState, reason: 'stroke' | 'other' = 'other') {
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
  }

  function handleBroadcastStroke(stroke: CanvasStroke) {
    if (demoMode || !channelRef.current) return;
    channelRef.current.send({
      type: 'broadcast',
      event: 'stroke_commit',
      payload: { stroke },
    });
  }

  async function handleSaveMiniNote(text: string) {
    const cleaned = text.slice(0, 180);
    const nextShared: SharedWidgetsData = {
      ...sharedWidgets,
      miniNote: {
        text: cleaned,
        updated_by: me.user_id,
        updated_by_name: me.display_name,
        updated_at: new Date().toISOString(),
      },
    };
    setSharedWidgets(nextShared);

    if (demoMode) {
      showToast(cleaned ? 'Pinned Mini-Note updated 📌' : 'Pinned Mini-Note cleared');
      return;
    }
    if (!supabase) return;

    const { error } = await supabase
      .from('rooms')
      .update({ shared_widgets: nextShared })
      .eq('id', room.id);

    if (error) {
      showToast('Could not save mini-note right now');
      return;
    }

    showToast(cleaned ? 'Pinned Mini-Note synced 📌' : 'Pinned Mini-Note cleared');
    if (cleaned) {
      await Promise.all([
        supabase.from('pings').insert({
          room_id: room.id,
          sender_id: me.user_id,
          kind: 'note',
          message: cleaned.slice(0, 120),
        }),
        notifyPartnerPush('note', cleaned.slice(0, 120)),
      ]);
      void refreshNativeAndroidWidgets();
    }
  }

  async function handleUploadSticker(blob: Blob, stickerId: string) {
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
  }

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

  async function handleSaveToFridge(pngBlob: Blob, dataUrl: string) {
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
  }

  async function handleDeleteArchive(item: DoodleArchiveItem) {
    setArchive((prev) => prev.filter((a) => a.id !== item.id));
    if (demoMode || !supabase) return;
    await supabase.from('doodle_archive').delete().eq('id', item.id);
    if (item.image_path) {
      await supabase.storage.from('mochi-media').remove([item.image_path]);
    }
  }

  async function handleSelectPreset(preset: StatusPreset) {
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
  }

  async function handleAddPreset(emoji: string, label: string) {
    if (demoMode) {
      const next: StatusPreset = {
        id: `demo-p-${Date.now()}`,
        room_id: room.id,
        user_id: me.user_id,
        emoji,
        label,
        sort_order: presets.length,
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
        sort_order: presets.length,
      })
      .select()
      .single();

    if (data) {
      setPresets((prev) => [...prev, data as StatusPreset]);
    }
  }

  async function handleDeletePreset(id: string) {
    setPresets((prev) => prev.filter((p) => p.id !== id));
    if (demoMode || !supabase) return;
    await supabase.from('status_presets').delete().eq('id', id);
  }

  async function handleSubmitPrompt(answer: string) {
    if (!promptState) return;
    if (demoMode) {
      const updated: DailyPromptState = {
        ...promptState,
        my_answer: answer,
        my_answered_at: new Date().toISOString(),
        partner_answered: true,
        partner_answer: 'Matcha soft serve + cozy walk together 🍵',
        partner_answered_at: new Date().toISOString(),
        revealed: true,
      };
      setPromptState(updated);
      setJournal((prev) => [
        {
          prompt_date: updated.prompt_date,
          question: updated.question,
          category: updated.category,
          responses: [
            {
              user_id: me.user_id,
              display_name: me.display_name,
              avatar_emoji: me.avatar_emoji,
              answer,
              created_at: updated.my_answered_at!,
            },
            {
              user_id: DEMO_PARTNER_ID,
              display_name: partner?.display_name || 'Mina',
              avatar_emoji: partner?.avatar_emoji || '🍓',
              answer: updated.partner_answer!,
              created_at: updated.partner_answered_at!,
            },
          ],
        },
        ...prev.filter((j) => j.prompt_date !== updated.prompt_date),
      ]);
      showToast('Both answers revealed ✨');
      return;
    }

    if (!supabase) return;
    const { data, error } = await supabase.rpc('submit_daily_prompt_answer', {
      p_date: promptState.prompt_date,
      p_prompt_id: promptState.prompt_id,
      p_answer: answer,
    });
    if (!error && data) {
      const next = data as DailyPromptState;
      setPromptState(next);
      void refreshNativeAndroidWidgets();
      void notifyPartnerPush(
        'prompt',
        next.revealed
          ? 'Both of today’s answers are unlocked! ✨'
          : 'Reply to reveal today’s answer ✨'
      );
    }
  }

  async function handleOpenArchive() {
    setArchiveOpen(true);
    if (demoMode || !supabase) return;
    const { data } = await supabase.rpc('get_revealed_prompt_history', { p_limit: 30 });
    if (Array.isArray(data)) {
      setJournal(data as PromptJournalEntry[]);
    }
  }

  async function handleTogglePush() {
    if (demoMode || typeof window === 'undefined') return;
    if (!pushEnabled && pushCapability === 'ios-needs-homescreen') {
      showToast('Add Mochi to iPhone Home Screen first to enable alerts');
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('Push notifications are not supported on this browser');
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
    const res = await notifyPartnerPush('nudge', 'Test ping from Mochi 🍡', {
      onlySelf: true,
      forceAlert: true,
    });
    await refreshPushStatus();

    if (res.sent > 0) {
      return {
        ok: true,
        sent: res.sent,
        message: `Delivered to ${res.sent} device${res.sent === 1 ? '' : 's'}! Check your notification tray 🔔`,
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

  const enabledWidgets = useMemo(
    () =>
      [...widgetPrefs.widgets]
        .filter((w) => w.enabled)
        .sort((a, b) => a.order - b.order),
    [widgetPrefs.widgets]
  );

  const hasPresenceWidget = enabledWidgets.some((w) => w.id === 'presence');

  const layoutMode = useMemo(
    () =>
      resolveLayoutMode({
        width: metrics.width,
        height: metrics.height,
        keyboardOpen: metrics.keyboardOpen,
        enabledWidgetCount: enabledWidgets.length,
        drawModeActive,
      }),
    [
      drawModeActive,
      enabledWidgets.length,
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
            onOpenCustomize={() => { setCustomizeInitialTab('widgets'); setCustomizeOpen(true); }}
            onOpenSettings={() => {
              setSettingsOpen(true);
              void refreshPushStatus();
            }}
            archiveCount={archive.length}
            size={config.size}
            surface={config.surface}
            showTimestamp={config.options?.showTimestamp !== false}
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
            onModeChange={(m) => setDrawModeActive(m === 'draw')}
            onCommitState={handleCommitCanvas}
            onBroadcastStroke={handleBroadcastStroke}
            onUploadSticker={handleUploadSticker}
            onSaveToFridge={handleSaveToFridge}
            resolveStickerUrl={resolveStickerUrl}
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
      case 'daily_prompt':
        return (
          <DailyPromptCard
            key="daily_prompt"
            promptState={promptState}
            me={me}
            partner={partner}
            onSubmitAnswer={handleSubmitPrompt}
            size={config.size}
            surface={config.surface}
            showCategoryBadge={config.options?.showCategoryBadge !== false}
            autoFocusInput={initialAction === 'prompt'}
          />
        );
    }
  };

  const isMultiColumn =
    layoutMode === 'tablet-grid' || layoutMode === 'split-landscape';

  const presenceWidget = enabledWidgets.find((w) => w.id === 'presence');
  const canvasWidget = enabledWidgets.find((w) => w.id === 'canvas');
  const sideWidgets = enabledWidgets.filter(
    (w) => w.id !== 'presence' && w.id !== 'canvas'
  );

  const containerMaxWidth =
    layoutMode === 'tablet-grid'
      ? 'max-w-4xl'
      : layoutMode === 'split-landscape'
      ? 'max-w-3xl'
      : 'max-w-md';

  const containerHeightClass =
    layoutMode === 'single-fit'
      ? 'min-h-[var(--app-vh)] h-[var(--app-vh)] overflow-y-auto'
      : 'min-h-[var(--app-vh)] overflow-y-auto';

  return (
    <main
      className={`w-full ${containerMaxWidth} ${containerHeightClass} mx-auto flex flex-col safe-area-page gap-[var(--board-gap)] relative`}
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
        errorMessage={updateError}
        onStartUpdate={handleStartAppUpdate}
        onOpenInstallSettings={async () => {
          await openAndroidInstallSettings();
        }}
        onDismiss={() => setAvailableUpdate(null)}
      />

      <InstallGuideBanner />

      <PushPermissionBanner
        demoMode={demoMode}
        pushEnabled={pushEnabled}
        pushBusy={pushBusy}
        capability={pushCapability}
        onEnablePush={handleTogglePush}
      />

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
              onClick={() => { setCustomizeInitialTab('widgets'); setCustomizeOpen(true); }}
              aria-label="Customize Widgets"
              className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(true);
                void refreshPushStatus();
              }}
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
          {enabledWidgets.map((w) => renderWidget(w))}
        </div>
      )}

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
          journal={journal}
          onDeleteArchive={handleDeleteArchive}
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
          pushBusy={pushBusy}
          pushCapability={pushCapability}
          pushStatus={pushStatus}
          notificationPrefs={notificationPrefs}
          densityPreference={widgetPrefs.density}
          onChangeDensity={handleChangeDensity}
          onOpenCustomize={() => { setCustomizeInitialTab('widgets'); setCustomizeOpen(true); }}
          onTogglePush={handleTogglePush}
          onSendTestPush={handleSendTestPush}
          onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
          onUpdateProfile={handleUpdateProfile}
          installedAppVersion={installedAppVersion}
          onCheckForUpdates={handleCheckForUpdates}
          onSignOut={handleSignOut}
        />
      )}
    </main>
  );
}