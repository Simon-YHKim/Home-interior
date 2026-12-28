(function () {
  'use strict';

  const DAY = 86400000;
  const iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const weekday = n => new Date(n * DAY).getUTCDay();
  const at = date => Date.parse(date + 'T00:00:00Z') / DAY;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function day(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    if (y < 1900 || y > 2100) return null;
    const n = Date.UTC(y, m - 1, d) / DAY;
    return iso(n) === value ? n : null;
  }

  function number(value, min, fallback) {
    if (typeof value === 'string' && /^\d+$/.test(value)) value = Number(value);
    return Number.isInteger(value) && value >= min && value <= 365 ? value : fallback;
  }

  function duration(t, size, data) {
    return Math.max(1, Math.round(t.d * (data.sizes[size]?.[1] ?? 1)));
  }

  function calendar(s, data) {
    const extra = new Set((s.extra || []).map(day).filter(n => n !== null));
    const cache = new Map();

    function rest(n) {
      if (!cache.has(n)) {
        const w = weekday(n);
        cache.set(n, Boolean(extra.has(n) ||
          (s.sat !== false && w === 6) || (s.sun !== false && w === 0) ||
          (s.holiday !== false && data.off.days[iso(n)])));
      }
      return cache.get(n);
    }

    function canWork(n, task) {
      return !extra.has(n) && (!rest(n) || (s.quiet && !task.noise));
    }

    function next(n, task, step = 1) {
      while (!canWork(n, task)) n += step;
      return n;
    }

    return {rest, canWork, next};
  }

  function schedule(s, data) {
    const warnings = new Set();
    const tasks = new Map(data.tasks.map(t => [t.k, t]));
    const enabled = k => Boolean(s.on?.[k] ?? tasks.get(k)?.on);
    const spare = number(s.spare, 0, data.spare);
    const base = day(s.date);
    const {rest, canWork} = calendar(s, data);
    const order = [];
    const visiting = new Set();
    const resolved = new Map();

    // 하지 않는 공정은 건너뛰고 앞 공정의 대기 시간을 이어받습니다.
    function visit(k) {
      if (resolved.has(k)) return resolved.get(k);
      const t = tasks.get(k);
      if (!t) {
        warnings.add(`앞 공정 ${k}의 자료가 없어 건너뛰었습니다.`);
        return new Map();
      }
      if (visiting.has(k)) {
        warnings.add(`${t.t} 공정의 앞뒤 순서를 확인하세요.`);
        return new Map();
      }
      visiting.add(k);
      const deps = new Map();
      const lag = t.lag || {};
      for (const key of new Set([...(t.dep || []), ...Object.keys(lag)])) {
        for (const [prev, inherited] of visit(key)) {
          const wait = prev === key ? (lag[key] || 0) : inherited;
          deps.set(prev, Math.max(deps.get(prev) || 0, wait));
        }
      }
      visiting.delete(k);
      let result = deps;
      if (enabled(k)) {
        order.push({t, deps,
          days: number(s.days?.[k], 1, duration(t, s.size ?? 1, data)),
          pin: day(s.from?.[k])});
        result = new Map([[k, 0]]);
      }
      resolved.set(k, result);
      return result;
    }

    for (const t of data.tasks) if (enabled(t.k)) visit(t.k);
    if (base === null || !order.length) {
      warnings.add(base === null ? '기준 날짜를 확인하세요.' : '할 공정을 하나 이상 고르세요.');
      return {start: null, end: null, move: null, total: 0, work: 0,
        rows: [], todo: [], off: [], warnings: [...warnings]};
    }

    function run(anchor, limit = Infinity, respectPins = false) {
      const rows = new Map();
      const notes = [];
      let start = Infinity;
      let end = -Infinity;
      let busy = -Infinity;
      let previous = null;

      for (const {t, deps, days, pin} of order) {
        const serial = s.single !== false && !t.side;
        let ready = serial ? Math.max(anchor, busy + 1) : anchor;
        for (const [key, lag] of deps) {
          ready = Math.max(ready, rows.get(key).end + lag + 1);
        }
        let n = pin ?? ready;
        const slots = [];
        while (slots.length < days) {
          if (n > limit) return null;
          if (canWork(n, t)) slots.push(n);
          n++;
        }
        const a = slots[0];
        const b = slots[slots.length - 1];
        if (respectPins && a < ready) return null;
        const row = {...t, start: a, end: b, days, slots, issues: []};

        function warn(message, other) {
          row.issues.push(message);
          if (other) other.issues.push(message);
          notes.push(message);
        }

        if (pin !== null && limit === Infinity) {
          if (a !== pin) notes.push(`${t.t} 시작일이 쉬는 날이라 ${iso(a)}에 시작합니다.`);
          for (const [key, lag] of deps) {
            const prev = rows.get(key);
            if (a >= prev.end + lag + 1) continue;
            const wait = lag ? `마치고 ${lag}일을 비워야 합니다.` : '먼저 마쳐야 합니다.';
            warn(`${t.t} 시작일이 이릅니다. ${prev.t} 공정을 ${wait}`, prev);
          }
          if (serial && a <= busy && !row.issues.length) {
            warn(`${previous.t} 공정이 끝나기 전에 ${t.t} 공정이 시작합니다.`, previous);
          }
          if (s.base !== 'move' && a < anchor) {
            warn(`${t.t} 공정이 정한 착공일보다 먼저 시작합니다.`);
          }
        }
        rows.set(t.k, row);
        if (serial && b > busy) {
          busy = b;
          previous = row;
        }
        start = Math.min(start, a);
        end = Math.max(end, b);
      }
      return {rows, start, end, notes};
    }

    let anchor = base;
    if (s.base === 'move') {
      const latest = base - spare - 1;
      const earliest = base - 400;
      let upper = latest;
      for (const item of order) {
        if (item.pin !== null) upper = Math.min(upper, item.pin);
      }
      // 고정한 날짜와 앞 공정의 순서를 함께 지킬 수 있는 가장 늦은 착공일입니다.
      function findStart(respectPins) {
        let lo = earliest;
        let hi = upper;
        let found = null;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (run(mid, latest, respectPins)) {
            found = mid;
            lo = mid + 1;
          } else hi = mid - 1;
        }
        return found;
      }
      anchor = findStart(true) ?? findStart(false);
      if (anchor === null) {
        anchor = Math.min(earliest, upper);
        warnings.add('입주일 전 400일 안에서 맞는 착공일을 찾지 못했습니다. 일수와 고정한 날짜를 확인하세요.');
      }
    }

    const result = run(anchor);
    const {start, end} = result;
    const move = end + spare + 1;
    result.notes.forEach(note => warnings.add(note));
    if (s.base === 'move' && move > base) {
      warnings.add(`입주할 수 있는 날이 정한 입주일보다 ${move - base}일 늦습니다.`);
    }
    const firstYear = new Date(Math.min(base, start) * DAY).getUTCFullYear();
    const lastYear = new Date(Math.max(base, move) * DAY).getUTCFullYear();
    if (firstYear < 2026) warnings.add('2025년까지는 공휴일 자료가 없습니다. 쉬는 날을 직접 넣어 주세요.');
    if (firstYear <= 2030 && lastYear > data.off.sure && data.off.sure < 2030) {
      warnings.add(`${data.off.sure + 1}년부터 2030년까지의 공휴일은 계산한 날짜라 나중에 바뀔 수 있습니다.`);
    }
    if (lastYear >= 2031) warnings.add('2031년부터는 공휴일 자료가 없습니다. 쉬는 날을 직접 넣어 주세요.');

    const work = new Set();
    const rows = [];
    for (const t of data.tasks) {
      const row = result.rows.get(t.k);
      if (!row) continue;
      row.slots.forEach(n => work.add(n));
      rows.push({...row, start: iso(row.start), end: iso(row.end),
        slots: row.slots.map(n => n - start)});
    }
    const off = [];
    for (let n = start; n <= end; n++) if (rest(n)) off.push(n - start);

    const todo = [];
    for (const item of [...data.pre, ...data.orders]) {
      if (item.on === 'expand' ? !s.expand : item.on && !result.rows.has(item.on)) continue;
      const need = result.rows.get(item.need);
      const days = number(s.lead?.[item.k], 0, item.days ?? item.before);
      todo.push({...item, days, date: iso((need ? need.start : start) - days),
        needName: need ? need.t : '착공', done: Boolean(s.done?.[item.k])});
    }
    todo.sort((a, b) => a.date.localeCompare(b.date));
    return {start: iso(start), end: iso(end), move: iso(move),
      total: end - start + 1, work: work.size, rows, todo, off, warnings: [...warnings]};
  }

  function moveTask(s, data, key, dayDelta, plan = schedule(s, data)) {
    const row = plan.rows.find(r => r.k === key);
    if (!row || !Number.isSafeInteger(dayDelta) || !dayDelta) return {...s};
    const target = at(row.start) + dayDelta;
    if (target < at('1900-01-01') || target > at('2100-12-31')) return {...s};
    const date = iso(calendar(s, data).next(target, row));
    if (day(date) === null) return {...s};
    return {...s, from: {...s.from, [key]: date}};
  }

  // 양 끝은 달력 날짜로 옮기고, 그 사이에 실제로 일하는 날만 셉니다.
  function resizeTask(s, data, key, side, dayDelta, plan = schedule(s, data)) {
    const row = plan.rows.find(r => r.k === key);
    if (!row || !['left', 'right'].includes(side) || !Number.isSafeInteger(dayDelta) || !dayDelta) return {...s};
    const cal = calendar(s, data);
    const left = side === 'left';
    const a = at(row.start);
    const b = at(row.end);
    const target = (left ? a : b) + dayDelta;
    if (target < at('1900-01-01') || target > at('2100-12-31')) return {...s};
    const edge = cal.next(target, row);
    const step = left ? -1 : 1;
    const stop = left ? Math.min(edge, b) : Math.max(edge, a);
    let n = left ? b : a;
    let days = 1;
    while (n !== stop && days < 365) {
      n = cal.next(n + step, row, step);
      days++;
    }
    const next = {...s, days: {...s.days, [key]: days}};
    if (left || (s.base === 'move' && !s.from?.[key])) {
      const date = iso(left ? n : a);
      if (day(date) === null) return {...s};
      next.from = {...s.from, [key]: date};
    }
    return next;
  }

  function init() {
    const root = document.getElementById('tool');
    if (!root || root.dataset.planReady) return;
    root.dataset.planReady = '1';
    const $ = id => document.getElementById('p-' + id);
    const data = JSON.parse($('data').textContent);
    const prep = [...data.pre, ...data.orders];
    const today = () => {
      const now = new Date();
      return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY;
    };
    const first = today() + 60;
    const defaults = {
      v: 1, size: 1, mode: 'turnkey', base: 'start',
      date: iso(first + ((8 - weekday(first)) % 7 || 7)),
      expand: false, sat: true, sun: true, holiday: true,
      quiet: false, single: true, spare: data.spare, extra: [],
      on: Object.fromEntries(data.tasks.map(t => [t.k, Boolean(t.on)])),
      days: {}, from: {}, lead: {}, done: {}, memo: {}
    };
    const key = 'iw-plan';
    const failed = '이 브라우저에는 저장하지 못했습니다. 닫기 전에 표를 내려받으세요.';
    let s = defaults;
    let broken = false;
    let last = null;
    let writable = true;
    let deferred = null;
    let plan;
    let axisKey = '';
    let survey = {};
    let group = null;
    const history = [];

    function write(el, value) {
      const text = String(value);
      if (el.textContent !== text) el.textContent = text;
    }

    function read(name) {
      const raw = IW.keep.get(name);
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    }

    function valid(saved) {
      const bool = v => typeof v === 'boolean';
      const map = (obj, test) => obj && typeof obj === 'object' &&
        !Array.isArray(obj) && Object.values(obj).every(test);
      return saved && saved.v === 1 && Number.isInteger(saved.size) && Boolean(data.sizes[saved.size]) &&
        ['turnkey', 'direct'].includes(saved.mode) && ['start', 'move'].includes(saved.base) &&
        day(saved.date) !== null &&
        ['expand', 'sat', 'sun', 'holiday', 'quiet', 'single'].every(k => bool(saved[k])) &&
        number(saved.spare, 0, null) !== null && Array.isArray(saved.extra) &&
        saved.extra.every(v => day(v) !== null) && map(saved.on, bool) && map(saved.done, bool) &&
        map(saved.days, v => number(v, 1, null) !== null) &&
        map(saved.lead, v => number(v, 0, null) !== null) && map(saved.from, v => day(v) !== null) &&
        (saved.memo === undefined || map(saved.memo, v => typeof v === 'string' && v.length <= 300));
    }

    const conflict = '다른 창에서 일정이 바뀌어 새 일정을 표시합니다.';

    function load() {
      if (broken) return false;
      try {
        const value = IW.keep.get(key);
        writable = value !== false;
        if (!writable) {
          write($('status'), failed);
          return false;
        }
        const raw = value == null ? null : typeof value === 'string' ? value : JSON.stringify(value);
        if (raw === last) return false;
        const saved = raw === null ? defaults : JSON.parse(raw);
        if (!valid(saved)) throw new Error();
        s = {...defaults, ...saved, on: {...defaults.on, ...saved.on},
          extra: [...new Set(saved.extra)].sort()};
        last = raw;
      } catch {
        broken = true;
        write($('status'), '저장된 자료를 읽을 수 없어 새로 시작합니다. 기존 자료는 그대로 둡니다. ' + failed);
        return false;
      }
      history.length = 0;
      group = null;
      $('undo').disabled = true;
      write($('feedback'), '');
      write($('status'), drag ? conflict : '');
      finishDrag(true);
      return true;
    }

    function redraw() {
      const input = document.activeElement;
      deferred = input && (input.dataset?.field || input === $('memo')) &&
        input.type !== 'checkbox' && input.tagName !== 'SELECT' ? {input, value: input.value} : null;
      syncFields();
      drawExtra();
      render();
      if (dialog.open && opener) {
        if (rowFor(opener.dataset.task)) openTask(opener);
        else dialog.close();
      }
    }

    function refresh() {
      if (load()) redraw();
    }

    function save() {
      if (broken || !writable) return;
      try {
        const raw = JSON.stringify(s);
        if (IW.keep.set(key, raw)) {
          last = raw;
          write($('status'), '');
        } else write($('status'), failed);
      } catch {
        write($('status'), failed);
      }
    }

    // 이전 화면에서 실제로 바꾼 칸과 쉬는 날만 새 기록에 반영합니다.
    function merge(previous, next) {
      const result = {...s};
      for (const field of Object.keys(next)) {
        const a = previous[field];
        const b = next[field];
        if (a === b) continue;
        if (field === 'extra') {
          const dates = new Set(s.extra);
          for (const date of a) if (!b.includes(date)) dates.delete(date);
          for (const date of b) if (!a.includes(date)) dates.add(date);
          result.extra = [...dates].sort();
        } else if (typeof b === 'object') {
          const map = {...s[field]};
          for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
            if (a[k] === b[k]) continue;
            if (b[k] === undefined) delete map[k];
            else map[k] = b[k];
          }
          result[field] = map;
        } else result[field] = b;
      }
      return result;
    }

    function commit(next, input = null, task = null) {
      const previous = s;
      const changed = load();
      if (changed) {
        if (task && !s.on[task]) {
          redraw();
          write($('status'), conflict);
          return;
        }
        next = merge(previous, next);
      }
      if (JSON.stringify(next) !== JSON.stringify(s)) {
        if (!input || group !== input) {
          history.push(s);
          if (history.length > 20) history.shift();
        }
        group = input;
        s = next;
        $('undo').disabled = false;
        save();
        if (!changed && input !== $('memo')) render();
      }
      if (changed) redraw();
    }

    function error(input, message) {
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      write(document.getElementById(input.id + '-error'), message);
    }

    function syncFields(only = null) {
      for (const input of only ? [only] : root.querySelectorAll('[data-field]')) {
        const {field, key: k} = input.dataset;
        if (field === 'extraDate' || input === deferred?.input) continue;
        let value = k ? s[field][k] : s[field];
        if (field === 'days') value ??= duration(data.tasks.find(t => t.k === k), s.size, data);
        if (field === 'lead') value ??= Number(input.placeholder);
        if (input.type === 'checkbox') input.checked = Boolean(value);
        else input.value = value ?? '';
        if (input.hasAttribute('aria-describedby')) error(input, '');
      }
    }

    for (const item of prep) $('lead-' + item.k).placeholder = String(item.days ?? item.before);
    $('spare').placeholder = String(data.spare);

    function surveyButton() {
      const date = survey[s.base];
      $('survey').hidden = day(date) === null || date === s.date;
      write($('survey-date'), $('survey').hidden ? '' : date);
    }

    function readSurvey() {
      try { survey = read('iw-start')?.a || {}; }
      catch { survey = {}; }
      surveyButton();
    }

    function shortDate(date) {
      return `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
    }

    function range(a, b) {
      if (a === b) return shortDate(a);
      const end = a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : shortDate(b);
      return `${shortDate(a)}~${end}`;
    }

    function remaining(date) {
      const n = at(date) - today();
      return n < 0 ? '지났습니다' : n === 0 ? '오늘입니다' : `D-${n}`;
    }

    function blocks(slots, scale = 1, offset = 0) {
      let path = '';
      for (let i = 0; i < slots.length; i++) {
        const a = slots[i];
        while (i + 1 < slots.length && slots[i + 1] === slots[i] + 1) i++;
        const x = (a - offset) / scale;
        const right = (slots[i] + 1 - offset) / scale;
        path += `M${x} 0H${right}V1H${x}Z`;
      }
      return path;
    }

    function drawAxis() {
      const id = [plan.start, plan.total, s.sat, s.sun, s.holiday, s.quiet, ...s.extra].join('/');
      if (id === axisKey) return;
      axisKey = id;
      const axis = $('axis');
      const list = $('rest-list');
      axis.replaceChildren();
      list.replaceChildren();
      const off = new Set(plan.off);
      const extra = new Set(s.extra);
      const start = at(plan.start);
      const ticks = document.createDocumentFragment();
      const rests = document.createDocumentFragment();
      for (let i = 0; i < plan.total; i++) {
        const n = start + i;
        const date = iso(n);
        const w = weekday(n);
        const name = data.off.days[date] || '';
        const tick = document.createElement('span');
        tick.textContent = `${shortDate(date)} ${'일월화수목금토'[w]}`;
        if (off.has(i)) tick.className = 'p-off';
        const label = document.createElement('small');
        label.textContent = name ? (name.length <= 4 ? name : '공휴일') :
          extra.has(date) ? '직접 지정' : off.has(i) ? '쉬는 날' : '';
        tick.append(label);
        ticks.append(tick);
        if (!off.has(i) && !name) continue;
        const reasons = [];
        if (name) reasons.push(name);
        if (w === 6 && s.sat) reasons.push('토요일');
        if (w === 0 && s.sun) reasons.push('일요일');
        if (extra.has(date)) reasons.push('직접 지정');
        const state = !off.has(i) ? '작업합니다' :
          s.quiet && !extra.has(date) ? '소리가 작은 작업만 합니다' : '쉽니다';
        const li = document.createElement('li');
        li.textContent = `${date} ${reasons.join(', ')} · ${state}.`;
        rests.append(li);
      }
      axis.append(ticks);
      list.append(rests);
      $('rest').hidden = !list.children.length;
    }

    function drawChart() {
      const n = plan.total;
      $('chart').hidden = !n;
      if (!n) return;
      $('grid').style.setProperty('--plot', `${n * 64}px`);
      $('calendar').setAttribute('viewBox', `0 0 ${n} 1`);
      $('bands').setAttribute('d', blocks(plan.off));
      let ticks = '';
      for (let i = 0; i < n; i += 7) ticks += `M${i} 0V1`;
      $('weeks').setAttribute('d', ticks);
      drawAxis();
      for (const row of plan.rows) {
        const k = row.k;
        const a = row.slots[0];
        const span = row.slots[row.slots.length - 1] - a + 1;
        const button = $('task-' + k);
        const pinned = Boolean(s.from[k]);
        const issue = row.issues.join(' ');
        button.style.left = `${100 * a / n}%`;
        button.style.width = `${100 * span / n}%`;
        button.querySelector('clipPath path').setAttribute('d', blocks(row.slots, span, a));
        button.setAttribute('aria-label', `${row.t}, ${row.start}부터 ${row.end}까지, ${row.days}일` +
          (row.noise ? ', 큰 소리' : '') + (pinned ? ', 날짜 고정' : '') + (issue ? ', 순서 확인' : ''));
        button.classList.toggle('p-conflict', Boolean(issue));
        $('lock-' + k).hidden = !pinned;
        write($('range-' + k), range(row.start, row.end));
        write($('issue-' + k), issue);
        $('issue-' + k).hidden = !issue;
      }
    }

    function drawTodo() {
      write($('pre-title'), s.mode === 'turnkey' ? '업체에 확인할 질문' : '내가 연락할 일');
      const visible = new Set(plan.todo.map(item => item.k));
      for (const item of prep) $('todo-' + item.k).hidden = !visible.has(item.k);
      const body = $('pre-body');
      const focused = document.activeElement?.closest('tr');
      let next = null;
      for (let i = plan.todo.length - 1; i >= 0; i--) {
        const item = plan.todo[i];
        const tr = $('todo-' + item.k);
        write($('due-' + item.k), item.date);
        write($('left-' + item.k), ' ' + remaining(item.date));
        write($('need-' + item.k), item.needName);
        if (tr !== focused && tr.nextElementSibling !== next) body.insertBefore(tr, next);
        next = tr;
      }
    }

    function render() {
      plan = schedule(s, data);
      for (const button of root.querySelectorAll('[data-base]')) {
        button.setAttribute('aria-pressed', String(button.dataset.base === s.base));
      }
      write(root.querySelector('label[for="p-date"]'), s.base === 'start' ? '착공일' : '입주일');
      surveyButton();
      for (const field of ['start', 'end', 'move']) write($('sum-' + field), plan[field] || '미정');
      write($('sum-total'), `${plan.total}일 (${Number((plan.total / 7).toFixed(1))}주)`);
      write($('sum-work'), `${plan.work}일`);
      write($('warnings'), plan.warnings.join('\n'));
      $('warnings').hidden = !plan.warnings.length;
      $('csv').disabled = !plan.rows.length;
      $('pre-csv').disabled = !plan.todo.length;
      write($('count'), `${plan.rows.length}개`);
      const rows = new Map(plan.rows.map(row => [row.k, row]));
      for (const t of data.tasks) {
        const k = t.k;
        const row = rows.get(k);
        $('row-' + k).hidden = !s.on[k];
        $('bar-' + k).hidden = !row;
        write($('start-' + k), row?.start || '미정');
        write($('end-' + k), row?.end || '미정');
        const days = $('days-' + k);
        const from = $('from-' + k);
        days.placeholder = String(duration(t, s.size, data));
        for (const input of [days, from]) {
          if (input === document.activeElement || input.getAttribute('aria-invalid') === 'true') continue;
          input.value = input === days ? (s.days[k] ?? days.placeholder) : (s.from[k] ?? '');
        }
      }
      drawChart();
      drawTodo();
    }

    function update(input, final) {
      if (input === deferred?.input) {
        if (final && input.value === deferred.value) return;
        deferred = null;
      }
      const {field, key: k} = input.dataset;
      if (!field || field === 'extraDate') return;
      const value = input.value.trim();
      let result;
      let merge = null;
      if (input.type === 'checkbox') result = input.checked;
      else if (input.type === 'date') {
        const good = day(value) !== null && input.validity.valid;
        if (!good) {
          if (field === 'date') {
            error(input, `날짜를 끝까지 입력하세요. ${s.date} 기준으로 계산합니다.`);
            return;
          }
          if (value || input.validity.badInput) {
            error(input, '1900년부터 2100년 사이의 날짜를 입력하세요.');
            return;
          }
          if (!final) return;
        }
        error(input, '');
        result = good ? value : undefined;
        merge = input;
      } else if (['days', 'lead', 'spare'].includes(field)) {
        const min = field === 'days' ? 1 : 0;
        const n = number(value, min, null);
        error(input, value && n === null ? `${min}부터 365까지 정수로 입력하세요.` : '');
        if (value && n === null) return;
        result = n ?? (k ? undefined : data.spare);
        merge = input;
      } else result = field === 'size' ? Number(value) : value;
      if (!k) commit({...s, [field]: result}, merge);
      else {
        const map = {...s[field]};
        if (result === undefined) delete map[k];
        else map[k] = result;
        commit({...s, [field]: map}, merge);
      }
    }

    root.addEventListener('input', event => {
      const input = event.target;
      if (input.type !== 'checkbox' && input.tagName !== 'SELECT') update(input, false);
    });
    root.addEventListener('change', event => {
      const input = event.target;
      if (input.type === 'date' || input.type === 'checkbox' || input.tagName === 'SELECT') update(input, true);
    });
    root.addEventListener('focusout', event => {
      const input = event.target;
      if (input === deferred?.input) {
        deferred = null;
        if (input === $('memo')) {
          if (opener) input.value = s.memo[opener.dataset.task] || '';
        } else syncFields(input);
        if (group === input) group = null;
        return;
      }
      if (input === $('date') && (!input.value || day(input.value) === null)) {
        input.value = s.date;
        error(input, '');
      }
      if (input.dataset.field === 'from' && !input.value && !input.validity.badInput) update(input, true);
      if (group === input) group = null;
    });
    for (const button of root.querySelectorAll('[data-base]')) {
      button.addEventListener('click', () => commit({...s, base: button.dataset.base}));
    }
    $('survey').addEventListener('click', () => {
      const date = survey[s.base];
      if (day(date) === null) return;
      $('date').value = date;
      error($('date'), '');
      commit({...s, date});
      $('date').focus();
    });
    window.addEventListener('storage', event => {
      if (event.key === 'iw-start' || event.key === null) readSurvey();
      if (event.key === key || event.key === null) refresh();
    });
    window.addEventListener('pageshow', event => {
      readSurvey();
      if (event.persisted) refresh();
    });

    function drawExtra() {
      const list = $('extra');
      list.replaceChildren();
      for (const date of s.extra) {
        const button = IW.el(list, 'button', `${date} 빼기`, 'needjs');
        button.type = 'button';
        button.addEventListener('click', () => {
          const index = s.extra.indexOf(date);
          commit({...s, extra: s.extra.filter(v => v !== date)});
          drawExtra();
          (list.children[index] || list.lastElementChild || $('extraDate')).focus();
        });
      }
    }
    $('add').addEventListener('click', () => {
      const input = $('extraDate');
      const date = input.value;
      if (day(date) === null || s.extra.includes(date)) {
        error(input, day(date) === null ? '1900년부터 2100년 사이의 날짜를 입력하세요.' : '이미 넣은 쉬는 날입니다.');
        input.focus();
        return;
      }
      error(input, '');
      commit({...s, extra: [...s.extra, date].sort()});
      drawExtra();
      input.value = '';
    });
    $('extraDate').addEventListener('input', () => error($('extraDate'), ''));

    const dialog = $('popup');
    const grid = $('grid');
    const scroll = grid.parentElement;
    const rowFor = k => plan.rows.find(row => row.k === k);
    let opener = null;
    let drag = null;
    let suppressClick = false;

    function describe(row) {
      return `${row.t} ${row.start}부터 ${row.end}까지, 작업 ${row.days}일. ${row.issues.join(' ')}`;
    }

    function reveal(button) {
      const box = button.getBoundingClientRect();
      const view = scroll.getBoundingClientRect();
      const left = view.left + grid.querySelector('.p-name').offsetWidth + 44;
      if (box.left < left || box.left > view.right - 64) scroll.scrollLeft += box.left - left;
    }

    function applyTask(next, k) {
      for (const field of ['from', 'days']) error($(field + '-' + k), '');
      commit(next, null, k);
      const row = rowFor(k);
      if (!row) return;
      $('from-' + k).value = s.from[k] || '';
      $('days-' + k).value = row.days;
      write($('feedback'), describe(row));
      reveal($('task-' + k));
    }

    function positionDialog() {
      if (!dialog.open || !opener) return;
      dialog.style.removeProperty('left');
      dialog.style.removeProperty('top');
      if (window.matchMedia('(max-width:640px)').matches) return;
      const box = opener.getBoundingClientRect();
      const width = dialog.offsetWidth;
      const height = dialog.offsetHeight;
      const top = box.top >= height + 16 ? box.top - height - 8 : box.bottom + 8;
      dialog.style.left = `${clamp(box.left, 8, innerWidth - width - 8)}px`;
      dialog.style.top = `${clamp(top, 8, innerHeight - height - 8)}px`;
    }

    function openTask(button) {
      const k = button.dataset.task;
      const row = rowFor(k);
      if (!row) return;
      opener = button;
      const slots = new Set(row.slots);
      const together = plan.rows.filter(r => r.k !== k && r.slots.some(n => slots.has(n)));
      write($('popup-title'), row.t);
      write($('popup-dates'), `${row.start}부터 ${row.end}까지, 작업 ${row.days}일`);
      write($('together'), together.map(r => r.t).join(', ') || '없습니다.');
      write($('see'), row.see);
      write($('popup-issue'), row.issues.join(' '));
      $('popup-issue').hidden = !row.issues.length;
      $('unlock').hidden = !s.from[k];
      if (deferred?.input !== $('memo')) $('memo').value = s.memo[k] || '';
      if (!dialog.open) dialog.showModal();
      positionDialog();
    }

    $('memo').addEventListener('input', event => {
      const k = opener.dataset.task;
      const memo = {...s.memo};
      const value = event.target.value.slice(0, 300);
      if (value) memo[k] = value;
      else delete memo[k];
      commit({...s, memo}, event.target);
    });
    $('unlock').addEventListener('click', () => {
      const k = opener.dataset.task;
      const from = {...s.from};
      delete from[k];
      dialog.close();
      applyTask({...s, from}, k);
    });
    $('close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      group = null;
      opener?.focus({preventScroll: true});
      if (opener) reveal(opener);
      opener = null;
    });
    window.addEventListener('resize', positionDialog);

    function finishDrag(cancel) {
      if (!drag) return;
      const current = drag;
      drag = null;
      $('preview').hidden = true;
      current.button.classList.remove('p-dragging');
      if (current.button.hasPointerCapture(current.id)) current.button.releasePointerCapture(current.id);
      suppressClick = current.moved;
      if (!cancel && current.delta) applyTask(current.next, current.k);
    }

    function preview(event) {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x + scroll.scrollLeft - drag.scroll;
      const delta = Math.sign(dx) * Math.round(Math.abs(dx) / drag.unit);
      if (Math.abs(dx) > 6) drag.moved = true;
      if (!drag.moved) return;
      const tip = $('preview');
      if (delta !== drag.delta || tip.hidden) {
        drag.delta = delta;
        drag.next = drag.side ? resizeTask(s, data, drag.k, drag.side, delta, plan) :
          moveTask(s, data, drag.k, delta, plan);
        const row = schedule(drag.next, data).rows.find(r => r.k === drag.k);
        write(tip, describe(row));
        tip.hidden = false;
        drag.button.classList.add('p-dragging');
      }
      const box = drag.button.getBoundingClientRect();
      tip.style.left = `${clamp(event.clientX - tip.offsetWidth / 2, 8, innerWidth - tip.offsetWidth - 8)}px`;
      tip.style.top = `${Math.max(8, box.top - tip.offsetHeight - 6)}px`;
    }

    grid.addEventListener('pointerdown', event => {
      const button = event.target.closest('[data-task]');
      if (!button || !event.isPrimary || event.button !== 0 || drag) return;
      suppressClick = false;
      const side = event.target.closest('[data-side]')?.dataset.side;
      drag = {button, side, k: button.dataset.task, id: event.pointerId,
        x: event.clientX, scroll: scroll.scrollLeft, unit: $('axis').getBoundingClientRect().width / plan.total,
        moved: false, delta: 0, next: s};
      button.setPointerCapture(event.pointerId);
    });
    grid.addEventListener('pointermove', preview);
    grid.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      preview(event);
      finishDrag(false);
    });
    for (const name of ['pointercancel', 'lostpointercapture']) {
      grid.addEventListener(name, event => {
        if (drag?.id === event.pointerId) finishDrag(true);
      });
    }
    grid.addEventListener('click', event => {
      const button = event.target.closest('[data-task]');
      if (!button) return;
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        return;
      }
      openTask(button);
    });
    grid.addEventListener('keydown', event => {
      const button = event.target.closest('[data-task]');
      if (!button || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape' && drag) {
        finishDrag(true);
        return;
      }
      if (drag || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const k = button.dataset.task;
      const row = rowFor(k);
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      const edge = at(event.shiftKey ? row.end : row.start);
      const delta = calendar(s, data).next(edge + step, row, step) - edge;
      const next = event.shiftKey ? resizeTask(s, data, k, 'right', delta, plan) : moveTask(s, data, k, delta, plan);
      applyTask(next, k);
    });
    grid.addEventListener('focusin', event => {
      if (event.target.matches('[data-task]') && !drag) reveal(event.target);
    });

    $('undo').addEventListener('click', () => {
      if (!history.length) return;
      if (load()) {
        redraw();
        write($('status'), conflict);
        return;
      }
      finishDrag(true);
      s = history.pop();
      group = null;
      save();
      syncFields();
      drawExtra();
      render();
      $('undo').disabled = !history.length;
      write($('feedback'), '바로 앞 일정으로 되돌렸습니다.');
    });

    function csv(filename, rows) {
      function cell(value) {
        let text = String(value ?? '');
        if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
        return '"' + text.replace(/"/g, '""') + '"';
      }
      const text = rows.map(row => row.map(cell).join(',')).join('\r\n');
      IW.save(filename, text, 'text/csv;charset=utf-8');
    }
    $('csv').addEventListener('click', () => {
      csv('공사일정.csv', [
        ['공정', '시작', '끝', '일수', '볼 것', '고정한 날짜', '순서 확인', '메모'],
        ...plan.rows.map(row => [row.t, row.start, row.end, row.days, row.see,
          s.from[row.k], row.issues.join(' '), s.memo[row.k]])
      ]);
    });
    $('pre-csv').addEventListener('click', () => {
      csv('미리할일.csv', [
        ['언제까지', '남은 날', $('pre-title').textContent, '며칠 전', '왜', '필요한 공정', '완료'],
        ...plan.todo.map(item => [item.date, remaining(item.date), item.t, item.days,
          item.why, item.needName, item.done ? '완료' : '미완료'])
      ]);
    });

    let detailOpen;
    window.addEventListener('beforeprint', () => {
      detailOpen = $('detail').open;
      $('detail').open = true;
    });
    window.addEventListener('afterprint', () => { $('detail').open = detailOpen; });
    $('print').addEventListener('click', () => window.print());
    load();
    save();
    syncFields();
    drawExtra();
    readSurvey();
    render();
    IW.memo();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
    else init();
  }
  if (typeof module !== 'undefined') module.exports = {schedule, moveTask, resizeTask};
})();
