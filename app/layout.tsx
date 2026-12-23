import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Toaster } from "@/components/ui/sonner";
import { GlobalErrorReporter } from '@shared/lib/error-report/GlobalErrorReporter'
import { Providers } from '@shared/providers/Providers'
import { NONCE_HEADER } from '@shared/lib/csp'
import { TITLE_TEMPLATE } from '@shared/lib/metadata'
import "./globals.css";
import { FONT_VARIABLES } from '@shared/lib/fonts'
import { THEME_COLOR } from '@shared/lib/themeColor'

export const metadata: Metadata = {
  // 하위 화면은 title에 이름만 쓴다 — 접미사는 TITLE_TEMPLATE이 붙인다
  title: { template: TITLE_TEMPLATE, default: 'KISTA' },
  description: 'Key Investment Strategy & Trading Automation (핵심 투자 전략 및 매매 자동화)',
  manifest: '/manifest.webmanifest',
  icons: {
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'KISTA',
  },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  // 브라우저 상단 바·PWA 창 색을 화면 배경(globals.css --background)에 맞춘다 — 다크 사용자에게 밝은 바가 뜨지 않게.
  // 앱 안에서 고른 테마는 ThemeColorSync(Providers)가 이 meta를 덮어 맞춘다
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: THEME_COLOR.light },
    { media: '(prefers-color-scheme: dark)', color: THEME_COLOR.dark },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // nonce는 요청마다 달라 모든 화면이 동적 렌더된다
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined
  return (
    <html lang="ko" suppressHydrationWarning className={FONT_VARIABLES}>
      <body className="antialiased">
        <Providers nonce={nonce}>
          <GlobalErrorReporter />
          {children}
          <Toaster richColors position="top-right" />
        </Providers>
      </body>
    </html>
  );
}
