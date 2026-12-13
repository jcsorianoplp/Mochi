import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  DEFAULT_WIDGET_CARD_CONFIG,
  generateRawWidgetToken,
  hashWidgetToken,
  normalizeWidgetCardConfig,
} from '@/lib/widget-token';

const DEFAULT_LABEL = 'Home Screen Widget';

function normalizeLabel(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return raw.trim().slice(0, 40);
  }
  return DEFAULT_LABEL;
}

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(request.url);
    const label = normalizeLabel(url.searchParams.get('label'));

    const { data: existing } = await supabase
      .from('widget_tokens')
      .select('id, label, config, created_at, last_used_at')
      .eq('user_id', user.id)
      .eq('label', label)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return NextResponse.json({
      hasToken: Boolean(existing),
      label: existing?.label || label,
      config: normalizeWidgetCardConfig(existing?.config || DEFAULT_WIDGET_CARD_CONFIG),
      createdAt: existing?.created_at || null,
      lastUsedAt: existing?.last_used_at || null,
      bridgeReady: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load widget token status';
    return NextResponse.json({ error: message }, { status: 500 });
  }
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

    const { data: member } = await supabase
      .from('room_members')
      .select('room_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!member) {
      return NextResponse.json({ error: 'No Mochi space found for user' }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      config?: unknown;
      rotate?: boolean;
      label?: string;
    };

    const config = normalizeWidgetCardConfig(body.config);
    const label = normalizeLabel(body.label);

    const { data: existing } = await supabase
      .from('widget_tokens')
      .select('id')
      .eq('user_id', user.id)
      .eq('label', label)
      .limit(1)
      .maybeSingle();

    if (existing && body.rotate === false) {
      const { error: updateErr } = await supabase
        .from('widget_tokens')
        .update({ config, label })
        .eq('id', existing.id);

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      return NextResponse.json({
        ok: true,
        hasToken: true,
        config,
        label,
      });
    }

    // Rotate or create fresh token scoped to this label so widget & calendar tokens don't overwrite each other
    await supabase
      .from('widget_tokens')
      .delete()
      .eq('user_id', user.id)
      .eq('label', label);

    const rawToken = generateRawWidgetToken();
    const tokenHash = hashWidgetToken(rawToken);

    const { error: insertErr } = await supabase.from('widget_tokens').insert({
      user_id: user.id,
      room_id: member.room_id,
      token_hash: tokenHash,
      label,
      config,
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      hasToken: true,
      token: rawToken,
      config,
      label,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create widget token';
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

    const url = new URL(request.url);
    const label = normalizeLabel(url.searchParams.get('label'));

    const { error } = await supabase
      .from('widget_tokens')
      .delete()
      .eq('user_id', user.id)
      .eq('label', label);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, hasToken: false, label });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to revoke widget token';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}