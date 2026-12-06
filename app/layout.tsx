import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/sonner";
import { GlobalErrorReporter } from '@domains/admin/error-log/ui/GlobalErrorReporter'
import { Providers } from '@shared/providers/Providers'
import { TITLE_TEMPLATE } from '@shared/lib/metadata'
import "./globals.css";
import { FONT_VARIABLES } from '@shared/lib/fonts'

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
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning className={FONT_VARIABLES}>
      <body className="antialiased">
        <Providers>
          <GlobalErrorReporter />
          {children}
          <Toaster richColors position="top-right" />
        </Providers>
      </body>
    </html>
  );
}
