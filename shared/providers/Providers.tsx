'use client'

import { ThemeProvider } from 'next-themes'
import { QueryProvider } from './QueryProvider'
import { ThemeColorSync } from './ThemeColorSync'

/** nonce — next-themes가 첫 페인트 전에 실행하는 인라인 스크립트용 */
export function Providers({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
  return (
    <QueryProvider>
      <ThemeProvider nonce={nonce} attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <ThemeColorSync />
        {children}
      </ThemeProvider>
    </QueryProvider>
  )
}
