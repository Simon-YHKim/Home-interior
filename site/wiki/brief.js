(() => {
  'use strict';

  const names = {
    fridge: ['냉장고'], kimchi: ['김치냉장고'], dishwasher: ['식기세척기', '식세기'],
    induction: ['인덕션', '전기레인지'], oven: ['오븐'], micro: ['전자레인지', '전자렌지'],
    toaster: ['토스터', '토스트기'], coffee: ['커피머신', '커피메이커'], rice: ['전기밥솥', '밥솥'],
    purifier: ['정수기'], disposer: ['음식물 처리기', '음식물 분쇄기'], hood: ['주방 후드', '후드'],
    washer: ['세탁기'], dryer: ['의류건조기', '건조기'], tower: ['세탁건조 타워', '워시타워', '세탁 타워'],
    combo: ['세탁건조기', '세탁건조 일체형'], styler: ['의류관리기', '스타일러'],
    tv: ['텔레비전', 'TV', '티비', '셋톱박스', '사운드바'], ac: ['에어컨', '냉방기'], robot: ['로봇청소기', '로봇 청소기'],
    vacuum: ['무선청소기', '청소기'], purair: ['공기청정기'], bidet: ['비데'],
    dryerhair: ['헤어드라이어', '헤어드라이기', '드라이기', '드라이어', '머리 건조기'],
    heater: ['욕실 난방기', '욕실 히터'], computer: ['컴퓨터', 'PC', '데스크톱'],
    bed: ['전동 침대', '모션베드'], curtain: ['전동 커튼', '전동 커텐', '자동 커튼']
  };
  const heightNames = {counter: '조리대', rail: '옷걸이 봉'};
  const positive = n => Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER;
  const object = a => a !== null && typeof a === 'object' && !Array.isArray(a);
  const text = s => typeof s === 'string' ? s.trim() : '';
  const dims = ['w', 'd', 'h'];

  function gearItems(data) {
    if (data?.v !== 1 || !Array.isArray(data.items)) return [];
    const ids = new Set();
    const ok = data.items.every(a => {
      if (!object(a) || !text(a.id) || ids.has(a.id)) return false;
      ids.add(a.id);
      return (a.k === 'etc' || Object.hasOwn(names, a.k)) &&
        (a.state === 'have' || a.state === 'buy') &&
        typeof a.name === 'string' && a.name.length <= 40 &&
        (a.k !== 'etc' || !!text(a.name)) && typeof a.fit === 'string' &&
        dims.every(k => a[k] === null || positive(a[k]));
    });
    return ok ? data.items : [];
  }

  function mine(data) {
    return [...new Set(gearItems(data).map(a => a.k))];
  }

  function sizes(a) {
    return dims.map((k, i) => positive(a[k]) ? `${['폭', '깊이', '높이'][i]} ${a[k]} mm` : '').filter(Boolean);
  }

  function brief(gear, heights, closet) {
    const result = gearItems(gear).map(a => {
      const title = a.k === 'etc' ? text(a.name) : names[a.k][0];
      const details = [a.state === 'have' ? '보유' : '살 예정', a.k === 'etc' ? '' : text(a.name), ...sizes(a)];
      if (a.fit) details.push('제품군 선택함');
      const ask = a.w >= 700 || a.d >= 700
        ? '설치 여유와 전원 위치가 맞습니까? 현관문과 승강기, 복도 모서리로 들어갈 수 있습니까?'
        : '제품 설명서에 맞는 설치 여유와 전원, 급수 위치를 확인했습니까?';
      return ['가전', title, details.filter(Boolean).join(' · '), ask];
    });
    if (heights?.v === 1 && object(heights.set)) {
      const entries = Object.entries(heights.set);
      if (entries.every(([k, n]) => text(k) && positive(n))) {
        for (const [k, n] of entries) {
          const label = Object.hasOwn(heightNames, k) ? heightNames[k] : k;
          result.push(['높이', label, `${n} mm`, '마감한 바닥에서 이 높이로 설치할 수 있습니까?']);
        }
      }
    }
    if (closet?.v === 1 && typeof closet.now === 'string' && Array.isArray(closet.list)) {
      const ids = new Set();
      const ok = closet.list.every(a => {
        if (!object(a) || !text(a.id) || ids.has(a.id)) return false;
        ids.add(a.id);
        return dims.every(k => a[k.toUpperCase()] == null || positive(a[k.toUpperCase()]));
      });
      if (ok && (!closet.list.length || ids.has(closet.now))) {
        closet.list.forEach((a, i) => {
          const title = text(a.name) || text(a.title) || `수납장 ${i + 1}`;
          // 수납장 기록은 폭·깊이·높이를 대문자 W·D·H로 적는다
          const detail = sizes({w: a.W, d: a.D, h: a.H}).join(' · ') || '수납장 설계 기록이 있습니다.';
          result.push(['수납장', title, detail, '문이 열릴 자리와 가전의 방열 여유가 충분합니까?']);
        });
      }
    }
    return result;
  }

  const normalize = s => String(s).normalize('NFKC').toLowerCase().replace(/[\s·()]/g, '');
  const aliases = Object.entries(names).flatMap(([k, list]) => list.map(s => [k, normalize(s)]))
    .sort((a, b) => b[1].length - a[1].length);

  function matchNames(value) {
    let remaining = normalize(value);
    const keys = new Set();
    for (const [k, name] of aliases) {
      if (!remaining.includes(name)) continue;
      keys.add(k);
      remaining = remaining.replaceAll(name, ' ');
    }
    return [...keys];
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {gearItems, mine, brief, matchNames};
  }
  if (typeof document === 'undefined') return;

  const IW = window.IW ??= {};
  function read(key) {
    try {
      const value = IW.keep.get(key);
      return typeof value === 'string' ? JSON.parse(value) : value;
    } catch {
      return null;
    }
  }

  (IW.brief ??= []).push(() => brief(read('iw-gear'), read('iw-heights'), read('iw-closet')));
  IW.mine = () => mine(read('iw-gear'));

  function outlets() {
    const rows = [...document.querySelectorAll('[data-thing]')];
    if (!rows.length || document.getElementById('iw-mine')) return;
    const entries = rows.map(el => {
      const attr = matchNames(el.dataset.thing || '');
      const keys = attr.length ? attr : matchNames(el.textContent);
      return {el, keys, hidden: el.hidden};
    });
    const panel = document.createElement('div');
    panel.className = 'pick';
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'iw-mine';
    button.textContent = '내 가전만 보기';
    button.style.cssText = 'min-height:44px;max-width:100%;white-space:normal;word-break:keep-all;overflow-wrap:break-word';
    const info = document.createElement('p');
    info.setAttribute('role', 'status');
    info.style.cssText = 'word-break:keep-all;overflow-wrap:break-word';
    panel.append(button, info);
    const first = rows[0];
    const main = first.closest('main');
    const target = main?.querySelector('h1');
    if (target) target.after(panel);
    else (first.closest('table,ul,ol,dl') || first).before(panel);

    let requested = new URLSearchParams(location.search).get('mine') === '1';
    function apply() {
      const selected = new Set(IW.mine());
      const matches = entries.filter(r => !r.hidden && r.keys.some(k => selected.has(k)));
      const active = requested && matches.length > 0;
      const visible = new Set(matches);
      for (const r of entries) r.el.hidden = r.hidden || (active && !visible.has(r));
      button.setAttribute('aria-pressed', String(active));
      info.textContent = !requested ? '' : active ? `내 가전과 관련된 항목 ${matches.length}개를 표시합니다.`
        : selected.size ? '가전 목록과 이름이 맞는 항목이 없어 전체를 표시합니다.'
        : '이 기기에서 읽을 수 있는 가전 목록이 없어 전체를 표시합니다.';
    }
    button.addEventListener('click', () => {
      requested = button.getAttribute('aria-pressed') !== 'true';
      apply();
    });
    window.addEventListener('storage', e => {
      if (e.key === 'iw-gear' || e.key === null) apply();
    });
    window.addEventListener('pageshow', apply);
    apply();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', outlets, {once: true});
  else outlets();
})();
