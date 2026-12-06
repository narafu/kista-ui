import type { VrRecurringMode } from '@domains/strategy/model/vrRamp'

const RECURRING_MODES = ['DEPOSIT', 'HOLD', 'WITHDRAW'] as const satisfies readonly VrRecurringMode[]

export const recurringModeOptions = (labelOf: (mode: VrRecurringMode) => string) =>
  RECURRING_MODES.map((value) => ({ value, label: labelOf(value) }))
