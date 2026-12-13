import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Mochi — For Two',
    short_name: 'Mochi',
    description:
      'Private home-screen ping board, shared note, live doodle sticky note, and shared task tracker for two.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#FAF7F2',
    theme_color: '#FAF7F2',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Send Ping',
        short_name: 'Ping',
        description: 'Send a Thinking of You haptic ping',
        url: '/?action=ping',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Shared Note',
        short_name: 'Note',
        description: 'Post a note to your partner notification & phone widget',
        url: '/?action=note',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Draw Sticky Note',
        short_name: 'Draw',
        description: 'Open the shared doodle sticky note in Draw mode',
        url: '/?action=draw',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Task Tracker',
        short_name: 'Tasks',
        description: 'View or add shared tasks and reminders',
        url: '/?action=tasks',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}