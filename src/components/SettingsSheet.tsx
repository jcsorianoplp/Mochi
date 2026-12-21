'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  LogOut,
  RefreshCw,
  Send,
  Share,
  Smartphone,
  UserMinus,
} from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import { validateNewPassword } from '@/lib/auth-redirect';
import type { PushCapabilityState } from '@/lib/notifications';
import type {
  DensityPreference,
  NotificationPrefs,
  Room,
  RoomMember,
} from '@/types/mochi';

export interface PushStatusInfo {
  vapidConfigured: boolean;
  myDeviceCount: number;
  partnerDeviceCount: number;
  partnerName: string | null;
}

export interface TestPushOutcome {
  ok: boolean;
  sent: number;
  message: string;
}

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  room: Room;
  me: RoomMember;
  demoMode?: boolean;
  pushEnabled: boolean;
  nativeNotifEnabled?: boolean;
  pushBusy: boolean;
  pushCapability: PushCapabilityState;
  pushStatus: PushStatusInfo | null;
  notificationPrefs: NotificationPrefs;
  densityPreference: DensityPreference;
  onChangeDensity: (density: DensityPreference) => void;
  onOpenCustomize: () => void;
  onTogglePush: () => Promise<void>;
  onSendTestPush: () => Promise<TestPushOutcome>;
  onOpenChromePushSetup?: () => Promise<void>;
  onOpenAndroidNotifSettings?: () => Promise<void>;
  onUpdateNotificationPrefs: (next: NotificationPrefs) => Promise<void>;
  onUpdateProfile: (displayName: string, avatarEmoji: string) => Promise<void>;
  installedAppVersion?: { versionCode: number; versionName: string } | null;
  onCheckForUpdates?: () => Promise<{ status: 'up-to-date' | 'update-found' | 'reloading' | 'error'; message: string }>;
  onChangePassword?: (newPassword: string) => Promise<{ ok: boolean; message: string }>;
  onLeaveRoom?: () => Promise<{ ok: boolean; message?: string }>;
  onSignOut: () => Promise<void>;
}

const AVATARS = ['🍡', '🍓', '🍵', '🍑', '🐻', '🐰', '☁️', '🌸'];

const NOTIFICATION_CATEGORIES: {
  key: keyof NotificationPrefs;
  label: string;
  desc: string;
}[] = [
  { key: 'nudge', label: 'Thinking-of-You Pings', desc: 'Haptic squeeze alerts' },
  { key: 'status', label: 'Status Updates', desc: 'When partner taps a status pill' },
  { key: 'doodle', label: 'Sticky Note Doodles', desc: 'Throttled alerts for new sketches' },
  { key: 'note', label: 'Shared Note', desc: 'When your partner posts a top note' },
  { key: 'task', label: 'Task Reminders & Updates', desc: 'Due-date alerts & new shared tasks' },
  { key: 'letter', label: 'Anniversary Letters & Gifts', desc: 'When your partner sends or unlocks a gift letter' },
];

const DENSITY_CHIPS: { value: DensityPreference; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'compact', label: 'Compact' },
  { value: 'comfortable', label: 'Cozy' },
  { value: 'spacious', label: 'Spacious' },
];

export function SettingsSheet({
  open,
  onClose,
  room,
  me,
  demoMode = false,
  pushEnabled,
  nativeNotifEnabled = false,
  pushBusy,
  pushCapability,
  pushStatus,
  notificationPrefs,
  densityPreference,
  onChangeDensity,
  onOpenCustomize,
  onTogglePush,
  onSendTestPush,
  onOpenChromePushSetup,
  onOpenAndroidNotifSettings,
  onUpdateNotificationPrefs,
  onUpdateProfile,
  installedAppVersion = null,
  onCheckForUpdates,
  onChangePassword,
  onLeaveRoom,
  onSignOut,
}: SettingsSheetProps) {
  const [name, setName] = useState(me.display_name);
  const [avatar, setAvatar] = useState(me.avatar_emoji);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [testOutcome, setTestOutcome] = useState<TestPushOutcome | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leavingRoom, setLeavingRoom] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  useEffect(() => {
    setName(me.display_name);
    setAvatar(me.avatar_emoji);
  }, [me.avatar_emoji, me.display_name]);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(room.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onUpdateProfile(name.trim(), avatar);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleTestPush() {
    setTestingPush(true);
    setTestOutcome(null);
    try {
      const result = await onSendTestPush();
      setTestOutcome(result);
    } finally {
      setTestingPush(false);
    }
  }

  async function handleCheckUpdates() {
    if (!onCheckForUpdates) return;
    setCheckingUpdate(true);
    setUpdateCheckMsg(null);
    try {
      const result = await onCheckForUpdates();
      setUpdateCheckMsg(result.message);
      if (result.status === 'update-found') {
        onClose();
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  function handleToggleCategory(key: keyof NotificationPrefs) {
    void onUpdateNotificationPrefs({
      ...notificationPrefs,
      [key]: !notificationPrefs[key],
    });
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!onChangePassword) return;
    setPasswordFeedback(null);
    const validationErr = validateNewPassword(newPassword, confirmPassword);
    if (validationErr) {
      setPasswordFeedback({ ok: false, message: validationErr });
      return;
    }
    setSavingPassword(true);
    try {
      const result = await onChangePassword(newPassword);
      setPasswordFeedback(result);
      if (result.ok) {
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleConfirmLeave() {
    if (!onLeaveRoom) return;
    setLeavingRoom(true);
    setLeaveError(null);
    try {
      const result = await onLeaveRoom();
      if (!result.ok) {
        setLeaveError(result.message || 'Could not leave this space right now.');
      }
    } finally {
      setLeavingRoom(false);
    }
  }

  return (
    <AdaptiveSheet open={open} onClose={onClose} title="Mochi Settings">
      <div className="p-4 space-y-4">
        {/* Invite code */}
        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#7C726A]">
              Private Space Invite Code
            </p>
            <p className="text-base font-mono font-bold tracking-widest text-[#2D2926]">
              {room.invite_code}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold flex items-center gap-1.5"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#4D8B6F]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Real Phone Push Notifications */}
        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#2D2926]">
                Real Phone Notifications
              </p>
              <p className="text-[11px] text-[#7C726A] leading-snug mt-0.5">
                {demoMode
                  ? 'Sign in to receive lock-screen Web Push alerts on Android & iPhone.'
                  : 'Sends lock-screen alerts with vibration on Android & Home-Screen push alerts on iPhone.'}
              </p>
            </div>
            <button
              type="button"
              disabled={
                demoMode ||
                pushBusy ||
                (pushCapability === 'native-android'
                  ? false
                  : !pushEnabled && pushCapability !== 'ready')
              }
              onClick={onTogglePush}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition disabled:opacity-50 ${
                pushEnabled || (pushCapability === 'native-android' && nativeNotifEnabled)
                  ? 'bg-[#F0FAF5] text-[#2F6F54] border border-[#A7D7C5]'
                  : 'bg-[#2D2926] text-white'
              }`}
            >
              {pushEnabled || (pushCapability === 'native-android' && nativeNotifEnabled) ? (
                <Bell className="w-3.5 h-3.5" />
              ) : (
                <BellOff className="w-3.5 h-3.5" />
              )}
              {pushBusy
                ? '...'
                : pushEnabled || (pushCapability === 'native-android' && nativeNotifEnabled)
                ? 'Enabled'
                : 'Enable'}
            </button>
          </div>

          {/* Native Android APK: 24/7 Chrome lock-screen push pairing */}
          {!demoMode &&
            (pushCapability === 'native-android' ||
              pushCapability === 'native-android-legacy') && (
              <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 space-y-2 text-[11px] text-[#2D2926]">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">24/7 Lock-Screen Push (Closed App)</p>
                  {(pushStatus?.myDeviceCount ?? 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F0FAF5] border border-[#A7D7C5] text-[#2F6F54] text-[10px] font-bold">
                      Active ✓
                    </span>
                  )}
                </div>
                <p className="text-[#7C726A] leading-snug">
                  {pushCapability === 'native-android-legacy'
                    ? 'This APK uses Android WebView, which does not include browser Web Push. Link Chrome once below for instant lock-screen alerts—even when Mochi is completely closed! Updating to the newest signed APK also adds native APK notifications.'
                    : (pushStatus?.myDeviceCount ?? 0) > 0
                    ? 'Chrome push is linked to your account so pings, notes, tasks, and gifts wake your lock screen even when Mochi is closed.'
                    : 'Link Chrome once for instant lock-screen alerts even when Mochi is completely closed (no Firebase needed).'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {onOpenChromePushSetup && (
                    <button
                      type="button"
                      onClick={() => void onOpenChromePushSetup()}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-[11px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#F4A5AE]" />
                      {(pushStatus?.myDeviceCount ?? 0) > 0
                        ? 'Manage Push in Chrome'
                        : 'Link 24/7 Push (Opens Chrome)'}
                    </button>
                  )}
                  {pushCapability === 'native-android' && onOpenAndroidNotifSettings && (
                    <button
                      type="button"
                      onClick={() => void onOpenAndroidNotifSettings()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#2D2926]"
                    >
                      App Settings
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Fallback explanation for unsupported webviews / browsers */}
          {!demoMode && pushCapability === 'unsupported' && (
            <div className="rounded-xl bg-[#FFF8D6] border border-[#F2DC96] p-2.5 text-[11px] text-[#6E5312] leading-snug flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Web Push isn&apos;t available in this browser view. Open Mochi in{' '}
                <strong>Chrome on Android</strong> (or Safari → <strong>Add to Home Screen</strong> on iPhone) to turn on real lock-screen alerts.
              </span>
            </div>
          )}

          {/* Platform-specific guidance */}
          {!demoMode && pushCapability === 'ios-needs-homescreen' && (
            <div className="rounded-xl bg-[#FFF8D6] border border-[#F2DC96] p-2.5 text-[11px] text-[#6E5312] leading-snug flex items-start gap-2">
              <Share className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>iPhone / iPad requirement:</strong> Tap Safari&apos;s{' '}
                <strong>Share</strong> button → <strong>Add to Home Screen</strong>, then open Mochi from its Home Screen icon to enable real push alerts.
              </span>
            </div>
          )}

          {!demoMode && pushCapability === 'denied' && (
            <div className="rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] p-2.5 text-[11px] text-[#B84A5B] leading-snug flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Notifications are blocked in your browser/OS settings. Allow notifications for Mochi in iPhone Settings or Android Chrome Site Settings, then reload.
              </span>
            </div>
          )}

          {!demoMode && pushCapability === 'missing-vapid' && (
            <div className="rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] p-2.5 text-[11px] text-[#B84A5B] leading-snug">
              Push keys are not present in this client build yet. Redeploy after setting VAPID keys.
            </div>
          )}

          {/* Device connection readout */}
          {!demoMode && pushStatus && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
                <span className="block text-[10px] font-bold uppercase text-[#7C726A]">
                  Your Devices
                </span>
                <span
                  className={`font-semibold ${
                    pushStatus.myDeviceCount > 0
                      ? 'text-[#2F6F54]'
                      : 'text-[#7C726A]'
                  }`}
                >
                  {pushStatus.myDeviceCount > 0
                    ? `Connected (${pushStatus.myDeviceCount})`
                    : 'Not subscribed'}
                </span>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
                <span className="block text-[10px] font-bold uppercase text-[#7C726A]">
                  {pushStatus.partnerName || 'Partner'}&apos;s Phone
                </span>
                <span
                  className={`font-semibold ${
                    pushStatus.partnerDeviceCount > 0
                      ? 'text-[#2F6F54]'
                      : 'text-[#8B6415]'
                  }`}
                >
                  {pushStatus.partnerDeviceCount > 0
                    ? `Ready (${pushStatus.partnerDeviceCount})`
                    : 'Not enabled yet'}
                </span>
              </div>
            </div>
          )}

          {/* Real test push with honest delivery readout */}
          {(pushEnabled ||
            nativeNotifEnabled ||
            (pushStatus?.myDeviceCount ?? 0) > 0) &&
            !demoMode && (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={testingPush}
                onClick={handleTestPush}
                className="w-full min-h-[40px] py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center justify-center gap-1.5 active:scale-[0.99] transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5 text-[#E46E7D]" />
                {testingPush
                  ? 'Sending to your phone...'
                  : 'Send Test Notification to This Phone'}
              </button>
              {testOutcome && (
                <p
                  className={`text-[11px] rounded-xl px-2.5 py-1.5 ${
                    testOutcome.ok && testOutcome.sent > 0
                      ? 'bg-[#F0FAF5] text-[#2F6F54] border border-[#CBEAD9]'
                      : 'bg-[#FFF0F2] text-[#B84A5B] border border-[#F8CFD5]'
                  }`}
                >
                  {testOutcome.message}
                </p>
              )}
            </div>
          )}

          {/* Per-category notification toggles */}
          <div className="pt-2 border-t border-[#EAE2D6]/80 space-y-1.5">
            <p className="text-[11px] font-bold text-[#7C726A] uppercase tracking-wide">
              Alert Categories
            </p>
            {NOTIFICATION_CATEGORIES.map((cat) => (
              <label
                key={cat.key}
                className="flex items-center justify-between gap-2 py-1 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#2D2926]">{cat.label}</p>
                  <p className="text-[10px] text-[#7C726A]">{cat.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={notificationPrefs[cat.key]}
                  onChange={() => handleToggleCategory(cat.key)}
                  className="w-4 h-4 accent-[#2D2926] shrink-0"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Quick Screen Density & Widgets Shortcut */}
        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#E46E7D]" />
                Screen Fit &amp; Widgets
              </p>
              <p className="text-[11px] text-[#7C726A]">
                Pick spacing density or customize your widgets &amp; phone card.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {DENSITY_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => onChangeDensity(chip.value)}
                className={`min-h-[38px] rounded-xl border text-xs font-semibold transition ${
                  densityPreference === chip.value
                    ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                    : 'bg-[#FAF7F2] text-[#2D2926] border-[#EAE2D6]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCustomize();
            }}
            className="w-full min-h-[40px] py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center justify-center gap-1.5"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#E46E7D]" />
            Open Widget &amp; Phone Card Customizer
          </button>
        </div>

        {/* App Updates */}
        {!demoMode && onCheckForUpdates && (
          <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 text-[#E46E7D]" />
                  App Updates
                </p>
                <p className="text-[11px] text-[#7C726A]">
                  {installedAppVersion
                    ? `Android APK v${installedAppVersion.versionName} (build ${installedAppVersion.versionCode})`
                    : 'Web / PWA updates automatically on refresh.'}
                </p>
              </div>
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={handleCheckUpdates}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {checkingUpdate ? 'Checking...' : 'Check'}
              </button>
            </div>
            {updateCheckMsg && (
              <p className="text-[11px] text-[#7C726A] bg-[#FAF7F2] border border-[#EAE2D6] rounded-xl px-2.5 py-1.5">
                {updateCheckMsg}
              </p>
            )}
          </div>
        )}

        {/* Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-3"
        >
          <p className="text-xs font-bold text-[#2D2926]">Your Mochi Profile</p>
          <input
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
          />
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {AVATARS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setAvatar(em)}
                className={`h-10 rounded-xl text-lg flex items-center justify-center border ${
                  avatar === em
                    ? 'bg-[#FFF0F2] border-[#E46E7D]'
                    : 'bg-[#FAF7F2] border-[#EAE2D6]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="w-full min-h-[42px] py-2 rounded-xl bg-[#2D2926] text-white text-xs font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {!demoMode && onChangePassword && (
          <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#E46E7D]" />
                  Change Password
                </p>
                <p className="text-[11px] text-[#7C726A]">
                  Update your login password right here—no email code needed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPasswordOpen((prev) => !prev);
                  setPasswordFeedback(null);
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] shrink-0"
              >
                {passwordOpen ? 'Hide' : 'Update'}
              </button>
            </div>

            {passwordOpen && (
              <form onSubmit={handleSavePassword} className="space-y-2 pt-1">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (6+ characters)"
                  className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                />
                {passwordFeedback && (
                  <p
                    className={`text-[11px] rounded-xl px-2.5 py-1.5 ${
                      passwordFeedback.ok
                        ? 'bg-[#F0FAF5] text-[#2F6F54] border border-[#CBEAD9]'
                        : 'bg-[#FFF0F2] text-[#B84A5B] border border-[#F8CFD5]'
                    }`}
                  >
                    {passwordFeedback.message}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="w-full min-h-[40px] py-2 rounded-xl bg-[#2D2926] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingPassword ? 'Saving...' : 'Save New Password'}
                </button>
              </form>
            )}
          </div>
        )}

        {!demoMode && onLeaveRoom && (
          <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1.5">
                  <UserMinus className="w-3.5 h-3.5 text-[#C74B5B]" />
                  Leave This Space
                </p>
                <p className="text-[11px] text-[#7C726A]">
                  Unpair from this room to create or join a new Mochi space. You&apos;ll stay signed in.
                </p>
              </div>
              {!confirmLeaveOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmLeaveOpen(true);
                    setLeaveError(null);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] text-xs font-semibold text-[#C74B5B] shrink-0"
                >
                  Leave
                </button>
              )}
            </div>

            {confirmLeaveOpen && (
              <div className="rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] p-3 space-y-2.5">
                <p className="text-[11px] text-[#8F2D3B] leading-snug">
                  You&apos;ll leave <strong>{room.name}</strong> and go straight to the Create / Join screen. If you&apos;re the last member in this space, its notes, doodles, and tasks will be cleared.
                </p>
                {leaveError && (
                  <p className="text-[11px] font-semibold text-[#C74B5B]">{leaveError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={leavingRoom}
                    onClick={() => {
                      setConfirmLeaveOpen(false);
                      setLeaveError(null);
                    }}
                    className="flex-1 min-h-[38px] rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={leavingRoom}
                    onClick={handleConfirmLeave}
                    className="flex-1 min-h-[38px] rounded-xl bg-[#C74B5B] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {leavingRoom ? 'Leaving...' : 'Yes, Leave Space'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[44px] py-2.5 rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] text-xs font-semibold text-[#C74B5B] flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          {demoMode ? 'Exit Demo Mode' : 'Sign Out'}
        </button>
      </div>
    </AdaptiveSheet>
  );
}