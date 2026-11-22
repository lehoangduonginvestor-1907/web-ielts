import type { MetadataRoute } from 'next';

// Cho phép "Cài đặt ứng dụng" trên Android / Chrome, để thông báo nhắc học hiện như app thật
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SealIELTS — IELTS Self-Study',
    short_name: 'SealIELTS',
    description: 'IELTS self-study with daily streak reminders.',
    start_url: '/',
    display: 'standalone',
    background_color: '#faf5ee',
    theme_color: '#faf5ee',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
