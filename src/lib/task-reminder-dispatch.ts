import { createAdminClient } from '@/lib/supabase/admin';
import { buildPushPayload, isVapidConfigured, sendPushToSubscriptions } from '@/lib/push';
import { normalizeNotificationPrefs } from '@/lib/notifications';
import { formatDueLabel } from '@/lib/tasks';

export async function dispatchDueTaskReminders(scopeRoomId?: string): Promise<{
  checked: number;
  notifiedTasks: number;
  pushesSent: number;
}> {
  if (!isVapidConfigured()) {
    return { checked: 0, notifiedTasks: 0, pushesSent: 0 };
  }

  const admin = createAdminClient();
  if (!admin) {
    return { checked: 0, notifiedTasks: 0, pushesSent: 0 };
  }

  const nowIso = new Date().toISOString();
  let query = admin
    .from('shared_tasks')
    .select('id, room_id, title, due_at, remind_at')
    .eq('completed', false)
    .eq('reminder_enabled', true)
    .is('reminder_sent_at', null)
    .not('remind_at', 'is', null)
    .lte('remind_at', nowIso)
    .limit(40);

  if (scopeRoomId) {
    query = query.eq('room_id', scopeRoomId);
  }

  const { data: dueTasks, error } = await query;
  if (error || !dueTasks || dueTasks.length === 0) {
    return { checked: 0, notifiedTasks: 0, pushesSent: 0 };
  }

  let notifiedTasks = 0;
  let pushesSent = 0;

  for (const task of dueTasks) {
    // Atomically claim the reminder so concurrent runs never send duplicate notifications
    const { data: claimed } = await admin
      .from('shared_tasks')
      .update({ reminder_sent_at: nowIso })
      .eq('id', task.id)
      .is('reminder_sent_at', null)
      .select('id')
      .maybeSingle();

    if (!claimed) continue;
    notifiedTasks += 1;

    const [{ data: roomRow }, { data: members }, { data: subs }] = await Promise.all([
      admin
        .from('rooms')
        .select('timezone')
        .eq('id', task.room_id)
        .maybeSingle(),
      admin
        .from('room_members')
        .select('user_id, notification_prefs')
        .eq('room_id', task.room_id),
      admin
        .from('push_subscriptions')
        .select('user_id, endpoint, p256dh, auth')
        .eq('room_id', task.room_id),
    ]);

    if (!subs || subs.length === 0) continue;

    const prefsByUser = new Map<string, ReturnType<typeof normalizeNotificationPrefs>>();
    for (const m of members || []) {
      prefsByUser.set(m.user_id, normalizeNotificationPrefs(m.notification_prefs));
    }

    const allowedSubs = subs.filter((s) => {
      const p = prefsByUser.get(s.user_id);
      return p ? p.task !== false : true;
    });

    if (allowedSubs.length === 0) continue;

    const dueLabel = formatDueLabel(
      task.due_at,
      new Date(),
      roomRow?.timezone || 'Asia/Manila'
    );
    const payload = buildPushPayload(
      'task',
      'Mochi Reminder',
      `${task.title} · ${dueLabel}`,
      { forceAlert: true }
    );

    const res = await sendPushToSubscriptions(
      allowedSubs,
      payload,
      async (expiredEndpoint) => {
        await admin
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', expiredEndpoint);
      }
    );
    pushesSent += res.sent;
  }

  return { checked: dueTasks.length, notifiedTasks, pushesSent };
}