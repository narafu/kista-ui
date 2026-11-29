import { GeistMono } from 'geist/font/mono'
import { Bricolage_Grotesque } from 'next/font/google'

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-bricolage',
  display: 'swap',
})

// 루트 레이아웃과 global-error(루트 레이아웃 밖에서 렌더)가 함께 <html>에 붙이는 글꼴 변수
export const FONT_VARIABLES = `${GeistMono.variable} ${bricolageGrotesque.variable}`
