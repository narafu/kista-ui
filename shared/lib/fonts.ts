import { GeistMono } from 'geist/font/mono'
import localFont from 'next/font/local'

// Bricolage Grotesque 가변 글꼴(latin, wght 600·700 공용 파일)을 저장소에 둔다 — next/font/google은 빌드 때
// Google Fonts를 받아 와, CI에서 받기 실패가 빌드 실패로 번졌다. 라이선스는 font-files/OFL.txt
const bricolageGrotesque = localFont({
  src: './font-files/bricolage-grotesque-latin.woff2',
  weight: '600 700',
  variable: '--font-bricolage',
  display: 'swap',
  // google 버전의 latin 범위를 그대로 — 한글만 있는 글자에서는 이 파일을 받지 않는다
  declarations: [{
    prop: 'unicode-range',
    value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  }],
})

// 루트 레이아웃과 global-error(루트 레이아웃 밖에서 렌더)가 함께 <html>에 붙이는 글꼴 변수
export const FONT_VARIABLES = `${GeistMono.variable} ${bricolageGrotesque.variable}`
