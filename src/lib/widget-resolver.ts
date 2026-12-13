import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createDemoBundle } from '@/lib/demo-data';
import { getLocalDateString } from '@/lib/prompts';
import {
  buildSanitizedWidgetSnapshot,
  DEFAULT_WIDGET_CARD_CONFIG,
  hashWidgetToken,
  normalizeWidgetCardConfig,
} from '@/lib/widget-token';
import type {
  DailyPromptState,
  Room,
  RoomMember,
  WidgetCardConfig,
  WidgetFeedSnapshot,
} from '@/types/mochi';

export interface ResolvedWidgetContext {
  snapshot: WidgetFeedSnapshot;
  config: WidgetCardConfig;
}

export async function resolveWidgetRequest(
  request: Request
): Promise<
  | { ok: true; data: ResolvedWidgetContext }
  | { ok: false; status: number; error: string }
> {
  const url = new URL(request.url);
  const demo = url.searchParams.get('demo') === '1';

  const queryOverrides = {
    size: url.searchParams.get('size') || undefined,
    theme: url.searchParams.get('theme') || undefined,
    show: url.searchParams.get('show') || undefined,
  };

  if (demo) {
    const bundle = createDemoBundle();
    const config = normalizeWidgetCardConfig({
      ...DEFAULT_WIDGET_CARD_CONFIG,
      ...(queryOverrides.size ? { size: queryOverrides.size } : {}),
      ...(queryOverrides.theme ? { theme: queryOverrides.theme } : {}),
      ...(queryOverrides.show ? { show: queryOverrides.show } : {}),
    });

    return {
      ok: true,
      data: {
        snapshot: buildSanitizedWidgetSnapshot({
          room: bundle.room,
          me: bundle.me,
          partner: bundle.partner,
          prompt: bundle.prompt,
        }),
        config,
      },
    };
  }

  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const rawToken = url.searchParams.get('token')?.trim() || bearerToken;

  // Path 1: External widget token (iOS Scriptable / Widgy / Android KWGT)
  if (rawToken) {
    const admin = createAdminClient();
    if (!admin) {
      return {
        ok: false,
        status: 503,
        error: 'Widget bridge service role key is not configured on this server.',
      };
    }

    const tokenHash = hashWidgetToken(rawToken);
    const { data: tokenRow } = await admin
      .from('widget_tokens')
      .select('id, user_id, room_id, config')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (!tokenRow) {
      return { ok: false, status: 401, error: 'Invalid or revoked widget token' };
    }

    const [{ data: room }, { data: members }] = await Promise.all([
      admin
        .from('rooms')
        .select('id, name, timezone, shared_widgets')
        .eq('id', tokenRow.room_id)
        .single(),
      admin
        .from('room_members')
        .select('*')
        .eq('room_id', tokenRow.room_id),
    ]);

    if (!room || !members || members.length === 0) {
      return { ok: false, status: 404, error: 'Mochi room not found' };
    }

    const typedMembers = members as RoomMember[];
    const me =
      typedMembers.find((m) => m.user_id === tokenRow.user_id) || typedMembers[0];
    const partner =
      typedMembers.find((m) => m.user_id !== me.user_id) || null;

    // Fetch prompt question + answered booleans ONLY (never answer text)
    const todayDate = getLocalDateString(room.timezone || 'Asia/Manila');
    const [{ data: prompts }, { data: responses }] = await Promise.all([
      admin.from('daily_prompts').select('id, question').order('id', { ascending: true }),
      admin
        .from('prompt_responses')
        .select('user_id')
        .eq('room_id', tokenRow.room_id)
        .eq('prompt_date', todayDate),
    ]);

    let promptSummary: Pick<
      DailyPromptState,
      'question' | 'my_answer' | 'partner_answered' | 'revealed'
    > | null = null;

    if (prompts && prompts.length > 0) {
      let hash = 0;
      const seed = `${tokenRow.room_id}:${todayDate}`;
      for (let i = 0; i < seed.length; i++) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
      }
      const picked = prompts[Math.abs(hash) % prompts.length];
      const myAnswered = (responses || []).some((r) => r.user_id === me.user_id);
      const partnerAnswered = (responses || []).some((r) => r.user_id !== me.user_id);
      promptSummary = {
        question: picked.question,
        my_answer: myAnswered ? 'answered' : null,
        partner_answered: partnerAnswered,
        revealed: myAnswered && partnerAnswered,
      };
    }

    // Best-effort touch last_used_at
    void admin
      .from('widget_tokens')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', tokenRow.id);

    const savedConfig = normalizeWidgetCardConfig(tokenRow.config);
    const mergedConfig = normalizeWidgetCardConfig({
      ...savedConfig,
      ...(queryOverrides.size ? { size: queryOverrides.size } : {}),
      ...(queryOverrides.theme ? { theme: queryOverrides.theme } : {}),
      ...(queryOverrides.show ? { show: queryOverrides.show } : {}),
    });

    return {
      ok: true,
      data: {
        snapshot: buildSanitizedWidgetSnapshot({
          room: room as Room,
          me,
          partner,
          prompt: promptSummary,
        }),
        config: mergedConfig,
      },
    };
  }

  // Path 2: Logged-in session preview inside Mochi
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  const { data: myMember } = await supabase
    .from('room_members')
    .select('room_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!myMember) {
    return { ok: false, status: 404, error: 'No Mochi space found' };
  }

  const [{ data: room }, { data: members }, { data: tokenRow }] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, name, timezone, shared_widgets')
      .eq('id', myMember.room_id)
      .single(),
    supabase.from('room_members').select('*').eq('room_id', myMember.room_id),
    supabase
      .from('widget_tokens')
      .select('config')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle(),
  ]);

  if (!room || !members) {
    return { ok: false, status: 404, error: 'Room not found' };
  }

  const typedMembers = members as RoomMember[];
  const me = typedMembers.find((m) => m.user_id === user.id) || typedMembers[0];
  const partner = typedMembers.find((m) => m.user_id !== user.id) || null;
  const todayDate = getLocalDateString(room.timezone || 'Asia/Manila');
  const { data: promptData } = await supabase.rpc('get_daily_prompt_state', {
    p_date: todayDate,
  });

  const savedConfig = normalizeWidgetCardConfig(tokenRow?.config);
  const mergedConfig = normalizeWidgetCardConfig({
    ...savedConfig,
    ...(queryOverrides.size ? { size: queryOverrides.size } : {}),
    ...(queryOverrides.theme ? { theme: queryOverrides.theme } : {}),
    ...(queryOverrides.show ? { show: queryOverrides.show } : {}),
  });

  return {
    ok: true,
    data: {
      snapshot: buildSanitizedWidgetSnapshot({
        room: room as Room,
        me,
        partner,
        prompt: (promptData as DailyPromptState | null) || null,
      }),
      config: mergedConfig,
    },
  };
}