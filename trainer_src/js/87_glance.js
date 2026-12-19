// =========================================================================
//  한눈에: 전체 암기 진도 + 부족한 부분 (기록 탭 맨 위)
//  - 돌발 답변: 카드 'ans/Q번호'의 레벨로 '안 외움 · 익히는 중 · 굳음'을 나눔 (굳음 = 다음 간격 7일 이상)
//  - 돌발 콤보: 콤보에 나오는 질문의 답변을 모두 외웠으면(익히는 중 이상) '대비됨'
//  - 부족한 부분: 밀린 복습 · AL 체크리스트 항목 · 답변 길이 · 자주 막히는 답변 · 돌발 범위 · 모의고사 를 점수로 매겨 위에서 3개
// =========================================================================
const Glance = {
    SOLID: 4,   // REVIEW.intervals[4] = 7일

    status(a) {
        const c = AnsReview.card(a);
        if (!c) return 'new';
        return (c.level || 0) >= this.SOLID ? 'solid' : 'learning';
    },

    // 돌발 주제별 진도
    topics() {
        const qs = AnsReview.questions();
        const ansOf = (t, n) => (qs.find(q => q.t === t && q.n === n) || {}).ans;
        return Data.topics('공통형').map(t => {
            const ans = AnsReview.ansIn(t);
            const st = ans.map(a => this.status(a));
            const ready = t.combos.filter(c => c.every(n => { const a = ansOf(t, n); return a && this.status(a) !== 'new'; })).length;
            return { t, name: t.name, total: ans.length, solid: st.filter(s => s === 'solid').length, learning: st.filter(s => s === 'learning').length, combos: t.combos.length, ready };
        });
    },

    // 최근 자기평가한 답변들 (자기소개 제외)
    scored(p, n = 30) { return p.items.filter(x => x.qType !== '자기소개' && Array.isArray(x.checklist)).slice(-n); },
    num(label) { const m = String(label || '').match(/^(\d+)번/); return m ? Number(m[1]) : 0; },

    weaknesses(p) {
        const out = [];
        const all = AnsReview.answers();
        // 1. 밀린 복습
        const due = AnsReview.dueAll().length;
        if (due > REVIEW.cap) out.push({ s: Math.min(1, due / (REVIEW.cap * 3)) + .3, t: `밀린 복습 ${due}개`, d: `하루 상한(${REVIEW.cap}개)을 넘었습니다. 밀린 게 있으면 새 답변이 멈춥니다.`, a: '오늘은 새 답변 없이 15초 점검만 하기', go: '#/review' });
        // 2. AL 체크리스트 항목별 통과율
        const sc = this.scored(p);
        const applies = [() => true, () => true, () => true, x => this.num(x.label) === 12, x => [14, 15].includes(this.num(x.label))];
        const rates = AL_CHECKLIST.map((name, i) => {
            const xs = sc.filter(applies[i]);
            return { i, name, n: xs.length, r: xs.length ? xs.filter(x => x.checklist[i]).length / xs.length : null };
        });
        rates.filter(x => x.n >= 3 && x.r < .7).forEach(x => out.push({ s: (1 - x.r) * .9, t: `AL 체크: ${x.name}`, d: `최근 ${x.n}문항 중 ${Math.round(x.r * 100)}%만 통과`, a: ['경험·비교 답변을 녹음하고 현재 시제로 바뀐 문장 표시', '열기·잇기·닫기 뼈대 문장을 넣어 다시 녹음', '막히면 회복 표현으로 이어 가며 90초 채우기', 'RP 12번 3유형에 대안 2~3개 문장 넣기', '14·15번에 이유·예시·반대 관점 한 문장씩 넣기'][x.i], go: '#/drill' }));
        // 3. 답변 길이
        const recent = p.items.filter(x => x.qType !== '자기소개' && x.durationSec).slice(-20);
        if (recent.length >= 5) {
            const short = recent.filter(x => x.durationSec < ANSWER_TARGET.min).length / recent.length;
            if (short > .25) out.push({ s: short * .8, t: `90초 미만 답변 ${Math.round(short * 100)}%`, d: `최근 ${recent.length}문항 기준`, a: '짧게 끝나는 유형의 답변에 닫기 문장과 예시 하나 추가', go: '#/drill' });
        }
        // 4. 자주 막히는 답변
        const shaky = all.map(a => { const c = AnsReview.card(a); if (!c) return null; const h = (c.history || []).slice(-6); const bad = h.filter(x => x.g === 'again' || x.g === 'hard').length; return bad >= 2 || (c.stuck && c.stuck.length >= 2) ? { a, bad, stuck: c.stuck || [] } : null; }).filter(Boolean).sort((x, y) => y.bad - x.bad);
        if (shaky.length) out.push({ s: Math.min(.85, .35 + shaky.length * .08), t: `자주 막히는 답변 ${shaky.length}개`, d: shaky.slice(0, 5).map(x => x.a + (x.stuck.length ? ' ' + x.stuck.map(U.circled).join('') : '')).join(' · '), a: '막힌 문장이 든 덩어리만 다시 외우고 통암송', go: '#/review/learn/' + shaky[0].a });
        // 5. 돌발 범위
        const ts = this.topics(), comb = ts.reduce((s, x) => s + x.combos, 0), ready = ts.reduce((s, x) => s + x.ready, 0);
        const empty = ts.filter(x => x.total && !x.solid && !x.learning);
        if (comb && ready / comb < .6) out.push({ s: (1 - ready / comb) * .7, t: `돌발 콤보 대비 ${ready}/${comb}`, d: empty.length ? `아직 시작 안 한 주제 ${empty.length}개: ${empty.slice(0, 6).map(x => x.name).join(', ')}${empty.length > 6 ? ' …' : ''}` : '시작한 주제의 남은 답변이 있습니다', a: `새 답변: ${AnsReview.nextNew(2).join(', ') || '없음'}`, go: '#/review/learn' });
        // 6. 모의고사
        const lastMock = p.sessions.filter(s => s.mode === 'mock').slice(-1)[0];
        const since = lastMock ? U.daysBetween(lastMock.date, U.today()) : null;
        if (since === null || since > 30) out.push({ s: .45, t: since === null ? '모의고사 기록 없음' : `마지막 모의고사 ${since}일 전`, d: '15문항을 시험 조건으로 말해 본 기록이 한 달 안에 없습니다', a: '이번 주말에 15문항 모의고사 1회', go: '#/drill' });
        return { list: out.sort((x, y) => y.s - x.s), rates };
    },

    html(p) {
        const all = AnsReview.answers();
        const st = all.map(a => this.status(a));
        const solid = st.filter(s => s === 'solid').length, learning = st.filter(s => s === 'learning').length, total = all.length || 1;
        const words = a => { const s = Data.byKey.get(a); return s ? String(s.answer || '').split(/\s+/).filter(Boolean).length : 0; };
        const wDone = all.filter(a => this.status(a) !== 'new').reduce((s, a) => s + words(a), 0), wAll = all.reduce((s, a) => s + words(a), 0);
        const ts = this.topics();
        const comb = ts.reduce((s, x) => s + x.combos, 0), ready = ts.reduce((s, x) => s + x.ready, 0);
        const fk = Progress.surveyKeys(), fm = fk.filter(k => SRS.mastered(k)).length;
        const w = this.weaknesses(p);
        const pct = n => (n / total * 100).toFixed(1) + '%';
        const rateRow = x => `<div class="gl-rate"><span>${U.esc(x.name.replace(/\s*\(.*\)$/, ''))}</span><span class="bar"><span style="width:${x.r === null || x.n < 3 ? 0 : x.r * 100}%;background:${x.r < .7 ? '#dc2626' : '#16a34a'}"></span></span><b>${x.r === null || x.n < 3 ? '–' : Math.round(x.r * 100) + '%'}</b></div>`;
        return `<div class="card gl">
            <div class="flex items-baseline justify-between gap-2"><div class="font-bold">한눈에</div><span class="text-xs muted">${U.esc(U.today())}</span></div>
            <div class="gl-top">
                <div><div class="gl-big">${solid + learning}<small>/${all.length}</small></div><div class="text-xs muted">돌발 답변 외움 (굳음 ${solid} · 익히는 중 ${learning})</div></div>
                <div><div class="gl-big">${ready}<small>/${comb}</small></div><div class="text-xs muted">돌발 콤보 대비</div></div>
                <div><div class="gl-big">${fk.length ? Math.round(fm / fk.length * 100) : 0}<small>%</small></div><div class="text-xs muted">서베이 갈림길 숙련</div></div>
            </div>
            <div class="gl-stack" aria-label="돌발 답변 진도"><span class="s" style="width:${pct(solid)}"></span><span class="l" style="width:${pct(learning)}"></span></div>
            <div class="text-xs muted mt-1"><i class="gl-k s"></i>굳음(복습 간격 7일 이상) <i class="gl-k l"></i>익히는 중 <i class="gl-k n"></i>안 외움 · 외운 분량 ${wDone.toLocaleString()} / ${wAll.toLocaleString()}단어</div>

            <div class="font-bold mt-4 mb-2">부족한 부분</div>
            ${w.list.length ? w.list.slice(0, 3).map((x, i) => `<a class="gl-w" href="${x.go}"><span class="gl-n">${i + 1}</span><span class="flex-1 min-w-0"><b>${U.esc(x.t)}</b><span class="block text-xs muted wrap-text">${U.esc(x.d)}</span><span class="block text-sm mt-1">→ ${U.esc(x.a)}</span></span></a>`).join('') : '<p class="text-sm muted">지금 눈에 띄는 약점이 없습니다. 자기평가한 답변이 쌓이면 더 정확해집니다.</p>'}
            ${w.list.length > 3 ? `<details class="mt-1"><summary class="text-xs muted">나머지 ${w.list.length - 3}개</summary>${w.list.slice(3).map(x => `<div class="text-sm py-1">${U.esc(x.t)} <span class="muted text-xs">· ${U.esc(x.a)}</span></div>`).join('')}</details>` : ''}

            <div class="font-bold mt-4 mb-1">AL 체크리스트 (최근 자기평가)</div>
            ${w.rates.map(rateRow).join('')}
            <p class="text-xs muted mt-1">최근 30문항 기준. 해당 문항이 3개 미만이면 '–'로 둡니다 (RP 12번은 12번 문항, 14~15번은 그 두 문항만 셉니다).</p>

            <div class="font-bold mt-4 mb-1">돌발 주제별</div>
            <div class="gl-grid">${ts.map(x => { const tt = x.total || 1; return `<a class="gl-t ${x.total && !x.solid && !x.learning ? 'empty' : ''}" href="#/review/topics/${encodeURIComponent(x.name)}"><span class="flex justify-between gap-1"><b>${U.esc(x.name)}</b><span class="muted">${x.total ? x.ready + '/' + x.combos : '답변 없음'}</span></span><span class="gl-stack sm"><span class="s" style="width:${x.solid / tt * 100}%"></span><span class="l" style="width:${x.learning / tt * 100}%"></span></span></a>`; }).join('')}</div>
            <p class="text-xs muted mt-1">오른쪽 숫자는 대비된 콤보 / 전체 콤보. 누르면 그 주제의 답변 목록으로 갑니다.</p>
        </div>`;
    }
};
