(function () {
  'use strict';

  const KEY = 'iw-flow';
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8];
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

  function validFlow(value) {
    return object(value) && value.v === 1 && object(value.done) &&
      Object.entries(value.done).every(([key, flag]) => /^[1-8]$/.test(key) && typeof flag === 'boolean');
  }

  function progress(value) {
    if (!validFlow(value)) return null;
    const done = numbers.filter(n => value.done[n] === true);
    return { done, count: done.length, next: numbers.find(n => !value.done[n]) || null };
  }

  function change(value, n, completed) {
    if (!validFlow(value) || !numbers.includes(n) || typeof completed !== 'boolean') return null;
    const done = { ...value.done };
    if (completed) done[n] = true;
    else delete done[n];
    return { ...value, done };
  }

  function checkedCount(value) {
    if (Array.isArray(value)) {
      if (value.every(item => typeof item === 'string' && item.trim())) return new Set(value).size;
      if (value.every(object)) return value.length;
    }
    if (object(value) && Object.values(value).every(flag => typeof flag === 'boolean')) {
      return Object.values(value).filter(Boolean).length;
    }
    return null;
  }

  function listCount(value) {
    if (Array.isArray(value) && value.every(object)) return value.length;
    if (object(value) && Object.values(value).every(object)) return Object.keys(value).length;
    return null;
  }

  // null은 읽을 수 없는 모양이고 빈 글은 아직 적은 항목이 없는 경우다.
  function describe(key, value) {
    if (!object(value)) return null;
    const parts = [];
    let unknown = false;
    function add(count, label, unit) {
      if (count === null) unknown = true;
      else if (count > 0) parts.push(`${label} ${count}${unit}`);
    }
    const version = key === 'iw-start' ? 2 : 1;
    if (own(value, 'v') && value.v !== version) return '적은 것이 있습니다.';
    switch (key) {
      case 'iw-start': {
        if (!object(value.a)) return null;
        const a = value.a;
        if (own(a, 'family')) {
          if (!Array.isArray(a.family) || !a.family.every(object)) return null;
          add(a.family.length, '식구', '명');
        }
        if (own(a, 'pick')) add(checkedCount(a.pick), '꼭 할 공사', '개');
        if (!parts.length && Object.keys(a).some(k => k !== 'family' && k !== 'pick')) unknown = true;
        break;
      }
      case 'iw-gear': {
        const items = own(value, 'items') ? value.items : value.list;
        if (items === undefined) return '적은 것이 있습니다.';
        if (!Array.isArray(items) || !items.every(object)) return null;
        add(items.length, '가전', '대');
        break;
      }
      case 'iw-rooms':
        add(listCount(value.rooms), '실측표에 방', '곳');
        break;
      case 'iw-heights': {
        if (!object(value.set)) return null;
        const heights = Object.values(value.set);
        if (!heights.every(mm => Number.isFinite(mm) && mm > 0)) return null;
        add(heights.length, '정한 높이', '곳');
        break;
      }
      case 'iw-closet':
        if (!Array.isArray(value.list) || !value.list.every(object)) return null;
        add(value.list.length, '수납장', '개');
        break;
      case 'iw-picks':
        add(checkedCount(value.pick), '고른 항목', '가지');
        break;
      default:
        unknown = Object.keys(value).some(k => k !== 'v');
    }
    if (parts.length) return parts.join(', ');
    return unknown ? '적은 것이 있습니다.' : '';
  }

  // 같은 기록도 뒤의 걸음에서 다시 참고할 수 있다.
  const sources = [
    ['iw-start', 'iw-gear'],
    ['iw-start'],
    ['iw-rooms', 'iw-heights'],
    ['iw-closet', 'iw-lamp', 'iw-picks'],
    ['iw-plan', 'iw-stuff'],
    ['iw-gear', 'iw-plan', 'iw-stuff'],
    ['iw-gear', 'iw-lamp'],
    ['iw-check']
  ];
  const labels = {
    'iw-start': '사전 조사', 'iw-gear': '가전 목록', 'iw-rooms': '실측표',
    'iw-heights': '높이', 'iw-closet': '수납장', 'iw-lamp': '조명',
    'iw-picks': '비교 목록', 'iw-plan': '공사 일정', 'iw-stuff': '자재 수량',
    'iw-check': '잔금 전 확인표'
  };

  function summaries(records) {
    return sources.map(keys => {
      const parts = [];
      for (const key of keys) {
        if (!own(records, key)) continue;
        const text = describe(key, records[key]);
        if (text) parts.push(text === '적은 것이 있습니다.' ? `${labels[key]}에 적은 것이 있습니다.` : text);
      }
      return parts.join(' · ');
    });
  }

  const api = { validFlow, progress, change, checkedCount, describe, summaries };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  function init() {
    const page = document.querySelector('.fl-page');
    const strips = document.querySelectorAll('.fl-strip');
    if (!page && !strips.length) return;
    const iw = typeof IW !== 'undefined' ? IW : window.IW;
    if (iw) iw.flow = api;
    const keep = iw && iw.keep;
    const alerts = document.querySelectorAll('.fl-alert');
    const buttons = document.querySelectorAll('[data-flow-done]');
    const byId = id => document.getElementById(id);
    let state = null;
    let records = [];
    let reading = '';
    let saving = '';

    function notice() {
      const text = [reading, saving].filter(Boolean).join(' ');
      for (const el of alerts) {
        el.textContent = text;
        el.hidden = !text;
      }
    }

    function read(key) {
      if (!keep || typeof keep.get !== 'function') throw new Error('storage');
      const raw = keep.get(key);
      if (raw === null || raw === undefined || raw === '') return undefined;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    }

    function readFlow() {
      const value = read(KEY);
      if (value === undefined) return { v: 1, done: {} };
      if (!validFlow(value)) throw new Error('shape');
      return value;
    }

    function render() {
      const result = progress(state);
      const count = result ? `${result.count}걸음을 마쳤습니다. 전체 8걸음입니다.` : '완료 기록을 확인할 수 없습니다.';
      document.querySelectorAll('[data-flow-step]').forEach(el => {
        el.classList.toggle('fl-complete', !!result && result.done.includes(Number(el.dataset.flowStep)));
      });
      document.querySelectorAll('.fl-meter').forEach(el => el.setAttribute('aria-label', count));
      if (!page) return;
      byId('fl-count').textContent = count;
      const resume = byId('fl-continue');
      const finished = !!result && result.next === null;
      resume.hidden = finished;
      byId('fl-finished').hidden = !finished;
      if (!finished) {
        const n = result ? result.next : 1;
        const first = byId(`flow-${n}`).querySelector('.fl-links a');
        resume.setAttribute('href', first.getAttribute('href'));
        resume.querySelector('b').textContent = `${n} ${first.textContent}`;
      }
      for (const button of buttons) {
        const n = Number(button.dataset.flowDone);
        const completed = !!result && result.done.includes(n);
        const item = byId(`flow-${n}`);
        const name = item.querySelector('h2').textContent.trim();
        const action = completed ? '완료 표시 되돌리기' : '끝냈다고 표시';
        item.classList.toggle('fl-complete', completed);
        button.hidden = false;
        button.disabled = !result;
        button.setAttribute('aria-pressed', String(completed));
        button.setAttribute('aria-label', `${name} ${action}`);
        button.textContent = action;
        const record = item.querySelector('[data-flow-record]');
        const text = records[n - 1] || '아직 불러올 기록이 없습니다.';
        record.textContent = text;
        record.hidden = false;
        page.querySelector(`[data-flow-print="${n}"]`).textContent = text;
        page.querySelector(`[data-flow-state="${n}"]`).textContent = result ? (completed ? '완료' : '미완료') : '확인 불가';
      }
      const doneNames = result ? result.done.map(n => byId(`flow-${n}`).querySelector('h2').textContent.trim()) : [];
      byId('fl-house-desc').textContent = doneNames.length ? `색이 든 걸음은 ${doneNames.join(', ')}입니다.` : count;
    }

    function refresh() {
      const warnings = [];
      try {
        state = readFlow();
      } catch {
        state = null;
        warnings.push('완료 기록을 읽을 수 없어 기존 기록을 그대로 두었습니다. 브라우저의 저장 설정과 기록을 확인합니다.');
      }
      if (page) {
        const data = {};
        const invalid = [];
        for (const key of Object.keys(labels)) {
          try {
            const value = read(key);
            if (value === undefined) continue;
            if (describe(key, value) === null) invalid.push(labels[key]);
            else data[key] = value;
          } catch {
            invalid.push(labels[key]);
          }
        }
        records = summaries(data);
        if (invalid.length) warnings.push(`${invalid.join(', ')} 기록을 읽을 수 없어 그대로 두었습니다.`);
      }
      reading = warnings.join(' ');
      render();
      notice();
    }

    function mark(button) {
      if (!state) return;
      const n = Number(button.dataset.flowDone);
      const completed = button.getAttribute('aria-pressed') !== 'true';
      saving = '';
      let latest;
      try {
        latest = readFlow();
      } catch {
        refresh();
        return;
      }
      const next = change(latest, n, completed);
      try {
        if (!next || keep.set(KEY, JSON.stringify(next)) === false) throw new Error('write');
        const saved = read(KEY);
        if (!validFlow(saved) || numbers.some(i => !!saved.done[i] !== !!next.done[i])) throw new Error('verify');
        state = saved;
      } catch {
        saving = '완료 표시를 저장하지 못했습니다. 브라우저의 저장 공간과 설정을 확인합니다.';
        refresh();
        return;
      }
      render();
      notice();
    }

    function download() {
      const lines = ['한 걸음씩', byId('fl-count').textContent, ''];
      for (const n of numbers) {
        const item = byId(`flow-${n}`);
        const status = page.querySelector(`[data-flow-state="${n}"]`).textContent;
        lines.push(`${item.querySelector('h2').textContent.trim()} (${status})`,
          item.querySelector('p').textContent, item.querySelector('[data-flow-record]').textContent, '');
      }
      try {
        if (typeof iw.save !== 'function' || iw.save('한 걸음씩 진행표.txt', lines.join('\r\n'), 'text/plain;charset=utf-8') === false) {
          throw new Error('download');
        }
        saving = '';
      } catch {
        saving = '진행표를 내려받지 못했습니다. 브라우저의 다운로드 설정을 확인합니다.';
      }
      notice();
    }

    if (page) {
      buttons.forEach(button => button.addEventListener('click', () => mark(button)));
      page.querySelector('.fl-actions').hidden = false;
      byId('fl-save').addEventListener('click', download);
      byId('fl-print').addEventListener('click', () => window.print());
      window.addEventListener('beforeprint', refresh);
    }
    window.addEventListener('storage', event => {
      if (event.key === null || event.key === KEY || (page && own(labels, event.key))) {
        saving = '';
        refresh();
      }
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted) refresh();
    });
    refresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
