import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MochiBoard, type ShortcutAction } from '@/components/MochiBoard';
import type {
  AnniversaryLetter,
  CanvasState,
  DoodleArchiveItem,
  Room,
  RoomMember,
  SharedTask,
  StatusPreset,
} from '@/types/mochi';

export const dynamic = 'force-dynamic';

const VALID_ACTIONS: ShortcutAction[] = ['ping', 'draw', 'note', 'tasks', 'widgets', 'letter'];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string; action?: string; enable_push?: string }>;
}) {
  const params = await searchParams;
  const initialEnablePush = params.enable_push === '1';

  const initialAction = VALID_ACTIONS.includes(params.action as ShortcutAction)
    ? (params.action as ShortcutAction)
    : undefined;

  if (params.demo === '1') {
    return <MochiBoard demoMode initialAction={initialAction} />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(
      initialEnablePush
        ? `/login?next=${encodeURIComponent('/?enable_push=1')}`
        : '/login'
    );
  }

  const { data: myMember } = await supabase
    .from('room_members')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!myMember) {
    redirect('/onboarding');
  }

  const [
    { data: room },
    { data: members },
    { data: presets },
    { data: canvas },
    { data: archive },
    { data: tasks },
    { data: letters },
  ] = await Promise.all([
    supabase.from('rooms').select('*').eq('id', myMember.room_id).single(),
    supabase.from('room_members').select('*').eq('room_id', myMember.room_id),
    supabase
      .from('status_presets')
      .select('*')
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true }),
    supabase.from('canvas_state').select('*').eq('room_id', myMember.room_id).single(),
    supabase
      .from('doodle_archive')
      .select('*')
      .eq('room_id', myMember.room_id)
      .order('created_at', { ascending: false })
      .limit(24),
    supabase
      .from('shared_tasks')
      .select('*')
      .eq('room_id', myMember.room_id)
      .order('completed', { ascending: true })
      .order('due_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(60),
    supabase
      .from('anniversary_letters')
      .select('*')
      .eq('room_id', myMember.room_id)
      .order('sent_at', { ascending: false })
      .limit(50),
  ]);

  if (!room) {
    redirect('/onboarding');
  }

  const typedRoom = room as Room;
  const typedMembers = (members || []) as RoomMember[];
  const me = typedMembers.find((m) => m.user_id === user.id) || (myMember as RoomMember);
  const partner = typedMembers.find((m) => m.user_id !== user.id) || null;

  const typedCanvas: CanvasState = (canvas as CanvasState) || {
    room_id: typedRoom.id,
    strokes: [],
    stickers: [],
    paper_color: '#FFFDF5',
    updated_by: null,
    updated_at: new Date().toISOString(),
  };

  return (
    <MochiBoard
      initialAction={initialAction}
      initialEnablePush={initialEnablePush}
      initialRoom={typedRoom}
      initialMe={me}
      initialPartner={partner}
      initialPresets={(presets || []) as StatusPreset[]}
      initialCanvas={typedCanvas}
      initialArchive={(archive || []) as DoodleArchiveItem[]}
      initialTasks={(tasks || []) as SharedTask[]}
      initialLetters={(letters || []) as AnniversaryLetter[]}
    />
  );
}