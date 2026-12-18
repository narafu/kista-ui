import { cva } from "class-variance-authority"

// 버튼 스타일 SSOT — components/ui/button.tsx도 여기서 import한다(과거 두 파일에 cva가 따로 있어 hover가 어긋났었다).
// shadcn CLI로 button을 다시 add하면 아래 커스텀 variant(brand/brand-soft)·size(form)가 덮어쓰이니 주의.

// aria-disabled:opacity-50 — focusableWhenDisabled·처리 중 트리거는 native disabled 없이 aria-disabled만 붙는다
export const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // hover는 투명도 대신 전경색 쪽으로 섞는다 — bg-primary/80은 흰 글자 대비가 3.5:1로 떨어짐(a11y-check)
        default: "bg-primary text-primary-foreground hover:bg-[color-mix(in_oklch,var(--primary),var(--foreground)_12%)]",
        // 테두리가 버튼의 윤곽이라 --border(1.27:1)로는 흰 배경에서 거의 안 보인다 — 입력칸 경계 토큰의 70%(약 2.1:1)
        outline:
          "border-border-input/70 bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
        // 화면(탭)당 유일한 최상위 등록/실행 CTA 전용 — 기준은 docs/agents/ui.md "공용 UI 사용 규칙"의 버튼
        // 다크 --rose-500·700(#C77F63·#D6A98E)은 흰 글자 대비 2.1~3.2라 어두운 배경색 글자(5.8~8.7). hover는 투명도 대신 명도
        brand:
          "bg-gradient-to-br from-rose-500 to-rose-700 font-semibold text-white dark:text-background shadow-[0_1px_4px_rgba(225,29,72,0.30)] hover:brightness-95",
        // 설정 화면 CRUD 리스트의 "항목 추가"류 2단계 CTA. --rose-*·--brand-fg-soft는 다크모드 오버라이드 있음(globals.css)
        "brand-soft":
          "border-rose-200 bg-rose-50 font-semibold text-brand-fg-soft hover:border-rose-300 hover:bg-rose-100",
      },
      // 모바일(lg 미만)은 손가락으로 누르므로 시각 높이와 별개로 min-h를 40px(xs는 36px)까지 올린다.
      // h가 아니라 min-h라서 호출부가 h-11·h-12처럼 더 크게 준 높이는 그대로 둔다
      size: {
        default:
          "h-8 max-lg:min-h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 max-lg:min-h-9 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 max-lg:min-h-10 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 max-lg:min-h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8 max-lg:min-h-10 max-lg:min-w-10",
        "icon-xs":
          "size-6 max-lg:min-h-9 max-lg:min-w-9 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 max-lg:min-h-10 max-lg:min-w-10 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9 max-lg:min-h-10 max-lg:min-w-10",
        // 폼 하단 제출/취소 행·단독 주요 버튼 표준 높이
        form: "h-12 gap-2 px-4",
        // PageHeader 우측 등 헤더 CTA(brand variant와 함께)
        cta: "h-8 max-lg:min-h-10 gap-1.5 rounded-md px-3 text-xs",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)
