import type { MetadataRoute } from 'next'
import { THEME_COLOR } from '@shared/lib/themeColor'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'KISTA',
    short_name: 'KISTA',
    description: 'Key Investment Strategy & Trading Automation',
    start_url: '/dashboard',
    display: 'standalone',
    // 설치 앱을 여는 순간의 바탕색. 화면 배경(라이트 --background)과 같게 해 열 때 색이 한 번 바뀌지 않게 한다
    background_color: THEME_COLOR.light,
    theme_color: '#B66951',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
