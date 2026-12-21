'use client'

import { useEffect, useMemo, useRef } from 'react'
import { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { $api } from '@shared/api/client'
import { FormDialog } from '@shared/ui/FormDialog'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { ShareToGroupSwitch } from '@domains/finance/ui/ShareToGroupSwitch'
import { MonthClosedNotice } from '@domains/finance/ui/MonthClosedNotice'
import { CascadingCategorySelect } from '@domains/finance/ui/CascadingCategorySelect'
import { KrwAmountField } from '@domains/finance/ui/KrwAmountField'
import { todayKst } from '@shared/lib/format'
import { registerWindowUpperBound } from '@domains/finance/lib/period'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { useCategoryPathState } from '@domains/finance/hooks/useCategoryPathState'
import { groupLedgerCategories, withKeptCategory } from '@domains/finance/lib/categoryTree'
import { DELETED_CATEGORY_LABEL } from '@domains/finance/lib/categoryIndex'
import { GroupLedgerCategoryNotice } from '@domains/finance/ui/GroupLedgerCategoryNotice'
import type { FinanceCategory, FinanceCategoryType, FinanceTransaction, FinanceTransactionRequest, MonthlyClosing } from '@domains/finance/model/types'
import { initialTransactionDate, isDateAfterMax, isTransactionLocked } from './transactionFormHelpers'
import { FINANCE_DATE_MAX, FINANCE_DATE_MIN, FINANCE_MEMO_MAX_LENGTH } from '@domains/finance/model/inputLimits'

// 조회 전 참조를 고정한다(useCategoryPathState 의존성)
const EMPTY_CATEGORIES: FinanceCategory[] = []
const EMPTY_CLOSINGS: MonthlyClosing[] = []

// 금액은 입력 중 콤마 표시를 위해 숫자 문자열로 들고 있다가 제출 때 Number로 바꾼다
const schema = z.object({
  transactionDate: z.string().min(1, '날짜를 선택하세요.'),
  // 카테고리는 RHF 밖 계단식 상태(useCategoryPathState)를 미러링한다 — 빈 값을 제출 시 필드 오류로 보이려는 용도이며 요청 바디는 path 상태에서 만든다
  categoryId: z.string().min(1, '카테고리를 선택하세요.'),
  amount: z.string().min(1, '금액을 입력하세요.'),
  memo: z.string(),
  shareToGroup: z.boolean(),
})

interface Props {
  open: boolean
  onClose: () => void
  type: FinanceCategoryType
  initial?: FinanceTransaction
  // 내역 복제 전용 — initial과 달리 id를 갖지 않아 항상 create 모드로 제출된다. 카테고리·금액·메모·
  // 날짜(원본 날짜, 등록 상한으로 자름)를 프리필한다.
  duplicateFrom?: Pick<FinanceTransaction, 'categoryId' | 'amount' | 'memo' | 'transactionDate'>
}

export function TransactionFormDialog({ open, onClose, ...formProps }: Props) {
  return (
    <FormDialog open={open} onClose={onClose} title={formProps.initial ? '거래내역 수정' : '거래내역 등록'} description={formProps.initial || formProps.duplicateFrom ? '금액과 카테고리를 입력하세요.' : '금액과 카테고리를 입력하세요. 날짜는 오늘로 채워 둡니다.'}>
      {(close) => <TransactionForm {...formProps} onDone={close} />}
    </FormDialog>
  )
}

function TransactionForm({ type, initial, duplicateFrom, onDone }: Omit<Props, 'open' | 'onClose'> & { onDone: () => void }) {
  const mode = initial ? 'edit' : 'create'
  const today = todayKst()
  // 등록·복제는 "오늘 기준" 상한(이번 달 말일, 하한 없음)까지만 — 조회 중인 기간과 무관하다(과거 달을 보는 중에도 오늘 날짜로 등록할 수 있게).
  // 수정은 날짜 제약이 없다 — 등록 시점을 잘못 고른 내역을 어느 날짜로든 옮길 수 있게(자산 기록 수정과 같다)
  const maxDate = initial ? undefined : registerWindowUpperBound(today)
  const categoriesQuery = $api.useQuery('get', '/api/finance/categories', { params: { query: { type } } })
  const categories = categoriesQuery.data?.items ?? EMPTY_CATEGORIES
  const seed = initial ?? duplicateFrom

  // 그룹 소속일 때만 노출, 기본값 켜짐(그룹 저장 우선) — 수정 모드는 groupId가 이미 고정돼 있어 대상 아님.
  const canShareToGroup = useCanShareToGroup()
  const createMutation = $api.useMutation('post', '/api/finance/transactions')
  const updateMutation = $api.useMutation('put', '/api/finance/transactions/{id}')
  const mutation = eitherMutation(
    !!initial,
    createMutation, ({ body, shareToGroup }: { body: FinanceTransactionRequest; shareToGroup: boolean }) => ({ body, params: { query: shareToGroup ? { shareToGroup: true } : undefined } }),
    updateMutation, ({ body }) => ({ body, params: { path: { id: initial?.id ?? '' } } }),
  )

  // "등록하고 하나 더" — 성공 후 다이얼로그를 닫지 않고 금액·메모만 비워 다음 건을 바로 입력한다(날짜·카테고리는 유지)
  const keepOpenRef = useRef(false)
  const form = useAppForm({
    schema,
    defaultValues: {
      transactionDate: initialTransactionDate(initial, duplicateFrom, today, maxDate),
      categoryId: '',
      amount: seed ? String(seed.amount) : '',
      memo: seed?.memo ?? '',
      shareToGroup: true,
    },
    mutation,
    toPayload: (v) => {
      const payload: FinanceTransactionRequest = {
        categoryId,
        transactionDate: v.transactionDate,
        amount: Number(v.amount),
        memo: v.memo.trim() || undefined,
      }
      return { body: payload, shareToGroup: canShareToGroup && v.shareToGroup }
    },
    successMessage: mode === 'edit' ? '거래내역을 수정했습니다' : '거래내역을 등록했습니다',
    onDone: () => {
      if (!keepOpenRef.current) return onDone()
      keepOpenRef.current = false
      form.reset({ ...form.getValues(), amount: '', memo: '' })
      form.setFocus('amount')
    },
  })

  // 카테고리 선택지 — 그룹 소유가 될 기록(공유 등록·그룹 기록 수정)은 시스템·그룹 카테고리만(개인 카테고리면 서버 400).
  // 수정은 기록이 이미 가리키는 카테고리(삭제됨·예전 그룹 기록의 개인 카테고리)를 남겨 그대로 저장할 수 있게 한다
  const shareToGroup = form.watch('shareToGroup')
  const groupLedger = initial ? !!initial.groupId : canShareToGroup && shareToGroup
  const categoryOptions = useMemo(() => {
    const base = groupLedger ? groupLedgerCategories(categories) : categories
    // 목록을 받기 전엔 "목록에 없음"을 판정할 수 없다 — 받은 뒤에만 남긴다
    return initial && categoriesQuery.isSuccess ? withKeptCategory(base, categories, initial.categoryId, type, DELETED_CATEGORY_LABEL) : base
  }, [categories, groupLedger, initial, type, categoriesQuery.isSuccess])
  // 카테고리 계단식 선택은 RHF 밖 상태다 — 제출 때 toPayload가 현재 categoryId를 읽는다(제출은 렌더가 끝난 뒤라 아래 선언을 읽을 수 있다)
  const { selectedPath, setSelectedPath, cascadeLevels, categoryId, excluded } = useCategoryPathState(categoryOptions, seed?.categoryId, categories)

  const monthlyClosings = $api.useQuery('get', '/api/finance/monthly-closings').data?.items ?? EMPTY_CLOSINGS
  const transactionDate = form.watch('transactionDate')
  const monthClosed = isTransactionLocked(monthlyClosings, transactionDate, initial)

  const dateOutOfWindow = transactionDate !== '' && isDateAfterMax(transactionDate, maxDate)
  // 잠금 — 월 마감·기간 밖 날짜는 무엇을 입력해도 제출할 수 없다(이유는 아래 안내·날짜 hint). 빈 값은 zod가 제출 시 알린다
  const locked = monthClosed || dateOutOfWindow

  // 계단식 선택(RHF 밖 상태)을 폼 필드로 미러링 — 선택 후 오류가 있던 필드는 바로 갱신한다
  const { setValue } = form
  const isSubmitted = form.formState.isSubmitted
  useEffect(() => { setValue('categoryId', categoryId, { shouldValidate: isSubmitted }) }, [setValue, categoryId, isSubmitted])

  return (
    <form
      onSubmit={(e) => {
        // 어느 제출 버튼이 눌렸는지로 "하나 더"를 정한다(Enter 제출은 기본 버튼 = 닫기)
        const submitter = (e.nativeEvent as SubmitEvent).submitter
        if (submitter) keepOpenRef.current = submitter.dataset.keepOpen === 'true'
        return locked ? e.preventDefault() : form.submit(e)
      }}
      className="space-y-4"
    >
      {/* 가장 자주 바뀌는 금액을 맨 위에 둔다(다이얼로그가 첫 입력칸에 포커스한다) — 날짜는 오늘로 채워 두므로 뒤로 보낸다 */}
      <FormField control={form.control} name="amount" label="금액" required>
        {(f) => (
          <KrwAmountField {...f} onValueChange={f.onChange} unitId="amountUnit" disabled={form.isPending} placeholder="0" />
        )}
      </FormField>

      <FormField control={form.control} name="categoryId" label="카테고리" required id="category">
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
      {excluded && <GroupLedgerCategoryNotice />}

      {/* 직접 입력하면 min/max가 걸러주지 못해 저장이 잠긴다 — 이유를 알린다 */}
      <FormField
        control={form.control}
        name="transactionDate"
        label="날짜"
        required
        hint={dateOutOfWindow && (
          <span className="text-destructive">
            {maxDate}까지만 등록할 수 있습니다.
          </span>
        )}
      >
        {(f) => <Input {...f} type="date" min={FINANCE_DATE_MIN} max={maxDate ?? FINANCE_DATE_MAX} disabled={form.isPending} aria-invalid={f['aria-invalid'] || dateOutOfWindow || undefined} className="h-11" />}
      </FormField>

      <FormField control={form.control} name="memo" label="메모">
        {(f) => <Input {...f} disabled={form.isPending} maxLength={FINANCE_MEMO_MAX_LENGTH} className="h-11" />}
      </FormField>

      {mode === 'create' && canShareToGroup && (
        <ShareToGroupSwitch id="transactionShareToGroup" checked={shareToGroup} onCheckedChange={(v) => form.setValue('shareToGroup', v)} disabled={form.isPending} />
      )}

      {monthClosed && <MonthClosedNotice />}

      <FormActions
        sticky="dialog"
        form={form}
        onCancel={onDone}
        locked={locked}
        label={mode === 'edit' ? '저장' : '등록'}
        className="pt-2"
        extra={mode === 'create' && (
          <Button
            type="submit"
            variant="ghost"
            size="form"
            className="basis-full"
            disabled={form.isPending || locked}
            data-keep-open="true"
            onClick={() => { keepOpenRef.current = true }}
          >
            등록하고 하나 더
          </Button>
        )}
      />
    </form>
  )
}
