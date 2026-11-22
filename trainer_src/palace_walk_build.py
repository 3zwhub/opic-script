"""콤보 궁전 3D 워크스루: palace_stories.txt + combos.txt → palace_walk.html (프로젝트 폴더, docs 폴더)

    python -I trainer_src/palace_walk_build.py .
    python -I trainer_src/palace_walk_build.py . --beats     # 이야기를 사물별 한 줄로 나눈 결과만 출력

- 이야기는 사물마다 한 줄(장면)씩 나눠 보여 줍니다. 나누는 자리는 자동으로 고릅니다:
  두 사물 표시 사이의 마지막 마침표 → 마지막 쉼표 → 마지막 연결 어미(~며, ~자, ~어서...) → 앞 사물 바로 뒤.
  원하는 자리에서 끊고 싶으면 이야기 줄에 ' / ' 를 넣으면 그 자리를 씁니다 (콤보 궁전 탭에서는 보이지 않음).
- 주제별 바닥·벽 분위기는 아래 THEME 표에서 고릅니다. 없는 주제는 home.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from palace_build import parse_stories, read  # noqa: E402

THEME = {
    '가구': 'home', '가족친구': 'home', '재활용': 'concrete', '산업': 'expo', '음식점': 'street', '모임': 'street',
    '식품(추정)': 'mart', '건강': 'park', '지형': 'beach', '인터넷': 'pcbang', '전화기': 'mart', '기술': 'mart',
    '날씨': 'park', '교통': 'marble', '패션': 'street', '은행': 'marble', '호텔': 'marble', '예약': 'mart',
    '자유시간': 'street', '휴일': 'road',
}
# 공간별 사물 모형 (주제, 공간 번호 0부터): 사물 순서대로 템플릿의 B.<이름>. 표에 없는 공간은 받침대 + 이모지
BESPOKE = {
    ('가구', 0): ['armchair', 'lsofa', 'bed'], ('가구', 1): ['shelf', 'desks', 'ivory'],
    ('재활용', 0): ['r_daysign', 'r_flatbox', 'r_tissue'], ('재활용', 1): ['r_bins', 'r_can', 'r_papers'],
    ('재활용', 2): ['r_jar', 'r_cart', 'r_trashbag'], ('재활용', 3): ['r_truck', 'r_newspaper'], ('재활용', 4): ['r_board', 'r_elevator'],
    ('산업', 0): ['i_dishwasher', 'i_fishbox', 'i_chip'], ('산업', 1): ['i_badge', 'i_magnet', 'i_certs'],
    ('산업', 2): ['i_hqmodel', 'i_books', 'i_robot'], ('산업', 3): ['i_tvs', 'i_robovac'], ('산업', 4): ['i_resume', 'i_crowd'],
    ('음식점', 0): ['f_bksign', 'f_tray', 'f_shrimp'], ('음식점', 1): ['f_grill', 'f_bell', 'f_babychair'],
    ('음식점', 2): ['f_drivethru', 'f_chicken', 'f_pizza'], ('음식점', 3): ['f_menu', 'f_scale'],
    ('음식점', 4): ['f_display', 'f_aboard'], ('음식점', 5): ['f_lunchbox', 'f_phone'],
    ('모임', 0): ['m_beers', 'm_fish', 'm_pills'], ('모임', 1): ['m_mirrorball', 'm_tree', 'm_pump'],
    ('모임', 2): ['m_photos', 'm_gavel'], ('모임', 3): ['m_speaker', 'm_bottles'],
    ('식품(추정)', 0): ['g_broccoli', 'g_magnifier', 'g_lunch'], ('식품(추정)', 1): ['g_mackerel', 'g_milk', 'g_salad'], ('식품(추정)', 2): ['g_stew', 'g_onigiri', 'g_pharmacy'], ('식품(추정)', 3): ['g_boxes', 'g_onion'],
    ('건강', 0): ['h_sweetpotato', 'h_shoes', 'h_watch'], ('건강', 1): ['h_basket', 'h_tray', 'h_tv'], ('건강', 2): ['h_medal', 'h_meditation', 'h_phoneoff'], ('건강', 3): ['h_stetho', 'h_thermo'], ('건강', 4): ['h_tape', 'h_erdoor'],
    ('지형', 0): ['t_map', 't_hiker', 't_bucket'], ('지형', 1): ['t_sandcastle', 't_parasols', 't_cottage'], ('지형', 2): ['t_doll', 'm_beers', 't_crab'], ('지형', 3): ['t_torii', 't_shell', 't_calendar'], ('지형', 4): ['t_flightboard', 't_armistice'],
    ('인터넷', 0): ['n_search', 'n_headline', 'n_modem'], ('인터넷', 1): ['n_alerts', 'n_youtube', 'n_hourglass'], ('인터넷', 2): ['n_banking', 'n_crt', 'n_report'], ('인터넷', 3): ['n_mukbang', 'n_charging', 'n_catpiano'], ('인터넷', 4): ['n_shorts', 'n_dogcook', 'n_daycal'], ('인터넷', 5): ['n_phishing', 'n_grandma'],
    ('전화기', 0): ['p_camera', 'p_payment', 'p_brick'], ('전화기', 1): ['p_earbuds', 'p_flip', 'p_battery'], ('전화기', 2): ['p_talkbubble', 'p_dishes', 'p_voicemail'], ('전화기', 3): ['p_tiktok', 'p_walkcall', 'p_galaxy'], ('전화기', 4): ['p_capsule', 'p_turtles'],
    ('기술', 0): ['k_kiosk', 'k_myphone', 'p_brick'], ('기술', 1): ['k_navi', 'k_atlas', 'k_taxi'],
    ('날씨', 0): ['w_tree', 'w_slush', 'w_typhoon'], ('날씨', 1): ['w_calendar', 'w_coffee', 'w_snowman'], ('날씨', 2): ['w_watermelon', 'w_thermometer', 'w_flood'],
    ('교통', 0): ['v_bus', 'v_card', 'v_trains'], ('교통', 1): ['v_cars', 'v_map', 'v_traffic'],
    ('패션', 0): ['s_mannequin', 's_tshirt', 's_bellbottom'], ('패션', 1): ['s_scarf', 's_ytscreen', 's_shoes'], ('패션', 2): ['s_sunglasses', 's_parcels', 's_sweater'], ('패션', 3): ['s_billboard', 's_pricetag', 's_mirror'],
    ('은행', 0): ['b_fxboard', 'b_bankapp', 'b_piggy'], ('은행', 1): ['b_guard', 'b_passbook', 'b_ticket'],
    ('호텔', 0): ['o_revolving', 'o_cardkey', 'o_sunrise'], ('호텔', 1): ['o_pool', 'o_massage', 'o_suitcase'],
    ('예약', 0): ['y_directory', 'y_sms', 'y_hairdresser'], ('예약', 1): ['y_scaler', 'y_scissors', 'y_ring'],
    ('자유시간', 0): ['l_tent', 'l_bag', 'l_tickets'], ('자유시간', 1): ['l_bike', 'm_beers', 'l_hourglass'], ('자유시간', 2): ['l_cards', 'l_exam', 'l_pasta'],
    ('휴일', 0): ['v_cars', 'd_songpyeon', 'd_coaster'], ('휴일', 1): ['d_gate', 'd_icecream', 'd_popcorn'], ('휴일', 2): ['d_calendar', 'd_bottles'],
    ('가족친구', 0): ['c_boots', 'c_cups', 'c_tacos'], ('가족친구', 1): ['c_dog', 'c_clock', 'c_photo'], ('가족친구', 2): ['c_golf', 'c_beans', 'c_doorbell'], ('가족친구', 3): ['c_slippers', 'c_dinner', 'c_curry'], ('가족친구', 4): ['c_balance', 'c_cushion'],
}

MARK = re.compile(r'\{([^}]+)\}\[([^\]]+)\]')


def parse_signals(text):
    """공통형 주제의 요소별 {유형, 신호}"""
    out, topic, el = {}, None, None
    for line in text.splitlines():
        if line.startswith('== '):
            topic = out.setdefault(line[3:].split('|')[0].strip(), {}) if '공통형' in line else None
        elif topic is None:
            continue
        elif line.startswith('- '):
            el = topic.setdefault(line[2:].strip(), {})
        elif el is not None and (m := re.match(r'  (유형|신호): (.+)', line)):
            el[m.group(1)] = m.group(2).strip()
    return out


CONN = re.compile(r'(며|고|자|서|니|데|면|다|다가|더니|어|아|여|져|쳐|워|해)$')
AUX = re.compile(r'^(있|둔|놓|보|버|주|온|간|대|나|다니)')


def adnominal(w):
    """'다니던', '먹은', '둔'처럼 뒤 명사를 꾸미는 말이면 True (앞 연결 어미에서 끊으면 어색함)"""
    return bool(w) and w[-1] in '던은'


def connective_cut(seg):
    """두 사물 사이에 문장부호가 없을 때: 마지막 연결 어미 뒤, 없으면 앞 사물에 붙은 말 바로 뒤"""
    words = [(m.group(1), m.end()) for m in re.finditer(r'(\S+)\s', seg)]
    start = 0 if seg[:1].isspace() else 1          # 앞 사물에 붙은 조사(가, 에서...)는 건너뜀
    best = None
    for i in range(start, len(words)):
        w, end = words[i]
        nxt = words[i + 1][0] if i + 1 < len(words) else ''
        if CONN.search(w) and not w.endswith('에서') and not AUX.match(nxt) and not adnominal(nxt):
            best = end
    if best is not None:
        return best
    if words:
        return words[0][1]
    return len(seg)


def split_beats(story):
    """사물 표시마다 한 줄. 반환: ['...{구절}...', ...] (표시의 [요소]는 뺌)"""
    if ' / ' in story:
        parts = [p.strip() for p in story.split(' / ')]
    else:
        ms = list(MARK.finditer(story))
        cuts = []
        for a, b in zip(ms, ms[1:]):
            seg, cut = story[a.end():b.start()], None
            for pat in (r'[.!?] ', r'[,，] '):
                hits = [m.end() for m in re.finditer(pat, seg)]
                if hits:
                    cut = hits[-1]
                    break
            if cut is None:
                cut = connective_cut(seg)
            cuts.append(a.end() + cut)
        pts = [0] + cuts + [len(story)]
        parts = [story[x:y].strip() for x, y in zip(pts, pts[1:])]
    return [MARK.sub(r'{\1}', p) for p in parts]


def build_data(root):
    stories = parse_stories(read(root / 'palace_stories.txt'))
    signals = parse_signals(read(root / 'combos.txt'))
    data = []
    for t in stories:
        sig = signals.get(t['topic'], {})
        stations = []
        for si, st in enumerate(t['stations']):
            beats = split_beats(st['story'])
            if len(beats) != len(st['combo']) or any(b.count('{') != 1 for b in beats):
                raise SystemExit(f"[{t['topic']}] {st['name']}: 이야기를 사물 {len(st['combo'])}개로 나누지 못함 — ' / ' 로 직접 나눠 주세요")
            items = []
            for i, el in enumerate(st['combo']):
                o = st['objs'][el]
                it = {'key': el, 'type': sig.get(el, {}).get('유형', ''), 'signal': sig.get(el, {}).get('신호', ''),
                      'emoji': o['e'], 'thing': o['thing'], 'beat': beats[i]}
                if (t['topic'], si) in BESPOKE:
                    names = BESPOKE[(t['topic'], si)]
                    if len(names) != len(st['combo']):
                        raise SystemExit(f"BESPOKE[{t['topic']}, {si}]: 모형 {len(names)}개, 사물 {len(st['combo'])}개")
                    it['build'] = names[i]
                items.append(it)
            stations.append({'name': st['name'], 'bg': st['signs'], 'items': items})
        data.append({'topic': t['topic'], 'palace': t['palace'], 'theme': THEME.get(t['topic'], 'home'), 'stations': stations})
    return data


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    root = Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else '.')
    data = build_data(root)
    if '--beats' in sys.argv:
        for t in data:
            for st in t['stations']:
                print(f"[{t['topic']}] {st['name']}")
                for it in st['items']:
                    print('   |', it['beat'])
        return
    blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    page = read(HERE / 'palace_walk_template.html').replace('/*DATA*/null', blob, 1)
    page = '<!doctype html>\n<html lang="ko">\n<meta charset="utf-8">\n' + page
    for dst in (root / 'palace_walk.html', root / 'docs' / 'palace_walk.html'):
        dst.write_text(page, encoding='utf-8', newline='\n')
        print('written', dst, len(page) // 1024, 'KB')
    print(f"주제 {len(data)}개, 공간 {sum(len(t['stations']) for t in data)}개")


if __name__ == '__main__':
    main()
