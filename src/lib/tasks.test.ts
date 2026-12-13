import { describe, expect, it } from 'vitest';
import {
  buildGoogleCalendarEventUrl,
  buildIcsCalendarFeed,
  computeRemindAt,
  getDueUrgency,
  sortTasksForDisplay,
} from './tasks';
import type { SharedTask } from '@/types/mochi';

const sampleTask: SharedTask = {
  id: 't-1',
  room_id: 'r-1',
  created_by: 'u-1',
  assigned_to: 'both',
  title: 'Book anniversary dinner',
  notes: 'Check rooftop table, 7pm',
  due_at: '2026-12-20T11:00:00.000Z',
  reminder_enabled: true,
  reminder_offset_minutes: 30,
  remind_at: '2026-12-20T10:30:00.000Z',
  reminder_sent_at: null,
  completed: false,
  completed_at: null,
  created_at: '2026-12-13T10:00:00.000Z',
  updated_at: '2026-12-13T10:00:00.000Z',
};

describe('shared tasks & Google Calendar helpers', () => {
  it('computes remind_at offset accurately and respects reminderEnabled flag', () => {
    expect(computeRemindAt('2026-12-20T11:00:00.000Z', 30, true)).toBe(
      '2026-12-20T10:30:00.000Z'
    );
    expect(computeRemindAt('2026-12-20T11:00:00.000Z', 0, true)).toBe(
      '2026-12-20T11:00:00.000Z'
    );
    expect(computeRemindAt('2026-12-20T11:00:00.000Z', 30, false)).toBeNull();
    expect(computeRemindAt(null, 30, true)).toBeNull();
  });

  it('classifies overdue, today, and upcoming due urgency', () => {
    const now = new Date('2026-12-20T09:00:00.000Z');
    expect(getDueUrgency('2026-12-20T08:00:00.000Z', false, now)).toBe('overdue');
    expect(getDueUrgency('2026-12-20T11:00:00.000Z', false, now)).toBe('today');
    expect(getDueUrgency('2026-12-22T11:00:00.000Z', false, now)).toBe('upcoming');
    expect(getDueUrgency('2026-12-20T08:00:00.000Z', true, now)).toBe('none');
  });

  it('builds a valid Google Calendar template deep link', () => {
    const url = buildGoogleCalendarEventUrl(sampleTask, 'Our Mochi');
    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('action=TEMPLATE');
    expect(url).toContain('dates=20261220T110000Z%2F20261220T113000Z');
    expect(url).toContain('Book+anniversary+dinner');
  });

  it('builds a valid RFC 5545 .ics calendar feed with VALARM reminders and excludes completed tasks', () => {
    const completedTask: SharedTask = {
      ...sampleTask,
      id: 't-2',
      title: 'Already done',
      completed: true,
    };
    const ics = buildIcsCalendarFeed([sampleTask, completedTask], 'Our Mochi');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:🍡 Book anniversary dinner');
    expect(ics).toContain('TRIGGER:-PT30M');
    expect(ics).not.toContain('Already done');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('sorts open tasks by earliest due date first, completed last', () => {
    const later = { ...sampleTask, id: 't-late', due_at: '2026-12-25T10:00:00.000Z' };
    const earlier = { ...sampleTask, id: 't-early', due_at: '2026-12-14T10:00:00.000Z' };
    const done = { ...sampleTask, id: 't-done', completed: true };
    const sorted = sortTasksForDisplay([done, later, earlier]);
    expect(sorted.map((t) => t.id)).toEqual(['t-early', 't-late', 't-done']);
  });
});