import { handleSchedule } from '@vercel/schedules';
import { dispatchDueTaskReminders } from '@/lib/task-reminder-dispatch';

export const dynamic = 'force-dynamic';

export const POST = handleSchedule(async () => {
  await dispatchDueTaskReminders();
});