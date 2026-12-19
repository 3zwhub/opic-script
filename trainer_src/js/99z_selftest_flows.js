// 자체 점검: 드릴 흐름 (클릭을 흉내 냅니다)
SelfTest.extra = async (tryCheck) => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const waitFor = async (cond, tries = 60) => { for (let k = 0; k < tries && !cond(); k++) await wait(50); return cond(); };
    const click = async (root, act, extra = '') => {
        const b = root.querySelector(`[data-act="${act}"]${extra}`);
        if (!b) throw new Error(`버튼 없음: ${act}${extra} / 있는 버튼: ${[...root.querySelectorAll('[data-act]')].map(x => x.dataset.act).join(',')} / 화면: ${root.textContent.replace(/\s+/g, ' ').slice(0, 300)}`);
        b.click(); await wait(60);
    };

    await tryCheck('모의고사 15문항 구성 (5-5 배치)', () => {
        const m = Drill.buildMock();
        const rp = m.slice(10, 13).every(x => x.topicType === 'RP');
        const survey = m.slice(1, 7).every(x => x.topicType === '서베이');
        const common = m.slice(7, 10).every(x => x.topicType === '공통형') && m.slice(13, 15).every(x => x.topicType === '공통형');
        return [m.length === 15 && m[0].key === 'intro' && rp && survey && common, `${m.length}문항 / ${m.map(x => x.topicType).join(',')}`];
    });
    await tryCheck('즉흥 3단계 구성: 돌발 1 + 비교·이슈/RP 1 + 무작위 1', () => {
        const m = Drill.improvMix(3);
        return [m.length === 3 && m[0].topicType === '공통형', m.map(x => `${x.topicType}:${x.qType}`).join(', ')];
    });
    await tryCheck('진행기 → 자기평가 → 세션 저장 (녹음 없이 시간만)', async () => {
        const box = document.createElement('div'); document.body.appendChild(box);
        const t = Data.topic('집');
        let saved = null;
        const autoQ = Settings.v.autoQuestion; Settings.v.autoQuestion = false;
        Runner.mount(box, Drill.comboItems(t, t.combos[0]).slice(0, 2), { mode: 'selftest', showModel: true, onFinish: s => { saved = s; } });
        for (let k = 0; k < 2; k++) {
            await click(box, Rec.supported() ? 'watch' : 'record');
            await click(box, 'stop');
            if (k === 0) { await click(box, 'model'); if (!/전체 듣기/.test(box.textContent)) throw new Error('모범답변이 안 보임'); }
            await click(box, 'next');
        }
        box.querySelector('input[data-k="0"][data-c="0"]').click();
        await click(box, 'save'); await waitFor(() => saved, 300);
        Settings.v.autoQuestion = autoQ;
        box.remove();
        const ok = saved && saved.items.length === 2 && saved.items[0].checklist[0] === true && saved.items[0].score === 1;
        if (saved) await DB.del('sessions', saved.id);
        return [ok, saved ? `문항 ${saved.items.length}, 첫 문항 점수 ${saved.items[0].score}, 라벨 ${saved.items[0].label}` : '저장 안 됨'];
    });
    await tryCheck('주제 순서 (서베이 8 · 돌발 20 · 동네 길 번호 · 표현 모음)', () => {
        const s = Data.topics('서베이').map(t => t.name).join(','), c = Data.topics('공통형').map(t => t.name).join(',');
        const S = '집,음악,국내여행,해외여행,집휴가,영화,TV,쇼핑';
        const C = '가구,재활용,산업,음식점,모임,식품,건강,지형,인터넷,전화기,기술,날씨,교통,패션,은행,호텔,예약,자유시간,휴일,가족친구';
        const places = Data.topics('공통형').every((t, i) => Data.place(t).startsWith(`동네 길 ${i + 1} `));
        const exprTopics = [...new Set(Data.expressions.map(x => x.topic))].join(',');
        const exprOk = exprTopics === C.split(',').filter(n => exprTopics.split(',').includes(n)).join(',');
        const palaceOk = Palace.houseTopics().map(t => t.name).join(',') === S;
        return [s === S && c === C && places && exprOk && palaceOk, `서베이 ${s} | 돌발 ${c} | 길 번호 ${places} | 표현 ${exprTopics}`];
    });
    await tryCheck('갈림길 트리 계산 (집, 경로 기준)', () => {
        const t = Data.topic('집'), tr = Data.tree(t);
        const j = x => (x || []).join(',');
        const ok = j(tr.as1.get('집')) === '일과,예전집,문제들' && j(tr.q3by.get('집|일과')) === '예전집,문제들'
            && j(tr.q3by.get('집|예전집')) === '변화,추억' && j(tr.q3by.get('집|문제들')) === '문제1' && j(tr.pair.get('부모')) === '집구하기'
            && Data.roles(t, '변화').length === 0;
        return [ok, `집→${j(tr.as1.get('집'))} | 예전집→${j(tr.q3by.get('집|예전집'))} | 부모→${j(tr.pair.get('부모'))}`];
    });
    await tryCheck('갈림길 카드 수와 장면 데이터 (장면의 → 후보 = 트리)', () => {
        const s = Data.allForks('서베이'), c = Data.allForks('공통형');
        const bad = [...s, ...c].filter(f => {
            if (!f.scene) return true;
            const got = f.scene.split('→').pop().replace(/\(.*?\)\s*$/, '').split('/').map(x => x.trim()).filter(Boolean);
            return got.join(',') !== f.next.join(',');
        }).map(f => `${f.t.name}/${f.name}/${f.role}`);
        const shop = Data.roles(Data.topic('쇼핑'), '루틴').map(r => r.role).join('');
        return [s.length === 41 && c.length === 114 && !bad.length && shop === '12', `서베이 ${s.length}, 돌발 ${c.length}, 장면 문제 ${bad.length}건 ${bad.slice(0, 5).join(' ')} · 쇼핑 루틴 역할 ${shop}`];
    });
    await tryCheck('다음 질문 맞히기: 칩 선택 → 확인 → 정확 채점 → 다음 복습 내일', async () => {
        const box = document.createElement('div'); document.body.appendChild(box);
        const t = Data.topic('집'), f = Data.forks(t).find(x => x.name === '집' && x.role === '1');
        let done = false;
        Predict.cards(box, [f], { newLimit: 5, onDone: () => { done = true; } });
        for (const n of ['일과', '예전집', '문제들']) await click(box, 'chip', `[data-n="${n}"]`);
        await click(box, 'check');
        await waitFor(() => /정확/.test(box.textContent));
        const graded = /정확/.test(box.textContent), sawScene = /열쇠로 문을 열자/.test(box.textContent);
        const card = SRS.get(f.key);
        await click(box, 'next'); await waitFor(() => /갈림길 1개 끝/.test(box.textContent));
        await click(box, 'done');
        const ok = graded && sawScene && card && card.due === U.today(1) && done;
        await DB.del('cards', f.key); SRS.cards.delete(f.key);
        UI.busy = false; box.remove();
        return [ok, `정확 ${graded}, 장면 ${sawScene}, 다음 복습 ${card && card.due}, 끝 콜백 ${done}`];
    });
    await tryCheck('콤보 흐름: 예측 → 공개 → 실제 다음 질문 → 콤보 끝', async () => {
        const box = document.createElement('div'); document.body.appendChild(box);
        const autoQ = Settings.v.autoQuestion; Settings.v.autoQuestion = false;
        Predict.flow(box, [Data.topic('기술')]);
        let steps = 0;
        while (!/콤보 끝/.test(box.textContent) && steps < 4) {
            const chip = box.querySelector('[data-act="chip"]'); chip.click(); await wait(40);
            await click(box, 'check'); await waitFor(() => /실제 다음 질문/.test(box.textContent));
            await click(box, 'go'); steps++;
        }
        const ended = /콤보 끝/.test(box.textContent);
        for (const k of [...SRS.cards.keys()].filter(k => k.startsWith('fork/기술/'))) { await DB.del('cards', k); SRS.cards.delete(k); }
        Settings.v.autoQuestion = autoQ; UI.busy = false; box.remove();
        return [ended && steps >= 1, `예측 ${steps}회, 끝 ${ended}`];
    });
    await tryCheck('드릴에서 답한 뒤 다음 질문 예상', async () => {
        const box = document.createElement('div'); document.body.appendChild(box);
        const t = Data.topic('집'), c = t.combos[0];   // 집 / 일과 / 예전집
        const autoQ = Settings.v.autoQuestion; Settings.v.autoQuestion = false;
        Runner.mount(box, Drill.comboItems(t, c), { mode: 'selftest', showModel: true, onFinish: () => {} });
        await click(box, Rec.supported() ? 'watch' : 'record'); await click(box, 'stop');
        const shown = /다음 질문 예상/.test(box.textContent);
        for (const n of ['일과', '예전집', '문제들']) await click(box, 'chip', `[data-n="${n}"]`);
        await click(box, 'pcheck'); await waitFor(() => /정확/.test(box.textContent));
        const ok = shown && /정확/.test(box.textContent);
        const k = Data.forkKey(t, '1', '집'); await DB.del('cards', k); SRS.cards.delete(k);
        Rec.cancel(); Settings.v.autoQuestion = autoQ; UI.busy = false; box.remove();
        return [ok, `예상 칸 ${shown}, 채점 ${/정확/.test(box.textContent)}`];
    });
    // 녹음은 실제 시간이 흘러야 해서 가상 시간 headless 실행에서는 건너뜁니다 (?selftest=rec 로 따로 실행)
    if (new URLSearchParams(location.search).get('selftest') === 'rec') await tryCheck('녹음: 마이크 → Blob → IndexedDB 저장·삭제', async () => {
        if (!Rec.supported()) return [false, '녹음 미지원'];
        await Rec.start(); await wait(1200);
        const res = await Rec.stop();
        const rec = await Rec.save({ mode: 'selftest', label: 'selftest' }, res);
        const got = await DB.get('recordings', rec.id);
        await DB.del('recordings', rec.id);
        return [res.blob.size > 0 && got && got.blob && got.blob.size === res.blob.size, `형식 ${res.mime}, ${res.blob.size}바이트, 저장본 ${got && got.blob && got.blob.size}`];
    });
    await tryCheck('요소 편집 → combos 텍스트 반영 → 되돌리기', () => {
        const before = Data.combosText();
        const t = Data.topic('음악');
        Data.updateEl(t, '장르', { 위치: '1. 책상 스피커', 기호: '테스트 기호', K: 'pop, jazz' });
        const txt = Data.combosText();
        const block = txt.slice(txt.indexOf('- 장르\n'), txt.indexOf('- 루틴\n', txt.indexOf('- 장르\n')));
        const keys = block.split('\n').slice(1).map(l => l.trim().split(':')[0]).filter(Boolean);
        const ok = keys.join(',') === '유형,답변,위치,기호,연결,신호,장면,K' && /위치: 1\. 책상 스피커/.test(block) && Data.el(t, '장르').symbol === '테스트 기호';
        Data.replaceCombosText(before);
        return [ok && Data.combosText() === before, ok ? '형식 정상' : block];
    });
    await tryCheck('만능 스크립트: 같은 답변을 쓰는 요소도 질문은 각자 (재활용 어릴때·수거변화·인식변화 → Q072) · 한 콤보 안 같은 답변 없음', () => {
        const t = Data.topic('재활용');
        const infos = ['어릴때', '수거변화', '인식변화'].map(n => Data.el(t, n));
        const sameScript = infos.every(i => i.scripts.length && i.scripts[0].id === 'Q072');
        const qs = infos.map(i => Data.question(i).en);
        const distinct = new Set(qs).size === 3 && qs.every(q => q.length > 20);
        const dup = Data.topics('공통형').flatMap(tp => tp.combos.filter(c => {
            const ids = c.flatMap(n => Data.el(tp, n).answer.refs);
            return new Set(ids).size !== ids.length;
        }).map(c => `${tp.name}:${c.join('/')}`));
        return [sameScript && distinct && !dup.length, `같은 답변 ${sameScript}, 질문 ${new Set(qs).size}개, 콤보 안 중복 ${dup.length} ${dup.slice(0, 3).join(' ')}`];
    });
    await tryCheck('주제를 넘는 만능 답변: 질문마다 첫 문장만 다르고 본문이 80% 이상 · 약 40초 (교통 문제 → Q156 휴일) · 답변 목록에 기술 주제', () => {
        const all = Data.topics('공통형').flatMap(tp => tp.chain.map(n => Data.el(tp, n)));
        const withOpener = all.filter(i => i.opener);
        const bad = withOpener.filter(i => {
            const full = Data.scriptFor(i).answer, body = U.sentences(i.scripts[0].answer).slice(1).join(' ');
            const w = x => x.split(/\s+/).filter(Boolean).length;
            return !full.startsWith(i.opener + ' ') || !full.endsWith(body) || w(body) / w(full) < 0.8 || w(full) > Math.max(120, w(i.scripts[0].answer) + 8) || U.sentences(i.opener).length !== 1;
        }).map(i => i.topic.name + '.' + i.name);
        const byQ = new Map();
        withOpener.forEach(i => { const q = i.answer.refs[0]; if (!byQ.has(q)) byQ.set(q, []); byQ.get(q).push(i); });
        const partial = [...byQ.entries()].filter(([q]) => all.some(i => i.answer.refs.includes(q) && !i.opener)).map(([q]) => q);
        const tr = Data.el(Data.topic('교통'), '문제'), hol = Data.el(Data.topic('휴일'), '최근');
        const pairOk = tr.answer.refs[0] === 'Q156' && hol.answer.refs[0] === 'Q156' && Data.scriptFor(tr).answer !== Data.scriptFor(hol).answer
            && Data.question(tr).en !== Data.question(hol).en && /transportation/i.test(Data.scriptFor(tr).answer.split('.')[0]);
        const el = document.createElement('div');
        Cards.renderAnswer(el, 'Q156');
        const openersShown = el.querySelectorAll('.uses-box .opener').length;
        UI.teardown();
        // 답변 문장 암기 목록: 모든 주제에서 그 주제 질문이 쓰는 답변이 빠짐없이 보임 (기술처럼 답변이 전부 다른 주제로 간 주제 포함)
        const keep = Cards.lastTopic, missing = [];
        let shown = [];
        let order = [];
        Data.topics().forEach(tp => {
            const el2 = document.createElement('div');
            const label = Cards.topicList(Data.activeFile()).find(n => Cards.comboTopicOf(n) === tp);
            Cards.lastTopic = label;
            Cards.render(el2, []);
            order = [...el2.querySelectorAll('#ansTopic option')].map(o => o.textContent);
            const has = !!label && order.includes(label);
            const rows = [...el2.querySelectorAll('#ansList [data-q]')];
            const ids = rows.map(b => b.dataset.q);
            if (tp.name === '기술') shown = ids;
            const want = [...new Set(tp.chain.flatMap(n => Data.el(tp, n).answer.refs))].filter(q => Data.byKey.has(q));
            want.forEach(q => { if (!has || !ids.includes(q)) missing.push(tp.name + ':' + q); });
            if (rows.some(b => b.dataset.t !== tp.name)) missing.push(tp.name + ':주소');
            UI.teardown();
        });
        Cards.lastTopic = keep;
        // 주제 순서: 답변 파일 순서 그대로, 기술은 전화기 바로 다음, 같은 주제가 두 번 나오지 않음
        const fileOrder = [...new Set(Data.activeFile().scripts.map(Parse.scriptTopic))];
        const orderOk = order.filter(n => n !== '기술').join() === fileOrder.join() && order.indexOf('기술') === order.indexOf('전화기') + 1
            && new Set(order.map(n => Cards.comboTopicOf(n) || n)).size === order.length;
        if (!orderOk) missing.push('순서 ' + order.join(','));
        const techOk = !missing.length && shown.length >= 6;
        return [withOpener.length >= 50 && !bad.length && !partial.length && pairOk && openersShown === 4 && techOk,
            `첫문장 요소 ${withOpener.length}, 기준 어긋남 ${bad.length} ${bad.slice(0, 3).join(' ')}, 첫문장 빠진 답변 ${partial.join(' ')}, 교통·휴일 ${pairOk}, 카드 첫 문장 ${openersShown}, 주제별 목록 빠짐 ${missing.slice(0, 4).join(' ') || '없음'} (기술 ${shown.join(' ')})`];
    });
    await tryCheck('만능 답변을 주제마다 그 질문으로: 답변 화면 · 질문 바꾸기 · 콤보 궁전 · 답변 파일 · 드릴', async () => {
        const tech = Data.el(Data.topic('기술'), '내기술'), net = Data.el(Data.topic('인터넷'), '어제');
        const firstOf = el => { const t = el.querySelector('.answer-text .sentence'); return t ? t.textContent.slice(t.querySelector('.sentence-num').textContent.length).trim() : ''; };
        const keep = Cards.mode; Cards.mode = 'full';
        const a = document.createElement('div');
        Cards.renderAnswer(a, 'Q108', '기술', '내기술');
        const techFirst = firstOf(a) === tech.opener;
        const btn = [...a.querySelectorAll('[data-act="pick"]')].find(b => b.textContent.includes('인터넷 · 어제'));
        if (btn) btn.click();
        const switched = firstOf(a) === net.opener && a.querySelector('.uses-sel') && /어제/.test(a.querySelector('.uses-sel').textContent);
        const b2 = document.createElement('div');
        Cards.renderAnswer(b2, 'Q156', '교통');
        const trFirst = firstOf(b2) === Data.el(Data.topic('교통'), '문제').opener;
        Cards.mode = keep; UI.teardown();
        const hashOk = Cards.answerHash('Q108', '기술', '내기술') === '#/drill/cards/answer/Q108/' + encodeURIComponent('기술') + '/' + encodeURIComponent('내기술');
        // 답변 파일: 주제 이름으로 찾기 + 쓰는 질문 목록
        const lib = document.createElement('div');
        const keepS = Lib.search; Lib.search = '기술';
        Lib.fileId = Data.activeFileId; Lib.renderFiles(lib);
        const libIds = [...lib.querySelectorAll('#libList [data-u]')].map(b => (Data.activeFile().scripts.find(s => s.uuid === b.dataset.u) || {}).id);
        Lib.search = keepS;
        const libOk = ['Q074', 'Q108', 'Q109', 'Q114', 'Q115', 'Q173'].every(q => libIds.includes(q));
        // 콤보 궁전 '답변 연습': 그 주제·질문을 주소에 넣음
        const cpTopic = Data.topics('공통형').map(t => t.name).find(n => ComboPalace.find(n));
        const cp = document.createElement('div');
        if (cpTopic) ComboPalace.render(cp, cpTopic, 1);
        const cpBtns = [...cp.querySelectorAll('[data-act="answer"]')];
        const cpOk = !!cpTopic && cpBtns.length > 0 && cpBtns.every(b => b.dataset.t === cpTopic && b.dataset.n);
        UI.teardown();
        const usesN = (Lib.usesHtml(Data.byKey.get('Q156')).match(/data-act="goUse"/g) || []).length;
        // 드릴·궁전 게임: 그 질문의 첫 문장
        const it = Drill.itemFromEl(Data.topic('기술'), '최신기술');
        const drillOk = it.script && it.script.answer.startsWith(Data.el(Data.topic('기술'), '최신기술').opener);
        return [techFirst && switched && trFirst && hashOk && libOk && usesN === 4 && drillOk && cpOk,
            `기술 화면 ${techFirst}, 질문 바꾸기 ${!!switched}, 교통 화면 ${trFirst}, 주소 ${hashOk}, 답변 파일 검색 ${libOk} (${libIds.join(' ')}), 쓰는 질문 ${usesN}, 드릴 ${drillOk}, 콤보 궁전 ${cpOk} (${cpTopic} ${cpBtns.length}개)`];
    });
    await tryCheck('블록 카드: 만능 스크립트가 쓰이는 질문 표시 (목록 · 답변 화면, 재활용 Q072 → 3개)', () => {
        const el = document.createElement('div');
        Cards.lastTopic = '재활용';
        Cards.render(el, []);
        const row = el.querySelector('[data-q="Q072"]');
        const listOk = !!row && /만능 3/.test(row.textContent) && /수거변화\(14·15\)/.test(row.textContent)
            && !el.querySelector('#ansList .truncate')   // 긴 제목·질문 줄이 폰에서 잘리지 않게 (말줄임 대신 줄바꿈)
            && /^v\d\d\.\d\d \d\d:\d\d$/.test(document.getElementById('buildStamp').textContent);   // 상단 빌드 시각
        const el2 = document.createElement('div');
        Cards.renderAnswer(el2, 'Q072');
        const box = el2.querySelector('.uses-box');
        const qs = box ? [...box.querySelectorAll('p.text-sm')].map(p => p.textContent) : [];
        const ansOk = !!box && /질문 3개/.test(box.textContent) && new Set(qs).size === 3 && (box.textContent.match(/14·15번/g) || []).length === 2;
        UI.teardown();
        return [listOk && ansOk, `목록 ${listOk} (${row ? row.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : '없음'}), 답변 화면 ${ansOk} (질문 ${qs.length}개)`];
    });
    await tryCheck('요소 편집기 장면 칸: 역할마다 이름·내용이 맞고, 그대로 저장해도 장면 유지 (산업/진로노력 = 2번째 + 14번)', () => {
        const before = Data.combosText();
        const t = Data.topic('산업'), name = '진로노력';
        const want = Object.fromEntries(Data.forks(t).filter(f => f.name === name).map(f => [f.role, f.scene]));
        ElementEditor.open(t, name);
        const m = document.querySelector('#modalRoot .modal');
        const box = role => m.querySelector('#xSc_' + role);
        const label = role => box(role) ? box(role).closest('.field').querySelector('label').textContent : '';
        const shown = box('2') && box('p') && !box('1') && /2번째/.test(label('2')) && /14번/.test(label('p'))
            && box('2').value === want['2'] && box('p').value === want['p'];
        m.querySelector('[data-x="1"]').click();
        const after = Object.fromEntries(Data.forks(Data.topic('산업')).filter(f => f.name === name).map(f => [f.role, f.scene]));
        const kept = after['2'] === want['2'] && after['p'] === want['p'];
        Data.replaceCombosText(before);
        document.querySelectorAll('#modalRoot .modal-bg').forEach(x => x.remove());
        return [shown && kept && Data.combosText() === before, `칸 ${shown ? '정상' : '이상'} (${label('2')} | ${label('p')}), 저장 후 유지 ${kept}`];
    });
    await tryCheck('궁전 게임: 모든 주제 그림·위치, 걷기, 맞히기 흐름', async () => {
        const errs = [];
        for (const t of Data.topics()) {
            history.replaceState(null, '', '#/palace/game/' + encodeURIComponent(t.name)); await UI.render();
            const n = UI.el.querySelectorAll('.pg-locus').length;
            if (n !== t.chain.length) errs.push(`${t.name} 위치 ${n}/${t.chain.length}`);
        }
        history.replaceState(null, '', '#/palace/game/' + encodeURIComponent('집')); await UI.render();
        const st = PalaceGame._state, keep = { mode: st.mode, visited: [...st.visited] };
        UI.el.querySelector('[data-mode="walk"]').click(); st.visited.clear();
        UI.el.querySelector('[data-act="walkNext"], .pg-locus[data-no="1"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        if (!UI.el.querySelector('.pg-link') || !/스위치/.test(UI.el.querySelector('.pg-link').textContent)) errs.push('걷기: 1번 연결 카드 없음');
        UI.el.querySelector('[data-mode="quiz"]').click();
        const z = st.quiz, first = Data.el(Data.topic('집'), z.combo[0]).locusNo;
        UI.el.querySelector(`.pg-locus[data-no="${first}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        if (!['predict', 'done'].includes(st.quiz.phase)) errs.push('맞히기: 정답을 눌러도 다음 단계로 안 감 ' + st.quiz.phase);
        if (!UI.el.querySelector('.pg-sym')) errs.push('맞히기: 기호 말풍선 없음');
        const kw = UI.el.querySelector('.pg-panel .kw-chip[data-say]');
        if (kw && !UI.sayMap.get(kw.dataset.say)) errs.push('키워드 칩에 문장 재생 연결 안 됨');
        st.mode = keep.mode; st.visited = new Set(keep.visited); U.lsSet('opicTrainer.palaceGame.t.집.visited', keep.visited); U.lsSet('opicTrainer.palaceGame.mode', keep.mode);
        UI.teardown();
        return [!errs.length, errs.join(' || ')];
    });

    // ---------------- 돌발 답변 복습 (86_review.js) ----------------
    // 진도 카드(ans/*)와 그날의 진행을 잠시 비우고 점검한 뒤 원래대로 돌려 놓습니다
    const rvBackup = () => ({ cards: [...SRS.cards.entries()].filter(([k]) => k.startsWith('ans/')), day: localStorage.getItem(AnsReview.DAY_KEY) });
    const rvClear = () => { [...SRS.cards.keys()].filter(k => k.startsWith('ans/')).forEach(k => SRS.cards.delete(k)); localStorage.removeItem(AnsReview.DAY_KEY); };
    const rvRestore = async b => {
        for (const k of [...SRS.cards.keys()].filter(k => k.startsWith('ans/'))) { SRS.cards.delete(k); await DB.del('cards', k); }
        for (const [k, c] of b.cards) { SRS.cards.set(k, c); await DB.put('cards', c); }
        if (b.day === null) localStorage.removeItem(AnsReview.DAY_KEY); else localStorage.setItem(AnsReview.DAY_KEY, b.day);
    };
    const rvSet = (a, c) => SRS.cards.set(AnsReview.key(a), Object.assign({ key: AnsReview.key(a), level: 1, streak: 0, history: [] }, c));

    await tryCheck('돌발 복습 데이터: 주제 20 · 질문 163 · 답변 71, 질문마다 영어 질문·첫 문장 · 기술은 다른 주제 답변', () => {
        const qs = AnsReview.questions(), ans = AnsReview.answers(), ts = Data.topics('공통형');
        const noQ = qs.filter(q => !q.q).map(q => q.key), noFirst = qs.filter(q => !q.first).map(q => q.key);
        const tech = Data.topic('기술'), techOwn = AnsReview.ansIn(tech).filter(a => AnsReview.homeT(a) === tech).length;
        const swapped = qs.filter(q => !q.own).length;
        return [ts.length === 20 && qs.length === 163 && ans.length === 71 && !noQ.length && !noFirst.length && AnsReview.ansIn(tech).length === 6 && techOwn === 0 && swapped === 64,
            `주제 ${ts.length}, 질문 ${qs.length}, 답변 ${ans.length}, 영어 질문 없음 ${noQ.slice(0, 3)}, 첫 문장 없음 ${noFirst.slice(0, 3)}, 기술 답변 ${AnsReview.ansIn(tech).length}(자기 것 ${techOwn}), 첫 문장 바꾸는 질문 ${swapped}`];
    });

    await tryCheck('돌발 복습 계산: 기억남 → 내일 · 늦게 맞히면 한 단계 더 · 하루 상한 15 · 밀리면 새 답변 쉼 · 여유 있는 날 주제 섞기', async () => {
        const b = rvBackup(), errs = [];
        try {
            rvClear();
            const c1 = await AnsReview.grade('Q074', 'good');
            if (c1.level !== 1 || c1.due !== U.today(1)) errs.push(`새 답변 기억남 ${c1.level}/${c1.due}`);
            rvSet('Q074', { level: 2, due: U.today(-3), last: U.today(-7) });
            const c2 = await AnsReview.grade('Q074', 'good');
            if (c2.level !== 5 || c2.due !== U.today(14)) errs.push(`7일 만에 맞힘 → 레벨 ${c2.level}, ${c2.due} (5, 14일 뒤 기대)`);
            const c3 = await AnsReview.grade('Q074', 'again');
            if (c3.level !== 0 || c3.due !== U.today()) errs.push('모름 → 오늘');
            rvClear();
            const first = AnsReview.nextNew(4), t0 = AnsReview.homeT(first[0]), t1 = AnsReview.homeT(first[1]);
            if (first.length !== 4 || t0 === t1 || AnsReview.homeT(first[2]) !== t0) errs.push(`여유 있는 날 새 답변 ${first.join(',')} (${t0 && t0.name}/${t1 && t1.name})`);
            if (AnsReview.nextNew().length !== REVIEW.newPerDay) errs.push('평소 새 답변 수');
            AnsReview.answers().slice(0, 20).forEach((a, i) => rvSet(a, { level: 1 + (i % 3), due: U.today(-1 - (i % 4)), last: U.today(-5) }));
            const due = AnsReview.dueToday(), bl = AnsReview.backlog();
            if (due.length !== 15 || bl !== 5 || AnsReview.newCount() !== 0) errs.push(`상한: 오늘 ${due.length}, 내일로 ${bl}, 새 답변 ${AnsReview.newCount()}`);
            const lv = due.map(a => AnsReview.card(a).level);
            if (lv.some((x, i) => i && x < lv[i - 1])) errs.push('급한 순서(레벨 낮은 것 먼저)가 아님');
            const d = AnsReview.day(); due.slice(0, 15).forEach(a => { d.done[a] = 'good'; }); AnsReview.saveDay(d);
            if (AnsReview.dueToday().length !== 0 || AnsReview.backlog() !== 5) errs.push(`상한 채운 뒤 오늘 ${AnsReview.dueToday().length}, 내일로 ${AnsReview.backlog()}`);
            d.extra = 10; AnsReview.saveDay(d);
            if (AnsReview.dueToday().length !== 5) errs.push(`10개 더 → ${AnsReview.dueToday().length}`);
            const pr = AnsReview.projection(4);
            if (pr.length !== 7 || pr[0][1] !== 4 || pr[2][1] !== 4 || pr[6][1] !== 4) errs.push('7일 예측: 새 답변이 1·3·7일 뒤에 들어가지 않음 ' + JSON.stringify(pr));
        } finally { await rvRestore(b); }
        return [!errs.length, errs.join(' || ')];
    });

    await tryCheck('돌발 복습 화면: 첫 화면 · 15초 점검(답 보기 → 기억남) · Q109 외우기 끝까지 → 같은 날 재점검 · 주제 진도 · 오늘 카드', async () => {
        const b = rvBackup(), errs = [];
        const go = async h => { history.replaceState(null, '', h); await UI.render(); await wait(30); return UI.el; };
        try {
            rvClear();
            rvSet('Q074', { level: 2, due: U.today(), last: U.today(-2) });
            let v = await go('#/review');
            if (!/15초 점검 \(1\)/.test(v.textContent)) errs.push('첫 화면에 오늘 복습 1개가 안 보임');
            v = await go('#/review/check/due');
            await click(v, 'show');
            const q = AnsReview.qOf('Q074').find(x => v.textContent.includes(x.q.slice(0, 40)));
            if (!q || !v.querySelector('.reveal') || !v.querySelector('.reveal').textContent.includes(q.first)) errs.push('답 보기에 그 질문의 첫 문장이 없음');
            if (v.querySelectorAll('.reveal .chip-blue, .reveal .chip-amber').length < 5) errs.push('본문 뼈대 키워드가 부족');
            await click(v, 'g', '[data-g="good"]'); await waitFor(() => /점검 끝/.test(UI.el.textContent), 400);
            if (AnsReview.card('Q074').due !== U.today(4) || AnsReview.day().done.Q074 !== 'good') errs.push(`기억남 뒤 ${AnsReview.card('Q074').due}`);
            if (!/점검 끝/.test(v.textContent)) errs.push('점검 끝 화면 없음');
            v = await go('#/review/learn/Q109');
            let n = 0, swapSeen = false;
            while (n++ < 300) {
                if (v.querySelector('[data-act="home"]')) break;
                if (/첫 문장 바꾸기 \d/.test(v.textContent)) swapSeen = true;
                const act = ['fluent', 'ok', 'chainok', 'final', 'qok', 'play'].find(a => { const x = v.querySelector(`[data-act="${a}"]`); return x && !x.disabled; });
                if (!act) { errs.push('외우기 흐름이 멈춤: ' + v.textContent.replace(/\s+/g, ' ').slice(0, 150)); break; }
                if (act === 'final') await click(v, 'stuck', '[data-n="2"]');
                await click(v, act); if (act === 'play') TTS.stop(false);
            }
            if (n > 300) errs.push('외우기 흐름이 끝나지 않음');
            await waitFor(() => AnsReview.card('Q109') && UI.el.querySelector('[data-act="home"]'), 400);
            const c = AnsReview.card('Q109');
            if (!c || c.level !== 1 || c.due !== U.today(1) || !(c.stuck || []).includes(2)) errs.push('Q109 저장: ' + JSON.stringify(c && { l: c.level, d: c.due, s: c.stuck }));
            if (!swapSeen) errs.push('만능 답변인데 첫 문장 바꾸기 단계가 없음');
            if (!AnsReview.day().learned.some(x => x.a === 'Q109' && x.step === 0)) errs.push('같은 날 재점검 목록에 안 들어감');
            v = await go('#/review/check/same');
            if (!v.querySelector('[data-act="show"]')) throw new Error('같은 날 재점검 문제가 없음 · 앞의 문제: ' + errs.join(' | ') + ' · 그날 진행: ' + JSON.stringify(AnsReview.day()));
            await click(v, 'show'); await click(v, 'g', '[data-g="good"]'); await waitFor(() => /점검 끝/.test(UI.el.textContent), 400);
            if ((AnsReview.day().learned.find(x => x.a === 'Q109') || {}).step !== 1 || AnsReview.card('Q109').due !== U.today(1)) errs.push('같은 날 재점검 뒤 단계·날짜');
            v = await go('#/review/topics/' + encodeURIComponent('기술'));
            const t = Data.topic('기술');
            if (!v.querySelector('#rvDetail') || v.querySelectorAll('.rv-trow').length !== 20 || !v.querySelector('#rvDetail').textContent.includes('질문 ' + t.chain.length + '개')) errs.push('주제 진도 화면');
            const d = AnsReview.day(); d.free = true; AnsReview.saveDay(d);
            v = await go('#/review');
            if (v.querySelectorAll('.rv-proj > div').length !== 7 || v.querySelectorAll('.rv-blk').length !== 7) errs.push('여유 있는 날 예측·블록');
            v = await go('#/today');
            await waitFor(() => /돌발 답변 복습/.test(UI.el.textContent));
            if (!/돌발 답변 복습/.test(UI.el.textContent)) errs.push('오늘 화면에 돌발 복습 카드 없음');
            for (const r of ['#/review/learn', '#/review/check/combo', '#/review/check/quick', '#/drill']) { v = await go(r); if (/화면을 그리지 못했습니다/.test(v.textContent)) errs.push(r + ' 오류'); }
        } finally { UI.teardown(); await rvRestore(b); }
        return [!errs.length, errs.join(' || ')];
    });
};
