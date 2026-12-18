// 저장과 불러오기 (localStorage)
const State = (() => {
  const KEY = 'josu-ilji-v1';
  const fresh = () => ({
    screen: 'prologue',
    clues: [],
    visited: {},
    entered: {},
    phone: false,
    cards: [],
    stage: {}
  });
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return Object.assign(fresh(), JSON.parse(raw));
    } catch (e) { return null; }
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 저장 실패는 무시 */ }
  }
  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
  }
  return { load, save, clear, fresh };
})();
