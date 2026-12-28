(function () {
  'use strict';

  const $ = id => document.getElementById('ms-' + id);
  const tool = document.getElementById('tool');
  if (!$('data') || tool.classList.contains('ms-ready')) return;

  const { data, sizes, initial, kinds } = JSON.parse($('data').textContent);
  const key = 'iw-rooms';
  const failure = '이 브라우저에는 저장하지 못했습니다. 닫기 전에 표를 내려받으세요.';
  const damaged = '저장된 자료를 읽지 못해 새 표로 시작합니다. 원래 자료는 그대로 둡니다.';
  const sizeKeys = new Set(sizes.map(s => s.key));
  const fields = {};
  const formatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
  let rooms = [];
  let room;
  let removed = null;
  let protectedData = false;
  let serial = 0;

  function fresh() {
    return Object.entries(initial).map(([kind, name], i) => ({
      id: 'r' + (i + 1), kind, name, at: {}, memo: ''
    }));
  }

  function read(raw) {
    if (raw == null || raw === false) return fresh();
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!saved || saved.v !== 1 || !Array.isArray(saved.rooms)) throw Error();
    const ids = new Set();
    for (const r of saved.rooms) {
      if (!r || typeof r.id !== 'string' || !r.id || ids.has(r.id) ||
          !Object.hasOwn(kinds, r.kind) || typeof r.name !== 'string' ||
          typeof r.memo !== 'string' || !r.at || typeof r.at !== 'object' ||
          Array.isArray(r.at)) throw Error();
      for (const [k, v] of Object.entries(r.at)) {
        if (sizeKeys.has(k) ? typeof v !== 'number' : typeof v !== 'string') {
          throw Error();
        }
      }
      ids.add(r.id);
    }
    const common = saved.rooms.filter(r => r.kind === 'common').length;
    if (common > 1) throw Error();
    // 자재 산출기에서 먼저 만든 자료에는 집 전체 칸이 없다
    if (!common) {
      const id = ['r0', ...saved.rooms.map((_, i) => 'c' + i)].find(k => !ids.has(k)) || 'common';
      saved.rooms.unshift({ id, kind: 'common', name: initial.common || kinds.common, at: {}, memo: '' });
    }
    return saved.rooms;
  }

  function load(raw) {
    try {
      const result = read(raw);
      protectedData = false;
      $('storage').textContent = raw === false ? failure : '';
      return result;
    } catch {
      protectedData = true;
      $('storage').textContent = damaged + ' ' + failure;
      return fresh();
    }
  }

  function save() {
    if (protectedData) return;
    const clean = rooms.map(r => {
      const at = { ...r.at };
      for (const s of sizes) {
        if (typeof at[s.key] !== 'number' || problem(s, at[s.key])) {
          delete at[s.key];
        }
      }
      return { ...r, at };
    });
    let ok = false;
    try {
      ok = IW.keep.set(key, JSON.stringify({ v: 1, rooms: clean }));
    } catch {
      ok = false;
    }
    $('storage').textContent = ok ? '' : failure;
  }

  function title(r) {
    return r.name.trim() || kinds[r.kind];
  }

  function problem(spec, value) {
    const text = String(value ?? '').trim();
    if (!text) return '';
    if (spec.unit === '개') {
      if (!/^\d+$/.test(text) || Number(text) > 100) {
        return '0부터 100까지 정수로 적으세요.';
      }
    } else if (spec.key) {
      if (!/^\d+(?:\.\d+)?$/.test(text) ||
          Number(text) <= 0 || Number(text) > 100000) {
        return '0보다 크고 100000 이하인 길이를 적으세요.';
      }
    }
    return '';
  }

  function validate(field) {
    const message = problem(field.spec, field.input.value);
    field.error.textContent = message;
    field.input.setAttribute('aria-invalid', String(Boolean(message)));
    return !message;
  }

  function makeField(parent, spec, id) {
    const choice = spec.unit === '예/아니오';
    const input = IW.el(parent, choice ? 'select' : 'input', '');
    input.id = id;
    if (choice) {
      for (const value of ['', '예', '아니오']) {
        const option = IW.el(input, 'option', value || '고르기');
        option.value = value;
      }
    } else {
      input.type = 'text';
      input.autocomplete = 'off';
      if (spec.unit === '개') input.inputMode = 'numeric';
      else if (spec.key) input.inputMode = 'decimal';
    }
    const error = IW.el(parent, 'small', '', 'ms-error');
    error.id = id + '-error';
    input.setAttribute('aria-describedby', error.id);
    const field = { input, error, spec, key: spec.key || spec.name };
    input.addEventListener('input', () => {
      const value = input.value;
      const valid = validate(field);
      if (!value.trim()) delete room.at[field.key];
      else room.at[field.key] = spec.key && valid ? Number(value) : value;
      update();
      save();
    });
    return field;
  }

  fields.size = sizes.map((s, i) =>
    makeField($('size').querySelectorAll('.fd')[i], s, 'ms-size-' + s.key)
  );
  for (const kind of Object.keys(kinds)) {
    const rows = $('section-' + kind).querySelectorAll('tbody tr');
    fields[kind] = data[kind].rows.map((s, i) =>
      makeField(rows[i].cells[2], s, 'ms-' + kind + '-' + i)
    );
  }

  function currentFields() {
    return room.kind === 'common'
      ? fields.common
      : fields.size.concat(fields[room.kind]);
  }

  function tabs() {
    $('tabs').replaceChildren();
    for (const r of rooms) {
      const button = IW.el($('tabs'), 'button', title(r), 'needjs');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(r === room));
      button.addEventListener('click', () => {
        room = r;
        show();
        $('tabs').children[rooms.indexOf(r)].focus();
      });
    }
  }

  function show(preserveFocus = false) {
    const active = preserveFocus ? document.activeElement : null;
    const common = room.kind === 'common';
    tabs();
    $('size').hidden = common;
    $('remove').hidden = common;
    $('area').hidden = common;
    $('drawing').hidden = common;
    $('home').hidden = !common;
    for (const kind of Object.keys(kinds)) {
      $('section-' + kind).hidden = room.kind !== kind;
    }
    if ($('name') !== active) $('name').value = room.name;
    if ($('memo') !== active) $('memo').value = room.memo;
    $('photos').dataset.photo = 'measure:' + room.id;
    IW.photo?.mount($('photos'));
    for (const f of currentFields()) {
      if (f.input !== active) f.input.value = room.at[f.key] ?? '';
      validate(f);
    }
    $('undo-box').hidden = !removed;
    $('removed').textContent = removed ? title(removed.room) + '을 지웠습니다.' : '';
    update();
  }

  function number(k) {
    const v = room.at[k];
    return typeof v === 'number' && Number.isFinite(v) &&
      !problem(sizes.find(s => s.key === k), v) ? v : null;
  }

  function area(value) {
    return value == null ? '계산 전' : formatter.format(value / 1000000) + ' ㎡';
  }

  function update() {
    $('name-title').textContent = title(room);
    $('summary-name').textContent = title(room) + ' 실측 결과';
    const all = currentFields();
    const done = all.filter(f =>
      f.input.value.trim() && f.input.getAttribute('aria-invalid') !== 'true'
    ).length;
    $('progress').textContent = all.length + '개 가운데 ' + done + '개를 적었습니다.';
    $('area-note').textContent = '';
    if (room.kind === 'common') return;

    const w = number('W'), d = number('D'), h = number('H');
    $('floor').textContent = area(w && d ? w * d : null);
    let wall = w && d && h ? 2 * (w + d) * h : null;
    let note = '';
    if (wall != null) {
      for (const [prefix, name] of [['d', '문'], ['w', '창']]) {
        const count = number(prefix + 'n');
        const width = number(prefix + 'w');
        const height = number(prefix + 'h');
        if (count == null && room.at[prefix + 'n'] != null) {
          wall = null;
          note = name + ' 개수를 확인하세요.';
          break;
        }
        if (count && (!width || !height)) {
          wall = null;
          note = name + '의 폭과 높이를 모두 적어야 벽 넓이를 계산합니다.';
          break;
        }
        if (count == null) note = '개수를 적지 않은 문과 창은 빼지 않습니다.';
        if (count) wall -= count * width * height;
      }
      if (wall != null && wall < 0) {
        wall = null;
        note = '문과 창 넓이가 벽보다 큽니다. 치수와 개수를 확인하세요.';
      }
    } else {
      note = '가로와 세로를 적으면 바닥 넓이가 나옵니다. 벽 넓이에는 천장 높이도 필요합니다.';
    }
    $('wall').textContent = area(wall);
    $('area-note').textContent = note;
    draw();
  }

  function attrs(node, values) {
    for (const [name, value] of Object.entries(values)) {
      node.setAttribute(name, value);
    }
  }

  function draw() {
    if (!room || room.kind === 'common') return;
    const svg = $('plan');
    const width = svg.clientWidth, height = svg.clientHeight;
    if (!width || !height) return;
    const w = number('W'), d = number('D');
    const example = !w || !d;
    const rw = w || 3000, rd = d || 2400;
    const scale = Math.min((width - 76) / rw, (height - 88) / rd);
    const a = rw * scale, b = rd * scale;
    const x = (width - a + 30) / 2, y = (height - b + 12) / 2;
    const right = x + a, bottom = y + b;
    const doors = number('dn') || 0, windows = number('wn') || 0;

    $('shape').classList.toggle('ms-example', example);
    attrs($('rect'), { x, y, width: a, height: b });
    attrs($('lines'), {
      d: `M${x} ${y - 8}v-14m0 7H${right}m0 -7v14
          M${x - 8} ${y}h-14m7 0V${bottom}m-7 0h14`
    });
    attrs($('width'), { x: x + a / 2, y: y - 25 });
    $('width').textContent = '가로 ' + formatter.format(rw) + ' mm';
    attrs($('depth'), {
      transform: `translate(${x - 25} ${y + b / 2}) rotate(-90)`
    });
    $('depth').textContent = '세로 ' + formatter.format(rd) + ' mm';
    attrs($('example-label'), { x: width / 2, y: height - 7 });
    $('example-label').textContent = example ? '예시' : '';

    const gaps = [], marks = [];
    const vertical = b > a;
    const length = vertical ? b : a;
    const space = vertical ? a : b;
    for (const [count, door] of [[doors, true], [windows, false]]) {
      const span = Math.min(36, length / (count + 1) * 0.65, space * 0.7);
      for (let i = 1; i <= count; i++) {
        const pos = length * i / (count + 1) - span / 2;
        const start = vertical ? y + pos : x + pos;
        const edge = vertical ? (door ? right : x) : (door ? bottom : y);
        if (vertical) {
          gaps.push(`M${edge} ${start}v${span}`);
          marks.push(door
            ? `M${edge} ${start}h${-span}a${span} ${span} 0 0 0 ${span} ${span}`
            : `M${edge - 2} ${start}v${span}M${edge + 2} ${start}v${span}`);
        } else {
          gaps.push(`M${start} ${edge}h${span}`);
          marks.push(door
            ? `M${start} ${edge}v${-span}a${span} ${span} 0 0 1 ${span} ${span}`
            : `M${start} ${edge - 2}h${span}M${start} ${edge + 2}h${span}`);
        }
      }
    }
    attrs($('gaps'), { d: gaps.join(' ') });
    attrs($('openings'), { d: marks.join(' ') });
    svg.setAttribute('aria-label',
      title(room) + ' 평면도. ' + (example ? '예시 크기. ' : '') +
      '가로 ' + rw + ' mm, 세로 ' + rd + ' mm, 문 ' + doors + '개, 창 ' +
      windows + '개. 문과 창의 자리는 예시입니다.');
  }

  $('name').addEventListener('input', () => {
    room.name = $('name').value;
    $('tabs').children[rooms.indexOf(room)].textContent = title(room);
    update();
    save();
  });

  $('memo').addEventListener('input', () => {
    room.memo = $('memo').value;
    save();
  });

  $('add').addEventListener('click', () => {
    const kind = $('kind').value;
    const base = kinds[kind].split('·')[0];
    let n = 1;
    while (rooms.some(r => r.name.trim() === base + ' ' + n)) n++;
    const id = 'r' + Date.now() + '_' + (++serial);
    room = { id, kind, name: base + ' ' + n, at: {}, memo: '' };
    rooms.push(room);
    show();
    save();
    $('name').focus();
    $('name').select();
  });

  $('remove').addEventListener('click', () => {
    if (room.kind === 'common') return;
    const index = rooms.indexOf(room);
    removed = { room, index };
    rooms.splice(index, 1);
    room = rooms[Math.min(index, rooms.length - 1)];
    show();
    save();
    $('undo').focus();
  });

  $('undo').addEventListener('click', () => {
    if (!removed) return;
    room = removed.room;
    rooms.splice(removed.index, 0, room);
    removed = null;
    show();
    save();
    $('tabs').children[rooms.indexOf(room)].focus();
  });

  function entries(r) {
    const specs = r.kind === 'common' ? data[r.kind].rows
      : sizes.concat(data[r.kind].rows);
    return specs.map(s => [
      s.name, r.at[s.key || s.name] ?? '', s.unit, s.how
    ]);
  }

  function csvCell(value) {
    let text = String(value);
    if (/^[\s\uFEFF]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  $('csv').addEventListener('click', () => {
    const rows = [['방', '항목', '값', '단위', '재는 법']];
    for (const r of rooms) {
      for (const row of entries(r)) rows.push([title(r), ...row]);
      rows.push([title(r), '메모', r.memo, '글', '']);
    }
    const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    IW.save('방별 실측표.csv', csv, 'text/csv;charset=utf-8');
  });

  function preparePrint() {
    $('paper').replaceChildren();
    for (const r of rooms) {
      const section = IW.el($('paper'), 'section', '');
      IW.el(section, 'h2', title(r));
      const table = IW.el(section, 'table', '');
      const head = IW.el(IW.el(table, 'thead', ''), 'tr', '');
      for (const label of ['항목과 단위', '재는 법', '잰 값']) {
        IW.el(head, 'th', label).scope = 'col';
      }
      const body = IW.el(table, 'tbody', '');
      for (const [name, value, unit, how] of entries(r)) {
        const tr = IW.el(body, 'tr', '');
        IW.el(tr, 'td', name + ' (' + unit + ')');
        IW.el(tr, 'td', how);
        IW.el(tr, 'td', String(value));
      }
      IW.el(section, 'h3', '메모');
      IW.el(section, 'div', r.memo, 'ms-paper-memo');
    }
  }

  window.addEventListener('beforeprint', preparePrint);
  window.addEventListener('afterprint', () => $('paper').replaceChildren());
  $('print').addEventListener('click', () => {
    preparePrint();
    window.print();
  });

  $('reset').addEventListener('click', () => {
    $('confirm').hidden = false;
    $('cancel').focus();
  });

  $('cancel').addEventListener('click', () => {
    $('confirm').hidden = true;
    $('reset').focus();
  });

  $('clear').addEventListener('click', () => {
    rooms = fresh();
    room = rooms[0];
    removed = null;
    protectedData = false;
    $('confirm').hidden = true;
    $('change').textContent = '처음 방 목록으로 돌아왔습니다.';
    show();
    save();
    $('tabs').firstElementChild.focus();
  });

  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    const next = load(event.newValue);
    const active = document.activeElement;
    const editing = $('editor').contains(active) &&
      active.matches('input,select,textarea');
    let incoming = next.find(r => r.id === room.id && r.kind === room.kind);
    let message = '다른 창에서 바꾼 기록을 불러왔습니다.';

    if (editing && incoming) {
      // 쓰고 있는 칸은 화면과 저장할 자료 모두 현재 값을 유지합니다.
      if (active === $('name')) incoming.name = room.name;
      else if (active === $('memo')) incoming.memo = room.memo;
      else {
        const field = currentFields().find(f => f.input === active);
        if (field) {
          if (Object.hasOwn(room.at, field.key)) {
            incoming.at[field.key] = room.at[field.key];
          } else {
            delete incoming.at[field.key];
          }
        }
      }
      message = '다른 창의 기록을 불러왔습니다. 쓰고 있는 칸은 유지합니다.';
    } else if (editing && !incoming) {
      if (room.kind === 'common') {
        next.splice(next.findIndex(r => r.kind === 'common'), 1);
      }
      if (next.some(r => r.id === room.id)) {
        room.id = 'r' + Date.now() + '_' + (++serial);
      }
      next.push(room);
      incoming = room;
      message = '다른 창에서 지운 방을 편집 중이어서 이 창에 남겨 두었습니다.';
    }
    rooms = next;
    room = incoming || rooms[0];
    removed = null;
    $('change').textContent = message;
    show(editing);
  });

  let raw;
  try {
    raw = IW.keep.get(key);
  } catch {
    raw = false;
  }
  rooms = load(raw);
  room = rooms[0];
  // 항목 쪽에서 measure.html#bath처럼 들어오면 그 방을 연다
  const arrive = () => {
    const found = rooms.find(r => r.kind === location.hash.slice(1));
    if (found) room = found;
    else if (Object.hasOwn(kinds, location.hash.slice(1))) $('kind').value = location.hash.slice(1);
    show();
  };
  tool.classList.add('ms-ready');
  arrive();
  addEventListener('hashchange', arrive);

  if ('ResizeObserver' in window) {
    new ResizeObserver(draw).observe($('plan'));
  } else {
    window.addEventListener('resize', draw);
  }
  IW.memo();
})();
