import { NextResponse } from 'next/server';
import { resolveWidgetRequest } from '@/lib/widget-resolver';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const resolved = await resolveWidgetRequest(request);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    return NextResponse.json(
      {
        ...resolved.data.snapshot,
        config: resolved.data.config,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load widget feed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}