import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const GITHUB_RELEASE_BASE =
  'https://github.com/jcsorianoplp/Mochi/releases/download/android-latest';

interface ReleasePayload {
  available: boolean;
  versionCode: number;
  versionName: string | null;
  releaseNotes: string;
  publishedAt: string | null;
  downloadUrl: string | null;
  signedRelease?: boolean;
  signingCertSha256?: string | null;
}

async function fetchPublicGithubRelease(): Promise<ReleasePayload | null> {
  try {
    const res = await fetch(`${GITHUB_RELEASE_BASE}/version.json`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      versionCode?: number;
      versionName?: string;
      releaseNotes?: string;
      publishedAt?: string;
      signedRelease?: boolean;
      signingCertSha256?: string | null;
    };
    const versionCode = Number(data.versionCode || 0);
    if (!Number.isFinite(versionCode) || versionCode <= 0) return null;

    return {
      available: true,
      versionCode,
      versionName: data.versionName || `1.0.${versionCode}`,
      releaseNotes: data.releaseNotes || 'Latest Mochi Android update',
      publishedAt: data.publishedAt || null,
      downloadUrl: `${GITHUB_RELEASE_BASE}/Mochi-android.apk`,
      signedRelease: Boolean(data.signedRelease),
      signingCertSha256:
        typeof data.signingCertSha256 === 'string' && data.signingCertSha256.trim()
          ? data.signingCertSha256.trim().toLowerCase()
          : null,
    };
  } catch {
    return null;
  }
}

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

    const { data: latest } = await supabase
      .from('app_releases')
      .select('version_code, version_name, apk_path, release_notes, created_at')
      .eq('platform', 'android')
      .order('version_code', { ascending: false })
      .limit(1)
      .maybeSingle();

    let supabaseRelease: ReleasePayload | null = null;
    if (latest) {
      const { data: signed } = await supabase.storage
        .from('mochi-releases')
        .createSignedUrl(latest.apk_path, 600);

      if (signed?.signedUrl) {
        supabaseRelease = {
          available: true,
          versionCode: latest.version_code,
          versionName: latest.version_name,
          releaseNotes: latest.release_notes || 'Bug fixes and improvements',
          publishedAt: latest.created_at,
          downloadUrl: signed.signedUrl,
          signedRelease: false,
          signingCertSha256: null,
        };
      }
    }

    const githubRelease = await fetchPublicGithubRelease();

    // Pick whichever source has the higher versionCode
    const best =
      supabaseRelease && githubRelease
        ? supabaseRelease.versionCode >= githubRelease.versionCode
          ? supabaseRelease
          : githubRelease
        : supabaseRelease || githubRelease;

    if (!best) {
      return NextResponse.json(
        {
          available: false,
          versionCode: 0,
          versionName: null,
          releaseNotes: '',
          publishedAt: null,
          downloadUrl: null,
          signedRelease: false,
          signingCertSha256: null,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(best, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to check updates';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}