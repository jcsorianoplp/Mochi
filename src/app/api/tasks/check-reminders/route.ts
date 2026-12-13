import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { dispatchDueTaskReminders } from '@/lib/task-reminder-dispatch';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: member } = await supabase
      .from('room_members')
      .select('room_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!member) {
      return NextResponse.json({ checked: 0, notifiedTasks: 0, pushesSent: 0 });
    }

    const result = await dispatchDueTaskReminders(member.room_id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to check reminders';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}