(function () {
  'use strict';

  const DAY = 86400000;
  const iso = n => new Date(n * DAY).toISOString().slice(0, 10);
  const weekday = n => new Date(n * DAY).getUTCDay();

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
    const ratio = data.sizes[size] ? data.sizes[size][1] : 1;
    return Math.max(1, Math.round(t.d * ratio));
  }

  // 날짜는 YYYY-MM-DD, size는 평형 목록의 순번입니다.
  // on, days, from은 공정별 설정이고 lead, done은 미리 할 일별 설정입니다.
  function schedule(s, data) {
    const warnings = new Set();
    const tasks = new Map(data.tasks.map(t => [t.k, t]));
    const enabled = k => Boolean(s.on?.[k] ?? tasks.get(k)?.on);
    const spare = number(s.spare, 0, data.spare);
    const base = day(s.date);
    const extra = new Set((s.extra || []).map(day).filter(n => n !== null));
    const fixed = new Set(data.off.fixed);
    const calendar = new Map();

    function rest(n) {
      if (!calendar.has(n)) {
        const w = weekday(n);
        const date = iso(n);
        const md = date.slice(5);
        const holiday = fixed.has(md) || data.off.moon[date.slice(0, 4)]?.includes(md);
        calendar.set(n, Boolean(
          extra.has(n) ||
          (s.sat !== false && w === 6) ||
          (s.sun !== false && w === 0) ||
          (s.holiday !== false && holiday)
        ));
      }
      return calendar.get(n);
    }

    function canWork(n, task) {
      return !extra.has(n) && (!rest(n) || (s.quiet && !task.noise));
    }

    const order = [];
    const visiting = new Set();
    const resolved = new Map();

    // 꺼진 공정은 건너뛰고 실제로 하는 앞 공정의 대기 시간만 이어받습니다.
    function visit(k) {
      if (resolved.has(k)) return resolved.get(k);
      const t = tasks.get(k);
      if (!t) {
        warnings.add(`앞 공정 ${k}의 자료가 없어 건너뛰었습니다.`);
        return new Map();
      }
      if (visiting.has(k)) {
        warnings.add(`${t.t} 앞뒤 순서가 서로 이어져 있습니다. 공정 순서를 확인하세요.`);
        return new Map();
      }

      visiting.add(k);
      const deps = new Map();
      const lag = t.lag || {};
      const keys = new Set([...(t.dep || []), ...Object.keys(lag)]);
      for (const key of keys) {
        for (const [prev, inherited] of visit(key)) {
          const wait = prev === key ? (lag[key] || 0) : inherited;
          deps.set(prev, Math.max(deps.get(prev) || 0, wait));
        }
      }
      visiting.delete(k);

      let result = deps;
      if (enabled(k)) {
        order.push({
          t, deps,
          days: number(s.days?.[k], 1, duration(t, s.size ?? 1, data)),
          pin: day(s.from?.[k])
        });
        result = new Map([[k, 0]]);
      }
      resolved.set(k, result);
      return result;
    }

    for (const t of data.tasks) {
      if (enabled(t.k)) visit(t.k);
    }

    if (base === null || !order.length) {
      warnings.add(base === null ? '기준 날짜를 확인하세요.' : '할 공정을 하나 이상 고르세요.');
      return {
        start: null, end: null, move: null, total: 0, work: 0,
        rows: [], todo: [], off: [], warnings: [...warnings]
      };
    }

    function run(anchor, limit = Infinity) {
      const rows = new Map();
      const notes = [];
      let start = Infinity;
      let end = -Infinity;
      let busy = -Infinity;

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
        if (pin !== null && limit === Infinity) {
          if (a !== pin) {
            notes.push(`${t.t} 시작일이 쉬는 날이라 ${iso(a)}에 시작합니다.`);
          }
          let conflict = false;
          for (const [key, lag] of deps) {
            const prev = rows.get(key);
            if (a >= prev.end + lag + 1) continue;
            conflict = true;
            if (lag) {
              const gap = lag === 1 ? '하루를' : `${lag}일을`;
              notes.push(`${t.t} 공정이 ${prev.t} 공정을 마치고 ${gap} 비우기 전에 시작합니다.`);
            } else {
              notes.push(`${t.t} 시작일이 이릅니다. ${prev.t} 공정을 먼저 마쳐야 합니다.`);
            }
          }
          if (serial && a <= busy && !conflict) {
            notes.push(`${t.t} 시작일이 앞서 배치한 공정보다 이릅니다. 작업 순서를 확인하세요.`);
          }
          if (s.base !== 'move' && a < anchor) {
            notes.push(`${t.t} 공정이 정한 착공일보다 먼저 시작합니다.`);
          }
        }

        rows.set(t.k, {...t, start: a, end: b, days, slots});
        if (serial) busy = Math.max(busy, b);
        start = Math.min(start, a);
        end = Math.max(end, b);
      }
      return {rows, start, end, notes};
    }

    let anchor = base;
    if (s.base === 'move') {
      const latest = base - spare - 1;
      const earliest = base - 400;
      anchor = latest;
      for (const item of order) {
        if (item.pin !== null) anchor = Math.min(anchor, item.pin);
      }
      while (anchor >= earliest && !run(anchor, latest)) anchor--;
      if (anchor < earliest) {
        anchor = earliest;
        warnings.add('입주일 전 400일 안에서 맞는 착공일을 찾지 못했습니다. 공정 일수와 직접 정한 날짜를 확인하세요.');
      }
    }

    const result = run(anchor);
    const {start, end} = result;
    const move = end + spare + 1;
    result.notes.forEach(note => warnings.add(note));
    if (s.base === 'move' && move > base) {
      warnings.add(`입주할 수 있는 날이 정한 입주일보다 ${move - base}일 늦습니다.`);
    }

    const work = new Set();
    const rows = [];
    for (const t of data.tasks) {
      const row = result.rows.get(t.k);
      if (!row) continue;
      row.slots.forEach(n => work.add(n));
      rows.push({
        ...row, start: iso(row.start), end: iso(row.end),
        slots: row.slots.map(n => n - start)
      });
    }

    const off = [];
    for (let n = start; n <= end; n++) {
      if (rest(n)) off.push(n - start);
    }

    const todo = [];
    for (const item of [...data.pre, ...data.orders]) {
      if (item.on === 'expand' ? !s.expand : item.on && !result.rows.has(item.on)) {
        continue;
      }
      const need = result.rows.get(item.need);
      const days = number(s.lead?.[item.k], 0, item.days ?? item.before);
      todo.push({
        ...item, days,
        date: iso((need ? need.start : start) - days),
        needName: need ? need.t : '착공',
        done: Boolean(s.done?.[item.k])
      });
    }
    todo.sort((a, b) => a.date.localeCompare(b.date));

    return {
      start: iso(start), end: iso(end), move: iso(move),
      total: end - start + 1, work: work.size,
      rows, todo, off, warnings: [...warnings]
    };
  }

  function init() {
    const root = document.getElementById('tool');
    if (!root || root.dataset.planReady) return;
    root.dataset.planReady = '1';

    const $ = id => document.getElementById('p-' + id);
    const data = JSON.parse($('data').textContent);
    const prep = [...data.pre, ...data.orders];
    const today = () => Math.floor(Date.now() / DAY);
    const first = today() + 60;
    const defaults = {
      v: 1, size: 1, mode: 'turnkey', base: 'start',
      date: iso(first + ((8 - weekday(first)) % 7 || 7)),
      expand: false, sat: true, sun: true, holiday: true,
      quiet: false, single: true, spare: data.spare, extra: [],
      on: Object.fromEntries(data.tasks.map(t => [t.k, Boolean(t.on)])),
      days: {}, from: {}, lead: {}, done: {}
    };
    const key = 'iw-plan';
    const failed = '이 브라우저에는 저장하지 못했습니다. 닫기 전에 표를 내려받으세요.';
    let s = defaults;
    let broken = false;
    let plan;
    let axisKey = '';

    function write(el, value) {
      const text = String(value);
      if (el.textContent !== text) el.textContent = text;
    }

    function valid(saved) {
      const bool = v => typeof v === 'boolean';
      const map = (obj, test) => obj && typeof obj === 'object' &&
        !Array.isArray(obj) && Object.values(obj).every(test);
      return saved && saved.v === 1 &&
        Number.isInteger(saved.size) && Boolean(data.sizes[saved.size]) &&
        ['turnkey', 'direct'].includes(saved.mode) &&
        ['start', 'move'].includes(saved.base) && day(saved.date) !== null &&
        ['expand', 'sat', 'sun', 'holiday', 'quiet', 'single'].every(k => bool(saved[k])) &&
        number(saved.spare, 0, null) !== null &&
        Array.isArray(saved.extra) && saved.extra.every(v => day(v) !== null) &&
        map(saved.on, bool) && map(saved.done, bool) &&
        map(saved.days, v => number(v, 1, null) !== null) &&
        map(saved.lead, v => number(v, 0, null) !== null) &&
        map(saved.from, v => day(v) !== null);
    }

    try {
      const raw = IW.keep.get(key);
      if (raw === false) {
        write($('status'), failed);
      } else if (raw !== null && raw !== undefined) {
        const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!valid(saved)) throw new Error();
        s = {...defaults, ...saved, on: {...defaults.on, ...saved.on}};
      }
    } catch {
      broken = true;
      write($('status'), '저장된 자료를 읽을 수 없어 새로 시작합니다. 기존 자료는 그대로 둡니다. ' + failed);
    }

    function save() {
      if (broken || day(s.date) === null) return;
      try {
        write($('status'), IW.keep.set(key, JSON.stringify(s)) ? '' : failed);
      } catch {
        write($('status'), failed);
      }
    }

    function error(input, message) {
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      write(document.getElementById(input.id + '-error'), message);
    }

    function syncDays() {
      for (const t of data.tasks) {
        const input = $('days-' + t.k);
        const base = duration(t, s.size, data);
        input.placeholder = String(base);
        if (input !== document.activeElement && input.getAttribute('aria-invalid') !== 'true') {
          input.value = s.days[t.k] ?? base;
        }
      }
    }

    for (const input of root.querySelectorAll('[data-field]')) {
      const {field, key: k} = input.dataset;
      if (field === 'extraDate') continue;
      const value = k ? s[field][k] : s[field];
      if (input.type === 'checkbox') input.checked = Boolean(value);
      else if (value !== undefined) input.value = value;
    }
    for (const item of prep) {
      $('lead-' + item.k).placeholder = String(item.days ?? item.before);
    }
    $('spare').placeholder = String(data.spare);
    syncDays();

    function shortDate(date) {
      return `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
    }

    function range(a, b) {
      if (a === b) return shortDate(a);
      const finish = a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : shortDate(b);
      return `${shortDate(a)}~${finish}`;
    }

    function remaining(date) {
      const n = Math.round(Date.parse(date + 'T00:00:00Z') / DAY) - today();
      return n < 0 ? '지났습니다' : n === 0 ? '오늘입니다' : `D-${n}`;
    }

    // 이어지는 작업일을 한 막대로 묶고 쉬는 날은 비웁니다.
    function blocks(slots, scale) {
      let path = '';
      for (let i = 0; i < slots.length; i++) {
        const a = slots[i];
        while (i + 1 < slots.length && slots[i + 1] === slots[i] + 1) i++;
        const x = a / scale;
        const right = (slots[i] + 1) / scale;
        path += `M${x} 0H${right}V1H${x}Z`;
      }
      return path;
    }

    function setPath(el, path) {
      if (el.getAttribute('d') !== path) el.setAttribute('d', path);
    }

    function drawAxis() {
      if (!plan || !plan.total) return;
      const axis = $('axis');
      const width = axis.clientWidth;
      const n = plan.total;
      const key = `${plan.start}/${n}/${width}`;
      if (key === axisKey) return;
      axisKey = key;
      axis.textContent = '';
      const start = Date.parse(plan.start + 'T00:00:00Z') / DAY;
      const step = 7 * Math.max(1, Math.ceil(n * 48 / (7 * Math.max(width, 1))));
      for (let i = 0; i < n; i += step) {
        if (i && (n - i) * width / n < 40) break;
        const tick = IW.el(axis, 'span', shortDate(iso(start + i)));
        tick.style.left = `${100 * i / n}%`;
      }
    }

    function drawChart() {
      const n = plan.total;
      $('chart').hidden = !n;
      if (!n) return;
      $('grid').style.setProperty('--plot', `${Math.max(280, n * 18)}px`);
      $('calendar').setAttribute('viewBox', `0 0 ${n} 1`);
      setPath($('bands'), blocks(plan.off, 1));
      let ticks = '';
      for (let i = 0; i < n; i += 7) ticks += `M${i} 0V1`;
      setPath($('weeks'), ticks);

      for (const row of plan.rows) {
        const bar = $('bar-' + row.k);
        const label = bar.querySelector('.p-track small');
        const middle = (row.slots[0] + row.slots[row.slots.length - 1] + 1) * 50 / n;
        write(label, range(row.start, row.end));
        label.style.left = `clamp(0px,calc(${middle}% - 4em),calc(100% - 8em))`;
        setPath(bar.querySelector('path'), blocks(row.slots, n));
      }
      drawAxis();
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
        // 입력 중인 줄은 옮기지 않고 나머지 줄을 그 앞뒤에 놓습니다.
        if (tr !== focused && tr.nextElementSibling !== next) body.insertBefore(tr, next);
        next = tr;
      }
    }

    function render() {
      plan = schedule(s, data);
      for (const field of ['start', 'end', 'move']) {
        write($('sum-' + field), plan[field] || '미정');
      }
      const weeks = Number((plan.total / 7).toFixed(1));
      write($('sum-total'), `${plan.total}일 (${weeks}주)`);
      write($('sum-work'), `${plan.work}일`);
      write($('warnings'), plan.warnings.join('\n'));
      $('warnings').hidden = !plan.warnings.length;
      $('csv').disabled = !plan.rows.length;
      $('pre-csv').disabled = !plan.todo.length;
      write($('count'), `${data.tasks.filter(t => s.on[t.k]).length}개`);

      const rows = new Map(plan.rows.map(row => [row.k, row]));
      for (const t of data.tasks) {
        const row = rows.get(t.k);
        $('row-' + t.k).hidden = !s.on[t.k];
        $('bar-' + t.k).hidden = !row;
        write($('start-' + t.k), row ? row.start : '미정');
        write($('end-' + t.k), row ? row.end : '미정');
      }
      drawChart();
      drawTodo();
    }

    function update(input) {
      const {field, key: k} = input.dataset;
      if (!field || field === 'extraDate') return;
      const owner = k ? s[field] : s;
      const name = k || field;
      const value = input.value.trim();

      if (input.type === 'checkbox') {
        owner[name] = input.checked;
      } else if (input.type === 'date') {
        const empty = !value && !input.validity.badInput;
        const good = day(value) !== null;
        error(input, good || (empty && k) ? '' : '1900년부터 2100년 사이의 날짜를 입력하세요.');
        if (good) owner[name] = value;
        else if (k) delete owner[name];
        else s.date = '';
      } else if (['days', 'lead', 'spare'].includes(field)) {
        const min = field === 'days' ? 1 : 0;
        const n = number(value, min, null);
        error(input, value && n === null ? `${min}부터 365까지 정수로 입력하세요.` : '');
        if (n !== null) owner[name] = n;
        else if (k) delete owner[name];
        else s.spare = data.spare;
      } else {
        owner[name] = field === 'size' ? Number(value) : value;
      }

      if (field === 'size') syncDays();
      if (field === 'done') {
        const item = plan.todo.find(item => item.k === k);
        if (item) item.done = input.checked;
      } else {
        render();
      }
      save();
    }

    root.addEventListener('input', event => {
      const input = event.target;
      if (input.type !== 'checkbox' && input.tagName !== 'SELECT') update(input);
    });
    root.addEventListener('change', event => {
      const input = event.target;
      if (input.type === 'checkbox' || input.tagName === 'SELECT') update(input);
    });

    function addExtraButton(date) {
      const list = $('extra');
      const button = IW.el(list, 'button', `${date} 빼기`, 'needjs');
      button.type = 'button';
      button.dataset.date = date;
      const later = Array.from(list.children).find(el => el.dataset.date > date);
      if (later) list.insertBefore(button, later);
      button.addEventListener('click', () => {
        s.extra = s.extra.filter(v => v !== date);
        const focus = button.nextElementSibling || button.previousElementSibling || $('extraDate');
        button.remove();
        focus.focus();
        render();
        save();
      });
    }

    s.extra = [...new Set(s.extra)].sort();
    s.extra.forEach(addExtraButton);
    $('add').addEventListener('click', () => {
      const input = $('extraDate');
      const date = input.value;
      if (day(date) === null) {
        error(input, '1900년부터 2100년 사이의 날짜를 입력하세요.');
        input.focus();
        return;
      }
      if (s.extra.includes(date)) {
        error(input, '이미 넣은 쉬는 날입니다.');
        input.focus();
        return;
      }
      error(input, '');
      s.extra.push(date);
      s.extra.sort();
      addExtraButton(date);
      input.value = '';
      render();
      save();
    });
    $('extraDate').addEventListener('input', () => error($('extraDate'), ''));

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
        ['공정', '시작', '끝', '일수', '볼 것'],
        ...plan.rows.map(row => [row.t, row.start, row.end, row.days, row.see])
      ]);
    });

    $('pre-csv').addEventListener('click', () => {
      csv('미리할일.csv', [
        ['언제까지', '남은 날', $('pre-title').textContent, '며칠 전', '왜', '필요한 공정', '완료'],
        ...plan.todo.map(item => [
          item.date, remaining(item.date), item.t, item.days,
          item.why, item.needName, item.done ? '완료' : '미완료'
        ])
      ]);
    });

    let detailOpen;
    window.addEventListener('beforeprint', () => {
      detailOpen = $('detail').open;
      $('detail').open = true;
    });
    window.addEventListener('afterprint', () => {
      $('detail').open = detailOpen;
    });
    $('print').addEventListener('click', () => window.print());
    window.addEventListener('resize', drawAxis);

    render();
    save();
    IW.memo();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, {once: true});
    } else {
      init();
    }
  }

  if(typeof module!=='undefined')module.exports={schedule};
})();
