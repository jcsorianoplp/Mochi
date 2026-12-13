import { ImageResponse } from 'next/og';
import { resolveWidgetRequest } from '@/lib/widget-resolver';
import { BOARD_THEME_META } from '@/lib/widgets';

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
    snapshot.miniNote?.text || 'Tap Mochi to pin a cozy mini-note together';
  const promptStatus = snapshot.dailyPrompt
    ? snapshot.dailyPrompt.revealed
      ? 'Both answers unlocked!'
      : snapshot.dailyPrompt.partnerAnswered && !snapshot.dailyPrompt.myAnswered
      ? `${partnerName} replied — your turn!`
      : snapshot.dailyPrompt.myAnswered
      ? `Waiting for ${partnerName}...`
      : "Today's check-in is ready"
    : "Open Mochi for today's check-in";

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
          padding: isSmall ? '28px' : '30px 34px',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Row: Brand + Badge */}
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
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#7C726A', textTransform: 'uppercase' }}>
              PINNED MINI-NOTE
            </span>
            <span style={{ fontSize: isSmall ? '22px' : '26px', fontWeight: 700, lineHeight: 1.3 }}>
              {noteText}
            </span>
          </div>
        ) : config.show === 'prompt' ? (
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
              TODAY&apos;S QUESTION
            </span>
            <span style={{ fontSize: isSmall ? '20px' : '24px', fontWeight: 700, lineHeight: 1.3 }}>
              {snapshot.dailyPrompt?.question || 'Check in together on Mochi'}
            </span>
            <span style={{ fontSize: '14px', color: '#7C726A' }}>{promptStatus}</span>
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
                padding: '16px',
                gap: '4px',
              }}
            >
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#7C726A' }}>
                {partnerName}
              </span>
              <span style={{ fontSize: '21px', fontWeight: 800 }}>
                {partnerStatus}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: '#FFFDF9',
                border: '2px solid #EAE2D6',
                borderRadius: '20px',
                padding: '14px 16px',
                gap: '4px',
              }}
            >
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#7C726A' }}>
                PINNED NOTE
              </span>
              <span style={{ fontSize: '16px', fontWeight: 600, lineHeight: 1.3 }}>
                {noteText.slice(0, 80)}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '16px', width: '100%' }}>
            <div
              style={{
                flex: 1,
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
              <span style={{ fontSize: '24px', fontWeight: 800, marginTop: '6px' }}>
                {partnerStatus}
              </span>
              <span style={{ fontSize: '13px', color: '#7C726A', marginTop: '10px' }}>
                You: {snapshot.me.statusEmoji} {snapshot.me.statusLabel}
              </span>
            </div>
            <div
              style={{
                flex: 1,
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
                PINNED MINI-NOTE
              </span>
              <span style={{ fontSize: '18px', fontWeight: 700, lineHeight: 1.3, marginTop: '6px' }}>
                {noteText.slice(0, 96)}
              </span>
              <span style={{ fontSize: '12px', color: '#B84A5B', marginTop: '10px' }}>
                {promptStatus}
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
        'Cache-Control': 'private, max-age=60',
      },
    }
  );
}