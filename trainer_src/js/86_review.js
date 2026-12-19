// =========================================================================
//  돌발 답변 복습: 답변 단위 간격 반복 · 15초 점검 · 외우기 안내 · 주제 진도
//  - 카드 하나 = 답변 하나 ('ans/Q074'). 만능 답변 하나를 외우면 그 답변을 쓰는 질문이 모두 올라갑니다
//  - 점검 문제는 질문 하나: 만능 답변은 그 답변을 쓰는 질문 중 하나가 나와 첫 문장 바꾸기도 함께 연습됩니다
//  - 하루 상한(REVIEW.cap)을 넘으면 급한 것부터 내고 나머지는 내일로. 밀린 게 있으면 새 답변은 쉼
//  - 늦게 맞히면 실제로 버틴 날수만큼 레벨을 더 올림
//  - 그날의 진행(점검한 답변, 새로 외운 답변, 여유 있는 날)은 localStorage 에 날짜와 함께 둠
//  주소: #/review · #/review/frames (뼈대, 86b_frames.js) · #/review/check/<due|quick|combo|same> · #/review/learn[/Q번호] · #/review/topics[/주제]
// =========================================================================
const AnsReview = {
    DAY_KEY: 'opicTrainer.reviewDay',
    key: a => 'ans/' + a,

    // ---------------- 데이터 (combos.txt 공통형 + 답변 파일) ----------------
    // 질문 하나 = { key, t, n, info, ans, script, q(영어 질문), ko, first(이 질문용 첫 문장), own(첫 문장을 안 바꿈), type, signal }
    // 화면마다 여러 번 부르므로 콤보·답변 파일이 그대로면 한 번 만든 목록을 씁니다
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
        this._qc = out; this._qcSig = sig;
        return out;
    },
    answers() { return [...new Set(this.questions().map(q => q.ans))]; },
    qOf(a) { return this.questions().filter(q => q.ans === a); },
    // 답변이 '자기 질문'으로 들어 있는 주제 (첫 문장을 안 바꾸는 질문의 주제)
    homeT(a) { const qs = this.qOf(a); return ((qs.find(q => q.own) || qs[0]) || {}).t; },
    ansIn(t) { return [...new Set(this.questions().filter(q => q.t === t).map(q => q.ans))]; },

    // ---------------- 카드 ----------------
    card(a) { return SRS.get(this.key(a)); },
    late(c) { return c ? U.daysBetween(c.due, U.today()) : 0; },   // 복습 날짜에서 며칠 지났나 (0 = 오늘)
    // 늦게 맞히면 실제로 버틴 날수만큼 레벨을 더 올림
    nextLevel(c) {
        const iv = REVIEW.intervals, held = c.last ? U.daysBetween(c.last, U.today()) : 0;
        let n = (c.level || 0) + 1;
        while (n < iv.length - 1 && iv[n] <= held) n++;
        return Math.min(n, iv.length - 1);
    },
    async grade(a, g, stuck) {
        const k = this.key(a), today = U.today();
        const c = SRS.get(k) || { key: k, level: 0, streak: 0, due: today, history: [] };
        if (g === 'good') { c.level = this.nextLevel(c); c.streak = (c.streak || 0) + 1; c.due = U.today(REVIEW.intervals[c.level]); }
        else if (g === 'hard') { c.level = Math.max(1, c.level || 0); c.streak = 0; c.due = U.today(1); }
        else { c.level = 0; c.streak = 0; c.due = today; }
        if (stuck) c.stuck = stuck;
        c.last = today;
        c.history = [...(c.history || []), { d: today, g }].slice(-30);
        SRS.cards.set(k, c); await DB.put('cards', c);
        return c;
    },
    async learned(a, stuck) {
        const k = this.key(a), today = U.today(), old = SRS.get(k);
        const c = { key: k, level: 1, streak: 0, due: U.today(1), last: today, stuck, history: [...((old && old.history) || []), { d: today, g: 'learn' }].slice(-30) };
        SRS.cards.set(k, c); await DB.put('cards', c);
        const d = this.day(); d.learned = d.learned.filter(x => x.a !== a); d.learned.push({ a, step: 0, at: Date.now() }); this.saveDay(d);
        return c;
    },

    // ---------------- 오늘의 진행 ----------------
    day() {
        const d = U.lsGet(this.DAY_KEY, null);
        if (d && d.date === U.today()) return Object.assign({ done: {}, learned: [], extra: 0, free: false, freeN: 4 }, d);
        return { date: U.today(), done: {}, learned: [], extra: 0, free: false, freeN: (d && d.freeN) || 4 };
    },
    saveDay(d) { U.lsSet(this.DAY_KEY, d); },

    // 복습 날짜가 된 답변: 레벨 낮은 것 먼저, 같으면 오래 밀린 것 먼저
    dueAll() {
        const t = U.today(), done = this.day().done;
        return this.answers().filter(a => { const c = this.card(a); return c && c.due <= t && !done[a]; })
            .sort((p, q) => (this.card(p).level || 0) - (this.card(q).level || 0) || this.late(this.card(q)) - this.late(this.card(p)));
    },
    // 오늘 남은 몫: 오늘 점검한 것까지 합쳐 상한
    dueToday() { const d = this.day(); return this.dueAll().slice(0, Math.max(0, REVIEW.cap + d.extra - Object.keys(d.done).length)); },
    backlog() { return this.dueAll().length - this.dueToday().length; },
    newCount() { const d = this.day(); return this.backlog() > 0 ? 0 : d.free ? d.freeN : REVIEW.newPerDay; },
    // 새 답변 추천: 시작한 주제부터. 3개 이상이면 두 주제를 번갈아 골라 비슷한 이야기가 연달아 오지 않게 함
    nextNew(n = this.newCount()) {
        const ts = Data.topics('공통형');
        const started = ts.filter(t => this.ansIn(t).some(a => this.card(a)) && this.ansIn(t).some(a => !this.card(a)));
        const seen = new Set();   // 여러 주제에 걸친 만능 답변은 처음 나온 주제에만
        const order = [...new Set([...started, ...ts])].map(t => this.ansIn(t).filter(a => !this.card(a) && !seen.has(a) && seen.add(a))).filter(l => l.length);
        const out = [];
        if (n <= REVIEW.newPerDay) { order.flat().forEach(a => { if (out.length < n) out.push(a); }); return out; }
        const lanes = order.slice(0, 2).map(l => l.slice()); let i = 0;
        while (out.length < n && lanes.some(l => l.length)) { const l = lanes[i % lanes.length]; if (l.length) out.push(l.shift()); i++; }
        order.slice(2).flat().forEach(a => { if (out.length < n && !out.includes(a)) out.push(a); });
        return out;
    },
    // 앞으로 7일 복습량: 모두 '기억남'이라고 보고, 상한을 넘는 건 다음 날로
    projection(addNew) {
        const iv = REVIEW.intervals, ev = [];
        this.answers().forEach(a => {
            const c = this.card(a); if (!c) return;
            let lv = c.level || 0, d = Math.max(U.daysBetween(U.today(), c.due), this.day().done[a] ? 1 : 0);
            while (d <= 7) { ev.push([d, 0]); lv = Math.min(lv + 1, iv.length - 1); d += iv[lv]; }
        });
        for (let i = 0; i < addNew; i++) [1, 3, 7].forEach(d => ev.push([d, 1]));
        const out = Array.from({ length: 8 }, () => [0, 0]);
        ev.forEach(([d, k]) => { if (d >= 0 && d <= 7) out[d][k]++; });
        return out.slice(1);
    },

    dots(lv) { return `<span class="rv-dots" aria-label="레벨 ${lv}">${[1, 2, 3, 4, 5, 6].map(i => `<i class="${i <= lv ? 'f' : ''}"></i>`).join('')}</span>`; },
    whenText(due) { const n = U.daysBetween(U.today(), due); return n <= 0 ? '오늘' : n === 1 ? '내일' : n + '일 뒤'; },
    manChip(a) { const n = this.qOf(a).length; return n > 1 ? `<span class="chip chip-green">만능 · 질문 ${n}개</span>` : ''; },
    row(a, right = '') {
        const c = this.card(a), s = Data.byKey.get(a), t = this.homeT(a);
        return `<div class="rv-li"><div class="flex-1 min-w-0"><b>${U.esc(a)}</b> <span class="wrap-text">${U.esc(s ? s.title : '')}</span> ${this.manChip(a)}
            <div class="text-xs muted">${t ? U.esc(t.name) + ' · ' : ''}${c ? this.dots(c.level || 0) : '아직 안 외움'}${c && c.stuck && c.stuck.length ? ' · 막힌 문장 ' + c.stuck.map(U.circled).join(' ') : ''}</div></div>${right}</div>`;
    },

    // ---------------- 첫 화면 ----------------
    home(el) {
        UI.title('돌발 답변 복습', true);
        const d = this.day(), due = this.dueToday(), bl = this.backlog(), nw = this.nextNew(), doneN = Object.keys(d.done).length;
        const qs = this.questions(), ans = this.answers(), learnedA = ans.filter(a => this.card(a));
        const lateN = due.filter(a => this.late(this.card(a)) > 0).length;
        const sameLeft = d.learned.filter(x => x.step < 2);
        el.innerHTML = `<div class="wrap space-y-3">
            ${bl ? `<div class="card" style="border-color:#fbbf24;background:#fffbeb"><div class="font-bold mb-1">밀린 복습 ${this.dueAll().length}개</div>
                <p class="text-sm">하루 상한 ${REVIEW.cap}개만 오늘 냅니다. 막 외운 것과 오래 밀린 것부터 내고, 나머지 ${bl}개는 내일로 넘깁니다. 밀린 게 남아 있는 동안 새 답변은 쉽니다. 바쁘면 5분 점검만 해도 됩니다.</p></div>` : ''}
            <div class="card">
                <div class="grid grid-cols-3 gap-2 text-center mb-3">
                    <div class="rv-stat"><div class="text-2xl font-bold">${due.length}</div><div class="text-xs muted">오늘 복습${lateN ? ` · 밀린 것 ${lateN}` : ''}</div></div>
                    <div class="rv-stat"><div class="text-2xl font-bold">${nw.length}</div><div class="text-xs muted">${bl ? '새 답변 (밀린 복습 먼저)' : d.free ? '새 답변 (여유 있는 날)' : '새 답변'}</div></div>
                    <div class="rv-stat"><div class="text-2xl font-bold">${Math.round(due.length * 0.5 + nw.length * 9)}분</div><div class="text-xs muted">예상 시간</div></div>
                </div>
                ${doneN ? `<p class="text-sm mb-2">오늘 점검 ${doneN}개 했습니다.${!due.length && bl ? ` 하루 상한을 채웠습니다. 남은 ${bl}개는 내일로 넘어갑니다.` : ''}</p>` : ''}
                <div class="grid grid-cols-2 gap-2">
                    <button class="btn btn-primary" data-act="check" data-m="due" ${due.length ? '' : 'disabled'}><i class="fas fa-stopwatch"></i> 15초 점검 (${due.length})</button>
                    <button class="btn btn-soft" data-act="check" data-m="quick" ${due.length ? '' : 'disabled'}>바쁜 날: 5분 점검 (${Math.min(REVIEW.quick, due.length)})</button>
                    <button class="btn btn-gray" data-act="check" data-m="combo">콤보 순서로 점검</button>
                    ${!due.length && bl ? `<button class="btn btn-gray" data-act="more">여유가 있으면 ${Math.min(REVIEW.quick, bl)}개 더</button>` : `<button class="btn btn-gray" data-act="check" data-m="same" ${sameLeft.length ? '' : 'disabled'}>같은 날 재점검 (${sameLeft.length})</button>`}
                </div>
                ${nw.length && !d.free ? `<div class="flex flex-wrap gap-2 mt-2">${nw.map(a => `<button class="btn btn-soft" data-act="learn" data-a="${U.esc(a)}">저녁: ${U.esc(a)} 외우기</button>`).join('')}</div>` : ''}
                <div class="flex flex-wrap gap-2 mt-2">
                    <button class="btn ${d.free ? 'btn-primary' : 'btn-gray'}" data-act="free" ${bl ? 'disabled' : ''}>${d.free ? '여유 있는 날 끄기' : '오늘은 여유 있는 날'}</button>
                    <button class="btn btn-gray" data-act="learnPick">외울 답변 고르기</button>
                    <button class="btn btn-gray" data-act="topics">주제 진도</button>
                    <button class="btn btn-gray" data-act="frames">뼈대 30문장${Frames.due().length ? ` (${Frames.due().length})` : ''}</button>
                </div>
                <p class="text-xs muted mt-3">답변 ${learnedA.length}/${ans.length}개로 돌발 질문 ${qs.filter(q => this.card(q.ans)).length}/${qs.length}개에 답할 수 있습니다. 만능 답변은 점검 때마다 그 답변을 쓰는 질문 중 하나가 나와서 첫 문장 바꾸기도 함께 연습됩니다.</p>
            </div>
            ${d.free && !bl ? this.plan(d) : ''}
            ${d.learned.length && !d.free ? this.sameList(d) : ''}
            <div class="card"><div class="font-bold mb-1">오늘 복습할 답변 (급한 순서)</div>
                ${due.map(a => { const c = this.card(a), l = this.late(c); return this.row(a, `<span class="chip ${l > 0 ? 'chip-amber' : ''}">${l > 0 ? l + '일 밀림' : '오늘'}</span>`); }).join('') || '<p class="text-sm muted">오늘 남은 복습이 없습니다.</p>'}
                ${bl ? `<p class="text-xs muted mt-2">이 밖에 ${bl}개는 내일로 넘어갑니다.</p>` : ''}
                ${doneN ? `<div class="text-xs font-bold muted mt-3">오늘 점검한 답변</div>${Object.entries(d.done).map(([a, g]) => this.row(a, `<span class="chip ${g === 'good' ? 'chip-green' : 'chip-amber'}">${{ good: '기억남', hard: '헷갈림', again: '모름' }[g]} → ${this.whenText(this.card(a).due)}</span>`)).join('')}` : ''}
            </div>
        </div>`;
        UI.bind(el, {
            check: b => { TTS.unlock(); location.hash = '#/review/check/' + b.dataset.m; },
            learn: b => { location.hash = '#/review/learn/' + b.dataset.a; },
            learnPick: () => { location.hash = '#/review/learn'; },
            topics: () => { location.hash = '#/review/topics'; },
            frames: () => { location.hash = '#/review/frames'; },
            more: () => { const x = this.day(); x.extra += REVIEW.quick; this.saveDay(x); this.home(el); },
            free: () => { const x = this.day(); x.free = !x.free; this.saveDay(x); this.home(el); }
        });
        const r = el.querySelector('#rvFreeN');
        if (r) {
            r.oninput = () => { el.querySelector('#rvFreeOut').textContent = r.value + '개'; };
            r.onchange = () => { const x = this.day(); x.freeN = Number(r.value); this.saveDay(x); this.home(el); const r2 = el.querySelector('#rvFreeN'); if (r2) r2.focus(); };
        }
    },

    sameList(d) {
        const label = x => {
            if (x.step >= 2) return ['오늘 끝', 'chip-green'];
            if (x.step === 1) return ['자기 전 점검 남음', 'chip-amber'];
            const m = Math.ceil((x.at + 3600e3 - Date.now()) / 60000);
            return [m > 0 ? `${m}분 뒤 재점검` : '지금 재점검', m > 0 ? '' : 'chip-amber'];
        };
        return `<div class="card"><div class="font-bold mb-1">같은 날 재점검</div>
            <p class="text-xs muted mb-1">오늘 외운 답변을 1시간쯤 뒤에 한 번, 자기 전에 한 번 15초 점검합니다. 복습 날짜(내일)는 그대로입니다.</p>
            ${d.learned.map(x => { const [t, c] = label(x); return this.row(x.a, `<span class="chip ${c}">${t}</span>`); }).join('')}</div>`;
    },

    plan(d) {
        const pr = this.projection(d.freeN), pr0 = this.projection(0), cap = REVIEW.cap;
        const tot = o => o[0] + o[1], mx = Math.max(cap + 3, ...pr.map(tot)), H = 110;
        const over = pr.findIndex(o => tot(o) > cap);
        const nw = this.nextNew(d.freeN), h1 = Math.ceil(d.freeN / 2);
        const sameN = d.learned.filter(x => x.step < 2).length;
        const btn = (act, label, extra = '', dis = false) => `<button class="btn btn-gray text-sm" data-act="${act}" ${extra} ${dis ? 'disabled' : ''}>${label}</button>`;
        const blocks = [
            ['아침', '복습 15초 점검', btn('check', '점검', 'data-m="due"', !this.dueToday().length)],
            ['블록 1 · 40분', `새 답변 ${h1}개 (주제를 섞어서)`, nw.slice(0, h1).map(a => btn('learn', U.esc(a), `data-a="${U.esc(a)}"`)).join('')],
            ['쉬기 · 10~15분', '휴대폰·영상 없이 산책이나 멍하니', ''],
            ['블록 2 · 40분', `블록 1 답변 재점검 → 새 답변 ${d.freeN - h1}개`, btn('check', '재점검', 'data-m="same"', !sameN) + nw.slice(h1).map(a => btn('learn', U.esc(a), `data-a="${U.esc(a)}"`)).join('')],
            ['쉬기', '위와 같음', ''],
            ['블록 3 · 40분', '재점검 → 콤보 순서 모의 말하기 → 막힌 문장 고치기', btn('check', '콤보 점검', 'data-m="combo"')],
            ['자기 전', '오늘 외운 답변 전부 15초 점검', btn('check', '재점검', 'data-m="same"', !sameN)]
        ];
        return `<div class="card"><div class="font-bold mb-2">여유 있는 날</div>
            <label for="rvFreeN" class="text-sm">오늘 새로 외울 답변 <b id="rvFreeOut">${d.freeN}개</b></label>
            <input type="range" id="rvFreeN" min="2" max="6" value="${d.freeN}" class="w-full" style="height:32px">
            <div class="text-xs muted mt-1">앞으로 7일 복습량 (모두 '기억남'이라고 가정, 빨간 점선 = 하루 상한 ${cap}개)</div>
            <div class="rv-proj">${pr.map((o, i) => `<div><span class="text-xs font-bold">${tot(o)}</span><div class="rv-pb" style="height:${Math.max(2, tot(o) / mx * H)}px"><i style="height:${tot(o) ? o[1] / tot(o) * 100 : 0}%"></i></div><span class="text-xs muted rv-pl">${i === 0 ? '내일' : (i + 1) + '일 뒤'}</span></div>`).join('')}<b class="rv-cap" style="bottom:${22 + cap / mx * H}px"></b></div>
            <div class="flex flex-wrap gap-3 text-xs muted mb-2"><span><i class="rv-sw" style="background:#93c5fd"></i>원래 잡힌 복습</span><span><i class="rv-sw" style="background:#db2777"></i>오늘 새 답변 때문에 늘어나는 복습</span></div>
            <p class="text-sm">${over >= 0 ? `<b>${over + 1}일 뒤에 상한을 넘습니다.</b> 그 주에 바쁜 날이 있으면 새 답변을 줄이세요.` : `새 답변 ${d.freeN}개를 넣어도 7일 동안 하루 상한 안에 들어옵니다.`} 새 답변 하나는 1·3·7일 뒤 복습으로 돌아옵니다. (넣지 않으면 7일 합계 ${pr0.reduce((s, o) => s + tot(o), 0)}개, 넣으면 ${pr.reduce((s, o) => s + tot(o), 0)}개)</p>
            <div class="text-xs font-bold muted mt-3 mb-1">블록 순서</div>
            <div class="space-y-1">${blocks.map(([t, desc, b]) => `<div class="rv-blk"><b>${t}</b><span>${desc}</span><span class="flex flex-wrap gap-1">${b}</span></div>`).join('')}</div>
            ${d.learned.length ? `<div class="mt-3">${this.sameList(d).replace(/^<div class="card">/, '<div>')}` : ''}
        </div>`;
    },

    // ---------------- 15초 점검 ----------------
    startItems(mode) {
        const d = this.day();
        if (mode === 'combo') {
            const pool = [];
            Data.topics('공통형').forEach(t => t.combos.forEach(c => {
                const qs = c.map(n => this.questions().find(q => q.t === t && q.n === n));
                if (qs.every(q => q && this.card(q.ans))) pool.push({ t, qs });
            }));
            return U.shuffle(pool).slice(0, 3).flatMap((p, pi) => p.qs.map((q, i) => ({ q, label: `${p.t.name} 콤보 ${pi + 1} · ${i + 1}/${p.qs.length}번째` })));
        }
        const src = mode === 'same' ? d.learned.filter(x => x.step < 2).map(x => x.a) : this.dueToday();
        const list = mode === 'quick' ? src.slice(0, REVIEW.quick) : mode === 'same' ? src : U.shuffle(src);
        return list.map(a => ({ q: U.pick(this.qOf(a)) })).filter(x => x.q);
    },

    check(el, mode) {
        const names = { due: '오늘 복습', quick: '5분 점검', combo: '콤보 순서', same: '같은 날 재점검' };
        UI.title('15초 점검 · ' + (names[mode] || ''), true);
        const items = this.startItems(mode);
        if (!items.length) {
            el.innerHTML = `<div class="wrap"><div class="card"><p class="mb-3">${mode === 'combo' ? '답변을 다 외운 콤보가 아직 없습니다.' : mode === 'same' ? '오늘 새로 외운 답변이 없거나 재점검을 다 했습니다.' : '오늘 점검할 답변이 남아 있지 않습니다.'}</p><button class="btn btn-primary" data-act="home">돌아가기</button></div></div>`;
            UI.bind(el, { home: () => { location.hash = '#/review'; } });
            return;
        }
        UI.busy = true;
        const started = Date.now(), res = {};
        let i = 0, left = 15, shown = false, timer = null;
        const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
        UI.onTeardown(stop);
        const draw = () => {
            UI.sayMap.clear();
            if (i >= items.length) return done();
            const it = items[i], q = it.q, a = q.ans, c = this.card(a) || { level: 0 };
            const info = Kw.forScript(q.script);
            const stuck = c.stuck || [];
            const skel = info.sents.slice(1).map((x, k) => `<span class="chip ${stuck.includes(k + 2) ? 'chip-amber' : 'chip-blue'}" style="margin:2px">${U.circled(k + 2)} ${U.esc(x.kws[0] || '…')}</span>`).join('');
            const nextLv = mode === 'same' ? 0 : this.nextLevel(Object.assign({ level: 0 }, c));
            const held = c.last ? U.daysBetween(c.last, U.today()) : 0;
            el.innerHTML = `<div class="wrap space-y-3">
                <div class="bar"><span style="width:${Math.round(i / items.length * 100)}%"></span></div>
                <div class="card">
                    <div class="flex justify-between items-center gap-2 text-xs muted"><span>${i + 1}/${items.length} · ${U.esc(it.label || q.t.name)} · ${U.esc(q.n)} ${U.typeChip(q.type)}</span>${this.dots(c.level || 0)}</div>
                    <div class="flex gap-3 items-start mt-3">
                        <p class="flex-1 font-medium">${U.esc(q.q)}</p>
                        <div class="text-center" style="min-width:72px"><div class="timer ${left <= 5 ? 'over' : 'under'}" id="rvSec">${left}</div><div class="text-xs muted">초</div></div>
                    </div>
                    <div class="flex flex-wrap gap-2 mt-2">
                        <button class="btn btn-gray text-sm" ${UI.say(q.q)}><i class="fas fa-volume-high"></i> 질문 듣기</button>
                        <button class="btn btn-primary text-sm" data-act="start">${timer ? '다시 시작' : '15초 시작'}</button>
                        <button class="btn btn-gray text-sm" data-act="show">답 보기</button>
                    </div>
                    ${shown ? `<div class="reveal mt-3">
                        <div class="text-xs muted">답변 ${U.esc(a)} · ${U.esc(q.script.title)} ${this.manChip(a)}</div>
                        <div class="text-xs muted mt-2">첫 문장${q.own ? '' : ' (이 질문용으로 바뀐 문장)'}</div>
                        <p class="sentence" ${UI.say(q.first, '')}>${U.esc(q.first)}</p>
                        <div class="text-xs muted">본문 뼈대 (문장마다 첫 키워드${stuck.length ? ', 주황 = 지난번 막힌 문장' : ''})</div>
                        <div>${skel || '<span class="missing">문장 키워드 없음</span>'}</div>
                        <button class="btn btn-soft text-sm mt-2" ${UI.say(U.sentences(q.script.answer).slice(1).join(' '), 'fas fa-play')}><i class="fas fa-play"></i> 본문 듣기</button>
                    </div>
                    <div class="grid grid-cols-3 gap-2 mt-3"><button class="btn btn-green" data-act="g" data-g="good">기억남</button><button class="btn btn-soft" data-act="g" data-g="hard">헷갈림</button><button class="btn btn-gray" data-act="g" data-g="again">모름</button></div>
                    <p class="text-xs muted mt-2">${mode === 'same' ? '같은 날 재점검: 기억남이면 다음 재점검으로, 모름이면 다시 익히기. 복습 날짜(내일)는 그대로입니다.' : `기억남: 다음 ${this.whenText(U.today(REVIEW.intervals[nextLv]))}${held > REVIEW.intervals[c.level || 0] && c.last ? ` (${held}일 만에 꺼냈으니 한 단계 더 올림)` : ''} · 헷갈림: 내일 · 모름: 오늘 다시 익히기`}</p>`
                    : '<p class="text-xs muted mt-3">시작을 누르고 첫 문장과 이야기 순서를 소리 내 말하세요. 15초가 지나면 답이 열립니다.</p>'}
                </div></div>`;
        };
        const done = async () => {
            stop(); UI.busy = false;
            const ids = Object.keys(res);
            await DB.put('sessions', { date: U.today(), startedAt: started, mode: 'review', minutes: Math.round((Date.now() - started) / 6000) / 10, count: items.length });
            el.innerHTML = `<div class="wrap"><div class="card">
                <div class="font-bold text-lg mb-2">점검 끝 · 질문 ${items.length}개</div>
                <div class="grid grid-cols-3 gap-2 text-center mb-3">${[['기억남', 'good'], ['헷갈림', 'hard'], ['모름', 'again']].map(([t, g]) => `<div class="rv-stat"><div class="text-2xl font-bold">${ids.filter(k => res[k] === g).length}</div><div class="text-xs muted">${t}</div></div>`).join('')}</div>
                ${ids.map(a => this.row(a, `${mode === 'same' ? '' : `<span class="chip">${this.whenText(this.card(a).due)}</span>`}${res[a] === 'again' ? `<button class="btn btn-red text-sm" data-act="learn" data-a="${U.esc(a)}">다시 익히기</button>` : ''}`)).join('')}
                <p class="text-xs muted mt-2">걸린 시간 약 ${Math.max(1, Math.round((Date.now() - started) / 60000))}분. 전체 40초 말하기는 '모름'이 나온 답변만 합니다.</p>
                <button class="btn btn-primary mt-3" data-act="home">복습 화면으로</button></div></div>`;
        };
        UI.bind(el, {
            start: () => {
                stop(); left = 15; shown = false;
                if (Settings.v.autoQuestion) TTS.play(items[i].q.q, 'once');
                timer = setInterval(() => { left--; const e = el.querySelector('#rvSec'); if (e) { e.textContent = left; e.className = 'timer ' + (left <= 5 ? 'over' : 'under'); } if (left <= 0) { stop(); shown = true; draw(); } }, 1000);
                draw();
            },
            show: () => { stop(); shown = true; draw(); },
            g: async b => {
                const g = b.dataset.g, a = items[i].q.ans;
                stop(); TTS.stop(false);
                if (mode === 'same') {
                    const d = this.day(), x = d.learned.find(y => y.a === a);
                    if (x) { x.step = g === 'again' ? 0 : x.step + 1; if (g === 'again') x.at = Date.now(); this.saveDay(d); }
                } else {
                    await this.grade(a, g);
                    const d = this.day(); d.done[a] = g; this.saveDay(d);
                }
                if (!res[a] || g !== 'good') res[a] = g;
                i++; left = 15; shown = false; draw();
            },
            learn: b => { location.hash = '#/review/learn/' + b.dataset.a; },
            home: () => { location.hash = '#/review'; }
        });
        draw();
    },

    // ---------------- 외우기 ----------------
    chunks(n) { const o = []; let i = 0; while (i < n) { const k = n - i <= 4 ? n - i : 3; o.push([i, i + k]); i += k; } return o; },
    firstLetters(s) { return s.replace(/\b([A-Za-z])([A-Za-z']*)/g, (m, a, b) => a + b.replace(/[A-Za-z]/g, '_')); },

    pick(el, topicName) {
        UI.title('외울 답변 고르기', true);
        const ts = Data.topics('공통형');
        const t = Data.topic(topicName || AnsReview.lastTopic) || ts[0];
        AnsReview.lastTopic = t.name;
        el.innerHTML = `<div class="wrap space-y-3"><div class="card">
            <p class="text-sm muted mb-2">3~4문장 덩어리로 나눠 섀도잉 → 단서 줄이며 말하기 → 덩어리 끝에서 이어 말하기 → 40초로 한 번에 순서로 안내합니다. 만능 답변은 마지막에 질문별 첫 문장 바꾸기가 붙습니다.</p>
            <div class="field mb-2"><select id="rvTopic">${ts.map(x => `<option ${x === t ? 'selected' : ''}>${U.esc(x.name)}</option>`).join('')}</select></div>
            ${this.ansIn(t).map(a => {
                const s = Data.byKey.get(a), n = U.sentences(s.answer).length, qs = this.qOf(a);
                return this.row(a, `<button class="btn ${this.card(a) ? 'btn-gray' : 'btn-primary'} text-sm" data-act="learn" data-a="${U.esc(a)}">${this.card(a) ? '다시 익히기' : '외우기'}</button>`)
                    .replace('</div></div>', `</div><div class="text-xs muted">${n}문장 · ${this.chunks(n).map(([p, q]) => `${p + 1}~${q}`).join(' / ')} · ${qs.map(q => U.esc(q.t === t ? q.n : q.t.name + ' ' + q.n)).join(' · ')}</div></div>`);
            }).join('')}
        </div></div>`;
        el.querySelector('#rvTopic').onchange = e => { AnsReview.lastTopic = e.target.value; this.pick(el, e.target.value); };
        UI.bind(el, { learn: b => { location.hash = '#/review/learn/' + b.dataset.a; } });
    },

    learn(el, a) {
        const s = Data.byKey.get(a);
        if (!s || !this.qOf(a).length) { el.innerHTML = '<div class="wrap"><p class="missing">돌발 질문에 쓰는 답변이 아닙니다</p></div>'; return; }
        UI.title(`${a} 외우기`, true);
        UI.busy = true;
        const sents = U.sentences(s.answer), kws = Kw.forScript(s).sents.map(x => x.kws);
        const ch = this.chunks(sents.length), qs = this.qOf(a);
        const swapList = qs.filter(q => !q.own || q.first !== sents[0]);
        const swap = qs.length > 1;
        const st = { ci: 0, si: 0, phase: 'shadow', sh: 0, cue: 0, stuck: new Set(), sec: 0, qi: 0, qcue: 0, rec: false };
        let timer = null;
        const stopT = () => { if (timer) { clearInterval(timer); timer = null; } };
        UI.onTeardown(stopT);
        const names = ['섀도잉', '단서 줄이며 말하기', '이어 말하기', '40초', ...(swap ? ['첫 문장 바꾸기'] : [])];
        const draw = () => {
            UI.sayMap.clear();
            const [p, b] = ch[st.ci], n = sents.length;
            const cur = { shadow: 0, cue: 1, chain: 2, final: 3, swap: 4, done: names.length - 1 }[st.phase];
            const doneN = ['final', 'swap', 'done'].includes(st.phase) ? n : st.phase === 'chain' ? b : st.si;
            const head = `<div class="text-xs muted mb-1">${U.esc(s.title)}${['final', 'swap', 'done'].includes(st.phase) ? '' : ` · 덩어리 ${st.ci + 1}/${ch.length} (${p + 1}~${b}번)`}</div>
                <div class="bar mb-2"><span style="width:${Math.round(doneN / n * 100)}%"></span></div>
                <div class="seg mb-3">${names.map((x, k) => `<button class="${k === cur ? 'on' : ''}" tabindex="-1">${x}</button>`).join('')}</div>`;
            const sent = sents[st.si], kw = kws[st.si] || [];
            let body = '';
            if (st.phase === 'shadow') body = `
                <p class="answer-text"><span class="sentence-num">${U.circled(st.si + 1)}</span>${U.esc(sent)}</p>
                <div class="flex flex-wrap gap-2 mt-2"><button class="btn btn-primary" data-act="play">들으며 따라 말하기 (${st.sh}회)</button><button class="btn btn-green" data-act="fluent" ${st.sh ? '' : 'disabled'}>속도 맞음 → 다음</button></div>
                <p class="text-xs muted mt-3">0.5초 늦게 그림자처럼 따라 말합니다. 속도와 억양이 맞으면 넘어가세요. 보통 2~3회면 충분합니다.</p>`;
            else if (st.phase === 'cue') body = `
                <div class="seg mb-2">${['문장 키워드', '첫 글자', '단서 없음'].map((x, k) => `<button class="${k === st.cue ? 'on' : ''}" tabindex="-1">${x}</button>`).join('')}</div>
                <p class="answer-text"><span class="sentence-num">${U.circled(st.si + 1)}</span>${st.cue === 0 && kw.length ? kw.map(w => `<span class="chip chip-blue" style="margin:2px">${U.esc(w)}</span>`).join('') : st.cue <= 1 ? `<span class="muted">${U.esc(this.firstLetters(sent))}</span>` : '<span class="missing">(화면 없이 소리 내 말하기)</span>'}</p>
                <div class="grid grid-cols-3 gap-2 mt-2"><button class="btn btn-green" data-act="ok">말했음</button><button class="btn btn-red" data-act="miss">막힘</button><button class="btn btn-gray" ${UI.say(sent)}><i class="fas fa-volume-high"></i> 듣기</button></div>
                <p class="text-xs muted mt-3">맞히면 단서가 하나 줄고, 막히면 한 단계 되돌아갑니다. 단서 없이 한 번 말하면 다음 문장으로 넘어갑니다.</p>`;
            else if (st.phase === 'chain') body = `
                <div class="font-bold mb-2">1번부터 ${b}번까지 이어 말하기</div>
                ${sents.slice(0, b).map((x, k) => `<div class="kw-row"><span class="sentence-num" style="${k < p ? 'color:#9ca3af' : ''}">${U.circled(k + 1)}</span><div class="flex flex-wrap gap-1">${(kws[k] || []).slice(0, 2).map(w => `<span class="chip chip-blue">${U.esc(w)}</span>`).join('') || '<span class="missing text-sm">키워드 없음</span>'}</div></div>`).join('')}
                <div class="grid grid-cols-2 gap-2 mt-3"><button class="btn btn-green" data-act="chainok">끝까지 말했음</button><button class="btn btn-red" data-act="chainmiss">막힌 문장 있음</button></div>
                <p class="text-xs muted mt-3">덩어리가 끝날 때만 처음부터 말합니다. 막히면 그 덩어리의 단서 단계로 돌아갑니다.</p>`;
            else if (st.phase === 'final') { const own = qs.find(q => q.own) || qs[0]; body = `
                <div class="font-bold mb-1">질문을 보고 40초로 한 번에</div>
                <div class="flex gap-2 items-start"><button class="icon-btn flex-shrink-0" style="width:32px;height:32px" ${UI.say(own.q)}><i class="fas fa-volume-high"></i></button><p class="text-sm">${U.esc(own.q)}</p></div>
                <div class="flex items-center gap-3 mt-2"><span class="timer ${st.sec > 40 ? 'over' : st.sec >= 30 ? 'good' : 'under'}" id="rvSec">${U.fmtSec(st.sec)}</span><span class="muted">/ 0:40</span>
                    <button class="btn btn-primary" data-act="timer">${timer ? '<i class="fas fa-stop"></i> 멈춤' : `<i class="fas fa-${Rec.supported() ? 'microphone' : 'play'}"></i> 시작${Rec.supported() ? ' (녹음)' : ''}`}</button>${st.rec ? '<span class="rec-dot"></span>' : ''}</div>
                <div class="font-bold mt-3 mb-1 text-sm">막힌 문장 번호 누르기</div>
                <div class="flex flex-wrap gap-1">${sents.map((_, k) => `<button class="btn ${st.stuck.has(k + 1) ? 'btn-red' : 'btn-gray'}" style="min-width:44px" data-act="stuck" data-n="${k + 1}" aria-pressed="${st.stuck.has(k + 1)}">${k + 1}</button>`).join('')}</div>
                <button class="btn btn-green w-full mt-3" data-act="final">${swap ? '다음: 첫 문장 바꾸기' : '저장'}</button>`; }
            else if (st.phase === 'swap') { const q = swapList[st.qi]; body = `
                <div class="font-bold mb-1">첫 문장 바꾸기 ${st.qi + 1}/${swapList.length}</div>
                <div class="text-xs muted">${U.esc(q.t.name)} · ${U.esc(q.n)}${q.signal ? ' · 신호: ' + U.esc(q.signal) : ''}</div>
                <div class="flex gap-2 items-start mt-1"><button class="icon-btn flex-shrink-0" style="width:32px;height:32px" ${UI.say(q.q)}><i class="fas fa-volume-high"></i></button><p class="text-sm">${U.esc(q.q)}</p></div>
                <p class="answer-text mt-2"><span class="sentence-num">①</span>${st.qcue === 0 ? `<span class="muted">${U.esc(this.firstLetters(q.first))}</span>` : st.qcue === 1 ? '<span class="missing">(화면 없이 첫 문장 말하고 본문 2번으로 이어 가기)</span>' : U.esc(q.first)}</p>
                <div class="grid grid-cols-3 gap-2 mt-2"><button class="btn btn-green" data-act="qok">말했음</button><button class="btn btn-red" data-act="qmiss">막힘</button><button class="btn btn-gray" ${UI.say(q.first)}><i class="fas fa-volume-high"></i> 듣기</button></div>
                <p class="text-xs muted mt-3">본문은 같고 첫 문장만 질문에 맞게 바뀝니다. 첫 글자 단서로 한 번, 단서 없이 한 번 말하면 다음 질문으로.</p>`; }
            else { const c = this.card(a); body = `
                <div class="font-bold text-lg mb-1">${U.esc(a)} 저장됨</div>
                <p class="text-sm">다음 점검: <b>${this.whenText(c.due)} 아침</b>.${swap ? ` 이 답변을 쓰는 질문 ${qs.length}개 중 하나가 점검에 나옵니다.` : ''}${c.stuck && c.stuck.length ? ` 막힌 문장 ${c.stuck.join(', ')}번은 점검 때 주황색으로 표시됩니다.` : ''}</p>
                <p class="text-xs muted mt-1">같은 날 재점검 목록에 들어갔습니다: 1시간 뒤 한 번, 자기 전 한 번.</p>
                <div class="flex flex-wrap gap-2 mt-3"><button class="btn btn-primary" data-act="home">복습 화면으로</button><button class="btn btn-gray" data-act="pickMore">다른 답변</button></div>`; }
            el.innerHTML = `<div class="wrap"><div class="card">${head}${body}</div></div>`;
        };
        const save = async () => {
            if (st.saving) return;   // 마지막 버튼을 두 번 눌러도 한 번만 저장
            st.saving = true;
            stopT();
            if (st.rec) { const r = await Rec.stop(); st.rec = false; if (r) await Rec.save({ mode: 'review', label: `${a} 40초 · ${s.title}`, scriptId: a }, r); }
            await this.learned(a, [...st.stuck].sort((x, y) => x - y));
            await DB.put('sessions', { date: U.today(), startedAt: started, mode: 'reviewLearn', minutes: Math.round((Date.now() - started) / 6000) / 10, count: 1 });
            UI.busy = false; st.phase = 'done'; draw();
        };
        const started = Date.now();
        UI.bind(el, {
            play: () => { st.sh++; TTS.play(sents[st.si], 'once'); draw(); },
            fluent: () => { TTS.stop(false); st.phase = 'cue'; st.cue = 0; draw(); },
            ok: () => { TTS.stop(false); if (st.cue < 2) st.cue++; else { st.si++; st.sh = 0; st.cue = 0; st.phase = st.si >= ch[st.ci][1] ? 'chain' : 'shadow'; } draw(); },
            miss: () => { st.cue = Math.max(0, st.cue - 1); draw(); TTS.play(sents[st.si], 'once'); },
            chainok: () => { if (st.ci + 1 < ch.length) { st.ci++; st.si = ch[st.ci][0]; st.phase = 'shadow'; } else { st.phase = 'final'; st.sec = 0; } draw(); },
            chainmiss: () => { st.si = ch[st.ci][0]; st.phase = 'cue'; st.cue = 0; draw(); },
            timer: async () => {
                if (timer) { stopT(); if (st.rec) { const r = await Rec.stop(); st.rec = false; if (r) await Rec.save({ mode: 'review', label: `${a} 40초 · ${s.title}`, scriptId: a }, r); UI.toast('녹음을 저장했습니다 (기록 탭)'); } draw(); return; }
                TTS.stop(false); st.sec = 0;
                if (Rec.supported()) { try { await Rec.start(); st.rec = true; } catch (e) { UI.toast('녹음 없이 타이머만: ' + e.message); } }
                timer = setInterval(() => { st.sec++; const e = el.querySelector('#rvSec'); if (e) { e.textContent = U.fmtSec(st.sec); e.className = 'timer ' + (st.sec > 40 ? 'over' : st.sec >= 30 ? 'good' : 'under'); } }, 1000);
                draw();
            },
            stuck: b => { const n = Number(b.dataset.n); st.stuck.has(n) ? st.stuck.delete(n) : st.stuck.add(n); draw(); },
            final: async () => { if (swap && swapList.length) { stopT(); if (st.rec) { const r = await Rec.stop(); st.rec = false; if (r) await Rec.save({ mode: 'review', label: `${a} 40초 · ${s.title}`, scriptId: a }, r); } st.phase = 'swap'; st.qi = 0; st.qcue = 0; draw(); } else save(); },
            qok: () => { if (st.phase !== 'swap') return; TTS.stop(false); if (st.qcue === 0) { st.qcue = 1; draw(); } else { st.qi++; st.qcue = 0; if (st.qi >= swapList.length) save(); else draw(); } },
            qmiss: () => { st.qcue = 2; draw(); TTS.play(swapList[st.qi].first, 'once'); },
            home: () => { location.hash = '#/review'; },
            pickMore: () => { location.hash = '#/review/learn'; }
        });
        draw();
    },

    // ---------------- 주제 진도 ----------------
    topics(el, topicName) {
        UI.title('돌발 주제 진도', true);
        const ts = Data.topics('공통형'), qs = this.questions(), ans = this.answers();
        const t = Data.topic(topicName || AnsReview.lastTopic) || ts[0];
        AnsReview.lastTopic = t.name;
        const state = q => { const c = this.card(q.ans); return !c ? 0 : (c.level || 0) >= 3 ? 2 : 1; };
        const col = ['#e5e7eb', '#93c5fd', '#2563eb'];
        const tq = qs.filter(q => q.t === t), today = U.today();
        el.innerHTML = `<div class="wrap space-y-3">
            <div class="card">
                <p class="text-xs muted mb-2">질문 기준으로 셉니다. 만능 답변 하나를 외우면 그 답변을 쓰는 질문이 모두 올라갑니다. 주제를 누르면 아래에 질문과 콤보가 나옵니다.</p>
                <div class="grid grid-cols-3 gap-2 text-center mb-3">
                    <div class="rv-stat"><div class="text-2xl font-bold">${qs.filter(q => this.card(q.ans)).length}/${qs.length}</div><div class="text-xs muted">답할 수 있는 질문</div></div>
                    <div class="rv-stat"><div class="text-2xl font-bold">${qs.filter(q => state(q) === 2).length}</div><div class="text-xs muted">튼튼함 (레벨 3 이상)</div></div>
                    <div class="rv-stat"><div class="text-2xl font-bold">${ans.filter(a => this.card(a)).length}/${ans.length}</div><div class="text-xs muted">외운 답변</div></div>
                </div>
                <div class="flex flex-wrap gap-3 text-xs muted mb-2"><span><i class="rv-sw" style="background:${col[2]}"></i>튼튼함</span><span><i class="rv-sw" style="background:${col[1]}"></i>외움</span><span><i class="rv-sw" style="background:${col[0]}"></i>안 외움</span><span><i class="rv-sw" style="background:#f59e0b"></i>오늘 복습 답변</span></div>
                ${ts.map(x => {
                    const a = qs.filter(q => q.t === x), N = a.length || 1, st2 = a.filter(q => state(q) === 2).length, kn = a.filter(q => state(q) > 0).length;
                    const du = this.ansIn(x).filter(k => { const c = this.card(k); return c && c.due <= today; }).length;
                    return `<button class="rv-trow ${x === t ? 'on' : ''}" data-act="topic" data-t="${U.esc(x.name)}"><span class="truncate">${U.esc(x.name)}</span>
                        <span class="rv-tb"><i style="width:${st2 / N * 100}%;background:${col[2]}"></i><i style="width:${(kn - st2) / N * 100}%;background:${col[1]}"></i></span>
                        <span class="text-right">${kn}/${a.length}${du ? ` <b class="rv-due">${du}</b>` : ''}</span></button>`;
                }).join('')}
            </div>
            <div class="card" id="rvDetail">
                <div class="font-bold mb-2">${U.esc(t.name)} · 질문 ${tq.length}개 · 답변 ${this.ansIn(t).length}개</div>
                <div class="text-xs font-bold muted mb-1">시험에 나오는 콤보</div>
                ${t.combos.map(c => `<div class="flex flex-wrap items-center gap-1 mb-1">${c.map(n => { const q = tq.find(y => y.n === n); const s2 = q ? state(q) : 0; return `<span class="chip" style="background:${col[s2]};color:${s2 === 2 ? '#fff' : '#1f2937'};border-color:transparent">${U.esc(n)}</span>`; }).join('<span class="muted text-xs">→</span>')}</div>`).join('')}
                <div class="text-xs font-bold muted mt-3">질문별 답변</div>
                ${tq.map(q => { const c = this.card(q.ans), n = this.qOf(q.ans).length; return `<div class="rv-li"><div class="flex-1 min-w-0"><b>${U.esc(q.n)}</b> ${U.typeChip(q.type)} <span class="text-xs muted">${U.esc(q.ko)}</span>
                    <div class="text-xs muted">답변 ${U.esc(q.ans)}${q.own ? '' : ' (첫 문장만 바꿈)'}${n > 1 ? ` · 같은 답변 질문 ${n}개` : ''} · ${c ? `${this.dots(c.level || 0)} 다음 점검 ${this.whenText(c.due)}` : '아직 안 외움'}</div></div>
                    ${c ? '' : `<button class="btn btn-soft text-sm" data-act="learn" data-a="${U.esc(q.ans)}">외우기</button>`}</div>`; }).join('')}
                <p class="text-xs muted mt-2">레벨은 점검에서 '기억남'이 이어진 횟수입니다. 간격 ${REVIEW.intervals.slice(1).join(' → ')}일.</p>
            </div></div>`;
        UI.bind(el, {
            topic: b => { AnsReview.lastTopic = b.dataset.t; this.topics(el, b.dataset.t); el.querySelector('#rvDetail').scrollIntoView({ block: 'start' }); },
            learn: b => { location.hash = '#/review/learn/' + b.dataset.a; }
        });
    }
};

Views.review = (el, parts) => {
    if (parts[0] === 'check') return AnsReview.check(el, parts[1] || 'due');
    if (parts[0] === 'learn') return parts[1] ? AnsReview.learn(el, parts[1]) : AnsReview.pick(el);
    if (parts[0] === 'topics') return AnsReview.topics(el, parts[1]);
    return AnsReview.home(el);
};
