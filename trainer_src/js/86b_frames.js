// =========================================================================
//  뼈대 30문장: 유형별 여는·잇는·닫는 문장 (뼈대_문장.txt)
//  - 카드 하나 = 문장 하나 ('frame/묘사/여는1'). 간격은 돌발 답변 복습과 같은 REVIEW.intervals
//  - 점검: 한국어 뜻을 보고 영어로 말한 뒤 확인 → 기억남 · 헷갈림 · 모름
//  - 단서 줄이기: 처음엔 뜻만, 막히면 '첫 글자' 힌트, 그래도 막히면 '영어 보기'
//  주소: #/review/frames · #/review/frames/check
// =========================================================================
const Frames = {
    NEW_PER_RUN: 10,
    key: id => 'frame/' + id,

    // == 유형 | 흐름  /  역할: 영어 | 한국어 | 예
    parse(text) {
        const groups = []; let g = null;
        for (const raw of (text || '').split('\n')) {
            const line = raw.trim();
            if (!line || line.startsWith('#')) continue;
            const h = line.match(/^==\s*([^|]+?)\s*(?:\|\s*(.*))?$/);
            if (h) { g = { type: h[1], flow: h[2] || '', items: [] }; groups.push(g); continue; }
            const m = line.match(/^([^:]+?):\s*(.+)$/);
            if (!g || !m) continue;
            const [en, ko = '', ex = ''] = m[2].split('|').map(s => s.trim());
            g.items.push({ role: m[1], en, ko, ex });
        }
        groups.forEach(gr => {
            const seen = {};
            gr.items.forEach(it => {
                const same = gr.items.filter(x => x.role === it.role).length;
                seen[it.role] = (seen[it.role] || 0) + 1;
                it.label = same > 1 ? it.role + ' ' + seen[it.role] : it.role;
                it.type = gr.type;
                it.id = gr.type + '/' + it.label.replace(/\s+/g, '');
            });
        });
        return groups;
    },
    groups() {
        if (!this._g) this._g = this.parse(Data.seed('seed-frames'));
        return this._g;
    },
    all() { return this.groups().flatMap(g => g.items); },
    card(id) { return SRS.get(this.key(id)); },
    due() {
        const t = U.today();
        return this.all().filter(f => { const c = this.card(f.id); return c && c.due <= t; })
            .sort((a, b) => (this.card(a.id).level || 0) - (this.card(b.id).level || 0));
    },
    fresh() { return this.all().filter(f => !this.card(f.id)); },
    queue() { return [...this.due(), ...this.fresh().slice(0, this.NEW_PER_RUN)]; },

    async grade(id, g) {
        const k = this.key(id), today = U.today();
        const c = SRS.get(k) || { key: k, level: 0, streak: 0, due: today, history: [] };
        if (g === 'good') { c.level = AnsReview.nextLevel(c); c.streak = (c.streak || 0) + 1; c.due = U.today(REVIEW.intervals[c.level]); }
        else if (g === 'hard') { c.level = Math.max(1, c.level || 0); c.streak = 0; c.due = U.today(1); }
        else { c.level = 0; c.streak = 0; c.due = today; }
        c.last = today;
        c.history = [...(c.history || []), { d: today, g }].slice(-30);
        SRS.cards.set(k, c); await DB.put('cards', c);
        return c;
    },

    // 첫 글자 힌트: [ ] 칸은 그대로, 나머지 단어는 첫 글자만
    initials(en) {
        return en.split(/(\[[^\]]*\])/).map(part => part.startsWith('[') ? part
            : part.replace(/[A-Za-z][A-Za-z']*/g, w => w[0] + '_'.repeat(Math.min(w.length - 1, 6)))).join('');
    },
    // [ ] 칸을 눈에 띄게
    mark(en) { return U.esc(en).replace(/\[([^\]]*)\]/g, '<span class="fr-slot">$1</span>'); },
    status(id) {
        const c = this.card(id);
        if (!c) return '<span class="chip">새 문장</span>';
        if (c.due <= U.today()) return '<span class="chip chip-amber">오늘 점검</span>';
        return `<span class="chip ${(c.level || 0) >= 4 ? 'chip-green' : 'chip-blue'}">${AnsReview.whenText(c.due)}</span>`;
    },

    home(el) {
        UI.title('뼈대 30문장', true);
        const all = this.all(), due = this.due(), fresh = this.fresh(), seen = all.length - fresh.length;
        const solid = all.filter(f => (this.card(f.id) || {}).level >= 4).length;
        const runN = due.length + Math.min(this.NEW_PER_RUN, fresh.length);
        el.innerHTML = `<div class="wrap space-y-3">
            <div class="card">
                <div class="grid grid-cols-3 gap-2 text-center mb-3">
                    <div class="rv-stat"><div class="text-2xl font-bold">${due.length}</div><div class="text-xs muted">오늘 점검</div></div>
                    <div class="rv-stat"><div class="text-2xl font-bold">${seen}/${all.length}</div><div class="text-xs muted">시작한 문장</div></div>
                    <div class="rv-stat"><div class="text-2xl font-bold">${solid}</div><div class="text-xs muted">굳은 문장 (2주 간격 이상)</div></div>
                </div>
                <button class="btn btn-primary w-full" data-act="run" ${runN ? '' : 'disabled'}><i class="fas fa-play"></i> ${runN ? `점검 시작 (${runN}개${fresh.length && !due.length ? ' · 새 문장' : ''})` : '오늘 할 점검이 없습니다'}</button>
                <p class="text-xs muted mt-2">한국어 뜻을 보고 영어로 말한 다음 확인합니다. 새 문장은 한 번에 ${this.NEW_PER_RUN}개까지. 돌발 스크립트는 앞뒤 문장만 이 뼈대로 맞추고 가운데 이야기는 그대로 둡니다.</p>
            </div>
            ${this.groups().map(g => `<div class="card"><div class="font-bold">${U.esc(g.type)} <span class="text-xs muted font-normal">${U.esc(g.flow)}</span></div>
                ${g.items.map(f => `<div class="fr-row"><div class="fr-role">${U.esc(f.label)}</div><div class="min-w-0"><div class="fr-en">${this.mark(f.en)}</div><div class="text-xs muted">${U.esc(f.ko)}</div></div><div>${this.status(f.id)}</div></div>`).join('')}
            </div>`).join('')}
        </div>`;
        UI.bind(el, { run: () => { TTS.unlock(); location.hash = '#/review/frames/check'; } });
    },

    check(el) {
        UI.title('뼈대 점검', true);
        const q = this.queue(), res = [];
        let i = 0, hint = 0;
        const draw = () => {
            if (i >= q.length) {
                const n = g => res.filter(r => r.g === g).length;
                el.innerHTML = `<div class="wrap space-y-3"><div class="card text-center">
                    <div class="text-lg font-bold mb-1">점검 끝</div>
                    <p class="text-sm">${q.length ? `기억남 ${n('good')} · 헷갈림 ${n('hard')} · 모름 ${n('again')}` : '오늘 할 점검이 없습니다.'}</p>
                    <div class="grid grid-cols-2 gap-2 mt-3">
                        <button class="btn btn-soft" data-act="again" ${this.queue().length ? '' : 'disabled'}>남은 것 이어서</button>
                        <button class="btn btn-gray" data-act="home">뼈대 목록</button>
                    </div></div></div>`;
                return;
            }
            const f = q[i];
            el.innerHTML = `<div class="wrap space-y-3"><div class="card">
                <div class="flex justify-between items-center mb-2 text-sm"><span class="chip chip-blue">${U.esc(f.type)} · ${U.esc(f.label)}</span><span class="muted">${i + 1}/${q.length}</span></div>
                <div class="fr-ko">${U.esc(f.ko)}</div>
                ${hint >= 1 ? `<div class="fr-hint">${U.esc(this.initials(f.en))}</div>` : ''}
                ${hint >= 2 ? `<div class="fr-ans">${this.mark(f.en)}</div>${f.ex ? `<div class="text-sm muted mt-1">예: ${U.esc(f.ex)}</div>` : ''}` : ''}
                <div class="grid grid-cols-${hint >= 2 ? 3 : 2} gap-2 mt-4">
                ${hint >= 2 ? `
                    <button class="btn btn-primary" data-act="g" data-g="good">기억남</button>
                    <button class="btn btn-soft" data-act="g" data-g="hard">헷갈림</button>
                    <button class="btn btn-gray" data-act="g" data-g="again">모름</button>`
                : `${hint ? '' : '<button class="btn btn-gray" data-act="hint">첫 글자</button>'}
                    <button class="btn btn-primary" data-act="show" ${hint ? 'style="grid-column:span 2"' : ''}>영어 보기</button>`}
                </div>
                ${hint >= 2 ? '<button class="btn btn-gray w-full mt-2" data-act="say"><i class="fas fa-volume-up"></i> 듣기</button>' : ''}
            </div>
            <p class="text-xs muted px-1">소리 내어 말한 다음 확인하세요. 첫 글자 힌트를 봤다면 맞혀도 '헷갈림'이 정확합니다.</p></div>`;
        };
        UI.bind(el, {
            hint: () => { hint = 1; draw(); },
            show: () => { hint = 2; draw(); },
            say: () => { TTS.say(q[i].en.replace(/[[\]]/g, '')).catch(() => {}); },
            g: async b => { const g = b.dataset.g, f = q[i]; el.querySelectorAll('[data-act=g]').forEach(x => { x.disabled = true; }); await this.grade(f.id, g); if (location.hash !== '#/review/frames/check') return; res.push({ id: f.id, g }); i++; hint = 0; draw(); },
            again: () => this.check(el),
            home: () => { location.hash = '#/review/frames'; }
        });
        draw();
    }
};

{
    const base = Views.review;
    Views.review = (el, parts) => {
        if (parts[0] === 'frames') return parts[1] === 'check' ? Frames.check(el) : Frames.home(el);
        return base(el, parts);
    };
}
