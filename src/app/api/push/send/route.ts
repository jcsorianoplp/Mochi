import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildPushPayload, isVapidConfigured, sendPushToSubscriptions } from '@/lib/push';
import type { PingKind } from '@/types/mochi';

interface SendPushBody {
  kind?: PingKind;
  detail?: string;
  includeSelf?: boolean;
}

const VALID_KINDS: PingKind[] = ['nudge', 'status', 'doodle', 'prompt'];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json()) as SendPushBody;
    const kind = body.kind && VALID_KINDS.includes(body.kind) ? body.kind : 'nudge';

    if (!isVapidConfigured()) {
      return NextResponse.json({ ok: true, skipped: 'VAPID keys not configured' });
    }

    const { data: me, error: memberError } = await supabase
      .from('room_members')
      .select('room_id, display_name')
      .eq('user_id', user.id)
      .single();

    if (memberError || !me) {
      return NextResponse.json({ error: 'No Mochi space found for user' }, { status: 404 });
    }

    let subQuery = supabase
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth')
      .eq('room_id', me.room_id);

    if (!body.includeSelf) {
      subQuery = subQuery.neq('user_id', user.id);
    }

    const { data: subs, error: subError } = await subQuery;

    if (subError) {
      return NextResponse.json({ error: subError.message }, { status: 500 });
    }

    const payload = buildPushPayload(kind, me.display_name, body.detail);
    const result = await sendPushToSubscriptions(subs || [], payload, async (expiredEndpoint) => {
      await supabase.rpc('delete_stale_push_subscription', { p_endpoint: expiredEndpoint });
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send push';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
