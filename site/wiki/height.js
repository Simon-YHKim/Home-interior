(function () {
  'use strict';

  const round = n => Math.round(n / 10) * 10;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const finite = Number.isFinite;
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const defaults = {eye: .93, shoulder: .81, elbow: .62, reach: 1.24, seat: .25, sitEye: .72};

  function anatomy(h, body = {}, opt = {}) {
    if (!finite(h) || h < 140 || h > 200) throw new RangeError('키는 140~200cm로 입력합니다.');
    const r = {...defaults};
    for (const k of Object.keys(r)) {
      const n = body.ratio && body.ratio[k];
      if (finite(n) && n > 0 && n < 2) r[k] = n;
    }
    const H = h * 10;
    const seat = opt.seated === 'tv' ? (opt.sofa ?? 420) : round(H * r.seat);
    const shift = opt.seated ? seat + H * (r.sitEye - r.seat - r.eye) : 0;
    return {
      H, seat, top: round(H + shift), eye: round(H * r.eye + shift),
      shoulder: round(H * r.shoulder + shift), elbow: round(H * r.elbow + shift),
      reach: round(H * r.reach + shift)
    };
  }

  function heights(h, body = {}, opt = {}) {
    const a = anatomy(h, body);
    const tv = anatomy(h, body, {seated: 'tv', sofa: opt.sofa ?? 420});
    const counter = h * 5 + 50;
    const rail = a.reach - 200;
    // 가운데 값과 양쪽 여유는 자세를 비교하기 위한 예시입니다.
    const rules = {
      counter: [counter, 50],
      sink: [counter + (opt.depth ?? 200) / 4, 50],
      cook: [counter - (opt.pot ?? 150) / 3, 50],
      upper: [a.shoulder + 100, 100],
      shelf: [a.reach - 150, 100],
      switch: [a.elbow + 50, 100],
      wallpad: [a.eye - 100, 100],
      outlet: [a.elbow - 100, 100],
      basin: [a.elbow - 200, 50],
      mirror: [a.eye, 100],
      shower: [a.elbow, 100],
      showerHead: [a.H + 250, 100],
      rail: [rail, 100],
      rail2: [rail / 2, 50],
      tv: [tv.eye, 100],
      desk: [a.seat + a.H * .17, 40],
      table: [a.seat + a.H * .18, 40]
    };
    const rows = new Map((body.items || []).map(row => [row.k, row]));
    const result = {};
    for (const [k, [center, margin]] of Object.entries(rules)) {
      const row = rows.get(k) || {};
      const v = round(center);
      const lo = v - margin, hi = v + margin;
      const min = finite(row.min) ? Math.max(lo, Math.ceil(row.min / 10) * 10) : lo;
      const max = finite(row.max) ? Math.min(hi, Math.floor(row.max / 10) * 10) : hi;
      result[k] = min <= max
        ? {value: clamp(v, min, max), min, max, apart: false}
        : {value: v, min: lo, max: hi, apart: true};
    }
    return result;
  }

  function overlap(a, b) {
    const min = Math.max(a.min, b.min), max = Math.min(a.max, b.max);
    return min > max ? null : {min, max, value: clamp(a.value, min, max)};
  }

  function offset(v, range) {
    return v - clamp(v, range.min, range.max);
  }

  function validRecord(value, keys) {
    return object(value) && value.v === 1 && object(value.set) &&
      Object.entries(value.set).every(([k, n]) => keys.includes(k) &&
        Number.isInteger(n) && n >= 100 && n <= 3000 && n % 10 === 0);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {heights, anatomy, overlap, offset, validRecord};
  }
  if (typeof document === 'undefined') return;

  const root = document.getElementById('tool');
  if (!root || !document.getElementById('ht-data')) return;
  const $ = id => document.getElementById('ht-' + id);
  const all = selector => [...root.querySelectorAll(selector)];
  const body = JSON.parse($('data').textContent);
  const iw = window.IW || (window.IW = {});
  iw.heights = heights;
  const cards = new Map(all('[data-item]').map(el => [el.dataset.item, el]));
  const keys = [...cards.keys()];
  const title = k => cards.get(k).querySelector('h3').textContent;
  const inputs = {p1: 170, p2: 160, sofa: 420, depth: 200, pot: 150};
  const fields = new Map(all('[data-field]').map(el => [el.dataset.field, el]));
  let history = [];
  const storeKey = 'iw-heights';
  let room = 'kitchen', focus = 'counter', two = false;
  let saved = {}, draft = {}, first, second, current = {};
  let writable = true, lastRaw, lastStart;

  function read(key) {
    if (!iw.keep || typeof iw.keep.get !== 'function') throw new Error();
    const value = iw.keep.get(key);
    if (value == null) return null;
    return typeof value === 'string' ? value : JSON.stringify(value);
  }

  function storageError(message) {
    writable = false;
    $('storage').textContent = message + ' 이 화면에서 정한 높이는 복사하거나 CSV로 내려받을 수 있습니다.';
  }

  function refreshHeights(pending) {
    let next;
    try {
      const raw = read(storeKey);
      if (raw === lastRaw) return false;
      const record = raw == null ? {v: 1, set: {}} : JSON.parse(raw);
      if (!validRecord(record, keys)) throw new Error();
      lastRaw = raw;
      next = record.set;
    } catch (_) {
      storageError('높이 기록을 읽을 수 없습니다. 기존 기록은 그대로 둡니다.');
      return false;
    }
    writable = true;
    $('storage').textContent = '';
    const changed = keys.filter(k => saved[k] !== next[k]);
    saved = {...next};
    for (const k of changed) {
      if (saved[k] == null) delete draft[k];
      else draft[k] = saved[k];
    }
    if (!first || !changed.length) return false;
    history = history.filter(entry => !changed.includes(entry.k));
    render();
    for (const k of changed) sync(k, current[k]);
    table();
    const conflict = changed.includes(pending);
    $('status').textContent = '다른 창에서 바꾼 높이 기록을 불러왔습니다.' +
      (conflict ? ' 이번 변경은 저장하지 않았습니다.' : '');
    return conflict;
  }

  function persist() {
    if (!writable) return false;
    try {
      const text = JSON.stringify({v: 1, set: saved});
      const ok = iw.keep.set(storeKey, text);
      const after = read(storeKey);
      if (ok === false || after == null || JSON.stringify(JSON.parse(after)) !== text) throw new Error();
      lastRaw = after;
      return true;
    } catch (_) {
      storageError('이 브라우저에 높이를 저장하지 못했습니다.');
      return false;
    }
  }

  function family() {
    try {
      const raw = read('iw-start');
      if (raw === lastStart) return;
      lastStart = raw;
      $('family1').replaceChildren();
      $('family2').replaceChildren();
      $('access').hidden = true;
      $('start-error').textContent = '';
      if (raw == null) return;
      const data = JSON.parse(raw);
      if (!object(data) || ![2, 3, 4, 5].includes(data.v) || !object(data.a)) throw new Error();
      const {family = [], has = {}} = data.a;
      if (!Array.isArray(family) || (!object(has) && !Array.isArray(has))) throw new Error();
      const hasFlag = k => Array.isArray(has) ? has.includes(k) : has[k] === true || has[k] === 1;
      $('access').hidden = !(hasFlag('wheel') || hasFlag('child'));
      family.forEach((person, i) => {
        if (!object(person) || !finite(person.h) || person.h < 140 || person.h > 200) return;
        for (const n of [1, 2]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = `식구 ${i + 1} · ${person.h}cm${person.main === true ? ' (주로 사용)' : ''}`;
          button.addEventListener('click', () => {
            const key = 'p' + n;
            inputs[key] = Math.round(person.h);
            sync(key, inputs[key]);
            render();
          });
          $('family' + n).append(button);
        }
      });
    } catch (_) {
      $('start-error').textContent = '사전 조사 기록을 읽을 수 없습니다. 기존 기록은 그대로 두고 키를 직접 입력합니다.';
    }
  }

  function sync(k, value) {
    const number = $('n-' + k);
    $('r-' + k).value = value;
    number.value = value;
    number.removeAttribute('aria-invalid');
    $('e-' + k).textContent = '';
  }

  function change(k, value) {
    if (cards.has(k)) {
      focus = k;
      draft[k] = value;
      $('focus').value = k;
    } else inputs[k] = value;
    render();
  }

  for (const [k] of fields) {
    const range = $('r-' + k), number = $('n-' + k);
    const lo = +number.min, hi = +number.max, step = +number.step;
    // 기본 범위 입력이 포인터 끌기와 화살표 키를 함께 처리합니다.
    range.addEventListener('pointerdown', () => {
      if (cards.has(k)) show(k);
    });
    range.addEventListener('input', () => {
      sync(k, +range.value);
      change(k, +range.value);
    });
    function enter(commit) {
      const n = number.valueAsNumber;
      if (!finite(n) || n < lo || n > hi) {
        number.setAttribute('aria-invalid', 'true');
        $('e-' + k).textContent = `${lo}~${hi} 사이의 값을 입력합니다.`;
        return;
      }
      const value = clamp(Math.round(n / step) * step, lo, hi);
      number.removeAttribute('aria-invalid');
      $('e-' + k).textContent = '';
      range.value = value;
      if (commit) number.value = value;
      change(k, value);
    }
    number.addEventListener('input', () => enter(false));
    number.addEventListener('change', () => enter(true));
    number.addEventListener('focus', () => { if (cards.has(k)) show(k); });
  }

  function chooseRoom(next) {
    room = next;
    for (const btn of all('[data-room]')) btn.setAttribute('aria-pressed', String(btn.dataset.room === room));
    for (const section of all('[data-section]')) section.hidden = section.dataset.section !== room;
    const options = all(`[data-section="${room}"] [data-item]`).map(el => {
      const k = el.dataset.item;
      return new Option(title(k), k);
    });
    $('focus').replaceChildren(...options);
    focus = options[0].value;
    render();
  }

  function show(k) {
    focus = k;
    $('focus').value = k;
    draw();
  }

  function comparison(k) {
    if (!two) return '';
    const both = overlap(first[k], second[k]);
    if (both) return both.min === both.max
      ? `함께 쓰기 좋은 높이는 ${both.min}mm입니다.`
      : `두 범위가 겹치는 곳은 ${both.min}~${both.max}mm입니다.`;
    const help = {
      counter: '키가 큰 사람은 도마 받침을 쓰고 작은 사람은 낮은 작업대를 따로 둡니다.',
      sink: '개수대 안에 받침을 놓아 손이 내려가는 깊이를 줄입니다.',
      cook: '낮은 냄비를 쓰거나 낮은 작업대를 따로 둡니다.',
      upper: '자주 쓰는 물건은 아래 칸으로 옮깁니다.',
      shelf: '자주 쓰는 물건은 아래 칸에 두고 필요한 경우 안정된 발판을 씁니다.',
      rail: '내려오는 옷봉이나 낮은 옷봉을 함께 둡니다.',
      rail2: '옷의 길이에 맞춰 옷봉을 나누어 답니다.',
      tv: '앉는 자리의 높이와 화면 각도를 조절합니다.',
      desk: '높이를 바꿀 수 있는 의자와 발 받침을 씁니다.',
      table: '의자 높이를 조절하고 발 받침을 씁니다.',
      mirror: '위아래로 긴 거울을 씁니다.',
      showerHead: '높이를 바꿀 수 있는 손 샤워기를 함께 둡니다.',
      shower: '손이 닿기 쉬운 위치에 조절 손잡이를 둡니다.',
      basin: '높이가 다른 세면 공간을 마련할 수 있는지 살핍니다.'
    };
    return '두 범위가 겹치지 않습니다. 주로 쓰는 사람에게 맞춥니다. ' +
      (help[k] || '함께 쓰는 사람이 손을 뻗지 않고 조작할 수 있는 자리를 추가로 살핍니다.');
  }

  function difference(k, value, range, who) {
    const d = offset(value, range);
    if (!d) return '';
    const reason = cards.get(k).dataset[d < 0 ? 'low' : 'high'];
    return `${who}에게 권하는 범위보다 ${Math.abs(d)}mm ${d < 0 ? '낮습니다' : '높습니다'}. ${reason}`;
  }

  function describe(k) {
    const fmt = a => `${a.value}mm (${a.min}~${a.max}mm)`;
    return `주로 쓰는 사람 ${fmt(first[k])}` + (two ? `, 함께 쓰는 사람 ${fmt(second[k])}` : '');
  }

  function render() {
    first = heights(inputs.p1, body, inputs);
    second = two ? heights(inputs.p2, body, inputs) : null;
    for (const [k, card] of cards) {
      const a = first[k], b = two && second[k];
      const shared = two && overlap(a, b);
      const value = draft[k] ?? (shared ? shared.value : a.value);
      current[k] = value;
      const number = $('n-' + k);
      if (document.activeElement !== number && number.getAttribute('aria-invalid') !== 'true') sync(k, value);
      card.querySelector('.ht-result').textContent = '권하는 높이와 범위는 ' + describe(k) + '입니다.';
      let note = comparison(k);
      if (a.apart || (b && b.apart)) note += ' 신체 비율로 계산한 범위와 자료의 범위가 겹치지 않습니다. 계산 범위를 표시합니다.';
      card.querySelector('.ht-hint').textContent = note.trim();
      card.querySelector('.ht-diff').textContent = [
        difference(k, value, a, '주로 쓰는 사람'),
        two && difference(k, value, b, '함께 쓰는 사람')
      ].filter(Boolean).join(' ');
      card.querySelector('.ht-saved').textContent = saved[k] == null ? '' : `정한 높이는 ${saved[k]}mm입니다.`;
    }
    $('two-note').hidden = !two;
    draw();
  }

  // 옆모습의 어깨와 손 사이에 팔꿈치를 놓습니다. 팔 길이를 넘으면 손을 뻗은 곳에서 멈춥니다.
  function arm(x, y, tx, ty, length, side) {
    const dx = tx - x, dy = ty - y;
    const distance = Math.hypot(dx, dy) || 1;
    const ux = dx / distance, uy = dy / distance;
    const d = Math.min(distance, length);
    const bend = Math.sqrt(Math.max(0, length * length - d * d)) / 2;
    return {
      ex: x + ux * d / 2 - side * uy * bend,
      ey: y + uy * d / 2 + side * ux * bend,
      hx: x + ux * d, hy: y + uy * d,
      gap: Math.max(0, distance - length)
    };
  }

  function draw() {
    const k = focus, value = current[k];
    const seated = ['tv', 'desk', 'table'].includes(k) ? k : '';
    const people = [anatomy(inputs.p1, body, {...inputs, seated})];
    if (two) people.push(anatomy(inputs.p2, body, {...inputs, seated}));
    const ranges = two ? [first[k], second[k]] : [first[k]];
    const related = {
      kitchen: [(['sink', 'cook'].includes(k) ? k : 'counter'), 'upper', 'shelf'],
      bath: ['shower', 'showerHead'].includes(k) ? ['shower', 'showerHead'] : ['basin', 'mirror'],
      wall: ['switch', 'wallpad', 'outlet'], closet: ['rail', 'rail2'],
      living: ['tv'], study: [k]
    }[room];
    const highest = Math.max(...people.map(p => p.reach), ...ranges.map(r => r.max),
      ...related.map(key => current[key] + (key === 'mirror' || key === 'tv' ? 300 : 80)));
    const scale = .14, floor = Math.ceil(highest * scale) + 32;
    const y = n => floor - n * scale;
    const line = (x1, y1, x2, y2, cls = 'ht-line') => `<path class="${cls}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
    const rect = (x, top, w, h, cls) => `<rect class="${cls}" x="${x}" y="${top}" width="${w}" height="${h}"/>`;
    const text = (x, top, label, anchor = 'start') => `<text x="${x}" y="${top}" text-anchor="${anchor}">${label}</text>`;
    const band = (r, x, w, cls) => rect(x, y(r.max), w, Math.max(2, (r.max - r.min) * scale), cls);
    let svg = line(4, floor, 436, floor);
    svg += band(ranges[0], 116, two ? 104 : 208, 'ht-band');
    if (two) {
      svg += band(ranges[1], 220, 104, 'ht-band');
      const common = overlap(...ranges);
      if (common) svg += band(common, 116, 208, 'ht-overlap');
    }
    const objectAt = (key, shape) => `<g class="ht-object" transform="translate(0 ${y(current[key])})">${shape}</g>`;
    const box = (x, top, width, height) => `<rect x="${x}" y="${top}" width="${width}" height="${height}"/>`;
    for (const key of related) {
      const bottom = current[key] * scale;
      let shape = '';
      if (['counter', 'sink', 'cook', 'basin'].includes(key)) {
        shape = box(172, 5, 96, Math.max(1, bottom - 5)) + box(164, 0, 112, 5);
        if (key === 'sink' || key === 'basin') {
          const d = (key === 'sink' ? inputs.depth : 150) * scale;
          shape += `<path d="M185 0v${d}h70V0M237 0v-18q0-10-12-10h-9v7"/>`;
        }
        if (key === 'cook') {
          const d = inputs.pot * scale;
          shape += `<path d="M194 ${-d}v${d}h52v${-d}ZM185 ${-d + 4}h9M246 ${-d + 4}h9"/>`;
        }
      } else if (key === 'upper') {
        const h = Math.max(10, Math.min(90, y(current.upper) - 8));
        shape = box(172, -h, 96, h) + `<path d="M220 ${-h}V0"/>`;
      } else if (key === 'shelf') shape = box(164, 0, 112, 5);
      else if (key === 'mirror') shape = box(184, -38, 72, 76);
      else if (key === 'shower') shape = box(190, -5, 60, 10) + '<circle cx="200" r="4"/><circle cx="240" r="4"/>';
      else if (key === 'showerHead') {
        const pipe = y(current.shower) - y(current.showerHead);
        shape = `<path fill="none" d="M250 ${pipe}V-12H220V0"/>` + box(190, -3, 60, 6);
      } else if (key === 'rail' || key === 'rail2') {
        const length = Math.max(8, Math.min(bottom - 4, key === 'rail' ? 104 : 72));
        shape = `<path d="M164 0H276M220 0v8l-27 12v${length - 8}h54V20l-27-12"/>`;
      } else if (key === 'tv') shape = box(213, -42, 14, 84) + '<path d="M227 -12h10v24h-10"/>';
      else if (key === 'desk' || key === 'table') {
        shape = box(164, 0, 112, 5) + `<path d="M176 5V${bottom}M264 5V${bottom}"/>`;
      } else {
        const x = {switch: 180, wallpad: 203, outlet: 240}[key];
        shape = key === 'wallpad' ? box(x, -16, 34, 32) : box(x, -10, 20, 20);
        if (key === 'outlet') shape += '<circle cx="250" r="6"/>';
      }
      svg += objectAt(key, shape);
    }
    const mark = y(value);
    svg += line(152, mark, 288, mark, 'ht-mark');
    const gaps = [];
    people.forEach((p, i) => {
      const side = i ? -1 : 1, edge = i ? 438 : 2;
      const mirror = x => i ? 440 - x : x;
      const s = p.H * scale;
      const sy = y(p.shoulder), ey = y(p.eye), hip = seated ? y(p.seat) - 5 : floor - s * .5;
      const length = (p.reach - p.shoulder) * scale;
      const reachKey = !['tv', 'mirror', 'showerHead'].includes(k);
      const target = room === 'wall' ? 180 : k === 'upper' ? 172 : k === 'shower' ? 190 : 164;
      const tx = mirror(target);
      const available = Math.sqrt(Math.max(0, length * length - (mark - sy) ** 2));
      const x = mirror(reachKey ? clamp(target - available + 2, 116, 150) : 116);
      for (const [label, n] of [['손끝', p.reach], ['눈', p.eye], ['어깨', p.shoulder], ['팔꿈치', p.elbow]]) {
        const yy = y(n);
        svg += line(edge, yy, x, yy, 'ht-guide');
        svg += text(edge, yy - 4, `${label} ${n}`, i ? 'end' : 'start');
      }
      const head = s * .056, face = x + side * 3;
      const knee = x + side * s * .19;
      if (seated) {
        const seatY = y(p.seat);
        svg += rect(mirror(84) - (i ? 66 : 0), seatY, 66, 7, 'ht-object');
        svg += line(mirror(92), seatY + 7, mirror(92), floor, 'ht-line');
        svg += line(mirror(84), seatY, mirror(84), seatY - s * .22, 'ht-line');
      }
      const leg = seated
        ? `L${knee} ${hip + 3}L${knee + side * 3} ${floor - 4}h${side * 15}`
        : `L${x + side * 3} ${floor - s * .25}L${x - side * 4} ${floor - 4}h${side * 18}`;
      svg += `<g class="ht-body"><path d="M${face} ${ey + head}L${x} ${sy}Q${x - side * 6} ${(sy + hip) / 2} ${x} ${hip}${leg}"/>
        <path d="M${x} ${hip}L${x - side * 9} ${seated ? hip + 5 : floor - s * .25}${seated ? '' : `L${x - side * 13} ${floor - 4}h${side * 12}`}"/>
        <ellipse cx="${face}" cy="${ey}" rx="${head * .8}" ry="${head}"/>
        <path d="M${face + side * head * .7} ${ey - 2}l${side * 5} 5h${-side * 5}"/></g>`;
      svg += `<circle class="ht-dot" cx="${face + side * head * .45}" cy="${ey}" r="1.8"/>`;
      const hand = arm(x, sy, reachKey ? tx : x + side * s * .14,
        reachKey ? mark : (seated ? hip : y(p.elbow) + s * .14), length, side);
      svg += `<path class="ht-body" d="M${x} ${sy}L${hand.ex} ${hand.ey}L${hand.hx} ${hand.hy}"/>`;
      if (reachKey && hand.gap > 2) {
        svg += line(hand.hx, hand.hy, tx, mark, 'ht-offset');
        gaps.push(`${i ? '함께 쓰는' : '주로 쓰는'} 사람은 그림의 자세에서 손이 약 ${round(hand.gap / scale)}mm 모자랍니다.`);
      }
      const d = offset(value, ranges[i]);
      if (d) {
        const xx = mirror(156), end = y(value - d);
        svg += line(xx, mark, xx, end, 'ht-offset');
        svg += line(xx - 4, end, xx + 4, end);
      }
    });
    $('svg').setAttribute('viewBox', `0 0 440 ${floor + 12}`);
    $('svg').innerHTML = svg;
    const who = `${inputs.p1}cm` + (two ? `와 ${inputs.p2}cm` : '');
    $('caption').textContent = [
      `${title(k)} ${value}mm. ${who} 기준입니다.`, describe(k) + '.', comparison(k),
      difference(k, value, first[k], '주로 쓰는 사람'),
      two && difference(k, value, second[k], '함께 쓰는 사람'), ...gaps
    ].filter(Boolean).join(' ');
    $('pose').textContent = seated
      ? '앉은 자세의 신체 높이를 표시합니다. 실제로 앉아서 눈높이와 팔꿈치 높이를 잽니다.'
      : '서 있는 자세의 신체 높이를 표시합니다. 팔꿈치 선은 팔을 편하게 내렸을 때의 기준입니다.';
  }

  function table() {
    const rows = [];
    for (const k of keys) {
      if (saved[k] == null) continue;
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = title(k);
      tr.append(th);
      tr.insertCell().textContent = String(saved[k]);
      rows.push(tr);
    }
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = tr.insertCell();
      td.colSpan = 2;
      td.textContent = '아직 정한 높이가 없습니다.';
      rows.push(tr);
    }
    $('list').replaceChildren(...rows);
    $('undo').disabled = !history.length;
    $('csv').disabled = $('copy').disabled = !Object.keys(saved).length;
    $('text').hidden = true;
  }

  function choose(k) {
    if ($('n-' + k).getAttribute('aria-invalid') === 'true') {
      $('n-' + k).focus();
      return;
    }
    if (refreshHeights(k)) return;
    if (saved[k] === current[k]) {
      $('status').textContent = '이미 같은 높이로 정했습니다.';
      return;
    }
    history.push({k, previous: saved[k]});
    saved[k] = draft[k] = current[k];
    const ok = persist();
    $('status').textContent = `${title(k)} 높이를 ${saved[k]}mm로 정했습니다.` + (ok ? '' : ' 이 화면에만 남습니다.');
    cards.get(k).querySelector('.ht-saved').textContent = $('status').textContent;
    table();
  }

  $('rooms').addEventListener('click', e => {
    const button = e.target.closest('[data-room]');
    if (button) chooseRoom(button.dataset.room);
  });
  $('focus').addEventListener('change', e => show(e.target.value));
  $('add').addEventListener('click', () => {
    two = !two;
    $('second').hidden = !two;
    $('add').setAttribute('aria-expanded', String(two));
    $('add').textContent = two ? '한 사람만 보기' : '한 사람 더하기';
    render();
  });
  root.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const {show: key, auto, choose: selected} = button.dataset;
    if (key) {
      show(key);
      $('focus').focus({preventScroll: true});
      $('focus').scrollIntoView({block: 'nearest'});
    }
    if (auto) {
      delete draft[auto];
      $('n-' + auto).removeAttribute('aria-invalid');
      focus = auto;
      $('focus').value = auto;
      render();
    }
    if (selected) choose(selected);
  });
  $('undo').addEventListener('click', () => {
    if (refreshHeights(history[history.length - 1]?.k)) return;
    const entry = history.pop();
    if (!entry) return;
    const {k, previous} = entry;
    if (previous == null) {
      delete saved[k];
      delete draft[k];
    } else saved[k] = draft[k] = previous;
    $('n-' + k).removeAttribute('aria-invalid');
    const ok = persist();
    $('status').textContent = `${title(k)}의 마지막 결정을 되돌렸습니다.` + (ok ? '' : ' 이 화면에만 반영했습니다.');
    render();
    table();
  });

  function exportText(separator) {
    const rows = [['항목', '바닥 마감 위에서 잰 높이 (mm)']];
    for (const k of keys) if (saved[k] != null) rows.push([title(k), String(saved[k])]);
    return rows.map(row => row.map(cell => separator === ','
      ? '"' + cell.replace(/"/g, '""') + '"' : cell).join(separator)).join('\r\n');
  }

  $('copy').addEventListener('click', async () => {
    const text = exportText('\t');
    try {
      await navigator.clipboard.writeText(text);
      $('status').textContent = '높이 표를 복사했습니다.';
    } catch (_) {
      $('text').hidden = false;
      $('text').value = text;
      $('text').focus();
      $('text').select();
      $('status').textContent = '자동으로 복사할 수 없습니다. 선택된 표를 직접 복사합니다.';
    }
  });
  $('csv').addEventListener('click', () => {
    try {
      iw.save('설치높이.csv', '\ufeff' + exportText(','), 'text/csv;charset=utf-8');
    } catch (_) {
      $('status').textContent = '파일을 내려받지 못했습니다. 표 복사를 이용합니다.';
    }
  });
  $('print').addEventListener('click', () => window.print());

  function syncInputs() {
    for (const k of Object.keys(inputs)) sync(k, inputs[k]);
  }

  window.addEventListener('storage', e => {
    if (e.key == null || e.key === storeKey) refreshHeights();
    if (e.key == null || e.key === 'iw-start') family();
  });
  window.addEventListener('pageshow', e => {
    if (!e.persisted) syncInputs();
    refreshHeights();
    family();
  });

  refreshHeights();
  family();
  syncInputs();
  chooseRoom('kitchen');
  table();
  root.classList.add('ht-on');
})();
