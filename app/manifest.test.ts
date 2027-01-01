import { describe, expect, it } from 'vitest'
import { THEME_COLOR } from '@shared/lib/themeColor'
import manifest from './manifest'

describe('manifest', () => {
  it('설치 앱을 여는 순간의 바탕색이 화면 배경과 같다', () => {
    expect(manifest().background_color).toBe(THEME_COLOR.light)
  })
})
