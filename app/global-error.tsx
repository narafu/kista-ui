'use client'

import { ThemeProvider } from 'next-themes'
import { PageErrorBoundary, type ErrorBoundaryProps } from '@screens/error/ErrorBoundary'
import { FONT_VARIABLES } from '@shared/lib/fonts'
import './globals.css'

// Providers(QueryProvider 포함) 대신 ThemeProvider만 — 루트 provider가 터져도 이 화면은 그려져야 한다
// ThemeProvider에 nonce를 넘기지 않는다 — 서버는 빈 껍데기만 보내고 브라우저가 그려, next-themes의 인라인 스크립트가 실행되지 않는다(CSP 위반 없음)
export default function GlobalError(props: ErrorBoundaryProps) {
  return (
    <html lang="ko" suppressHydrationWarning className={FONT_VARIABLES}>
      <body className="antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <PageErrorBoundary {...props} />
        </ThemeProvider>
      </body>
    </html>
  )
}
