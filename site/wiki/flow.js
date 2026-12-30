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
    const versions = key === 'iw-start' ? [2, 3, 4, 5] : [1];
    if (own(value, 'v') && !versions.includes(value.v)) return '적은 것이 있습니다.';
    switch (key) {
      case 'iw-start': {
        if (!object(value.a)) return null;
        const a = value.a;
        if (own(a, 'family')) {
          if (!Array.isArray(a.family) || !a.family.every(object)) return null;
          add(a.family.length, '식구', '명');
        }
        if ([3, 4, 5].includes(value.v)) {
          if (!Array.isArray(value.on) || !value.on.every(k => typeof k === 'string' && k.trim())) return null;
          parts.push(`선택 공사 ${value.on.length}개`);
        } else if (own(a, 'pick')) {
          add(checkedCount(a.pick), '꼭 할 공사', '개');
        }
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

  // 같은 기록도 뒤의 단계에서 다시 참고할 수 있다.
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
    const catalog = page ? JSON.parse(byId('fl-data').textContent) : null;
    const items = page ? [...page.querySelectorAll('[data-flow-item]')] : [];
    const exchanges = items.map(item => JSON.parse(item.dataset.exchanges));
    const trade = page && page.querySelector('.fl-trade');
    let shownStep = 0;
    let shownWay = '';
    let hovered = null;
    let focused = null;

    function element(tag, text, className) {
      const el = document.createElement(tag);
      if (text !== undefined) el.textContent = text;
      if (className) el.className = className;
      return el;
    }

    function link(href, text, label) {
      const a = element('a', text);
      a.setAttribute('href', href);
      if (label) a.setAttribute('aria-label', label);
      return a;
    }

    function drawExchange(n) {
      const way = document.documentElement.dataset.way;
      if (shownStep === n && shownWay === way) return;
      shownStep = n;
      shownWay = way;
      const item = items[n - 1];
      const name = item.querySelector('h2').textContent;
      const [turn, self] = JSON.parse(item.dataset.brief);
      trade.querySelector('summary').textContent = way === 'self' ? self :
        way === 'turn' ? turn : `업체나 기술자와 ${exchanges[n - 1][0]} 확인`;
      byId('fl-trade-title').textContent = name;
      page.querySelectorAll('[data-exchange]').forEach(el => {
        el.textContent = exchanges[n - 1][Number(el.dataset.exchange)];
      });
    }

    function visibleStep() {
      const active = hovered || focused;
      if (active && active.getBoundingClientRect().bottom > 76 && active.getBoundingClientRect().top < innerHeight) {
        drawExchange(Number(active.dataset.flowItem));
        return;
      }
      const edge = window.innerHeight * 0.4;
      let n = 0;
      for (const item of items) {
        if (item.getBoundingClientRect().top > edge) break;
        n = Number(item.dataset.flowItem);
      }
      const result = progress(state);
      drawExchange(n || (result ? result.next || 8 : 1));
    }

    function highlight() {
      const active = hovered || focused;
      page.querySelectorAll('[data-flow-step]').forEach(el => {
        el.classList.toggle('fl-highlight', !!active && el.dataset.flowStep === active.dataset.flowItem);
      });
      visibleStep();
    }

    function drawWorks(container, rows, kinds) {
      const fragment = document.createDocumentFragment();
      const groups = new Map(Object.entries(catalog.groups).map(([k, name]) => [k, { name, rows: [] }]));
      for (const row of rows) {
        if (!groups.has(row.group)) groups.set(row.group, { name: row.group, rows: [] });
        groups.get(row.group).rows.push(row);
      }
      for (const group of groups.values()) {
        if (!group.rows.length) continue;
        const section = element('section', undefined, 'fl-group');
        const list = element('ul');
        section.append(element('h3', group.name), list);
        for (const row of group.rows) {
          const item = element('li');
          const name = element('span', row.t, 'fl-work-name');
          if (object(kinds) && own(kinds, row.k) && typeof kinds[row.k] === 'string' && kinds[row.k]) {
            name.append(element('small', ` · ${kinds[row.k]}`));
          }
          const links = element('span', undefined, 'fl-work-links');
          links.append(
            link(row.href, '판단 기준', `${row.t} 판단 기준`),
            link(`step-${row.node}.html`, '공정 안내', `${row.t} 공정 안내`)
          );
          item.append(name, links);
          list.append(item);
        }
        fragment.append(section);
      }
      container.replaceChildren(fragment);
    }

    function drawNodes(rows) {
      const nodes = new Map();
      for (const row of rows) {
        if (!nodes.has(row.node)) nodes.set(row.node, []);
        nodes.get(row.node).push(row.t);
      }
      page.querySelectorAll('[data-flow-nodes]').forEach(nav => {
        nav.replaceChildren();
        nav.hidden = !nodes.size;
        if (!nodes.size) return;
        nav.append(element('strong', '고른 공사의 공정 안내'));
        for (const [node, names] of nodes) {
          nav.append(link(`step-${node}.html`, names.join(' · ')));
        }
      });
    }

    function drawMoney(a) {
      const names = {
        kitchen: '주방', bath: '욕실', floor: '바닥', window: '창호',
        store: '수납', light: '조명', demo: '철거', etc: '기타'
      };
      const budget = byId('fl-budget');
      const list = byId('fl-money');
      budget.hidden = true;
      list.replaceChildren();
      if (!a || !object(a.money) || !Object.keys(a.money).length) return;
      const money = iw.survey.money(a);
      for (const item of money.items) {
        if (!own(names, item.k) || !own(a.money, item.k) || !Number.isFinite(item.v)) continue;
        const row = element('li');
        const top = element('div', undefined, 'fl-money-label');
        const pct = Number.isFinite(item.pct) ? Math.max(0, item.pct) : null;
        const ratio = pct === null ? '' : ` · ${Math.round(pct * 10) / 10}%`;
        top.append(element('span', names[item.k]), element('span', iw.survey.won(item.v) + ratio));
        row.append(top);
        if (pct !== null) {
          const track = element('span', undefined, 'fl-money-track');
          const fill = element('span');
          track.setAttribute('aria-hidden', 'true');
          fill.style.width = `${Math.min(100, pct)}%`;
          track.append(fill);
          row.append(track);
        }
        list.append(row);
      }
      budget.hidden = !list.childElementCount;
    }

    function drawPending(saved) {
      byId('fl-pending').hidden = !saved;
      if (!saved) return;
      const {a, on} = saved;
      const cards = iw.survey.checks(a, on, catalog.works);
      const checked = cards.filter(({key}) => ['ok', 'drop'].includes(a.fit[key])).length;
      const items = iw.survey.specs(a, on, catalog.items, catalog.fit, catalog.works)
        .map(item => ({...item, done: !item.check && !!a.spec[item.key]?.done}))
        .filter(item => !item.drop || item.check || item.done);
      const decided = items.filter(item => item.done).length;
      byId('fl-fit').textContent = `${cards.length}건 중 ${checked}건 확인`;
      byId('fl-spec').textContent = `${items.length}개 중 ${decided}개 정함`;
    }

    function drawConditions(saved) {
      const old = !!saved && [1, 2].includes(saved.v);
      const currentRecord = !old && saved ? iw.survey.upgrade(saved) : null;
      if (saved && !old && !currentRecord) throw new Error();
      const hasRecord = !!currentRecord;
      const a = currentRecord?.a;
      drawPending(currentRecord);
      const current = iw.way.get();
      const way = ['turn', 'self'].includes(current) ? current :
        (a && ['turn', 'self'].includes(a.way) ? a.way : '');
      const root = document.documentElement;
      if (way) root.dataset.way = way;
      else delete root.dataset.way;
      byId('fl-way').hidden = !!way;
      const line = hasRecord ? iw.survey.line({ ...a, way }, saved.on.length) :
        [old ? '예전에 적은 답이 있어요. 사전 조사를 한 번 열면 안내서에 이어서 쓸 수 있어요' :
          '우리 집 조건을 알려 주시면 안내서를 맞춰 드려요'];
      // 예산과 비율이 함께 있으면 매매가를 알 수 있어 인쇄에서는 비율을 뺀다
      byId('fl-line').replaceChildren(...line.map((text, i) =>
        element('span', (i ? ' · ' : '') + text, text.startsWith('매매가') ? 'fl-ratio' : '')));
      byId('fl-edit').textContent = hasRecord ? '조건 수정' : old ? '이어서 답하기' : '사전 조사 시작하기';
      byId('fl-invite').hidden = hasRecord;
      byId('fl-pick').hidden = !hasRecord;
      byId('fl-schedule').hidden = !hasRecord;
      const selected = byId('fl-selected');
      const excluded = byId('fl-excluded');
      const rest = byId('fl-rest');
      selected.hidden = !hasRecord;
      const on = new Set(hasRecord ? saved.on : []);
      const active = catalog.works.filter(row => on.has(row.k));
      const inactive = hasRecord ? catalog.works.filter(row => !on.has(row.k)) : [];
      drawWorks(selected, active, a && a.kind);
      if (hasRecord && !active.length) {
        selected.append(element('p', '아직 고른 공사가 없습니다.'));
      }
      excluded.hidden = !inactive.length;
      if (excluded.hidden) excluded.open = false;
      byId('fl-excluded-title').textContent = `이번에 제외함 ${inactive.length}개`;
      drawWorks(rest, inactive, null);
      drawNodes(active);
      drawMoney(a);
    }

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
      const count = result ? `진행률 ${result.count} / 8 완료` : '완료 기록을 확인할 수 없습니다.';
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
        const first = [...byId(`flow-${n}`).querySelectorAll('.fl-links a')].find(a => a.getClientRects().length) ||
          byId(`flow-${n}`).querySelector('.fl-links a');
        resume.setAttribute('href', first.getAttribute('href'));
        resume.querySelector('b').textContent = first.textContent;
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
      byId('fl-house-desc').textContent = doneNames.length ? `완료한 단계는 ${doneNames.join(', ')}입니다.` : count;
      visibleStep();
    }

    function refresh() {
      const warnings = [];
      try {
        state = readFlow();
      } catch {
        state = null;
        warnings.push('완료 기록을 읽을 수 없어 기존 기록을 그대로 두었습니다. 브라우저의 저장 설정을 확인해 주세요.');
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
        try {
          drawConditions(data['iw-start']);
        } catch {
          drawConditions(null);
          if (!invalid.includes(labels['iw-start'])) invalid.push(labels['iw-start']);
        }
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
        saving = '완료 표시를 저장하지 못했습니다. 브라우저의 저장 공간과 설정을 확인해 주세요.';
        refresh();
        return;
      }
      render();
      notice();
    }

    function download() {
      const lines = ['내 공사 로드맵', byId('fl-count').textContent, ''];
      for (const n of numbers) {
        const item = byId(`flow-${n}`);
        const status = page.querySelector(`[data-flow-state="${n}"]`).textContent;
        lines.push(`${item.querySelector('h2').textContent.trim()} (${status})`,
          item.querySelector('p').textContent, item.querySelector('[data-flow-record]').textContent, '');
      }
      try {
        if (typeof iw.save !== 'function' || iw.save('내 공사 로드맵 진행표.txt', lines.join('\r\n'), 'text/plain;charset=utf-8') === false) {
          throw new Error('download');
        }
        saving = '';
      } catch {
        saving = '진행표를 내려받지 못했습니다. 브라우저의 다운로드 설정을 확인해 주세요.';
      }
      notice();
    }

    if (page) {
      const wide = window.matchMedia('(min-width:56.25em)');
      trade.open = wide.matches;
      wide.addEventListener('change', () => { trade.open = wide.matches; });
      buttons.forEach(button => button.addEventListener('click', () => mark(button)));
      page.querySelector('.fl-actions').hidden = false;
      byId('fl-save').addEventListener('click', download);
      byId('fl-print').addEventListener('click', () => window.print());
      page.querySelectorAll('[data-set-way]').forEach(button => {
        button.addEventListener('click', () => {
          iw.way.set(button.dataset.setWay);
          byId('fl-edit').focus({ preventScroll: true });
        });
      });
      document.addEventListener('iw-way', refresh);
      document.addEventListener('iw-start', refresh);
      window.addEventListener('beforeprint', refresh);
      window.addEventListener('scroll', visibleStep, { passive: true });
      window.addEventListener('resize', visibleStep);
      items.forEach(item => {
        item.addEventListener('mouseenter', () => { hovered = item; highlight(); });
        item.addEventListener('mouseleave', () => { hovered = null; highlight(); });
        item.addEventListener('focusin', () => { focused = item; hovered = null; highlight(); });
        // 안내 그림으로 초점이 갈 때는 보던 단계를 그대로 둔다
        item.addEventListener('focusout', event => {
          if (event.relatedTarget?.closest('.fl-trade')) return;
          focused = null;
          highlight();
        });
      });
    }
    window.addEventListener('storage', event => {
      if (event.key === null || event.key === KEY || (page && (event.key === 'iw-way' || own(labels, event.key)))) {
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
