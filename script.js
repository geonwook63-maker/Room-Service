/* ===== Room Service : 기본 구조 프로토타입 =====
   장소: 사무실 / 프런트 / EV 홀 / 복도(층별)
   오더 데이터만 추가하면 새 오더를 만들 수 있다. */

const $ = s => document.querySelector(s);
const TIMES = ['21:00', '22:40', '00:20', '02:10', '04:00'];
const PHRASES = ['실례합니다', '조용히 해주세요', '죄송합니다'];
const BG_SIGNS = [
  ['노크 2번'], ['벨 1번'],
  ['노크하지 말 것', '대답이 있어도 들어가지 말 것'],
  ['벨 3번', '노크 1번'], ['이름을 부르지 말 것']
];

/* ---------- 오더 데이터 ----------
   doors[방번호] = { sign: 문에 붙은 글, seq: 정답 행동 순서, deadAny: 아무 행동 시 사망,
                     listen: 소리 듣기 텍스트, death: 사망 문구 }
   frontDeath: floor 층에 갔다가 until 층에 가지 않고 프런트로 가면 사망 */
const ORDERS = [
  {
    room: 105, text: '수건 추가 부탁드려요',
    staff: ['"105호요? 평범한 손님이에요. 수건만 가져다 드리면 돼요."'],
    doors: {
      105: { sign: ['노크 3번', '벨 2번'], seq: [['knock'], ['knock'], ['knock'], ['bell'], ['bell']] }
    },
    success: '손님에게 수건을 전달했다.'
  },
  {
    room: 205, text: '윗층이 시끄러워요',
    staff: [
      '"205호 윗층이요? 글쎄요…"\n직원이 더 이야기하고 싶은 눈치이다.',
      '"205호는 부른 적이 없대요. 거기서 뭐라고 하든 상대하지 마세요. 윗층엔 오늘 손님이 한 분 계시고요."'
    ],
    light: { floor: 2, x: 700, text: '조명이 깜빡인다. 깜빡일 때마다 벽에 무언가 적혀 있다.\n3층.' },
    guard: { floor: 3, text: '"소리가 나는지 먼저 들어보게. 방에 들어갈 생각은 말고."' },
    frontDeath: { floor: 2, until: 3, text: '"돌아가라고 했잖아."\n사무실 문이 열리지 않는다. 등 뒤에서 무언가 다가온다.' },
    doors: {
      205: {
        sign: ['돌아가 돌아가 돌아가 돌아가 돌아가!!!!!!'], deadAny: true,
        death: '문이 열렸다. 문틈 너머에서 손님이 이쪽을 보고 있다.'
      },
      305: {
        sign: ['노크 금지', '벨 1번', '"조용히 해주세요"라고 말할 것'],
        seq: [['bell'], ['talk', '조용히 해주세요']],
        listen: '천장 쪽에서 쿵쿵 발소리가 들린다.'
      }
    },
    success: '3층 손님에게 양해를 구했다. 위층의 소음이 멈췄다.'
  }
];

/* ---------- 상태 ---------- */
const state = {
  started: false, lock: true, scene: 'office', floor: null, x: 100, W: 500,
  oi: 0, seen: false, talk: 0, visited: [], steps: {}, deaths: {}, objs: []
};
const cur = () => ORDERS[state.oi];
const keys = {};

/* ---------- UI 헬퍼 ---------- */
function say(t) { $('#msg').textContent = t; }
function pm(t) { const e = $('#pmsg'); if (e) e.textContent = t; }
function panel(html, btns) {
  const p = $('#panel');
  p.classList.remove('hidden');
  p.innerHTML = `<div class="box">${html}<div id="pmsg"></div><div class="btns"></div></div>`;
  btns.forEach(([t, f]) => {
    const b = document.createElement('button');
    b.textContent = t; b.onclick = f;
    p.querySelector('.btns').appendChild(b);
  });
  state.lock = true;
}
function closePanel() { $('#panel').classList.add('hidden'); state.lock = false; }

/* ---------- 장면 구성 ---------- */
function el(cls, x, w, html) {
  const d = document.createElement('div');
  d.className = cls;
  d.style.left = (x - (w || 0) / 2) + 'px';
  if (html) d.innerHTML = html;
  return d;
}
function build() {
  const world = $('#world'); world.innerHTML = '';
  state.objs = [];
  const o = cur();
  const add = (cls, x, w, html, label, use) => {
    world.appendChild(el(cls, x, w, html));
    if (use) state.objs.push({ x, label, use });
  };
  world.insertAdjacentHTML('beforeend', '<div class="wall"></div><div class="ground"></div>');

  if (state.scene === 'office') {
    state.W = 500;
    $('#loc').textContent = '사무실';
    add('obj pc', 150, 60, 'PC', 'PC 게시판 확인', openPC);
    add('obj ev', 440, 80, '<span>출입문</span>', '프런트로 나가기', () => { load('front', 300); say('프런트다.'); });
  } else if (state.scene === 'front') {
    state.W = 1000;
    $('#loc').textContent = '프런트';
    add('obj ev', 60, 80, '<span>EV홀 ◀</span>', 'EV 홀로 (좌측)', () => enterEV(90));
    add('obj ev', 300, 80, '<span>사무실</span>', '사무실로 들어가기', () => { load('office', 400); say('사무실이다.'); });
    add('obj desk', 640, 120, '');
    add('obj staff', 640, 28, '', '프런트 직원과 대화', talk);
    add('obj ev', 940, 80, '<span>▶ EV홀</span>', 'EV 홀로 (우측)', () => enterEV(610));
  } else if (state.scene === 'evhall') {
    state.W = 700;
    $('#loc').textContent = 'EV 홀';
    add('obj ev', 50, 80, '<span>프런트</span>', '프런트로 (좌측)', () => toFront(100));
    add('obj ev', 350, 80, '<span>EV</span>', '엘리베이터 (층 선택)', ev);
    add('obj ev', 650, 80, '<span>프런트</span>', '프런트로 (우측)', () => toFront(900));
  } else {
    state.W = 1560;
    const f = state.floor;
    $('#loc').textContent = f + 'F 복도';
    world.appendChild(el('decor', 780, 0, f + 'F'));
    for (let n = 1; n <= 10; n++) {
      const x = n <= 5 ? 100 + (n - 1) * 130 : 940 + (n - 6) * 130;
      const room = f * 100 + n;
      const hot = o.doors[room] ? '' : '';
      add('obj door' + hot, x, 72, `<div class="num">${room}</div>`, room + '호 문 앞', () => door(room));
    }
    add('obj ev', 780, 80, '<span>EV</span>', 'EV 홀로 돌아가기', () => enterEV(350));
    if (o.light && o.light.floor === f) {
      add('obj light flick', o.light.x, 50, '', '깜빡이는 조명 조사', () => say(o.light.text));
    } else {
      add('obj light', 300, 50, '', '조명 조사', () => say('형광등이 윙 소리를 낸다. 평범한 조명이다.'));
    }
    add('obj ext', 1200, 22, '', '소화기 조사', () => say('평범한 소화기다.'));
    if (o.guard && o.guard.floor === f) {
      add('obj guard', 860, 28, '', '보안 직원과 대화', () => panel(`<p>${o.guard.text}</p>`, [['닫기', closePanel]]));
    }
  }
  const p = el('player', 0, 28, ''); p.id = 'player'; world.appendChild(p);
  updateHud();
}
function updateHud() {
  $('#clock').textContent = TIMES[state.oi] || '06:00';
  $('#order').textContent = state.seen ? `오더: ${cur().room}호 · ${cur().text}` : '';
}
function load(scene, x) { state.scene = scene; state.x = x; build(); }

/* ---------- 상호작용 ---------- */
function nearest() {
  let best = null, d = 48;
  state.objs.forEach(o => { const k = Math.abs(o.x - state.x); if (k < d) { d = k; best = o; } });
  return best;
}
function interact() { const n = nearest(); if (n) n.use(); }

function openPC() {
  const o = cur();
  state.seen = true; updateHud();
  panel(`<pre>---------------------\n객실 no. ${o.room}\n내용: ${o.text}\n---------------------</pre>`, [['닫기', closePanel]]);
}
function talk() {
  const o = cur();
  let i = state.talk;
  if ((state.deaths[state.oi] || 0) >= 3 && i === 0) i = o.staff.length - 1; // 구제 장치
  const line = o.staff[Math.min(i, o.staff.length - 1)];
  state.talk++;
  panel(`<p>${line}</p>`, [['닫기', closePanel]]);
}
function enterEV(x) { state.floor = null; load('evhall', x); say('EV 홀이다.'); }
function ev() {
  if (!state.seen) { say('먼저 사무실 PC에서 오더를 확인하자.'); return; }
  panel('<p>엘리베이터. 이동할 층을 선택한다.</p>', [
    ...[1, 2, 3].map(f => [f + '층', () => goFloor(f)]),
    ['닫기', closePanel]
  ]);
}
function goFloor(f) {
  if (!state.visited.includes(f)) state.visited.push(f);
  closePanel(); state.floor = f; load('hall', 780);
  say(f + '층에 도착했다.');
}
function toFront(x) {
  const fd = cur().frontDeath;
  if (fd && state.visited.includes(fd.floor) && !state.visited.includes(fd.until)) { die(fd.text); return; }
  load('front', x); say('프런트에 도착했다.');
}

/* ---------- 문 앞 절차 ---------- */
function door(room, mode) {
  const d = cur().doors[room];
  const sign = d ? d.sign : BG_SIGNS[room % BG_SIGNS.length];
  const html = `<h3>${room}호</h3><div class="sign">${sign.join('\n')}</div>`;
  const base = [
    ['노크', () => act(room, 'knock')], ['벨', () => act(room, 'bell')],
    ['말하기', () => door(room, 'talk')], ['소리 듣기', () => act(room, 'listen')],
    ['떠나기', () => { state.steps = {}; closePanel(); }]
  ];
  const talkMenu = PHRASES.map(p => ['"' + p + '"', () => act(room, 'talk', p)]).concat([['뒤로', () => door(room)]]);
  panel(html, mode === 'talk' ? talkMenu : base);
}
function act(room, a, v) {
  const o = cur(), d = o.doors[room];
  if (a === 'talk') door(room);
  if (a === 'listen') { pm(d && d.listen ? d.listen : '조용하다.'); return; }
  if (!d) { pm(a === 'talk' ? '대답이 없다.' : '반응이 없다.'); return; }
  if (d.deadAny) { die(d.death); return; }
  const st = state.steps[room] || 0, e = d.seq[st];
  if (!e || e[0] !== a || (e[1] && e[1] !== v)) { die(d.death || '절차를 어겼다. 문이 천천히 열린다…'); return; }
  state.steps[room] = st + 1;
  if (state.steps[room] >= d.seq.length) { win(o.success); return; }
  pm('안쪽에서 희미한 기척이 느껴진다.');
}

/* ---------- 성공 / 실패 ---------- */
function die(text) {
  state.deaths[state.oi] = (state.deaths[state.oi] || 0) + 1;
  const g = $('#game'); g.classList.add('flash'); setTimeout(() => g.classList.remove('flash'), 600);
  panel(`<h2 class="dead">DEAD END</h2><p>${text}</p><p class="dim">[데드 엔딩 일러스트 자리]</p>`,
    [['사무실에서 다시 시작', () => { resetOrder(); closePanel(); say('사무실이다. 오더를 다시 확인하자.'); }]]);
}
function resetOrder() {
  state.seen = false; state.talk = 0; state.visited = []; state.steps = {}; state.floor = null;
  load('office', 100);
}
function win(text) {
  panel(`<p class="ok">${text}</p>`, [['사무실로 복귀', () => {
    state.oi++;
    if (state.oi >= ORDERS.length) return end();
    resetOrder(); closePanel(); say('다음 오더를 기다린다.');
  }]]);
}
function end() {
  state.oi = ORDERS.length - 1; updateHud(); $('#clock').textContent = '06:00';
  panel('<h2>06:00</h2><p>첫날 근무가 끝났다.</p><p class="dim">프로토타입은 여기까지입니다. ORDERS 배열에 오더를 추가해 확장하세요.</p>',
    [['처음부터', () => location.reload()]]);
}

/* ---------- 입력 / 루프 ---------- */
addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Space' && !state.lock && state.started && !e.repeat) interact();
});
addEventListener('keyup', e => { keys[e.code] = false; });
document.querySelectorAll('#touch button').forEach(b => {
  const k = b.dataset.k;
  const down = ev_ => { ev_.preventDefault(); keys[k] = true; if (k === 'Space' && !state.lock && state.started) interact(); };
  const up = ev_ => { ev_.preventDefault(); keys[k] = false; };
  b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up);
});

function tick() {
  if (state.started && !state.lock) {
    const d = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    state.x = Math.max(30, Math.min(state.W - 30, state.x + d * 3.4));
  }
  const view = $('#view'), sc = view.clientHeight / 340, vw = view.clientWidth / sc;
  const cam = Math.max(0, Math.min(state.W - vw, state.x - vw / 2));
  const w = $('#world');
  w.style.width = state.W + 'px';
  w.style.transform = `scale(${sc}) translateX(${-cam}px)`;
  const p = $('#player'); if (p) p.style.left = (state.x - 14) + 'px';
  const n = state.started && !state.lock ? nearest() : null, pr = $('#prompt');
  if (n) { pr.style.display = 'block'; pr.textContent = '[Space] ' + n.label; pr.style.left = ((state.x - cam) * sc) + 'px'; pr.style.top = (70 * sc) + 'px'; }
  else pr.style.display = 'none';
  requestAnimationFrame(tick);
}

/* ---------- 시작 ---------- */
build();
panel('<h2>Room Service</h2><p>야간 당직. 21:00 – 06:00.\n오더를 확인하고, 문 앞의 절차를 지켜라.</p><p class="dim">절차를 어기면 돌아오지 못한다.</p>',
  [['근무 시작', () => { state.started = true; closePanel(); say('당직이 시작됐다. PC에서 오더를 확인하자.'); }]]);
tick();
