(() => {
  'use strict';

  const paths = {
    common: ['엘리베이터 반입 폭', '현관문 반입 폭', '방문 폭'],
    entrance: ['출입문 유효폭', '복도 최소 폭'],
    laundry: ['반입 폭']
  };
  const fridge = [['냉장고장 안쪽 폭', 'w'], ['냉장고장 깊이', 'd']];
  const laundry = [['설치 자리 폭', 'w']];
  const places = {
    fridge, kimchi: fridge, oven: [['오븐 칸 폭', 'w']],
    dishwasher: [['식기세척기 칸 폭', 'w']],
    washer: laundry, dryer: laundry, tower: laundry
  };
  const missing = '문이나 가전의 치수를 적으면 견줍니다';
  const object = a => a !== null && typeof a === 'object' && !Array.isArray(a);
  const text = s => typeof s === 'string' ? s.trim() : '';
  const positive = n => Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER;
  const validGap = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  const round = n => Number(n.toFixed(6));
  const mm = n => `${n} mm`;

  // 여러 곳을 잰 값에서는 가장 작은 치수를 씁니다.
  function minimum(value) {
    if (positive(value)) return value;
    if (typeof value !== 'string') return null;
    let result = null;
    for (const part of value.split(/[/／\n]/)) {
      const s = part.trim().replace(/\s*mm$/i, '').trim();
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s)) continue;
      const n = Number(s.replaceAll(',', ''));
      if (positive(n) && (result === null || n < result)) result = n;
    }
    return result;
  }

  function validGear(saved, things) {
    if (saved?.v !== 1 || !Array.isArray(saved.items)) return false;
    const ids = new Set();
    return saved.items.every(a => {
      if (!object(a) || !text(a.id) || ids.has(a.id)) return false;
      ids.add(a.id);
      return (a.k === 'etc' || things.some(t => t.k === a.k)) &&
        ['have', 'buy'].includes(a.state) && typeof a.name === 'string' &&
        a.name.length <= 40 && (a.k !== 'etc' || !!text(a.name)) &&
        typeof a.fit === 'string' && ['w', 'd', 'h'].every(k => a[k] === null || positive(a[k]));
    });
  }

  function validRooms(saved, kinds, sizes) {
    if (saved?.v !== 1 || !Array.isArray(saved.rooms)) return false;
    const ids = new Set(), keys = new Set(sizes.map(s => s.key));
    let common = 0;
    return saved.rooms.every(r => {
      if (!object(r) || !text(r.id) || ids.has(r.id) || !Object.hasOwn(kinds, r.kind) ||
          typeof r.name !== 'string' || typeof r.memo !== 'string' || !object(r.at)) return false;
      ids.add(r.id);
      if (r.kind === 'common' && ++common > 1) return false;
      return Object.entries(r.at).every(([k, v]) => keys.has(k) ? Number.isFinite(v) : typeof v === 'string');
    });
  }

  function route(items, rooms, sizes = {}) {
    const config = object(sizes) ? sizes : {};
    const value = typeof sizes === 'number' ? sizes : config.gap;
    const gap = validGap(value) ? value : 30;
    const rows = Array.isArray(config.rows) ? config.rows : [];
    const measured = [];
    for (const r of Array.isArray(rooms) ? rooms : []) {
      if (!object(r?.at)) continue;
      const room = text(r.name) || config.kinds?.[r.kind] || '';
      const specs = config.data?.[r.kind]?.rows || [];
      const names = [...(paths[r.kind] || []), ...(r.kind === 'kitchen' ?
        ['냉장고장 안쪽 폭', '냉장고장 깊이', '오븐 칸 폭', '식기세척기 칸 폭'] :
        r.kind === 'laundry' ? ['설치 자리 폭'] : [])];
      for (const name of names) {
        const key = specs.find(s => s.name === name)?.key || name;
        const n = minimum(r.at[key]);
        if (n !== null) measured.push({room, name, mm: n, path: !!paths[r.kind]?.includes(name)});
      }
      if (r.kind !== 'common' && positive(r.at.dw) && r.at.dw <= 100000) {
        measured.push({room, name: '문 폭', mm: r.at.dw, path: true});
      }
    }
    const narrowest = measured.filter(m => m.path).reduce((best, m) =>
      !best || m.mm < best.mm ? m : best, null);
    const results = (Array.isArray(items) ? items : []).filter(a =>
      object(a) && ['have', 'buy'].includes(a.state)).map(a => {
      const fit = a.fit ? rows.find(r => r?.id === a.fit && r.k === a.k) : null;
      const size = k => positive(a[k]) ? a[k] : positive(fit?.[k]) ? fit[k] : null;
      const w = size('w'), d = size('d');
      const body = w !== null && d !== null ? Math.min(w, d) : null;
      const required = body === null ? null : round(body + 2 * gap);
      const shortage = !narrowest || required === null ? null : Math.max(0, round(required - narrowest.mm));
      const status = shortage === null ? missing : shortage ? `모자람 ${mm(shortage)}` : '지나감';
      const install = [];
      for (const [name, axis] of places[a.k] || []) {
        const need = axis === 'w' ? w : d;
        const found = measured.filter(m => !m.path && m.name === name);
        if (!found.length) found.push({room: '', name, mm: null});
        for (const m of found) {
          const diff = need === null || m.mm === null ? null : round(m.mm - need);
          install.push({room: m.room, name, mm: m.mm, need, diff});
        }
      }
      const source = fit && ['w', 'd'].some(k => !positive(a[k]) && positive(fit[k]))
        ? text(fit.src) || '제품군 자료' : '';
      return {id: a.id, k: a.k, state: a.state, name: text(a.name), w, d, body, required,
        shortage, status, install, source};
    });
    return {gap, narrowest, results};
  }

  function installation(m) {
    const name = [m.room, m.name].filter(Boolean).join(' ');
    if (m.mm === null) return `${name}을 실측표에 적습니다.`;
    if (m.need === null) return `${name} ${mm(m.mm)}. 가전 치수를 적습니다.`;
    const result = m.diff < 0 ? `모자람 ${mm(-m.diff)}` : m.diff === 0 ? '몸체와 같음' : `남는 폭 ${mm(m.diff)}`;
    return `${name} ${mm(m.mm)}, 몸체 ${mm(m.need)}, ${m.name.endsWith('깊이') ? result.replace('남는 폭', '남는 깊이') : result}`;
  }

  function title(a, things) {
    const kind = things.find(t => t.k === a.k)?.t;
    return [kind, a.name].filter(Boolean).join(' · ') || '직접 더한 가전';
  }

  function csv(result, things) {
    const quote = value => {
      let s = String(value ?? '');
      if (/^[\s\uFEFF]*[=+@\-]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    };
    const narrow = result.narrowest;
    const rows = [['가전', '상태', '가장 좁은 곳', '통로 폭 (mm)', '몸체 통과 폭 (mm)',
      '한쪽 여유 (mm)', '필요한 폭 (mm)', '반입 비교', '설치 자리', '치수 출처']];
    for (const a of result.results) {
      rows.push([title(a, things), a.state === 'have' ? '보유' : '살 예정',
        narrow ? `${narrow.room} ${narrow.name}` : '', narrow?.mm, a.body, result.gap,
        a.required, a.status, a.install.map(installation).join(' / '), a.source || '가전 목록 입력값']);
    }
    return '\ufeff' + rows.map(row => row.map(quote).join(',')).join('\r\n');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {route, minimum, validGear, validRooms, installation, csv};
  }
  if (typeof document === 'undefined') return;

  const IW = window.IW;
  const $ = id => document.getElementById('cr-' + id);
  const ms = id => document.getElementById('ms-' + id);
  if (!$('root') || !ms('data') || !IW?.keep) return;
  const {data, sizes, kinds} = JSON.parse(ms('data').textContent);
  const {things, rows} = JSON.parse($('data').textContent);
  const messages = new Map();
  let items = [], rooms = [], gap = 30, selected = '', result;
  let protectedGap = false, previous = null, editing = false;

  function notice() {
    $('notice').textContent = [...messages.values()].join(' ');
  }

  function read(key, raw) {
    const label = {'iw-gear': '가전 목록', 'iw-rooms': '실측표', 'iw-carry': '반입 여유'}[key];
    messages.delete(key);
    try {
      if (raw === undefined) raw = IW.keep.get(key);
      if (raw === false) throw Error();
      const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (key === 'iw-gear') {
        if (raw != null && !validGear(saved, things)) throw Error();
        items = saved?.items || [];
      } else if (key === 'iw-rooms') {
        if (raw != null && !validRooms(saved, kinds, sizes)) throw Error();
        rooms = saved?.rooms || [];
      } else {
        if (raw != null && (saved?.v !== 1 || !validGap(saved.gap))) throw Error();
        protectedGap = false;
        gap = saved?.gap ?? 30;
      }
    } catch {
      if (key === 'iw-gear') items = [];
      if (key === 'iw-rooms') rooms = [];
      if (key === 'iw-carry') {
        protectedGap = true;
        gap = 30;
      }
      messages.set(key, `${label} 기록을 읽지 못했습니다. 원래 기록은 그대로 둡니다.` +
        (key === 'iw-carry' ? ' 이번에 바꾼 여유는 저장하지 않습니다.' : ''));
    }
  }

  function saveGap() {
    if (protectedGap) return;
    try {
      const raw = JSON.stringify({v: 1, gap});
      if (IW.keep.set('iw-carry', raw) === false) throw Error();
      const check = IW.keep.get('iw-carry');
      const saved = typeof check === 'string' ? JSON.parse(check) : check;
      if (saved?.v !== 1 || saved.gap !== gap) throw Error();
      messages.delete('save');
    } catch {
      messages.set('save', '반입 여유를 저장하지 못했습니다. 화면을 닫기 전에 결과를 내려받습니다.');
    }
    notice();
  }

  // 현재 편집 중인 칸은 저장 실패나 다른 창의 변경이 있어도 화면의 값을 우선합니다.
  function currentRooms() {
    const on = Object.keys(kinds).find(k => ms('section-' + k) && !ms('section-' + k).hidden);
    if (!on || !document.getElementById('tool').classList.contains('ms-ready')) return rooms;
    const id = ms('photos').dataset.photo?.replace(/^measure:/, '');
    const live = {id, kind: on, name: ms('name').value || kinds[on], at: {}};
    data[on].rows.forEach((s, i) => {
      const el = ms(on + '-' + i);
      if (el) live.at[s.key || s.name] = el.value;
    });
    const door = ms('size-dw');
    if (on !== 'common' && door && door.getAttribute('aria-invalid') !== 'true') {
      live.at.dw = Number(door.value);
    }
    return [...rooms.filter(r => r.id !== id && !(on === 'common' && r.kind === 'common')), live];
  }

  const editor = ms('editor');
  const observer = new MutationObserver(records => {
    if (records.some(r => [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1))) mark();
  });

  function mark() {
    observer.disconnect();
    editor.querySelectorAll('.cr-mark').forEach(el => el.remove());
    const a = result?.results.find(a => a.id === selected);
    if (a) {
      const relevant = new Set((places[a.k] || []).map(([name]) => name));
      for (const [kind, group] of Object.entries(data)) {
        group.rows.forEach((s, i) => {
          if (!paths[kind]?.includes(s.name) && !relevant.has(s.name)) return;
          const cell = ms(kind + '-' + i)?.closest('tr')?.cells[0];
          if (cell) IW.el(cell, 'span', '가전 확인', 'cr-mark');
        });
      }
      const door = ms('size-dw')?.closest('label');
      if (door) IW.el(door, 'span', '가전 확인', 'cr-mark');
    }
    observer.observe(editor, {childList: true, subtree: true});
  }

  function draw(animate) {
    const a = result.results.find(a => a.id === selected);
    if (!a) return;
    const item = things.find(t => t.k === a.k);
    const door = result.narrowest?.mm ?? 900;
    const body = a.body ?? Math.min(...(item?.box || [700, 700]).slice(0, 2));
    const sampleDoor = !result.narrowest, sampleBody = a.body === null;
    const scale = 272 / Math.max(door, body + 2 * gap);
    const half = body * scale / 2, opening = door * scale / 2, side = gap * scale;
    const l = 160 - half, r = 160 + half, dl = 160 - opening, dr = 160 + opening;
    const left = l - side, right = r + side;
    const dim = (x, end, y) => `M${x} ${y - 6}v12M${end} ${y - 6}v12M${x} ${y}H${end}`;
    const number = n => String(n).length > 9 ? n.toExponential(3) : String(n);
    const label = (x, y, s, example = false) =>
      `<text x="${x}%" y="${y}"${example ? ' class="cr-example"' : ''}>${s}</text>`;
    const move = animate && a.shortage === 0 ? ' class="cr-pass"' : '';
    const svg = $('plan');
    svg.innerHTML = `<svg width="100%" height="328" viewBox="0 0 320 328" preserveAspectRatio="none" aria-hidden="true">
      <path class="cr-dim" d="${dim(dl, dr, 40)}M${dl} 48V112M${dr} 48V112"/>
      <path class="cr-wall" d="M8 112H${dl}V128H8ZM312 112H${dr}V128H312Z"/>
      <g${move}>
        <rect class="cr-body" x="${l}" y="216" width="${2 * half}" height="56"/>
        <path class="cr-edge" d="M${l} 264H${r}"/>
        <path class="cr-space" d="M${left} 216V272H${l}M${right} 216V272H${r}"/>
      </g>
      <path class="cr-dim" d="${dim(left, l, 200)}${dim(r, right, 200)}
        M${left + side / 2} 200L80 184M${right - side / 2} 200L240 184
        M${left} 208V216M${right} 208V216${dim(l, r, 288)}"/>
      </svg>` + label(50, 24, `문틀 사이 ${number(door)} mm`, sampleDoor) +
      label(25, 152, '왼쪽 여유') + label(75, 152, '오른쪽 여유') +
      label(25, 176, `${number(gap)} mm`) + label(75, 176, `${number(gap)} mm`) +
      label(50, 316, `가전 통과 폭 ${number(body)} mm`, sampleBody);
    const name = title(a, things);
    $('chosen').textContent = name;
    $('example').textContent = sampleDoor || sampleBody
      ? '기울인 숫자는 예시입니다. 예시 치수는 결과에 쓰지 않습니다.' : '';
    $('answer').textContent = a.status;
    svg.setAttribute('aria-label', `${name}을 위에서 본 모습. 문틀 사이 ${mm(door)}${sampleDoor ? ' 예시' : ''}, 가전 통과 폭 ${mm(body)}${sampleBody ? ' 예시' : ''}, 양쪽 여유 각각 ${mm(gap)}.`);
    for (const b of $('list').querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.id === selected));
    }
    mark();
  }

  function render(animate = false) {
    result = route(items, currentRooms(), {gap, rows, data, kinds});
    const empty = !result.results.length;
    $('root').hidden = false;
    $('empty').hidden = !empty;
    $('panel').hidden = empty;
    notice();
    if (empty) {
      selected = '';
      $('list').replaceChildren();
      mark();
      return;
    }
    if (!result.results.some(a => a.id === selected)) selected = result.results[0].id;
    const m = result.narrowest;
    $('narrow').textContent = m ? `실측표에 적은 폭 가운데 가장 좁은 곳은 ${m.room} · ${m.name}이고 ${mm(m.mm)}입니다.`
      : '문이나 복도의 폭을 실측표에 적습니다.';
    $('gap-now').textContent = `한쪽 여유 ${mm(gap)}`;
    const focused = $('list').contains(document.activeElement) ? document.activeElement.dataset.id : null;
    $('list').replaceChildren();
    for (const a of result.results) {
      const tr = IW.el($('list'), 'tr', '');
      const th = IW.el(tr, 'th', '');
      th.scope = 'row';
      const b = IW.el(th, 'button', title(a, things));
      b.type = 'button';
      b.dataset.id = a.id;
      b.setAttribute('aria-controls', 'cr-plan');
      IW.el(th, 'span', a.state === 'have' ? '보유' : '살 예정');
      const cell = IW.el(tr, 'td', '');
      IW.el(cell, 'strong', a.status);
      if (a.body !== null) IW.el(cell, 'span', `몸체 ${mm(a.body)}, 여유 포함 ${mm(a.required)}`);
      if (a.source) IW.el(cell, 'span', `미입력 치수는 ${a.source}에서 가져왔습니다.`);
      for (const entry of a.install) IW.el(cell, 'span', installation(entry));
      if (focused === a.id) b.focus({preventScroll: true});
    }
    draw(animate);
  }

  function resetGap() {
    $('gap').value = gap;
    $('gap').removeAttribute('aria-invalid');
    $('error').textContent = '';
    previous = null;
    editing = false;
    $('undo').disabled = true;
    messages.delete('save');
  }

  function changeGap() {
    const el = $('gap'), next = el.valueAsNumber;
    const bad = !validGap(next) || el.validity.badInput;
    el.setAttribute('aria-invalid', String(bad));
    $('error').textContent = bad ? `0 이상의 여유를 적습니다. 현재 ${mm(gap)}로 견줍니다.` : '';
    if (bad || next === gap) return;
    if (!editing) previous = gap;
    editing = true;
    gap = next;
    $('undo').disabled = false;
    saveGap();
    render();
  }

  $('gap').addEventListener('input', changeGap);
  $('gap').addEventListener('change', changeGap);
  $('gap').addEventListener('blur', () => { editing = false; });
  $('undo').addEventListener('click', () => {
    if (previous === null) return;
    gap = previous;
    resetGap();
    saveGap();
    render();
    $('gap').focus();
  });
  $('list').addEventListener('click', e => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    selected = b.dataset.id;
    draw(true);
  });
  $('csv').addEventListener('click', () => {
    IW.save('가전 반입과 설치 자리.csv', csv(result, things), 'text/csv;charset=utf-8');
  });

  function updateRooms() {
    read('iw-rooms');
    render();
  }
  for (const event of ['input', 'change']) {
    editor.addEventListener(event, e => {
      if (e.target.matches('input,select')) updateRooms();
    });
  }
  for (const id of ['add', 'remove', 'undo', 'clear']) ms(id).addEventListener('click', updateRooms);
  ms('tabs').addEventListener('click', updateRooms);
  window.addEventListener('hashchange', updateRooms);
  window.addEventListener('storage', e => {
    if (e.key === null) {
      load();
      return;
    }
    if (!['iw-gear', 'iw-rooms', 'iw-carry'].includes(e.key)) return;
    read(e.key, e.newValue);
    if (e.key === 'iw-carry') resetGap();
    render();
  });

  function load() {
    for (const key of ['iw-gear', 'iw-rooms', 'iw-carry']) read(key);
    resetGap();
    render();
  }
  window.addEventListener('pageshow', e => { if (e.persisted) load(); });
  load();
})();
