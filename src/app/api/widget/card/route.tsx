import { ImageResponse } from 'next/og';
import { resolveWidgetRequest } from '@/lib/widget-resolver';
import { BOARD_THEME_META } from '@/lib/widgets';
import { formatDueLabel } from '@/lib/tasks';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const resolved = await resolveWidgetRequest(request);
  if (!resolved.ok) {
    return new Response(resolved.error, { status: resolved.status });
  }

  const { snapshot, config } = resolved.data;
  const theme = BOARD_THEME_META[config.theme] || BOARD_THEME_META.classic;
  const isSmall = config.size === 'small';
  const width = isSmall ? 420 : 760;
  const height = isSmall ? 420 : 360;

  const partnerName = snapshot.partner?.displayName || 'Waiting for partner';
  const partnerStatus = snapshot.partner
    ? `${snapshot.partner.statusEmoji} ${snapshot.partner.statusLabel}`
    : 'Share invite code in Mochi';
  const partnerAvatar = snapshot.partner?.avatarEmoji || '🍡';

  const noteText =
    snapshot.miniNote?.text || 'Tap Mochi to leave a Shared Note for your partner';
  const noteAuthor = snapshot.miniNote?.updatedByName
    ? `From ${snapshot.miniNote.updatedByName}`
    : 'Shared Note';

  const nextTaskText = snapshot.nextTask
    ? snapshot.nextTask.title
    : 'All caught up on shared tasks!';
  const nextTaskMeta = snapshot.nextTask
    ? `${formatDueLabel(snapshot.nextTask.dueAt)} · ${snapshot.nextTask.openCount} open`
    : 'Tap to add a task with reminder';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: theme.bg,
          color: '#2D2926',
          padding: isSmall ? '26px' : '28px 32px',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '12px',
                backgroundColor: '#FFFDF9',
                border: '2px solid #EAE2D6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
              }}
            >
              {partnerAvatar}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '18px', fontWeight: 700, color: '#2D2926' }}>
                {snapshot.roomName}
              </span>
              <span style={{ fontSize: '12px', color: '#7C726A' }}>
                {partnerName}
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '6px 14px',
              borderRadius: '999px',
              backgroundColor: theme.accent,
              color: '#2D2926',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            LIVE
          </div>
        </div>

        {/* Center Content */}
        {config.show === 'status' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              backgroundColor: '#FFFDF9',
              border: '2px solid #EAE2D6',
              borderRadius: '24px',
              padding: '22px',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#7C726A', textTransform: 'uppercase' }}>
              {partnerName} RIGHT NOW
            </span>
            <span style={{ fontSize: isSmall ? '28px' : '34px', fontWeight: 800, color: '#2D2926' }}>
              {partnerStatus}
            </span>
            <span style={{ fontSize: '15px', color: '#7C726A' }}>
              You: {snapshot.me.statusEmoji} {snapshot.me.statusLabel}
            </span>
          </div>
        ) : config.show === 'note' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              backgroundColor: '#FFFDF9',
              border: '2px solid #EAE2D6',
              borderRadius: '24px',
              padding: '22px',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#B84A5B', textTransform: 'uppercase' }}>
              📌 {noteAuthor}
            </span>
            <span style={{ fontSize: isSmall ? '22px' : '27px', fontWeight: 700, lineHeight: 1.3 }}>
              {noteText.slice(0, 140)}
            </span>
          </div>
        ) : config.show === 'tasks' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              backgroundColor: '#FFFDF9',
              border: '2px solid #EAE2D6',
              borderRadius: '24px',
              padding: '22px',
            }}
          >
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#2F6F54', textTransform: 'uppercase' }}>
              NEXT SHARED TASK
            </span>
            <span style={{ fontSize: isSmall ? '22px' : '26px', fontWeight: 800, lineHeight: 1.25 }}>
              {nextTaskText.slice(0, 90)}
            </span>
            <span style={{ fontSize: '14px', color: '#7C726A' }}>{nextTaskMeta}</span>
          </div>
        ) : isSmall ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FFFDF9',
                border: '2px solid #EAE2D6',
                borderRadius: '20px',
                padding: '15px 16px',
                gap: '4px',
              }}
            >
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#B84A5B' }}>
                📌 {noteAuthor.toUpperCase()}
              </span>
              <span style={{ fontSize: '18px', fontWeight: 700, lineHeight: 1.25 }}>
                {noteText.slice(0, 72)}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FFFDF9',
                border: '2px solid #EAE2D6',
                borderRadius: '20px',
                padding: '12px 16px',
                gap: '2px',
              }}
            >
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#7C726A' }}>
                {partnerName}
              </span>
              <span style={{ fontSize: '17px', fontWeight: 800 }}>
                {partnerStatus}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '16px', width: '100%' }}>
            <div
              style={{
                flex: 1.15,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                backgroundColor: '#FFFDF9',
                border: '2px solid #EAE2D6',
                borderRadius: '22px',
                padding: '18px 20px',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#B84A5B' }}>
                📌 {noteAuthor.toUpperCase()}
              </span>
              <span style={{ fontSize: '20px', fontWeight: 700, lineHeight: 1.3, marginTop: '6px' }}>
                {noteText.slice(0, 110)}
              </span>
              <span style={{ fontSize: '12px', color: '#7C726A', marginTop: '8px' }}>
                {nextTaskMeta}
              </span>
            </div>
            <div
              style={{
                flex: 0.85,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                backgroundColor: '#FFFDF9',
                border: '2px solid #EAE2D6',
                borderRadius: '22px',
                padding: '18px 20px',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#7C726A' }}>
                {partnerName.toUpperCase()}
              </span>
              <span style={{ fontSize: '23px', fontWeight: 800, marginTop: '6px' }}>
                {partnerStatus}
              </span>
              <span style={{ fontSize: '13px', color: '#7C726A', marginTop: '10px' }}>
                You: {snapshot.me.statusEmoji} {snapshot.me.statusLabel}
              </span>
            </div>
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12px',
            color: '#7C726A',
          }}
        >
          <span>Mochi · For Two</span>
          <span>Tap to open board</span>
        </div>
      </div>
    ),
    {
      width,
      height,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  );
}