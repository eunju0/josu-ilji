// 타자기 글씨 효과. 화면을 누르면 한 번에 보인다.
const TW = (() => {
  let token = null;
  const SPEAKERS = /^(박 씨|최 사장|김 실장|조수|탐정): (.*)$/;

  const fmt = t => t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function parse(line) {
    const m = line.match(SPEAKERS);
    if (m) return { who: m[1], body: fmt(m[2]) };
    return { who: null, body: fmt(line) };
  }

  function cancel() { if (token) { token.cancel = true; token = null; } }
  function skip() { if (token) token.skip = true; }
  function busy() { return !!token; }

  async function play(box, lines, opts = {}) {
    cancel();
    const t = { cancel: false, skip: !!opts.instant };
    token = t;
    if (!opts.append) box.innerHTML = '';
    const onClick = () => { t.skip = true; };
    box.addEventListener('click', onClick);
    try {
      for (const line of lines) {
        const { who, body } = parse(line);
        const p = document.createElement('p');
        const prefix = who ? `<span class="who">${who}</span>` : '';
        if (who) p.className = 'say';
        box.appendChild(p);
        let i = 0;
        while (i < body.length && !t.skip) {
          if (t.cancel) return false;
          if (body[i] === '<') { i = body.indexOf('>', i) + 1; continue; }
          i++;
          p.innerHTML = prefix + body.slice(0, i);
          await sleep(body[i - 1] === ' ' ? 0 : 24);
        }
        if (t.cancel) return false;
        p.innerHTML = prefix + body;
        if (!t.skip) await sleep(260);
      }
      return true;
    } finally {
      box.removeEventListener('click', onClick);
      if (token === t) token = null;
    }
  }

  return { play, cancel, skip, busy };
})();
