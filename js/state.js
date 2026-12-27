// 저장과 불러오기 (localStorage). 사건마다 진행 상태를 따로 둔다.
const State = (() => {
  const KEY = 'josu-ilji-v2';
  const OLD_KEY = 'josu-ilji-v1';
  const fresh = () => ({
    screen: 'prologue',
    clues: [],
    opened: [],    // 키워드로 연 장소
    visited: {},
    entered: {},
    read: {},      // 눌러 본 키워드 'place:i:key'
    phone: false,
    cards: [],
    stage: {},
    cleared: false,
    updated: 0
  });
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 실패는 무시 */ } };

  function all() {
    return get(KEY) || migrate() || {};
  }
  // 이전 버전(1장만 있던 때)의 저장 기록을 옮긴다
  function migrate() {
    const old = get(OLD_KEY);
    if (!old) return null;
    const NEW_NO = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 9: 6 };
    const KEY_OF = { 1: 'mgmt:0:gift', 2: 'mgmt:1:report', 3: 'mgmt:2:note', 4: 'guard:0:rainy', 5: 'guard:1:swap', 6: 'roof:0:tag' };
    const s = Object.assign(fresh(), old, { updated: Date.now() });
    s.clues = (old.clues || []).map(n => NEW_NO[n]).filter(Boolean);
    s.read = {};
    s.clues.forEach(n => { s.read[KEY_OF[n]] = true; });
    const data = { c01: s };
    put(KEY, data);
    return data;
  }
  function load(id) {
    const s = all()[id];
    return s ? Object.assign(fresh(), s) : null;
  }
  function save(id, s) {
    const data = all();
    s.updated = Date.now();
    data[id] = s;
    put(KEY, data);
  }
  // 모든 사건의 기록을 지운다
  function clearAll() {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(OLD_KEY);
    } catch (e) { /* 무시 */ }
  }
  return { load, save, clearAll, fresh };
})();
