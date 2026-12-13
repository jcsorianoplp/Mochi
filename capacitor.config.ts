import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl =
  process.env.CAPACITOR_SERVER_URL || 'https://mochi-six-kohl.vercel.app';

const config: CapacitorConfig = {
  appId: 'app.mochi.fortwo',
  appName: 'Mochi',
  webDir: 'mobile-fallback',
  server: {
    url: serverUrl,
    cleartext: false,
    errorPath: 'index.html',
    allowNavigation: [
      'mochi-six-kohl.vercel.app',
      '*.vercel.app',
      'bouhdeffkjuthjjggtoi.supabase.co',
    ],
  },
  android: {
    backgroundColor: '#FAF7F2',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;