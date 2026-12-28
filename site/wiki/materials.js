(function () {
  'use strict';

  const kinds = {
    entrance: '현관·복도', living: '거실', kitchen: '주방·식당',
    bath: '욕실', bedroom: '침실·옷방', laundry: '세탁실·발코니',
    study: '아이방·서재'
  };
  const dimensions = {
    W: '가로', D: '세로', H: '천장 높이',
    dw: '문 폭', dh: '문 높이', dn: '문 개수',
    ww: '창 폭', wh: '창 높이', wn: '창 개수'
  };
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const fmt = value => Number(value.toFixed(4)).toLocaleString('ko-KR', {
    maximumFractionDigits: 4
  });
  const ceil = value => Math.ceil(Number(value.toPrecision(14)));
  const floor = value => Math.floor(Number(value.toPrecision(14)));

  function rule(key, how) {
    if (key === 'loss') return [0, 100, false];
    if (key === 'cut') return [0, 5000, false];
    if (key === 'times') return [1, 100, true];
    if (key === 'per') return [1, 10000, true];
    if (['dn', 'wn', 'count'].includes(key)) return [0, 10000, true];
    if (key === 'n') return [1, 10000, true];
    if (key === 'up') return [0, 10000, false];
    if (key === 'use') return [0.001, 1000, false];
    if (key === 'pack') return [0.001, 10000, false];
    if (key === 'len' && how !== 'line') return [0.001, 1000, false];
    return [1, 100000, false];
  }

  function valid(value, key, how) {
    const [min, max, integer] = rule(key, how);
    return Number.isFinite(value) && value >= min && value <= max &&
      (!integer || Number.isInteger(value));
  }

  function catalog(data) {
    const list = [];
    for (const item of data.items) {
      if (item.k === 'tile') {
        list.push({ ...item, k: 'tile-floor', t: '바닥 타일' });
        list.push({ ...item, k: 'tile-wall', t: '벽 타일' });
      } else {
        list.push(item);
      }
    }
    return list;
  }

  function defaults(kind) {
    const bath = kind === 'bath';
    const laundry = kind === 'laundry';
    const wet = bath || laundry;
    return {
      floor: wet ? 'tile' : 'floor',
      wall: bath ? 'tile' : laundry ? 'paint' : 'paper',
      ceil: wet ? '' : 'ceil',
      proof: bath, up: 300, base: !wet, counts: {}, films: []
    };
  }

  function specification(item, f) {
    switch (item.how) {
      case 'box': return `${fmt(f.w)}×${fmt(f.h)}mm, 한 상자 ${fmt(f.per)}장`;
      case 'pack': return `한 상자 ${fmt(f.pack)}㎡`;
      case 'roll':
      case 'roll2': return `폭 ${fmt(f.w)}mm, 길이 ${fmt(f.len)}m, 재단 여분 ${fmt(f.cut)}mm`;
      case 'coat': return `1㎡에 ${fmt(f.use)}${f.unit}, ${fmt(f.times)}회, 한 통 ${fmt(f.pack)}${f.unit}`;
      case 'film': return `폭 ${fmt(f.w)}mm`;
      case 'line': return `한 개 ${fmt(f.len)}mm`;
      default: return '개수';
    }
  }

  function geometry(at) {
    const has = key => valid(at[key], key);
    const missing = (...keys) => keys.filter(key => !has(key));
    const door = at.dn === undefined ? 0 : at.dn;
    const windowCount = at.wn === undefined ? 0 : at.wn;
    const sizeMiss = missing('W', 'D');
    const lineMiss = [...sizeMiss];
    const wallMiss = [...sizeMiss, ...missing('H')];

    if (!valid(door, 'dn')) {
      wallMiss.push('dn');
      lineMiss.push('dn');
    } else if (door > 0) {
      wallMiss.push(...missing('dw', 'dh'));
      lineMiss.push(...missing('dw'));
    }
    if (!valid(windowCount, 'wn')) {
      wallMiss.push('wn');
    } else if (windowCount > 0) {
      wallMiss.push(...missing('ww', 'wh'));
    }

    const area = sizeMiss.length ? null : at.W * at.D / 1e6;
    const perimeter = sizeMiss.length ? null : 2 * (at.W + at.D);
    const doorWidth = door ? at.dw * door : 0;
    const doorArea = door ? doorWidth * at.dh : 0;
    const windowArea = windowCount ? at.ww * at.wh * windowCount : 0;
    const line = lineMiss.length ? null : Math.max(0, perimeter - doorWidth) / 1000;
    const wall = wallMiss.length ? null :
      Math.max(0, perimeter * at.H - doorArea - windowArea) / 1e6;

    return {
      floor: area, ceil: area, wall, line, perimeter,
      door, doorArea, windowArea, sizeMiss, wallMiss, lineMiss
    };
  }

  // 상태에는 방별 선택 rooms, 자재별 규격 specs, 수령 확인 checks를 둡니다.
  function estimate(state, rooms, data) {
    const items = catalog(data);
    const byKey = new Map();
    const groups = new Map();
    const warnings = [];
    const metrics = [];
    const warn = text => warnings.push(text);

    for (const item of items) {
      const override = state.specs && state.specs[item.k];
      const f = { ...item.f };
      if (object(override)) {
        for (const key of Object.keys(f)) {
          if (key !== 'unit' && own(override, key)) f[key] = override[key];
        }
      }
      const bad = Object.keys(f).some(key => key !== 'unit' && !valid(f[key], key, item.how));
      byKey.set(item.k, { item, f, bad });
      if (bad) warn(`${item.t}의 규격이나 여유율을 확인하세요. 이 자재를 빼고 셌습니다.`);
    }

    function add(key, name, net, detail, sheets = 0, rolls = 0, countName = '') {
      const source = byKey.get(countName ? 'count' : key);
      if (!source || source.bad || !Number.isFinite(net) || net < 0) return;
      if (!groups.has(key)) {
        groups.set(key, {
          key, name: countName || source.item.t, item: source.item, f: source.f,
          rooms: [], net: 0, sheets: 0, rolls: 0, details: []
        });
      }
      const group = groups.get(key);
      if (!group.rooms.includes(name)) group.rooms.push(name);
      group.net += net;
      group.sheets += sheets;
      group.rolls += rolls;
      group.details.push(detail);
    }

    for (const room of rooms) {
      if (room.kind === 'common') continue;
      const name = String(room.name || kinds[room.kind] || '방');
      const at = object(room.at) ? room.at : {};
      const choice = state.rooms && own(state.rooms, room.id) ? state.rooms[room.id] : {};
      const pick = { ...defaults(room.kind), ...choice };
      const g = geometry(at);
      const metric = {
        id: room.id, floor: g.floor, wall: g.wall, ceil: g.ceil, line: g.line, splits: []
      };
      metrics.push(metric);

      function missing(keys, part) {
        const names = keys.map(key => dimensions[key]).join(', ');
        warn(`${name}의 ${names} 값이 없거나 올바르지 않아 ${part}을 빼고 셌습니다.`);
      }

      function areaDetail(part) {
        if (part !== '벽') {
          return `${name} ${part} ${fmt(at.W / 1000)}×${fmt(at.D / 1000)}=${fmt(g.floor)}㎡`;
        }
        const openings = [];
        if (g.door) openings.push(`문 ${fmt(g.doorArea / 1e6)}㎡`);
        if (at.wn) openings.push(`창 ${fmt(g.windowArea / 1e6)}㎡`);
        const subtract = openings.length ? `에서 ${openings.join('와 ')}를 빼면` : '=';
        return `${name} 벽 2×(${fmt(at.W / 1000)}+${fmt(at.D / 1000)})×${fmt(at.H / 1000)}${subtract} ${fmt(g.wall)}㎡`;
      }

      if (pick.floor) {
        if (g.floor === null) missing(g.sizeMiss, '바닥');
        else if (pick.floor === 'tile' || pick.floor === 'floor') {
          add(pick.floor === 'tile' ? 'tile-floor' : 'floor', name, g.floor, areaDetail('바닥'));
        }
      }

      if (pick.wall) {
        if (g.wall === null) {
          missing(g.wallMiss, '벽');
        } else if (pick.wall === 'paper') {
          const { f, bad } = byKey.get('paper');
          if (!bad) {
            const length = (at.H + f.cut) / 1000;
            const yieldCount = floor(f.len / length);
            const full = ceil(g.perimeter / f.w);
            const doors = g.door ? floor(at.dw / f.w) * g.door : 0;
            // 문 위에 남는 벽은 짧은 조각으로 덮는다. 조각은 온장에서 잘라 쓴다.
            const above = doors && at.H > at.dh ? (at.H - at.dh + f.cut) / 1000 : 0;
            const spare = above ? ceil(doors / floor(length / above)) : 0;
            const sheets = Math.max(0, full - doors) + spare;
            const cutNote = !doors ? `모두 ${sheets}장을 씁니다.` : spare ?
              `문 자리 ${doors}장을 빼고 문 위 벽에 쓸 ${spare}장을 더하면 ${sheets}장입니다.` :
              `문 자리 ${doors}장을 빼면 ${sheets}장입니다.`;
            if (yieldCount < 1) {
              warn(`${name}의 천장 높이와 재단 여분을 더하면 벽지 한 롤에서 한 장도 나오지 않습니다.`);
            } else {
              add('paper', name, g.wall,
                `${areaDetail('벽')}. 둘레 ${fmt(g.perimeter)}mm÷${fmt(f.w)}mm를 올리면 ${full}장입니다. ${cutNote} 한 장 ${fmt(length)}m, 한 롤 ${yieldCount}장입니다.`,
                sheets, sheets / yieldCount);
            }
          }
        } else if (pick.wall === 'tile' || pick.wall === 'paint') {
          add(pick.wall === 'tile' ? 'tile-wall' : 'paint', name, g.wall, areaDetail('벽'));
        }
      }

      if (pick.ceil) {
        if (g.ceil === null) {
          missing(g.sizeMiss, '천장');
        } else if (pick.ceil === 'ceil') {
          const { f, bad } = byKey.get('ceil');
          if (!bad) {
            const length = (Math.min(at.W, at.D) + f.cut) / 1000;
            const long = Math.max(at.W, at.D);
            const sheets = ceil(long / f.w);
            const yieldCount = floor(f.len / length);
            if (yieldCount < 1) {
              warn(`${name}의 천장 벽지는 한 롤에서 한 장도 나오지 않습니다. 롤 길이를 확인하세요.`);
            } else {
              add('ceil', name, g.ceil,
                `${areaDetail('천장')}. 긴 변 ${fmt(long)}mm÷${fmt(f.w)}mm를 올리면 ${sheets}장입니다. 한 장 ${fmt(length)}m, 한 롤 ${yieldCount}장입니다.`,
                sheets, sheets / yieldCount);
            }
          }
        } else if (pick.ceil === 'paint') {
          add('paint', name, g.ceil, areaDetail('천장'));
        }
      }

      if (pick.proof && ['bath', 'laundry'].includes(room.kind)) {
        if (g.floor === null || (pick.up !== 0 && g.line === null)) {
          missing(g.lineMiss, '방수 면적');
        } else if (!valid(pick.up, 'up') || (valid(at.H, 'H') && pick.up > at.H)) {
          warn(`${name}의 방수 높이를 확인하세요. 방수제를 빼고 셌습니다.`);
        } else {
          const lowWall = (g.line || 0) * pick.up / 1000;
          add('proof', name, g.floor + lowWall,
            `${name} 바닥 ${fmt(g.floor)}㎡ + 문을 뺀 둘레 ${fmt(g.line || 0)}m×방수 높이 ${fmt(pick.up / 1000)}m=${fmt(g.floor + lowWall)}㎡`);
        }
      }

      if (pick.base) {
        if (g.line === null) missing(g.lineMiss, '걸레받이 길이');
        else {
          const door = g.door ? at.dw * g.door / 1000 : 0;
          add('base', name, g.line,
            `${name} 둘레 ${fmt(g.perimeter / 1000)}m에서 문 폭 ${fmt(door)}m를 빼면 ${fmt(g.line)}m입니다.`);
        }
      }

      const film = byKey.get('film');
      if (!film.bad && Array.isArray(pick.films)) {
        pick.films.forEach((face, index) => {
          if (!object(face)) return;
          if (!face.name && face.w === undefined && face.h === undefined &&
              (face.n === undefined || face.n === 1)) return;
          const title = String(face.name || `붙일 면 ${index + 1}`);
          if (!valid(face.w, 'w') || !valid(face.h, 'h') || !valid(face.n, 'n')) {
            warn(`${name}의 ${title} 폭, 높이, 개수를 확인하세요. 이 면을 빼고 셌습니다.`);
            return;
          }
          const strips = ceil(face.w / film.f.w);
          const length = face.h / 1000 * strips * face.n;
          if (strips > 1) {
            metric.splits[index] = `${strips}폭으로 나뉩니다. 이음 위치를 확인하세요.`;
          }
          add('film', name, length,
            `${name} ${title} 폭 ${fmt(face.w)}mm에 ${strips}폭이 필요합니다. ${fmt(face.h / 1000)}m×${strips}폭×${face.n}개=${fmt(length)}m`);
        });
      }

      const names = [...(data.count[room.kind] || []), ...data.count.all];
      for (const title of names) {
        const n = pick.counts && pick.counts[title];
        if (n === undefined || n === 0) continue;
        if (!valid(n, 'count')) {
          warn(`${name}의 ${title} 개수를 확인하세요. 이 항목을 빼고 셌습니다.`);
          continue;
        }
        add(`count:${title}`, name, n, `${name} ${title} ${fmt(n)}개`, 0, 0, title);
      }
    }

    const rows = [];
    for (const group of groups.values()) {
      const { key, name, item, f, net, sheets, rolls, details } = group;
      const loss = f.loss || 0;
      const factor = 1 + loss / 100;
      const extra = net * factor;
      let unit = '㎡';
      let extraText = `${fmt(extra)}㎡`;
      let order = 0;
      let orderUnit = '';
      let capacity = 0;
      let pieces = 0;

      switch (item.how) {
        case 'box': {
          const area = f.w * f.h / 1e6;
          pieces = ceil(extra / area);
          order = ceil(pieces / f.per);
          orderUnit = '상자';
          capacity = order * f.per * area;
          extraText += ` (${fmt(pieces)}장)`;
          details.push(`${fmt(net)}㎡÷한 장 ${fmt(area)}㎡×${fmt(factor)}를 올리면 ${fmt(pieces)}장입니다. ${fmt(pieces)}장÷${fmt(f.per)}장을 올리면 ${fmt(order)}상자입니다.`);
          break;
        }
        case 'pack':
          order = ceil(extra / f.pack);
          orderUnit = '상자';
          capacity = order * f.pack;
          details.push(`${fmt(net)}㎡×${fmt(factor)}÷한 상자 ${fmt(f.pack)}㎡를 올리면 ${fmt(order)}상자입니다.`);
          break;
        case 'roll':
        case 'roll2':
          pieces = ceil(sheets * factor);
          order = ceil(rolls * factor);
          orderUnit = '롤';
          capacity = order * f.w / 1000 * f.len;
          extraText = `${fmt(pieces)}장`;
          details.push(`필요한 ${fmt(sheets)}장에 여유 ${fmt(loss)}%를 더합니다. 방마다 필요한 장 수를 한 롤에서 나오는 장 수로 나눈 뒤 합칩니다. ${fmt(rolls)}롤×${fmt(factor)}를 올리면 ${fmt(order)}롤입니다.`);
          break;
        case 'coat': {
          const amount = extra * f.use * f.times;
          order = ceil(amount / f.pack);
          orderUnit = '통';
          capacity = order * f.pack / (f.use * f.times);
          extraText = `${fmt(amount)}${f.unit}`;
          details.push(`${fmt(net)}㎡×${fmt(f.use)}${f.unit}×${fmt(f.times)}회×${fmt(factor)}=${fmt(amount)}${f.unit}입니다. 한 통 ${fmt(f.pack)}${f.unit}으로 나누어 올리면 ${fmt(order)}통입니다.`);
          break;
        }
        case 'film':
          unit = 'm';
          order = extra;
          orderUnit = 'm';
          capacity = order;
          extraText = `${fmt(extra)}m`;
          details.push(`${fmt(net)}m×${fmt(factor)}=${fmt(extra)}m입니다.`);
          break;
        case 'line':
          unit = 'm';
          order = ceil(extra * 1000 / f.len);
          orderUnit = '개';
          capacity = order * f.len / 1000;
          extraText = `${fmt(extra)}m`;
          details.push(`${fmt(net)}m×${fmt(factor)}÷한 개 ${fmt(f.len / 1000)}m를 올리면 ${fmt(order)}개입니다.`);
          break;
        case 'count':
          unit = '개';
          order = net;
          orderUnit = '개';
          capacity = net;
          extraText = `${fmt(net)}개`;
          details.push(`방마다 적은 수를 더하면 ${fmt(net)}개입니다.`);
          break;
      }

      if (order <= 0) continue;
      rows.push({
        key, name, rooms: group.rooms, net, unit, loss, extra: extraText,
        order, orderUnit, pieces, spec: specification(item, f), details,
        ratio: capacity > 0 ? Math.min(1, net / capacity) : 0
      });
    }

    const rank = items.map(item => item.k);
    const position = row => rank.indexOf(row.key.startsWith('count:') ? 'count' : row.key);
    rows.sort((a, b) => position(a) - position(b));
    return { rows, metrics, warnings };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { estimate };
  }
  if (typeof document === 'undefined') return;

  const root = document.getElementById('tool');
  const dataNode = document.getElementById('mat-data');
  if (!root || !dataNode) return;

  const data = JSON.parse(dataNode.textContent);
  const el = IW.el;
  const get = id => document.getElementById(id);
  const failure = '이 브라우저에는 저장하지 못했습니다. 닫기 전에 표를 내려받으세요.';
  const storage = get('mat-storage');
  const blocked = new Set();
  const strings = new Set();
  const saved = new Map();
  const bindings = new Map();
  const specViews = new Map();
  const invalid = new Map();
  const conflict = '다른 창에서 기록이 바뀌어 이번 변경을 저장하지 못했습니다.';
  const roomViews = new Map();
  const rowViews = new Map();
  let result;
  let errorId = 0;

  function text(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function message(value) {
    if (![...storage.children].some(node => node.textContent === value)) {
      el(storage, 'p', value);
    }
  }

  function empty(key) {
    return key === 'iw-rooms' ? { v: 1, rooms: [] } :
      { v: 1, rooms: {}, specs: {}, checks: {} };
  }

  function read(key) {
    const rooms = key === 'iw-rooms';
    const title = rooms ? '실측표' : '자재';
    let raw;
    try {
      const value = IW.keep.get(key);
      if (typeof value === 'string') {
        strings.add(key);
        raw = value;
      } else if (value == null || value === false) {
        raw = window.localStorage.getItem(key);
      } else {
        raw = JSON.stringify(value);
      }
    } catch (error) {
      saved.delete(key);
      blocked.add(key);
      message(failure);
      return;
    }
    if (saved.has(key) && saved.get(key) === raw) return;
    saved.set(key, raw);
    try {
      const value = raw === null ? empty(key) : JSON.parse(raw);
      if (!(rooms ? roomsValid(value) : stuffValid(value))) throw new Error('invalid');
      blocked.delete(key);
      return value;
    } catch (error) {
      blocked.add(key);
      message(`저장된 ${title} 자료가 깨져 새로 시작합니다. 기존 자료는 지우지 않습니다.`);
      message(failure);
    }
  }

  function safeKey(key) {
    return typeof key === 'string' && key.length > 0 &&
      !['__proto__', 'constructor', 'prototype'].includes(key);
  }

  function roomsValid(value) {
    if (!object(value) || value.v !== 1 || !Array.isArray(value.rooms)) return false;
    const ids = new Set();
    return value.rooms.every(room => {
      if (!object(room) || !safeKey(room.id) || ids.has(room.id) ||
          !(room.kind === 'common' || own(kinds, room.kind)) ||
          typeof room.name !== 'string' || !object(room.at)) return false;
      ids.add(room.id);
      return true;
    });
  }

  function stuffValid(value) {
    if (!object(value) || value.v !== 1 || !object(value.rooms) ||
        !object(value.specs) || !object(value.checks)) return false;
    if (!Object.values(value.specs).every(object) ||
        !Object.values(value.checks).every(object)) return false;
    return Object.entries(value.rooms).every(([id, pick]) =>
      safeKey(id) && object(pick) &&
      (pick.counts === undefined || object(pick.counts)) &&
      (pick.films === undefined || (Array.isArray(pick.films) && pick.films.every(object)))
    );
  }

  let record = read('iw-rooms') || empty('iw-rooms');
  let state = read('iw-stuff') || empty('iw-stuff');

  function save(key) {
    if (blocked.has(key)) return;
    if ([...invalid.values()].includes(key)) return;
    const value = key === 'iw-rooms' ? record : state;
    try {
      let ok = IW.keep.set(key, strings.has(key) ? JSON.stringify(value) : value);
      if (ok && !strings.has(key) && IW.keep.get(key) === '[object Object]') {
        strings.add(key);
        ok = IW.keep.set(key, JSON.stringify(value));
      }
      if (!ok) {
        message(failure);
        return;
      }
      saved.set(key, JSON.stringify(value));
      for (const field of bindings.values()) {
        if (field.store === key) field.pending = false;
      }
    } catch (error) {
      message(failure);
    }
  }

  function change(keys, update, input) {
    sync(input);
    if ((input && !bindings.has(input)) || update() === false) {
      message(conflict);
    } else {
      for (const key of keys) save(key);
    }
    refresh();
  }

  function bind(input, store, target, key, validate) {
    const checkbox = input.type === 'checkbox';
    const typing = input.type === 'text';
    function show() {
      if (checkbox) input.checked = target[key] === true;
      else input.value = target[key] == null ? '' : String(target[key]);
      if (validate) validate(false);
    }
    function apply() {
      if (validate) validate(true);
      else target[key] = checkbox ? input.checked : input.value;
    }
    const field = { store, show, apply };
    bindings.set(input, field);
    show();
    input.addEventListener(typing ? 'input' : 'change', () => {
      if (!bindings.has(input)) return;
      change([store], () => {
        field.pending = !blocked.has(store);
        field.editing = typing && document.activeElement === input;
        field.deferred = false;
        apply();
      }, input);
    });
    if (typing) input.addEventListener('blur', () => {
      field.editing = false;
      if (field.deferred && !field.pending) show();
      field.deferred = false;
    });
  }

  function button(parent, title, action) {
    const node = el(parent, 'button', title, 'needjs');
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function label(parent, title) {
    const node = el(parent, 'label', '', 'fd');
    el(node, 'span', title);
    return node;
  }

  function numeric(parent, title, target, key, options = {}) {
    const storageKey = options.storage || 'iw-stuff';
    const type = options.type || key;
    const [min, max, integer] = rule(type, options.how);
    const box = label(parent, title);
    const input = el(box, 'input', '');
    input.type = 'text';
    input.inputMode = integer ? 'numeric' : 'decimal';
    input.autocomplete = 'off';
    input.maxLength = 18;
    const error = el(box, 'small', '', 'mat-error');
    error.id = `mat-error-${++errorId}`;
    error.hidden = true;
    input.setAttribute('aria-describedby', error.id);

    function validate(update) {
      const raw = input.value.trim();
      const empty = raw === '' && options.optional;
      const value = /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
      const good = empty || valid(value, type, options.how);
      box.classList.toggle('off', !good);
      input.setAttribute('aria-invalid', String(!good));
      error.hidden = good;
      text(error, good ? '' :
        `${fmt(min)}부터 ${fmt(max)}까지 ${integer ? '정수' : '숫자'}로 적으세요.`);
      if (good) invalid.delete(input);
      else invalid.set(input, storageKey);
      if (update) {
        if (empty) delete target[key];
        else target[key] = good ? value : null;
      }
    }

    bind(input, storageKey, target, key, validate);
    return input;
  }

  function written(parent, title, target, key, storageKey = 'iw-stuff') {
    const input = el(label(parent, title), 'input', '');
    input.type = 'text';
    input.maxLength = 80;
    bind(input, storageKey, target, key);
    return input;
  }

  function select(parent, title, target, key, choices) {
    const input = el(label(parent, title), 'select', '');
    for (const [value, name] of choices) {
      const option = el(input, 'option', name);
      option.value = value;
    }
    bind(input, 'iw-stuff', target, key);
  }

  function check(parent, title, target, key, after) {
    const box = el(parent, 'label', '');
    const input = el(box, 'input', '');
    input.type = 'checkbox';
    bind(input, 'iw-stuff', target, key);
    el(box, 'span', title);
    if (after) input.addEventListener('change', () => {
      if (bindings.has(input)) after(input.checked);
    });
    return input;
  }

  function makeSpecs() {
    const labels = {
      w: '폭(mm)', h: '높이(mm)', per: '한 상자 장 수',
      loss: '여유율(%)', cut: '재단 여분(mm)', times: '바르는 횟수'
    };
    for (const item of catalog(data)) {
      if (item.how === 'count') continue;
      const holder = root.querySelector(`[data-spec="${item.k}"]`);
      const f = { ...item.f, ...state.specs[item.k] };
      if (item.f.unit) f.unit = item.f.unit;
      const previous = specViews.get(item.k);
      if (previous) {
        state.specs[item.k] = replace(previous.f, f);
        continue;
      }
      state.specs[item.k] = f;
      const details = el(holder, 'details', '');
      const summary = el(details, 'summary', '규격 바꾸기');
      summary.setAttribute('aria-label', `${item.t} 규격 바꾸기`);
      const fields = el(details, 'div', '', 'fields');
      const inputs = {};
      for (const key of Object.keys(item.f)) {
        if (key === 'unit') continue;
        let title = labels[key];
        if (key === 'len') title = item.how === 'line' ? '한 개 길이(mm)' : '롤 길이(m)';
        if (key === 'pack') title = item.how === 'pack' ? '한 상자 넓이(㎡)' : `한 통 양(${f.unit})`;
        if (key === 'use') title = `1㎡에 드는 양(${f.unit})`;
        inputs[key] = numeric(fields, title, f, key, { how: item.how });
      }
      if (item.kinds) {
        const buttons = el(details, 'div', '', 'pick');
        for (const [name, w, len] of item.kinds) {
          button(buttons, name, () => {
            inputs.w.value = String(w);
            inputs.w.dispatchEvent(new Event('input'));
            inputs.len.value = String(len);
            inputs.len.dispatchEvent(new Event('input'));
          });
        }
      }
      const display = holder.previousElementSibling;
      const sync = () => {
        const good = Object.keys(inputs).every(key => valid(f[key], key, item.how));
        text(display, good ? `${specification(item, f)}, 여유 ${fmt(f.loss)}%` : '규격을 확인하세요.');
        if (!good) details.open = true;
      };
      specViews.set(item.k, { f, sync });
    }
  }

  function addFace(parent, pick, view, face) {
    const index = pick.films.indexOf(face);
    const box = el(parent, 'div', '', 'mat-face');
    el(box, 'h4', `붙일 면 ${index + 1}`);
    const fields = el(box, 'div', '', 'fields');
    const name = written(fields, '이름', face, 'name');
    numeric(fields, '폭(mm)', face, 'w', { optional: true });
    numeric(fields, '높이(mm)', face, 'h', { optional: true });
    numeric(fields, '개수', face, 'n', { optional: true });
    view.splits[index] = el(box, 'p', '', 't-note');
    const actions = el(box, 'div', '', 't-act');
    button(actions, '이 면 비우기', () => {
      for (const input of fields.querySelectorAll('input')) {
        input.value = '';
        input.dispatchEvent(new Event('input'));
      }
      name.focus();
    });
    return name;
  }

  function makeRoom(room, open) {
    const pick = { ...defaults(room.kind), ...state.rooms[room.id] };
    state.rooms[room.id] = pick;
    const box = el(get('mat-rooms'), 'details', '', 'mat-room');
    box.open = open;
    const summary = el(box, 'summary', '');
    const view = {
      name: el(summary, 'span', '', 'mat-name'),
      metric: el(summary, 'small', ''),
      splits: [], room, box, pick
    };
    roomViews.set(room.id, view);

    const fields = el(box, 'div', '', 'fields');
    written(fields, '방 이름', room, 'name', 'iw-rooms');
    let first;
    for (const key of ['W', 'D', 'H']) {
      const input = numeric(fields, `${dimensions[key]}(mm)`, room.at, key, {
        optional: true, storage: 'iw-rooms'
      });
      if (key === 'W') first = input;
    }

    const openings = el(box, 'details', '');
    el(openings, 'summary', '문과 창 크기');
    const sizes = el(openings, 'div', '', 'fields');
    for (const key of ['dw', 'dh', 'dn', 'ww', 'wh', 'wn']) {
      const unit = key.endsWith('n') ? '' : '(mm)';
      numeric(sizes, dimensions[key] + unit, room.at, key, {
        optional: true, storage: 'iw-rooms'
      });
    }
    if (sizes.querySelector('[aria-invalid="true"]')) openings.open = true;

    el(box, 'h3', '쓸 자재');
    const choices = el(box, 'div', '', 'fields');
    select(choices, '바닥', pick, 'floor', [
      ['', '없음'], ['tile', '타일'], ['floor', '마루·바닥재']
    ]);
    select(choices, '벽', pick, 'wall', [
      ['', '없음'], ['tile', '타일'], ['paper', '벽지'], ['paint', '페인트·탄성코트']
    ]);
    select(choices, '천장', pick, 'ceil', [
      ['', '없음'], ['ceil', '천장 벽지'], ['paint', '페인트']
    ]);

    const checks = el(box, 'div', '', 'chk');
    check(checks, '걸레받이·몰딩', pick, 'base');
    if (['bath', 'laundry'].includes(room.kind)) {
      const proof = el(box, 'div', '');
      const proofFields = el(proof, 'div', '', 'fields');
      const up = numeric(proofFields, '벽 방수 높이(mm)', pick, 'up');
      const heightNote = el(proof, 'p', '', 'mat-error');
      view.proof = { pick, up, heightNote, proof };
      el(proof, 'p', '바닥 전체와 벽 아래 300mm를 기본으로 셉니다. 샤워 벽은 시공할 높이에 맞춰 직접 고치세요.', 't-note');
      proof.hidden = !pick.proof;
      check(checks, '도막방수', pick, 'proof', checked => {
        proof.hidden = !checked;
        if (!checked && invalid.has(up)) {
          up.value = '300';
          up.dispatchEvent(new Event('input'));
        }
      });
    }

    const film = el(box, 'details', '');
    el(film, 'summary', '인테리어 필름');
    el(film, 'p', '문이나 가구에 붙일 면을 하나씩 적습니다. 제품 폭보다 넓으면 여러 폭으로 나누어 셉니다.', 't-note');
    const faces = el(film, 'div', '');
    view.faces = faces;
    for (const face of pick.films) addFace(faces, pick, view, face);
    const actions = el(film, 'div', '', 't-act');
    button(actions, '붙일 면 더하기', () => change(['iw-stuff'], () => {
      if (roomViews.get(room.id) !== view) return false;
      const face = { name: '', n: 1 };
      pick.films.push(face);
      addFace(faces, pick, view, face).focus();
    }));

    const count = el(box, 'details', '');
    el(count, 'summary', '도기·수전·조명·콘센트 개수');
    const counts = el(count, 'div', '', 'fields');
    for (const name of [...(data.count[room.kind] || []), ...data.count.all]) {
      numeric(counts, `${name}(개)`, pick.counts, name, { type: 'count', optional: true });
    }
    if (counts.querySelector('[aria-invalid="true"]')) count.open = true;
    if (faces.querySelector('[aria-invalid="true"]')) film.open = true;
    if (box.querySelector('[aria-invalid="true"]')) box.open = true;
    return first;
  }

  function makeDelivery() {
    for (const cell of root.querySelectorAll('[data-delivery]')) {
      const key = cell.dataset.delivery;
      if (!state.checks[key]) state.checks[key] = {};
      const checks = el(cell, 'div', '', 'chk');
      for (const [id, title] of [
        ['ordered', '주문함'], ['received', '받음'], ['checked', '수량 확인']
      ]) {
        const input = check(checks, title, state.checks[key], id);
        input.setAttribute('aria-label', `${cell.dataset.name} ${title}`);
      }
    }
  }

  function setLines(parent, lines) {
    while (parent.children.length > lines.length) {
      parent.lastElementChild.remove();
    }
    lines.forEach((line, index) => {
      const node = parent.children[index] || el(parent, 'p', '');
      text(node, line);
    });
  }

  function makeResultRow() {
    const body = get('mat-result');
    const row = el(body, 'tr', '');
    const cells = ['자재', '쓰는 방', '실제 넓이(정미)', '여유를 더한 양', '주문할 양', '규격']
      .map(title => {
        const cell = el(row, 'td', '');
        cell.dataset.l = title;
        return cell;
      });
    const detail = el(body, 'tr', '', 'mat-detail');
    const formulas = el(detail, 'td', '');
    formulas.colSpan = 6;
    detail.id = `mat-detail-${++errorId}`;
    detail.hidden = true;
    const toggle = button(cells[0], '', () => {
      detail.hidden = !detail.hidden;
      toggle.setAttribute('aria-expanded', String(!detail.hidden));
      text(toggle, `${toggle.dataset.title} ${detail.hidden ? '보기' : '접기'}`);
    });
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', detail.id);
    const order = el(cells[4], 'strong', '');
    const bar = el(cells[4], 'div', '', 'mat-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = el(bar, 'span', '');
    const ratio = el(cells[4], 'small', '', 'mat-ratio');
    return { row, detail, cells, formulas, toggle, order, fill, ratio };
  }

  function showRows(rows) {
    const keys = new Set(rows.map(row => row.key));
    for (const [key, view] of rowViews) {
      if (!keys.has(key)) {
        view.row.remove();
        view.detail.remove();
        rowViews.delete(key);
      }
    }
    const body = get('mat-result');
    let previous = null;
    for (const row of rows) {
      if (!rowViews.has(row.key)) rowViews.set(row.key, makeResultRow());
      const view = rowViews.get(row.key);
      const next = previous ? previous.nextElementSibling : body.firstElementChild;
      if (next !== view.row) {
        body.insertBefore(view.row, next);
        body.insertBefore(view.detail, next);
      }
      previous = view.detail;
      view.toggle.dataset.title = row.name;
      text(view.toggle, `${row.name} ${view.detail.hidden ? '보기' : '접기'}`);
      text(view.cells[1], row.rooms.join(', '));
      text(view.cells[2], `${fmt(row.net)}${row.unit}`);
      text(view.cells[3], `${row.extra} (${fmt(row.loss)}%)`);
      text(view.order, `${fmt(row.order)}${row.orderUnit}`);
      text(view.cells[5], row.spec);
      const percent = Math.round(row.ratio * 100);
      view.fill.style.width = `${percent}%`;
      text(view.ratio, `정미 ${percent}%`);
      setLines(view.formulas, row.details);
    }
    get('mat-no-result').hidden = rows.length > 0;
    get('mat-csv').disabled = rows.length === 0;
  }

  function refresh() {
    for (const view of specViews.values()) view.sync();
    result = estimate(state, record.rooms, data);
    get('mat-empty').hidden = result.metrics.length > 0;

    for (const metric of result.metrics) {
      const view = roomViews.get(metric.id);
      if (!view) continue;
      const value = (number, unit) => number === null ? '미입력' : `${fmt(number)}${unit}`;
      text(view.name, view.room.name || kinds[view.room.kind]);
      text(view.metric, [
        `바닥 ${value(metric.floor, '㎡')}`, `벽 ${value(metric.wall, '㎡')}`,
        `천장 ${value(metric.ceil, '㎡')}`, `둘레 ${value(metric.line, 'm')}`
      ].join(' · '));
      view.splits.forEach((node, index) => {
        text(node, metric.splits[index] || '');
        node.hidden = !metric.splits[index];
      });
      if (view.proof) {
        const { pick, up, heightNote, proof } = view.proof;
        proof.hidden = !pick.proof;
        const h = view.room.at.H;
        const tooHigh = pick.proof && valid(h, 'H') && valid(pick.up, 'up') && pick.up > h;
        text(heightNote, tooHigh ? '방수 높이는 천장 높이보다 클 수 없습니다.' : '');
        heightNote.hidden = !tooHigh;
        up.setAttribute('aria-invalid', String(tooHigh || invalid.has(up)));
      }
    }

    const warnings = [...result.warnings];
    if (invalid.size) {
      warnings.unshift('잘못 적은 칸을 고치면 해당 자료를 저장합니다.');
    }
    setLines(get('mat-warning'), warnings);
    showRows(result.rows);
    const amounts = result.rows.map(row => `${row.name} ${fmt(row.order)}${row.orderUnit}`);
    const total = `방 ${result.metrics.length}곳, 자재 ${result.rows.length}종`;
    const notice = warnings.length ? `, 확인할 내용 ${warnings.length}건` : '';
    text(get('mat-summary'), `${total}${notice}${amounts.length ? '. ' + amounts.join(', ') : ''}`);
  }

  function addRoom() {
    const kind = get('mat-kind').value;
    const roomName = get('mat-new-name');
    const existing = new Set(record.rooms.map(room => room.id));
    let number = 1;
    while (existing.has(`r${number}`) || own(state.rooms, `r${number}`)) number++;
    const names = new Set(record.rooms.map(room => room.name));
    let index = 1;
    while (names.has(`${kinds[kind]} ${index}`)) index++;
    const room = {
      id: `r${number}`, kind, name: roomName.value.trim() || `${kinds[kind]} ${index}`,
      at: {}, memo: ''
    };
    record.rooms.push(room);
    roomName.value = '';
    makeRoom(room, true).focus();
  }

  function csvCell(value) {
    let str = String(value);
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(str)) str = "'" + str;
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function download() {
    const rows = [['자재', '방', '정미', '여유율', '주문량', '규격']];
    for (const row of result.rows) {
      rows.push([
        row.name, row.rooms.join(', '), `${fmt(row.net)}${row.unit}`,
        `${fmt(row.loss)}%`, `${fmt(row.order)}${row.orderUnit}`, row.spec
      ]);
    }
    const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n');
    IW.save('자재.csv', csv, 'text/csv;charset=utf-8');
  }

  // 입력 칸이 참조하는 객체는 유지하고 저장된 내용만 바꿉니다.
  function replace(target, value) {
    if (target === value) return target;
    for (const key of Object.keys(target)) delete target[key];
    return Object.defineProperties(target, Object.getOwnPropertyDescriptors(value));
  }

  function makeRooms() {
    const list = get('mat-rooms');
    const kindsById = new Map(record.rooms.map(room => [room.id, room.kind]));
    for (const [id, view] of roomViews) {
      if (kindsById.get(id) !== view.room.kind) {
        view.box.remove();
        roomViews.delete(id);
      }
    }
    let position = 0;
    for (const [i, room] of record.rooms.entries()) {
      if (room.kind === 'common') continue;
      const view = roomViews.get(room.id);
      if (!view) {
        makeRoom(room, position === 0);
      } else {
        room.at = replace(view.room.at, room.at);
        record.rooms[i] = replace(view.room, room);
        const pick = view.pick;
        if (state.rooms[room.id] !== pick) {
          const next = { ...defaults(room.kind), ...state.rooms[room.id] };
          next.counts = replace(pick.counts, next.counts);
          const length = pick.films.length;
          const shared = Math.min(length, next.films.length);
          for (let j = 0; j < shared; j++) {
            next.films[j] = replace(pick.films[j], next.films[j]);
          }
          while (view.faces.children.length > shared) view.faces.lastElementChild.remove();
          view.splits.length = shared;
          state.rooms[room.id] = replace(pick, next);
          for (const face of pick.films.slice(shared)) addFace(view.faces, pick, view, face);
        }
      }
      const box = roomViews.get(room.id).box;
      if (list.children[position] !== box) list.insertBefore(box, list.children[position] || null);
      position++;
    }
  }

  function sync(current) {
    const rooms = read('iw-rooms');
    const stuff = read('iw-stuff');
    if (!rooms && !stuff) return false;
    if (rooms) record = rooms;
    if (stuff) {
      for (const cell of root.querySelectorAll('[data-delivery]')) {
        const key = cell.dataset.delivery;
        stuff.checks[key] = replace(state.checks[key], stuff.checks[key] || {});
      }
      state = stuff;
      makeSpecs();
    }
    makeRooms();
    for (const [input, field] of bindings) {
      if (!root.contains(input)) {
        if (field.pending || field.editing) message(conflict);
        invalid.delete(input);
        bindings.delete(input);
        continue;
      }
      if (input === current || !(field.store === 'iw-rooms' ? rooms : stuff)) continue;
      if (field.pending) field.apply();
      else if (field.editing && document.activeElement === input) field.deferred = true;
      else field.show();
    }
    if (rooms) message('다른 창에서 바꾼 실측 기록을 불러왔습니다.');
    if (stuff) message('다른 창에서 바꾼 자재 기록을 불러왔습니다.');
    return true;
  }

  makeSpecs();
  makeRooms();
  makeDelivery();
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === 'iw-rooms' || event.key === 'iw-stuff') {
      if (sync()) refresh();
    }
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && sync()) refresh();
  });
  get('mat-add').addEventListener('click', () => change(['iw-rooms', 'iw-stuff'], addRoom));
  get('mat-csv').addEventListener('click', download);
  get('mat-print').addEventListener('click', () => window.print());
  refresh();
  IW.memo();
})();
