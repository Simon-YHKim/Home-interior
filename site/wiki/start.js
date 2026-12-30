(() => {
  'use strict';

  const IW = window.IW = window.IW || {};
  const S = IW.survey;
  const $ = id => document.getElementById('s-' + id);
  const root = document.getElementById('tool');
  if (!root || !$('data') || !S || $('data').dataset.ready) return;
  $('data').dataset.ready = '1';

  const data = JSON.parse($('data').textContent);
  const steps = S.STEPS;
  // 산출물 장까지 넣은 실제 순서
  const order = S.STAGES.flatMap(s => [...s.steps, s.end]);
  const year = new Date().getFullYear();
  const key = 'iw-start';
  const fields = Object.keys(S.empty());
  const parts = Object.keys(data.last);
  const amounts = Object.keys(data.money);
  const axes = ['EI', 'SN', 'TF', 'JP'];
  const aliases = {'s-schedule': 'record', 's-share': 'record', 's-record': 'record', 's-scope': 'pick'};
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const copy = v => JSON.parse(JSON.stringify(v));
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const write = (id, text) => { $(id).textContent = text; };
  const all = (selector, node = root) => [...node.querySelectorAll(selector)];
  const el = (tag, text = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const fmt = n => n.toLocaleString('ko-KR');
  const pad = n => String(n).padStart(2, '0');
  const isYear = n => Number.isInteger(n) && n >= 1 && n <= year;
  const knownYear = n => typeof n === 'number' && isYear(n);
  const choices = all('input[data-choice]');
  const progress = root.querySelector('.st-progress');
  const narrow = matchMedia('(max-width: 30em)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const single = {sick: ['none'], style: ['unsure'], parts: ['unsure']};
  const undoMembers = [];
  const invalid = new Set();
  const deferred = new Set();
  let state;
  let lastRaw;
  let locked = false;
  let settingWay = false;
  let current = '';
  let returnStep = steps[0];
  let visitFocus = 'when';
  let visitTimer;
  let manualPeople = null;
  let serial = 0;

  function currentWay() {
    try {
      const v = IW.way?.get?.() ?? document.documentElement.dataset.way ?? '';
      return v === 'turn' || v === 'self' ? v : '';
    } catch {
      return '';
    }
  }

  function matchWay() {
    if (settingWay || currentWay() === state.a.way) return;
    settingWay = true;
    try {
      if (!IW.way || IW.way.set(state.a.way) === false) throw new Error();
    } catch {
      write('sync-note', '안내서에 공사 방식을 적용하지 못했어요. 위쪽에서 방식을 다시 골라 주세요.');
    } finally {
      settingWay = false;
    }
  }

  let ask = null;
  try {
    const raw = localStorage.getItem('iw-ask');
    if (raw !== null) ask = JSON.parse(raw);
  } catch (reason) {
    // 저장소가 막힌 경우는 아래의 저장 안내가 알린다
    if (reason instanceof SyntaxError) write('sync-note', '이전에 답한 공사 방식 기록을 읽지 못했어요. 원래 기록은 그대로 두었어요.');
  }

  function make(a, seen) {
    const result = S.grade(a, data.works, year);
    const on = S.chosen(a, result.rows);
    return {a, rows: result.rows, sum: result.sum, missing: result.missing, on, seen};
  }

  function saved(s) {
    return {v: S.VERSION, a: s.a, sum: s.sum, on: s.on, seen: s.seen};
  }

  function checked(a, seen) {
    try {
      if (!object(a) || !Array.isArray(seen) || Object.keys(a).length !== fields.length ||
          !fields.every(k => own(a, k))) return null;
      const next = make(a, seen);
      return S.valid(saved(next), data, year) ? next : null;
    } catch {
      return null;
    }
  }

  function defaults(withAsk) {
    const a = S.empty();
    if (withAsk && ask?.v === 1 && object(ask.a)) {
      for (const k of S.CORE) {
        if (['self', 'turn', 'unsure'].includes(ask.a[k])) a.visit[k] = ask.a[k];
      }
    }
    a.way = currentWay();
    return make(a, []);
  }

  // 다른 쪽에서 바꾼 공사 방식이 기록에 남은 예전 방식보다 최신이다
  function storedWay() {
    try {
      return localStorage.getItem('iw-way') !== null;
    } catch {
      return false;
    }
  }

  function decode(raw, initial = false) {
    const original = JSON.parse(raw);
    const next = S.upgrade(original, ask);
    if (!next || !S.valid(next, data, year)) throw new Error();
    const a = copy(next.a);
    // 다른 창에서 받은 v5의 빈 값은 선택 해제다.
    if ((initial && (!a.way || storedWay())) || (original.v !== S.VERSION && !a.way)) a.way = currentWay();
    const result = checked(a, next.seen);
    if (!result) throw new Error();
    return {result, migrated: original.v !== S.VERSION || !same(original, saved(result))};
  }

  function latest(initial = false) {
    let raw;
    try {
      raw = localStorage.getItem(key);
    } catch {
      write('storage', '이 브라우저에서는 기록을 저장하지 못할 수 있어요. 닫기 전에 조사 기록을 파일로 내보내 주세요.');
      return null;
    }
    if (!initial && raw === lastRaw) return {raw};
    try {
      if (raw === null) {
        const result = defaults(initial);
        return {raw, result, migrated: initial && (Object.keys(result.a.visit).length > 0 || Boolean(result.a.way))};
      }
      return {raw, ...decode(raw, initial)};
    } catch {
      locked = true;
      write('storage', '저장된 기록을 읽지 못했어요. 원래 기록을 보호하려고 자동 저장을 멈췄어요. 새 기록은 파일로 내보내 주세요.');
      return null;
    }
  }

  function save() {
    if (locked) return;
    try {
      const raw = JSON.stringify(saved(state));
      localStorage.setItem(key, raw);
      lastRaw = raw;
      write('storage', '');
    } catch {
      write('storage', '이 브라우저에 저장하지 못했어요. 닫기 전에 조사 기록을 파일로 내보내 주세요.');
    }
  }

  function compatible(k, list, added) {
    if (!single[k] || !added) return list;
    return single[k].includes(added) ? [added] : list.filter(v => !single[k].includes(v));
  }

  function mergeList(k, base, patch, remote) {
    const kept = remote.filter(v => !base.includes(v) || patch.includes(v));
    for (const v of patch) {
      if (!base.includes(v) && !kept.includes(v)) kept.push(v);
    }
    if (patch.every(v => base.includes(v)) && base.every(v => patch.includes(v))) {
      return [...patch.filter(v => kept.includes(v)), ...kept.filter(v => !patch.includes(v))];
    }
    return compatible(k, kept, patch.find(v => !base.includes(v)));
  }

  function mergeFamily(base, patch, remote) {
    const byId = (list, id) => list.find(p => String(p.id) === String(id));
    const out = [];
    for (const p of remote) {
      const old = byId(base, p.id);
      const local = byId(patch, p.id);
      if (old && !local) continue;
      out.push(old && local ? S.mergeMap(old, local, p) : p);
    }
    for (const p of patch) {
      if (!byId(base, p.id) && !byId(out, p.id)) out.push(p);
    }
    return out;
  }

  function repairHistory(fixed, last) {
    if (fixed === 'none') return Object.fromEntries(parts.map(k => [k, false]));
    if (fixed === 'all') return Object.fromEntries(parts.map(k => [k, knownYear(last[k]) ? last[k] : null]));
    if (fixed === 'part') return Object.fromEntries(Object.entries(last).filter(([, value]) => value !== false));
    return {};
  }

  function merge(base, local, remote) {
    const a = {...remote};
    for (const k of fields) {
      if (same(base[k], local[k])) continue;
      if (k === 'mbti') {
        // 네 축을 따로 합쳐 다른 창에서 고른 글자를 지우지 않는다
        const [was, now, there] = [base, local, remote].map(v => v.mbti || '----');
        const letters = [...there].map((v, i) => (was[i] === now[i] ? v : now[i])).join('');
        a.mbti = letters === '----' ? '' : letters;
      } else if (object(local[k]) && object(base[k]) && object(remote[k])) {
        a[k] = S.mergeMap(base[k], local[k], remote[k]);
      } else if (k === 'family') {
        a.family = mergeFamily(base.family, local.family, remote.family);
      } else if (Array.isArray(local[k])) {
        a[k] = mergeList(k, base[k], local[k], remote[k]);
      } else {
        a[k] = local[k];
      }
    }
    if (a.family.length) a.people = a.family.length;
    if (!['apt', 'mixed'].includes(a.type)) a.plan = '';
    // 평수를 비우고 크기만 고른 창이 나중이면 앞서 적은 평수를 비운다
    if (local.area === null && base.size !== local.size) a.area = null;
    if (a.area !== null) a.size = S.bucket(a.area);
    a.date = dateParts(a.built, ...a.date.split('-'));
    if (a.fixed !== 'part') a.last = repairHistory(a.fixed, a.last);
    return a;
  }

  function publish(next, persist, remote = false, reset = false) {
    const previous = state;
    state = next;
    if (reset || (remote && !same(previous.a.family, state.a.family))) {
      undoMembers.length = 0;
      manualPeople = state.a.family.length ? null : state.a.people;
    }
    if (reset) {
      for (const input of invalid) error(input, '');
      invalid.clear();
      deferred.clear();
    }
    if (persist) save();
    matchWay();
    render(previous, remote, reset);
    document.dispatchEvent(new CustomEvent('iw-start'));
  }

  function commit(patch, seen = state.seen, replace = false) {
    if (!object(patch) || !Object.keys(patch).every(k => fields.includes(k))) return false;
    let local;
    try {
      local = replace ? copy(patch) : {...state.a, ...copy(patch)};
    } catch {
      return false;
    }
    if (!checked(local, seen)) return false;
    let next = null;
    let remote = false;
    const disk = locked ? null : latest();
    if (disk?.result) {
      remote = true;
      lastRaw = disk.raw;
      if (!replace) {
        const merged = merge(state.a, local, disk.result.a);
        const combined = [...new Set([...disk.result.seen, ...seen])];
        next = checked(merged, combined);
        if (!next) {
          publish(disk.result, false, true);
          write('sync-note', '다른 창의 기록을 불러왔어요. 방금 바꾼 내용을 다시 확인해 주세요.');
          return false;
        }
      }
    }
    if (!next) next = checked(local, [...seen]);
    if (!next) return false;
    const overrides = {...next.a.pick};
    for (const row of next.rows) {
      if (!own(overrides, row.k)) continue;
      const base = row.grade === 'must' || (row.grade === 'good' && row.hit);
      if (overrides[row.k] === base) delete overrides[row.k];
    }
    if (!same(overrides, next.a.pick)) next = make({...next.a, pick: overrides}, next.seen);
    if (!replace && !remote && same(saved(state), saved(next))) return true;
    write('sync-note', '');
    publish(next, true, remote, replace);
    return true;
  }

  function set(patch) {
    return commit(patch);
  }

  function replace(a, seen = []) {
    return commit(a, seen, true);
  }

  function sync(checkWay = false) {
    const disk = locked ? null : latest();
    if (disk?.result) {
      lastRaw = disk.raw;
      let next = disk.result;
      if (checkWay && next.a.way !== currentWay()) {
        next = make({...next.a, way: currentWay()}, next.seen);
      }
      write('storage', '');
      publish(next, disk.migrated || !same(next.a, disk.result.a), true);
    } else if (checkWay && currentWay() !== state.a.way) {
      set({way: currentWay()});
    }
  }

  const initial = latest(true);
  lastRaw = initial?.raw ?? null;
  state = initial?.result ?? defaults(true);
  manualPeople = state.a.family.length ? null : state.a.people;
  IW.start = {
    data,
    get: () => state,
    set,
    replace,
    go,
    family: () => state.a.family.filter(p => p.h !== null).map(({h, main, age, sex}) => ({h, main, age, sex})),
    chosen: () => [...state.on],
  };
  if (initial?.migrated) save();
  matchWay();

  function error(input, message) {
    const id = input.getAttribute('aria-describedby');
    const note = id && document.getElementById(id);
    if (note) note.textContent = message;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      invalid.add(input);
    } else {
      input.removeAttribute('aria-invalid');
      invalid.delete(input);
    }
  }

  function fill(input, value, remote = false, force = false) {
    if (!input) return;
    const text = value == null ? '' : String(value);
    if (!force && (invalid.has(input) || document.activeElement === input)) {
      if (remote && input.value !== text) deferred.add(input);
      return;
    }
    if (input.value !== text) input.value = text;
    if (force) error(input, '');
    deferred.delete(input);
  }

  function numeric(input, min, max, amount = false) {
    const text = amount ? input.value.replace(/,/g, '').trim() : input.value;
    if (input.validity.badInput || (text !== '' && !/^\d+$/.test(text))) {
      error(input, '정수로 적어 주세요.');
      return undefined;
    }
    const n = text === '' ? null : Number(text);
    if (n !== null && (!Number.isSafeInteger(n) || n < min || n > max)) {
      const range = max === Number.MAX_SAFE_INTEGER ? `${min} 이상` : `${min}부터 ${max}까지`;
      error(input, max === Number.MAX_SAFE_INTEGER && n > 0 ? '너무 큰 수예요. 다시 확인해 주세요.' :
        `${range}의 정수로 적어 주세요.`);
      return undefined;
    }
    error(input, '');
    return n;
  }

  function numberInput(id, min, max, change) {
    const input = $(id);
    input.addEventListener('input', () => {
      deferred.delete(input);
      const n = numeric(input, min, max);
      if (n === undefined) return;
      if (!change(n)) error(input, '다른 칸에 적은 값과 맞는지 확인해 주세요.');
    });
  }

  function formatAmount(input, n) {
    const digits = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, '').length;
    input.value = n === null ? '' : fmt(n);
    let pos = 0;
    let count = 0;
    while (pos < input.value.length && count < digits) {
      if (/\d/.test(input.value[pos])) count++;
      pos++;
    }
    input.setSelectionRange(pos, pos);
  }

  function amountInput(id, change) {
    const input = $(id);
    input.addEventListener('input', () => {
      deferred.delete(input);
      const n = numeric(input, id === 'price' ? 1 : 0, Number.MAX_SAFE_INTEGER, true);
      if (n === undefined) return;
      formatAmount(input, n);
      if (!change(n)) error(input, '금액을 다시 확인해 주세요.');
    });
  }

  function memberField(row, k) {
    return row.querySelector(`[name="s-${k}"]`);
  }

  function memberRows() {
    return [...$('members').children];
  }

  function newMember(list) {
    const ids = new Set(list.map(p => String(p.id)));
    // 두 창에서 한 명씩 더해도 번호가 겹치지 않게 한다
    let id;
    do id = 1 + Math.floor(Math.random() * 1e12); while (ids.has(String(id)));
    return {id, sex: '', age: '', h: null, main: false};
  }

  // 누른 단추가 잠기면 옆 단추로 초점을 옮긴다
  function hop(from, to) {
    if (from.disabled && !to.disabled) to.focus({preventScroll: true});
  }

  function familyChange(list, people = list.length || manualPeople) {
    const before = {family: copy(state.a.family), people: state.a.people};
    if (!before.family.length) manualPeople = before.people;
    // 저장 중 다른 창의 식구가 합쳐지면 이 기록도 함께 비운다.
    undoMembers.push(before);
    if (!set({family: list, people})) {
      undoMembers.pop();
      return false;
    }
    return true;
  }

  function addMember(focus = true) {
    const list = [...state.a.family];
    if (list.length >= 8) return;
    list.push(newMember(list));
    if (familyChange(list) && focus) memberField($('members').lastElementChild, 'sex').focus();
  }

  function removeMember(id) {
    const list = state.a.family.filter(p => p.id !== id);
    if (familyChange(list)) (undoMembers.length ? $('undo-member') : $('add-member')).focus();
  }

  function makeMember(p) {
    const row = $('member-template').content.firstElementChild.cloneNode(true);
    row.memberId = p.id;
    const message = row.querySelector('.s-error');
    message.id = 's-height-error-' + ++serial;
    memberField(row, 'h').setAttribute('aria-describedby', message.id);
    for (const k of ['sex', 'age', 'h', 'main']) {
      const input = memberField(row, k);
      input.addEventListener(k === 'h' ? 'input' : 'change', () => {
        if (!state.a.family.some(person => person.id === row.memberId)) {
          write('sync-note', '다른 창에서 이 식구를 빼서 변경 내용을 저장하지 못했어요.');
          $('add-member').focus();
          return;
        }
        deferred.delete(input);
        const value = k === 'h' ? numeric(input, 50, 220) : k === 'main' ? input.checked : input.value;
        if (value === undefined) return;
        const family = state.a.family.map(person => person.id === row.memberId ? {...person, [k]: value} : person);
        const patch = {family};
        if (k === 'age') {
          const flag = {baby: 'baby', child: 'child', teen: 'child', senior: 'senior'}[value];
          if (flag && !state.a.has.includes(flag)) patch.has = [...state.a.has, flag];
        }
        set(patch);
      });
    }
    row.querySelector('.s-remove').onclick = () => removeMember(row.memberId);
    return row;
  }

  function renderFamily(remote, force) {
    const a = state.a;
    const rows = memberRows();
    for (const row of rows) {
      if (a.family.some(p => p.id === row.memberId)) continue;
      if (remote && !force && row.contains(document.activeElement)) {
        deferred.add(document.activeElement);
        continue;
      }
      for (const input of all('input,select', row)) {
        invalid.delete(input);
        deferred.delete(input);
      }
      row.remove();
    }
    a.family.forEach((p, i) => {
      let row = rows.find(r => r.memberId === p.id);
      if (!row) row = makeMember(p);
      if ($('members').children[i] !== row && !row.contains(document.activeElement)) {
        $('members').insertBefore(row, $('members').children[i] || null);
      }
      const title = '식구 ' + (i + 1);
      row.setAttribute('aria-label', title);
      row.querySelector('.s-person-title').textContent = title;
      row.querySelector('.s-remove').setAttribute('aria-label', title + ' 빼기');
      for (const k of ['sex', 'age', 'h']) fill(memberField(row, k), p[k], remote, force);
      const main = memberField(row, 'main');
      if (!remote || document.activeElement !== main) main.checked = p.main;
      else deferred.add(main);
      row.querySelector('svg').style.height = ((p.h ?? 160) / 2) + 'px';
    });
    const n = a.family.length;
    fill($('people'), a.people, remote, force || n > 0);
    $('people').disabled = n > 0;
    $('add-member').disabled = n >= 8;
    $('undo-member').disabled = !undoMembers.length;
    $('minus').disabled = !n && a.people === null;
    $('plus').disabled = n >= 8;
    write('family-count', n ? `식구 ${n}명을 함께 살 사람 수에 반영했어요.` : '식구를 한 명씩 더해 주세요.');
  }

  $('add-member').onclick = () => addMember();
  $('undo-member').onclick = () => {
    const previous = undoMembers.pop();
    if (!previous) return;
    if (!set(previous)) undoMembers.push(previous);
    $('undo-member').disabled = !undoMembers.length;
    if ($('undo-member').disabled) ($('add-member').disabled ? $('minus') : $('add-member')).focus();
  };
  $('plus').onclick = () => {
    if (state.a.family.length) addMember(false);
    else {
      const n = (state.a.people ?? 0) + 1;
      if (set({people: n})) {
        manualPeople = n;
        fill($('people'), n, false, true);
      }
    }
    hop($('plus'), $('minus'));
  };
  $('minus').onclick = () => {
    const a = state.a;
    if (a.family.length) {
      // 마지막 한 명을 빼면 앞서 적은 사람 수로 돌아가지 않고 비운다
      if (a.family.length === 1 && familyChange([], null)) manualPeople = null;
      else if (a.family.length > 1) familyChange(a.family.slice(0, -1));
    } else {
      const n = a.people > 1 ? a.people - 1 : null;
      if (set({people: n})) {
        manualPeople = n;
        fill($('people'), n, false, true);
      }
    }
    hop($('minus'), $('plus'));
  };
  numberInput('people', 1, Number.MAX_SAFE_INTEGER, n => {
    if (!set({people: n})) return false;
    manualPeople = n;
    return true;
  });

  function dateParts(built, month, day) {
    if (!month) return '';
    const days = [31, (built === null || built % 400 === 0 || (built % 4 === 0 && built % 100 !== 0)) ? 29 : 28,
      31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return month + (day && Number(day) <= days[Number(month) - 1] ? '-' + day : '');
  }

  function updateDate() {
    const date = dateParts(state.a.built, $('month').value, $('day').value);
    if (set({date})) {
      const [month, day] = date.split('-');
      $('month').value = month || '';
      $('day').value = day || '';
    }
  }

  $('month').onchange = updateDate;
  $('day').onchange = updateDate;
  numberInput('area', 1, 300, n => set({area: n, size: n === null ? '' : S.bucket(n)}));
  numberInput('built', 1, year, n => {
    if (n !== null && Object.values(state.a.last).some(v => knownYear(v) && v < n)) return false;
    const [month, day] = state.a.date.split('-');
    return set({built: n, date: dateParts(n, month, day)});
  });
  for (const k of parts) {
    numberInput('last-' + k, 1, year, n => {
      if (n !== null && state.a.built !== null && n < state.a.built) return false;
      return set({last: {...state.a.last, [k]: n}});
    });
  }
  $('stay').onchange = () => set({stay: $('stay').value});
  for (const k of ['budget', 'spare', 'price']) {
    amountInput(k, n => set({[k]: n}));
  }
  for (const k of amounts) {
    amountInput('money-' + k, n => {
      const money = {...state.a.money};
      if (n === null) delete money[k];
      else money[k] = n;
      return set({money});
    });
  }

  function putAmount(k, n) {
    if (set({[k]: n})) fill($(k), n === null ? '' : fmt(n), false, true);
  }

  for (const n of [500, 1000]) {
    $('add-' + n).onclick = () => putAmount('budget', (state.a.budget ?? 0) + n);
  }
  $('clear-budget').onclick = () => putAmount('budget', null);
  for (const pct of [10, 15]) {
    $('spare-' + pct).onclick = () => {
      if (state.a.budget !== null) putAmount('spare', Math.round(state.a.budget * pct / 100));
    };
  }

  for (const k of ['start', 'move']) {
    const input = $(k);
    let clearing = false;
    input.addEventListener('input', () => {
      deferred.delete(input);
      if (input.value || input.validity.badInput) clearing = false;
    });
    input.addEventListener('change', () => {
      if (input.value && input.validity.valid) {
        clearing = false;
        set({[k]: input.value});
      } else if (!input.value && !input.validity.badInput) {
        if (document.activeElement === input) clearing = true;
        else set({[k]: ''});
      }
    });
    input.addEventListener('blur', () => {
      if (clearing && !input.value && !input.validity.badInput) set({[k]: ''});
      clearing = false;
      input.value = state.a[k];
    });
  }

  function selected(input, a) {
    const k = input.dataset.choice;
    const v = input.value;
    if (k === 'mbti') return a.mbti[Number(input.dataset.axis)] === v;
    if (k === 'visit') return a.visit[input.dataset.question] === v;
    if (k === 'last') return own(a.last, v) && a.last[v] !== false;
    if (Array.isArray(a[k])) return a[k].includes(v);
    return a[k] === v;
  }

  function choose(input, on) {
    const a = state.a;
    const k = input.dataset.choice;
    const v = input.value;
    let patch;
    if (k === 'mbti') {
      const letters = [...(a.mbti || '----')];
      letters[Number(input.dataset.axis)] = on ? v : '-';
      const mbti = letters.join('');
      patch = {mbti: mbti === '----' ? '' : mbti};
    } else if (k === 'visit') {
      visitFocus = input.dataset.question;
      const visit = {...a.visit};
      if (on) visit[visitFocus] = v;
      else delete visit[visitFocus];
      patch = {visit};
    } else if (k === 'last') {
      const last = {...a.last};
      if (on) last[v] = null;
      else delete last[v];
      patch = {last};
      if (a.fixed === 'all' && !on) patch.fixed = 'part';
      if (!on) {
        error($('last-' + v), '');
        fill($('last-' + v), '', false, true);
      }
    } else if (k === 'fixed') {
      const fixed = on ? v : '';
      patch = {fixed, last: repairHistory(fixed, a.last)};
      for (const p of parts) error($('last-' + p), '');
    } else if (k === 'size') {
      patch = {size: on ? v : '', area: null};
      fill($('area'), '', false, true);
    } else if (k === 'type') {
      const type = on ? v : '';
      patch = {type, plan: ['apt', 'mixed'].includes(type) ? a.plan : ''};
    } else if (Array.isArray(a[k])) {
      const values = a[k].filter(item => item !== v);
      if (on) values.push(v);
      patch = {[k]: compatible(k, values, on && v)};
    } else {
      patch = {[k]: on ? v : ''};
    }
    if (!set(patch)) renderChoices(false);
  }

  for (const input of choices) {
    if (input.dataset.choice === 'visit') {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        choose(input, true);
        clearTimeout(visitTimer);
        const advance = () => {
          visitFocus = nextQuestion(input.dataset.question);
          paintVisit();
        };
        if (calm.matches) advance();
        else visitTimer = setTimeout(advance, 300);
      });
    } else if (input.type === 'radio') {
      // 고른 카드를 다시 누르면 풀리는 동작을 키보드에서도 같게 한다
      input.addEventListener('keydown', event => {
        if (event.key !== ' ' || !selected(input, state.a)) return;
        event.preventDefault();
        choose(input, false);
        input.checked = selected(input, state.a);
      });
      input.addEventListener('click', () => {
        const on = !selected(input, state.a);
        choose(input, on);
        input.checked = selected(input, state.a);
      });
      input.addEventListener('change', () => {
        if (input.checked && !selected(input, state.a)) choose(input, true);
      });
    } else {
      input.addEventListener('change', () => choose(input, input.checked));
    }
  }

  for (const button of all('[data-type]', document.getElementById('who'))) {
    button.onclick = () => set({mbti: state.a.mbti === button.dataset.type ? '' : button.dataset.type});
  }

  function nextQuestion(after) {
    const i = S.CORE.indexOf(after) + 1;
    return [...S.CORE.slice(i), ...S.CORE.slice(0, i)].find(k => !state.a.visit[k]) || 'done';
  }

  for (const field of all('#visit fieldset[data-question]')) {
    const inspect = () => {
      clearTimeout(visitTimer);
      visitFocus = field.dataset.question;
      paintVisit();
    };
    field.addEventListener('focusin', inspect);
    field.addEventListener('click', inspect);
  }

  root.addEventListener('focusout', event => {
    const input = event.target;
    if (!deferred.has(input)) return;
    deferred.delete(input);
    requestAnimationFrame(() => {
      // 미뤄 둔 다른 창의 변경은 새로 초점을 받은 칸도 보호한다.
      if (document.activeElement !== input && !invalid.has(input)) renderFields(true, false);
    });
  });

  function renderChoices(remote) {
    const a = state.a;
    for (const input of choices) {
      const on = selected(input, a);
      if (remote && document.activeElement === input && input.checked !== on) {
        deferred.add(input);
        continue;
      }
      input.checked = on;
      if (input.dataset.choice === 'value') {
        const badge = input.parentElement.querySelector('.st-rank');
        const n = a.value.indexOf(input.value) + 1;
        const text = n ? String(n) : '';
        if (badge.textContent !== text) {
          badge.classList.remove('st-first');
          badge.textContent = text;
          if (n && n <= 3) {
            void badge.offsetWidth;
            badge.classList.add('st-first');
          }
        }
        input.setAttribute('aria-label', data.options.value[input.value] + (n ? ` ${n}순위` : ''));
      }
    }
    for (const button of all('[data-type]', document.getElementById('who'))) {
      button.setAttribute('aria-pressed', String(a.mbti === button.dataset.type));
    }
  }

  function renderFields(remote = false, force = false) {
    const a = state.a;
    renderChoices(remote && !force);
    renderFamily(remote, force);
    for (const k of ['area', 'built', 'start', 'move', 'stay']) fill($(k), a[k], remote, force);
    $('built').max = String(year);
    $('field-plan').hidden = !['apt', 'mixed'].includes(a.type);
    const [month, day] = a.date.split('-');
    fill($('month'), month, remote, force);
    fill($('day'), day, remote, force);
    $('day').disabled = !month;
    for (const option of $('day').options) {
      if (!option.value) continue;
      option.disabled = Boolean(month) && !dateParts(a.built, month, option.value).includes('-');
    }
    const age = year - a.built;
    write('age-tag', a.built === null ? '' : age >= 20 ? '20년 이상 구축' : age >= 10 ? '10년 이상' : '10년 미만');
    $('history').hidden = !['all', 'part'].includes(a.fixed);
    let repaired = 0;
    for (const k of parts) {
      const on = own(a.last, k) && a.last[k] !== false;
      if (on) repaired++;
      $('year-' + k).hidden = !on;
      const input = $('last-' + k);
      input.min = String(a.built ?? 1);
      input.max = String(year);
      fill(input, knownYear(a.last[k]) ? a.last[k] : '', remote, force);
    }
    $('year-detail').hidden = !repaired;
    for (const k of ['budget', 'spare', 'price']) fill($(k), a[k] === null ? '' : fmt(a[k]), remote, force);
    for (const k of amounts) {
      fill($('money-' + k), own(a.money, k) ? fmt(a.money[k]) : '', remote, force);
    }
    for (const pct of [10, 15]) $('spare-' + pct).disabled = a.budget === null;
  }

  const ns = 'http://www.w3.org/2000/svg';
  const ink = 'var(--ink)';
  const lineColor = 'var(--line-strong)';
  const paper = 'var(--paper)';
  const accent = 'var(--a)';
  const warm = 'var(--warm)';
  const face = 'var(--ink0)';
  const color = k => `var(--${k})`;

  function svg(parent, tag, attrs = {}, text) {
    const node = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== undefined) node.textContent = String(text);
    parent.append(node);
    return node;
  }

  function plot(k, height = 260) {
    const node = $('plot-' + k);
    node.replaceChildren();
    node.setAttribute('viewBox', `0 0 360 ${height}`);
    return node;
  }

  function rect(p, x, y, width, height, fill, attrs = {}) {
    return svg(p, 'rect', {x, y, width, height, fill, ...attrs});
  }

  function path(p, d, stroke = ink, width = 2, attrs = {}) {
    return svg(p, 'path', {d, fill: 'none', stroke, 'stroke-width': width,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...attrs});
  }

  function circle(p, cx, cy, r, fill, attrs = {}) {
    return svg(p, 'circle', {cx, cy, r, fill, ...attrs});
  }

  function label(p, x, y, text, cls = '', anchor = 'middle') {
    return svg(p, 'text', {x, y, class: cls, 'text-anchor': anchor}, text);
  }

  function dimension(p, x1, x2, y, text) {
    path(p, `M${x1} ${y - 5}v10m0 -5H${x2}m0 -5v10`, ink, 1.5);
    label(p, (x1 + x2) / 2, y - 8, text, 'eg');
  }

  function paintWho() {
    const a = state.a;
    const p = $('plot-who');
    if (!p.children.length) {
      p.setAttribute('viewBox', '0 0 360 222');
      axes.forEach((pair, i) => {
        const y = 30 + i * 53;
        rect(p, 42, y - 4, 276, 8, color('line-soft'), {rx: 4});
        for (const x of [42, 111, 180, 249, 318]) {
          path(p, `M${x} ${y - 6}v12`, lineColor, 1.5);
        }
        label(p, 18, y + 6, pair[0], 'strong');
        label(p, 342, y + 6, pair[1], 'strong');
        circle(p, 180, y, 9, paper, {stroke: ink, 'stroke-width': 2, class: 'st-axis-dot'});
      });
    }
    all('.st-axis-dot', p).forEach((dot, i) => {
      const index = axes[i].indexOf(a.mbti[i] || '-');
      dot.style.transform = `translateX(${index < 0 ? 0 : index === 0 ? -138 : 138}px)`;
      dot.setAttribute('fill', index < 0 ? paper : accent);
      dot.setAttribute('stroke', index < 0 ? ink : accent);
    });
    write('mbti', a.mbti);
    const tools = {J: ['공사 일정', 'plan.html'], P: ['자재 비교', 'pick-material.html'],
      S: ['실측표', 'measure.html'], N: ['삶에 맞게 공간을 푸는 법', 'living.html']};
    const names = [tools[a.mbti[3]], tools[a.mbti[1]]].filter(Boolean);
    const links = names.map(([title, href]) => {
      const a = el('a', title);
      a.href = href;
      return a;
    });
    $('tool-tip').replaceChildren(...(links.length ? links.flatMap((a, i) => i ? [' · ', a] : [a]) :
      ['평소에 가까운 쪽을 고르면 어울리는 도구를 알려 드려요.']));
    p.setAttribute('aria-label', a.mbti ? '고른 성향 ' + a.mbti : '아직 고르지 않은 네 가지 성향');
  }

  function paintFamily() {
    const a = state.a;
    const p = plot('family', 266);
    const n = Math.min(8, a.family.length || a.people || 1);
    const width = 248 / n;
    const base = 228;
    const scale = .88;
    path(p, `M49 25V${base}H310`, ink, 1.5);
    label(p, 24, 18, 'cm');
    for (const h of [0, 50, 100, 150, 200]) {
      const y = base - h * scale;
      path(p, `M44 ${y}H309`, lineColor, 1, {'stroke-dasharray': '3 5'});
      label(p, 39, y + 5, h, '', 'end');
    }
    const heights = [];
    let tallest = 0;
    let known = false;
    for (let i = 0; i < n; i++) {
      const person = a.family[i];
      const h = person?.h ?? 160;
      const example = person?.h == null;
      const x = 56 + width * (i + .5);
      const height = h * scale;
      const w = Math.min(width * .87, height * .39);
      const figure = $('member-template').content.querySelector('svg').cloneNode(true);
      figure.setAttribute('x', x - w / 2);
      figure.setAttribute('y', base - height);
      figure.setAttribute('width', w);
      figure.setAttribute('height', height);
      figure.setAttribute('preserveAspectRatio', 'none');
      figure.setAttribute('fill', example ? 'none' : color('b2'));
      figure.setAttribute('stroke', example ? ink : face);
      figure.setAttribute('stroke-width', '2');
      if (example) figure.setAttribute('stroke-dasharray', '5 4');
      p.append(figure);
      if (n <= 5) label(p, x, base - height - 5, h, example ? 'eg' : 'strong');
      if (!example) {
        known = true;
        tallest = Math.max(tallest, h);
        heights.push(`식구 ${i + 1} ${h}cm`);
      }
      if (person?.main) circle(p, x, base + 12, 4, ink);
    }
    const h = known ? tallest : 160;
    const top = base - h * scale;
    path(p, `M313 ${top}h10m-5 0V${base}m-5 0h10`, ink, 1.5);
    const middle = (top + base) / 2;
    const text = label(p, 343, middle, `${fmt(h * 10)} mm`, known ? '' : 'eg');
    text.setAttribute('transform', `rotate(-90 343 ${middle})`);
    write('heights', heights.length ? heights.join(' · ') :
      a.people ? `함께 살 사람 ${a.people}명` : '사람 수와 키를 적으면 그림이 달라져요.');
    p.setAttribute('aria-label', heights.join(', ') || '키 160cm인 식구의 예시');
  }

  function paintHome() {
    const a = state.a;
    const drawing = plot(current, 250);
    const p = svg(drawing, 'g');
    const plan = a.plan || 'unsure';
    const plans = {
      flat: '판상형은 방과 거실이 한 방향으로 나란한 집이에요.',
      tower: '타워형은 건물 가운데에 승강기가 있고 집이 두 방향으로 꺾여 있어요.',
      mix: '복합형은 판상형과 타워형을 섞은 집이에요.',
      unsure: '집 구조를 고르면 방과 거실의 배치를 그림으로 보여 드려요.',
    };
    const outline = {
      flat: 'M30 36H330V210H30Z',
      tower: 'M44 31H218V88H316V215H145V155H44Z',
      mix: 'M30 34H240V78H330V211H30Z',
      unsure: 'M30 36H330V210H30Z',
    };
    const walls = {
      flat: 'M30 112H104M126 112H227M249 112H330M112 112V210M240 112V210M159 36V88M210 36V88',
      tower: 'M44 91H120M145 91H218M145 91V155M218 88V135M218 157V215M245 144H316',
      mix: 'M30 109H99M123 109H225M247 109H330M111 109V211M238 109V211M154 34V83M202 34V83',
      unsure: 'M30 112H104M126 112H227M249 112H330M112 112V210M240 112V210',
    };
    svg(p, 'path', {d: outline[plan], fill: color('p1'), stroke: face, 'stroke-width': 5,
      'stroke-linejoin': 'round', ...(plan === 'unsure' ? {'stroke-dasharray': '8 6'} : {})});
    if (plan === 'tower') {
      rect(p, 147, 93, 68, 61, color('s2'));
      path(p, 'M149 95L213 152M213 95L149 152', face, 1.5);
      rect(p, 148, 157, 67, 55, color('r1'));
      label(p, 91, 68, '방', 'on-face');
      label(p, 268, 188, '거실', 'on-face');
      label(p, 181, 186, '방', 'on-face');
      path(p, 'M49 31H118M316 163V204', color('b3'), 7);
    } else {
      rect(p, 115, 115, 122, 92, color('r1'));
      rect(p, 34, 40, 73, 67, color('s1'));
      label(p, 71, 165, '방', 'on-face');
      label(p, 176, 165, '거실', 'on-face strong');
      label(p, 284, 165, '방', 'on-face');
      label(p, 71, 79, '주방', 'on-face');
      path(p, 'M45 210H95M132 210H219M259 210H315', color('b3'), 7);
    }
    path(p, walls[plan], face, 3);
    if (current === 'size') {
      const area = a.area ?? Number(a.size);
      const scale = area ? .25 + .8 * Math.sqrt(area / (area + 30)) : 1;
      p.setAttribute('transform', `translate(180 125) scale(${scale}) translate(-180 -125)`);
      for (const text of all('text', p)) text.remove();
      const size = a.area ? `${a.area}평 · ${(a.area * 3.3).toFixed(1)}㎡` : data.options.size[a.size];
      write('area-label', size || '평면 예시');
      drawing.setAttribute('aria-label', size ? size + ' 평면 예시' : '평면 예시');
      return;
    }
    dimension(p, ...(plan === 'tower' ? [218, 316] : [112, 240]), 239, '3,600 mm');
    write('plan-help', ['apt', 'mixed'].includes(a.type) ? plans[plan] :
      a.type ? `${data.options.type[a.type]}의 평면 예시예요.` : '주거 형태를 골라 주세요.');
    drawing.setAttribute('aria-label', [data.options.plan[a.plan], '평면 예시'].filter(Boolean).join(' '));
  }

  function stylePreview(art, key) {
    const box = $('art-style');
    const note = $('style-note');
    box.replaceChildren();
    note.replaceChildren();
    if (!art) return;
    const style = data.styles[key];
    const picture = art.cloneNode(true);
    if (!style) {
      box.append(picture);
      return;
    }
    // 카드의 바깥으로 이어진 무늬가 설명을 가리지 않도록 원래 그림의 경계를 유지한다.
    const room = svg(box, 'svg', {viewBox: '0 -24 240 186', 'font-size': 11, fill: ink,
      role: 'img', 'aria-label': style.look.join(', ')});
    picture.setAttribute('height', 136);
    room.append(picture);
    const [points, [from, to, item, mm]] = data.marks[key];
    points.forEach(([corner, x, y], i) => {
      const left = corner % 2 === 0;
      const top = corner < 2;
      const start = left ? 60 : 180;
      const d = `M${start} ${top ? -6 : 143}V${top ? 0 : 136}L${x} ${y}`;
      path(room, d, 'white', 2.5);
      path(room, d, face, 1);
      circle(room, x, y, 2.8, face, {stroke: 'white'});
      label(room, start, top ? -11 : 157, style.look[i]);
    });
    path(room, `M${from} 138v8m0-4H${to}m0-4v8`, ink, 1);
    label(room, (from + to) / 2, 158, `${item} ${mm.toLocaleString('ko-KR')} mm`, 'eg');
    if (key === 'steel') note.append(el('p', '쇠테리어: 스테인리스 같은 금속으로 꾸미는 스타일'));
    if (style.check) {
      const link = el('a', '먼저 확인할 것 · ' + style.check);
      link.href = style.href;
      note.append(link);
    }
    note.append(el('p', '그림의 치수(mm)는 예시입니다'));
  }

  function paintWish() {
    const selected = state.a[current];
    const last = selected.at(-1);
    const group = document.getElementById(current);
    const input = group.querySelector(`input[name="${current}"][value="${last}"]`);
    const art = input?.parentElement.querySelector('svg');
    if (current === 'style') stylePreview(art || group.querySelector('.st-card svg'), last || Object.keys(data.styles)[0]);
    else $('art-' + current).replaceChildren((art || group.querySelector('.st-card svg')).cloneNode(true));
    const label = data.options[current][last];
    // 스타일과 색·재질은 따로 센다
    const kind = k => current === 'style' && k in data.styles;
    const count = selected.filter(k => kind(k) === kind(last)).length;
    const caption = !last ? '그림을 고르면 크게 보여 드려요.' :
      count > 1 ? `${label} · ${count}개 선택` : label;
    write('caption-' + current, caption);
  }

  const changeRows = all('#change [data-change]');
  let latestChange = '';
  for (const row of changeRows) {
    const key = row.dataset.change;
    for (const button of all('button', row)) {
      button.onclick = () => {
        const change = {...state.a.change};
        if (change[key] === button.value) delete change[key];
        else change[key] = button.value;
        latestChange = key;
        set({change});
      };
    }
  }

  $('keep').onclick = () => {
    // 다른 창에서 방금 고른 답까지 읽고 정말 비어 있는 곳만 채운다
    const disk = locked ? null : latest();
    set({change: S.keepRest((disk?.result || state).a.change)});
  };

  function paintChange() {
    const {change} = state.a;
    const counts = {want: 0, done: 0, keep: 0};
    for (const row of changeRows) {
      const key = row.dataset.change;
      const value = change[key];
      const zone = document.getElementById('cz-' + key);
      zone.dataset.state = value || '';
      zone.classList.toggle('latest', latestChange === key);
      if (value) counts[value]++;
      for (const button of all('button', row)) {
        button.setAttribute('aria-pressed', String(value === button.value));
      }
    }
    $('keep').disabled = Object.keys(change).length === changeRows.length;
    write('change-want', `변경 ${counts.want}곳`);
    write('change-done', `이미 되어 있음 ${counts.done}곳`);
    write('change-keep', `유지 ${counts.keep}곳`);
  }

  function paintPlace() {
    const a = state.a;
    const p = plot('place', 274);
    const chosen = a.spot.includes('top') ? 0 : a.spot.includes('piloti') ? 4 :
      ({high: 0, mid: 2, low: 4}[a.floor] ?? -1);
    const target = chosen < 0 ? 2 : chosen;
    const y = 45 + target * 33;
    const piloti = a.spot.includes('piloti');
    const base = piloti ? 197 : 231;  // 필로티가 아니면 벽이 땅까지 내려온다
    path(p, 'M15 232H345', ink, 2);
    rect(p, 169, 27, 153, base - 27, color('p2'), {stroke: face, 'stroke-width': 2});
    svg(p, 'path', {d: `M322 27L341 17V${base - 10}L322 ${base}Z`, fill: color('p3'),
      stroke: a.spot.includes('end') ? accent : face, 'stroke-width': a.spot.includes('end') ? 5 : 2});
    svg(p, 'path', {d: 'M169 27L188 17H341L322 27Z', fill: color('p1'),
      stroke: a.spot.includes('top') ? accent : face, 'stroke-width': a.spot.includes('top') ? 5 : 2});
    for (let i = 0; i < 5; i++) {
      const top = 31 + i * 33;
      if (chosen === i) rect(p, 172, top, 147, 30, color('b1'), {stroke: face, 'stroke-width': 2});
      for (let j = 0; j < 3; j++) {
        const x = 181 + j * 47;
        rect(p, x, top + 6, 32, 18, color('gl'), {stroke: face, 'stroke-width': 1.5});
        path(p, `M${x + 16} ${top + 6}v18`, face, 1);
      }
      path(p, `M170 ${top + 30}H321`, face, 1);
    }
    if (piloti) {
      for (const x of [179, 236, 294]) rect(p, x, 197, 15, 34, color('c2'), {stroke: accent, 'stroke-width': 4});
    } else rect(p, 230, 203, 30, 28, color('c2'), {stroke: face, 'stroke-width': 1.5});
    if (chosen >= 0) {
      const at = chosen === 4 ? y - 13 : y;  // 맨 아래층은 사다리와 겹치지 않게 올린다
      path(p, `M153 ${at - 6}l7 6-7 6`, ink, 3);
      label(p, 144, at + 5, a.spot.includes('top') ? '맨 위층' :
        a.spot.includes('piloti') ? '필로티 위' : data.options.floor[a.floor], 'strong', 'end');
    }
    rect(p, 24, 202, 87, 20, color('b2'), {stroke: face, 'stroke-width': 2, rx: 3});
    svg(p, 'path', {d: 'M22 202V182H52L65 202Z', fill: color('p2'), stroke: face, 'stroke-width': 2});
    for (const x of [40, 92]) circle(p, x, 224, 8, color('s3'), {stroke: face, 'stroke-width': 2});
    const x1 = 79, y1 = 201;
    // 막힌 표시는 층 이름과 겹치지 않는 자리에 둔다
    const [x2, y2] = a.ladder !== 'no' ? [178, y] : chosen === 4 ? [112, 185] : [136, 154];
    const angle = Math.round(Math.atan2(y1 - y2, x2 - x1) * 180 / Math.PI);
    const ladder = svg(p, 'g', {transform: `translate(${x1} ${y1}) rotate(${-angle})`});
    const length = Math.hypot(x2 - x1, y2 - y1);
    const style = a.ladder === 'yes' ? {} : {'stroke-dasharray': '5 4'};
    path(ladder, `M0 -4H${length}M0 4H${length}`, ink, 2, style);
    for (let x = 7; x < length; x += 10) path(ladder, `M${x} -4v8`, ink, 1.5);
    if (a.ladder === 'no') {
      path(p, `M${x2 - 8} ${y2 - 8}l16 16m0 -16l-16 16`, warm, 5);
    }
    label(p, 52, 157, `${angle}°`, 'eg');
    path(p, 'M181 242v10m0 -5H213m0 -5v10', ink, 1.5);
    label(p, 222, 252, '창 폭 1,800 mm', 'eg', 'start');
    const notes = [data.options.floor[a.floor], ...a.spot.map(k => data.options.spot[k]),
      a.ladder ? '사다리차 ' + data.options.ladder[a.ladder] : ''].filter(Boolean);
    write('place-note', notes.join(' · ') || '층과 위치를 고르면 건물에 표시해요.');
    p.setAttribute('aria-label', notes.join(', ') || '건물과 사다리차의 예시');
  }

  const care = {
    mold: '외벽과 창가의 온도와 습도를 먼저 재요',
    dew: '외벽과 창가의 온도와 습도를 먼저 재요',
    leak: '물이 새는 곳을 찾기 전에는 마감을 덮지 않아요',
    rust: '수도관 교체 기록을 확인해요',
    crack: '금의 폭과 길이를 재고 사진을 남겨요',
    draft: '창틀 둘레의 틈을 확인해요',
    power: '자격 있는 전기 업체에 점검을 맡겨요',
    noise: '관리사무소에 배관 점검을 요청해요',
  };

  function paintSick() {
    const sick = state.a.sick;
    for (const mark of all('[data-mark]')) mark.hidden = !sick.includes(mark.dataset.mark);
    const messages = [...new Set(sick.map(k => care[k]).filter(Boolean))];
    $('care').replaceChildren(...messages.map(message => el('li', message)));
    write('sick-note', sick.length ? sick.map(k => data.options.sick[k]).join(' · ') :
      '불편한 곳을 고르면 그림에 표시해요.');
  }

  function paintFixed() {
    const a = state.a;
    const p = plot('fixed', 314);
    const dates = Object.values(a.last).filter(knownYear);
    // 준공 연도를 모르면 가장 이른 수리가 준공 선에 겹치지 않게 몇 해 앞에서 시작한다
    const first = a.built ?? (dates.length ? Math.min(...dates) - 3 : null);
    const x1 = 109, x2 = 264;
    label(p, x1, 18, a.built ? `${a.built}년` : '준공 연도 모름');
    label(p, x2, 18, `${year}년`);
    label(p, 185, 43, '수리');
    path(p, `M${x1} 50V297M${x2} 50V297`, lineColor, 1, {'stroke-dasharray': '4 4'});
    parts.forEach((k, i) => {
      const y = 64 + i * 28;
      const v = a.last[k];
      label(p, 2, y + 5, data.last[k], '', 'start');
      path(p, `M${x1} ${y}H${x2}`, lineColor, 2);
      circle(p, x1, y, 3, ink);
      if (knownYear(v)) {
        const x = first === year ? x2 : x1 + (x2 - x1) * (v - first) / (year - first);
        path(p, `M${x} ${y}H${x2}`, ink, 4);
        circle(p, x, y, 6, paper, {stroke: ink, 'stroke-width': 3});
        label(p, 354, y + 5, `${year - v}년`, 'strong', 'end');
      } else if (v === null) {
        circle(p, 185, y, 6, paper, {stroke: ink, 'stroke-width': 2, 'stroke-dasharray': '3 2'});
        label(p, 354, y + 5, '해 모름', '', 'end');
      } else if (v === false) {
        label(p, 354, y + 5, '수리 전', '', 'end');
      }
    });
    write('history-note', a.built ? `준공한 지 ${year - a.built}년이 지났어요. 숫자는 수리한 뒤 흐른 햇수예요.` :
      '준공 연도와 수리한 해를 적으면 지난 햇수를 표시해요.');
    p.setAttribute('aria-label', parts.filter(k => knownYear(a.last[k]))
      .map(k => `${data.last[k]} 수리 후 ${year - a.last[k]}년`).join(', ') || '부위별 수리 기록');
  }

  // 세로 배치에서는 입력 중인 매매가 칸 바로 아래에 눈금을 둔다.
  const stacked = matchMedia('(max-width: 56.1875em)');
  function placeGuide() {
    if (stacked.matches) $('price-note').parentElement.after($('guide'));
    else $('plot-money').parentElement.before($('guide'));
  }
  stacked.addEventListener('change', placeGuide);
  placeGuide();

  function ratioText(g) {
    if (g.pct === 5 && g.zone !== 'part') return g.zone === 'under' ? '5% 미만' : '5% 초과';
    if (g.pct === 10 && g.zone === 'between') return '10% 미만';
    if (g.pct === 15 && state.a.budget > g.price * .15) return '15% 초과';
    return g.pct + '%';
  }

  function paintMoney() {
    const a = state.a;
    const g = S.guide(a);
    write('price-note', g ? `${fmt(g.price)} → ${S.won(g.price)}` : '예: 60,000 → 6억 원');
    $('guide').hidden = !g;
    if (g) {
      $('guide').dataset.zone = g.zone;
      $('marker').hidden = g.pct === null;
      $('marker').style.setProperty('--position', Math.min(1, a.budget / (g.price * .15)));
      write('ratio', g.pct === null ? '예산을 적으면 위치를 표시해요. (견적 아님)' :
        `우리 예산은 매매가의 ${ratioText(g)} (견적 아님)`);
      write('guide-text', `부분 수선 참고 5% · ${S.won(g.part)}\n올수리 참고 10% · ${S.won(g.whole)}`);
    }
    const m = S.money(a);
    const p = plot('money', 192);
    const total = a.budget;
    const used = m.used;
    const over = total !== null && used > total;
    const max = Math.max(total ?? 0, used, 1);
    const w = 230;
    const colors = ['b1', 'r1', 's2', 'b2', 'r2', 's3', 'p2', 'c2'];
    label(p, 12, 22, '전체 예산', 'strong', 'start');
    label(p, 304, 22, '예비비', 'strong');
    rect(p, 12, 37, w, 91, paper, {rx: 4, stroke: lineColor, 'stroke-width': 1.5});
    let x = 12;
    const entries = m.items.filter(item => item.v > 0);
    for (const item of entries) {
      const width = w * item.v / max;
      const index = amounts.indexOf(item.k);
      rect(p, x, 38, width, 89, color(colors[index < 0 ? 0 : index]), {stroke: face, 'stroke-width': 1});
      if (width >= 50) {
        const pct = total ? Math.round(item.v / total * 100) : null;
        label(p, x + width / 2, 88, pct === null ? data.money[item.k] : `${pct}%`, 'on-face strong');
      }
      x += width;
    }
    if (total !== null) {
      const boundary = 12 + w * total / max;
      path(p, `M${boundary} 32V134`, over ? warm : ink, 3);
      if (over) {
        for (let x = boundary + 3; x < 241; x += 8) {
          path(p, `M${x} 42v80`, warm, 1.5);
        }
      }
    }
    rect(p, 273, 37, 62, 91, paper, {rx: 4, stroke: lineColor, 'stroke-width': 1.5});
    if (a.spare !== null && a.spare > 0) {
      const height = 89 * a.spare / Math.max(a.spare, total ?? 0, 1);
      rect(p, 274, 127 - height, 60, height, color('b2'), {stroke: face, 'stroke-width': 1});
    }
    label(p, 12, 155, total === null ? '예산 미정' : S.won(total), 'strong', 'start');
    label(p, 12, 181, `나눈 금액 ${S.won(used)}`, '', 'start');
    $('money-items').replaceChildren(...entries.map(item => {
      const row = el('div');
      const pct = total ? ` · ${Math.round(item.v / total * 100)}%` : '';
      row.append(el('span', data.money[item.k]), el('b', S.won(item.v) + pct));
      return row;
    }));
    $('money-left').classList.toggle('st-warn', over);
    write('money-left', total === null ? '전체 예산을 적어 주세요.' :
      over ? `예산보다 ${S.won(used - total)} 초과` : `남은 금액 ${S.won(total - used)}`);
    write('money-spare', a.spare === null ? '예비비는 전체 예산과 따로 적어요.' : `별도 예비비 ${S.won(a.spare)}`);
    p.setAttribute('aria-label', `${$('money-left').textContent} ${$('money-spare').textContent}`);
  }

  function paintValue() {
    const values = state.a.value;
    const p = plot('value', 255);
    const order = [1, 0, 2];
    const heights = [91, 62, 40];
    order.forEach((rank, i) => {
      const x = 15 + i * 110;
      const h = heights[rank];
      const y = 225 - h;
      rect(p, x, y, 110, h, color(['b2', 's2', 'r1'][rank]), {stroke: face, 'stroke-width': 1.5});
      label(p, x + 55, y + 27, rank + 1, 'on-face strong');
      const k = values[rank];
      if (!k) return;
      const input = choices.find(node => node.dataset.choice === 'value' && node.value === k);
      const art = input?.parentElement.querySelector('svg');
      if (art) {
        const clone = art.cloneNode(true);
        clone.setAttribute('x', x + 7);
        clone.setAttribute('y', y - 101);
        clone.setAttribute('width', 96);
        clone.setAttribute('height', 72);
        clone.setAttribute('aria-hidden', 'true');
        clone.classList.add('st-podium-art');
        p.append(clone);
      }
      label(p, x + 55, y - 9, data.options.value[k], 'strong');
    });
    path(p, 'M10 226H350', ink, 2);
    const text = values.map((k, i) => `${i + 1}순위 ${data.options.value[k]}`).join(' · ');
    write('order', text || '먼저 고른 세 가지가 시상대에 올라가요.');
    p.setAttribute('aria-label', text || '아직 고르지 않은 우선순위');
  }

  function paintVisit() {
    for (const art of all('[data-visit-art]')) art.hidden = art.dataset.visitArt !== visitFocus;
    for (const field of all('#visit fieldset')) {
      field.classList.toggle('st-current', field.dataset.question === visitFocus);
    }
  }

  function paintHouse() {
    const home = $('home');
    if (home.querySelector('svg')) return;
    const house = document.querySelector('#sick .st-house svg').cloneNode(true);
    for (const pin of home.querySelectorAll('.pin.must')) {
      for (const cell of house.querySelectorAll(`[data-room="${pin.dataset.room}"]`)) cell.classList.add('must');
    }
    home.firstElementChild.prepend(house);
  }

  const painters = {
    record: paintHouse,
    who: paintWho, family: paintFamily, home: paintHome, size: paintHome, place: paintPlace, sick: paintSick,
    style: paintWish, change: paintChange, parts: paintWish,
    fixed: paintFixed, money: paintMoney, value: paintValue, visit: paintVisit,
  };

  function renderProgress() {
    const stage = S.STAGES.find(s => s.steps.includes(current) || s.end === current);
    for (const link of all('.sg a')) {
      if (link.dataset.stage === stage.k) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    }
    $('result').href = '#' + stage.end;
    $('result').textContent = $('result').dataset[stage.end];
    // 좁은 화면에서는 누를 자리가 부족하므로 진행만 표시한다.
    const tag = narrow.matches ? 'span' : 'button';
    if (progress.dataset.stage !== stage.k || progress.firstChild.localName !== tag) {
      progress.dataset.stage = stage.k;
      progress.replaceChildren(...stage.steps.map(k => {
        const item = el(tag);
        item.dataset.go = k;
        item.title = document.getElementById('h-' + k).textContent;
        if (narrow.matches) item.setAttribute('role', 'img');
        else item.onclick = () => go(k);
        return item;
      }));
    }
    for (const item of progress.children) {
      const k = item.dataset.go;
      const answered = S.answered(state.a, k);
      item.classList.toggle('passed', state.seen.includes(k));
      item.classList.toggle('answered', answered);
      item.setAttribute('aria-label', item.title + (answered ? ', 답함' : state.seen.includes(k) ? ', 건너뜀' : ''));
      if (k === current) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    }
  }

  function showWarnings(open) {
    $('warnings').setAttribute('aria-expanded', String(open));
    $('alerts').hidden = !open;
  }

  $('warnings').onclick = () => showWarnings($('alerts').hidden);
  document.addEventListener('click', e => {
    if (!$('summary').contains(e.target)) showWarnings(false);
  });
  $('summary').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      showWarnings(false);
      $('warnings').focus({preventScroll: true});
    }
  });

  function renderSummary(announce) {
    const {a, rows, on} = state;
    const guide = S.guide(a);
    const warnings = S.warn(a, rows);
    $('short').hidden = !warnings.some(w => w.k === 'short');
    const values = [
      a.area ? a.area + '평' : data.options.size[a.size] || '평수 미정',
      a.budget === null ? '예산 미정' : '예산 ' + S.won(a.budget),
      guide?.pct == null ? '비율 미정' : '매매가의 ' + ratioText(guide),
      `공사 ${on.length}개`, `주의 ${warnings.length}개`,
    ];
    const changed = [];
    const cells = all('span,button', $('summary'));
    values.forEach((value, i) => {
      const cell = cells[i];
      if (cell.textContent === value) return;
      cell.textContent = value;
      changed.push(value);
      if (announce && !calm.matches) {
        cell.animate([{opacity: .5, transform: 'translateY(3px)'}, {opacity: 1, transform: 'none'}],
          {duration: 220, easing: 'ease-out'});
      }
    });
    if (announce && changed.length) write('announce', changed.join(', '));
    const target = {spare: 'money', over: 'money', short: 'money', extend: 'change', open: 'change'};
    const links = warnings.map(({k, t}) => {
      const link = el('a', t);
      const step = target[k] || 'pick';
      link.href = '#' + step;
      link.onclick = event => {
        showWarnings(false);
        if (step === current) {
          event.preventDefault();
          go(step);
        }
      };
      return link;
    });
    $('alerts').replaceChildren(...(links.length ? links : ['지금은 주의할 항목이 없어요.']));
  }

  function render(previous, remote = false, force = false) {
    renderFields(remote, force);
    renderProgress();
    renderSummary(true);
    if ((remote || force) && !same(previous.a.visit, state.a.visit)) {
      clearTimeout(visitTimer);
      visitFocus = nextQuestion();
    }
    if (current === 'value' && previous && same(previous.a.value, state.a.value) && !force) return;
    painters[current]?.();
  }

  function resume() {
    return order[order.indexOf(state.seen.at(-1)) + 1];
  }

  function validStep(name) {
    return order.includes(name);
  }

  function fromHash() {
    const name = location.hash.slice(1);
    if (!name) return resume();
    if (own(aliases, name)) return aliases[name];
    return validStep(name) ? name : steps[0];
  }

  function remember(step) {
    if (!steps.includes(step) || state.seen.includes(step)) return;
    commit({}, [...state.seen, step]);
  }

  function go(step) {
    if (own(aliases, step)) step = aliases[step];
    if (!validStep(step)) return false;
    if (step === current) {
      focusHeading(step);
      return true;
    }
    location.hash = step;
    return true;
  }

  function focusHeading(step) {
    const h = document.getElementById('h-' + step);
    if (h) h.focus({preventScroll: true});
    requestAnimationFrame(() => {
      if (current === step) window.scrollTo(0, 0);
    });
  }

  function show() {
    const step = fromHash();
    const previous = current;
    if (previous !== step && steps.includes(previous)) {
      returnStep = previous;
      remember(previous);
    }
    if (location.hash !== '#' + step) {
      try {
        history.replaceState(history.state, '', '#' + step);
      } catch {
        location.replace('#' + step);
      }
    }
    current = step;
    document.documentElement.dataset.step = step;
    // 다른 장에서 맞는 값으로 바뀌었을 수 있으니 오류가 남은 칸을 다시 확인한다
    if (previous && previous !== step) {
      for (const input of [...invalid]) input.dispatchEvent(new Event('input'));
    }
    clearTimeout(visitTimer);
    if (step === 'visit') visitFocus = nextQuestion();
    showWarnings(false);
    $('return').hidden = step !== 'record';
    $('prev').hidden = step === 'record';
    $('skip').hidden = step === 'first' || step === 'record';
    write('next', {first: '조건 다듬기 →', record: '가능한지 확인하기 →'}[step] || '다음 →');
    renderProgress();
    painters[step]?.();
    focusHeading(step);
  }

  function forward() {
    if (current === 'record') location.href = 'fit.html';
    else go(order[order.indexOf(current) + 1]);
  }

  $('prev').onclick = () => {
    const index = order.indexOf(current);
    if (index <= 0) {
      remember(current);
      location.href = root.dataset.home;
    } else {
      go(order[index - 1]);
    }
  };
  $('skip').onclick = forward;
  $('next').onclick = forward;
  $('return').onclick = () => go(returnStep);
  narrow.addEventListener('change', renderProgress);

  window.addEventListener('hashchange', show);
  // 주소로 바로 열면 브라우저가 # 자리를 찾으면서 제목의 초점을 지운다
  window.addEventListener('load', () => requestAnimationFrame(() => {
    if (document.activeElement === document.body) focusHeading(current);
  }));
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
    else if (event.key === 'iw-way') sync(true);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      sync(true);
      show();
    }
  });
  document.addEventListener('iw-way', () => {
    if (!settingWay) sync(true);
  });

  function bottomSpace() {
    const bar = document.querySelector('.bar5');
    let bottom = 0;
    if (bar && window.innerWidth < 1100) {
      const style = getComputedStyle(bar);
      const box = bar.getBoundingClientRect();
      if (style.position === 'fixed' && style.display !== 'none' && style.visibility !== 'hidden' &&
          box.height && box.bottom >= window.innerHeight - 2) {
        bottom = Math.max(0, Math.ceil(window.innerHeight - box.top));
      }
    }
    root.style.setProperty('--st-bottom', bottom + 'px');
  }

  window.addEventListener('resize', bottomSpace);
  const bar = document.querySelector('.bar5');
  if (bar && typeof ResizeObserver !== 'undefined') new ResizeObserver(bottomSpace).observe(bar);
  bottomSpace();
  returnStep = resume();
  if (returnStep === 'record') returnStep = 'way';
  renderFields(false, true);
  renderSummary(false);
  show();
})();
