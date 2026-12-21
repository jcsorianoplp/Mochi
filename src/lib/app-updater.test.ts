import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  downloadAndInstallAndroidUpdate,
  getInstalledAndroidVersion,
  hasNativeAndroidUpdater,
  hasSigningKeyMismatch,
  isUpdateAvailable,
} from './app-updater';

describe('app updater helpers', () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('compares installed and latest versionCode accurately', () => {
    expect(
      isUpdateAvailable(3, {
        available: true,
        versionCode: 4,
        versionName: '1.0.4',
        releaseNotes: 'New widget update',
        publishedAt: '2026-12-13T10:00:00Z',
        downloadUrl: 'https://example.com/mochi.apk',
      })
    ).toBe(true);

    expect(
      isUpdateAvailable(4, {
        available: true,
        versionCode: 4,
        versionName: '1.0.4',
        releaseNotes: '',
        publishedAt: '2026-12-13T10:00:00Z',
        downloadUrl: 'https://example.com/mochi.apk',
      })
    ).toBe(false);

    expect(
      isUpdateAvailable(1, {
        available: true,
        versionCode: 2,
        versionName: '1.0.2',
        releaseNotes: '',
        publishedAt: null,
        downloadUrl: null,
      })
    ).toBe(false);
  });

  it('invokes Capacitor MochiUpdater plugin when present', async () => {
    const getAppVersion = vi.fn().mockResolvedValue({
      versionCode: 2,
      versionName: '1.0.2',
      canInstallPackages: true,
    });
    const downloadAndInstall = vi
      .fn()
      .mockResolvedValue({ status: 'installer_opened' });

    (globalThis as { window?: unknown }).window = {
      Capacitor: {
        Plugins: {
          MochiUpdater: {
            getAppVersion,
            downloadAndInstall,
            openInstallPermissionSettings: vi.fn(),
          },
        },
      },
    };

    expect(hasNativeAndroidUpdater()).toBe(true);
    expect(await getInstalledAndroidVersion()).toEqual({
      versionCode: 2,
      versionName: '1.0.2',
      canInstallPackages: true,
    });
    expect(
      await downloadAndInstallAndroidUpdate('https://signed.example/mochi.apk')
    ).toEqual({ status: 'installer_opened' });
  });

  it('detects APK signing certificate mismatches cleanly', () => {
    const installed = {
      versionCode: 5,
      versionName: '1.0.5',
      canInstallPackages: true,
      signingCertSha256: 'aaaa1111',
    };
    const sameKeyLatest = {
      available: true,
      versionCode: 10,
      versionName: '1.0.10',
      releaseNotes: '',
      publishedAt: null,
      downloadUrl: 'https://example.com/mochi.apk',
      signingCertSha256: 'AAAA1111',
    };
    const diffKeyLatest = {
      ...sameKeyLatest,
      signingCertSha256: 'bbbb2222',
    };

    expect(hasSigningKeyMismatch(installed, sameKeyLatest)).toBe(false);
    expect(hasSigningKeyMismatch(installed, diffKeyLatest)).toBe(true);
    expect(hasSigningKeyMismatch({ ...installed, signingCertSha256: '' }, diffKeyLatest)).toBe(false);
    expect(hasSigningKeyMismatch(installed, { ...diffKeyLatest, signingCertSha256: null })).toBe(false);
  });
});