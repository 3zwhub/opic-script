// =========================================================================
//  콤보 궁전 (돌발 주제): 장소 하나 = 콤보 하나, 1번 사물이 2번을, 2번이 3번을 불러내는 이야기
//  내용은 palace_stories.txt(빌드할 때 seed-palace로 들어옴). 영어 신호·답변은 지금 combos.txt·답변 파일에서 가져옵니다
// =========================================================================
const ComboPalace = {
    _topics: null,
    SIGN_COLORS: ['#c8102e', '#2f4858', '#7a3e1d', '#2b8a3e', '#5f3dc4', '#e67700', '#1c6dd0', '#495057'],

    // palace_stories.txt → [{ topic, palace, stations: [{ name, combo, signs, objs: { 요소: { e, thing, why } }, story }] }]
    parse(text) {
        const out = []; let t = null, st = null;
        String(text || '').replace(/\r/g, '').split('\n').forEach(line => {
            if (!line.trim() || line.startsWith('#')) return;
            if (line.startsWith('== ')) {
                const [name, ...rest] = line.slice(3).split('|').map(s => s.trim());
                const p = rest.find(s => s.startsWith('궁전:'));
                out.push(t = { topic: name, palace: p ? p.slice(3).trim() : '', stations: [] });
                return;
            }
            if (!t) return;
            if (line.startsWith('@ ')) {
                const [name, ...rest] = line.slice(2).split('|').map(s => s.trim());
                const get = k => { const s = rest.find(x => x.startsWith(k + ':')); return s ? s.slice(k.length + 1).split('/').map(x => x.trim()).filter(Boolean) : []; };
                t.stations.push(st = { name, combo: get('콤보'), signs: get('배경'), objs: {}, story: '' });
                return;
            }
            if (!st) return;
            if (line.startsWith('  이야기:')) { st.story = line.slice(line.indexOf(':') + 1).trim().split(' / ').join(' '); return; }
            const m = line.match(/^ {2}(\S+): (.+)$/);
            if (m) { const [e, thing, why] = m[2].split('|').map(s => s.trim()); st.objs[m[1]] = { e, thing, why: why || '' }; }
        });
        return out;
    },
    topics() { return this._topics || (this._topics = this.parse(Data.seed('seed-palace'))); },
    find(name) { return this.topics().find(t => t.topic === name); },

    // 지금 combos.txt의 콤보와 맞지 않는 장소 (앱에서 콤보를 고쳤을 때)
    mismatches(p) {
        const t = Data.topic(p.topic);
        if (!t) return ['combos.txt에 이 주제가 없습니다'];
        const bad = [];
        if (t.combos.length !== p.stations.length) bad.push(`장소 ${p.stations.length}곳 · 콤보 ${t.combos.length}개`);
        p.stations.forEach((s, i) => {
            const c = t.combos[i];
            if (c && c.join('/') !== s.combo.join('/')) bad.push(`${i + 1}번 장소 ${s.combo.join(' / ')} ≠ 콤보 ${c.join(' / ')}`);
            const marks = [...s.story.matchAll(/\{[^}]+\}\[([^\]]+)\]/g)].map(m => m[1]);
            if (marks.join('/') !== s.combo.join('/')) bad.push(`${i + 1}번 장소 이야기 표시 ${marks.join(' / ') || '없음'}`);
            s.combo.forEach(el => { if (!s.objs[el]) bad.push(`${i + 1}번 장소 '${el}' 사물 없음`); });
        });
        return bad;
    },

    sceneSvg(p, si, hidden) {
        const s = p.stations[si], W = 640, H = 300;
        const xs = s.combo.length === 3 ? [115, 320, 525] : [190, 450];
        const signs = s.signs.length ? s.signs : [s.name];
        const gap = 24, w = (W - 80 - gap * (signs.length - 1)) / signs.length;
        const pi = this.topics().indexOf(p);
        const shops = signs.map((txt, i) => {
            const x = 40 + i * (w + gap), c = this.SIGN_COLORS[(pi * 3 + si + i) % this.SIGN_COLORS.length];
            return `<rect x="${x}" y="40" width="${w}" height="170" rx="6" fill="${c}" opacity=".16"/>
                <rect x="${x}" y="40" width="${w}" height="34" rx="6" fill="${c}"/>
                <text x="${x + w / 2}" y="63" text-anchor="middle" font-size="16" font-weight="700" fill="#fff">${U.esc(txt)}</text>`;
        }).join('');
        const links = xs.slice(0, -1).map((x, i) => `<path class="cp-link" d="M${x + 38} 128 Q${(x + xs[i + 1]) / 2} 78 ${xs[i + 1] - 38} 128" marker-end="url(#cpArrow)"/>`).join('');
        const objs = s.combo.map((el, i) => {
            const o = s.objs[el] || { e: '❔', thing: el }, hide = hidden(i);
            const label = hide ? '눌러서 떠올리기' : (o.thing.length > 15 ? o.thing.slice(0, 14) + '…' : o.thing);
            return `<g transform="translate(${xs[i]},0)"><g class="cp-obj" data-act="obj" data-i="${i}">
                <circle cx="0" cy="150" r="46" fill="#fff" stroke="#e5e7eb" stroke-width="2"/>
                ${hide ? '<text x="0" y="166" text-anchor="middle" font-size="44" font-weight="800" fill="#9ca3af">?</text>' : `<text x="0" y="172" text-anchor="middle" font-size="60">${o.e}</text>`}
                <circle cx="-36" cy="112" r="13" fill="#d9480f"/>
                <text x="-36" y="117" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${i + 1}</text>
                <text x="0" y="222" text-anchor="middle" font-size="13" font-weight="700" fill="#d9480f">${hide ? '' : '[' + U.esc(el) + ']'}</text>
                <text x="0" y="244" text-anchor="middle" font-size="15" font-weight="700" fill="#1f2937">${U.esc(label)}</text>
            </g></g>`;
        }).join('');
        return `<svg class="cp-scene" viewBox="0 0 ${W} ${H}" role="img" aria-label="${U.esc(s.name)} 장면">
            <defs><linearGradient id="cpSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe6ff"/><stop offset="1" stop-color="#fdf6ea"/></linearGradient>
            <marker id="cpArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#d9480f"/></marker></defs>
            <rect width="${W}" height="${H}" fill="url(#cpSky)"/>${shops}
            <rect y="210" width="${W}" height="90" fill="#d8cdbd"/><rect y="262" width="${W}" height="10" fill="#b9ad9c"/>
            ${links}${objs}</svg>`;
    },

    // 주제 목록
    renderList(el) {
        UI.title('콤보 궁전', true);
        const list = this.topics();
        el.innerHTML = `<div class="wrap">
            <div class="card mb-3 text-sm">돌발 주제마다 어울리는 공간 하나를 궁전으로 씁니다. <b>장소 하나 = 콤보 하나</b>이고, 장소의 1번 사물이 2번을, 2번이 3번을 불러내는 이야기로 질문 순서를 외웁니다. 사물은 내 답변에 나오는 내용입니다.</div>
            <a class="row-item mb-3" href="palace_walk.html" target="_blank" rel="noopener"><span class="num"><i class="fas fa-person-walking"></i></span>
                <span class="flex-1 min-w-0"><span class="block font-semibold">3D 궁전 걷기</span><span class="block text-xs muted">클릭할 때마다 다음 공간으로 걸어가며 이야기를 봅니다 (새 탭)</span></span>
                <i class="fas fa-chevron-right text-gray-300"></i></a>
            <div class="space-y-2">${list.map((p, i) => {
                const bad = this.mismatches(p).length;
                return `<button class="row-item" data-act="open" data-t="${U.esc(p.topic)}">
                    <span class="num">${i + 1}</span>
                    <span class="flex-1 min-w-0"><span class="block font-semibold">${U.esc(p.topic)} ${bad ? '<span class="chip chip-amber">콤보 바뀜</span>' : ''}</span>
                    <span class="block text-xs muted truncate">🏛️ ${U.esc(p.palace)} · 장소 ${p.stations.length}곳 · ${p.stations.map(s => s.combo[0]).filter((x, j, a) => a.indexOf(x) === j).map(U.esc).join(', ')}</span></span>
                    <i class="fas fa-chevron-right text-gray-300"></i></button>`;
            }).join('') || '<p class="missing">palace_stories.txt가 비어 있습니다</p>'}</div>
        </div>`;
        UI.bind(el, { open: b => { location.hash = '#/palace/combo/' + encodeURIComponent(b.dataset.t) + '/1'; } });
    },

    render(el, name, no) {
        if (!name) return this.renderList(el);
        const p = this.find(name);
        UI.title(p ? `${p.topic} · 콤보 궁전` : '콤보 궁전', true);
        if (!p) { el.innerHTML = '<div class="wrap"><p class="missing">이 주제의 콤보 궁전이 없습니다</p></div>'; return; }
        const t = Data.topic(p.topic), bad = this.mismatches(p);
        let si = Math.max(0, Math.min(p.stations.length - 1, (Number(no) || 1) - 1));
        let quiz = false, shown = new Set();
        const hidden = i => quiz && i > 0 && !shown.has(i);

        const draw = () => {
            UI.sayMap.clear();
            const s = p.stations[si], veil = quiz && shown.size < s.combo.length - 1;
            const story = U.esc(s.story).replace(/\{([^}]+)\}\[([^\]]+)\]/g, (_, txt, e) => `<mark class="cp-mark" data-i="${s.combo.indexOf(e)}">${txt}</mark><sup class="cp-sup">[${e}]</sup>`);
            const rows = s.combo.map((name, i) => {
                if (hidden(i)) return '';
                const o = s.objs[name] || { e: '❔', thing: name, why: '' };
                const info = t ? Data.el(t, name) : null;
                const q = info ? Data.question(info) : { en: '' };
                const keys = info ? info.scripts.map(x => x.keywords).filter(Boolean).join(' / ') : '';
                return `<div class="cp-row"><div class="cp-big">${o.e}</div><div class="min-w-0">
                    <div><b class="text-orange-700">${i + 1}. [${U.esc(name)}]</b> <span class="chip">${U.esc(info ? info.type : '')}</span> ${U.esc(o.thing)}</div>
                    <div class="text-sm">왜? ${U.esc(o.why)}</div>
                    ${info && info.signal ? `<div class="text-sm flex items-center gap-1 flex-wrap">🎧 <span class="cp-sig">${U.esc(info.signal)}</span>
                        ${q.en ? `<button class="icon-btn" style="width:28px;height:28px" ${UI.say(q.en)} aria-label="질문 듣기"><i class="fas fa-volume-high"></i></button>` : ''}</div>` : ''}
                    ${info && info.answer.refs.length ? `<div class="text-xs muted mt-1">내 답변 ${U.esc(info.answerRaw)}${keys ? ' · ' + U.esc(keys) : ''}</div>
                        <button class="btn btn-soft text-xs mt-1" style="padding:4px 10px" data-act="answer" data-q="${U.esc(info.answer.refs[0])}" data-t="${U.esc(t.name)}" data-n="${U.esc(name)}">답변 연습</button>`
                        : '<div class="text-xs mt-1" style="color:#d9480f">내 답변 없음 · 스크립트 만들 차례</div>'}
                </div></div>`;
            }).join('');
            el.innerHTML = `<div class="wrap">
                ${bad.length ? `<div class="card mb-3 text-sm" style="border-color:#fde68a;background:#fffbeb">콤보가 palace_stories.txt와 다릅니다. 이야기 순서가 실제 콤보와 어긋날 수 있습니다.<div class="text-xs muted mt-1">${bad.slice(0, 3).map(U.esc).join('<br>')}</div></div>` : ''}
                <div class="text-sm font-semibold mb-1">🏛️ ${U.esc(p.palace)}</div>
                <div class="cp-route mb-3">${p.stations.map((x, i) => `<button class="chip ${i === si ? 'chip-blue' : ''}" data-act="go" data-i="${i}">${i + 1}. ${U.esc(x.name)}</button>`).join('')}</div>
                <div class="flex gap-2 mb-3">
                    <button class="btn btn-primary text-sm" data-act="play"><i class="fas fa-play"></i> 장면 재생</button>
                    <button class="btn ${quiz ? 'btn-soft' : 'btn-gray'} text-sm" data-act="quiz">🙈 맞히기 ${quiz ? '끄기' : ''}</button>
                    <a class="btn btn-soft text-sm" href="palace_walk.html#t${this.topics().findIndex(x => x.topic === p.topic) + 1}" target="_blank" rel="noopener"><i class="fas fa-person-walking"></i> 3D로 걷기</a>
                </div>
                <div class="card" style="padding:0;overflow:hidden">
                    <div class="px-4 pt-3 pb-1"><span class="font-bold" style="color:#d9480f">장소 ${si + 1}</span> <span class="font-bold">${U.esc(s.name)}</span></div>
                    <div class="px-4 pb-2 flex gap-1 flex-wrap items-center">${s.combo.map(x => `<span class="chip chip-amber">${U.esc(x)}</span>`).join('<span class="muted">→</span>')}</div>
                    ${this.sceneSvg(p, si, hidden)}
                    <div class="cp-story ${veil ? 'veiled' : ''}" data-act="unveil">${story}</div>
                    <div style="border-top:1px solid #e5e7eb">${rows}</div>
                </div>
                <div class="flex justify-between mt-3">
                    <button class="btn btn-gray text-sm" data-act="prev" ${si === 0 ? 'disabled' : ''}>← 이전 장소</button>
                    <button class="btn btn-gray text-sm" data-act="next">${si < p.stations.length - 1 ? '다음 장소 →' : '다음 주제 →'}</button>
                </div>
            </div>`;
            history.replaceState(null, '', `#/palace/combo/${encodeURIComponent(p.topic)}/${si + 1}`);
        };
        const move = i => { si = i; shown = new Set(); draw(); el.scrollTop = 0; };
        // 사물이 1 → 2 → 3 순서로 나타나며 이야기의 해당 구절에 불이 들어옵니다
        let timers = [];
        const play = () => {
            timers.forEach(clearTimeout); timers = [];
            quiz = false; shown = new Set(); draw();
            const objs = [...el.querySelectorAll('.cp-obj')], links = [...el.querySelectorAll('.cp-link')], marks = [...el.querySelectorAll('.cp-mark')];
            objs.forEach(o => o.classList.add('off')); links.forEach(l => l.classList.add('off'));
            objs.forEach((o, i) => timers.push(setTimeout(() => {
                if (i) links[i - 1].classList.remove('off');
                o.classList.remove('off');
                marks.forEach(m => m.classList.toggle('now', Number(m.dataset.i) === i));
            }, 300 + i * 1600)));
            timers.push(setTimeout(() => marks.forEach(m => m.classList.remove('now')), 300 + objs.length * 1600));
        };
        UI.onTeardown(() => timers.forEach(clearTimeout));
        UI.bind(el, {
            go: b => move(Number(b.dataset.i)),
            prev: () => move(si - 1),
            next: () => {
                if (si < p.stations.length - 1) return move(si + 1);
                const list = this.topics(), nx = list[list.indexOf(p) + 1];
                location.hash = nx ? '#/palace/combo/' + encodeURIComponent(nx.topic) + '/1' : '#/palace/combo';
            },
            play,
            quiz: () => { quiz = !quiz; shown = new Set(); draw(); },
            obj: b => { const i = Number(b.dataset.i); if (!quiz || !i) return; for (let k = 1; k <= i; k++) shown.add(k); draw(); },
            unveil: () => { if (!quiz) return; p.stations[si].combo.forEach((_, i) => i && shown.add(i)); draw(); },
            answer: b => { location.hash = Cards.answerHash(b.dataset.q, b.dataset.t, b.dataset.n); }
        });
        draw();
    }
};
