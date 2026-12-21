import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildPushPayload, isVapidConfigured, sendPushToSubscriptions } from '@/lib/push';
import { normalizeNotificationPrefs } from '@/lib/notifications';
import type { PingKind } from '@/types/mochi';

interface SendPushBody {
  kind?: PingKind;
  detail?: string;
  includeSelf?: boolean;
  onlySelf?: boolean;
  forceAlert?: boolean;
}

const VALID_KINDS: PingKind[] = ['nudge', 'status', 'doodle', 'prompt', 'note', 'task', 'letter'];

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

    const body = (await request.json().catch(() => ({}))) as SendPushBody;
    const kind = body.kind && VALID_KINDS.includes(body.kind) ? body.kind : 'nudge';

    if (!isVapidConfigured()) {
      return NextResponse.json({
        ok: false,
        sent: 0,
        expired: 0,
        failed: 0,
        recipientDevices: 0,
        skipped: 'vapid_not_configured',
        reason: 'VAPID keys are not configured on the server.',
      });
    }

    const { data: me, error: memberError } = await supabase
      .from('room_members')
      .select('room_id, display_name')
      .eq('user_id', user.id)
      .single();

    if (memberError || !me) {
      return NextResponse.json({ error: 'No Mochi space found for user' }, { status: 404 });
    }

    const [{ data: members }, { data: allSubs, error: subError }] = await Promise.all([
      supabase
        .from('room_members')
        .select('user_id, notification_prefs')
        .eq('room_id', me.room_id),
      supabase
        .from('push_subscriptions')
        .select('user_id, endpoint, p256dh, auth')
        .eq('room_id', me.room_id),
    ]);

    if (subError) {
      return NextResponse.json({ error: subError.message }, { status: 500 });
    }

    const prefsByUser = new Map<string, ReturnType<typeof normalizeNotificationPrefs>>();
    for (const m of members || []) {
      prefsByUser.set(m.user_id, normalizeNotificationPrefs(m.notification_prefs));
    }

    const targetSubs = (allSubs || []).filter((sub) => {
      if (body.onlySelf) return sub.user_id === user.id;
      if (body.includeSelf) return true;
      return sub.user_id !== user.id;
    });

    if (targetSubs.length === 0) {
      return NextResponse.json({
        ok: true,
        sent: 0,
        expired: 0,
        failed: 0,
        recipientDevices: 0,
        skipped: 'no_subscriptions',
        reason: body.onlySelf
          ? 'This device is not subscribed yet. Toggle notifications off and on to register.'
          : 'Partner has not enabled phone notifications yet.',
      });
    }

    const allowedSubs = targetSubs.filter((sub) => {
      // Never suppress explicit self-test notifications
      if (body.onlySelf || body.forceAlert) return true;
      const prefs = prefsByUser.get(sub.user_id);
      return prefs ? prefs[kind] !== false : true;
    });

    if (allowedSubs.length === 0) {
      return NextResponse.json({
        ok: true,
        sent: 0,
        expired: 0,
        failed: 0,
        recipientDevices: targetSubs.length,
        skipped: 'recipient_muted',
      });
    }

    const payload = buildPushPayload(kind, me.display_name, body.detail, {
      forceAlert: Boolean(body.forceAlert || body.onlySelf),
    });

    const result = await sendPushToSubscriptions(
      allowedSubs,
      payload,
      async (expiredEndpoint) => {
        await supabase.rpc('delete_stale_push_subscription', {
          p_endpoint: expiredEndpoint,
        });
      }
    );

    return NextResponse.json({
      ok: result.sent > 0 || result.failed === 0,
      ...result,
      recipientDevices: allowedSubs.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send push';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}