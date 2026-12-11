import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

interface SubscribeBody {
  endpoint?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
  userAgent?: string;
}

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

    const body = (await request.json()) as SubscribeBody;
    const endpoint = body.endpoint?.trim();
    const p256dh = body.keys?.p256dh?.trim();
    const auth = body.keys?.auth?.trim();

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json({ error: 'Invalid push subscription payload' }, { status: 400 });
    }

    const { data: member, error: memberError } = await supabase
      .from('room_members')
      .select('room_id')
      .eq('user_id', user.id)
      .single();

    if (memberError || !member) {
      return NextResponse.json({ error: 'No Mochi space found for user' }, { status: 404 });
    }

    const { error: upsertError } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: user.id,
        room_id: member.room_id,
        endpoint,
        p256dh,
        auth,
        user_agent: (body.userAgent || request.headers.get('user-agent') || '').slice(0, 240),
      },
      { onConflict: 'endpoint' }
    );

    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save subscription';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { endpoint?: string };
    const query = supabase.from('push_subscriptions').delete().eq('user_id', user.id);

    const { error } = body.endpoint
      ? await query.eq('endpoint', body.endpoint)
      : await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove subscription';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
