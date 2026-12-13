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
  Clock,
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
  size?: WidgetSize;
  surface?: WidgetSurface;
  showCompletedCount?: boolean;
  onCreateTask: (payload: TaskInputPayload) => Promise<void>;
  onUpdateTask: (id: string, payload: TaskInputPayload) => Promise<void>;
  onToggleTask: (task: SharedTask) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onClearCompletedTasks?: () => Promise<void>;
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
  surface = 'default',
  showCompletedCount = true,
  onCreateTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onClearCompletedTasks,
}: TaskTrackerWidgetProps) {
  const [tab, setTab] = useState<'open' | 'done' | 'calendar'>('open');
  const [assigneeFilter, setAssigneeFilter] = useState<'all' | TaskAssignee>('all');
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
  const [clearingDone, setClearingDone] = useState(false);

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

  const filteredOpenTasks = useMemo(
    () =>
      assigneeFilter === 'all'
        ? openTasks
        : openTasks.filter((t) => t.assigned_to === assigneeFilter),
    [assigneeFilter, openTasks]
  );

  const groupedOpen = useMemo(() => {
    const now = new Date();
    const overdue: SharedTask[] = [];
    const today: SharedTask[] = [];
    const upcoming: SharedTask[] = [];
    const anytime: SharedTask[] = [];

    for (const task of filteredOpenTasks) {
      const urgency = getDueUrgency(task.due_at, false, now);
      if (urgency === 'overdue') overdue.push(task);
      else if (urgency === 'today') today.push(task);
      else if (urgency === 'upcoming') upcoming.push(task);
      else anytime.push(task);
    }
    return { overdue, today, upcoming, anytime };
  }, [filteredOpenTasks]);

  const kpiCounts = useMemo(() => {
    const now = new Date();
    let attention = 0;
    let upcoming = 0;
    for (const t of openTasks) {
      const u = getDueUrgency(t.due_at, false, now);
      if (u === 'overdue' || u === 'today') attention += 1;
      else upcoming += 1;
    }
    return { attention, upcoming, done: doneTasks.length };
  }, [doneTasks.length, openTasks]);

  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;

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

  async function handleClearDone() {
    if (!onClearCompletedTasks || doneTasks.length === 0) return;
    setClearingDone(true);
    try {
      await onClearCompletedTasks();
    } finally {
      setClearingDone(false);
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

  const tabIndex = tab === 'open' ? 0 : tab === 'done' ? 1 : 2;
  function renderTaskCard(task: SharedTask) {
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
        style={{
          backgroundColor: surfaceMeta.bg,
          borderColor: surfaceMeta.border,
        }}
        className="rounded-2xl border px-3 py-3 flex items-start gap-2.5 shadow-2xs transition-colors"
      >
        <button
          type="button"
          onClick={() => void onToggleTask(task)}
          aria-label={`Mark "${task.title}" complete`}
          className="mt-0.5 w-8 h-8 rounded-full flex items-center justify-center text-[#7C726A] hover:text-[#4D8B6F] active:scale-90 transition-transform shrink-0"
        >
          <Circle className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#2D2926] leading-snug break-words">
            {task.title}
          </p>
          {task.notes && (
            <p className="text-xs text-[#7C726A] leading-relaxed line-clamp-2 mt-0.5 break-words">
              {task.notes}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {task.due_at && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 ${dueChipClass}`}
              >
                <Clock className="w-3 h-3 shrink-0" />
                {urgency === 'overdue' ? 'Overdue · ' : ''}
                {formatDueLabel(task.due_at)}
              </span>
            )}
            {task.reminder_enabled && task.due_at && (
              <span className="px-2 py-0.5 rounded-full bg-[#F0FAF5] border border-[#CBEAD9] text-[11px] font-semibold text-[#2F6F54] inline-flex items-center gap-1">
                <Bell className="w-3 h-3 shrink-0" />
                {task.reminder_sent_at
                  ? 'Alert sent'
                  : getReminderLabel(task.reminder_offset_minutes)}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#EAE2D6] text-[11px] font-medium text-[#7C726A]">
              {getAssigneeLabel(task.assigned_to)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
          <a
            href={buildGoogleCalendarEventUrl(task, roomName)}
            target="_blank"
            rel="noopener noreferrer"
            title="Add to Google Calendar"
            aria-label={`Add "${task.title}" to Google Calendar`}
            className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#4D8B6F] hover:border-[#A7D7C5] flex items-center justify-center active:scale-95 transition-transform"
          >
            <CalendarPlus className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={() => openEditModal(task)}
            aria-label={`Edit "${task.title}"`}
            className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] hover:text-[#2D2926] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="widget-contain flex flex-col gap-3 w-full">
        {/* Hero Header + KPI Summary */}
        <section
          style={{
            backgroundColor: surfaceMeta.bg,
            borderColor: surfaceMeta.border,
          }}
          className="border rounded-[var(--card-radius)] p-4 shadow-2xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <CalendarCheck2 className="w-5 h-5 text-[#E46E7D] shrink-0" />
                <h1 className="text-base font-bold text-[#2D2926] truncate">
                  Shared Tasks
                </h1>
              </div>
              <p className="text-xs text-[#7C726A] truncate mt-0.5">
                {roomName} · live synced with {partnerName || 'your partner'}
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              aria-label="New shared task"
              className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-95 transition-transform shrink-0"
            >
              <Plus className="w-4 h-4 text-[#F4A5AE]" />
              <span>New Task</span>
            </button>
          </div>

          {/* 3 Compact KPI Tiles */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTab('open')}
              className={`rounded-2xl border px-3 py-2 text-left transition ${
                kpiCounts.attention > 0
                  ? 'bg-[#FFF3F5] border-[#F6CFD6]'
                  : 'bg-[#FAF7F2] border-[#EAE2D6]'
              }`}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wide text-[#7C726A]">
                Due Soon
              </span>
              <span
                className={`text-lg font-extrabold leading-tight ${
                  kpiCounts.attention > 0 ? 'text-[#C74B5B]' : 'text-[#2D2926]'
                }`}
              >
                {kpiCounts.attention}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('open')}
              className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] px-3 py-2 text-left transition"
            >
              <span className="block text-[10px] font-bold uppercase tracking-wide text-[#7C726A]">
                Upcoming
              </span>
              <span className="text-lg font-extrabold leading-tight text-[#2D2926]">
                {kpiCounts.upcoming}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('done')}
              className="rounded-2xl bg-[#F2FAF6] border border-[#CBEAD9] px-3 py-2 text-left transition"
            >
              <span className="block text-[10px] font-bold uppercase tracking-wide text-[#2F6F54]">
                Completed
              </span>
              <span className="text-lg font-extrabold leading-tight text-[#2F6F54]">
                {kpiCounts.done}
              </span>
            </button>
          </div>

          {/* Sliding 3-Tab Switcher: To Do | Completed | Google Cal */}
          <div className="relative grid grid-cols-3 bg-[#F3ECE2] p-1 rounded-2xl">
            <span
              aria-hidden="true"
              style={{ transform: `translate3d(${tabIndex * 100}%, 0, 0)` }}
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-xl bg-[#FFFDF9] shadow-2xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
            <button
              type="button"
              onClick={() => setTab('open')}
              className={`relative z-10 min-h-[36px] px-2 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors ${
                tab === 'open' ? 'text-[#2D2926]' : 'text-[#7C726A]'
              }`}
            >
              <span>To Do</span>
              <span className="text-[10px] opacity-75">({openTasks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('done')}
              className={`relative z-10 min-h-[36px] px-2 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors ${
                tab === 'done' ? 'text-[#2D2926]' : 'text-[#7C726A]'
              }`}
            >
              <span>Done</span>
              {showCompletedCount && (
                <span className="text-[10px] opacity-75">({doneTasks.length})</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('calendar')}
              className={`relative z-10 min-h-[36px] px-2 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors ${
                tab === 'calendar' ? 'text-[#2D2926]' : 'text-[#7C726A]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#4D8B6F] shrink-0" />
              <span className="truncate">Google Cal</span>
            </button>
          </div>
        </section>

        {/* TAB 1: Open Tasks (Grouped Timeline) */}
        {tab === 'open' && (
          <div key="open" className="animate-panel-reveal space-y-3">
            {openTasks.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    ['all', `All (${openTasks.length})`],
                    ['both', 'Both of us'],
                    ['creator', meName || 'You'],
                    ['partner', partnerName || 'Partner'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAssigneeFilter(val)}
                    className={`shrink-0 min-h-[34px] px-3 py-1 rounded-full border text-xs font-semibold transition-colors ${
                      assigneeFilter === val
                        ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                        : 'bg-[#FFFDF9] text-[#7C726A] border-[#EAE2D6]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {filteredOpenTasks.length === 0 ? (
              <button
                type="button"
                onClick={openCreateModal}
                style={{
                  backgroundColor: surfaceMeta.bg,
                  borderColor: surfaceMeta.border,
                }}
                className="w-full rounded-[var(--card-radius)] border border-dashed px-5 py-8 text-center hover:border-[#F4A5AE] transition"
              >
                <span className="text-3xl block mb-2">✨</span>
                <p className="text-sm font-bold text-[#2D2926]">
                  {openTasks.length === 0
                    ? 'All caught up together!'
                    : 'No tasks for this filter'}
                </p>
                <p className="text-xs text-[#7C726A] mt-1 max-w-xs mx-auto leading-relaxed">
                  Tap <strong>New Task</strong> to schedule shared to-dos, due-date phone reminders, and Google Calendar events.
                </p>
              </button>
            ) : (
              <div className="space-y-3.5">
                {groupedOpen.overdue.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 px-1">
                      <span className="w-2 h-2 rounded-full bg-[#E46E7D]" />
                      <h2 className="text-[11px] font-bold uppercase tracking-wide text-[#C74B5B]">
                        Overdue ({groupedOpen.overdue.length})
                      </h2>
                    </div>
                    <div className="space-y-2">
                      {groupedOpen.overdue.map((t) => renderTaskCard(t))}
                    </div>
                  </div>
                )}

                {groupedOpen.today.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 px-1">
                      <span className="w-2 h-2 rounded-full bg-[#E2B44B]" />
                      <h2 className="text-[11px] font-bold uppercase tracking-wide text-[#8B6415]">
                        Today ({groupedOpen.today.length})
                      </h2>
                    </div>
                    <div className="space-y-2">
                      {groupedOpen.today.map((t) => renderTaskCard(t))}
                    </div>
                  </div>
                )}

                {groupedOpen.upcoming.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 px-1">
                      <span className="w-2 h-2 rounded-full bg-[#63A586]" />
                      <h2 className="text-[11px] font-bold uppercase tracking-wide text-[#2F6F54]">
                        Upcoming ({groupedOpen.upcoming.length})
                      </h2>
                    </div>
                    <div className="space-y-2">
                      {groupedOpen.upcoming.map((t) => renderTaskCard(t))}
                    </div>
                  </div>
                )}

                {groupedOpen.anytime.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 px-1">
                      <span className="w-2 h-2 rounded-full bg-[#B7ACA0]" />
                      <h2 className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
                        Anytime ({groupedOpen.anytime.length})
                      </h2>
                    </div>
                    <div className="space-y-2">
                      {groupedOpen.anytime.map((t) => renderTaskCard(t))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Completed Tasks */}
        {tab === 'done' && (
          <div key="done" className="animate-panel-reveal space-y-2.5">
            {doneTasks.length >= 2 && onClearCompletedTasks && (
              <div className="flex items-center justify-end px-1">
                <button
                  type="button"
                  disabled={clearingDone}
                  onClick={handleClearDone}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] text-xs font-semibold text-[#C74B5B] flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {clearingDone ? 'Clearing...' : 'Clear Completed'}
                </button>
              </div>
            )}

            {doneTasks.length === 0 ? (
              <div
                style={{
                  backgroundColor: surfaceMeta.bg,
                  borderColor: surfaceMeta.border,
                }}
                className="rounded-[var(--card-radius)] border px-5 py-8 text-center"
              >
                <span className="text-3xl block mb-2">🎉</span>
                <p className="text-sm font-bold text-[#2D2926]">
                  No completed tasks yet
                </p>
                <p className="text-xs text-[#7C726A] mt-1">
                  Tap the circle next to any task when you finish it together.
                </p>
              </div>
            ) : (
              doneTasks.map((task) => (
                <div
                  key={task.id}
                  style={{
                    backgroundColor: surfaceMeta.bg,
                    borderColor: surfaceMeta.border,
                  }}
                  className="rounded-2xl border px-3 py-2.5 flex items-center gap-2.5 opacity-90"
                >
                  <button
                    type="button"
                    onClick={() => void onToggleTask(task)}
                    aria-label={`Reopen "${task.title}"`}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#4D8B6F] active:scale-90 transition-transform shrink-0"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#7C726A] line-through truncate">
                      {task.title}
                    </p>
                    {task.due_at && (
                      <p className="text-[11px] text-[#7C726A]/80">
                        {formatDueLabel(task.due_at)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(task.id)}
                    aria-label={`Delete "${task.title}"`}
                    className="w-9 h-9 rounded-xl text-[#7C726A] hover:text-[#C74B5B] flex items-center justify-center active:scale-95 transition-transform shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
        {/* TAB 3: Google Calendar Sync */}
        {tab === 'calendar' && (
          <div key="calendar" className="animate-panel-reveal space-y-3">
            <div
              style={{
                backgroundColor: surfaceMeta.bg,
                borderColor: surfaceMeta.border,
              }}
              className="rounded-[var(--card-radius)] border p-4 space-y-3 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#2D2926]">
                    Live Google Calendar Sync
                  </p>
                  <p className="text-xs text-[#7C726A] leading-relaxed mt-0.5">
                    Subscribe once so every shared Mochi task &amp; reminder appears automatically inside Google Calendar, Apple Calendar, or Outlook.
                  </p>
                </div>
                <Calendar className="w-5 h-5 text-[#4D8B6F] shrink-0 mt-0.5" />
              </div>

              {demoMode ? (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-[#8B6415] bg-[#FFF8D6] border border-[#F2DC96] rounded-2xl px-3 py-2.5">
                    Sign in to generate your private live Google Calendar feed URL. You can preview the calendar file right now:
                  </p>
                  <a
                    href="/api/calendar/ics?demo=1"
                    className="w-full min-h-[42px] px-4 py-2.5 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <CalendarPlus className="w-4 h-4 text-[#A7D7C5]" />
                    Download Demo .ics Calendar
                  </a>
                </div>
              ) : (
                <div className="space-y-2.5 pt-0.5">
                  {googleSubscribeUrl && icsHttpsUrl ? (
                    <>
                      <a
                        href={googleSubscribeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
                      >
                        <ExternalLink className="w-4 h-4 text-[#A7D7C5]" />
                        Connect to Google Calendar
                      </a>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void copyValue('ics', icsHttpsUrl)}
                          className="flex-1 min-h-[40px] px-3 py-2 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center justify-center gap-1.5"
                        >
                          {copiedKey === 'ics' ? (
                            <Check className="w-4 h-4 text-[#4D8B6F]" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          {copiedKey === 'ics' ? 'Copied Feed URL!' : 'Copy Calendar URL'}
                        </button>
                        <button
                          type="button"
                          disabled={calBusy}
                          onClick={handleGenerateCalendarLink}
                          title="Rotate Calendar Link"
                          aria-label="Rotate Calendar Link"
                          className="min-h-[40px] px-3 py-2 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#7C726A] flex items-center justify-center"
                        >
                          <RefreshCw className={`w-4 h-4 ${calBusy ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          disabled={calBusy}
                          onClick={handleRevokeCalendarLink}
                          title="Disconnect Calendar Feed"
                          aria-label="Disconnect Calendar Feed"
                          className="min-h-[40px] px-3 py-2 rounded-2xl bg-[#FFF0F2] border border-[#F8CFD5] text-xs font-semibold text-[#C74B5B] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] p-3 text-[11px] text-[#7C726A] space-y-1 leading-relaxed">
                        <p className="font-bold text-[#2D2926]">Phone setup tip:</p>
                        <p>
                          On iPhone/Android Google Calendar app, open <strong>calendar.google.com</strong> in your browser → tap <strong>Other calendars (+) → From URL</strong> → paste your copied link. Once added, your Mochi tasks sync automatically to your phone&apos;s Google Calendar app!
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={calBusy}
                        onClick={handleGenerateCalendarLink}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform disabled:opacity-50"
                      >
                        <RefreshCw className={`w-4 h-4 ${calBusy ? 'animate-spin' : ''}`} />
                        {hasCalToken
                          ? 'Refresh Google Calendar Link'
                          : 'Generate Google Calendar Link'}
                      </button>
                      <p className="text-[11px] text-[#7C726A] leading-relaxed">
                        Uses a private calendar-only link (never affects your Home-Screen widget). You can also tap the green calendar button on any individual task to add it instantly.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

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
              placeholder="e.g. Pay rent, Date night, Buy milk..."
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

          {/* Due date & time (overflow-safe wrapper fixes iOS WebKit intrinsic width overflow) */}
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
            <div className="w-full overflow-hidden rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] focus-within:border-[#F4A5AE] px-3 py-1">
              <input
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="w-full min-w-0 max-w-full block min-h-[38px] bg-transparent text-sm text-[#2D2926] focus:outline-none appearance-none"
              />
            </div>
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