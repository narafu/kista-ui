'use client'

import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useController, type Control, type Path } from 'react-hook-form'
import { z } from 'zod'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, ChevronDown, RotateCcw, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormServerError } from '@shared/ui/form/FormServerError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { cn } from '@shared/lib/utils'
import { SectionError } from '@shared/ui/SectionError'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useAppForm } from '@shared/ui/form/useAppForm'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { useMeta } from '@entities/meta'
import { isMockBroker, type BrokerCode, type Schema } from '@shared/lib/api-schema'
import {
  DEFAULT_RUNTIME_BENCHMARKS,
  type RuntimeBenchmarkFieldSettings,
  type RuntimeConfig,
  type RuntimeStrategyType,
} from '@entities/runtime-config'
import { validateAdminSettings } from '../model/validateAdminSettings'
import { ToggleRow } from './ToggleRow'
import { ValueListEditor } from './ValueListEditor'
import { RecurringModeEditor } from './RecurringModeEditor'
import { FieldEditor } from './FieldEditor'
import { normalizeNumber, normalizeSymbol } from '../model/normalizers'

// 전략 토글 아래에 그 전략의 생성 설정을 붙인다. 꺼진 전략은 요약 한 줄로 접되, 켜기 전에 미리 맞출 수 있게 펼칠 수 있다.
// 저장 시도 후 오류가 있으면 접힌 상태라도 펼친다 — 보이지 않는 오류로 저장만 막히지 않게
function StrategyBlock({ control, strategy, label, summary, hasError, children }: {
  control: Control<RuntimeConfig>
  strategy: RuntimeStrategyType
  label: string
  summary: string
  hasError: boolean
  children: ReactNode
}) {
  const { field } = useController({ control, name: `strategies.${strategy}.enabled` })
  const enabled = field.value
  const [open, setOpen] = useState(false)
  const expanded = enabled || open || hasError
  const panelId = `strategy-${strategy}-fields`

  return (
    <div>
      {/* 토글할 때마다 수동 펼침을 되돌린다 — 다시 끄면 접힌 상태로 돌아가게 */}
      <ToggleRow id={`strategy-${strategy}`} label={label} checked={enabled} onChange={(next) => { setOpen(false); field.onChange(next) }} />
      {!enabled && (
        <div className="-mt-1 flex items-center justify-between gap-3 pb-3">
          <p className="min-w-0 truncate text-xs text-muted-foreground">{summary}</p>
          {!hasError && (
            <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} onClick={() => setOpen((v) => !v)}>
              {expanded ? '설정 접기' : '설정 펼치기'} <ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
            </Button>
          )}
        </div>
      )}
      {expanded && (
        <div id={panelId} className="mb-3 rounded-md border border-border bg-muted/30 px-3 sm:px-4">
          {children}
        </div>
      )}
    </div>
  )
}

function clone(value: RuntimeConfig): RuntimeConfig {
  const next = structuredClone(value)
  next.benchmarks ??= structuredClone(DEFAULT_RUNTIME_BENCHMARKS)
  next.benchmarks.etf ??= structuredClone(DEFAULT_RUNTIME_BENCHMARKS.etf)
  return next
}

export function AdminSettingsForm() {
  const { data, isError } = $api.useQuery('get', '/api/admin/settings')

  if (!data) return isError ? <SectionError message="운영 설정을 불러오지 못했습니다." /> : <LoadingRow />

  // ponytail: 생성 스키마의 필드 설정은 느슨한 타입(allowedValues unknown[])이라 편집 타입으로 한 번 좁힌다 — 서버가 필드 설정을 enum·제네릭으로 내리면 제거
  return <AdminSettingsFormContent settings={data as RuntimeConfig} />
}

// z.object는 모르는 키를 지워 요청 바디가 바뀐다 — 값을 그대로 통과시키고 기존 규칙(validateAdminSettings)을 필드 경로에 붙인다
const errorPath = (key: string) => {
  const [head, name] = key.split('.')
  return head === 'benchmarks' ? ['benchmarks', name] : ['strategies', head, 'fields', name]
}
const createSchema = (etfSymbols: string[]) => z.custom<RuntimeConfig>().superRefine((settings, ctx) => {
  for (const [key, message] of Object.entries(validateAdminSettings(settings, etfSymbols))) {
    ctx.addIssue({ code: 'custom', path: errorPath(key), message })
  }
})

// 서버값이 바뀌면 편집한 필드만 남기고 나머지는 새 서버값을 따른다. 저장 시도 상태와 오류는 저장이 끝날 때까지 유지한다
// (저장 응답이 캐시에 먼저 들어가 서버값 반영이 저장 중에 일어난다)
const RESET_OPTIONS = { keepDirtyValues: true, keepIsSubmitted: true, keepErrors: true }
const END_ATTEMPT = { keepIsSubmitted: false, keepErrors: false }

function AdminSettingsFormContent({ settings }: { settings: RuntimeConfig }) {
  const { meta, labelOf } = useMeta()
  const queryClient = useQueryClient()
  const router = useRouter()
  // 서버값이 바뀔 때만 복제한다 — RHF는 values를 매 렌더 깊은 비교하므로 새 객체여도 다시 반영하진 않지만, 복제·비교를 렌더마다 하지 않게 메모한다
  const serverSnapshot = useMemo(() => clone(settings), [settings])
  const activatesPendingUsersRef = useRef(false)
  // 저장 응답으로 캐시를 직접 쓴다 — 전역 무효화(같은 GET 재조회)는 중복이라 끈다
  const mutation = $api.useMutation('put', '/api/admin/settings', {
    meta: { invalidate: false },
    onSuccess: async (saved) => {
      // 저장 응답을 캐시에 먼저 넣는다 — 서버값 반영이 저장 중에 일어난다
      queryClient.setQueryData($api.queryOptions('get', '/api/admin/settings').queryKey, saved)
      // 운영 설정은 서버 컴포넌트가 받는 meta(getMetaBundle, no-store)로 소비된다 — 레이아웃을 다시 받아 즉시 반영한다
      router.refresh()
      // 승인 대기 사용자가 활성화되므로 사용자 목록·통계는 비활성 캐시까지 다시 받는다
      // 저장은 이미 서버에 반영됐다 — 재조회 실패가 저장 실패 토스트로 이어지지 않게 삼키고 성공 토스트는 항상 띄운다
      if (activatesPendingUsersRef.current) {
        await invalidateApiPaths(queryClient, ['/api/admin/users', '/api/admin/dashboard/stats'], { refetchType: 'all' })
      }

      toast.success('운영 설정을 저장했습니다')
      form.reset(undefined, { keepValues: true, keepDefaultValues: true, ...END_ATTEMPT })
    },
  })
  const etfSymbols = meta.etfBenchmarkSymbols.map((symbol) => symbol.code)
  const form = useAppForm({ schema: createSchema(etfSymbols), values: serverSnapshot, resetOptions: RESET_OPTIONS, mutation, toPayload: (config) => ({ body: config as Schema<'AdminSettingsRequest'> }) })
  const { control, register, reset } = form
  const { errors, isDirty, isSubmitted } = form.formState
  const draft = form.watch()

  // 접힌 전략의 필드는 마운트되지 않는다. keepDirtyValues는 마운트된 필드만 서버값으로 바꾸고, strategies 아래 편집이 하나라도 있으면
  // 나머지는 현재 값으로 둔다 — 모든 필드를 등록해 편집하지 않은 필드가 서버값을 따라가게 한다(되돌리기가 등록을 비우므로 렌더마다)
  for (const [strategy, config] of Object.entries(serverSnapshot.strategies)) {
    for (const name of Object.keys(config.fields)) register(`strategies.${strategy}.fields.${name}` as Path<RuntimeConfig>)
  }
  // keepDirtyValues는 서버값을 반영할 때 dirtyFields를 다시 재지 않는다 — 저장해서 서버값과 같아진 필드가 "편집함"으로 남아 다음 서버값을 막지 않게 다시 잰다
  useEffect(() => {
    reset(undefined, { keepValues: true, keepDefaultValues: true, keepErrors: true, keepIsSubmitted: true })
  }, [settings, reset])

  // 후보는 서버가 지원하는 종목(availableTickers)이다 — 관리자 허용값은 fields.ticker.allowedValues
  const tickersOf = (strategy: RuntimeStrategyType) => meta.strategyTypes.find((type) => type.code === strategy)?.availableTickers
  // 배포 직후 낡은 응답엔 DCA 키가 없다 — 그대로 저장하면 kista-api가 400을 낸다
  const dca = draft.strategies.DCA
  const hasError = (strategy: RuntimeStrategyType) => isSubmitted && !!errors.strategies?.[strategy]
  const submit = (event: FormEvent) => {
    if (!dca || form.isPending) {
      event.preventDefault()
      return
    }
    activatesPendingUsersRef.current = serverSnapshot.auth.approvalRequired && !form.getValues('auth.approvalRequired')
    void form.submit(event)
  }
  const discard = () => reset(serverSnapshot, { keepDirtyValues: false, keepFieldsRef: true, ...END_ATTEMPT })

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <section className="border-b border-border px-4 py-4 sm:px-5">
          <SectionTitle>가입 승인</SectionTitle>
          <Controller control={control} name="auth.approvalRequired" render={({ field }) => (
            <ToggleRow
              id="approval-required"
              label="관리자 승인 필요"
              description="끄면 승인 대기 사용자도 즉시 활성화"
              checked={field.value}
              onChange={field.onChange}
            />
          )} />
          {serverSnapshot.auth.approvalRequired && !draft.auth.approvalRequired && (
            <div className="flex gap-2 rounded-md border border-warn bg-warn-bg px-3 py-2 text-xs text-warn">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> 저장 즉시 가입 승인 대기 상태가 해제됩니다.
            </div>
          )}
        </section>

        <section className="border-b border-border px-4 py-4 sm:px-5">
          <SectionTitle>증권사 등록</SectionTitle>
          {(Object.keys(draft.brokers) as BrokerCode[])
            .sort((a, b) => Number(isMockBroker(a)) - Number(isMockBroker(b)))
            .map((broker) => (
            <Controller key={broker} control={control} name={`brokers.${broker}.enabled`} render={({ field }) => (
              <ToggleRow id={`broker-${broker}`} label={labelOf('brokers', broker)} checked={field.value} onChange={field.onChange} />
            )} />
          ))}
        </section>

        <section className="border-b border-border px-4 py-4 sm:px-5">
          <SectionTitle>전략 생성</SectionTitle>
          <div className="divide-y divide-border">
            <StrategyBlock
              control={control}
              strategy="INFINITE"
              label={labelOf('strategyTypes', 'INFINITE')}
              summary={`종목 ${draft.strategies.INFINITE.fields.ticker.defaultValue} · 분할 ${draft.strategies.INFINITE.fields.divisionCount?.defaultValue ?? '-'}`}
              hasError={hasError('INFINITE')}
            >
              <Controller control={control} name="strategies.INFINITE.fields.ticker" render={({ field, fieldState }) => (
                <FieldEditor
                  id="infinite-ticker"
                  label="종목"
                  field={field.value}
                  error={fieldState.error?.message} inputRef={field.ref}
                  suggestions={tickersOf('INFINITE')}
                  normalize={normalizeSymbol}
                  onChange={field.onChange}
                />
              )} />
              <Controller control={control} name="strategies.INFINITE.fields.divisionCount" render={({ field, fieldState }) => (
                <FieldEditor
                  id="infinite-division"
                  label="분할 수"
                  field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref}
                  inputType="number"
                  normalize={normalizeNumber}
                  onChange={field.onChange}
                />
              )} />
            </StrategyBlock>

            <StrategyBlock
              control={control}
              strategy="PRIVACY"
              label={labelOf('strategyTypes', 'PRIVACY')}
              summary={`종목 ${draft.strategies.PRIVACY.fields.ticker.defaultValue}`}
              hasError={hasError('PRIVACY')}
            >
              <Controller control={control} name="strategies.PRIVACY.fields.ticker" render={({ field }) => (
                <FieldEditor id="privacy-ticker" label="종목" fixed field={field.value} onChange={field.onChange} />
              )} />
            </StrategyBlock>

            <StrategyBlock
              control={control}
              strategy="VR"
              label={labelOf('strategyTypes', 'VR')}
              summary={`종목 ${draft.strategies.VR.fields.ticker.defaultValue} · 밴드 ${draft.strategies.VR.fields.bandWidth?.defaultValue ?? '-'}% · ${draft.strategies.VR.fields.intervalWeeks?.defaultValue ?? '-'}주`}
              hasError={hasError('VR')}
            >
              <Controller control={control} name="strategies.VR.fields.ticker" render={({ field }) => (
                <FieldEditor id="vr-ticker" label="종목" fixed field={field.value} onChange={field.onChange} />
              )} />
              <Controller control={control} name="strategies.VR.fields.recurringMode" render={({ field, fieldState }) => (
                <RecurringModeEditor label="정기 입출금 방식" field={field.value!} error={fieldState.error?.message} inputRef={field.ref} onChange={field.onChange} />
              )} />
              <Controller control={control} name="strategies.VR.fields.bandWidth" render={({ field, fieldState }) => (
                <FieldEditor id="vr-band" label="밴드 폭" unit="%" field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref} inputType="number" normalize={normalizeNumber} onChange={field.onChange} />
              )} />
              <Controller control={control} name="strategies.VR.fields.intervalWeeks" render={({ field, fieldState }) => (
                <FieldEditor id="vr-interval" label="주기" unit="주" field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref} inputType="number" normalize={normalizeNumber} onChange={field.onChange} />
              )} />
            </StrategyBlock>

            {dca ? (
              <StrategyBlock
                control={control}
                strategy="DCA"
                label={labelOf('strategyTypes', 'DCA')}
                summary={`종목 ${dca.fields.ticker.defaultValue}`}
                hasError={hasError('DCA')}
              >
                <Controller control={control} name="strategies.DCA.fields.ticker" render={({ field, fieldState }) => (
                  <FieldEditor
                    id="dca-ticker"
                    label="종목"
                    field={field.value}
                    error={fieldState.error?.message} inputRef={field.ref}
                    suggestions={tickersOf('DCA')}
                    normalize={normalizeSymbol}
                    onChange={field.onChange}
                  />
                )} />
              </StrategyBlock>
            ) : (
              <div className="py-3">
                <span className="text-sm font-medium">{labelOf('strategyTypes', 'DCA')}</span>
                <p className="mt-1 text-sm text-status-error">설정 정보가 오래되어 저장할 수 없습니다. 페이지를 새로고침해야 합니다.</p>
              </div>
            )}
          </div>
        </section>

        <section className="px-4 py-4 sm:px-5">
          <SectionTitle>벤치마크 비교</SectionTitle>
          <div className="grid gap-2 py-3 sm:grid-cols-[minmax(140px,1fr)_minmax(220px,1.5fr)] sm:items-start">
            <div className="flex min-h-8 items-center sm:pr-4">
              <span className="text-sm font-medium">ETF 벤치마크 자산</span>
            </div>
            <Controller control={control} name="benchmarks.etf" render={({ field, fieldState }) => (
              <ValueListEditor
                id="benchmark-etf"
                label="ETF 벤치마크 자산"
                field={field.value ?? DEFAULT_RUNTIME_BENCHMARKS.etf}
                error={fieldState.error?.message} inputRef={field.ref}
                suggestions={etfSymbols}
                normalize={normalizeSymbol}
                onChange={(value) => field.onChange(value as RuntimeBenchmarkFieldSettings<string>)}
              />
            )} />
          </div>
        </section>
      </div>

      <FormServerError form={form} />
      <div className="sticky bottom-3 flex justify-end gap-2 rounded-lg border border-border bg-background/95 p-3 shadow-sm backdrop-blur">
        {(!dca || !isDirty) && (
          <p className="mr-auto self-center text-xs text-muted-foreground">
            {!dca ? 'DCA 설정이 없어 저장할 수 없습니다.' : '변경 사항이 없습니다.'}
          </p>
        )}
        <Button type="button" variant="outline" onClick={discard} disabled={!isDirty || form.isPending}>
          <RotateCcw /> 변경 취소
        </Button>
        <Button type="submit" disabled={!isDirty || form.isPending || !dca}>
          <Save /> {form.isPending ? '저장 중…' : '변경 저장'}
        </Button>
      </div>
    </form>
  )
}
