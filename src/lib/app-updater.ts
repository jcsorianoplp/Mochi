export interface InstalledAppVersion {
  versionCode: number;
  versionName: string;
  canInstallPackages: boolean;
  signingCertSha256?: string;
}

export interface LatestAppRelease {
  available: boolean;
  versionCode: number;
  versionName: string | null;
  releaseNotes: string;
  publishedAt: string | null;
  downloadUrl: string | null;
  signedRelease?: boolean;
  signingCertSha256?: string | null;
}

export interface DownloadProgressPayload {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface InstallUpdateResult {
  status: 'installer_opened' | 'needs_permission' | 'error' | 'unavailable';
  message?: string;
}

interface PluginListenerHandle {
  remove: () => Promise<void> | void;
}

interface MochiUpdaterPlugin {
  getAppVersion(): Promise<InstalledAppVersion>;
  openInstallPermissionSettings(): Promise<{ opened: boolean }>;
  downloadAndInstall(options: { downloadUrl: string }): Promise<InstallUpdateResult>;
  addListener?(
    eventName: 'updateDownloadProgress',
    listener: (payload: DownloadProgressPayload) => void
  ): Promise<PluginListenerHandle> | PluginListenerHandle;
}

interface CapacitorUpdaterWindow {
  Capacitor?: {
    Plugins?: {
      MochiUpdater?: MochiUpdaterPlugin;
    };
  };
}

function getUpdaterPlugin(): MochiUpdaterPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as CapacitorUpdaterWindow).Capacitor;
  return cap?.Plugins?.MochiUpdater || null;
}

export function hasNativeAndroidUpdater(): boolean {
  return Boolean(getUpdaterPlugin());
}

export function isUpdateAvailable(
  installedVersionCode: number,
  latest: LatestAppRelease | null
): boolean {
  if (!latest || !latest.available || !latest.downloadUrl) return false;
  return latest.versionCode > installedVersionCode;
}

export function hasSigningKeyMismatch(
  installed: InstalledAppVersion | null,
  latest: LatestAppRelease | null
): boolean {
  const installedFp = installed?.signingCertSha256?.trim().replace(/:/g, '').toLowerCase();
  const latestFp = latest?.signingCertSha256?.trim().replace(/:/g, '').toLowerCase();
  if (!installedFp || !latestFp) return false;
  return installedFp !== latestFp;
}

export async function getInstalledAndroidVersion(): Promise<InstalledAppVersion | null> {
  const plugin = getUpdaterPlugin();
  if (!plugin) return null;
  try {
    return await plugin.getAppVersion();
  } catch {
    return null;
  }
}

export async function fetchLatestAndroidRelease(): Promise<LatestAppRelease | null> {
  try {
    const res = await fetch('/api/app-update', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as LatestAppRelease;
  } catch {
    return null;
  }
}

export async function downloadAndInstallAndroidUpdate(
  downloadUrl: string
): Promise<InstallUpdateResult> {
  const plugin = getUpdaterPlugin();
  if (!plugin) {
    return { status: 'unavailable', message: 'Native Android updater unavailable.' };
  }
  try {
    return await plugin.downloadAndInstall({ downloadUrl });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Download failed.',
    };
  }
}

export async function openAndroidInstallSettings(): Promise<boolean> {
  const plugin = getUpdaterPlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.openInstallPermissionSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function subscribeUpdateDownloadProgress(
  onProgress: (payload: DownloadProgressPayload) => void
): Promise<() => void> {
  const plugin = getUpdaterPlugin();
  if (!plugin?.addListener) return () => {};
  try {
    const handle = await plugin.addListener('updateDownloadProgress', onProgress);
    return () => {
      try {
        void handle.remove();
      } catch {
        // Ignore cleanup errors
      }
    };
  } catch {
    return () => {};
  }
}