(() => {
  'use strict';

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const integer = v => Number.isSafeInteger(v) && v >= 0;
  const known = v => v !== null && v !== undefined && v !== '';
  const list = v => Array.isArray(v) ? v : [v];
  const exact = (o, keys) => object(o) && Object.keys(o).length === keys.length && keys.every(k => own(o, k));
  const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !v.startsWith('0000') && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
  const grades = ['must', 'good', 'skip'];
  const selects = ['way', 'stay', 'size', 'expand'];
  const groups = ['has', 'spot', 'value'];
  const numbers = ['people', 'built', 'budget'];
  const oldFields = [...selects, ...groups, ...numbers, 'last'];
  const fields = [...oldFields, 'family', 'pick', 'start', 'move'];
  const key = 'iw-start';
  const planKey = 'iw-plan';
  const copy = v => JSON.parse(JSON.stringify(v));
  const empty = () => ({way: '', people: null, has: [], stay: '', built: null,
    size: '', expand: '', spot: [], last: {}, budget: null, value: [],
    family: [], pick: {}, start: '', move: ''});

  function upgrade(saved) {
    if (!object(saved) || saved.v !== 1) return saved;
    if (!exact(saved, ['v', 'a', 'sum']) || !exact(saved.a, oldFields)) return null;
    return {v: 2, a: {...saved.a, family: [], pick: {}, start: '', move: ''}, sum: {...saved.sum}};
  }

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

  const selected = (a, w) => own(a.pick, w.k) ? a.pick[w.k] : w.grade === 'must';
  const chosen = (a, rows) => rows.filter(w => selected(a, w)).map(w => w.k);
  const family = a => a.family.filter(p => p.h !== null).map(({h, main, age, sex}) => ({h, main, age, sex}));

  if (typeof module !== 'undefined' && module.exports) module.exports = {decide, upgrade};
  if (typeof document === 'undefined') return;
  const IW = window.IW = window.IW || {};
  if (!Array.isArray(IW.brief)) IW.brief = [];
  IW.start = {decide, upgrade, family: () => [], chosen: () => []};

  function init() {
    const $ = id => document.getElementById('s-' + id);
    if (!$('data') || $('data').dataset.ready) return;
    $('data').dataset.ready = '1';
    const {works, grades: titles, options, last, labels, tasks, spare, sizes} = JSON.parse($('data').textContent);
    const year = new Date().getFullYear();
    const parts = Object.keys(last);
    const workKeys = new Set(works.map(w => w.k));
    const validYear = n => integer(n) && n > 0 && n <= year;
    const option = (k, v) => typeof v === 'string' && (v === '' || own(options[k], v));
    const validHeight = h => h === null || (integer(h) && h >= 50 && h <= 220);

    function valid(saved) {
      if (!exact(saved, ['v', 'a', 'sum']) || saved.v !== 2 ||
          !exact(saved.sum, grades) || !grades.every(g => integer(saved.sum[g]))) return false;
      const a = saved.a;
      if (!exact(a, fields) || !object(a.last) || !object(a.pick)) return false;
      if (!selects.every(k => option(k, a[k]))) return false;
      if (!groups.every(k => Array.isArray(a[k]) && new Set(a[k]).size === a[k].length &&
          a[k].every(v => typeof v === 'string' && own(options[k], v)))) return false;
      if ((a.people !== null && (!integer(a.people) || a.people < 1)) ||
          (a.budget !== null && !integer(a.budget)) || (a.built !== null && !validYear(a.built))) return false;
      if (!Object.entries(a.last).every(([k, v]) => own(last, k) &&
          (v === false || v === null || (validYear(v) && (a.built === null || v >= a.built))))) return false;
      if (![a.start, a.move].every(v => v === '' || date(v))) return false;
      if (!Object.entries(a.pick).every(([k, v]) => workKeys.has(k) && typeof v === 'boolean')) return false;
      if (!Array.isArray(a.family) || a.family.length > 8 ||
          (a.family.length && a.people !== a.family.length)) return false;
      const ids = new Set();
      return a.family.every(p => {
        if (!exact(p, ['id', 'sex', 'age', 'h', 'main']) ||
            !(integer(p.id) || (typeof p.id === 'string' && p.id.trim().length > 0)) ||
            ids.has(String(p.id)) || !option('sex', p.sex) || !option('age', p.age) ||
            !validHeight(p.h) || typeof p.main !== 'boolean') return false;
        ids.add(String(p.id));
        return true;
      });
    }

    function load(raw) {
      const saved = JSON.parse(raw);
      const next = upgrade(saved);
      if (!valid(next)) throw new Error('기록 형식');
      return {saved: next, migrated: saved.v === 1};
    }

    if (!$('inputs')) {
      const stored = () => {
        try { return load(localStorage.getItem(key)).saved.a; }
        catch { return empty(); }
      };
      IW.start.family = () => family(stored());
      IW.start.chosen = () => {
        const a = stored();
        return chosen(a, decide(a, works, year).rows);
      };
      return;
    }

    const boxes = k => [...$('inputs').querySelectorAll(`input[name="s-${k}"]`)];
    const write = (id, text) => { $(id).textContent = text; };
    const el = (tag, text = '') => {
      const e = document.createElement(tag);
      e.textContent = text;
      return e;
    };
    const button = text => {
      const b = el('button', text);
      b.type = 'button';
      return b;
    };
    const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
    const memberRows = () => [...$('members').children];
    const memberField = (row, k) => row.querySelector(`[name="s-${k}"]`);
    const memberUndo = [];
    const pickButtons = new Map();
    const clearing = new Set();
    let a, record, result, undo, pending, manualPeople;
    let locked = false;
    let lastRaw = null;
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    let invalid = false;
    let memberSerial = 0;
    let briefText = '';
    let briefVersion = 0;

    IW.start.family = () => record ? family(record.a) : [];
    IW.start.chosen = () => record ? chosen(record.a, result.rows) : [];

    function makeMember(p) {
      const row = $('member-template').content.firstElementChild.cloneNode(true);
      row.memberId = p.id;
      for (const k of ['sex', 'age', 'h']) memberField(row, k).value = p[k] ?? '';
      memberField(row, 'main').checked = p.main;
      const error = row.querySelector('.s-error');
      error.id = 's-height-error-' + ++memberSerial;
      memberField(row, 'h').setAttribute('aria-describedby', error.id);
      row.querySelector('.s-remove').onclick = () => {
        const next = row.nextElementSibling;
        memberUndo.push(() => $('members').insertBefore(row, next));
        row.remove();
        familyChanged();
        $('undo-member').focus();
      };
      return row;
    }

    function syncPeople() {
      const rows = memberRows();
      const n = rows.length;
      rows.forEach((row, i) => {
        const title = '식구 ' + (i + 1);
        row.setAttribute('aria-label', title);
        row.querySelector('.s-person-title').textContent = title;
        row.querySelector('.s-remove').setAttribute('aria-label', title + ' 빼기');
      });
      $('people').disabled = n > 0;
      $('people').value = n || manualPeople || '';
      $('add-member').disabled = n >= 8;
      $('undo-member').disabled = !memberUndo.length;
      write('family-count', n ? `식구 ${n}명을 적었습니다. 함께 살 사람 수에 반영했습니다.` : '식구를 적지 않으면 사람 수를 직접 적습니다.');
    }

    function familyChanged() {
      syncPeople();
      refresh();
    }

    $('add-member').onclick = () => {
      const rows = memberRows();
      if (rows.length >= 8) return;
      if (!rows.length) manualPeople = $('people').value;
      const ids = new Set(rows.map(row => String(row.memberId)));
      let id = 1;
      while (ids.has(String(id))) id++;
      const row = makeMember({id, sex: '', age: '', h: null, main: false});
      $('members').append(row);
      memberUndo.push(() => row.remove());
      familyChanged();
      memberField(row, 'sex').focus();
    };
    $('undo-member').onclick = () => {
      const reverse = memberUndo.pop();
      if (!reverse) return;
      reverse();
      familyChanged();
      if ($('undo-member').disabled) $('add-member').focus();
    };

    function fill(value, live = false) {
      const previous = a;
      const changed = k => !live || !same(previous[k], value[k]);
      a = copy(value);
      if (!live) clearing.clear();
      if (changed('family')) {
        memberUndo.length = 0;
        $('members').replaceChildren(...a.family.map(makeMember));
      }
      if (changed('family') || changed('people')) {
        manualPeople = a.family.length ? '' : a.people ?? '';
        syncPeople();
      }
      for (const k of [...selects, ...numbers, 'start', 'move']) {
        if (changed(k)) $(k).value = a[k] ?? '';
      }
      for (const k of ['has', 'spot']) for (const box of boxes(k)) box.checked = a[k].includes(box.value);
      for (const k of parts) {
        const v = a.last[k];
        if (live && previous.last[k] === v) continue;
        $('never-' + k).checked = v === false;
        $('last-' + k).value = validYear(v) ? v : '';
      }
      renderValues();
    }

    function read() {
      invalid = false;
      function number(k, isYear = false) {
        const input = $(k);
        const value = input.value === '' ? null : input.valueAsNumber;
        let error = '';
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
      for (const k of ['has', 'spot']) {
        const checked = boxes(k).filter(b => b.checked).map(b => b.value);
        a[k] = [...a[k].filter(v => checked.includes(v)), ...checked.filter(v => !a[k].includes(v))];
      }
      a.family = memberRows().map(row => {
        const field = k => memberField(row, k);
        const input = field('h');
        const h = input.value === '' ? null : input.valueAsNumber;
        const bad = input.validity.badInput || !validHeight(h);
        input.setAttribute('aria-invalid', String(bad));
        row.querySelector('.s-error').textContent = bad ? '50부터 220까지 정수로 적습니다.' : '';
        row.querySelector('svg').style.height = ((bad || h === null ? 160 : h) / 2) + 'px';
        if (bad) invalid = true;
        return {id: row.memberId, sex: field('sex').value, age: field('age').value,
          h: bad ? null : h, main: field('main').checked};
      });
      if (a.family.length) a.people = a.family.length;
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
          else if (a.last[k] !== null) delete a.last[k];
        }
      }
    }

    function renderValues() {
      const order = a.value;
      for (const b of $('values').querySelectorAll('button')) {
        const i = order.indexOf(b.value);
        pressed(b, i >= 0);
        b.textContent = (i >= 0 ? (i + 1) + '. ' : '') + options.value[b.value];
      }
      $('order').replaceChildren(...order.map((k, i) => {
        const li = el('li');
        const actions = el('span');
        actions.className = 's-rank-actions';
        li.append(el('strong', `${i + 1}순위 ${options.value[k]}`), actions);
        for (const step of [-1, 1]) {
          const label = step < 0 ? '앞으로' : '뒤로';
          const b = button(label);
          const to = i + step;
          b.disabled = to < 0 || to >= order.length;
          b.setAttribute('aria-label', options.value[k] + ' ' + label);
          b.onclick = () => {
            [order[i], order[to]] = [order[to], order[i]];
            renderValues();
            refresh();
            const buttons = $('order').children[to].querySelectorAll('button');
            const target = buttons[step < 0 ? 0 : 1];
            (target.disabled ? buttons[step < 0 ? 1 : 0] : target).focus();
            write('value-count', `${options.value[k]}을 ${to + 1}순위로 옮겼습니다.`);
          };
          actions.append(b);
        }
        return li;
      }));
      write('value-count', order.length + '개를 골랐습니다.');
    }
    $('values').onclick = event => {
      const b = event.target.closest('button[name="s-value"]');
      if (!b) return;
      const i = a.value.indexOf(b.value);
      if (i < 0) a.value.push(b.value);
      else a.value.splice(i, 1);
      renderValues();
      refresh();
    };

    function buildPicks() {
      const sections = new Map();
      for (const w of works) {
        if (!sections.has(w.group)) {
          const field = el('fieldset');
          const buttons = el('div');
          buttons.className = 'pick';
          field.append(el('legend', w.group), buttons);
          $('picks').append(field);
          sections.set(w.group, buttons);
        }
        const b = button(w.t);
        b.dataset.work = w.k;
        b.name = 's-pick';
        b.value = w.k;
        b.onclick = () => {
          const row = result.rows.find(r => r.k === w.k);
          const on = !selected(a, row);
          if (on === (row.grade === 'must')) delete a.pick[w.k];
          else a.pick[w.k] = on;
          refresh();
        };
        sections.get(w.group).append(b);
        pickButtons.set(w.k, b);
      }
    }
    $('pick-reset').onclick = () => {
      a.pick = {};
      refresh();
    };

    function renderPicks() {
      let count = 0;
      for (const w of result.rows) {
        const on = selected(a, w);
        pressed(pickButtons.get(w.k), on);
        if (on) count++;
      }
      write('pick-count', `공사 ${count}개를 켜고 ${result.rows.length - count}개를 껐습니다.`);
    }

    const dialog = $('results');
    let activeGrade = 'must';
    function showTab(g, focus = false) {
      activeGrade = g;
      for (const k of grades) {
        const tab = $('title-' + k);
        const on = k === g;
        tab.setAttribute('aria-selected', String(on));
        pressed(tab, on);
        tab.tabIndex = on ? 0 : -1;
        $('panel-' + k).hidden = !on;
      }
      $('panels').scrollTop = 0;
      if (focus) $('title-' + g).focus();
    }
    function renderDetails() {
      for (const g of grades) {
        write('title-' + g, `${titles[g]} ${result.sum[g]}개`);
        const items = result.rows.filter(w => w.grade === g).map(w => {
          const li = el('li');
          li.append(el('strong', w.t));
          if (w.changed) {
            const mark = el('span', '우리 집 조건 반영');
            mark.className = 's-mark';
            li.append(mark);
          }
          const link = el('a', w.label + ' 보기');
          link.href = w.href;
          const picture = el('a', '그림으로 보기');
          picture.href = w.page + '.html#' + w.id;
          li.append(el('p', w.why), link, picture);
          return li;
        });
        $('list-' + g).replaceChildren(...(items.length ? items : [el('li', '해당하는 공사가 없습니다.')]));
      }
    }
    function afterClose() {
      dialog.hidden = true;
      dialog.removeAttribute('open');
      dialog.classList.remove('s-modal', 's-inline');
      $('result').classList.remove('s-expanded');
      $('detail').setAttribute('aria-expanded', 'false');
      $('detail').focus();
    }
    function closeDetails() {
      if (dialog.classList.contains('s-modal') && dialog.open) dialog.close();
      else afterClose();
    }
    $('detail').onclick = () => {
      if (!dialog.hidden) return closeDetails();
      renderDetails();
      dialog.hidden = false;
      $('detail').setAttribute('aria-expanded', 'true');
      if (typeof dialog.showModal === 'function') {
        dialog.classList.add('s-modal');
        try { dialog.showModal(); }
        catch { dialog.classList.remove('s-modal'); }
      }
      if (!dialog.classList.contains('s-modal')) {
        dialog.classList.add('s-inline');
        dialog.setAttribute('open', '');
        $('result').classList.add('s-expanded');
      }
      showTab('must', true);
    };
    $('close').onclick = closeDetails;
    dialog.addEventListener('close', () => { if (!dialog.open) afterClose(); });
    dialog.addEventListener('click', event => {
      if (event.target === dialog && dialog.classList.contains('s-modal')) closeDetails();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && dialog.classList.contains('s-inline')) closeDetails();
    });
    $('tabs').onclick = event => {
      const tab = event.target.closest('[data-grade]');
      if (tab) showTab(tab.dataset.grade, true);
    };
    $('tabs').onkeydown = event => {
      const i = grades.indexOf(activeGrade);
      const at = {ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3,
        ArrowDown: (i + 1) % 3, ArrowUp: (i + 2) % 3, Home: 0, End: 2};
      if (!own(at, event.key)) return;
      event.preventDefault();
      showTab(grades[at[event.key]], true);
    };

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
      const whole = must.filter(w => !w.rooms.length).length;
      write('home-note', '색이 든 방에 꼭 할 공사가 있습니다.' + (whole ? ` 집 전체 공사는 ${whole}개입니다.` : ''));
    }

    function render() {
      $('count').replaceChildren(...grades.map(g => {
        const count = el('div');
        count.append(el('small', titles[g]), el('b', result.sum[g] + '개'));
        return count;
      }));
      write('detail', `꼭 할 공사 ${result.sum.must}개 자세히 보기`);
      paint();
      renderPicks();
      if (!dialog.hidden) renderDetails();
      const names = result.missing.map(k => k.startsWith('last.') ? last[k.slice(5)] + ' 공사 연도' : labels[k]);
      write('missing', names.length > 2 ? `빈칸 ${names.length}개를 채우면 추천이 달라질 수 있습니다.` :
        names.length ? names.join(', ') + ' 항목을 채우면 추천이 달라질 수 있습니다.' : '입력한 내용으로 공사를 나눴습니다.');
    }

    function latest() {
      let raw;
      try { raw = localStorage.getItem(key); }
      catch {
        write('storage', '이 브라우저에서는 기록을 저장하지 못할 수 있습니다. 기록을 파일로 내보낼 수 있습니다.');
        return null;
      }
      if (raw === lastRaw) return {raw};
      if (raw === null) return {raw, a: {...empty(), way: currentWay()}};
      try {
        const {saved, migrated} = load(raw);
        return {raw, a: saved.a, migrated};
      } catch {
        locked = true;
        write('storage', '저장된 기록을 읽지 못했습니다. 원래 기록을 보호하기 위해 자동 저장을 멈췄습니다. 새 기록은 파일로 내보낼 수 있습니다.');
        return null;
      }
    }

    function sync(checkWay = false) {
      if (locked || invalid) {
        // 다른 칸을 고치는 중이라 저장을 멈췄어도 위쪽 막대에서 바꾼 방식은 따라간다.
        if (checkWay && matchWay()) refresh();
        return;
      }
      const next = latest();
      const changed = next && next.raw !== lastRaw;
      if (!changed && !checkWay) return;
      const input = document.activeElement;
      if (changed && input && (
        [...numbers, 'start', 'move'].some(k => input === $(k) && a[k] !== next.a[k]) ||
        parts.some(k => input === $('last-' + k) && a.last[k] !== next.a.last[k]) ||
        (input === $('people') || input.name === 's-h') && !same(a.family, next.a.family)
      )) {
        input.addEventListener('blur', () => sync(checkWay), {once: true});
        return;
      }
      if (changed) {
        lastRaw = next.raw;
        if (a.way !== next.a.way) write('way-status', '');
        fill(next.a, true);
        write('storage', '');
      }
      // 다른 창의 조사만 받아올 때는 그 창에서 저장한 방식을 유지한다.
      const adjusted = matchWay(checkWay);
      if (changed || adjusted) refresh(adjusted);
    }

    function save(previous) {
      if (locked) return;
      const next = latest();
      if (!next) return;
      if (next.raw !== lastRaw) {
        const merged = {...next.a};
        if (previous) {
          for (const k of fields) {
            if (!same(previous[k], a[k])) merged[k] = a[k];
          }
        }
        const ok = previous && valid({...record, a: merged});
        lastRaw = next.raw;
        fill(ok ? merged : next.a, true);
        refresh(false);
        if (!ok) {
          write('storage', '다른 창의 기록을 불러왔습니다. 바꾼 내용을 다시 확인합니다.');
          return;
        }
      }
      try {
        const raw = JSON.stringify(record);
        localStorage.setItem(key, raw);
        lastRaw = raw;
        write('storage', '');
      } catch {
        write('storage', '이 브라우저에 저장하지 못했습니다. 닫기 전에 기록을 내보냅니다.');
      }
    }

    function clearCopy() {
      briefVersion++;
      write('copy-status', '');
      $('plain').hidden = true;
      $('plain').value = '';
    }

    function refresh(persist = true) {
      read();
      pending = null;
      $('confirm').hidden = true;
      write('plan-status', '');
      clearCopy();
      write('invalid', invalid ? '표시된 칸을 확인합니다. 고치기 전에는 새 결과를 저장하지 않습니다.' : '');
      for (const k of ['plan', 'make', 'export', 'copy', 'print', 'detail', 'pick-reset']) $(k).disabled = invalid;
      for (const b of pickButtons.values()) b.disabled = invalid;
      if (invalid) {
        $('brief').hidden = true;
        return;
      }
      const previous = record?.a;
      result = decide(a, works, year);
      record = {v: 2, a: copy(a), sum: result.sum};
      render();
      if (persist) save(previous);
      if (!$('brief').hidden) summary();
    }

    const currentWay = () => IW.way?.get?.() ?? document.documentElement.dataset.way ?? '';

    function setWay() {
      write('way-status', '');
      try {
        if (typeof IW.way?.set === 'function' && IW.way.set($('way').value) !== false) return true;
      } catch {}
      write('way-status', '공사 방식을 적용하지 못했습니다. 위쪽 막대에서 방식을 고릅니다.');
      return false;
    }

    function matchWay(allowChange = true) {
      const way = currentWay();
      if (!way) {
        write('way-status', a.way ?
          '지금 안내서는 전체 보기입니다. ‘이 방식으로 안내서 보기’를 누르면 여기서 고른 방식에 맞춰 보여 줍니다.' : '');
        return false;
      }
      if (!allowChange || way === a.way || (way !== 'turn' && way !== 'self')) return false;
      if (a.way) {
        undo = copy(invalid && record ? record.a : a);
        $('undo').disabled = false;
        write('way-status', `안내서에서 고른 대로 공사 방식을 ${options.way[way]}로 바꿨습니다. 이전 답으로 돌아가려면 되돌리기를 누르세요.`);
      } else write('way-status', '');
      $('way').value = way;
      return true;
    }

    function replace(value, message, remember = true) {
      undo = remember ? record.a : null;
      $('undo').disabled = !undo;
      resetShare();
      fill(value);
      refresh();
      if (a.way) setWay();
      else write('way-status', '');
      write('record-status', message);
    }

    const initial = latest();
    lastRaw = initial?.raw ?? null;
    buildPicks();
    fill(initial?.a ?? {...empty(), way: currentWay()});
    const adjusted = matchWay();
    refresh(adjusted || Boolean(initial?.migrated));

    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) sync();
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted) sync(true);
    });

    $('inputs').addEventListener('input', event => {
      const input = event.target;
      if (input === $('start') || input === $('move')) {
        if (input.value || input.validity.badInput) clearing.delete(input);
        return;
      }
      if (input.name === 's-age') {
        const flag = {baby: 'baby', child: 'child', teen: 'child', senior: 'senior'}[input.value];
        if (flag) boxes('has').find(b => b.value === flag).checked = true;
      }
      if (input === $('people') && !input.disabled) manualPeople = input.value;
      write('record-status', '');
      refresh();
      if (input === $('way')) setWay();
    });

    for (const k of ['start', 'move']) {
      const input = $(k);
      const commit = value => {
        clearing.delete(input);
        if (a[k] === value) return;
        a[k] = value;
        write('record-status', '');
        refresh();
      };
      input.addEventListener('change', () => {
        if (date(input.value)) commit(input.value);
        else if (!input.value && !input.validity.badInput) {
          if (document.activeElement === input) clearing.add(input);
          else commit('');
        }
      });
      input.addEventListener('blur', () => {
        if (clearing.has(input) && !input.value && !input.validity.badInput) commit('');
        else if (!date(input.value)) input.value = a[k];
        clearing.delete(input);
      });
    }

    $('use-way').onclick = () => {
      if (setWay()) write('way-status', '안내서에 공사 방식을 적용했습니다.');
    };
    document.addEventListener('iw-way', () => {
      write('way-status', '');
      sync(true);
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
      const chosenKeys = new Set(IW.start.chosen());
      for (const w of result.rows) {
        const sameNode = tasks.filter(t => t.node === w.node);
        const task = tasks.find(t => t.k === w.k) ||
          (['pipe', 'heat'].includes(w.k) && tasks.find(t => t.k === 'plumb')) ||
          (sameNode.length === 1 ? sameNode[0] : null);
        if (!task) {
          if (chosenKeys.has(w.k)) unmatched.push(w.t);
          continue;
        }
        linked.set(task.k, Boolean(linked.get(task.k)) || chosenKeys.has(w.k));
      }
      for (const task of tasks) {
        if (!linked.has(task.k)) continue;
        const on = linked.get(task.k);
        if (plan.on[task.k] !== on) changes.push(task.t + (on ? ' 넣기' : ' 빼기'));
        plan.on[task.k] = on;
      }
      if (a.start || a.move) {
        plan.base = a.start ? 'start' : 'move';
        plan.date = a.start || a.move;
        changes.push(labels[plan.base] + ' ' + plan.date);
      }
      if (a.size) {
        plan.size = {'10': 0, '20': 0, '30': 1, '40': 2, '50': 3}[a.size];
        changes.push('집 크기 ' + sizes[plan.size][0]);
      }
      if (a.expand === 'plan' && !plan.expand) {
        plan.expand = true;
        changes.push('확장이나 벽 철거 넣기');
      }
      if (a.way) {
        plan.mode = a.way === 'turn' ? 'turnkey' : 'direct';
        changes.push('공사 방식 ' + options.way[a.way]);
      }
      const preview = $('preview');
      preview.replaceChildren();
      if (raw === null) preview.append(el('p', '저장된 일정이 없어 기본 일정으로 시작합니다.'));
      if (changes.length) {
        const ul = el('ul');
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

    const headings = ['구분', '항목', '우리 집 조건과 고른 내용', '물어볼 것'];
    function summary() {
      clearCopy();
      const a = record.a;
      const rows = [];
      const line = values => values.filter(Boolean).join(', ') || '상담 때 확인합니다.';
      const names = (k, values = list(a[k])) => values.map(v => options[k][v]).filter(Boolean).join(', ');
      const personal = $('with-family').checked;
      const has = personal ? a.has : a.has.filter(k => !['baby', 'child', 'senior'].includes(k));
      rows.push(['가족', '함께 살 사람과 생활', line([a.people ? a.people + '명' : '', names('has', has), names('stay')]),
        '생활 동선과 안전을 위해 바꿀 곳이 있습니까?']);
      if (personal && a.family.length) {
        const members = a.family.map((p, i) => {
          const info = [options.age[p.age], options.sex[p.sex], p.h === null ? '' : p.h + 'cm',
            p.main ? '주방을 주로 사용' : ''].filter(Boolean);
          return `식구 ${i + 1} ${info.join(' ') || '정보 없음'}`;
        });
        rows.push(['가족', '식구별 조건', members.join(', '), '조리대와 수납장 높이를 어떻게 맞춥니까?']);
      }
      rows.push(['집', '집 상태', line([a.built ? a.built + '년 준공' : '', names('size'), names('expand'), names('spot')]),
        a.expand === 'plan' ? '확장 허가와 단열 공사는 어디까지 포함됩니까?' : '현장에서 먼저 점검할 곳은 어디입니까?']);
      const history = parts.filter(k => validYear(a.last[k]) || a.last[k] === false)
        .map(k => last[k] + (a.last[k] === false ? ' 공사한 적 없음' : ' ' + a.last[k] + '년'));
      if (history.length) rows.push(['집', '최근 공사', history.join(', '), '다시 쓰거나 보수할 수 있는 곳은 어디입니까?']);
      rows.push(['일정', '희망 날짜', line([a.start ? '착공 ' + a.start : '', a.move ? '입주 ' + a.move : '']),
        '공사를 마치는 날과 입주할 수 있는 날은 언제입니까?']);
      rows.push(['공사 범위', '공사 방식', names('way') || '미정', '업체와 집주인이 각각 맡을 일은 무엇입니까?']);
      const included = new Map();
      const keys = new Set(IW.start.chosen());
      for (const w of result.rows) {
        if (!keys.has(w.k)) continue;
        if (!included.has(w.group)) included.set(w.group, []);
        included.get(w.group).push(w.t);
      }
      if (!included.size) rows.push(['공사 범위', '진행할 공사', '고른 공사가 없습니다.', '꼭 필요한 공사가 있습니까?']);
      for (const [group, items] of included) {
        rows.push(['공사 범위', group, items.join(', '), '견적에 포함되는 일과 추가 비용은 무엇입니까?']);
      }
      rows.push(['중요한 것', '우선순위', line(a.value.map((k, i) => `${i + 1}순위 ${options.value[k]}`)),
        '우선순위를 지키려면 무엇을 먼저 정해야 합니까?']);
      if ($('with-budget').checked && a.budget !== null) {
        rows.push(['예산', '희망 예산', a.budget.toLocaleString('ko-KR') + '만원',
          '자재비와 인건비, 추가 비용을 나누어 받을 수 있습니까?']);
      }
      let missed = false;
      for (const provider of IW.brief) {
        try {
          const extra = provider();
          if (!Array.isArray(extra)) throw new Error();
          for (const row of extra) {
            if (!Array.isArray(row) || row.length !== 4 || !row.every(v => typeof v === 'string' || Number.isFinite(v))) {
              missed = true;
              continue;
            }
            rows.push(row.map(String));
          }
        } catch { missed = true; }
      }
      const table = el('table');
      table.className = 's-brief-table';
      table.append(el('caption', '우리 집 공사 상담 요약'));
      const head = table.createTHead().insertRow();
      for (const title of headings) {
        const th = el('th', title);
        th.scope = 'col';
        head.append(th);
      }
      const body = table.createTBody();
      for (const row of rows) {
        const tr = body.insertRow();
        row.forEach((text, i) => {
          const td = tr.insertCell();
          td.dataset.l = headings[i];
          td.textContent = text;
        });
      }
      $('text').replaceChildren(table);
      briefText = [headings, ...rows].map(row => row.map(v => v.replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
      if (missed) write('copy-status', '다른 도구의 일부 내용을 불러오지 못했습니다. 표를 확인합니다.');
    }

    function resetShare() {
      $('with-budget').checked = false;
      $('with-family').checked = false;
      $('brief').hidden = true;
      $('text').replaceChildren();
      briefText = '';
      clearCopy();
    }
    $('make').onclick = () => {
      summary();
      $('brief').hidden = false;
      $('text').focus();
    };
    for (const k of ['with-budget', 'with-family']) {
      $(k).onchange = () => {
        if (!$('brief').hidden) summary();
        else clearCopy();
      };
    }
    $('copy').onclick = async () => {
      const version = briefVersion;
      const text = briefText;
      const html = $('text').querySelector('table').outerHTML;
      $('plain').hidden = true;
      try {
        const item = new ClipboardItem({
          'text/html': new Blob([html], {type: 'text/html'}),
          'text/plain': new Blob([text], {type: 'text/plain'})
        });
        await navigator.clipboard.write([item]);
        if (version === briefVersion) write('copy-status', '요약표를 복사했습니다.');
        return;
      } catch {}
      if (version !== briefVersion) return;
      try {
        await navigator.clipboard.writeText(text);
        if (version === briefVersion) write('copy-status', '칸을 탭으로 나누어 복사했습니다.');
      } catch {
        if (version !== briefVersion) return;
        $('plain').value = text;
        $('plain').hidden = false;
        $('plain').focus();
        $('plain').select();
        write('copy-status', '자동으로 복사하지 못했습니다. 아래에서 선택한 글을 직접 복사합니다.');
      }
    };
    $('print').onclick = () => {
      const paper = el('div');
      paper.id = 's-paper';
      paper.append($('text').querySelector('table').cloneNode(true));
      document.body.append(paper);
      document.body.classList.add('s-print');
      const clean = () => {
        document.body.classList.remove('s-print');
        paper.remove();
        window.removeEventListener('afterprint', clean);
      };
      window.addEventListener('afterprint', clean);
      try { window.print(); }
      catch {
        clean();
        write('copy-status', '인쇄 창을 열지 못했습니다. 브라우저의 인쇄 설정을 확인합니다.');
      }
    };

    $('export').onclick = () => IW.save('iw-start.json', JSON.stringify(record, null, 2), 'application/json');
    $('import').onchange = async event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      try {
        const {saved} = load(await file.text());
        replace(saved.a, '기록을 불러왔습니다. 이전 기록으로 되돌릴 수 있습니다.');
      } catch {
        write('record-status', '파일 형식이나 입력값을 확인합니다. 원래 기록은 그대로 두었습니다.');
      }
    };
    $('reset').onclick = () => {
      if (JSON.stringify(record.a) === JSON.stringify(empty())) return; // 두 번 눌러도 되돌릴 기록을 지키려고 이미 빈 조사는 그대로 둔다
      replace(empty(), '조사 내용을 비웠습니다. 이전 기록으로 되돌릴 수 있습니다.');
    };
    $('undo').onclick = () => {
      if (undo) replace(undo, '이전 기록으로 되돌렸습니다.', false);
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
