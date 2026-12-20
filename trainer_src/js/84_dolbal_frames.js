// =========================================================================
//  돌발 뼈대 문장 (86_review.js 의 "뼈대 문장"): 유형별로 여는·잇는·닫는 문장 틀
//  [ ] 안은 주제에 따라 바꿔 넣는 자리입니다. id 를 바꾸면 그 문장의 복습 기록이 처음부터 시작됩니다
// =========================================================================
const DOLBAL_FRAMES = [
    { type: "묘사", items: [
        {"id": "묘사/여는1", "label": "여는 1", "en": "When it comes to [banks], [they're everywhere in Korea].", "ko": "[은행]으로 말하자면, [한국 어디에나 있다].", "ex": "When it comes to hotels, Korea has all kinds."},
        {"id": "묘사/여는2", "label": "여는 2", "en": "Let me start with the big picture.", "ko": "큰 그림부터 말할게요.", "ex": ""},
        {"id": "묘사/잇는1", "label": "잇는 1", "en": "What stands out the most is [X].", "ko": "가장 눈에 띄는 건 [X]다.", "ex": ""},
        {"id": "묘사/잇는2", "label": "잇는 2", "en": "On top of that, [Y].", "ko": "게다가 [Y]다.", "ex": ""},
        {"id": "묘사/닫는1", "label": "닫는 1", "en": "So that's pretty much what [banks] look like in Korea.", "ko": "한국의 [은행]은 대체로 이런 모습이다.", "ex": ""},
        {"id": "묘사/닫는2", "label": "닫는 2", "en": "Overall, I'd say [one-line judgment].", "ko": "전체적으로 보면 [한 줄 평가]라고 하겠다.", "ex": ""},
    ] },
    { type: "루틴", items: [
        {"id": "루틴/여는1", "label": "여는 1", "en": "On a typical day, I [take the subway].", "ko": "평소에는 [지하철을 탄다].", "ex": "On a typical day, I take the subway, especially to get to work."},
        {"id": "루틴/여는2", "label": "여는 2", "en": "I'm a creature of habit when it comes to [X].", "ko": "[X]에 관해서는 늘 하던 대로 하는 편이다.", "ex": ""},
        {"id": "루틴/잇는1", "label": "잇는 1", "en": "It usually starts with [X].", "ko": "보통 [X]로 시작한다.", "ex": ""},
        {"id": "루틴/잇는2", "label": "잇는 2", "en": "Depending on [where I'm headed], I also [Y].", "ko": "[어디 가느냐]에 따라 [Y]도 한다.", "ex": ""},
        {"id": "루틴/닫는1", "label": "닫는 1", "en": "Of course, things don't always go that smoothly.", "ko": "물론 늘 순조롭지만은 않다. (짧은 일화로 넘어갈 때)", "ex": ""},
        {"id": "루틴/닫는2", "label": "닫는 2", "en": "That's basically my routine, and it works for me.", "ko": "이게 대충 내 루틴이고, 나한테 잘 맞는다.", "ex": ""},
    ] },
    { type: "비교", items: [
        {"id": "비교/여는1", "label": "여는 1", "en": "[Banks] have changed a lot since I was a kid.", "ko": "[은행]은 내가 어릴 때보다 많이 변했다.", "ex": ""},
        {"id": "비교/여는2", "label": "여는 2", "en": "Compared to [ten years ago], things are totally different now.", "ko": "[10년 전]과 비교하면 지금은 완전히 다르다.", "ex": ""},
        {"id": "비교/잇는1", "label": "잇는 1", "en": "Back then, [past].", "ko": "그때는 [과거]였다.", "ex": ""},
        {"id": "비교/잇는2", "label": "잇는 2", "en": "These days, though, [present].", "ko": "그런데 요즘은 [현재]다.", "ex": ""},
        {"id": "비교/닫는1", "label": "닫는 1", "en": "It's way more [convenient], although I kind of miss [old thing].", "ko": "훨씬 [편해졌지만], [옛것]이 좀 그립긴 하다.", "ex": ""},
        {"id": "비교/닫는2", "label": "닫는 2", "en": "So the biggest change, I'd say, is [X].", "ko": "그러니까 가장 큰 변화는 [X]라고 하겠다.", "ex": ""},
    ] },
    { type: "경험", items: [
        {"id": "경험/여는1", "label": "여는 1", "en": "One [experience] I'll never forget is [event].", "ko": "절대 못 잊을 [경험]은 [사건]이다.", "ex": ""},
        {"id": "경험/여는2", "label": "여는 2", "en": "It happened [when/where], and it started out like any other day.", "ko": "[언제/어디서] 있었던 일인데, 처음엔 여느 날과 같았다.", "ex": ""},
        {"id": "경험/잇는1", "label": "잇는 1", "en": "But then, out of nowhere, [problem].", "ko": "그런데 갑자기 [문제]가 생겼다.", "ex": ""},
        {"id": "경험/잇는2", "label": "잇는 2", "en": "So I [action], and luckily, [result].", "ko": "그래서 [행동]했고, 다행히 [결과]였다.", "ex": ""},
        {"id": "경험/닫는1", "label": "닫는 1", "en": "Since then, I always [new habit].", "ko": "그 뒤로 나는 늘 [새 습관]을 한다.", "ex": ""},
        {"id": "경험/닫는2", "label": "닫는 2", "en": "Looking back, it was [stressful], but I learned [lesson].", "ko": "돌아보면 [힘들었지만] [교훈]을 배웠다.", "ex": ""},
    ] },
    { type: "공통", items: [
        {"id": "공통/공통(시간벌기)", "label": "공통(시간 벌기)", "en": "That's a good question. Let me think for a second.", "ko": "좋은 질문이네요. 잠깐 생각해 볼게요.", "ex": ""},
        {"id": "공통/공통(모르는주제)", "label": "공통(모르는 주제)", "en": "Honestly, I'm no expert on this, but here's what I know.", "ko": "솔직히 잘 아는 건 아니지만, 아는 만큼 말할게요.", "ex": ""},
        {"id": "공통/공통(예들기)", "label": "공통(예 들기)", "en": "Let me give you an example.", "ko": "예를 하나 들게요.", "ex": ""},
        {"id": "공통/공통(일화로넘기기)", "label": "공통(일화로 넘기기)", "en": "Actually, there's a story behind that.", "ko": "사실 거기엔 얽힌 이야기가 있다.", "ex": ""},
        {"id": "공통/공통(주제잇기)", "label": "공통(주제 잇기)", "en": "Speaking of [X], [Y].", "ko": "[X] 얘기가 나와서 말인데, [Y].", "ex": ""},
        {"id": "공통/공통(끝내기)", "label": "공통(끝내기)", "en": "Anyway, that's about it.", "ko": "아무튼 이 정도예요.", "ex": ""},
    ] },
];
