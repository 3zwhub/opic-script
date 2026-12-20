// =========================================================================
//  돌발 답변 복습: 다음 할 것 하나씩 · 언제 멈춰도 이어서
//  - 카드 하나 = 답변 하나. 만능 답변은 그 답변을 쓰는 질문 중 하나가 나와 첫 문장 바꾸기도 함께 연습됩니다
//  - 새 답변 → 2·4·7일째 통암송 → 그 뒤 15초 점검(7·14·30일). 15초에서 '모름'이면 다시 통암송으로
//  - 시험 7일 전부터 새 답변을 쉬고, 3일 전부터 외운 답변 전체를 3일에 나눠 통암송
//  - 오늘 할 일은 매번 새로 계산합니다. 끝낸 것은 다음 날짜로 넘어가 빠지고,
//    외우던 답변은 part 에 덩어리·단계까지 남아서 다음에 '이어서 하기'를 누르면 그 자리부터 나옵니다
//  - 상태는 localStorage(KEY) 하나에 둡니다 (이 기기에만)
//  주소: #/review · #/review/run · #/review/progress · #/review/combo
// =========================================================================
const AnsReview = {
    KEY: 'opicTrainer.dolbal',
    // 새 답변이 나오는 주제 순서: 새로 외울 단어가 적은 주제부터
    ROAD: ['호텔', '날씨', '자유시간', '가구', '휴일', '교통', '식품', '은행', '예약', '모임', '건강', '가족친구', '지형', '패션', '재활용', '산업', '기술', '전화기', '인터넷', '음식점'],
    NEW_PER_DAY: 2, CHECK_CAP: 15, FRAME_NEW: 5,
    FULL_DAYS: [2, 4, 7],              // 외운 날로부터 통암송하는 날
    CHECK_IV: [7, 14, 30],             // 그 뒤 15초 점검 간격
    FRAME_IV: [1, 2, 4, 7, 14, 30],
    LVS: ['전체 읽기', '키워드', '첫 글자', '단서 없이'],

    // ---------------- 데이터 (combos.txt 공통형 + 답변 파일) ----------------
    // 질문 하나 = { key, t, n, info, ans, script, q(영어 질문), ko, first(이 질문용 첫 문장), own(첫 문장을 안 바꿈), type, signal }
    questions() {
        const sig = [Data.model, Data.byKey, Data.combosUpdatedAt];
        if (this._qc && this._qcSig.every((x, i) => x === sig[i])) return this._qc;
        const out = [];
        Data.topics('공통형').forEach(t => t.chain.forEach(n => {
            const info = Data.el(t, n), s = info.scripts[0];
            if (!s) return;
            const q = Data.question(info);
            out.push({ key: t.name + '/' + n, t, n, info, ans: s.id, script: s, q: q.en, ko: q.ko, first: info.opener || U.sentences(s.answer)[0] || '', own: !info.opener || info.opener === U.sentences(s.answer)[0], type: Data.guessType(info), signal: info.signal });
        }));
        this._qc = out; this._qcSig = sig; this._ord = null; this._sc = new Map();
        return out;
    },
    answers() { return [...new Set(this.questions().map(q => q.ans))]; },
    qOf(a) { return this.questions().filter(q => q.ans === a); },
    // 답변이 '자기 질문'으로 들어 있는 주제 (첫 문장을 안 바꾸는 질문의 주제)
    homeT(a) { const qs = this.qOf(a); return ((qs.find(q => q.own) || qs[0]) || {}).t; },
    ansIn(t) { return [...new Set(this.questions().filter(q => q.t === t).map(q => q.ans))]; },
    roadTopics() { return this.ROAD.map(n => Data.topic(n)).filter(Boolean); },
    // 새 답변 순서: 주제 순서대로, 여러 주제에 걸친 만능 답변은 처음 나온 주제에서
    order() {
        this.questions();
        if (this._ord) return this._ord;
        const seen = new Set(), out = [];
        [...this.roadTopics(), ...Data.topics('공통형')].forEach(t => this.ansIn(t).forEach(a => { if (!seen.has(a)) { seen.add(a); out.push(a); } }));
        return (this._ord = out);
    },
    script(a) { return Data.byKey.get(a); },
    title(a) { const s = this.script(a); return s ? s.title : ''; },
    // 답변 문장과 문장 키워드: [[문장, [키워드]]]
    base(a) {
        this.questions();
        if (!this._sc.has(a)) { const s = this.script(a), kws = Kw.forScript(s).sents; this._sc.set(a, U.sentences(s.answer).map((x, i) => [x, (kws[i] && kws[i].kws) || []])); }
        return this._sc.get(a);
    },
    // 이 질문으로 들을 때의 문장: 만능 답변이면 첫 문장만 바뀜
    sents(a, q) { const s = this.base(a).map(x => [x[0], x[1]]); if (q && !q.own && q.first) s[0] = [q.first, []]; return s; },
    words(a) { return this.base(a).reduce((n, x) => n + x[0].split(/\s+/).filter(Boolean).length, 0); },
    frames() { return DOLBAL_FRAMES.flatMap(g => g.items.map(f => ({ ...f, type: g.type }))); },

    // ---------------- 상태 ----------------
    S() {
        if (!this._s) this._s = Object.assign({ cards: {}, frames: {}, exam: '', day: null, part: null }, U.lsGet(this.KEY, {}));
        return this._s;
    },
    save() { U.lsSet(this.KEY, this._s); },
    add(s, n) { return U.today(U.daysBetween(U.today(), s) + n); },
    md(s) { const [, m, d] = s.split('-').map(Number); return `${m}월 ${d}일`; },
    dToExam() { const e = this.S().exam; return e ? U.daysBetween(U.today(), e) : null; },
    card(a) { return this.S().cards[a]; },

    // ---------------- 오늘 할 일 ----------------
    plan() {
        const S = this.S(), t = U.today(), C = S.cards, dx = this.dToExam();
        if (!S.day || S.day.d !== t) S.day = { d: t, cnt: {} };
        const cnt = S.day.cnt, learned = Object.keys(C).filter(a => this.script(a));
        const full = learned.filter(a => C[a].st < 3 && C[a].learn !== t && C[a].due <= t).sort((a, b) => C[a].due < C[b].due ? -1 : 1);
        let check = learned.filter(a => C[a].st >= 3 && C[a].due <= t).sort((a, b) => C[a].lv - C[b].lv || (C[a].due < C[b].due ? -1 : 1)).slice(0, Math.max(0, this.CHECK_CAP - (cnt.check || 0)));
        let sweep = [];
        if (dx !== null && dx >= 1 && dx <= 3) {   // 시험 3일 전부터: 외운 답변 전체를 3일에 나눠 통암송
            const all = learned.filter(a => !full.includes(a)).sort(), k = 3 - dx, size = Math.ceil(all.length / 3);
            sweep = all.slice(k * size, (k + 1) * size).filter(a => C[a].sweep !== t); check = [];
        }
        const F = S.frames, fr = this.frames();
        const fDue = fr.filter(f => F[f.id] && F[f.id].due <= t);
        const fNew = fr.filter(f => !F[f.id]).slice(0, Math.max(0, this.FRAME_NEW - fr.filter(f => F[f.id] && F[f.id].start === t).length));
        const learnedToday = learned.filter(a => C[a].learn === t), noNew = dx !== null && dx >= 0 && dx <= 7;
        const part = S.part && !C[S.part.a] && this.script(S.part.a) ? S.part.a : null;
        const room = Math.max(0, this.NEW_PER_DAY - learnedToday.length);
        const fresh = noNew ? [] : this.order().filter(a => !C[a] && a !== part).slice(0, Math.max(0, room - (part ? 1 : 0)));
        const night = learnedToday.filter(a => C[a].night !== t);
        return { part, full, check, sweep, frames: [...fDue, ...fNew], fresh, night, noNew, dx };
    },
    // 하던 외우기 → 통암송 → 시험 전 통암송 → 15초 점검 → 뼈대 → 새 답변 → 자기 전
    queue(p) {
        return [...(p.part ? [{ k: 'fresh', x: p.part }] : []), ...p.full.map(x => ({ k: 'full', x })), ...p.sweep.map(x => ({ k: 'sweep', x })),
            ...p.check.map(x => ({ k: 'check', x })), ...p.frames.map(x => ({ k: 'frames', x })), ...p.fresh.map(x => ({ k: 'fresh', x })), ...p.night.map(x => ({ k: 'night', x }))];
    },
    counts() {
        const p = this.plan(), Q = this.queue(p), doneN = Object.values(this.S().day.cnt).reduce((n, x) => n + x, 0);
        return { p, Q, doneN, total: doneN + Q.length };
    },
    describe(it) {
        const a = it.x, T = () => `${a} ${this.title(a)}`, S = this.S();
        if (it.k === 'fresh') {
            const P = S.part && S.part.a === a ? S.part : null;
            if (!P) return ['새 답변 시작', T()];
            return ['새 답변 이어서', `${T()} · ` + (P.ph === 'c' ? `덩어리 ${P.j + 1}/${this.chunks(this.base(a).length).length} · ${this.LVS[P.lv]} 단계부터` : P.ph === 'f' ? '막힌 덩어리 다시' : '마지막 통으로 말하기')];
        }
        if (it.k === 'full') return [`통암송 · ${this.FULL_DAYS[S.cards[a].st] || 7}일차`, T()];
        if (it.k === 'sweep') return ['시험 전 통암송', T()];
        if (it.k === 'check') return ['15초 점검', '질문 하나에 30초'];
        if (it.k === 'frames') return ['뼈대 문장', it.x.ko];
        return ['자기 전 한 번 더', T()];
    },
    GROUPS: [['full', '통암송', '외운 지 2·4·7일째'], ['sweep', '시험 전 통암송', '외운 답변 전체를 3일에 나눠서'], ['check', '15초 점검', '첫 문장과 이야기 순서'], ['frames', '뼈대 문장', '뜻을 보고 영어로'], ['fresh', '새 답변', '하루 2개, 주제 순서대로'], ['night', '자기 전 한 번 더', '오늘 외운 답변을 통으로']],
    bar(doneN, total) { return `<div class="bar flex-1"><span style="width:${total ? Math.round(doneN / total * 100) : 100}%"></span></div>`; },

    // ---------------- 복습 화면 ----------------
    home(el) {
        UI.title('돌발 답변 복습', true);
        const { p, Q, doneN, total } = this.counts(), cnt = this.S().day.cnt, nx = Q.length ? this.describe(Q[0]) : null;
        const left = { full: p.full.length, sweep: p.sweep.length, check: p.check.length, frames: p.frames.length, fresh: p.fresh.length + (p.part ? 1 : 0), night: p.night.length };
        el.innerHTML = `<div class="wrap space-y-3">
            <div class="card rv-next">${nx ? `<div class="text-xs muted">다음${p.dx !== null && p.dx >= 0 ? ` · 시험 D-${p.dx}` : ''}</div><div class="nt">${U.esc(nx[0])}</div><div class="text-sm muted wrap-text">${U.esc(nx[1])}</div>
                <button class="btn btn-primary w-full mt-3 rv-go" data-act="go"><i class="fas fa-play"></i> ${doneN || p.part ? '이어서 하기' : '시작'}</button>`
                : `<div class="nt">오늘 할 일 끝</div><div class="text-sm muted">${p.noNew ? '시험 7일 전이라 새 답변은 쉬어요.' : '내일 또 이어서 해요.'}</div>`}</div>
            <div class="card">
                <div class="flex items-center gap-2 mb-1"><span class="font-bold">오늘 ${doneN} / ${total}</span>${this.bar(doneN, total)}</div>
                ${this.GROUPS.map(([k, t, d]) => { const c = cnt[k] || 0, n = left[k]; if (!c && !n && k !== 'fresh') return '';
                    return `<div class="rv-task ${n ? '' : 'done'}"><span class="n">${n || '✓'}</span><span><b>${t}</b><br><span class="text-xs muted">${k === 'fresh' && p.noNew && !n ? '시험 7일 전이라 쉼' : d}</span></span><span class="text-xs muted">${c ? c + '개 함' : ''}</span></div>`; }).join('')}
                <p class="text-xs muted mt-2">언제 멈춰도 돼요. 끝낸 건 저장되고, 외우던 답변은 그 덩어리·단계부터 이어집니다. 한 개에 통암송 1~2분, 15초 점검 30초, 뼈대 15초, 외우기 한 단계 1분 안팎.</p>
            </div>
            <button class="row-item" data-act="progress"><span class="num"><i class="fas fa-chart-simple"></i></span><span class="flex-1"><b>진도와 시험일</b><br><span class="text-xs muted">주제 순서, 외운 답변, 다음 시험 날짜, 콤보 순서 점검</span></span><i class="fas fa-chevron-right text-gray-300"></i></button>
        </div>`;
        UI.bind(el, {
            go: () => { TTS.unlock(); location.hash = '#/review/run'; },
            progress: () => { location.hash = '#/review/progress'; }
        });
    },

    // ---------------- 진도 ----------------
    progress(el) {
        UI.title('돌발 진도', true);
        const S = this.S(), C = S.cards, all = this.answers(), got = all.filter(a => C[a]), qs = this.questions(), dx = this.dToExam();
        const W = all.reduce((n, a) => n + this.words(a), 0), w = got.reduce((n, a) => n + this.words(a), 0);
        const ts = this.roadTopics(), nowT = ts.find(t => this.ansIn(t).some(a => !C[a])), fr = this.frames();
        const comboN = this.comboPool().length;
        el.innerHTML = `<div class="wrap space-y-3">
            <div class="card"><div class="grid grid-cols-2 gap-2 text-center">
                <div class="rv-stat"><div class="text-2xl font-bold">${got.length}/${all.length}</div><div class="text-xs muted">외운 답변 (굳은 것 ${got.filter(a => C[a].st >= 3 && C[a].lv >= 1).length})</div></div>
                <div class="rv-stat"><div class="text-2xl font-bold">${W ? Math.round(w / W * 100) : 0}%</div><div class="text-xs muted">${w.toLocaleString()} / ${W.toLocaleString()}단어</div></div>
                <div class="rv-stat"><div class="text-2xl font-bold">${qs.filter(q => C[q.ans]).length}/${qs.length}</div><div class="text-xs muted">답할 수 있는 질문</div></div>
                <div class="rv-stat"><div class="text-2xl font-bold">${fr.filter(f => S.frames[f.id]).length}/${fr.length}</div><div class="text-xs muted">시작한 뼈대 문장</div></div></div></div>
            <div class="card"><div class="field"><label for="rvExam">다음 시험</label><input type="date" id="rvExam" value="${U.esc(S.exam || '')}"></div>
                <p class="text-xs muted mt-2">${dx === null ? '날짜를 정하면 7일 전부터 새 답변을 쉬고, 3일 전부터 전체 통암송을 냅니다.' : dx < 0 ? '지난 날짜예요.' : `D-${dx} · ${dx <= 3 ? '전체 통암송 기간' : dx <= 7 ? '새 답변 쉬는 기간' : '평소대로'}`}</p></div>
            <div class="card"><div class="font-bold">주제 순서</div><p class="text-xs muted mb-2">새로 외울 단어가 적은 주제부터. 새 답변은 이 순서로 나옵니다.</p>
                ${ts.map((t, i) => { const L = this.ansIn(t), g = L.filter(a => C[a]).length; return `<div class="rv-road ${t === nowT ? 'now' : ''}"><span class="muted text-xs">${i + 1}</span><span>${U.esc(t.name)}</span><span class="bar"><span style="width:${L.length ? g / L.length * 100 : 0}%"></span></span><span class="text-xs muted text-right">${g}/${L.length}</span></div>`; }).join('')}</div>
            <div class="card"><div class="font-bold">콤보 순서 점검</div>
                <p class="text-xs muted mb-2">답변을 다 외운 콤보 3개를 시험처럼 이어서 15초 점검합니다. 연습만 하고 복습 날짜는 바꾸지 않아요. 지금 할 수 있는 콤보 ${comboN}개.</p>
                <button class="btn btn-soft" data-act="combo" ${comboN ? '' : 'disabled'}><i class="fas fa-route"></i> 콤보 순서로 점검</button></div>
        </div>`;
        el.querySelector('#rvExam').onchange = e => { S.exam = e.target.value; this.save(); this.progress(el); };
        UI.bind(el, { combo: () => { TTS.unlock(); location.hash = '#/review/combo'; } });
    },
    comboPool() {
        const pool = [];
        Data.topics('공통형').forEach(t => t.combos.forEach(c => {
            const qs = c.map(n => this.questions().find(q => q.t === t && q.n === n));
            if (qs.every(q => q && this.card(q.ans))) pool.push({ t, qs });
        }));
        return pool;
    },

    // ---------------- 실행 공통 ----------------
    aloud() { return Settings.v.mute ? '속으로(입 모양으로)' : '소리 내'; },
    muteNote() { return Settings.v.mute ? '<p class="mute-note mb-2"><i class="fas fa-volume-xmark"></i> 무음 모드: 소리는 나오지 않아요. 입 모양이나 속으로 말하고, 판정은 평소처럼 해요.</p>' : ''; },
    // 실행 화면 한 장: 위에 그만·오늘 진행, 아래 카드
    frame_(inner, kind) {
        const el = this.el, { doneN, total } = this.counts();
        UI.sayMap.clear();
        UI.title(kind, true);
        el.innerHTML = `<div class="wrap space-y-3">
            <div class="flex items-center gap-2"><button class="btn btn-gray text-sm" data-act="stop">그만</button>${this.bar(doneN, total)}<span class="text-xs muted">오늘 ${doneN} / ${total}</span></div>
            <div class="card" id="rvCard">${this.muteNote()}${inner}</div></div>`;
        el.scrollTop = 0; UI.el.scrollTop = 0;
    },
    $(id) { return this.el.querySelector('#' + id); },
    hearBtn(text, cls = 'btn btn-gray flex-1') { return `<button class="${cls} snd" ${UI.say(text)}><i class="fas fa-volume-high"></i> 듣기</button>`; },
    qHead(q) {
        return `<div class="flex justify-between items-center gap-2 text-xs muted"><span>${U.esc(q.t.name)} · ${U.esc(q.n)}</span>${U.typeChip(q.type)}</div>
            <div class="flex gap-2 items-start mt-1"><button class="icon-btn flex-shrink-0 snd" ${UI.say(q.q)} aria-label="질문 듣기"><i class="fas fa-volume-high"></i></button><p class="font-medium">${U.esc(q.q)}</p></div>
            <p class="text-xs muted">${U.esc(q.ko)}</p>`;
    },
    autoAsk(q) { if (Settings.v.autoQuestion) TTS.play(q.q, 'once'); },
    pickList(s, hint) {
        return `<ul class="rv-sents" id="rvSs">${s.map((x, i) => `<li class="pick" data-i="${i + 1}"><span class="sentence-num">${U.circled(i + 1)}</span><span>${U.esc(x[0])}</span></li>`).join('')}</ul><p class="text-xs muted">${hint}</p>`;
    },
    bindPick(picked) {
        this.$('rvSs').onclick = e => {
            const li = e.target.closest('li'); if (!li) return;
            const i = +li.dataset.i; picked.has(i) ? picked.delete(i) : picked.add(i); li.classList.toggle('on');
            this.$('rvOk').disabled = !!picked.size; this.$('rvNg').disabled = !picked.size;
        };
    },
    on(id, fn) { const b = this.$(id); if (b) b.onclick = fn; },

    run(el) {
        this.el = el; this.cur = null;
        const started = Date.now(), n0 = this.counts().doneN;
        UI.bind(el, { stop: () => { location.hash = '#/review'; } });
        UI.onTeardown(() => {
            clearInterval(this.timer); this.cur = null;
            const n = this.counts().doneN - n0;
            if (n > 0) DB.put('sessions', { date: U.today(), startedAt: started, mode: 'review', minutes: Math.round((Date.now() - started) / 6000) / 10, count: n }).catch(() => {});
        });
        this.step();
    },
    step() {
        clearInterval(this.timer);
        const Q = this.queue(this.plan());
        if (!Q.length) { this.cur = null; this.home(this.el); return; }
        const it = this.cur = Q[0];
        ({ full: () => this.full(it.x, it.k), sweep: () => this.full(it.x, it.k), night: () => this.full(it.x, it.k), check: () => this.check(it.x), frames: () => this.frame(it.x), fresh: () => this.learn(it.x) })[it.k]();
    },
    next() {
        clearInterval(this.timer); TTS.stop(false);
        const S = this.S();
        if (this.cur) { S.day.cnt[this.cur.k] = (S.day.cnt[this.cur.k] || 0) + 1; this.save(); }
        this.cur = null; this.step();
    },

    // 통암송: 질문 → 통으로 말하기 → 답 보기 → 첫 시도로 판정 (막히면 그 덩어리만 다시, 내일 다시 통암송)
    full(a, k) {
        const q = U.pick(this.qOf(a)), c = this.card(a), picked = new Set();
        const kind = k === 'night' ? '자기 전 한 번 더' : k === 'sweep' ? '시험 전 통암송' : `통암송 · ${c.st + 1}회째 (${this.FULL_DAYS[c.st] || 7}일차)`;
        this.frame_(`${this.qHead(q)}<p class="text-sm mt-3">처음부터 끝까지 <b>통으로</b> 말한 다음 답을 여세요. 판정은 첫 시도로만 합니다.</p>
            <button class="btn btn-primary w-full mt-3" id="rvOpen">말했어요, 답 보기</button>`, kind);
        this.autoAsk(q);
        this.on('rvOpen', () => {
            TTS.stop(false);
            this.frame_(`${this.qHead(q)}${this.pickList(this.sents(a, q), '막힌 문장이 있으면 눌러서 표시하세요.' + (c.stuck && c.stuck.length ? ` 지난번 막힌 문장: ${c.stuck.map(U.circled).join(' ')}` : ''))}
                <div class="grid grid-cols-2 gap-2 mt-2"><button class="btn btn-green" id="rvOk">틀림없이 했어요</button><button class="btn btn-red" id="rvNg" disabled>막힌 문장 다시</button></div>`, kind);
            this.bindPick(picked);
            this.on('rvOk', () => { this.grade(a, k, true, []); this.next(); });
            this.on('rvNg', () => { const st = [...picked].sort((x, y) => x - y); this.grade(a, k, false, st); this.relearn(a, q, st, () => this.next(), kind); });
        });
    },
    grade(a, k, ok, stuck) {
        const c = this.card(a), t = U.today();
        c.hist = [...(c.hist || []), { d: t, k, ok }].slice(-20); c.stuck = stuck;
        if (k === 'night') { c.night = t; return this.save(); }
        if (k === 'sweep') { c.sweep = t; return this.save(); }
        if (!ok) { c.due = U.today(1); return this.save(); }
        if (c.st < 3) {
            c.st++;
            c.due = c.st < 3 ? this.add(c.learn, this.FULL_DAYS[c.st]) : U.today(this.CHECK_IV[0]);
            if (c.due <= t) c.due = U.today(1);
            if (c.st >= 3) c.lv = 0;
        } else c.due = U.today(this.CHECK_IV[c.lv]);   // 15초에서 '모름'으로 돌아온 통암송
        this.save();
    },

    // 덩어리: 3문장씩, 끝에 1문장만 남으면 앞 덩어리에 붙임
    chunks(n) { const out = []; for (let i = 0; i < n; i += 3) out.push([...Array(Math.min(3, n - i)).keys()].map(j => i + j)); if (out.length > 1 && out[out.length - 1].length === 1) out[out.length - 2].push(...out.pop()); return out; },
    initials(s) { return s.replace(/\p{L}[\p{L}'’]*/gu, w => w[0] + '_'.repeat(Math.min(w.length - 1, 5))); },
    cue(x, lv) {
        if (lv === 0) return U.esc(x[0]);
        if (lv === 1) return x[1].length ? x[1].map(k => `<span class="chip chip-blue" style="margin:2px">${U.esc(k)}</span>`).join(' … ') : `<span class="chip chip-blue">${U.esc(x[0].split(/\s+/).slice(0, 3).join(' '))}</span> …`;
        if (lv === 2) return `<span class="rv-ini">${U.esc(this.initials(x[0]))}</span>`;
        return '<span class="missing">— 단서 없이 —</span>';
    },
    lvName(lv) { return [`전체 보고 ${this.aloud()} 읽기 (두 번)`, '키워드만 보고 말하기', '첫 글자만 보고 말하기', '단서 없이 말하기'][lv]; },
    // 덩어리 하나를 단서 줄이며 (from 단계부터). onLv 는 단계마다 불려서 이어 하기 자리를 저장
    drill(a, q, idx, sub, kind, done, from = 0, onLv) {
        const s = this.sents(a, q); let lv = from;
        const draw = () => {
            if (onLv) onLv(lv);
            this.frame_(`<div class="rv-levels mb-2">${[0, 1, 2, 3].map(i => `<span class="${i <= lv ? 'on' : ''}"></span>`).join('')}</div>
                <div class="text-xs muted">${U.esc(sub)}</div><div class="font-bold text-lg">${this.lvName(lv)}</div>
                <ul class="rv-sents answer-text">${idx.map(i => `<li><span class="sentence-num">${U.circled(i + 1)}</span><span class="rv-cue">${this.cue(s[i], lv)}</span></li>`).join('')}</ul>
                <div class="flex gap-2">${this.hearBtn(idx.map(i => s[i][0]).join(' '))}${lv ? '<button class="btn btn-gray flex-1" id="rvPeek">잠깐 보기</button>' : ''}</div>
                <button class="btn btn-primary w-full mt-2" id="rvNx">${lv < 3 ? '다음 단계' : '이 덩어리 끝'}</button>`, kind);
            this.on('rvPeek', () => { this.el.querySelectorAll('.rv-cue').forEach((e, j) => { e.textContent = s[idx[j]][0]; }); this.$('rvPeek').disabled = true; });
            this.on('rvNx', () => { TTS.stop(false); if (lv < 3) { lv++; draw(); } else done(); });
        };
        draw();
    },
    // 막힌 문장이 든 덩어리만 첫 글자 단계부터 다시
    relearn(a, q, stuck, done, kind) {
        const cs = this.chunks(this.sents(a, q).length).filter(c => c.some(i => stuck.includes(i + 1)));
        let j = 0;
        const go = () => j < cs.length ? this.drill(a, q, cs[j], `막힌 덩어리 다시 ${j + 1}/${cs.length} · 내일 다시 통암송`, kind, () => { j++; go(); }, 2) : done();
        go();
    },

    // 새 답변 외우기: 덩어리마다 단서 줄이기 → 질문 듣고 통으로 1회
    // 단계를 넘길 때마다 part 에 저장해서, 중간에 멈추면 다음에 그 덩어리·단계부터 이어집니다
    learn(a) {
        const S = this.S(), qs = this.qOf(a), q = qs.find(x => x.own) || qs[0], n = this.base(a).length, cs = this.chunks(n);
        const kind = `새 답변 · ${a}`, P = S.part && S.part.a === a ? S.part : null, picked = new Set();
        const setP = o => { S.part = { a, ...o }; this.save(); };
        const intro = () => {
            this.frame_(`<div class="font-bold">${U.esc(a)} ${U.esc(this.title(a))}</div>${this.qHead(q)}<p class="text-xs muted">${n}문장 · ${this.words(a)}단어${qs.length > 1 ? ` · 이 답변으로 답하는 질문 ${qs.length}개` : ''}</p>
                <p class="text-sm mt-3">${cs.length}덩어리로 나눠 외웁니다. 덩어리마다 전체 → 키워드 → 첫 글자 → 단서 없이. 마지막에 질문을 듣고 통으로 한 번 말하면 끝이에요. 중간에 멈춰도 그 단계부터 이어집니다.</p>
                <button class="btn btn-primary w-full mt-3" id="rvGo2">외우기 시작</button>`, kind);
            this.on('rvGo2', () => runChunk(0, 0));
        };
        const runChunk = (j, lv) => j >= cs.length ? whole() : this.drill(a, q, cs[j], `${a} · 덩어리 ${j + 1}/${cs.length}`, kind, () => runChunk(j + 1, 0), lv, l => setP({ ph: 'c', j, lv: l }));
        const runFix = (fx, j, lv) => j >= fx.length ? whole() : this.drill(a, q, cs[fx[j]], `막힌 덩어리 다시 ${j + 1}/${fx.length}`, kind, () => runFix(fx, j + 1, 2), lv, l => setP({ ph: 'f', fx, j, lv: l }));
        const whole = () => {
            setP({ ph: 'w' });
            this.frame_(`<div class="font-bold text-lg">질문을 듣고 통으로</div>${this.qHead(q)}<p class="text-sm mt-2">단서 없이 처음부터 끝까지. 말한 다음 확인하세요.</p>
                <button class="btn btn-primary w-full mt-3" id="rvOpen">말했어요, 확인</button>`, kind);
            this.autoAsk(q);
            this.on('rvOpen', () => {
                TTS.stop(false); picked.clear();
                this.frame_(`${this.pickList(this.sents(a, q), '막힌 문장을 누르면 그 덩어리만 다시 하고 한 번 더 통으로 말합니다.')}
                    <div class="grid grid-cols-2 gap-2 mt-2"><button class="btn btn-green" id="rvOk">틀림없이 했어요</button><button class="btn btn-red" id="rvNg" disabled>막힌 곳 다시</button></div>`, kind);
                this.bindPick(picked);
                this.on('rvOk', finishLearn);
                this.on('rvNg', () => runFix(cs.map((c, ci) => c.some(i => picked.has(i + 1)) ? ci : -1).filter(ci => ci >= 0), 0, 2));
            });
        };
        const finishLearn = () => {
            const t = U.today();
            S.cards[a] = { learn: t, st: 0, lv: 0, due: U.today(this.FULL_DAYS[0]), stuck: [], hist: [{ d: t, k: 'learn', ok: true }] };
            S.part = null; this.save();
            const others = qs.filter(x => x !== q);
            this.frame_(`<div class="text-center"><div class="text-4xl font-bold text-green-600">✓</div><div class="font-bold text-lg">${U.esc(a)} 외웠어요</div>
                <p class="text-sm muted">자기 전에 한 번 더, 그다음은 ${this.md(U.today(2))} 통암송이에요.</p></div>
                ${others.length ? `<div class="reveal mt-3"><b>이 답변으로 답하는 질문 ${qs.length}개</b><p class="text-xs muted">본문은 같고 첫 문장만 바뀝니다. 통암송과 15초 점검에서 섞여 나와요.</p>
                    ${others.map(x => `<p class="text-sm mt-2"><span class="muted text-xs">${U.esc(x.t.name)} · ${U.esc(x.n)}</span><br>${U.esc(x.own ? '(첫 문장 그대로)' : x.first)}</p>`).join('')}</div>` : ''}
                <button class="btn btn-primary w-full mt-3" id="rvNx">다음</button>`, kind);
            this.on('rvNx', () => this.next());
        };
        if (!P) intro(); else if (P.ph === 'c') runChunk(P.j, P.lv); else if (P.ph === 'f') runFix(P.fx, P.j, P.lv); else whole();
    },

    // 15초 점검: 질문 → 15초 동안 첫 문장 + 이야기 순서 → 답 보기 → 기억남·헷갈림·모름
    // grade 가 없으면 연습만 (콤보 순서 점검)
    check(a, opt = {}) {
        const q = opt.q || U.pick(this.qOf(a)), s = this.sents(a, q), c = this.card(a), kind = opt.kind || '15초 점검';
        let left = 15;
        this.frame_(`${opt.label ? `<div class="text-xs font-bold text-blue-700 mb-1">${U.esc(opt.label)}</div>` : ''}${this.qHead(q)}
            <div class="timer under text-center mt-3" id="rvTm">15</div><p class="text-sm text-center muted">첫 문장과 이야기 순서만 ${this.aloud()} 말하세요.</p>
            <button class="btn btn-primary w-full mt-3" id="rvOpen">답 보기</button>`, kind);
        this.autoAsk(q);
        const reveal = () => {
            clearInterval(this.timer); TTS.stop(false);
            const nx = this.CHECK_IV[Math.min((c.lv || 0) + 1, this.CHECK_IV.length - 1)];
            this.frame_(`${opt.label ? `<div class="text-xs font-bold text-blue-700 mb-1">${U.esc(opt.label)}</div>` : ''}${this.qHead(q)}
                <div class="reveal mt-3"><div class="text-xs muted">답변 ${U.esc(a)} · 첫 문장${q.own ? '' : ' (이 질문용)'}</div><p class="font-medium">${U.esc(s[0][0])}</p>
                <div class="text-xs muted mt-2">이야기 순서${c.stuck && c.stuck.length ? ' (빨강 = 지난번 막힌 문장)' : ''}</div>
                <ul class="rv-sents">${s.slice(1).map((x, i) => `<li class="${c.stuck && c.stuck.includes(i + 2) ? 'on' : ''}"><span class="sentence-num">${U.circled(i + 2)}</span><span>${this.cue(x, 1)}</span></li>`).join('')}</ul>
                ${this.hearBtn(s.map(x => x[0]).join(' '), 'btn btn-soft text-sm')}</div>
                ${opt.practice ? '<button class="btn btn-primary w-full mt-3" id="rvNx">다음</button>'
                : `<div class="grid grid-cols-3 gap-2 mt-3"><button class="btn btn-green" data-g="good">기억남</button><button class="btn btn-soft" data-g="hard">헷갈림</button><button class="btn btn-gray" data-g="again">모름</button></div>
                <p class="text-xs muted mt-2">기억남: ${nx}일 뒤 · 헷갈림: 2일 뒤 · 모름: 내일 통암송으로</p>`}`, kind);
            if (opt.practice) return this.on('rvNx', opt.done);
            this.el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
                const t = U.today(), g = b.dataset.g;
                if (g === 'good') { c.lv = Math.min((c.lv || 0) + 1, this.CHECK_IV.length - 1); c.due = U.today(this.CHECK_IV[c.lv]); }
                else if (g === 'hard') c.due = U.today(2);
                else { c.st = 2; c.due = U.today(1); }   // 모름: 내일 통암송으로
                c.hist = [...(c.hist || []), { d: t, k: 'check', g }].slice(-20); this.save(); this.next();
            });
        };
        this.on('rvOpen', reveal);
        clearInterval(this.timer);
        this.timer = setInterval(() => { left--; const e = this.$('rvTm'); if (e) { e.textContent = left; e.className = 'timer text-center mt-3 ' + (left <= 5 ? 'over' : 'under'); } if (left <= 0) reveal(); }, 1000);
    },

    // 뼈대: 뜻 → (첫 글자) → 영어 → 기억남·헷갈림·모름
    frame(f) {
        let h = 0;
        const mark = s => U.esc(s).replace(/\[([^\]]*)\]/g, '<span class="rv-slot">$1</span>'), plain = f.en.replace(/[[\]]/g, '');
        const draw = () => {
            this.frame_(`<div class="text-xs muted">${U.esc(f.type)} · ${U.esc(f.label)}</div><div class="text-xl font-bold mt-1 wrap-text">${U.esc(f.ko)}</div>
                ${h >= 1 ? `<p class="rv-ini mt-3">${U.esc(this.initials(f.en))}</p>` : ''}
                ${h >= 2 ? `<p class="text-lg font-medium mt-3">${mark(f.en)}</p>${f.ex ? `<p class="text-xs muted mt-1">예: ${U.esc(f.ex)}</p>` : ''}
                    <div class="grid grid-cols-3 gap-2 mt-3"><button class="btn btn-green" data-g="good">기억남</button><button class="btn btn-soft" data-g="hard">헷갈림</button><button class="btn btn-gray" data-g="again">모름</button></div>
                    <div class="mt-2">${this.hearBtn(plain, 'btn btn-gray text-sm')}</div>`
                : `<div class="grid grid-cols-2 gap-2 mt-3">${h ? '<span></span>' : '<button class="btn btn-gray" id="rvHint">첫 글자</button>'}<button class="btn btn-primary" id="rvShow">영어 보기</button></div>`}`, '뼈대 문장');
            this.on('rvHint', () => { h = 1; draw(); });
            this.on('rvShow', () => { h = 2; draw(); });
            this.el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
                const S = this.S(), t = U.today(), c = S.frames[f.id] || { lv: -1, start: t }, g = b.dataset.g;
                if (g === 'good') { c.lv = Math.min(c.lv + 1, this.FRAME_IV.length - 1); c.due = U.today(this.FRAME_IV[c.lv]); }
                else { c.lv = g === 'hard' ? Math.max(c.lv, 0) : 0; c.due = U.today(1); }
                S.frames[f.id] = c; this.save(); this.next();
            });
        };
        draw();
    },

    // ---------------- 콤보 순서 점검 (연습만) ----------------
    combo(el) {
        this.el = el; this.cur = null;
        UI.onTeardown(() => clearInterval(this.timer));
        UI.bind(el, { stop: () => { location.hash = '#/review/progress'; } });
        const items = U.shuffle(this.comboPool()).slice(0, 3).flatMap((p, pi) => p.qs.map((q, i) => ({ q, label: `${p.t.name} 콤보 ${pi + 1} · ${i + 1}/${p.qs.length}번째` })));
        if (!items.length) { location.hash = '#/review/progress'; return; }
        let i = 0;
        const go = () => {
            if (i >= items.length) {
                this.frame_(`<div class="text-center"><div class="text-4xl font-bold text-green-600">✓</div><div class="font-bold text-lg">콤보 점검 끝 · 질문 ${items.length}개</div></div>
                    <button class="btn btn-primary w-full mt-3" id="rvNx">진도 화면으로</button>`, '콤보 순서 점검');
                return this.on('rvNx', () => { location.hash = '#/review/progress'; });
            }
            const it = items[i++];
            this.check(it.q.ans, { q: it.q, label: it.label, kind: '콤보 순서 점검', practice: true, done: go });
        };
        go();
    }
};

// 무음 모드를 바꾸면 실행 중인 화면의 안내 줄도 바로 바뀝니다
window.addEventListener('mutechange', () => {
    const card = document.getElementById('rvCard'); if (!card) return;
    const n = card.querySelector('.mute-note');
    if (Settings.v.mute && !n) card.insertAdjacentHTML('afterbegin', AnsReview.muteNote());
    if (!Settings.v.mute && n) n.remove();
});

Views.review = (el, parts) => {
    if (parts[0] === 'run') return AnsReview.run(el);
    if (parts[0] === 'progress') return AnsReview.progress(el);
    if (parts[0] === 'combo') return AnsReview.combo(el);
    return AnsReview.home(el);
};
