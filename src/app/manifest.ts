import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Mochi — For Two',
    short_name: 'Mochi',
    description:
      'Private home-screen ping board, live shared doodle sticky note, pinned mini-note, and daily 1-question check-in for two.',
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
        name: 'Draw Sticky Note',
        short_name: 'Draw',
        description: 'Open the shared doodle sticky note in Draw mode',
        url: '/?action=draw',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Pinned Mini-Note',
        short_name: 'Note',
        description: 'Quickly edit your shared Pinned Mini-Note',
        url: '/?action=note',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: "Today's Question",
        short_name: 'Question',
        description: 'Answer your daily check-in question',
        url: '/?action=prompt',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}