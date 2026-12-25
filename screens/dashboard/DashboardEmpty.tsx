import Link from 'next/link'
import { BarChart3, BellRing, Repeat } from 'lucide-react'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { NewAccountButton } from '@domains/account/create-account/NewAccountButton'
import { DashboardMarkets } from '@screens/dashboard/DashboardMarkets'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'

interface Props {
  initialWeekStartDate: string
  initialToday: string
  isAuthenticated: boolean
}

// 비회원 소개 카드의 핵심 기능 3가지 — 로그인 없이 볼 수 있는 시장 패널 위에서 "무엇을 하는 서비스인지"만 답한다
const INTRO_FEATURES = [
  { icon: Repeat, title: '전략 자동 실행', desc: '분할매매 전략을 정하면 증권사 API로 매일 주문을 넣습니다.' },
  { icon: BellRing, title: '체결 알림', desc: '브라우저 푸시나 텔레그램으로 체결 내역을 바로 받습니다.' },
  { icon: BarChart3, title: '성과 통계', desc: '사이클별 수익과 벤치마크 대비 성과를 한눈에 봅니다.' },
] as const

const NOTIFICATION_CARD = {
  title: '매매 알림 받기',
  desc: '알림을 켜면 체결 내역을 브라우저 푸시나 텔레그램으로 바로 받습니다.',
  cta: '알림 설정하기',
  href: '/settings',
}

// 첫 방문 안내 카드 — PC·모바일이 같은 마크업 한 벌을 쓴다(문구가 화면 폭마다 갈라지지 않게)
function GuestIntroCard() {
  return (
    <section aria-labelledby="dashboard-intro-title" className="rounded-xl border border-rose-200 bg-brand-soft p-5 mb-4">
      <SectionTitle id="dashboard-intro-title">해외주식 분할매매를 증권사 API로 자동 실행합니다</SectionTitle>
      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {INTRO_FEATURES.map(({ icon: Icon, title, desc }) => (
          <li key={title} className="flex gap-2.5">
            <Icon className="mt-0.5 size-4 shrink-0 text-brand-fg-soft" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
            </div>
          </li>
        ))}
      </ul>
      <Link
        href="/login?next=/dashboard"
        className={cn(buttonVariants({ variant: 'brand', size: 'form' }), 'mt-5 w-full sm:w-auto')}
      >
        로그인하고 시작하기
      </Link>
    </section>
  )
}

// 계좌 0개 회원 — 같은 행위는 한 용어로(제목 "첫 계좌 등록", 버튼 "계좌 등록하기")
function FirstAccountCards() {
  return (
    <div className="grid gap-4 mb-4 lg:grid-cols-2">
      <div className="rounded-xl border border-rose-200 bg-brand-soft p-5 flex flex-col">
        <SectionTitle className="mb-1.5">첫 계좌 등록</SectionTitle>
        <p className="text-sm text-muted-foreground leading-relaxed mb-4 flex-1">
          증권사 API 키를 연결하면 분할매매 자동화가 시작됩니다.
        </p>
        <NewAccountButton className="w-full sm:w-auto sm:self-start">계좌 등록하기</NewAccountButton>
      </div>
      <Surface size="compact" className="flex flex-col">
        <SectionTitle className="mb-1.5">{NOTIFICATION_CARD.title}</SectionTitle>
        <p className="text-sm text-muted-foreground leading-relaxed mb-4 flex-1">{NOTIFICATION_CARD.desc}</p>
        <Link
          href={NOTIFICATION_CARD.href}
          className="text-sm font-bold text-brand-fg-soft underline-offset-4 hover:underline self-start"
        >
          {NOTIFICATION_CARD.cta} →
        </Link>
      </Surface>
    </div>
  )
}

// 비회원과 계좌 0개 회원이 함께 쓴다 — 비회원에게는 로그인 벽으로 끝나는 "계좌 등록"·"알림 설정" 대신 서비스 소개를 보인다
export function DashboardEmpty({ initialWeekStartDate, initialToday, isAuthenticated }: Props) {
  return (
    <>
      <PageHeader eyebrow="대시보드" title="개요" className="hidden lg:block" />
      <h1 className="sr-only lg:hidden">개요</h1>
      {isAuthenticated ? <FirstAccountCards /> : <GuestIntroCard />}
      <DashboardMarkets initialWeekStartDate={initialWeekStartDate} initialToday={initialToday} isAuthenticated={isAuthenticated} />
    </>
  )
}
