import type { SharedTask } from '@/types/mochi';

export type TaskDueUrgency = 'overdue' | 'today' | 'upcoming' | 'none';

export const REMINDER_OFFSET_OPTIONS = [
  { minutes: 0, label: 'At due time' },
  { minutes: 15, label: '15 min before' },
  { minutes: 30, label: '30 min before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 1440, label: '1 day before' },
] as const;

export function computeRemindAt(
  dueAtIso: string | null,
  offsetMinutes: number,
  reminderEnabled: boolean
): string | null {
  if (!reminderEnabled || !dueAtIso) return null;
  const dueMs = Date.parse(dueAtIso);
  if (!Number.isFinite(dueMs)) return null;
  const clampedOffset = Math.max(0, Math.min(10080, Math.round(offsetMinutes || 0)));
  return new Date(dueMs - clampedOffset * 60 * 1000).toISOString();
}

export function getReminderLabel(offsetMinutes: number): string {
  const match = REMINDER_OFFSET_OPTIONS.find((o) => o.minutes === offsetMinutes);
  if (match) return match.label;
  if (offsetMinutes < 60) return `${offsetMinutes}m before`;
  if (offsetMinutes % 1440 === 0) return `${offsetMinutes / 1440}d before`;
  return `${Math.round(offsetMinutes / 60)}h before`;
}

export function getDueUrgency(
  dueAtIso: string | null,
  completed: boolean,
  now = new Date()
): TaskDueUrgency {
  if (!dueAtIso || completed) return 'none';
  const due = new Date(dueAtIso);
  if (Number.isNaN(due.getTime())) return 'none';
  if (due.getTime() < now.getTime()) return 'overdue';

  const sameDay =
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate();
  return sameDay ? 'today' : 'upcoming';
}

function getDayKeyInTimeZone(date: Date, timeZone?: string): number {
  if (!timeZone) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  }
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = Number(parts.find((p) => p.type === 'year')?.value);
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    const d = Number(parts.find((p) => p.type === 'day')?.value);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return Date.UTC(y, m - 1, d);
    }
  } catch {
    // Fallback to local date if timeZone is invalid
  }
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatDueLabel(
  dueAtIso: string | null,
  now = new Date(),
  timeZone?: string
): string {
  if (!dueAtIso) return 'No due date';
  const due = new Date(dueAtIso);
  if (Number.isNaN(due.getTime())) return 'No due date';

  const tzOpt = timeZone ? { timeZone } : {};
  const timeStr = due.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    ...tzOpt,
  });
  const startOfToday = getDayKeyInTimeZone(now, timeZone);
  const startOfDue = getDayKeyInTimeZone(due, timeZone);
  const dayDiff = Math.round((startOfDue - startOfToday) / 86400000);

  if (dayDiff === 0) return `Today · ${timeStr}`;
  if (dayDiff === 1) return `Tomorrow · ${timeStr}`;
  if (dayDiff === -1) return `Yesterday · ${timeStr}`;

  const dateStr = due.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...tzOpt,
  });
  return `${dateStr} · ${timeStr}`;
}

export function sortTasksForDisplay(tasks: SharedTask[]): SharedTask[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.due_at && b.due_at) {
      return Date.parse(a.due_at) - Date.parse(b.due_at);
    }
    if (a.due_at) return -1;
    if (b.due_at) return 1;
    return Date.parse(b.created_at) - Date.parse(a.created_at);
  });
}

function toUtcIcalStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildGoogleCalendarEventUrl(
  task: Pick<SharedTask, 'title' | 'notes' | 'due_at'>,
  roomName = 'Mochi'
): string {
  const start = task.due_at ? new Date(task.due_at) : new Date(Date.now() + 3600000);
  const safeStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const end = new Date(safeStart.getTime() + 30 * 60 * 1000);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `🍡 ${task.title}`,
    dates: `${toUtcIcalStamp(safeStart)}/${toUtcIcalStamp(end)}`,
    details: [task.notes?.trim(), `Synced from ${roomName} (Mochi)`]
      .filter(Boolean)
      .join('\n\n'),
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsCalendarFeed(
  tasks: SharedTask[],
  roomName = 'Mochi'
): string {
  const nowStamp = toUtcIcalStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mochi For Two//Shared Task Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`${roomName} Tasks`)}`,
    'X-WR-CALDESC:Shared tasks and reminders from Mochi',
  ];

  for (const task of tasks) {
    if (task.completed || !task.due_at) continue;
    const due = new Date(task.due_at);
    if (Number.isNaN(due.getTime())) continue;
    const end = new Date(due.getTime() + 30 * 60 * 1000);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:mochi-task-${task.id}@mochi.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${toUtcIcalStamp(due)}`);
    lines.push(`DTEND:${toUtcIcalStamp(end)}`);
    lines.push(`SUMMARY:${escapeIcsText(`🍡 ${task.title}`)}`);
    if (task.notes?.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(task.notes.trim())}`);
    }
    if (task.reminder_enabled) {
      const mins = Math.max(0, Math.round(task.reminder_offset_minutes || 0));
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(`Mochi Reminder: ${task.title}`)}`);
      lines.push(`TRIGGER:-PT${mins}M`);
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function toLocalDateTimeInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}