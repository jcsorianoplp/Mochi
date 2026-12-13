'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import {
  buildGoogleCalendarEventUrl,
  formatDueLabel,
  getDueUrgency,
  getReminderLabel,
  REMINDER_OFFSET_OPTIONS,
  sortTasksForDisplay,
  toLocalDateTimeInputValue,
} from '@/lib/tasks';
import { WIDGET_SURFACE_META } from '@/lib/widgets';
import type {
  SharedTask,
  TaskAssignee,
  WidgetSize,
  WidgetSurface,
} from '@/types/mochi';

const GCAL_TOKEN_LABEL = 'Google Calendar Feed';
const GCAL_URL_CACHE_KEY = 'mochi:gcal-feed-token:v1';

export interface TaskInputPayload {
  title: string;
  notes: string;
  due_at: string | null;
  reminder_enabled: boolean;
  reminder_offset_minutes: number;
  assigned_to: TaskAssignee;
  notifyPartner: boolean;
}

interface TaskTrackerWidgetProps {
  tasks: SharedTask[];
  roomName: string;
  meName: string;
  partnerName: string | null;
  demoMode?: boolean;
  size: WidgetSize;
  surface: WidgetSurface;
  showCompletedCount?: boolean;
  autoOpenAdd?: boolean;
  onCreateTask: (payload: TaskInputPayload) => Promise<void>;
  onUpdateTask: (id: string, payload: TaskInputPayload) => Promise<void>;
  onToggleTask: (task: SharedTask) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

function getQuickDueIso(preset: '1h' | 'tonight' | 'tomorrow'): string {
  const d = new Date();
  if (preset === '1h') {
    d.setMinutes(d.getMinutes() + 60, 0, 0);
  } else if (preset === 'tonight') {
    d.setHours(20, 0, 0, 0);
    if (d.getTime() <= Date.now()) {
      d.setDate(d.getDate() + 1);
    }
  } else {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
  }
  return toLocalDateTimeInputValue(d.toISOString());
}

export const TaskTrackerWidget = memo(function TaskTrackerWidget({
  tasks,
  roomName,
  meName,
  partnerName,
  demoMode = false,
  size,
  surface,
  showCompletedCount = true,
  autoOpenAdd = false,
  onCreateTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}: TaskTrackerWidgetProps) {
  const [tab, setTab] = useState<'open' | 'done' | 'calendar'>('open');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<SharedTask | null>(null);

  // Task editor form state
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueLocal, setDueLocal] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderOffset, setReminderOffset] = useState<number>(30);
  const [assignedTo, setAssignedTo] = useState<TaskAssignee>('both');
  const [notifyPartner, setNotifyPartner] = useState(true);
  const [saving, setSaving] = useState(false);

  // Google Calendar feed state
  const [calTokenLoaded, setCalTokenLoaded] = useState(false);
  const [hasCalToken, setHasCalToken] = useState(false);
  const [calToken, setCalToken] = useState<string | null>(null);
  const [calBusy, setCalBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
      if (!demoMode) {
        try {
          const cached = window.localStorage.getItem(GCAL_URL_CACHE_KEY);
          if (cached) setCalToken(cached);
        } catch {
          // ignore storage restrictions
        }
      }
    }
  }, [demoMode]);

  useEffect(() => {
    if (autoOpenAdd) {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAdd]);

  useEffect(() => {
    if (tab !== 'calendar' || demoMode || calTokenLoaded) return;
    let active = true;
    fetch(`/api/widget/token?label=${encodeURIComponent(GCAL_TOKEN_LABEL)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setHasCalToken(Boolean(data.hasToken));
        setCalTokenLoaded(true);
        if (!data.hasToken) {
          setCalToken(null);
          try {
            window.localStorage.removeItem(GCAL_URL_CACHE_KEY);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [calTokenLoaded, demoMode, tab]);

  const sortedTasks = useMemo(() => sortTasksForDisplay(tasks), [tasks]);
  const openTasks = useMemo(
    () => sortedTasks.filter((t) => !t.completed),
    [sortedTasks]
  );
  const doneTasks = useMemo(
    () => sortedTasks.filter((t) => t.completed),
    [sortedTasks]
  );

  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;
  const paddingClass =
    size === 'compact'
      ? 'px-3 py-2.5'
      : size === 'expanded'
      ? 'px-4 py-4'
      : 'px-3.5 py-3';

  function openCreateModal() {
    setEditingTask(null);
    setTitle('');
    setNotes('');
    setDueLocal(getQuickDueIso('tonight'));
    setReminderEnabled(true);
    setReminderOffset(30);
    setAssignedTo('both');
    setNotifyPartner(true);
    setSheetOpen(true);
  }

  function openEditModal(task: SharedTask) {
    setEditingTask(task);
    setTitle(task.title);
    setNotes(task.notes || '');
    setDueLocal(toLocalDateTimeInputValue(task.due_at));
    setReminderEnabled(task.reminder_enabled);
    setReminderOffset(task.reminder_offset_minutes ?? 30);
    setAssignedTo(task.assigned_to || 'both');
    setNotifyPartner(false);
    setSheetOpen(true);
  }

  async function handleSubmitTask(e: React.FormEvent) {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;

    let dueIso: string | null = null;
    if (dueLocal) {
      const parsed = new Date(dueLocal);
      if (!Number.isNaN(parsed.getTime())) {
        dueIso = parsed.toISOString();
      }
    }

    const payload: TaskInputPayload = {
      title: cleanedTitle,
      notes: notes.trim(),
      due_at: dueIso,
      reminder_enabled: Boolean(dueIso && reminderEnabled),
      reminder_offset_minutes: reminderOffset,
      assigned_to: assignedTo,
      notifyPartner,
    };

    setSaving(true);
    try {
      if (editingTask) {
        await onUpdateTask(editingTask.id, payload);
      } else {
        await onCreateTask(payload);
      }
      setSheetOpen(false);
      setTab('open');
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateCalendarLink() {
    if (demoMode) return;
    setCalBusy(true);
    try {
      const res = await fetch('/api/widget/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: GCAL_TOKEN_LABEL, rotate: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.token) {
        setHasCalToken(true);
        setCalToken(data.token as string);
        try {
          window.localStorage.setItem(GCAL_URL_CACHE_KEY, data.token as string);
        } catch {
          // ignore
        }
      }
    } finally {
      setCalBusy(false);
    }
  }

  async function handleRevokeCalendarLink() {
    if (demoMode) return;
    setCalBusy(true);
    try {
      const res = await fetch(
        `/api/widget/token?label=${encodeURIComponent(GCAL_TOKEN_LABEL)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setHasCalToken(false);
        setCalToken(null);
        try {
          window.localStorage.removeItem(GCAL_URL_CACHE_KEY);
        } catch {
          // ignore
        }
      }
    } finally {
      setCalBusy(false);
    }
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard may be restricted
    }
  }

  const baseOrigin = origin || 'https://mochi-six-kohl.vercel.app';
  const icsHttpsUrl = calToken
    ? `${baseOrigin}/api/calendar/ics?token=${calToken}`
    : null;
  const webcalUrl = icsHttpsUrl
    ? icsHttpsUrl.replace(/^https?:\/\//i, 'webcal://')
    : null;
  const googleSubscribeUrl = webcalUrl
    ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`
    : null;

  function getAssigneeLabel(a: TaskAssignee): string {
    if (a === 'both') return 'Both';
    if (a === 'partner') return partnerName || 'Partner';
    return meName || 'You';
  }
  return (
    <>
      <section
        style={{
          backgroundColor: surfaceMeta.bg,
          borderColor: surfaceMeta.border,
        }}
        className={`widget-contain border rounded-[var(--card-radius)] shadow-2xs shrink-0 transition-colors ${paddingClass}`}
      >
        {/* Header row */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <CalendarCheck2 className="w-4 h-4 text-[#E46E7D] shrink-0" />
            <span className="text-xs font-bold text-[#2D2926] truncate">
              Task Tracker
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#F3ECE2] text-[10px] font-bold text-[#7C726A] shrink-0">
              {openTasks.length} open
              {showCompletedCount && doneTasks.length > 0
                ? ` · ${doneTasks.length} done`
                : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            aria-label="Add shared task"
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-transform shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#F4A5AE]" />
            <span>Add</span>
          </button>
        </div>

        {/* 3-Tab Switcher: Tasks | Done | Google Cal */}
        <div className="grid grid-cols-3 gap-1 bg-[#F3ECE2]/90 p-1 rounded-2xl mb-2.5">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`min-h-[32px] px-2 py-1 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition-all duration-200 ${
              tab === 'open'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A] hover:text-[#2D2926]'
            }`}
          >
            <span>Tasks</span>
            <span className="text-[10px] opacity-75">({openTasks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('done')}
            className={`min-h-[32px] px-2 py-1 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition-all duration-200 ${
              tab === 'done'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A] hover:text-[#2D2926]'
            }`}
          >
            <span>Done</span>
            <span className="text-[10px] opacity-75">({doneTasks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('calendar')}
            className={`min-h-[32px] px-2 py-1 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition-all duration-200 ${
              tab === 'calendar'
                ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                : 'text-[#7C726A] hover:text-[#2D2926]'
            }`}
          >
            <Calendar className="w-3 h-3 text-[#4D8B6F] shrink-0" />
            <span className="truncate">Google Cal</span>
          </button>
        </div>

        {/* Tab Panel: Open Tasks */}
        {tab === 'open' && (
          <div key="open" className="animate-panel-reveal space-y-2">
            {openTasks.length === 0 ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="w-full rounded-2xl border border-dashed border-[#DFD5C6] bg-[#FAF7F2]/75 px-3.5 py-4 text-center hover:border-[#F4A5AE] transition"
              >
                <p className="text-xs font-bold text-[#2D2926]">
                  No upcoming tasks yet ✨
                </p>
                <p className="text-[11px] text-[#7C726A] mt-0.5">
                  Tap to add a shared task with due dates, phone reminders &amp; Google Calendar sync.
                </p>
              </button>
            ) : (
              openTasks.map((task) => {
                const urgency = getDueUrgency(task.due_at, task.completed);
                const dueChipClass =
                  urgency === 'overdue'
                    ? 'bg-[#FFF0F2] border-[#F8CFD5] text-[#C74B5B]'
                    : urgency === 'today'
                    ? 'bg-[#FFF8D6] border-[#F2DC96] text-[#8B6415]'
                    : 'bg-[#FAF7F2] border-[#EAE2D6] text-[#7C726A]';

                return (
                  <div
                    key={task.id}
                    className="rounded-2xl bg-[#FAF7F2]/80 border border-[#EAE2D6] px-2.5 py-2 flex items-start gap-2 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void onToggleTask(task)}
                      aria-label={`Mark "${task.title}" complete`}
                      className="mt-0.5 w-7 h-7 rounded-full flex items-center justify-center text-[#7C726A] hover:text-[#4D8B6F] active:scale-90 transition-transform shrink-0"
                    >
                      <Circle className="w-5 h-5" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#2D2926] leading-snug break-words">
                        {task.title}
                      </p>
                      {task.notes && (
                        <p className="text-[11px] text-[#7C726A] leading-snug truncate mt-0.5">
                          {task.notes}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        {task.due_at && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${dueChipClass}`}
                          >
                            {urgency === 'overdue' ? 'Overdue · ' : ''}
                            {formatDueLabel(task.due_at)}
                          </span>
                        )}
                        {task.reminder_enabled && task.due_at && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F0FAF5] border border-[#CBEAD9] text-[10px] font-semibold text-[#2F6F54] inline-flex items-center gap-1">
                            <Bell className="w-2.5 h-2.5" />
                            {task.reminder_sent_at
                              ? 'Alert sent'
                              : getReminderLabel(task.reminder_offset_minutes)}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-[#FFFDF9] border border-[#EAE2D6] text-[10px] font-medium text-[#7C726A]">
                          {getAssigneeLabel(task.assigned_to)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <a
                        href={buildGoogleCalendarEventUrl(task, roomName)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Add to Google Calendar"
                        aria-label={`Add "${task.title}" to Google Calendar`}
                        className="w-8 h-8 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[#4D8B6F] hover:border-[#A7D7C5] flex items-center justify-center active:scale-95 transition"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        aria-label={`Edit "${task.title}"`}
                        className="w-8 h-8 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[#7C726A] hover:text-[#2D2926] flex items-center justify-center active:scale-95 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab Panel: Completed Tasks */}
        {tab === 'done' && (
          <div key="done" className="animate-panel-reveal space-y-2">
            {doneTasks.length === 0 ? (
              <div className="rounded-2xl bg-[#FAF7F2]/75 border border-[#EAE2D6] px-3.5 py-4 text-center">
                <p className="text-xs text-[#7C726A]">
                  Completed tasks will appear here once checked off.
                </p>
              </div>
            ) : (
              doneTasks.map((task) => (
                <div
                  key={task.id}
                  className="rounded-2xl bg-[#FAF7F2]/60 border border-[#EAE2D6]/80 px-2.5 py-2 flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => void onToggleTask(task)}
                    aria-label={`Reopen "${task.title}"`}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[#4D8B6F] active:scale-90 transition-transform shrink-0"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#7C726A] line-through truncate">
                      {task.title}
                    </p>
                    {task.due_at && (
                      <p className="text-[10px] text-[#7C726A]/80">
                        {formatDueLabel(task.due_at)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(task.id)}
                    aria-label={`Delete "${task.title}"`}
                    className="w-8 h-8 rounded-xl text-[#7C726A] hover:text-[#C74B5B] flex items-center justify-center active:scale-95 transition shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab Panel: Google Calendar Sync */}
        {tab === 'calendar' && (
          <div key="calendar" className="animate-panel-reveal space-y-2.5">
            <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#2D2926]">
                    Live Google Calendar Sync
                  </p>
                  <p className="text-[11px] text-[#7C726A] leading-snug mt-0.5">
                    Subscribe once so your shared Mochi tasks &amp; reminders show up right inside Google Calendar (and Apple Calendar).
                  </p>
                </div>
                <Calendar className="w-4 h-4 text-[#4D8B6F] shrink-0 mt-0.5" />
              </div>

              {demoMode ? (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] text-[#8B6415] bg-[#FFF8D6] border border-[#F2DC96] rounded-xl px-2.5 py-2">
                    Sign in to generate your private live Google Calendar feed URL. You can preview the calendar file right now:
                  </p>
                  <a
                    href="/api/calendar/ics?demo=1"
                    className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#A7D7C5]" />
                    Download Demo .ics Calendar
                  </a>
                </div>
              ) : (
                <div className="space-y-2 pt-0.5">
                  {googleSubscribeUrl && icsHttpsUrl ? (
                    <>
                      <a
                        href={googleSubscribeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#A7D7C5]" />
                        Connect to Google Calendar
                      </a>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyValue('ics', icsHttpsUrl)}
                          className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#2D2926] flex items-center justify-center gap-1.5"
                        >
                          {copiedKey === 'ics' ? (
                            <Check className="w-3.5 h-3.5 text-[#4D8B6F]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedKey === 'ics' ? 'Copied Feed URL!' : 'Copy Calendar URL'}
                        </button>
                        <button
                          type="button"
                          disabled={calBusy}
                          onClick={handleGenerateCalendarLink}
                          title="Rotate Calendar Link"
                          aria-label="Rotate Calendar Link"
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#7C726A] flex items-center justify-center gap-1"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${calBusy ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          disabled={calBusy}
                          onClick={handleRevokeCalendarLink}
                          title="Disconnect Calendar Feed"
                          aria-label="Disconnect Calendar Feed"
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] text-[11px] font-semibold text-[#C74B5B] flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[10px] text-[#7C726A] leading-snug">
                        On mobile Google Calendar app? Open <strong>calendar.google.com</strong> in Chrome/Safari → <strong>Other calendars (+) → From URL</strong> and paste the copied link.
                      </p>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={calBusy}
                        onClick={handleGenerateCalendarLink}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${calBusy ? 'animate-spin' : ''}`} />
                        {hasCalToken
                          ? 'Refresh Google Calendar Link'
                          : 'Generate Google Calendar Link'}
                      </button>
                      <p className="text-[10px] text-[#7C726A] leading-snug">
                        Uses a private calendar-only link (never affects your Home-Screen widget). You can also tap the green calendar icon on any task to add it instantly.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Add / Edit Task Sheet */}
      <AdaptiveSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingTask ? 'Edit Shared Task' : 'New Shared Task'}
      >
        <form onSubmit={handleSubmitTask} className="p-4 space-y-3.5">
          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
              Task Name
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Pay rent, Date night reservation, Buy milk..."
              autoFocus
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
              Details / Notes (optional)
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Address, grocery list, or quick note..."
              className="w-full px-3.5 py-2 text-sm rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE] resize-none"
            />
          </div>

          {/* Due date & time + Quick pickers */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
                Due Date &amp; Time
              </label>
              {dueLocal && (
                <button
                  type="button"
                  onClick={() => setDueLocal('')}
                  className="text-[11px] font-semibold text-[#C74B5B]"
                >
                  Clear date
                </button>
              )}
            </div>
            <input
              type="datetime-local"
              value={dueLocal}
              onChange={(e) => setDueLocal(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setDueLocal(getQuickDueIso('1h'))}
                className="px-2.5 py-1 rounded-full bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#2D2926]"
              >
                In 1 hr
              </button>
              <button
                type="button"
                onClick={() => setDueLocal(getQuickDueIso('tonight'))}
                className="px-2.5 py-1 rounded-full bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#2D2926]"
              >
                Tonight 8 PM
              </button>
              <button
                type="button"
                onClick={() => setDueLocal(getQuickDueIso('tomorrow'))}
                className="px-2.5 py-1 rounded-full bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold text-[#2D2926]"
              >
                Tomorrow 9 AM
              </button>
            </div>
          </div>

          {/* Phone Reminder section */}
          <div className="rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {reminderEnabled && dueLocal ? (
                  <Bell className="w-4 h-4 text-[#4D8B6F] shrink-0" />
                ) : (
                  <BellOff className="w-4 h-4 text-[#7C726A] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#2D2926]">
                    Phone Reminder Alert
                  </p>
                  <p className="text-[10px] text-[#7C726A]">
                    {dueLocal
                      ? 'Sends a push notification to your phones when due'
                      : 'Pick a due date above to schedule a reminder'}
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!dueLocal}
                checked={Boolean(dueLocal && reminderEnabled)}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#2D2926] shrink-0"
              />
            </div>

            {dueLocal && reminderEnabled && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#EAE2D6]/70">
                <span className="text-[11px] font-semibold text-[#7C726A]">
                  Remind us
                </span>
                <select
                  value={reminderOffset}
                  onChange={(e) => setReminderOffset(Number(e.target.value))}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] focus:outline-none focus:border-[#F4A5AE]"
                >
                  {REMINDER_OFFSET_OPTIONS.map((opt) => (
                    <option key={opt.minutes} value={opt.minutes}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Who is this for */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
              For Who
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['both', 'Both of us'],
                  ['creator', meName || 'You'],
                  ['partner', partnerName || 'Partner'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAssignedTo(val)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold truncate transition ${
                    assignedTo === val
                      ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                      : 'bg-[#FFFDF9] text-[#2D2926] border-[#EAE2D6]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {!demoMode && (
            <label className="flex items-center justify-between gap-2 px-1 cursor-pointer">
              <span className="text-xs font-medium text-[#2D2926]">
                Send phone notification to {partnerName || 'partner'} now
              </span>
              <input
                type="checkbox"
                checked={notifyPartner}
                onChange={(e) => setNotifyPartner(e.target.checked)}
                className="w-4 h-4 accent-[#2D2926]"
              />
            </label>
          )}

          <div className="flex items-center gap-2 pt-1">
            {editingTask && (
              <button
                type="button"
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDeleteTask(editingTask.id);
                    setSheetOpen(false);
                  } finally {
                    setSaving(false);
                  }
                }}
                disabled={saving}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[#FFF0F2] border border-[#F8CFD5] text-xs font-semibold text-[#C74B5B] flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="flex-1 min-h-[44px] py-2.5 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold active:scale-[0.99] transition disabled:opacity-50"
            >
              {saving
                ? 'Saving...'
                : editingTask
                ? 'Save Changes'
                : 'Add Task'}
            </button>
          </div>
        </form>
      </AdaptiveSheet>
    </>
  );
});