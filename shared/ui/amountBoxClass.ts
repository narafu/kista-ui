// 단위를 품은 숫자 입력 상자(AmountInput·SeedAmountInput) — 테두리·포커스·오류 표시를 공용 Input과 같게 맞춘다.
// 오류는 안쪽 입력의 aria-invalid를 따라간다(표시와 스크린리더가 어긋나지 않게). 비활성 칸도 오류면 빨간 테두리는 남는다
export const AMOUNT_BOX_CLASS = [
  'flex h-11 min-w-0 items-center gap-1.5 rounded-lg border border-border-input bg-card px-3 transition-[border-color,box-shadow] duration-150',
  'focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
  'has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20',
  'dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40',
  'has-disabled:opacity-50',
].join(' ')

export const AMOUNT_UNIT_CLASS = 'shrink-0 text-xs font-semibold text-muted-foreground'
