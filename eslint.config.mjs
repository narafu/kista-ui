import nextPlugin from '@next/eslint-plugin-next'
// 6.10.2는 peer가 eslint 9까지라 package.json overrides로 푼다 — eslint 10을 지원하는 버전이 나오면 overrides를 지운다
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import fs from 'node:fs'

// 런타임 소스 구조 규칙(docs/agents/ui.md "캐시·체결 갱신"·카피의 탭 제목). no-restricted-syntax는 config 객체끼리 병합되지 않고
// 뒤 객체가 덮어쓰므로, 파일 묶음마다 해당 selector를 모두 합쳐 건다.
const runtimeFiles = ['app/**', 'domains/**', 'screens/**', 'shared/api/**', 'shared/ui/**']
const nonRuntimeFiles = ['**/*.{test,spec,docs,fixture}.*', '**/{__fixtures__,__tests__,docs,fixtures,test,tests}/**']
const cacheSelectors = [
  { selector: 'Identifier[name=/^getCached(Accounts|Strategies|User)$/]', message: '가변 인증 데이터에 Next Data Cache 리더를 쓰지 않는다(docs/agents/ui.md "캐시·체결 갱신").' },
  { selector: "Property[key.name='initialDataUpdatedAt'][computed=false][value.value=0], Property[key.value='initialDataUpdatedAt'][value.value=0], Property[key.name='initialDataUpdatedAt'] > :matches(TSAsExpression, TSTypeAssertion).value > Literal.expression[value=0]", message: 'initialDataUpdatedAt: 0으로 hydration을 강제로 stale 처리하지 않는다.' },
]
const hookRefreshSelector = { selector: "CallExpression[callee.object.name='router'][callee.property.name='refresh']", message: '도메인 hook에서 router.refresh()로 캐시 동기화를 대신하지 않는다(docs/agents/ui.md "캐시·체결 갱신").' }
const titleSuffixSelectors = [
  { selector: 'Literal[value=/\\| KISTA/], TemplateElement[value.raw=/\\| KISTA/]', message: '접미사 " | KISTA"는 root layout의 title.template이 붙인다(docs/agents/ui.md).' },
]
const nestedLayoutTitleSelector = { selector: "Property[key.name='title'][value.type=/^(Literal|TemplateLiteral)$/]", message: '중첩 layout은 title을 문자열로 쓰지 않는다 — 하위 라우트의 template 상속이 끊긴다.' }
const formatSelectors = [
  { selector: "CallExpression[callee.property.name=/^(toFixed|toLocaleString|toLocaleDateString|toLocaleTimeString)$/]", message: '숫자·날짜 표기는 shared/lib/format의 포매터를 쓴다(fmtDecimal, roundDecimal 등).' },
]
// 토큰은 @theme 이름 유틸리티로만 쓴다(text-status-error, rounded-xl, shadow-card) — 임의값 `-[var(--x)]`·`-(--x)`는 막는다
const tokenSelectors = [
  { selector: 'Literal[value=/-\\[var\\(--|-\\(--/], TemplateElement[value.raw=/-\\[var\\(--|-\\(--/]', message: '디자인 토큰은 이름 유틸리티로 쓴다(text-status-error, rounded-xl 등). 없으면 app/globals.css @theme에 별칭을 더한다.' },
]
const fontWeightSelector = { selector: 'Literal[value=/font-\\[\\d+\\]/], TemplateElement[value.raw=/font-\\[\\d+\\]/]', message: '글자 굵기는 이름 유틸리티로 쓴다(font-extrabold 등).' }
// 입력칸 높이는 size로만 고른다 — 화면마다 h-*를 적어 32·36·40·44·48px가 섞인 적이 있다
const controlHeightSelector = { selector: "JSXOpeningElement[name.name=/^(Input|SecretInput|SelectTrigger|YearMonthSelect|YearSelect|KrwAmountField|CascadingCategorySelect)$/] > JSXAttribute[name.name='className'] Literal[value=/(^|\\s)h-\\d/]", message: '입력칸·선택 상자 높이는 size(form·compact)로 고른다(components/ui/control-size.ts).' }
// 감싸지 않은 dynamic()은 코드를 못 받으면 화면 전체를 오류로 바꾼다
const dynamicLoaderSelector = { selector: "CallExpression[callee.name='dynamic'][arguments.0.type=/FunctionExpression$/]", message: 'dynamic()에 로더를 그대로 넘기지 않는다 — 차트는 chartLoader(shared/ui/chart), 폼 다이얼로그는 lazyDialog(shared/ui)를 쓴다.' }
// 타입 단언으로 검사를 끄지 않는다(docs/agents/code-rules.md "타입") — unknown·never 단언은 어떤 모양이든 통과시켜 스펙·폼 타입이 바뀌어도 컴파일이 잡지 못한다.
// `x as unknown`을 변수에 담았다가 다시 단언하는 우회도 막으려고 unknown 단언은 하나만 있어도 막는다(unknown으로 넘기는 데는 단언이 필요 없다)
const assertion = ':matches(TSAsExpression, TSTypeAssertion)'
const castSelectors = [
  { selector: `${assertion}[typeAnnotation.type='TSUnknownKeyword']`, message: '`as unknown`(as unknown as …)으로 타입을 바꾸지 않는다 — 제네릭·타입 가드·경계 함수로 좁힌다(docs/agents/code-rules.md "타입").' },
  // never, never[], readonly never[], Array<never>, ReadonlyArray<never>
  { selector: [
    `${assertion}[typeAnnotation.type='TSNeverKeyword']`,
    `${assertion} > TSArrayType.typeAnnotation[elementType.type='TSNeverKeyword']`,
    `${assertion} > TSTypeOperator.typeAnnotation > TSArrayType[elementType.type='TSNeverKeyword']`,
    `${assertion} > TSTypeReference.typeAnnotation[typeName.name=/^(Readonly)?Array$/][typeArguments.params.0.type='TSNeverKeyword']`,
  ].join(', '), message: '`as never`로 타입 검사를 끄지 않는다 — 받는 쪽 타입을 제네릭으로 열거나 경계 함수에서 스펙 타입으로 넘긴다(docs/agents/code-rules.md "타입").' },
]
// 고정 크기는 Tailwind 크기 유틸리티(size-11, h-8)로 쓴다 — 변수·식·calc()처럼 계산하는 값은 그대로 둔다.
// style 안의 객체 어디든(삼항·`as CSSProperties` 포함) 본다. 키는 이름·문자열 둘 다, 값은 숫자·길이 문자열·식 없는 길이 템플릿·고정값끼리의 삼항.
// 한쪽만 고정값인 삼항(open ? width : 0)은 계산값이라 둔다
const sizeKey = ':matches([key.name=/^(width|height|minWidth|minHeight|maxWidth|maxHeight)$/], [key.value=/^(width|height|min-?[wW]idth|min-?[hH]eight|max-?[wW]idth|max-?[hH]eight)$/])'
// 고정 길이: 숫자, 단위 붙은 숫자 문자열(px·rem·em·%·vh·vw·dvh 등). calc()·var()는 계산값이라 둔다
const lengthRe = '/^\\d+(\\.\\d+)?(px|rem|em|%|vh|vw|dvh|dvw|svh|svw|lvh|lvw|ch)?$/'
const fixedLiteral = (v) => `[${v}.type='Literal']:matches([${v}.value=type(number)], [${v}.value=${lengthRe}])`
const fixedSizeStyleSelector = {
  selector: [
    `JSXAttribute[name.name='style'] ObjectExpression > Property${sizeKey}:matches(${fixedLiteral('value')}, [value.type='TemplateLiteral'][value.expressions.length=0][value.quasis.0.value.cooked=${lengthRe}], [value.type='ConditionalExpression']${fixedLiteral('value.consequent')}${fixedLiteral('value.alternate')})`,
  ].join(', '),
  message: '고정 크기를 인라인 style로 주지 않는다 — size-*·h-*·w-* 유틸리티를 쓴다(docs/agents/code-rules.md "스타일").',
}
const restrictExact = (...selectors) => ({ 'no-restricted-syntax': ['error', ...selectors, controlHeightSelector, dynamicLoaderSelector, ...castSelectors, fixedSizeStyleSelector] })
const restrict = (...selectors) => restrictExact(...selectors, fontWeightSelector)

// 범위 경계(03): app → screens → domains → shared. 도메인은 아래 표의 앞쪽 도메인만 import한다(순환 방지).
// 위의 no-restricted-imports와 따로 덮어쓰이도록 @typescript-eslint 쪽 규칙을 쓴다. 같은 규칙은 뒤 객체가 덮으므로 블록마다 패턴을 모두 합친다.
const domainDeps = {
  meta: [],
  user: ['meta'],
  account: ['meta', 'user'],
  strategy: ['meta', 'user', 'account'],
  stats: ['meta', 'user', 'account', 'strategy'],
  market: ['meta', 'user'],
  finance: ['meta', 'user'],
  admin: ['meta', 'user', 'account', 'strategy', 'stats', 'market', 'finance'],
}
const domainNames = fs.readdirSync(new URL('./domains', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
const unlisted = domainNames.filter((d) => !(d in domainDeps))
if (unlisted.length) throw new Error(`eslint.config.mjs domainDeps에 도메인 순서를 적는다: ${unlisted.join(', ')}`)
const screenNames = fs.readdirSync(new URL('./screens', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
// 별칭과, 루트까지 올라갔다 내려오는 상대 경로를 함께 막는다(정적 import·export만 본다 — import()는 규칙 밖)
const scopeBan = (scopes, message) => ({ regex: `^(@|(\\.\\./)+)(${scopes})(/|$)`, message })
// 같은 범위 폴더 안의 형제(../../account/…)로 건너가는 짧은 상대 경로
const siblingBan = (names, message) => (names.length ? [{ regex: `^(\\.\\./)+(${names.join('|')})(/|$)`, message }] : [])
const testingOnly = scopeBan('testing', 'testing/은 테스트 파일·e2e·vitest.setup.ts에서만 import한다.')
const boundary = (...patterns) => ({ '@typescript-eslint/no-restricted-imports': ['error', { patterns }] })
// 테스트 파일은 testing/을 import할 수 있다 — 테스트용 객체 뒤에 실행 코드용 객체가 덮는다
const scoped = (files, ...patterns) => [
  { files, rules: boundary(...patterns) },
  { files, ignores: nonRuntimeFiles, rules: boundary(...patterns, testingOnly) },
]
const boundaryConfigs = [
  { files: ['**/*.{ts,tsx,mjs}'], ignores: [...nonRuntimeFiles, 'testing/**', 'vitest.setup.ts', 'e2e/**'], rules: boundary(testingOnly) },
  ...scoped(['shared/**'], scopeBan('domains|screens|app', 'shared는 도메인·화면을 모른다. 두 도메인 이상이 쓰는 도메인 코드는 순서상 앞 도메인으로 내린다.')),
  // 테스트 공용 인프라(mockApi·renderApp)는 메타 번들만 안다
  { files: ['testing/**'], rules: boundary(scopeBan('domains/(?!meta(/|$))[^/]+|screens|app', 'testing/은 domains/meta와 shared만 import한다.')) },
  ...Object.entries(domainDeps).flatMap(([domain, deps]) => {
    const allowed = [domain, ...deps]
    const message = `domains/${domain}${deps.length ? `는 ${deps.join('·')}만 import한다` : '는 다른 도메인을 import하지 않는다'}(도메인 순서: eslint.config.mjs domainDeps).`
    return scoped([`domains/${domain}/**`],
      scopeBan('screens|app', '도메인은 화면·라우트를 import하지 않는다. 조합은 screens에서 한다.'),
      scopeBan(`domains/(?!(${allowed.join('|')})(/|$))[^/]+`, message),
      ...siblingBan(domainNames.filter((d) => !allowed.includes(d)), message),
    )
  }),
  ...screenNames.flatMap((screen) => scoped([`screens/${screen}/**`],
    scopeBan('app', '화면은 라우트를 import하지 않는다.'),
    scopeBan(`screens/(?!${screen}(/|$))[^/]+`, '화면끼리 import하지 않는다. 두 화면이 쓰는 조각은 도메인 UI나 shared/ui로 내린다.'),
    ...siblingBan(screenNames.filter((s) => s !== screen), '화면끼리 import하지 않는다. 두 화면이 쓰는 조각은 도메인 UI나 shared/ui로 내린다.'),
  )),
]

export default tseslint.config(
  nextPlugin.configs['core-web-vitals'],
  jsxA11y.flatConfigs.strict,
  {
    rules: {
      // AmountInput·RadioGroupItem은 내부에 <input>을 렌더링해 <label>로 감싸면 DOM 중첩으로 연결된다 — 규칙이 커스텀 컴포넌트를 컨트롤로 인식하지 못해 생기는 오탐 방지
      'jsx-a11y/label-has-associated-control': ['error', { controlComponents: ['AmountInput', 'RadioGroupItem'], depth: 4 }],
      // 가로 스크롤 표 컨테이너는 키보드로 스크롤할 수 있도록 role="region" + tabIndex={0}을 준다(axe scrollable-region-focusable)
      'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['tabpanel', 'region'] }],
    },
  },
  {
    // 쓸모없어진 eslint-disable 주석을 잡는다
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  {
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  ...tseslint.configs.recommended,
  {
    // `_` 접두는 의도된 미사용(mock 시그니처 인자, rest 구조분해로 필드 제외, 타입 단언용 type alias)
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      }],
    },
  },
  {
    files: runtimeFiles,
    ignores: nonRuntimeFiles,
    rules: {
      ...restrict(...tokenSelectors, ...formatSelectors, ...cacheSelectors),
      'no-restricted-imports': ['error', {
        paths: [{ name: 'next/cache', importNames: ['unstable_cache', 'cacheTag'], message: '가변 인증 데이터에 persistent cache를 쓰지 않는다(docs/agents/ui.md "캐시·체결 갱신").' },
          { name: '@tanstack/react-query', importNames: ['HydrationBoundary'], message: '@shared/lib/query의 HydrationBoundary를 쓴다(레이아웃이 먼저 만든 쿼리의 hydration 불일치 방지).' }],
      }],
    },
  },
  { files: ['domains/**/hooks/**'], ignores: nonRuntimeFiles, rules: restrict(...tokenSelectors, ...formatSelectors, ...cacheSelectors, hookRefreshSelector) },
  { files: ['app/**'], ignores: [...nonRuntimeFiles, 'app/layout.tsx'], rules: restrict(...tokenSelectors, ...formatSelectors, ...cacheSelectors, ...titleSuffixSelectors) },
  { files: ['app/**/layout.tsx'], ignores: [...nonRuntimeFiles, 'app/layout.tsx'], rules: restrict(...tokenSelectors, ...formatSelectors, ...cacheSelectors, ...titleSuffixSelectors, nestedLayoutTitleSelector) },
  { files: ['shared/**'], ignores: nonRuntimeFiles, rules: restrict(...tokenSelectors) },
  { files: ['shared/ui/**'], ignores: nonRuntimeFiles, rules: restrict(...tokenSelectors, ...formatSelectors, ...cacheSelectors) },
  // shared/** 객체가 no-restricted-syntax를 덮으므로 데이터 층은 그 뒤에 다시 건다
  { files: ['shared/api/**'], ignores: nonRuntimeFiles, rules: restrict(...tokenSelectors, ...formatSelectors, ...cacheSelectors) },
  ...boundaryConfigs,
  {
    ignores: ['node_modules/**', '.worktrees/**', '.next/**', 'out/**', 'build/**', 'coverage/**', 'next-env.d.ts'],
  },
)
