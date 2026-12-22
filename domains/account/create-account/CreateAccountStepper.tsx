'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Stepper } from '@shared/ui/stepper/Stepper'
import { useAppForm, type MutationLike } from '@shared/ui/form/useAppForm'
import { isEstimatedExpiry } from '@domains/account/model/apiKeyExpiry'
import { useCreateAccountMutation } from '@domains/account/hooks/useAccountMutations'
import type { AccountRequest, BrokerCode } from '@domains/account/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { isKeyOnlyBroker, isMockBroker } from '@shared/lib/api-schema'
import { createAccountSchema, EMPTY_STEP_DATA, toAccountRequest, type EditTarget, type StepData, type StepField, type StepForm } from './createAccountForm'
import { BrokerStep } from './steps/BrokerStep'
import { ApiStep } from './steps/ApiStep'
import { AccountInfoStep } from './steps/AccountInfoStep'
import { ConfirmStep } from './steps/ConfirmStep'

const STEPS = ['API 키', '계좌 정보', '확인']
const KEY_ONLY_STEPS = ['API 키', '계좌 별칭', '확인']
const MOCK_STEPS = ['계좌 별칭', '확인']

type StepContext = { form: StepForm; error: unknown; next: (fields: StepField[]) => Promise<void>; back: () => void; selectBroker: (broker: BrokerCode) => void; edit: (target: EditTarget) => void }
type StepRenderer = (ctx: StepContext) => React.ReactNode

// step 번호가 흐름마다 다른 컴포넌트를 의미하는 걸 막기 위해, 흐름별로 렌더러를 순서대로 나열한 배열 하나로 관리한다
const DEFAULT_FLOW: StepRenderer[] = [
  ({ selectBroker }) => <BrokerStep onSelect={selectBroker} />,
  ({ form, next, back }) => <ApiStep form={form} onNext={next} onBack={back} />,
  ({ form, next, back }) => <AccountInfoStep control={form.control} onNext={next} onBack={back} />,
  ({ form, error, back, edit }) => <ConfirmStep form={form} error={error} onBack={back} onEdit={edit} />,
]
const MOCK_FLOW: StepRenderer[] = [
  ({ selectBroker }) => <BrokerStep onSelect={selectBroker} />,
  ({ form, next, back }) => <AccountInfoStep control={form.control} onNext={next} onBack={back} />,
  ({ form, error, back, edit }) => <ConfirmStep form={form} error={error} onBack={back} onEdit={edit} />,
]

export function CreateAccountStepper() {
  const [step, setStep] = useState(1)
  const { findBroker } = useMeta()
  const router = useRouter()
  const create = useCreateAccountMutation()
  // 등록 뒤 상세로 이동하려면 응답 id가 필요하다 — useAppForm의 onDone은 응답을 받지 않아 mutation을 감싼다
  const mutation: MutationLike<{ body: AccountRequest }> = {
    isPending: create.isPending,
    mutate: (payload, { onSuccess, onError }) => create.mutate(payload, {
      onSuccess: (saved) => {
        onSuccess()
        router.push(`/accounts/${saved.id}`)
      },
      onError,
    }),
  }
  const form: StepForm = useAppForm({
    schema: createAccountSchema,
    defaultValues: EMPTY_STEP_DATA,
    mode: 'onTouched',
    mutation,
    // 확인 단계에서 제출할 때 전체를 다시 검사한다. 실패한 칸은 이전 단계에 있으니(예: 화면을 띄운 채 자정을 넘겨 만료일이 지남) 그 단계로 돌아가 오류를 보인다
    onInvalid: (errors) => {
      const keyStep = errors.apiKey || errors.apiSecret || errors.apiKeyExpiresOn
      setStep(isMockBroker(form.getValues('broker')) || keyStep ? 2 : 3)
    },
    toPayload: (v: StepData) => ({ body: toAccountRequest(v, isEstimatedExpiry(findBroker(v.broker)?.apiKeyExpirySource)) }),
  })
  const broker = form.watch('broker')
  const isMock = isMockBroker(broker)
  // 진행 중 관리자 설정으로 꺼진 증권사(router.refresh로 meta가 갱신된 경우)는 처음 단계로 되돌린다
  const brokerDisabled = !!broker && findBroker(broker)?.enabled !== true

  useEffect(() => {
    if (!brokerDisabled) return
    form.reset(EMPTY_STEP_DATA)
    setStep(1)
  }, [brokerDisabled, form])

  // 브로커를 바꾸면 이전 브로커의 키·계좌번호·만료일을 비운다(뒤로 갔다가 다른 브로커를 고르는 경우). 별칭은 남긴다
  function selectBroker(code: BrokerCode) {
    if (code !== form.getValues('broker')) form.reset({ ...EMPTY_STEP_DATA, nickname: form.getValues('nickname'), broker: code })
    leave()
    setStep(2)
  }
  async function next(fields: StepField[]) {
    if (await form.trigger(fields, { shouldFocus: true })) setStep((s) => s + 1)
  }
  // 단계를 떠나면 그 단계에서만 뜻이 있던 등록 실패·연결 테스트 안내를 지운다(돌아왔을 때 보내지 않은 값에 옛 오류가 붙지 않게)
  function leave() {
    create.reset()
    form.clearErrors('root.connection')
  }
  const back = () => {
    leave()
    setStep((s) => Math.max(1, s - 1))
  }

  const edit = (target: EditTarget) => {
    leave()
    // 모의투자는 API 단계가 없어 계좌 정보가 2단계다
    setStep(target === 'api' || isMock ? 2 : 3)
  }

  const flow = isMock ? MOCK_FLOW : DEFAULT_FLOW
  // 계좌번호가 없는 broker(메리츠)는 흐름은 같고 3번째 스텝이 별칭만 받는다
  const steps = ['증권사', ...(isMock ? MOCK_STEPS : isKeyOnlyBroker(broker) ? KEY_ONLY_STEPS : STEPS)]

  return (
    <div className="max-w-lg mx-auto">
      <div className="mb-8">
        <Stepper steps={steps} current={step} />
      </div>
      {flow[step - 1]?.({ form, error: create.error, next, back, selectBroker, edit })}
    </div>
  )
}
