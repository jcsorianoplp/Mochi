'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { createDemoBundle, DEMO_PARTNER_ID } from '@/lib/demo-data';
import { getLocalDateString } from '@/lib/prompts';
import { PresenceHeader } from '@/components/PresenceHeader';
import { LiveCanvas } from '@/components/LiveCanvas';
import { StatusPills } from '@/components/StatusPills';
import { DailyPromptCard } from '@/components/DailyPromptCard';
import { FridgeArchiveSheet } from '@/components/FridgeArchiveSheet';
import { SettingsSheet } from '@/components/SettingsSheet';
import { InstallGuideBanner } from '@/components/InstallGuideBanner';
import type {
  CanvasState,
  CanvasStroke,
  DailyPromptState,
  DoodleArchiveItem,
  PingEvent,
  PingKind,
  PromptJournalEntry,
  Room,
  RoomMember,
  StatusPreset,
} from '@/types/mochi';

interface MochiBoardProps {
  demoMode?: boolean;
  initialRoom?: Room;
  initialMe?: RoomMember;
  initialPartner?: RoomMember | null;
  initialPresets?: StatusPreset[];
  initialCanvas?: CanvasState;
  initialPrompt?: DailyPromptState | null;
  initialArchive?: DoodleArchiveItem[];
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function MochiBoard({
  demoMode = false,
  initialRoom,
  initialMe,
  initialPartner = null,
  initialPresets = [],
  initialCanvas,
  initialPrompt = null,
  initialArchive = [],
}: MochiBoardProps) {
  const router = useRouter();
  const demoDefaults = useMemo(() => (demoMode ? createDemoBundle() : null), [demoMode]);

  const [room] = useState<Room>(() => initialRoom || demoDefaults!.room);
  const [me, setMe] = useState<RoomMember>(() => initialMe || demoDefaults!.me);
  const [partner, setPartner] = useState<RoomMember | null>(
    () => (demoMode ? demoDefaults!.partner : initialPartner)
  );
  const [presets, setPresets] = useState<StatusPreset[]>(
    () => (demoMode ? demoDefaults!.presets : initialPresets)
  );
  const [canvasState, setCanvasState] = useState<CanvasState>(
    () => initialCanvas || demoDefaults!.canvas
  );
  const [promptState, setPromptState] = useState<DailyPromptState | null>(
    () => (demoMode ? demoDefaults!.prompt : initialPrompt)
  );
  const [archive, setArchive] = useState<DoodleArchiveItem[]>(
    () => (demoMode ? demoDefaults!.archive : initialArchive)
  );
  const [journal, setJournal] = useState<PromptJournalEntry[]>(
    () => (demoMode ? demoDefaults!.journal : [])
  );

  const [pingCooldownSec, setPingCooldownSec] = useState(0);
  const [pingAnimating, setPingAnimating] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const supabase = useMemo(() => (demoMode ? null : createClient()), [demoMode]);
  const canvasSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const channelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);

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

  // Register Service Worker & check existing push subscription
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/sw.js')
      .then(async (reg) => {
        if ('PushManager' in window) {
          const sub = await reg.pushManager.getSubscription();
          setPushEnabled(Boolean(sub));
        }
      })
      .catch(() => {});
  }, []);

  // Cooldown timer for Send Ping
  useEffect(() => {
    if (pingCooldownSec <= 0) return;
    const t = setTimeout(() => setPingCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [pingCooldownSec]);

  // Helper to hydrate signed URLs for archive items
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

  // Unified Supabase Realtime subscription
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
        { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${room.id}` },
        (payload) => {
          const row = payload.new as RoomMember | undefined;
          if (!row?.user_id) return;
          if (row.user_id === me.user_id) {
            setMe(row);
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

  async function notifyPartnerPush(kind: PingKind, detail?: string, includeSelf = false) {
    if (demoMode) return;
    try {
      await fetch('/api/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, detail, includeSelf }),
      });
    } catch {
      // Non-blocking push call.
    }
  }

  async function handleSendPing() {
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
  }

  function handleCommitCanvas(next: CanvasState) {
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
    notifyPartnerPush('doodle', 'Pinned a new doodle to your Fridge Archive 🧲');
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

    notifyPartnerPush('status', `${preset.emoji} ${preset.label}`);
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
      notifyPartnerPush(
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
    if (demoMode || typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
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
        showToast('Notifications paused');
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          showToast('Notification permission was declined');
          return;
        }
        const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!vapidPublicKey) {
          showToast('VAPID public key is not configured');
          return;
        }
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
        });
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
        showToast('Lock-screen pings enabled 🔔');
      }
    } catch {
      showToast('Could not update notification settings');
    } finally {
      setPushBusy(false);
    }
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

  return (
    <main className="h-[100dvh] w-full max-w-md mx-auto flex flex-col justify-between px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] gap-2.5 overflow-hidden relative">
      {demoMode && (
        <div className="flex items-center justify-between px-3 py-1 rounded-full bg-[#FFF8D6] border border-[#F2DC96] text-[11px] font-semibold text-[#6E5312] shrink-0">
          <span>Demo Mode · Interactive Preview</span>
          <Link href="/login" className="underline">
            Sign In / Pair
          </Link>
        </div>
      )}

      <InstallGuideBanner />

      <PresenceHeader
        me={me}
        partner={partner}
        inviteCode={room.invite_code}
        pingCooldownSec={pingCooldownSec}
        pingAnimating={pingAnimating}
        onSendPing={handleSendPing}
        onOpenArchive={handleOpenArchive}
        onOpenSettings={() => setSettingsOpen(true)}
        archiveCount={archive.length}
      />

      <LiveCanvas
        canvasState={canvasState}
        me={me}
        partner={partner}
        demoMode={demoMode}
        onCommitState={handleCommitCanvas}
        onBroadcastStroke={handleBroadcastStroke}
        onUploadSticker={handleUploadSticker}
        onSaveToFridge={handleSaveToFridge}
        resolveStickerUrl={resolveStickerUrl}
      />

      <div className="flex flex-col gap-2 shrink-0">
        <StatusPills
          presets={presets}
          activeEmoji={me.status_emoji}
          activeLabel={me.status_label}
          accentColor={me.accent_color}
          onSelectPreset={handleSelectPreset}
          onAddPreset={handleAddPreset}
          onDeletePreset={handleDeletePreset}
        />

        <DailyPromptCard
          promptState={promptState}
          me={me}
          partner={partner}
          onSubmitAnswer={handleSubmitPrompt}
        />
      </div>

      {/* Floating toast */}
      {toastMessage && (
        <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold shadow-lg animate-float-heart whitespace-nowrap">
          {toastMessage}
        </div>
      )}

      <FridgeArchiveSheet
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        archive={archive}
        journal={journal}
        onDeleteArchive={handleDeleteArchive}
      />

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        room={room}
        me={me}
        demoMode={demoMode}
        pushEnabled={pushEnabled}
        pushBusy={pushBusy}
        onTogglePush={handleTogglePush}
        onSendTestPush={() => notifyPartnerPush('nudge', 'Test ping from Mochi 🍡', true)}
        onUpdateProfile={handleUpdateProfile}
        onSignOut={handleSignOut}
      />
    </main>
  );
}
