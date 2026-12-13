import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isVapidConfigured } from '@/lib/push';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: me } = await supabase
      .from('room_members')
      .select('room_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!me) {
      return NextResponse.json({
        vapidConfigured: isVapidConfigured(),
        myDeviceCount: 0,
        partnerDeviceCount: 0,
        partnerName: null,
      });
    }

    const [{ data: members }, { data: subs }] = await Promise.all([
      supabase
        .from('room_members')
        .select('user_id, display_name')
        .eq('room_id', me.room_id),
      supabase
        .from('push_subscriptions')
        .select('user_id')
        .eq('room_id', me.room_id),
    ]);

    const partner = (members || []).find((m) => m.user_id !== user.id) || null;
    let myDeviceCount = 0;
    let partnerDeviceCount = 0;

    for (const sub of subs || []) {
      if (sub.user_id === user.id) {
        myDeviceCount += 1;
      } else {
        partnerDeviceCount += 1;
      }
    }

    return NextResponse.json({
      vapidConfigured: isVapidConfigured(),
      myDeviceCount,
      partnerDeviceCount,
      partnerName: partner?.display_name || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load push status';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}