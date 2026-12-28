(() => {
  'use strict';

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const integer = v => Number.isSafeInteger(v) && v >= 0;
  const known = v => v !== null && v !== undefined && v !== '';
  const list = v => Array.isArray(v) ? v : [v];
  const grades = ['must', 'good', 'skip'];

  function decide(a, works, year) {
    const missing = new Set();
    const sum = {must: 0, good: 0, skip: 0};
    const last = a.last || {};
    const built = known(a.built) ? Number(a.built) : null;

    function test(key, want) {
      const [kind, part] = key.split('.');
      const field = part ? 'last.' + part : key;
      const unknown = (...fields) => ({ok: false, fields});
      const fixed = ok => ({ok, fields: []});
      const previous = part && own(last, part) ? last[part] : null;
      const repaired = integer(previous) && previous > 0;
      if (kind === 'done') {
        if (!repaired && previous !== false) return unknown(field);
        return fixed(repaired === want);
      }
      if (kind === 'age' || kind === 'old') {
        const start = kind === 'old' && repaired ? previous : built;
        const fallback = kind === 'old' && !repaired && previous !== false;
        if (start === null || !Number.isInteger(start) || start > year) {
          return fallback ? unknown('built', field) : unknown('built');
        }
        const age = year - start;
        const [min, max] = want;
        const ok = (min === null || age >= min) && (max === null || age <= max);
        if (fallback && (min === null || age >= min) &&
            (!ok || (min !== null && min > 0))) return {ok, fields: [field]};
        return fixed(ok);
      }
      if (['has', 'spot', 'value'].includes(key)) {
        const values = a[key];
        if (!Array.isArray(values) || !values.length) return unknown(key);
        return fixed(values.some(v => list(want).includes(v)));
      }
      if (!['stay', 'size', 'expand', 'budget', 'way'].includes(key)) return fixed(false);
      if (!known(a[key])) return unknown(key);
      return fixed(list(want).some(v => String(v) === String(a[key])));
    }

    const rows = (Array.isArray(works) ? works : works.works).map(w => {
      let grade = w.base;
      let why = w.why;
      const pending = [];
      for (const rule of w.rules || []) {
        const tests = Object.entries(rule.if).map(([k, v]) => test(k, v));
        if (tests.some(t => !t.ok && !t.fields.length)) continue;
        const fields = tests.flatMap(t => t.fields);
        if (fields.length) pending.push({to: rule.to, fields});
        if (tests.every(t => t.ok)) {
          grade = rule.to;
          why = rule.why;
          if (fields.length) fields.forEach(k => missing.add(k));
          break;
        }
      }
      for (const p of pending) {
        if (p.to !== grade) p.fields.forEach(k => missing.add(k));
      }
      sum[grade]++;
      return {...w, grade, why, changed: grade !== w.base};
    });
    return {rows, sum, missing: [...missing]};
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = {decide};
  if (typeof document === 'undefined') return;
  const IW = window.IW = window.IW || {};
  IW.start = {decide};

  function init() {
    const $ = id => document.getElementById('s-' + id);
    if (!$('data') || $('inputs').dataset.ready) return;
    $('inputs').dataset.ready = '1';
    const {works, grades: titles, options, last, labels, tasks, spare, sizes} = JSON.parse($('data').textContent);
    const year = new Date().getFullYear();
    const parts = Object.keys(last);
    const selects = ['way', 'stay', 'size', 'expand'];
    const groups = ['has', 'spot', 'value'];
    const numbers = ['people', 'built', 'budget'];
    const fields = [...selects, ...groups, ...numbers, 'last'];
    const boxes = key => [...$('inputs').querySelectorAll('input[name="s-' + key + '"]')];
    const write = (id, text) => { $(id).textContent = text; };
    const el = (tag, text) => {
      const e = document.createElement(tag);
      e.textContent = text;
      return e;
    };
    const key = 'iw-start';
    const planKey = 'iw-plan';
    let record, result, undo, pending;
    let locked = false;
    let invalid = false;
    const empty = () => ({way: '', people: null, has: [], stay: '', built: null,
      size: '', expand: '', spot: [], last: {}, budget: null, value: []});
    const validYear = n => integer(n) && n > 0 && n <= year;
    const exact = (obj, keys) => object(obj) && Object.keys(obj).length === keys.length &&
      keys.every(k => own(obj, k));

    function valid(saved) {
      if (!exact(saved, ['v', 'a', 'sum']) || saved.v !== 1 ||
          !exact(saved.sum, grades) || !grades.every(g => integer(saved.sum[g]))) return false;
      const a = saved.a;
      if (!exact(a, fields) || !object(a.last)) return false;
      if (!selects.every(k => a[k] === '' || (typeof a[k] === 'string' && own(options[k], a[k])))) return false;
      if (!groups.every(k => Array.isArray(a[k]) && new Set(a[k]).size === a[k].length &&
          a[k].every(v => typeof v === 'string' && own(options[k], v)))) return false;
      if (a.value.length > 3 || (a.people !== null && (!integer(a.people) || a.people < 1)) ||
          (a.budget !== null && !integer(a.budget)) || (a.built !== null && !validYear(a.built))) return false;
      return Object.entries(a.last).every(([k, v]) => own(last, k) &&
        (v === false || v === null || (validYear(v) && (a.built === null || v >= a.built))));
    }

    function fill(a) {
      for (const k of [...selects, ...numbers]) $(k).value = a[k] ?? '';
      for (const k of groups) for (const box of boxes(k)) box.checked = a[k].includes(box.value);
      for (const k of parts) {
        const v = a.last[k];
        $('never-' + k).checked = v === false;
        $('last-' + k).value = validYear(v) ? v : '';
      }
    }

    function read() {
      invalid = false;
      const a = empty();
      function number(k, isYear = false) {
        const input = $(k);
        let error = '';
        const value = input.value === '' ? null : input.valueAsNumber;
        if (input.validity.badInput || (value !== null && (!integer(value) || value < Number(input.min)))) {
          error = Number(input.min) ? '1 이상의 정수를 적습니다.' : '0 이상의 정수를 적습니다.';
        } else if (isYear && value !== null && value > year) {
          error = year + '년까지 적을 수 있습니다.';
        } else if (k.startsWith('last-') && value !== null && a.built !== null && value < a.built) {
          error = '준공 연도와 같거나 그 뒤의 해를 적습니다.';
        }
        input.setAttribute('aria-invalid', String(Boolean(error)));
        write('err-' + k, error);
        if (error) invalid = true;
        return error ? null : value;
      }
      for (const k of selects) a[k] = $(k).value;
      for (const k of numbers) a[k] = number(k, k === 'built');
      for (const k of groups) a[k] = boxes(k).filter(b => b.checked).map(b => b.value);
      for (const box of boxes('value')) box.disabled = !box.checked && a.value.length >= 3;
      write('value-count', a.value.length + '개를 골랐습니다. 세 가지까지 고를 수 있습니다.');
      for (const k of parts) {
        const never = $('never-' + k).checked;
        const input = $('last-' + k);
        input.disabled = never;
        if (never) {
          a.last[k] = false;
          input.removeAttribute('aria-invalid');
          write('err-last-' + k, '');
        } else {
          const v = number('last-' + k, true);
          if (v !== null) a.last[k] = v;
        }
      }
      return a;
    }

    function save() {
      if (locked) return;
      try {
        localStorage.setItem(key, JSON.stringify(record));
        write('storage', '');
      } catch {
        write('storage', '이 브라우저에 저장하지 못했습니다. 닫기 전에 기록을 내보냅니다.');
      }
    }

    function render() {
      const counts = [];
      for (const g of grades) {
        const count = el('div', '');
        count.append(el('small', titles[g]), el('b', result.sum[g] + '개'));
        counts.push(count);
        const items = result.rows.filter(w => w.grade === g).map(w => {
          const li = el('li', '');
          li.append(el('strong', w.t));
          if (w.changed) {
            const mark = el('span', '우리 집이라서');
            mark.className = 's-mark';
            li.append(mark);
          }
          const link = el('a', '그림으로 보기');
          link.href = w.page + '.html#' + w.id;
          li.append(el('p', w.why), link);
          return li;
        });
        $('list-' + g).replaceChildren(...(items.length ? items : [el('li', '해당하는 공사가 없습니다.')]));
      }
      $('count').replaceChildren(...counts);
      paint();
      const names = result.missing.map(k => k.startsWith('last.') ? last[k.slice(5)] + ' 공사 연도' : labels[k]);
      write('missing', names.length > 4 ? `빈 칸 ${names.length}개를 채우면 결과가 달라질 수 있습니다.` : names.length ? names.join(', ') + ' 항목을 채우면 결과가 달라질 수 있습니다.' : '입력한 내용으로 공사 범위를 나눴습니다.');
    }

    // 꼭 할 공사가 있는 방에 색을 넣고 개수를 적는다
    const seen = {};
    function paint() {
      const must = result.rows.filter(w => w.grade === 'must'), house = $('home');
      for (const pin of house.querySelectorAll('.pin')) {
        const room = pin.dataset.room, n = must.filter(w => w.rooms.includes(room)).length;
        pin.classList.toggle('must', n > 0);
        for (const g of house.querySelectorAll(`.cell[data-room="${room}"]`)) g.classList.toggle('must', n > 0);
        pin.querySelector('i')?.remove();
        if (n) pin.append(el('i', n));
        pin.classList.remove('now');
        if (room in seen && seen[room] !== n) { void pin.offsetWidth; pin.classList.add('now'); }
        seen[room] = n;
      }
      const whole = must.filter(w => !w.rooms.length).map(w => w.t);
      write('home-note', '색이 든 방에 꼭 할 공사가 있습니다.' + (whole.length ? ` 집 전체 공사 ${whole.length}개: ${whole.join(', ')}` : ''));
    }

    function refresh(persist = true) {
      const a = read();
      pending = null;
      $('confirm').hidden = true;
      write('plan-status', '');
      write('copy-status', '');
      write('invalid', invalid ? '표시된 칸을 확인합니다. 고치기 전에는 새 결과를 저장하지 않습니다.' : '');
      for (const k of ['plan', 'make', 'export', 'copy', 'print']) $(k).disabled = invalid;
      if (invalid) {
        $('brief').hidden = true;
        return;
      }
      result = decide(a, works, year);
      record = {v: 1, a, sum: result.sum};
      render();
      if (persist) save();
      if (!$('brief').hidden) summary();
    }

    function replace(a, message) {
      undo = record.a;
      $('undo').disabled = false;
      $('with-budget').checked = false;
      $('brief').hidden = true;
      fill(a);
      refresh();
      write('record-status', message);
    }

    const currentWay = () => document.documentElement.dataset.way || '';
    let initial = empty();
    initial.way = currentWay();
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const saved = JSON.parse(raw);
        if (!valid(saved)) throw new Error();
        initial = saved.a;
      }
    } catch (error) {
      locked = error.name !== 'SecurityError';
      write('storage', locked ? '저장된 기록을 읽지 못했습니다. 원래 기록을 보호하기 위해 자동 저장을 멈췄습니다. 새 기록은 파일로 내보낼 수 있습니다.' : '이 브라우저에서는 기록을 저장하지 못할 수 있습니다. 기록을 파일로 내보낼 수 있습니다.');
    }
    fill(initial);
    refresh(false);
    $('inputs').addEventListener('input', () => {
      write('record-status', '');
      write('way-status', '');
      refresh();
    });
    $('use-way').onclick = () => {
      if (typeof IW.way?.set !== 'function') {
        write('way-status', '공사 방식을 적용하지 못했습니다. 위쪽 막대에서 방식을 고릅니다.');
        return;
      }
      IW.way.set($('way').value);
      write('way-status', '안내서에 공사 방식을 적용했습니다.');
    };
    document.addEventListener('iw-way', () => {
      const way = currentWay();
      if ($('way').value !== way) {
        $('way').value = way;
        refresh();
      }
    });

    function newPlan() {
      const day = 86400000;
      const first = Math.floor(Date.now() / day) + 60;
      const weekday = new Date(first * day).getUTCDay();
      const date = new Date((first + ((8 - weekday) % 7 || 7)) * day).toISOString().slice(0, 10);
      return {v: 1, size: 1, mode: 'turnkey', base: 'start', date,
        expand: false, sat: true, sun: true, holiday: true, quiet: false, single: true,
        spare, extra: [], on: Object.fromEntries(tasks.map(t => [t.k, Boolean(t.on)])),
        days: {}, from: {}, lead: {}, done: {}};
    }

    function validPlan(p) {
      const bool = v => typeof v === 'boolean';
      const map = (o, test) => object(o) && Object.values(o).every(test);
      const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
        Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
      const number = (v, min) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) &&
        Number.isFinite(Number(v)) && Number(v) >= min;
      return object(p) && p.v === 1 && integer(p.size) && Boolean(sizes[p.size]) &&
        ['turnkey', 'direct'].includes(p.mode) && ['start', 'move'].includes(p.base) && date(p.date) &&
        ['expand', 'sat', 'sun', 'holiday', 'quiet', 'single'].every(k => bool(p[k])) &&
        number(p.spare, 0) && Array.isArray(p.extra) && p.extra.every(date) &&
        map(p.on, bool) && map(p.done, bool) && map(p.days, v => number(v, 1)) &&
        map(p.lead, v => number(v, 0)) && map(p.from, date);
    }

    function preparePlan() {
      let raw, plan;
      try {
        raw = localStorage.getItem(planKey);
        plan = raw === null ? newPlan() : JSON.parse(raw);
        if (!validPlan(plan)) throw new Error();
      } catch {
        write('plan-status', '저장된 일정을 확인하지 못해 그대로 두었습니다. 일정 쪽에서 기록을 확인합니다.');
        return;
      }
      const a = record.a;
      const changes = [];
      const linked = new Map();
      const unmatched = [];
      for (const w of result.rows) {
        const sameNode = tasks.filter(t => t.node === w.node);
        const task = tasks.find(t => t.k === w.k) ||
          (['pipe', 'heat'].includes(w.k) && tasks.find(t => t.k === 'plumb')) ||
          (sameNode.length === 1 ? sameNode[0] : null);
        if (!task) {
          unmatched.push(w.t);
          continue;
        }
        const on = w.grade !== 'skip';
        linked.set(task.k, Boolean(linked.get(task.k)) || on);
      }
      for (const task of tasks) {
        if (!linked.has(task.k)) continue;
        const on = linked.get(task.k);
        if (plan.on[task.k] !== on) changes.push(task.t + (on ? ' 넣기' : ' 빼기'));
        plan.on[task.k] = on;
      }
      if (a.size) {
        plan.size = {'10': 0, '20': 0, '30': 1, '40': 2, '50': 3}[a.size];
        changes.push('집 크기 ' + sizes[plan.size][0]);
      }
      if (a.way) {
        plan.mode = a.way === 'turn' ? 'turnkey' : 'direct';
        changes.push('공사 방식 ' + options.way[a.way]);
      }
      const preview = $('preview');
      preview.replaceChildren();
      if (raw === null) preview.append(el('p', '저장된 일정이 없어 기본 일정으로 시작합니다.'));
      if (changes.length) {
        const ul = el('ul', '');
        ul.append(...changes.map(c => el('li', c)));
        preview.append(ul);
      } else preview.append(el('p', '바뀌는 공정이 없습니다.'));
      if (unmatched.length) preview.append(el('p', '일정에서 따로 확인할 공사는 ' + unmatched.join(', ') + '입니다.'));
      pending = {raw, plan};
      $('confirm').hidden = false;
      write('plan-status', '');
      $('cancel').focus();
    }

    $('plan').onclick = preparePlan;
    $('cancel').onclick = () => {
      pending = null;
      $('confirm').hidden = true;
      $('plan').focus();
    };
    $('apply').onclick = () => {
      if (!pending || invalid) return;
      let message;
      try {
        if (localStorage.getItem(planKey) !== pending.raw) {
          message = '다른 창에서 일정이 바뀌었습니다. 다시 불러와서 확인합니다.';
        } else {
          localStorage.setItem(planKey, JSON.stringify(pending.plan));
          message = '일정에 반영했습니다. 공사 일정에서 날짜와 공정 순서를 확인합니다.';
        }
      } catch {
        message = '일정을 저장하지 못했습니다. 기존 일정은 그대로 두었습니다.';
      }
      pending = null;
      $('confirm').hidden = true;
      write('plan-status', message);
      $('plan').focus();
    };

    function summary() {
      const a = record.a;
      const chosen = k => list(a[k]).map(v => options[k][v]).filter(Boolean).join(', ');
      const line = values => values.filter(Boolean).join(' · ') || '상담 때 확인합니다.';
      const family = line([a.people ? a.people + '명' : '', chosen('has'), chosen('stay')]);
      const house = line([a.built ? a.built + '년 준공' : '', chosen('size'), chosen('expand'), chosen('spot')]);
      const history = parts.filter(k => validYear(a.last[k])).map(k => last[k] + ' ' + a.last[k] + '년');
      const text = ['우리 집 공사 상담 요약', '', '가족과 생활', family, '', '집 상태', house];
      if (history.length) text.push('최근 공사 ' + history.join(', '));
      if (a.way) text.push('공사 방식 ' + chosen('way'));
      if ($('with-budget').checked && a.budget !== null) text.push('예산 ' + a.budget.toLocaleString('ko-KR') + '만원');
      text.push('', '공사 범위');
      for (const g of grades) {
        const names = result.rows.filter(w => w.grade === g).map(w => w.t);
        text.push(titles[g] + '  ' + (names.join(', ') || '없음'));
      }
      text.push('', '가장 중요한 것', chosen('value') || '상담 때 정합니다.', '', '물어볼 것',
        '현장을 보고 꼭 추가하거나 빼도 되는 공사가 있습니까?',
        '공사별 자재비와 인건비, 추가 비용을 나누어 받을 수 있습니까?',
        '공사를 마치는 날과 하자 보수 범위는 어떻게 됩니까?');
      if (a.expand === 'plan') text.push('확장에 필요한 허가와 단열 공사는 어디까지 포함됩니까?');
      write('text', text.join('\n'));
    }
    $('make').onclick = () => {
      summary();
      $('brief').hidden = false;
      $('text').focus();
    };
    $('with-budget').onchange = () => {
      if (!$('brief').hidden) summary();
      write('copy-status', '');
    };
    $('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('text').textContent);
        write('copy-status', '요약을 복사했습니다.');
      } catch {
        const range = document.createRange();
        range.selectNodeContents($('text'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        write('copy-status', '자동으로 복사하지 못했습니다. 위에서 선택한 글을 직접 복사합니다.');
      }
    };
    $('print').onclick = () => {
      const paper = el('div', $('text').textContent);
      paper.id = 's-paper';
      document.body.append(paper);
      document.body.classList.add('s-print');
      const clean = () => {
        document.body.classList.remove('s-print');
        paper.remove();
      };
      window.addEventListener('afterprint', clean, {once: true});
      try { window.print(); } catch { clean(); }
    };

    $('export').onclick = () => {
      const blob = new Blob([JSON.stringify(record, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'iw-start.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    $('import').onchange = async event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        const saved = JSON.parse(await file.text());
        if (!valid(saved)) throw new Error();
        replace(saved.a, '기록을 불러왔습니다. 이전 기록으로 되돌릴 수 있습니다.');
      } catch {
        write('record-status', '파일 형식이나 입력값을 확인합니다. 원래 기록은 그대로 두었습니다.');
      }
    };
    $('reset').onclick = () => replace(empty(), '조사 내용을 비웠습니다. 이전 기록으로 되돌릴 수 있습니다.');
    $('undo').onclick = () => {
      if (!undo) return;
      fill(undo);
      undo = null;
      $('undo').disabled = true;
      $('with-budget').checked = false;
      $('brief').hidden = true;
      refresh();
      write('record-status', '이전 기록으로 되돌렸습니다.');
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
