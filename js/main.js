// 화면 흐름과 게임 동작
let C = null;              // 지금 펼친 사건
let S = null;              // 그 사건의 진행 상태
let view = { mode: 'map', place: null };
let sel = [];
let nbMsg = '';
let callPick = null;     // 전화하려고 고른 카드
let lastCall = null;     // 마지막으로 전화한 카드
let filter = 'all';

const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const detective = s => `탐정: 통화 ${s && s.phone ? '가능' : '중'}`;

const ICON = {
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  reset: '<path d="M4 4v6h6M5 10a8 8 0 1 1 0 5"/>',
  book: '<path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v13"/>',
  folder: '<path d="M3 19V5h6l2 3h9v3M3 19l3-8h16l-3 8z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2z"/>',
  list: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l1.5 1.5L11 8M7 15h4M14 9h3M14 15h3"/>',
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0zM12 12v7a2 2 0 0 0 4 0M12 3V2"/>',
  rain: '<path d="M7 14a4 4 0 0 1 0-8 5 5 0 0 1 10 0 4 4 0 0 1 0 8zM8 17l-1 3M13 17l-1 3M18 17l-1 3"/>',
  swap: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
  history: '<path d="M4 4v5h5M4.5 9a8 8 0 1 1-.3 5M12 8v4l3 2"/>',
  phone: '<path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
// 클리어 표시: 초록색 선으로 그린 열린 동그라미 체크
const CLEAR_MARK = '<svg class="clear-mark" viewBox="0 0 24 24" role="img" aria-label="클리어"><path d="M20.5 9a9.5 9.5 0 1 1-4-5.4"/><path d="M7.5 11.5l4 4L22 4"/></svg>';

// 새로 그린 부분을 부드럽게 나타나게 한다 (효과를 다시 재생)
function fadeIn(el) {
  el.classList.remove('enter');
  void el.offsetWidth;
  el.classList.add('enter');
}

function show(id) {
  TW.cancel();
  document.querySelectorAll('.screen').forEach(el => { el.hidden = el.id !== id; });
  $('#phone-modal').hidden = true;
  $('#notebook').classList.remove('open');
  $('#scrim').hidden = true;
  $('#nb-open').hidden = id !== 'game';
  fadeIn($('#' + id));
  window.scrollTo(0, 0);
}
function persist() { State.save(C.id, S); }
function openCase(c) {
  C = c;
  S = State.load(c.id) || State.fresh();
  TW.setSpeakers(c.speakers);
}

/* ---------- 사건 상태 ---------- */
function statusOf(i) {
  const c = CASES[i];
  const prev = i > 0 ? State.load(CASES[i - 1].id) : null;
  if (c.comingSoon || (i > 0 && !(prev && prev.cleared))) return 'locked';
  const s = State.load(c.id);
  if (!s) return 'new';
  return s.cleared ? 'solved' : 'active';
}
function clueCount(c) {
  const s = State.load(c.id);
  return { have: s ? s.clues.length : 0, total: c.clues ? Object.keys(c.clues).length : 0 };
}
// 표지의 '최근 사건': 가장 늦게 손댄 사건
function recentCase() {
  return CASES.filter(c => !c.comingSoon && State.load(c.id))
    .sort((a, b) => State.load(b.id).updated - State.load(a.id).updated)[0];
}

// 저장해 둔 곳에서 이어 간다
function resume(c) {
  openCase(c);
  if (!State.load(c.id)) { persist(); startPrologue(); }
  else if (S.cleared) startSolved();
  else if (S.screen === 'prologue') startPrologue();
  else if (S.screen === 'deduce') startDeduce();
  else if (S.screen === 'ending') startEnding();
  else startGame();
}

/* ---------- 표지 ---------- */
function renderTitle() {
  show('title');
  const recent = recentCase();
  const done = recent && State.load(recent.id).cleared;
  const rows = CASES.map((c, i) => ({ c, st: statusOf(i) }));
  const solved = rows.filter(r => r.st === 'solved').length;
  const label = { new: '새 사건', active: '진행 중', locked: '잠김' };

  // 좁은 화면에서만 보이는 사건 목록
  const card = ({ c, st }) => {
    const n = clueCount(c);
    const locked = st === 'locked';
    const tag = locked ? 'div' : 'button';
    return `<${tag} class="t-case ${st}" data-id="${c.id}">
      <span class="t-row"><span><span class="t-chip mono">${c.chapter}${st === 'solved' ? '' : ` · ${label[st]}`}</span>${st === 'solved' ? ` ${CLEAR_MARK}` : ''}</span>${icon(locked ? 'lock' : 'folder')}</span>
      <span class="t-name">${c.title}</span>
      <span class="t-row t-foot mono"><span>${locked ? '' : c.stamp}</span>${c.comingSoon ? '' : `<span class="t-clue">단서 ${n.have}/${n.total}</span>`}</span>
    </${tag}>`;
  };

  $('#title').innerHTML = `
    <div class="t-wrap">
      <header class="t-head">
        <span class="t-note mono">조수의 비밀 기록장</span>
        <span class="t-status"><span class="t-count mono">해결한 사건 ${solved}/${CASES.length}</span><span class="t-badge">조수 단독 수사 중</span></span>
      </header>
      <div class="t-hero">
        <div class="t-copy">
          <div class="t-kicker mono">탐정님 몰래 쓰는 기록</div>
          <h1>조수일지</h1>
          <p class="t-tag"><mark>사소해서 더 수상한</mark>우리 동네 작은 사건들</p>
          <p class="t-desc">탐정님이 자리를 비운 사이, 작은 사건이 찾아옵니다. 현장을 살피고 단서를 모아 조용히 해결해 보세요.</p>
        </div>
        <figure class="t-art">
          <div class="t-frame"><img src="img/sketch.png" width="447" height="300" alt="비 오는 날 가게 앞 우산꽂이 스케치"></div>
          <figcaption class="mono"><span><i>▲</i> 현장 스케치: 비 오는 날의 우산꽂이</span><span>FIG. 01</span></figcaption>
        </figure>
        <div class="t-btns">
          <button class="btn primary" id="btn-list">${icon('book')}일지 펼치기</button>
          <button class="btn" id="btn-continue" ${recent ? '' : 'disabled'}>${icon('history')}${done ? '둘러보기' : '이어하기'}</button>
        </div>
      </div>
      <section class="t-index">
        <div class="t-row t-index-head mono"><span>사건 목록</span><span>총 ${CASES.length}건</span></div>
        ${rows.map(card).join('')}
      </section>
    </div>`;
  $('#btn-list').onclick = renderList;
  if (recent) $('#btn-continue').onclick = () => resume(recent);
  document.querySelectorAll('button.t-case').forEach(b => { b.onclick = () => resume(CASES.find(c => c.id === b.dataset.id)); });
}

/* ---------- 사건 목록 ---------- */
function renderList() {
  show('list');
  const rows = CASES.map((c, i) => ({ c, st: statusOf(i) }));
  const group = st => (st === 'new' ? 'active' : st);
  const count = g => rows.filter(r => g === 'all' || group(r.st) === g).length;
  const rank = { active: 0, new: 0, solved: 1, locked: 2 };
  const shown = rows.filter(r => filter === 'all' || group(r.st) === filter).sort((a, b) => rank[a.st] - rank[b.st]);
  const chip = { active: '진행 중', new: '새 사건', solved: CLEAR_MARK, locked: icon('lock') + '잠김' };

  const card = ({ c, st }) => {
    const n = clueCount(c);
    const locked = st === 'locked';
    const summary = locked ? '' : c.summary;
    const action = { active: '이어하기', new: '일지 펼치기', solved: '둘러보기' }[st];
    const tag = locked ? 'div' : 'button';
    return `<${tag} class="case ${st}" data-id="${c.id}">
      <span class="case-top mono"><span><span class="no">사건 ${Number(c.no)}</span>${st === 'solved' ? chip[st] : `<span class="chip ${st}">${chip[st]}</span>`}</span>
        <span class="clue-n">${c.comingSoon ? '' : `단서 ${n.have}/${n.total}`}</span></span>
      <span class="case-title">${c.chapter}. ${c.title}</span>
      ${summary ? `<span class="case-desc">${summary}</span>` : ''}
      ${locked ? '' : `<span class="case-foot"><span class="date-stamp small mono">${c.stamp}</span><span class="go">${action}${icon('next')}</span></span>`}
    </${tag}>`;
  };

  $('#list').innerHTML = `
    <div class="page">
      <header class="bar"><button class="link brand" id="l-back">${icon('back')}조수일지</button><span class="mono">클리어 ${count('solved')}/${CASES.length}</span></header>
      <h2 class="h-page list-title">사건 목록</h2>
      <div class="filters">${[['all', '전체'], ['active', '진행 중'], ['solved', '클리어'], ['locked', '잠김']]
        .map(([k, t]) => `<button class="filter ${filter === k ? 'on' : ''}" data-f="${k}" aria-pressed="${filter === k}">${t}<span class="wide-only"> (${count(k)})</span></button>`).join('')}</div>
      <div class="cases">${shown.map(card).join('') || '<p class="muted">해당하는 사건이 없습니다.</p>'}</div>
      <button class="link reset-all" id="l-reset">${icon('reset')}전체 초기화</button>
    </div>`;
  $('#l-back').onclick = renderTitle;
  $('#l-reset').onclick = () => {
    if (!confirm('모든 사건의 저장된 일지를 지웁니다. 전체 초기화할까요?')) return;
    State.clearAll();
    filter = 'all';
    renderList();
  };
  document.querySelectorAll('.filter').forEach(b => { b.onclick = () => { filter = b.dataset.f; renderList(); }; });
  document.querySelectorAll('button.case').forEach(b => { b.onclick = () => resume(CASES.find(c => c.id === b.dataset.id)); });
}

/* ---------- 쪽 넘김 (프롤로그, 엔딩) ---------- */
function playPages(pages, opts) {
  show('story');
  let idx = 0;
  const root = $('#story');
  root.innerHTML = `
    <div class="page">
      <header class="bar"><button class="link" id="s-back">${icon('back')}사건 목록</button><span class="mono">사건 ${Number(C.no)}</span></header>
      <div class="date-stamp mono">${C.stamp}</div>
      <div class="story-text" id="story-text"></div>
      <div class="story-foot">
        <div class="tap-hint mono" id="tap-hint">▼ 화면을 누르세요</div>
        <button class="btn primary" id="story-end" hidden>${opts.endLabel}${icon('next')}</button>
      </div>
    </div>`;
  const box = $('#story-text');
  const hint = $('#tap-hint');
  const endBtn = $('#story-end');
  endBtn.onclick = e => { e.stopPropagation(); opts.onEnd(); };
  $('#s-back').onclick = e => { e.stopPropagation(); renderList(); };

  async function showPage() {
    hint.hidden = true;
    endBtn.hidden = true;
    // 앞 쪽은 회색으로 남기고, 커서는 새 쪽에만 둔다
    box.querySelectorAll('.cursor').forEach(x => x.remove());
    Array.from(box.children).forEach(x => x.classList.add('old'));
    const follow = setInterval(() => window.scrollTo(0, document.body.scrollHeight), 150);
    const done = await TW.play(box, pages[idx], { append: true });
    clearInterval(follow);
    if (!done) return;
    window.scrollTo(0, document.body.scrollHeight);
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
  playPages(C.prologue, { endLabel: '조사 시작', onEnd: startGame });
}

/* ---------- 조사 화면 ---------- */
const placeById = id => C.places.find(p => p.id === id);
// lockedBy 가 숫자면 그 단서를, 글자면 같은 이름의 unlock 키워드를 눌러야 열린다
const isOpen = p => p.lockedBy === null ||
  (typeof p.lockedBy === 'number' ? S.clues : S.opened).includes(p.lockedBy);
const visitedCount = p => p.choices.filter((_, i) => S.visited[p.id + ':' + i]).length;
// 본 선택지 안에 아직 눌러 보지 않은 키워드가 있는가
const unread = (p, i) => !!S.visited[p.id + ':' + i] &&
  Object.keys(p.choices[i].keys || {}).some(k => !S.read[`${p.id}:${i}:${k}`]);
const clueTotal = () => Object.keys(C.clues).length;
const cardNos = () => Object.keys(C.cards).map(Number);

function startGame() {
  S.screen = 'game';
  persist();
  view = { mode: 'map', place: null };
  sel = [];
  nbMsg = '';
  callPick = null;
  lastCall = null;
  show('game');
  $('#game').innerHTML = `
    <div class="page">
      <header class="bar"><button class="link" id="g-back">${icon('back')}사건 목록</button>
        <span class="mono accent">사건 ${Number(C.no)}</span></header>
      <div class="date-stamp mono">${C.stamp}</div>
      <h2 class="h-page">${C.title}</h2>
      <main id="main"></main>
    </div>`;
  $('#g-back').onclick = renderList;
  renderMain();
  renderNotebook();
}

function renderMain() {
  TW.cancel();
  if (view.mode === 'map') renderMap();
  else renderPlace(placeById(view.place));
  fadeIn($('#main'));
}

// 만든 추리 카드
const backRecords = () => S.cards.map(n => `
  <section class="panel unlocked">
    <div class="panel-title">${icon('eye')}<h3>추리 카드 ${n}</h3></div>
    <p class="muted">${C.cards[n].text}</p>
  </section>`).join('');

function renderMap() {
  const room = id => {
    const p = placeById(id);
    if (!isOpen(p)) return `<div class="room locked" aria-label="잠긴 장소">${icon('lock')}<small>잠김</small></div>`;
    const total = p.choices.length;
    const left = p.choices.some((_, i) => unread(p, i));
    const done = visitedCount(p) === total && !left;
    return `<button class="room ${done ? 'done' : ''}" data-id="${id}"><b>${p.name}</b><small class="mono">조사 ${visitedCount(p)}/${total}${left ? ' <em>· 밑줄 남음</em>' : ''}</small></button>`;
  };
  const ready = S.cards.length === cardNos().length;
  $('#main').innerHTML = `
    <section class="panel">
      <div class="panel-head mono"><span class="accent">${detective(S)}</span></div>
      <div class="building">${C.floors.map(f => `<div class="floor"><span class="fl mono">${f.label}</span><div class="rooms">${f.rooms.map(room).join('')}</div></div>`).join('')}</div>
    </section>
    ${backRecords()}
    ${ready ? `<button class="btn primary block" id="go-deduce">${S.cleared ? '엔딩 다시 보기' : '추리 시작'}${icon('next')}</button>` : ''}`;
  document.querySelectorAll('.room[data-id]').forEach(b => {
    b.onclick = () => { view = { mode: 'place', place: b.dataset.id }; renderMain(); window.scrollTo(0, 0); };
  });
  if (ready) $('#go-deduce').onclick = () => (S.cleared ? startSolved() : startDeduce());
}

function renderPlace(p) {
  const first = !S.entered[p.id];
  $('#main').innerHTML = `
    <section class="panel memo">
      <div class="panel-head mono"><span class="accent">${p.floor} · ${p.name}</span><span>밑줄을 눌러 보세요</span></div>
      <div class="log" id="log"></div>
    </section>
    <div id="records" aria-live="polite"></div>
    <div class="count mono" id="count"></div>
    <div class="choices" id="choices"></div>
    <button class="btn small" id="back">${icon('back')}돌아가기</button>`;
  $('#back').onclick = () => { view = { mode: 'map', place: null }; renderMain(); };
  drawChoices(p);
  TW.play($('#log'), first ? p.entry : p.revisit, { instant: !first });
  S.entered[p.id] = true;
  persist();
}

function drawChoices(p, current) {
  $('#count').textContent = `조사 ${visitedCount(p)}/${p.choices.length} · 단서 ${S.clues.length}/${clueTotal()}`;
  $('#choices').innerHTML = p.choices.map((c, i) => {
    const seen = S.visited[p.id + ':' + i];
    const left = unread(p, i);
    return `<button class="choice ${seen && !left ? 'seen' : ''} ${current === i ? 'on' : ''}" data-i="${i}">
      <span>${c.label}</span>
      <span class="kind mono">${left ? '밑줄 남음' : seen ? '조사함' : c.kind}</span></button>`;
  }).join('');
  document.querySelectorAll('#choices .choice').forEach(b => { b.onclick = () => pick(p, +b.dataset.i); });
}

async function pick(p, i) {
  const c = p.choices[i];
  const key = p.id + ':' + i;
  const seen = !!S.visited[key];
  S.visited[key] = true;
  let unlockedPhone = false;
  if (c.unlockPhone && !S.phone) { S.phone = true; unlockedPhone = true; }
  persist();
  renderNotebook();
  drawChoices(p, i);
  $('#records').innerHTML = '';

  const log = $('#log');
  fadeIn(log);
  // 키워드를 누르면 기록이 열린다
  const onKey = e => {
    const kw = e.target.closest('.kw');
    if (kw) openRecord(p, i, kw.dataset.k);
  };
  log.onclick = onKey;
  log.onkeydown = e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.kw')) { e.preventDefault(); onKey(e); }
  };
  log.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  const done = await TW.play(log, c.lines, { instant: seen });
  if (!done) return;
  markRead(p, i);
  if (unlockedPhone) notice($('#records'), C.unlockText.phone);
}

// 이미 눌러 본 키워드는 색을 바꾼다
function markRead(p, i) {
  document.querySelectorAll('#log .kw').forEach(el => {
    el.classList.toggle('read', !!S.read[`${p.id}:${i}:${el.dataset.k}`]);
  });
}

function notice(box, text) {
  const el = document.createElement('p');
  el.className = 'notice unlock-note';
  el.innerHTML = `<i class="mono">열림</i>${esc(text)}`;
  box.appendChild(el);
}

function openRecord(p, i, k) {
  const key = p.choices[i].keys[k];
  const item = key.clue ? { clue: key.clue, title: key.title || C.clues[key.clue].name, text: key.text || C.clues[key.clue].desc } : key;
  const box = $('#records');
  S.read[`${p.id}:${i}:${k}`] = true;
  let added = false;
  if (item.clue && !S.clues.includes(item.clue)) { S.clues.push(item.clue); added = true; }
  const opens = key.unlock && !S.opened.includes(key.unlock);
  if (opens) S.opened.push(key.unlock);
  persist();

  let card = box.querySelector(`[data-k="${k}"]`);
  if (!card) {
    card = document.createElement('section');
    card.className = 'panel record' + (item.clue ? ' key' : '');
    card.dataset.k = k;
    const clueLine = item.clue
      ? `<p class="clue-note mono">▸ ${added ? '수첩에 적었습니다' : '이미 수첩에 적은 단서입니다'} · 단서 ${item.clue} ${C.clues[item.clue].name}</p>` : '';
    card.innerHTML = `
      <div class="panel-title">${icon('eye')}<h3>${item.title}</h3>${item.clue ? `<span class="tag mono">단서 ${item.clue}</span>` : ''}</div>
      <p>${item.text}</p>${clueLine}`;
    box.appendChild(card);
    if (added && C.clueUnlock[item.clue]) notice(box, C.clueUnlock[item.clue]);
    if (opens) notice(box, C.unlockText[key.unlock]);
  }
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  markRead(p, i);
  drawChoices(p, i);
  renderNotebook();
}

/* ---------- 수첩 ---------- */
function openNotebook(open) {
  $('#notebook').classList.toggle('open', open);
  $('#scrim').hidden = !open;
}

function renderNotebook() {
  const nb = $('#notebook');
  const total = clueTotal();
  $('#nb-open').innerHTML = `${icon('list')}수첩 펴기<span class="count-pill mono">${S.clues.length}/${total}</span>`;
  const slots = Object.keys(C.clues).map(Number).map(id => {
    if (!S.clues.includes(id)) return `<div class="clue empty"><span class="cn mono">${id}</span><span class="ct"><b>? ? ?</b></span></div>`;
    const c = C.clues[id];
    return `<button class="clue ${sel.includes(id) ? 'sel' : ''}" data-id="${id}" aria-pressed="${sel.includes(id)}">
      <span class="cn mono">${id}</span><span class="ct"><b>${c.name}</b><small>${c.src}</small><em>${c.desc}</em></span></button>`;
  }).join('');
  const cards = cardNos().map(n => S.cards.includes(n)
    ? `<div class="card made"><span class="cn mono">${n}</span><span>${C.cards[n].text}</span></div>`
    : `<div class="card"><span class="cn mono">${n}</span><span class="faint">${C.cards[n].hint}</span></div>`).join('');
  const ready = S.cards.length === cardNos().length;
  const scroll = nb.scrollTop;
  nb.innerHTML = `
    <div class="nb-head"><h3>수첩</h3><button class="btn small" id="nb-close">닫기</button></div>
    <div class="nb-sec mono">단서 ${S.clues.length}/${total}</div>
    <p class="nb-guide">단서 두 개를 골라 [ 조합하기 ]를 누르면 추리 카드가 만들어집니다.</p>
    <div class="clues">${slots}</div>
    <div class="nb-msg" role="status">${esc(nbMsg)}</div>
    <button class="btn primary block" id="combine" ${sel.length === 2 ? '' : 'disabled'}>조합하기</button>
    <div class="nb-sec mono">추리 카드 ${S.cards.length}/${cardNos().length}</div>
    <div class="cards">${cards}</div>
    ${S.phone ? '<p class="nb-guide">전화는 추리 카드 한 장마다 3번씩, 모두 9번까지 걸 수 있습니다. 힌트가 필요한 카드를 골라 전화하세요.</p>' : ''}
    <button class="btn block ${phoneReady() ? '' : 'locked'}" id="phone-btn">${icon('phone')}탐정님께 전화${S.phone && phoneCard() ? ` · 카드 ${phoneCard()}` : ''}</button>
    ${S.phone ? callTable() : ''}
    ${Object.keys(S.stage).length ? '<button class="btn block" id="log-btn">지난 통화 보기</button>' : ''}
    <button class="btn primary block" id="deduce-btn" ${ready ? '' : 'disabled'}>${S.cleared ? '엔딩 다시 보기' : '추리 시작'}</button>`;
  nb.scrollTop = scroll;
  $('#nb-close').onclick = () => openNotebook(false);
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
  nb.querySelectorAll('.call-table button').forEach(b => {
    b.onclick = () => { callPick = +b.dataset.n; nbMsg = ''; renderNotebook(); };
  });
  if ($('#log-btn')) $('#log-btn').onclick = showCallLog;
  $('#deduce-btn').onclick = () => (S.cleared ? startSolved() : startDeduce());
}

function combine() {
  const [a, b] = sel.slice().sort((x, y) => x - y);
  const n = cardNos().find(k => C.cards[k].pair[0] === a && C.cards[k].pair[1] === b);
  if (!n) nbMsg = C.mutter;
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
// 아직 만들지 못했고 전화가 남은 카드만 고를 수 있다
const callsUsed = n => S.stage[n] || 0;
const callable = n => !S.cards.includes(n) && callsUsed(n) < 3;
// 고른 카드. 고를 수 없게 되면 번호가 가장 작은 카드로 넘어간다
function phoneCard() {
  return cardNos().includes(callPick) && callable(callPick) ? callPick : cardNos().find(callable);
}
function phoneReady() { return S.phone && !!phoneCard(); }

function callDetective() {
  const say = msg => { nbMsg = msg; renderNotebook(); };
  if (!S.phone) return say('탐정사무소에 가 봐야겠습니다.');
  const card = phoneCard();
  if (!card) return say(S.cards.length === cardNos().length ? '이제 전화로 여쭐 것은 없습니다.' : '남은 카드의 전화를 모두 썼습니다.');
  const stage = callsUsed(card) + 1;
  S.stage[card] = stage;
  callPick = lastCall = card;
  persist();
  say(stage === 3 ? `카드 ${card}의 전화 3번을 모두 썼습니다.` : '');
  TW.cancel();
  const modal = $('#phone-modal');
  modal.hidden = false;
  modal.innerHTML = `
    <div class="modal-box" role="dialog" aria-label="탐정님께 전화">
      <div class="panel-title">${icon('phone')}<h3>탐정님께 전화</h3></div>
      <div class="log" id="phone-log"></div>
      <button class="btn block" id="phone-close">끊기</button>
    </div>`;
  $('#phone-close').onclick = () => { TW.cancel(); modal.hidden = true; };
  TW.play($('#phone-log'), C.phone[card][stage]);
}

// 카드별로 남은 전화를 한눈에. 눌러서 전화할 카드를 고른다
function callTable() {
  return `<ul class="call-table">${cardNos().map(n => {
    const left = 3 - callsUsed(n);
    const on = n === phoneCard();
    const state = S.cards.includes(n) ? '완성' : left ? `${left}번 남음` : '다 씀';
    return `<li><button class="${on ? 'on' : ''}" data-n="${n}" aria-pressed="${on}" ${callable(n) ? '' : 'disabled'}><span>카드 ${n}</span><span class="dots" aria-hidden="true">${'●'.repeat(left)}${'○'.repeat(3 - left)}</span><span>${state}</span></button></li>`;
  }).join('')}</ul>`;
}

// 지금까지 나눈 통화를 다시 읽는다. 카드를 고르고, 통화 한 번이 한 쪽이다
function showCallLog() {
  TW.cancel();
  const line = l => {
    const { who, body } = TW.parse(l);
    return who ? `<div class="dline ${who === '조수' ? 'me' : who === '탐정' ? 'other det' : 'other'}"><div class="spk">${who}</div><div class="txt">${body}</div></div>` : `<p>${body}</p>`;
  };
  const made = cardNos().filter(n => callsUsed(n));
  let card = made.includes(lastCall) ? lastCall : made[0];
  let page = 1;
  const modal = $('#phone-modal');
  modal.hidden = false;
  modal.innerHTML = `
    <div class="modal-box" role="dialog" aria-label="지난 통화">
      <div class="panel-title">${icon('phone')}<h3>지난 통화</h3></div>
      <div class="filters log-tabs">${made.map(n => `<button class="filter" data-n="${n}">카드 ${n}</button>`).join('')}</div>
      <div class="log" id="call-page" aria-live="polite"></div>
      <div class="pager">
        <button class="btn small" id="prev">${icon('back')}이전</button>
        <span class="mono" id="page-no"></span>
        <button class="btn small" id="next">다음${icon('next')}</button>
      </div>
      <button class="btn block" id="phone-close">닫기</button>
    </div>`;
  const draw = () => {
    const total = callsUsed(card);
    $('#call-page').innerHTML = `<h4 class="mono accent">카드 ${card} · ${page}번째 통화</h4>${C.phone[card][page].map(line).join('')}`;
    $('#page-no').textContent = `${page} / ${total}`;
    $('#prev').disabled = page === 1;
    $('#next').disabled = page === total;
    modal.querySelectorAll('.log-tabs .filter').forEach(b => {
      b.classList.toggle('on', +b.dataset.n === card);
      b.setAttribute('aria-pressed', +b.dataset.n === card);
    });
    modal.querySelector('.modal-box').scrollTop = 0;
  };
  modal.querySelectorAll('.log-tabs .filter').forEach(b => { b.onclick = () => { card = +b.dataset.n; page = 1; draw(); }; });
  $('#prev').onclick = () => { page--; draw(); };
  $('#next').onclick = () => { page++; draw(); };
  $('#phone-close').onclick = () => { modal.hidden = true; };
  draw();
}

/* ---------- 추리 (객관식) ---------- */
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 추리를 시작할 때 펼쳐 놓는 카드 세 장
const CARD_ICONS = ['umbrella', 'rain', 'swap'];
const deduceCards = () => `<div class="dcards">${cardNos().map((n, i) => `
  <article class="dcard">
    <div class="dtop"><b class="mono">${n}</b>${icon((C.icons || CARD_ICONS)[i % CARD_ICONS.length])}</div>
    <p>${C.cards[n].text}</p>
    <div class="dfoot mono"><span>사건 ${Number(C.no)}</span><span class="accent">CARD 0${n}</span></div>
  </article>`).join('')}</div>`;

function startDeduce() {
  S.screen = 'deduce';
  persist();
  show('deduce');
  $('#deduce').innerHTML = `
    <div class="page">
      <header class="bar"><button class="link" id="d-back">${icon('back')}사건 목록</button><span class="mono accent">사건 ${Number(C.no)}</span></header>
      <div class="date-stamp mono">${C.stamp}</div>
      <h2 class="h-page">${C.title}</h2>
      ${deduceCards()}
      <section class="panel" id="d-body"></section>
    </div>`;
  $('#d-back').onclick = renderList;
  askQuestion(0);
}

function askQuestion(qi) {
  const q = C.deduce.questions[qi];
  const last = qi === C.deduce.questions.length - 1;
  $('#d-body').innerHTML = `
    <p class="muted">${C.deduce.intro}</p>
    <h3 class="q">질문 ${qi + 1}. ${q.q}</h3>
    <div class="choices" id="d-opts" role="group" aria-label="추리 보기"></div>
    <div id="d-result" aria-live="polite"></div>`;
  const opts = $('#d-opts');
  fadeIn($('#d-body'));

  shuffle(q.options).forEach(o => {
    const b = document.createElement('button');
    b.className = 'choice';
    b.innerHTML = `<span>${o.t}</span>`;
    b.onclick = () => {
      const res = $('#d-result');
      opts.querySelectorAll('.choice').forEach(x => x.classList.remove('wrong'));
      if (o.ok) {
        b.classList.add('right');
        opts.querySelectorAll('.choice').forEach(x => { x.disabled = true; });
        res.innerHTML = `<div class="result ok"><p>조수: ${o.r}</p></div>
          <button class="btn primary block" id="d-next">${last ? '일지 마무리' : '다음'}${icon('next')}</button>`;
        $('#d-next').onclick = () => (last ? startEnding() : askQuestion(qi + 1));
      } else {
        b.classList.add('wrong', 'seen');
        res.innerHTML = `<div class="result no">${icon('alert')}<p>조수: ${o.r}</p></div>`;
      }
      res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    opts.appendChild(b);
  });
}

/* ---------- 엔딩과 해결 화면 ---------- */
function startEnding() {
  if (!S.cleared) S.screen = 'ending';
  persist();
  const e = C.ending;
  const used = Object.keys(S.stage).length > 0;
  playPages([[e.first], [used ? e.callUsed : e.callUnused], ...e.rest], {
    endLabel: '다음',
    onEnd: () => { S.cleared = true; S.screen = 'game'; persist(); startSolved(); }
  });
}

function startSolved() {
  show('solved');
  const e = C.ending;
  const n = clueCount(C);
  $('#solved').innerHTML = `
    <div class="page">
      <header class="bar"><button class="link" id="v-back">${icon('back')}사건 목록</button><span class="mono accent">사건 ${Number(C.no)} · 클리어</span></header>
      <div class="hero">
        <div class="seal">${icon('unlock')}</div>
        ${CLEAR_MARK}
        <h2 class="h-page">${C.chapter}. ${C.title}</h2>
        <p class="answer">${e.first.replace(/ 그때 전화가 울립니다\.$/, '')}</p>
        <section class="panel diary">
          <div class="panel-title">${icon('book')}<h3>조수일지</h3><span class="tag mono">${C.stamp}</span></div>
          <p>${e.rest[e.rest.length - 1][0]}</p>
          ${(C.diary || []).map(t => `<p>${t}</p>`).join('')}
          <div class="case-foot mono"><span>단서 ${n.have}/${n.total}</span><span class="accent">추리 카드 ${S.cards.length}/${cardNos().length}</span></div>
        </section>
        <div class="btns">
          <button class="btn primary" id="v-title">타이틀로</button>
          <button class="btn" id="v-again">둘러보기</button>
        </div>
      </div>
    </div>`;
  $('#v-back').onclick = renderList;
  $('#v-title').onclick = renderTitle;
  $('#v-again').onclick = startGame;
}

/* ---------- 시작 ---------- */
$('#nb-open').onclick = () => openNotebook(true);
$('#scrim').onclick = () => openNotebook(false);
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#phone-modal').hidden) { TW.cancel(); $('#phone-modal').hidden = true; }
  else openNotebook(false);
});
renderTitle();
