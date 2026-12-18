// 화면 흐름과 게임 동작
let S = State.load();
let view = { mode: 'map', place: null };
let sel = [];
let nbMsg = '';
let storyHandler = null;

const $ = s => document.querySelector(s);
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function show(id) {
  TW.cancel();
  document.querySelectorAll('.screen').forEach(el => { el.hidden = el.id !== id; });
  window.scrollTo(0, 0);
}
function persist() { State.save(S); }
function placeById(id) { return PLACES.find(p => p.id === id); }
function isOpen(p) { return p.lockedBy === null || S.clues.includes(p.lockedBy); }
function visitedCount(p) { return p.choices.filter((_, i) => S.visited[p.id + ':' + i]).length; }

/* ---------- 타이틀 ---------- */
function renderTitle() {
  show('title');
  const hasSave = !!State.load();
  $('#title').innerHTML = `
    <div class="title-wrap">
      <div class="stamp">비 오는 날의 기록</div>
      <h1>조수일지</h1>
      <p class="sub">탐정 몰래, 조수가 쓰는 일지</p>
      <div class="title-btns">
        <button class="pill primary" id="btn-new">[ 일지 펼치기 ]</button>
        ${hasSave ? '<button class="pill" id="btn-continue">[ 이어하기 ]</button>' : ''}
        ${hasSave ? '<button class="pill ghost" id="btn-reset">[ 초기화 ]</button>' : ''}
      </div>
    </div>`;
  $('#btn-new').onclick = () => {
    if (hasSave && !confirm('저장된 일지가 있습니다. 새로 시작하면 지워집니다. 계속할까요?')) return;
    S = State.fresh();
    persist();
    startPrologue();
  };
  if (hasSave) {
    $('#btn-continue').onclick = () => {
      S = State.load();
      if (S.screen === 'prologue') startPrologue();
      else if (S.screen === 'deduce') startDeduce();
      else if (S.screen === 'ending') startEnding();
      else startGame();
    };
    $('#btn-reset').onclick = () => {
      if (!confirm('저장된 일지를 모두 지웁니다. 초기화할까요?')) return;
      State.clear();
      S = null;
      renderTitle();
    };
  }
}

/* ---------- 쪽 넘김 (프롤로그, 엔딩) ---------- */
function playPages(pages, opts) {
  show('story');
  let idx = 0;
  const root = $('#story');
  root.innerHTML = `
    <div class="story-wrap">
      ${opts.stamp ? `<div class="date-stamp">${opts.stamp}</div>` : ''}
      <div class="story-text" id="story-text"></div>
      <div class="story-foot">
        <div class="tap-hint" id="tap-hint">▼ 화면을 누르세요</div>
        <button class="pill primary" id="story-end" hidden>${opts.endLabel}</button>
      </div>
    </div>`;
  const box = $('#story-text');
  const hint = $('#tap-hint');
  const endBtn = $('#story-end');
  endBtn.onclick = e => { e.stopPropagation(); opts.onEnd(); };

  async function showPage() {
    hint.hidden = true;
    endBtn.hidden = true;
    const done = await TW.play(box, pages[idx]);
    if (!done) return;
    if (idx === pages.length - 1) endBtn.hidden = false;
    else hint.hidden = false;
  }
  root.onclick = () => {
    if (TW.busy()) { TW.skip(); return; }
    if (idx < pages.length - 1) { idx++; showPage(); }
  };
  showPage();
}

function startPrologue() {
  S.screen = 'prologue';
  persist();
  playPages(PROLOGUE, { stamp: '12.17 목 / 비', endLabel: '[ 조사 시작 ]', onEnd: startGame });
}

/* ---------- 게임 화면 ---------- */
function startGame() {
  S.screen = 'game';
  persist();
  view = { mode: 'map', place: null };
  sel = [];
  nbMsg = '';
  show('game');
  $('#game').innerHTML = `
    <header class="top">
      <div class="brand">조수일지</div>
      <div class="status"><span class="dot"></span>탐정: 통화 중</div>
      <button class="pill small nb-toggle" id="nb-open">[ 수첩 펴기 ]</button>
    </header>
    <div class="layout">
      <main id="left"></main>
      <aside id="notebook"></aside>
    </div>`;
  $('#nb-open').onclick = () => $('#notebook').classList.add('open');
  renderLeft();
  renderNotebook();
}

function renderLeft() {
  TW.cancel();
  if (view.mode === 'map') renderMap();
  else renderPlace(placeById(view.place));
}

function renderMap() {
  $('#left').onclick = null;
  const room = id => {
    const p = placeById(id);
    const open = isOpen(p);
    const total = p.choices.length;
    if (!open) return `<div class="room locked" aria-label="잠긴 장소"><span class="bar">██████</span><small>잠김</small></div>`;
    const done = visitedCount(p) === total;
    return `<button class="room ${done ? 'done' : ''}" data-id="${id}"><b>${p.name}</b><small>조사 ${visitedCount(p)}/${total}</small></button>`;
  };
  $('#left').innerHTML = `
    <div class="count">단서 ${S.clues.length}/10 · 추리 카드 ${S.cards.length}/3</div>
    <div class="building">
      <div class="floor roof"><span class="fl">옥상</span><div class="rooms">${room('roof')}</div></div>
      <div class="floor"><span class="fl">3층</span><div class="rooms">${room('det')}${room('off3')}</div></div>
      <div class="floor"><span class="fl">2층</span><div class="rooms">${room('off2')}</div></div>
      <div class="floor"><span class="fl">1층</span><div class="rooms">${room('mgmt')}${room('guard')}</div></div>
    </div>
    <div class="log map-log" id="log"></div>`;
  document.querySelectorAll('.room[data-id]').forEach(b => {
    b.onclick = () => { view = { mode: 'place', place: b.dataset.id }; renderLeft(); };
  });
}

function renderPlace(p) {
  $('#left').onclick = null;
  const first = !S.entered[p.id];
  $('#left').innerHTML = `
    <div class="place-head"><span class="fl">${p.floor}</span><h2>${p.name}</h2></div>
    <div class="log" id="log"></div>
    <div class="count" id="count"></div>
    <div class="choices" id="choices"></div>
    <button class="pill back" id="back">[ 돌아가기 ]</button>`;
  $('#back').onclick = () => { view = { mode: 'map', place: null }; renderLeft(); };
  drawChoices(p);
  TW.play($('#log'), first ? p.entry : p.revisit, { instant: !first });
  S.entered[p.id] = true;
  persist();
}

function drawChoices(p) {
  $('#count').textContent = `조사 ${visitedCount(p)}/${p.choices.length} · 단서 ${S.clues.length}/10`;
  $('#choices').innerHTML = p.choices.map((c, i) => {
    const seen = S.visited[p.id + ':' + i];
    return `<button class="choice ${seen ? 'seen' : ''}" data-i="${i}">
      <span class="lbl">${c.label}</span>
      <span class="kind">${seen ? '조사함' : c.kind}</span></button>`;
  }).join('');
  document.querySelectorAll('.choice').forEach(b => { b.onclick = () => pick(p, +b.dataset.i); });
}

// 선택지를 처음 고르면 상태를 바꾸고, 보여 줄 안내 목록을 돌려준다.
function grant(p, i) {
  const c = p.choices[i];
  const key = p.id + ':' + i;
  const notices = [];
  if (!S.visited[key]) {
    S.visited[key] = true;
    if (c.clue && !S.clues.includes(c.clue)) {
      S.clues.push(c.clue);
      notices.push({ cls: 'clue-note', t: `▸ 수첩에 적었습니다 · 단서 ${NUM[c.clue]} ${CLUES[c.clue].name}` });
      if (CLUE_UNLOCK[c.clue]) notices.push({ cls: 'unlock-note', t: CLUE_UNLOCK[c.clue] });
    }
    if (c.unlockPhone && !S.phone) {
      S.phone = true;
      notices.push({ cls: 'unlock-note', t: UNLOCK_TEXT.phone });
    }
    persist();
    renderNotebook();
  } else if (c.clue) {
    notices.push({ cls: 'clue-note dim', t: `▸ 이미 수첩에 적은 단서입니다 · ${NUM[c.clue]} ${CLUES[c.clue].name}` });
  }
  return notices;
}

function appendNotices(box, notices) {
  for (const n of notices) {
    const el = document.createElement('p');
    el.className = 'notice ' + n.cls;
    if (n.cls === 'unlock-note') {
      const tag = document.createElement('i');
      tag.textContent = '열림';
      el.appendChild(tag);
      el.appendChild(document.createTextNode(n.t));
    } else {
      el.textContent = n.t;
    }
    box.appendChild(el);
  }
}

const hasSpeaker = lines => lines.some(l => TW.parse(l).who);

async function pick(p, i) {
  const c = p.choices[i];
  const seen = !!S.visited[p.id + ':' + i];
  if (hasSpeaker(c.lines)) { playDialogue(p, i, seen); return; }
  const notices = grant(p, i);
  drawChoices(p);
  const log = $('#log');
  const done = await TW.play(log, c.lines, { instant: seen });
  if (done) appendNotices(log, notices);
}

// 대화 장면: 한 줄씩, 화면을 누를 때마다 다음 대사가 나온다.
function playDialogue(p, i, seen) {
  const c = p.choices[i];
  TW.cancel();
  $('#left').innerHTML = `
    <div class="dlg-top"><button class="link" id="d-back">‹ 선택지로</button><span class="fl">${p.floor} ${p.name}</span></div>
    <div class="dlg" id="dlg"></div>
    <div class="tap-hint" id="d-hint" hidden>화면을 누르면 다음 대사가 나옵니다</div>
    <button class="pill wide-back" id="d-back2">선택지로 돌아가기</button>`;
  const box = $('#dlg');
  const hint = $('#d-hint');
  let n = 0;
  let notices = null;
  const finish = () => { if (!notices) notices = grant(p, i); return notices; };
  const leave = () => { finish(); TW.cancel(); renderPlace(p); };
  $('#d-back').onclick = leave;
  $('#d-back2').onclick = leave;

  async function next() {
    box.querySelectorAll('.cursor').forEach(x => x.remove());
    const { who, body } = TW.parse(c.lines[n]);
    n++;
    const row = document.createElement('div');
    row.className = 'dline ' + (who === '조수' ? 'me' : who ? 'other' : 'narr');
    row.innerHTML = (who ? `<div class="spk">${who}</div>` : '') + '<div class="txt"></div>';
    box.appendChild(row);
    hint.hidden = true;
    const ok = await TW.typeOne(row.querySelector('.txt'), body, { instant: seen });
    if (!ok) return;
    if (n < c.lines.length) {
      if (seen) next();
      else hint.hidden = false;
    } else {
      appendNotices(box, finish());
    }
  }
  $('#left').onclick = e => {
    if (e.target.closest('button')) return;
    if (TW.busy()) { TW.skip(); return; }
    if (!hint.hidden) next();
  };
  next();
}

/* ---------- 수첩 ---------- */
function renderNotebook() {
  const nb = $('#notebook');
  if (!nb) return;
  const wasOpen = nb.classList.contains('open');
  const slots = [];
  for (let id = 1; id <= 10; id++) {
    if (S.clues.includes(id)) {
      const c = CLUES[id];
      slots.push(`<button class="clue ${sel.includes(id) ? 'sel' : ''}" data-id="${id}">
        <span class="cn">${NUM[id]}</span>
        <span class="ct"><b>${c.name}</b><small>${c.src}</small><em>${c.desc}</em></span></button>`);
    } else {
      slots.push(`<div class="clue empty"><span class="cn">${NUM[id]}</span><span class="ct"><b>? ? ?</b></span></div>`);
    }
  }
  const cards = [1, 2, 3].map(n => S.cards.includes(n)
    ? `<div class="card made"><span class="cn">${n}</span><span>${CARDS[n].text}</span></div>`
    : `<div class="card"><span class="cn">${n}</span><span class="faint">${CARDS[n].hint}</span></div>`).join('');
  nb.innerHTML = `
    <div class="nb-head"><h3>수첩</h3><button class="pill small nb-close" id="nb-close">[ 닫기 ]</button></div>
    <div class="nb-sec">단서 ${S.clues.length}/10 <small>두 개를 골라 조합합니다</small></div>
    <div class="clues">${slots.join('')}</div>
    <div class="nb-msg" id="nb-msg">${esc(nbMsg)}</div>
    <button class="pill primary wide" id="combine" ${sel.length === 2 ? '' : 'disabled'}>[ 조합하기 ]</button>
    <div class="nb-sec">추리 카드 ${S.cards.length}/3</div>
    <div class="cards">${cards}</div>
    <div class="nb-actions">
      <button class="pill wide ${S.phone ? '' : 'locked'}" id="phone-btn">[ 탐정님께 전화 ]</button>
      <button class="pill primary wide" id="deduce-btn" ${S.cards.length === 3 ? '' : 'disabled'}>[ 추리 시작 ]</button>
    </div>`;
  if (wasOpen) nb.classList.add('open');
  $('#nb-close').onclick = () => nb.classList.remove('open');
  nb.querySelectorAll('button.clue').forEach(b => {
    b.onclick = () => {
      const id = +b.dataset.id;
      if (sel.includes(id)) sel = sel.filter(x => x !== id);
      else { if (sel.length === 2) sel.shift(); sel.push(id); }
      nbMsg = '';
      renderNotebook();
    };
  });
  $('#combine').onclick = combine;
  $('#phone-btn').onclick = callDetective;
  $('#deduce-btn').onclick = startDeduce;
}

function combine() {
  const [a, b] = sel.slice().sort((x, y) => x - y);
  const n = [1, 2, 3].find(k => CARDS[k].pair[0] === a && CARDS[k].pair[1] === b);
  if (!n) nbMsg = MUTTER;
  else if (S.cards.includes(n)) nbMsg = '이미 이어 본 조합입니다.';
  else {
    S.cards.push(n);
    S.cards.sort();
    nbMsg = `추리 카드 ${n}이 만들어졌습니다.`;
    persist();
  }
  sel = [];
  renderNotebook();
  if (view.mode === 'map') renderMap();
}

/* ---------- 전화 ---------- */
async function callDetective() {
  if (!S.phone) { nbMsg = '탐정사무소에 가 봐야겠습니다.'; renderNotebook(); return; }
  const card = [1, 2, 3].find(n => !S.cards.includes(n));
  if (!card) { nbMsg = '이제 전화로 여쭐 것은 없습니다.'; renderNotebook(); return; }
  const stage = Math.min((S.stage[card] || 0) + 1, 3);
  S.stage[card] = stage;
  persist();
  const modal = $('#phone-modal');
  modal.hidden = false;
  modal.innerHTML = `
    <div class="modal-box">
      <div class="modal-title">☎ 탐정님께 전화</div>
      <div class="log" id="phone-log"></div>
      <button class="pill" id="phone-close">[ 끊기 ]</button>
    </div>`;
  $('#phone-close').onclick = () => { TW.cancel(); modal.hidden = true; };
  TW.play($('#phone-log'), PHONE[card][stage]);
}

/* ---------- 추리 ---------- */
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startDeduce() {
  S.screen = 'deduce';
  persist();
  show('deduce');
  $('#phone-modal').hidden = true;
  $('#deduce').innerHTML = `
    <div class="deduce-wrap">
      <div class="brand">조수일지</div>
      <div class="cards deduce-cards">${[1, 2, 3].map(n => `<div class="card made"><span class="cn">${n}</span><span>${CARDS[n].text}</span></div>`).join('')}</div>
      <div class="log" id="d-intro"></div>
      <div id="d-body"></div>
    </div>`;
  TW.play($('#d-intro'), [DEDUCE.intro]);
  askQuestion(0);
}

function askQuestion(qi) {
  const q = DEDUCE.questions[qi];
  const body = $('#d-body');
  body.innerHTML = `
    <h2 class="q">질문 ${qi + 1}. ${q.q}</h2>
    <div class="choices" id="d-opts"></div>
    <div class="reaction" id="d-react"></div>
    <div class="d-next" id="d-next"></div>`;
  const opts = $('#d-opts');
  shuffle(q.options).forEach(o => {
    const b = document.createElement('button');
    b.className = 'choice';
    b.innerHTML = `<span class="lbl">${o.t}</span>`;
    b.onclick = () => {
      const r = $('#d-react');
      r.className = 'reaction ' + (o.ok ? 'ok' : 'no');
      TW.play(r, ['조수: ' + o.r]);
      if (o.ok) {
        opts.querySelectorAll('.choice').forEach(x => { x.disabled = true; });
        const nxt = document.createElement('button');
        nxt.className = 'pill primary';
        nxt.textContent = qi === DEDUCE.questions.length - 1 ? '[ 일지 마무리 ]' : '[ 다음 ]';
        nxt.onclick = () => (qi === DEDUCE.questions.length - 1 ? startEnding() : askQuestion(qi + 1));
        $('#d-next').appendChild(nxt);
      } else {
        b.classList.add('seen');
      }
    };
    opts.appendChild(b);
  });
}

/* ---------- 엔딩 ---------- */
function startEnding() {
  S.screen = 'ending';
  persist();
  $('#phone-modal').hidden = true;
  const used = Object.keys(S.stage).length > 0;
  const pages = [[ENDING_FIRST], [used ? ENDING_CALL_USED : ENDING_CALL_UNUSED], ...ENDING_REST];
  playPages(pages, {
    endLabel: '[ 타이틀로 ]',
    onEnd: () => { State.clear(); S = null; renderTitle(); }
  });
}

renderTitle();
