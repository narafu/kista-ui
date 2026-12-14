'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useFieldArray, useFormContext, type Control } from 'react-hook-form'
import { useSubviewHistory } from '@shared/lib/subviewHistory'
import { $api } from '@shared/api/client'
import type { DcaDirection, Strategy } from '@domains/strategy/model/types'
import type { UseStrategyFormReturn } from '../model/useStrategyForm'
import type { StrategyFormValues } from '../model/strategyFormSchema'
import { buildDcaRuleDefaults, type DcaRuleFormValues } from '../model/dcaRuleSchema'
import { StrategyTickerSection } from './StrategyTickerSection'
import { ScheduledStartSection } from './ScheduledStartSection'
import { SeedInputSection } from './SeedInputSection'
import { InitialHoldingsSection } from './InitialHoldingsSection'
import { ReadOnlySeedSection } from './ReadOnlySeedSection'
import { DcaRuleList } from './DcaRuleList'
import { DcaRuleEditor } from './DcaRuleEditor'
import { cashWarningOf } from '@domains/strategy/ui/StrategyValidationWarnings'

type DcaValues = Extract<StrategyFormValues, { type: 'DCA' }>

interface Props {
  accountId: string
  model: UseStrategyFormReturn
  initial?: Strategy
  // 목록 화면 위에만 둘 요소(유형 선택, 수정은 읽기전용 유형) — 편집 화면에는 없다
  header: ReactNode
  // 사유·경고·버튼 — 목록 화면의 form 끝에 둔다
  footer: ReactNode
}

// 편집 화면에서 돌아올 때 포커스 대상 — 규칙 줄 인덱스, 또는 줄이 없으면(새 규칙 이전·삭제) 해당 방향 추가 버튼
type FocusTarget = number | DcaDirection

// DCA 등록·수정 — 규칙 목록 화면과 규칙 하나의 편집 화면을 같은 자리에서 전환한다(spec §3 결정 1·4).
// 편집 화면은 브라우저 이력 한 칸을 쌓아 뒤로가기가 목록으로 돌아가게 한다(결정 7)
export function DcaSection({ accountId, model, initial, header, footer }: Props) {
  const { form } = model
  const { control, watch, setValue, getValues, formState: { errors: anyErrors } } = useFormContext<StrategyFormValues>()
  const errors = anyErrors as Partial<Record<keyof DcaValues, { message?: string; root?: { message?: string } }>>
  const { fields, append, update, remove } = useFieldArray({ control: control as unknown as Control<DcaValues>, name: 'rules' })
  const [editing, setEditing] = useState<{ index: number | null; direction: DcaDirection } | null>(null)
  const rowRefs = useRef(new Map<number, HTMLButtonElement>())
  const listRef = useRef<HTMLFieldSetElement>(null)
  const focusTarget = useRef<FocusTarget | null>(null)
  // history.back()의 popstate는 비동기라 그 사이 완료·삭제가 두 번 눌리지 않게 막는다
  const leaving = useRef(false)
  const { leave } = useSubviewHistory(editing !== null, () => {
    leaving.current = false
    setEditing(null)
  })

  useEffect(() => {
    if (editing || focusTarget.current == null) return
    const target = focusTarget.current
    focusTarget.current = null
    if (typeof target === 'number') rowRefs.current.get(target)?.focus()
    else listRef.current?.querySelector<HTMLButtonElement>(`[data-add-direction="${target}"]`)?.focus()
  }, [editing])

  const pending = form.isPending
  const values = watch() as DcaValues
  const ticker = model.tickerCustomizable ? values.ticker : model.defaultTicker
  // 가용 예수금(계좌 미배정 금액, 계좌 통화) — 다른 전략처럼 참고값·비율 채우기용이고 초과해도 막지 않는다. 등록만 조회.
  // 검증 파생값이 있으면 그 값, 없으면(규칙 추가 전 등) 시드 미리보기
  const preview = $api.useQuery(
    'get',
    '/api/accounts/{accountId}/strategy-seed-preview',
    // 폼 ticker는 string이고 생성 스키마는 종목 enum이다 — 서버가 허용값을 판정한다
    { params: { path: { accountId }, query: { type: 'DCA', ticker: ticker as never } } },
    { enabled: !initial && !!ticker && !model.hasValidationDerived, select: (d) => d.availableCash ?? null },
  )
  const previewCash = preview.data == null ? null : Math.max(0, preview.data)
  const availableCash = model.hasValidationDerived ? model.availableCash : previewCash

  const reason = (slot: 'holdings' | 'scheduledStart' | 'rules' | 'ticker') => (model.submitDisabledField === slot ? model.submitDisabledReason ?? undefined : undefined)
  const needsHoldingsHint = values.rules.some((r) => r.direction === 'SELL' || r.conditions.some((c) => c.indicator === 'AVG_PRICE'))
  const rulesError = errors.rules
  const rulesErrorMessage = rulesError?.root?.message ?? rulesError?.message ?? (rulesError ? '규칙 입력값을 확인하세요.' : undefined)
  const holdingsInvalid = !!(errors.initialAvgPrice || errors.initialHoldings)

  const openEditor = (index: number | null, direction: DcaDirection) => {
    focusTarget.current = index ?? direction
    leaving.current = false
    setEditing({ index, direction })
  }
  const exitEditor = (apply: () => void) => {
    if (leaving.current) return
    leaving.current = true
    apply()
    leave()
  }

  if (editing) {
    const { index, direction } = editing
    const rule: DcaRuleFormValues = index == null ? buildDcaRuleDefaults(direction) : (getValues() as DcaValues).rules[index]
    return (
      <DcaRuleEditor
        initial={rule}
        isNew={index == null}
        onCancel={() => exitEditor(() => {})}
        onDone={(v) => exitEditor(() => {
          if (index == null) {
            focusTarget.current = fields.length
            append(v)
          } else {
            update(index, v)
          }
        })}
        onDelete={index == null ? undefined : () => exitEditor(() => {
          const left = fields.length - 1
          focusTarget.current = left === 0 ? direction : Math.min(index, left - 1)
          remove(index)
        })}
      />
    )
  }

  return (
    <>
      {header}
      <form onSubmit={model.onSubmit}>
        <StrategyTickerSection
          initial={initial}
          ticker={ticker}
          availableTickers={model.availableTickers}
          prices={model.prices}
          basePrice={initial ? model.prices?.[initial.ticker] ?? null : null}
          loading={pending}
          onTickerChange={(code) => setValue('ticker', code)}
          customizable={model.tickerCustomizable}
          error={reason('ticker')}
        />
        {!initial && (
          <InitialHoldingsSection
            loading={pending}
            validateOnChange
            caption={needsHoldingsHint && values.initialHoldings == null ? '보유 0에서 시작합니다. 이미 보유 중이면 입력하세요.' : undefined}
            error={holdingsInvalid ? undefined : reason('holdings')}
          />
        )}
        {!initial && <ScheduledStartSection loading={pending} error={reason('scheduledStart')} />}
        {initial ? (
          <ReadOnlySeedSection type={initial.type} ledgerDeposit={initial.ledgerDeposit} />
        ) : (
          // 매수는 이 원장 예수금 안에서만 나간다 — 등록 후 증감은 투자금 추가·인출로. 입력 칸이 음수·자릿수 초과를 막는다
          <SeedInputSection
            seedUsdInput={values.initialDeposit ?? null}
            setSeedUsdInput={(v) => setValue('initialDeposit', v)}
            availableCash={availableCash}
            minSeed={null}
            isBelowMinSeed={false}
            cashWarning={cashWarningOf(model.warnings)}
            loading={pending}
            mockBadgeLabel={model.isMock ? '모의계좌' : undefined}
          />
        )}
        <fieldset ref={listRef} disabled={pending} className="min-w-0">
          <DcaRuleList
            rules={values.rules}
            onSelect={(i) => openEditor(i, values.rules[i].direction)}
            onAdd={(direction) => openEditor(null, direction)}
            registerRowRef={(i, el) => {
              if (el) rowRefs.current.set(i, el)
              else rowRefs.current.delete(i)
            }}
            error={rulesErrorMessage ?? reason('rules')}
          />
        </fieldset>
        {footer}
      </form>
    </>
  )
}
