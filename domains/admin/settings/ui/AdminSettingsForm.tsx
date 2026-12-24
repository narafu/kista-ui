'use client'

import { type FormEvent, useEffect, useRef } from 'react'
import { Controller } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, RotateCcw, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormServerError } from '@shared/ui/form/FormServerError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useAppForm } from '@shared/ui/form/useAppForm'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { isMockBroker, type BrokerCode, type Schema, type StrategyType } from '@shared/lib/api-schema'
import type { RuntimeBenchmarkFieldSettings, RuntimeConfig } from '../model/runtimeSettings'
import { ToggleRow } from './ToggleRow'
import { ValueListEditor } from './ValueListEditor'
import { FieldEditor } from './FieldEditor'
import { normalizePositiveInteger, normalizePositiveNumber, normalizeSymbol } from '../model/normalizers'
import { StrategyBlock } from './StrategyBlock'
import { createAdminSettingsSchema } from '../model/adminSettingsSchema'

export function AdminSettingsForm() {
  const { data, isError } = $api.useQuery('get', '/api/admin/settings')

  if (!data) return isError ? <SectionError message="운영 설정을 불러오지 못했습니다." /> : <LoadingRow />

  // ponytail: 생성 스키마의 필드 설정은 느슨한 타입(allowedValues unknown[])이라 편집 타입으로 한 번 좁힌다 — 서버가 필드 설정을 enum·제네릭으로 내리면 제거
  return <AdminSettingsFormContent settings={data as RuntimeConfig} />
}

// 분할 수·주기는 서버 타입이 정수라 소수를 받지 않는다
const INTEGER_MESSAGE = '1 이상의 정수를 입력하세요.'

// 편집 전에는 서버값을 따라가고, 편집을 시작하면 저장·취소할 때까지 따라가지 않는다(저장은 설정 전체를 보낸다)
function AdminSettingsFormContent({ settings }: { settings: RuntimeConfig }) {
  const { meta, labelOf } = useMeta()
  const queryClient = useQueryClient()
  const router = useRouter()
  const activatesPendingUsersRef = useRef(false)
  // 저장 응답으로 캐시를 직접 쓴다 — 전역 무효화(같은 GET 재조회)는 중복이라 끈다
  const mutation = $api.useMutation('put', '/api/admin/settings', {
    meta: { invalidate: false },
    onSuccess: async (saved) => {
      const { queryKey } = $api.queryOptions('get', '/api/admin/settings')
      // 저장 전에 출발한 조회가 늦게 도착해 저장 응답을 옛 값으로 덮지 않게 취소한다
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, saved)
      // 운영 설정은 서버 컴포넌트가 받는 meta(getMetaBundle, no-store)로 소비된다 — 레이아웃을 다시 받아 즉시 반영한다
      router.refresh()
      form.reset(saved as RuntimeConfig)
      // 승인 대기 사용자가 활성화되므로 사용자 목록·통계는 비활성 캐시까지 다시 받는다
      // 저장은 이미 서버에 반영됐다 — 재조회 실패가 저장 실패 토스트로 이어지지 않게 삼키고 성공 토스트는 항상 띄운다
      if (activatesPendingUsersRef.current) {
        await invalidateApiPaths(queryClient, ['/api/admin/users', '/api/admin/dashboard/stats'], { refetchType: 'all' })
      }

      toast.success('운영 설정을 저장했습니다')
    },
  })
  const etfSymbols = meta.etfBenchmarkSymbols.map((symbol) => symbol.code)
  // 후보는 서버가 지원하는 종목(availableTickers)이다 — 관리자 허용값은 fields.ticker.allowedValues
  const strategyMeta = (strategy: StrategyType) => meta.strategyTypes.find((type) => type.code === strategy)
  const tickersOf = (strategy: StrategyType) => strategyMeta(strategy)?.availableTickers
  // 지원 종목이 하나뿐인 전략은 종목을 고정으로 그린다 — 서버 capability(meta tickerFixed)가 정한다
  const tickerFixed = (strategy: StrategyType) => strategyMeta(strategy)?.tickerFixed ?? false
  const form = useAppForm({
    schema: createAdminSettingsSchema(labelOf('recurringModes', 'HOLD')),
    defaultValues: structuredClone(settings),
    mutation,
    toPayload: (config) => ({ body: config as Schema<'AdminSettingsRequest'> }),
  })
  const { control, reset } = form
  const { errors, isDirty, isSubmitted } = form.formState
  const draft = form.watch()
  // 캐시의 옛 값으로 열린 뒤 새 서버값이 도착하는 경우가 있다 — 옛 값이 남으면 저장할 때 다른 곳의 변경을 되돌린다
  useEffect(() => {
    if (!isDirty) reset(settings)
  }, [settings, isDirty, reset])

  const hasError = (strategy: StrategyType) => isSubmitted && !!errors.strategies?.[strategy]
  const submit = (event: FormEvent) => {
    if (form.isPending) {
      event.preventDefault()
      return
    }
    activatesPendingUsersRef.current = settings.auth.approvalRequired && !form.getValues('auth.approvalRequired')
    void form.submit(event)
  }
  const discard = () => reset()

  const tickerField = (strategy: StrategyType) => (
    // 경로가 전략 코드에 따라 달라지지만 모양은 같다(RuntimeFieldSettings<string>)
    <Controller control={control} name={`strategies.${strategy}.fields.ticker` as 'strategies.INFINITE.fields.ticker'} render={({ field, fieldState }) => (
      <FieldEditor
        id={`${strategy.toLowerCase()}-ticker`}
        label="종목"
        fixed={tickerFixed(strategy)}
        field={field.value}
        error={fieldState.error?.message} inputRef={field.ref}
        suggestions={tickersOf(strategy)}
        normalize={normalizeSymbol}
        onChange={field.onChange}
      />
    )} />
  )

  return (
    <form onSubmit={submit} className="space-y-5">
      {/* 저장이 끝나면 저장 응답으로 폼 전체를 다시 채운다 — 저장 중 편집이 말없이 지워지지 않게 잠근다.
          Base UI 스위치·체크박스·라디오는 span이라 fieldset disabled로는 잠기지 않는다(Chromium 확인) */}
      <div inert={form.isPending} className="overflow-hidden rounded-lg border border-border bg-card">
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
          {settings.auth.approvalRequired && !draft.auth.approvalRequired && (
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
              strategy="PRIVACY"
              label={labelOf('strategyTypes', 'PRIVACY')}
              summary={`종목 ${draft.strategies.PRIVACY.fields.ticker.defaultValue}`}
              hasError={hasError('PRIVACY')}
            >
              {tickerField('PRIVACY')}
            </StrategyBlock>

            <StrategyBlock
              control={control}
              strategy="INFINITE"
              label={labelOf('strategyTypes', 'INFINITE')}
              summary={`종목 ${draft.strategies.INFINITE.fields.ticker.defaultValue} · 분할 ${draft.strategies.INFINITE.fields.divisionCount?.defaultValue ?? '-'}`}
              hasError={hasError('INFINITE')}
            >
              {tickerField('INFINITE')}
              <Controller control={control} name="strategies.INFINITE.fields.divisionCount" render={({ field, fieldState }) => (
                <FieldEditor
                  id="infinite-division"
                  label="분할 수"
                  field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref}
                  inputType="number"
                  normalize={normalizePositiveInteger}
                  invalidMessage={INTEGER_MESSAGE}
                  onChange={field.onChange}
                />
              )} />
            </StrategyBlock>

            <StrategyBlock
              control={control}
              strategy="VR"
              label={labelOf('strategyTypes', 'VR')}
              summary={`종목 ${draft.strategies.VR.fields.ticker.defaultValue} · 밴드 ${draft.strategies.VR.fields.bandWidth?.defaultValue ?? '-'}% · ${draft.strategies.VR.fields.intervalWeeks?.defaultValue ?? '-'}주`}
              hasError={hasError('VR')}
            >
              {tickerField('VR')}
              <Controller control={control} name="strategies.VR.fields.recurringMode" render={({ field, fieldState }) => (
                <FieldEditor
                  id="vr-recurring"
                  label="정기 입출금 방식"
                  field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref}
                  suggestions={meta.recurringModes.map((mode) => mode.code)}
                  optionName={(mode) => labelOf('recurringModes', mode)}
                  lockedValue="HOLD"
                  onChange={field.onChange}
                />
              )} />
              <Controller control={control} name="strategies.VR.fields.bandWidth" render={({ field, fieldState }) => (
                <FieldEditor id="vr-band" label="밴드 폭" unit="%" field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref} inputType="number" normalize={normalizePositiveNumber}
                  invalidMessage="0보다 큰 숫자를 입력하세요." onChange={field.onChange} />
              )} />
              <Controller control={control} name="strategies.VR.fields.intervalWeeks" render={({ field, fieldState }) => (
                <FieldEditor id="vr-interval" label="주기" unit="주" field={field.value!}
                  error={fieldState.error?.message} inputRef={field.ref} inputType="number" normalize={normalizePositiveInteger}
                  invalidMessage={INTEGER_MESSAGE} onChange={field.onChange} />
              )} />
            </StrategyBlock>

            <StrategyBlock
              control={control}
              strategy="DCA"
              label={labelOf('strategyTypes', 'DCA')}
              summary={`종목 ${draft.strategies.DCA.fields.ticker.defaultValue}`}
              hasError={hasError('DCA')}
            >
              {tickerField('DCA')}
            </StrategyBlock>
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
                field={field.value}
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
        {!isDirty && <p className="mr-auto self-center text-xs text-muted-foreground">변경 사항이 없습니다.</p>}
        <Button type="button" variant="outline" onClick={discard} disabled={!isDirty || form.isPending}>
          <RotateCcw /> 변경 취소
        </Button>
        <Button type="submit" disabled={!isDirty || form.isPending}>
          <Save /> {form.isPending ? '저장 중…' : '변경 저장'}
        </Button>
      </div>
    </form>
  )
}
