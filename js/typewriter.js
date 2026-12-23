// 타자기 글씨 효과. 화면을 누르면 한 번에 보인다.
const TW = (() => {
  let token = null;
  const CUR = '<span class="cursor"></span>';
  let SPEAKERS = /^(조수|탐정): (.*)$/;
  // 사건마다 등장인물이 다르다
  const setSpeakers = names => { SPEAKERS = new RegExp('^(' + names.join('|') + '): (.*)$'); };

  // {{키|글자}} 는 눌러 볼 수 있는 키워드
  const fmt = t => t
    .replace(/\{\{(\w+)\|(.+?)\}\}/g, '<span class="kw" role="button" tabindex="0" data-k="$1">$2</span>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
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
      for (let n = 0; n < lines.length; n++) {
        const { who, body } = parse(lines[n]);
        let p = document.createElement(who ? 'div' : 'p');
        let target = p;
        if (who) {
          p.className = 'dline ' + (who === '조수' ? 'me' : who === '탐정' ? 'other det' : 'other');
          p.innerHTML = `<div class="spk">${who}</div><div class="txt"></div>`;
          target = p.querySelector('.txt');
        }
        box.appendChild(p);
        let i = 0;
        while (i < body.length && !t.skip) {
          if (t.cancel) return false;
          if (body[i] === '<') { i = body.indexOf('>', i) + 1; continue; }
          i++;
          target.innerHTML = body.slice(0, i) + CUR;
          await sleep(body[i - 1] === ' ' ? 0 : 24);
        }
        if (t.cancel) return false;
        target.innerHTML = body + (n === lines.length - 1 ? CUR : '');
        if (!t.skip && n < lines.length - 1) await sleep(260);
      }
      return true;
    } finally {
      box.removeEventListener('click', onClick);
      if (token === t) token = null;
    }
  }

  // 한 줄만 찍는다. 끝에 깜빡이는 커서를 남긴다.
  async function typeOne(el, body, opts = {}) {
    cancel();
    const t = { cancel: false, skip: !!opts.instant };
    token = t;
    try {
      let i = 0;
      while (i < body.length && !t.skip) {
        if (t.cancel) return false;
        if (body[i] === '<') { i = body.indexOf('>', i) + 1; continue; }
        i++;
        el.innerHTML = body.slice(0, i) + CUR;
        await sleep(body[i - 1] === ' ' ? 0 : 24);
      }
      if (t.cancel) return false;
      el.innerHTML = body + CUR;
      return true;
    } finally {
      if (token === t) token = null;
    }
  }

  return { play, typeOne, parse, cancel, skip, busy, setSpeakers };
})();
