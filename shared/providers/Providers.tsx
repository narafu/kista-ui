'use client'

import { ThemeProvider } from 'next-themes'
import { QueryProvider } from './QueryProvider'
import { ThemeColorSync } from './ThemeColorSync'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <ThemeColorSync />
        {children}
      </ThemeProvider>
    </QueryProvider>
  )
}
