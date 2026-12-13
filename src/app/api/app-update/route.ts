import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: latest, error } = await supabase
      .from('app_releases')
      .select('version_code, version_name, apk_path, release_notes, created_at')
      .eq('platform', 'android')
      .order('version_code', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!latest) {
      return NextResponse.json(
        {
          available: false,
          versionCode: 0,
          versionName: null,
          releaseNotes: '',
          publishedAt: null,
          downloadUrl: null,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const { data: signed, error: signError } = await supabase.storage
      .from('mochi-releases')
      .createSignedUrl(latest.apk_path, 600);

    if (signError || !signed?.signedUrl) {
      return NextResponse.json(
        {
          available: false,
          versionCode: latest.version_code,
          versionName: latest.version_name,
          releaseNotes: latest.release_notes || '',
          publishedAt: latest.created_at,
          downloadUrl: null,
          error: 'Could not sign APK download URL',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        available: true,
        versionCode: latest.version_code,
        versionName: latest.version_name,
        releaseNotes: latest.release_notes || 'Bug fixes and improvements',
        publishedAt: latest.created_at,
        downloadUrl: signed.signedUrl,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to check updates';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}