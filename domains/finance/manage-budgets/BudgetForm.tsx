'use client'

import { useEffect } from 'react'
import { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { $api } from '@shared/api/client'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { InputWithUnit } from '@shared/ui/InputUnitSuffix'
import { ShareToGroupSwitch } from '@domains/finance/ui/ShareToGroupSwitch'
import { CascadingCategorySelect } from '@domains/finance/ui/CascadingCategorySelect'
import { selectAllOnFocus } from '@shared/ui/select-all-on-focus'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { digitsOnly, fmtYearMonthKo, formatAmountDisplay, todayKst } from '@shared/lib/format'
import { monthEndDate, monthStartDate } from '@domains/finance/lib/period'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { useCategoryPathState } from '@domains/finance/hooks/useCategoryPathState'
import type { FinanceBudget, FinanceBudgetRequest, FinanceCategory } from '@domains/finance/model/types'
import type { FlowType } from '@domains/finance/lib/budgetRoutes'

// 조회 전 categoryTree 참조를 고정한다(useCategoryPathState 의존성)
const EMPTY_CATEGORIES: FinanceCategory[] = []

// 금액은 입력 중 콤마 표시를 위해 숫자 문자열로 들고 있다가 제출 때 Number로 바꾼다
const schema = z.object({
  // 카테고리는 RHF 밖 계단식 상태(useCategoryPathState)를 미러링한다 — 요청 바디는 path 상태에서 만든다
  categoryId: z.string().min(1, '카테고리를 선택하세요.'),
  // 예산은 월 단위다 — 시작 월(YYYY-MM)은 그 달 1일, 종료 월은 그 달 말일로 보낸다(서버도 월 1일·말일만 받는다).
  // 종료 월 ''은 무기한
  applyStartMonth: z.string().min(1, '적용 시작 월을 선택하세요.'),
  applyEndMonth: z.string(),
  // amount<=0은 값이 없는 것으로 취급한다 — 0원 예산은 제출할 수 없다
  amount: z.string().min(1, '금액을 입력하세요.').refine((v) => Number(v) > 0, '0보다 큰 금액을 입력하세요.'),
  shareToGroup: z.boolean(),
})

interface Props {
  type: FlowType
  initial?: FinanceBudget
  // 예산 복제 전용 — initial과 달리 id를 갖지 않아 항상 create 모드로 제출된다. 카테고리·금액·
  // 적용기간까지 전부 그대로 프리필한다("복사"는 말 그대로 복사, 필요한 값은 사용자가 직접 수정).
  // 같은 카테고리에 기간이 겹치는 예산이 있으면 서버가 앞쪽 예산을 줄이거나(새 예산 시작 전날까지) 409로 거부한다
  // (BudgetFormDialog 안내 문구) — 원본 기간 그대로면 원본이 감싸는 경우라 거부된다.
  duplicateFrom?: Pick<FinanceBudget, 'categoryId' | 'amount' | 'applyStartDate' | 'applyEndDate'>
  // 예산 미설정 카테고리 빠른 등록 — 카테고리만 프리필하는 일반 추가(복제 아님).
  defaultCategoryId?: string
  // 취소·제출 성공 때 부른다 — FormDialog의 close를 그대로 넘긴다
  onDone: () => void
}

// 월 선택 범위 — 과거는 YearMonthSelect 기본(15년), 미래는 올해부터 5년. 현재 값은 범위 밖이어도 항상 포함된다
const FUTURE_YEARS = 5

// 제목·설명은 렌더하지 않는다 — 호출부 FormDialog가 맡는다.
export function BudgetForm({ type, initial, duplicateFrom, defaultCategoryId, onDone }: Props) {
  const categoryTree = $api.useQuery('get', '/api/finance/categories', { params: { query: { type } } }).data?.items ?? EMPTY_CATEGORIES

  const mode = initial ? 'edit' : 'create'
  const seed = initial ?? duplicateFrom

  // 카테고리 계단식 선택은 RHF 밖 상태다 — 제출 때 toPayload가 현재 categoryId를 읽는다
  const { selectedPath, setSelectedPath, cascadeLevels, categoryId } = useCategoryPathState(categoryTree, seed?.categoryId ?? defaultCategoryId)

  // 그룹 소속일 때만 노출, 기본값 켜짐(그룹 저장 우선) — 수정 모드는 groupId가 이미 고정돼 있어 대상 아님.
  const canShareToGroup = useCanShareToGroup()
  const createMutation = $api.useMutation('post', '/api/finance/budgets')
  const updateMutation = $api.useMutation('put', '/api/finance/budgets/{id}')
  const mutation = eitherMutation(
    !!initial,
    createMutation, ({ body, shareToGroup }: { body: FinanceBudgetRequest; shareToGroup: boolean }) => ({ body, params: { query: shareToGroup ? { shareToGroup: true } : undefined } }),
    updateMutation, ({ body }) => ({ body, params: { path: { id: initial?.id ?? '' } } }),
  )

  const today = todayKst()
  const form = useAppForm({
    schema,
    defaultValues: {
      categoryId,
      // 월 예산이라 신규 등록은 이번 달을 기본 시작 월로 둔다. 예전에 월 중간 날짜로 저장된 예산은 그 달로 맞춰 보인다
      applyStartMonth: seed?.applyStartDate?.slice(0, 7) || today.slice(0, 7),
      applyEndMonth: seed?.applyEndDate?.slice(0, 7) ?? '',
      // amount<=0은 값이 없는 것으로 취급한다 — 0원 예산은 제출할 수 없다(zod).
      amount: seed && seed.amount > 0 ? String(seed.amount) : '',
      shareToGroup: true,
    },
    mutation,
    toPayload: (v) => {
      const payload: FinanceBudgetRequest = {
        categoryId,
        applyStartDate: monthStartDate(v.applyStartMonth),
        applyEndDate: v.applyEndMonth ? monthEndDate(v.applyEndMonth) : undefined,
        amount: Number(v.amount),
      }
      return { body: payload, shareToGroup: canShareToGroup && v.shareToGroup }
    },
    successMessage: mode === 'edit' ? '예산을 수정했습니다' : '예산을 추가했습니다',
    onDone,
  })

  const applyStartMonth = form.watch('applyStartMonth')
  const applyEndMonth = form.watch('applyEndMonth')
  const unbounded = applyEndMonth === ''
  const currentYear = Number(today.slice(0, 4))
  // 종료 월은 시작 월보다 앞설 수 없게 고를 때 맞춘다(시작을 종료 뒤로 옮기면 종료도 따라온다)
  function changeStartMonth(month: string) {
    form.setValue('applyStartMonth', month, { shouldDirty: true })
    if (applyEndMonth !== '' && applyEndMonth < month) form.setValue('applyEndMonth', month, { shouldDirty: true })
  }
  function changeEndMonth(month: string) {
    form.setValue('applyEndMonth', month < applyStartMonth ? applyStartMonth : month, { shouldDirty: true })
  }
  const periodSummary = `${fmtYearMonthKo(applyStartMonth)} 1일부터 ${unbounded ? '무기한' : `${fmtYearMonthKo(applyEndMonth)} 말일까지`} 적용`

  // 계단식 선택(RHF 밖 상태)을 폼 필드로 미러링 — 선택 후 오류가 있던 필드는 바로 갱신한다
  const { setValue } = form
  const isSubmitted = form.formState.isSubmitted
  useEffect(() => { setValue('categoryId', categoryId, { shouldValidate: isSubmitted }) }, [setValue, categoryId, isSubmitted])

  return (
    <form onSubmit={form.submit} className="space-y-4">
      <FormField control={form.control} name="categoryId" label="카테고리" required id="budgetCategory">
        {(f) => (
          <CascadingCategorySelect
            levels={cascadeLevels}
            path={selectedPath}
            onPathChange={setSelectedPath}
            allowClear={false}
            id={f.id}
            triggerRef={f.ref}
            aria-invalid={f['aria-invalid']}
            aria-describedby={f['aria-describedby']}
            aria-required={f['aria-required']}
            className="w-full h-11"
            disabled={form.isPending}
          />
        )}
      </FormField>

      {/* 예산은 월 단위라 날짜 대신 월을 고른다 — 네이티브 type="month"는 데스크탑 사파리가 지원하지 않아 YearMonthSelect */}
      <div role="group" aria-labelledby="budgetPeriodLabel" className="space-y-2">
        <div className="flex items-center gap-1">
          <span id="budgetPeriodLabel" className="text-sm leading-none font-medium">적용 기간</span>
          <span aria-hidden="true" className="text-sm text-destructive">*</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <YearMonthSelect label="적용 시작 월" value={applyStartMonth} onValueChange={changeStartMonth} today={today} maxYear={currentYear + FUTURE_YEARS} className="h-11" />
          {!unbounded && (
            <>
              <span className="text-xs text-muted-foreground">~</span>
              <YearMonthSelect
                label="적용 종료 월"
                value={applyEndMonth}
                onValueChange={changeEndMonth}
                today={today}
                minYear={Number(applyStartMonth.slice(0, 4))}
                maxYear={currentYear + FUTURE_YEARS}
                className="h-11"
              />
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Switch
            id="budgetUnbounded"
            checked={unbounded}
            onCheckedChange={(next) => form.setValue('applyEndMonth', next ? '' : applyStartMonth, { shouldDirty: true })}
            disabled={form.isPending}
          />
          <Label htmlFor="budgetUnbounded" className="font-normal">종료 없이 계속 적용</Label>
        </div>
        <p className="text-xs text-muted-foreground">{periodSummary}</p>
      </div>

      <FormField control={form.control} name="amount" id="budgetAmount" label="월 예산" required>
        {(f) => (
          <InputWithUnit unit="원" unitId="budgetAmountUnit">
            <Input
              {...f}
              aria-describedby={[f['aria-describedby'], 'budgetAmountUnit'].filter(Boolean).join(' ')}
              inputMode="numeric"
              placeholder="0"
              value={formatAmountDisplay(f.value)}
              onChange={(e) => f.onChange(digitsOnly(e.target.value))}
              onFocus={selectAllOnFocus}
              disabled={form.isPending}
              className="h-11 pr-8 text-right tabular-nums"
            />
          </InputWithUnit>
        )}
      </FormField>

      {mode === 'create' && canShareToGroup && (
        <ShareToGroupSwitch id="budgetShareToGroup" checked={form.watch('shareToGroup')} onCheckedChange={(v) => form.setValue('shareToGroup', v)} disabled={form.isPending} />
      )}

      <FormActions sticky="dialog" form={form} onCancel={onDone} label={mode === 'edit' ? '저장' : '추가'} className="pt-2" />
    </form>
  )
}
