import { resolveWidgetRequest } from '@/lib/widget-resolver';
import { buildIcsCalendarFeed } from '@/lib/tasks';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const resolved = await resolveWidgetRequest(request);
  if (!resolved.ok) {
    return new Response(resolved.error, { status: resolved.status });
  }

  const ics = buildIcsCalendarFeed(resolved.data.tasks, resolved.data.snapshot.roomName);

  return new Response(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="mochi-tasks.ics"',
      'Cache-Control': 'private, max-age=300',
    },
  });
}