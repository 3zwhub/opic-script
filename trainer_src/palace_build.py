"""돌발주제 콤보 궁전 점검: palace_stories.txt가 combos.txt의 콤보와 맞는지 확인합니다.

build.py가 opic_trainer.html을 만들기 전에 자동으로 부릅니다. 따로 돌려 볼 때:

    python -I trainer_src/palace_build.py .
"""
import re
import sys
from pathlib import Path


def read(p):
    return Path(p).read_text(encoding='utf-8')


def parse_combos(text):
    """공통형 주제만: {주제: [[요소...], ...]}"""
    topics, cur = {}, None
    for line in text.splitlines():
        if line.startswith('== '):
            cur = topics.setdefault(line[3:].split('|')[0].strip(), []) if '공통형' in line else None
        elif cur is not None and line.startswith('콤보:'):
            cur.append([x.strip() for x in line[3:].split('/')])
    return topics


def parse_stories(text):
    topics, t, st = [], None, None
    for n, line in enumerate(text.splitlines(), 1):
        if not line.strip() or line.startswith('#'):
            continue
        if line.startswith('== '):
            head = [x.strip() for x in line[3:].split('|')]
            t = {'topic': head[0], 'palace': '', 'stations': []}
            for h in head[1:]:
                if h.startswith('궁전:'):
                    t['palace'] = h[3:].strip()
            topics.append(t)
        elif line.startswith('@ '):
            parts = [x.strip() for x in line[2:].split('|')]
            st = {'name': parts[0], 'combo': [], 'signs': [], 'objs': {}, 'story': ''}
            for p in parts[1:]:
                if p.startswith('콤보:'):
                    st['combo'] = [x.strip() for x in p[3:].split('/')]
                elif p.startswith('배경:'):
                    st['signs'] = [x.strip() for x in p[3:].split('/') if x.strip()]
            t['stations'].append(st)
        elif line.startswith('  이야기:'):
            st['story'] = line.split(':', 1)[1].strip()
        elif m := re.match(r'  (\S+): (.+)', line):
            cols = [x.strip() for x in m.group(2).split('|')]
            if len(cols) != 3:
                raise SystemExit(f'palace_stories.txt {n}줄: "요소: 이모지 | 사물 | 이유" 형식이 아님')
            st['objs'][m.group(1)] = {'e': cols[0], 'thing': cols[1], 'why': cols[2]}
    return topics


def check(root):
    root = Path(root)
    combos = parse_combos(read(root / 'combos.txt'))
    stories = parse_stories(read(root / 'palace_stories.txt'))
    errors, warns = [], []

    for t in stories:
        name = t['topic']
        src = combos.get(name)
        if src is None:
            errors.append(f'[{name}] combos.txt에 공통형 주제가 없음')
            continue
        if len(t['stations']) != len(src):
            errors.append(f'[{name}] 장소 {len(t["stations"])}개, 콤보 {len(src)}개')
        things, emojis = {}, {}
        for i, (st, combo) in enumerate(zip(t['stations'], src), 1):
            where = f'[{name}] {i}. {st["name"]}'
            if st['combo'] != combo:
                errors.append(f'{where}: 콤보 {" / ".join(st["combo"])} ≠ combos.txt {" / ".join(combo)}')
            marks = re.findall(r'\{[^}]+\}\[([^\]]+)\]', st['story'])
            if marks != combo:
                errors.append(f'{where}: 이야기 표시 순서 {marks} ≠ 콤보 {combo}')
            for el in combo:
                o = st['objs'].get(el)
                if not o:
                    errors.append(f'{where}: "{el}" 사물 줄이 없음')
                    continue
                for seen, key in ((things, o['thing']), (emojis, o['e'])):
                    if key in seen:
                        warns.append(f'{where}: "{key}"가 {seen[key]}에서도 쓰임')
                    seen[key] = f'{i}번 장소'

    missing = [n for n in combos if n not in {t['topic'] for t in stories}]
    if missing:
        warns.append('궁전이 아직 없는 공통형 주제: ' + ', '.join(missing))
    for w in warns:
        print('주의:', w)
    if errors:
        for e in errors:
            print('오류:', e)
        raise SystemExit(f'palace_stories.txt 오류 {len(errors)}개 — 빌드를 멈춥니다')
    print(f'palace_stories.txt: 주제 {len(stories)}개, 장소 {sum(len(t["stations"]) for t in stories)}개 확인')


if __name__ == '__main__':
    sys.stdout.reconfigure(errors='replace')  # 윈도우 콘솔(cp949)에서 이모지 출력이 죽지 않게
    check(sys.argv[1] if len(sys.argv) > 1 else '.')
