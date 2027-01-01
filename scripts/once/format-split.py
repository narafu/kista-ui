#!/usr/bin/env python3
"""kista-ui #14: shared/lib/format/index.ts를 money·number·date·axis(+pnl)로 나누고 import를 정의 파일로 바꾼다.

저장소 루트에서 `python3 -I scripts/once/format-split.py` 로 돌린다. 같은 main에서 다시 돌리면 같은 결과가 나온다.
작업 트리가 깨끗할 때만 돈다. 중간에 멈추면 `git checkout . && git clean -fd shared/lib/format`로 되돌린 뒤 원인을 고치고 다시 돌린다.
import를 고친 파일 수는 그날 결과로 커밋 메시지에 적는다.
index.ts에 아래 표에 없는 최상위 선언이 있으면 멈춘다(새 함수가 생겼으면 표에 넣고 다시 돌린다).
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path.cwd()
FMT = ROOT / 'shared/lib/format'
SRC = FMT / 'index.ts'
TEST = FMT / 'index.test.ts'

ORDER = ['money', 'number', 'date', 'axis', 'pnl']
HEADERS = {
    'money': '// 금액 표기 — USD·KRW·계좌 통화, 축약·부호·입력 칸',
    'number': '// 비율·수량·소수 표기 — 부호 %·%p, 주식 수량, 비율↔% 변환',
    'date': '// 날짜·시각 표기와 KST 날짜 문자열',
    'axis': '// 차트 축 눈금 — 원화 축 단위·범위, 날짜 축 포맷터·월 첫 눈금',
}
MAP = {
    # money
    'fmtUsd': 'money', 'fmtSignedUsd': 'money', 'compactUsdFormat': 'money', 'narrowCompactUsdFormat': 'money',
    'fmtCompactUsd': 'money', 'narrowCompactKrwFormat': 'money', 'fmtCompactMoneyNarrow': 'money',
    'fmtKrwEok': 'money', 'krwNumberFormat': 'money', 'fmtKrw': 'money', 'fmtMoney': 'money',
    'fmtMoneyOrDash': 'money', 'currencyUnit': 'money', 'fmtSignedMoney': 'money', 'roundMoney': 'money',
    'maskAmount': 'money', 'digitsOnly': 'money', 'formatAmountDisplay': 'money',
    # number
    'signOf': 'number', 'fmtSignedPercent': 'number', 'fmtSignedPercentPoint': 'number', 'fmtQuantity': 'number',
    'fmtShares': 'number', 'ratioToPercent': 'number', 'percentToRatio': 'number', 'fmtDecimal': 'number',
    'fmtPercent': 'number', 'roundDecimal': 'number',
    # pnl
    'pnlRatioTextClass': 'pnl',
    # date
    'fmtKoDate': 'date', 'fmtDate': 'date', 'fmtDateTime': 'date', 'fmtMonthDay': 'date',
    'fmtYearMonthKo': 'date', 'fmtShortYearMonth': 'date', 'fmtTime': 'date', 'toKstDateString': 'date',
    'todayKst': 'date', 'KST': 'date', 'kstClock': 'date',
    # axis
    'EOK': 'axis', 'MAN': 'axis', 'fmtKrwAxisTick': 'axis', 'axisLabelUnit': 'axis', 'krwAxisScale': 'axis',
    'DAY_MS': 'axis', 'LONG_AXIS_DAYS': 'axis', 'dateAxisTickFormatter': 'axis', 'monthStartTicks': 'axis',
}
EXPORTED = set()
DECL = re.compile(r'^(?:export\s+)?(?:async\s+)?(?:function|const|let)\s+(\w+)', re.M)


def die(msg):
    sys.exit(f'format-split: {msg}')


def chunks(text):
    """최상위 블록(앞의 주석 포함)을 빈 줄 기준으로 나눈다."""
    out, cur = [], []
    for line in text.split('\n'):
        if line == '' and cur and not cur[-1].startswith((' ', '\t')) and _closed(cur):
            out.append('\n'.join(cur))
            cur = []
        elif line != '' or cur:
            cur.append(line)
    if cur:
        out.append('\n'.join(cur))
    return [c for c in out if c.strip()]


def _closed(lines):
    s = '\n'.join(lines)
    return s.count('{') == s.count('}') and s.count('(') == s.count(')')


def split_source():
    text = SRC.read_text()
    parts = chunks(text)
    imports = [l for p in parts if p.startswith('import ') for l in p.split('\n')]
    body = [p for p in parts if not p.startswith('import ')]
    mods = {m: [] for m in ORDER}
    defined = {}
    for p in body:
        if re.fullmatch(r'export \{ pnlTextClass \}', p.strip()):
            continue
        names = DECL.findall(p)
        if not names:
            die(f'선언을 찾지 못한 블록:\n{p[:200]}')
        for n in names:
            if n not in MAP:
                die(f'표에 없는 선언 {n} — MAP에 넣고 다시 돌린다')
        mod = MAP[names[0]]
        if any(MAP[n] != mod for n in names):
            die(f'한 블록에 여러 모듈 선언: {names}')
        mods[mod].append(p)
        for n in names:
            defined[n] = mod
    missing = set(MAP) - set(defined)
    if missing:
        print(f'format-split: 참고 — index.ts에 없는 이름 {sorted(missing)}(다른 브랜치에서만 있는 이름이면 그대로 둔다)')
    return imports, mods, defined


def strip_comments(text):
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    return re.sub(r'(^|[^:])//.*$', r'\1', text, flags=re.M)


def uses(text, name):
    return re.search(rf'(?<![\w.]){re.escape(name)}\b', strip_comments(text)) is not None


def write_modules(imports, mods, defined):
    ext = {}  # 외부 import 이름 -> 원래 import 문
    for imp in imports:
        m = re.match(r"import \{([^}]*)\} from '([^']+)'", imp)
        if not m:
            die(f'알 수 없는 import: {imp}')
        if m.group(2) == './pnl':
            continue
        for spec in [s.strip() for s in m.group(1).split(',') if s.strip()]:
            ext[spec.replace('type ', '').strip()] = (spec, m.group(2))
    exported_cross = set()
    texts = {}
    for mod in ORDER:
        if mod == 'pnl':
            continue
        texts[mod] = '\n\n'.join(mods[mod])
    pnl_add = '\n\n'.join(mods['pnl'])
    for mod, body in list(texts.items()) + [('pnl', pnl_add)]:
        for n, where in defined.items():
            if where != mod and uses(body, n):
                exported_cross.add(n)
    def exportify(body):
        for n in exported_cross:
            body = re.sub(rf'^(function|const) {n}\b', rf'export \1 {n}', body, flags=re.M)
        return body
    for mod in ORDER:
        if mod == 'pnl':
            continue
        body = exportify(texts[mod])
        lines = []
        by_src = {}
        for n, (spec, src) in ext.items():
            if uses(body, n):
                by_src.setdefault(src, []).append(spec)
        for src, specs in by_src.items():
            lines.append(f"import {{ {', '.join(specs)} }} from '{src}'")
        local = {}
        for n, where in defined.items():
            if where != mod and uses(body, n):
                local.setdefault(where, []).append(n)
        if uses(body, 'pnlTextClass'):
            local.setdefault('pnl', []).append('pnlTextClass')
        for where in ORDER:
            if where in local:
                lines.append(f"import {{ {', '.join(sorted(local[where]))} }} from './{where}'")
        head = HEADERS[mod] + '\n' + ('\n'.join(lines) + '\n' if lines else '')
        (FMT / f'{mod}.ts').write_text(head + '\n' + body + '\n')
    if pnl_add:
        pnl = FMT / 'pnl.ts'
        cur = pnl.read_text().rstrip('\n')
        (pnl).write_text(cur + '\n\n' + exportify(pnl_add) + '\n')
    for mod in ORDER:
        f = FMT / f'{mod}.ts'
        if f.exists():
            EXPORTED.update(re.findall(r'^export (?:function|const) (\w+)', f.read_text(), flags=re.M))
    SRC.unlink()
    return {**{n: m for n, m in defined.items()}, 'pnlTextClass': 'pnl'}


IMPORT_RE = re.compile(r"import(\s+type)?\s*\{([^}]*)\}\s*from\s*'(@shared/lib/format|\./index)'\n?")


MOCK_RE = re.compile(r"vi\.mock\('@shared/lib/format',(.*?)\n\}\)\)", re.S)


def rewrite_mocks(f, text, where):
    def repl(m):
        body = m.group(1)
        keys = set(re.findall(r'^\s+(\w+)\s*:', body, flags=re.M))
        mods = {where[k] for k in keys if k in where}
        if len(mods) != 1:
            die(f'{f}: vi.mock 대상 모듈을 하나로 정할 수 없다({sorted(keys)})')
        g = mods.pop()
        return m.group(0).replace("'@shared/lib/format'", f"'@shared/lib/format/{g}'")
    text = MOCK_RE.sub(repl, text)
    if re.search(r"['\"]@shared/lib/format['\"]", text):
        die(f'{f}: 고치지 못한 @shared/lib/format 참조가 남았다')
    return text


def rewrite_importers(where):
    files = subprocess.run(['git', 'grep', '-lE', r"['\"]@shared/lib/format['\"]", '--', '*.ts', '*.tsx', '*.mts'],
                           capture_output=True, text=True).stdout.split()
    changed = 0
    for f in files:
        path = ROOT / f
        text = path.read_text()
        crlf = '\r\n' in text
        t = text.replace('\r\n', '\n')

        def repl(m):
            whole_type = bool(m.group(1))
            specs = [s.strip() for s in m.group(2).replace('\n', ' ').split(',') if s.strip()]
            groups = {}
            for spec in specs:
                name = re.sub(r'^type\s+', '', spec).split(' as ')[0].strip()
                if name not in where:
                    die(f'{f}: 모르는 이름 {name}')
                groups.setdefault(where[name], []).append(spec)
            kw = ' type' if whole_type else ''
            return ''.join(f"import{kw} {{ {', '.join(groups[g])} }} from '@shared/lib/format/{g}'\n" for g in ORDER if g in groups)

        new = IMPORT_RE.sub(lambda m: repl(m) if m.group(3) == '@shared/lib/format' else m.group(0), t)
        new = rewrite_mocks(f, new, where)
        if new != t:
            if crlf:
                new = new.replace('\n', '\r\n')
            path.write_text(new)
            changed += 1
    return changed


def _body_start(block):
    return '\n'.join(l for l in block.split('\n') if not l.lstrip().startswith(('//', '/*', '*')))


def plan_tests(where):
    if not TEST.exists():
        return None
    parts = chunks(TEST.read_text())
    hooks, by_mod = [], {}
    for p in parts:
        code = _body_start(p).lstrip()
        if code.startswith('import '):
            continue
        if code.startswith(('afterEach', 'beforeEach', 'beforeAll', 'afterAll')):
            if 'vi.' not in p:
                die(f'vi와 무관한 테스트 훅은 어느 파일에 넣을지 정할 수 없다: {p[:120]}')
            hooks.append(p)
            continue
        if not code.startswith('describe'):
            die(f'테스트 파일에 나눌 수 없는 블록: {p[:120]}')
        m = re.match(r"describe\('(\w+)", code)
        if m and m.group(1) in where:
            mod = where[m.group(1)]
        else:
            mods = {where[n] for n in where if uses(p, n)}
            if len(mods) != 1:
                die(f'테스트 블록의 모듈을 하나로 정할 수 없다: {p[:120]}')
            mod = mods.pop()
        by_mod.setdefault(mod, []).append(p)
    return hooks, by_mod


def write_tests(plan, where):
    if plan is None:
        return
    hooks, by_mod = plan
    vitest_names = ['afterEach', 'beforeEach', 'describe', 'expect', 'it', 'vi']
    for mod, bs in by_mod.items():
        body = '\n\n'.join(bs)
        need_hooks = [h for h in hooks if 'vi.' in body]
        full = '\n\n'.join(need_hooks + [body])
        vt = [n for n in vitest_names if uses(full, n)]
        lines = [f"import {{ {', '.join(vt)} }} from 'vitest'"]
        for g in ORDER:
            names = sorted({n for n, m in where.items() if m == g and uses(full, n) and n in EXPORTED})
            if names:
                lines.append(f"import {{ {', '.join(names)} }} from './{g}'")
        (FMT / f'{mod}.test.ts').write_text('\n'.join(lines) + f"\n\n{full}\n")
    TEST.unlink()


def main():
    dirty = subprocess.run(['git', 'status', '--porcelain', '--untracked-files=no'], capture_output=True, text=True).stdout.strip()
    if dirty:
        die('작업 트리가 깨끗하지 않다 — 커밋하거나 되돌린 뒤 돌린다(중간에 멈추면 `git checkout . && git clean -fd shared/lib/format`로 되돌린다)')
    if not SRC.exists():
        die('shared/lib/format/index.ts가 없다(이미 나눴거나 경로가 바뀌었다)')
    imports, mods, defined = split_source()
    plan = plan_tests({**defined, 'pnlTextClass': 'pnl'})
    where = write_modules(imports, mods, defined)
    write_tests(plan, where)
    n = rewrite_importers(where)
    print(f'format-split: 모듈 {len([m for m in ORDER if mods[m]])}개, import를 고친 파일 {n}개')


if __name__ == '__main__':
    main()
