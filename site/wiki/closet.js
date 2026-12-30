(function (root) {
  'use strict';

  const RULE = {
    aisle: {값: 600, 성격: '예시', 까닭: '문이나 서랍을 열고 사람이 지날 폭 (mm)'},
    shoulder: {값: 550, 성격: '업계에서 흔히 쓰는 값', 까닭: '옷걸이와 옷의 어깨가 차지하는 깊이 (mm)'},
    long: {값: 1500, 성격: '업계에서 흔히 쓰는 값', 까닭: '긴 옷을 걸어 두는 높이 (mm)'},
    short: {값: 1800, 성격: '예시', 까닭: '짧은 옷을 두 단으로 거는 높이 (mm)'},
    shelf: {값: 800, 성격: '예시', 까닭: '선반 처짐을 따로 살펴볼 폭 (mm)'},
    leaf: {값: 550, 성격: '업계에서 흔히 쓰는 값', 까닭: '여닫이문 한 짝의 최대 폭 (mm)'},
    drawer: {값: 50, 성격: '예시', 까닭: '서랍 레일과 뒷판에 남기는 깊이 (mm)'},
    steam: {값: 300, 성격: '예시', 까닭: '김이 나거나 뚜껑을 여는 가전 위에 살펴볼 높이 (mm)'},
    longWidth: {값: 55, 성격: '예시', 까닭: '긴 옷 한 벌이 차지하는 폭 (mm)'},
    shortWidth: {값: 40, 성격: '예시', 까닭: '짧은 옷 한 벌이 차지하는 폭 (mm)'},
    folded: {값: 8, 성격: '예시', 까닭: '선반 한 칸에 접어 둘 옷 수'},
    bag: {값: 3, 성격: '예시', 까닭: '선반 한 칸에 둘 가방 수'},
    quilt: {값: 2, 성격: '예시', 까닭: '선반 한 칸에 둘 이불 수'},
    case: {값: 1, 성격: '예시', 까닭: '한 칸에 세울 캐리어 수'},
    foldedH: {값: 350, 성격: '예시', 까닭: '접은 옷 한 칸의 높이 (mm)'},
    bagH: {값: 400, 성격: '예시', 까닭: '가방 한 칸의 높이 (mm)'},
    quiltH: {값: 500, 성격: '예시', 까닭: '이불 한 칸의 높이 (mm)'},
    caseH: {값: 800, 성격: '예시', 까닭: '캐리어 한 칸의 높이 (mm)'},
    unit: {값: 650, 성격: '예시', 까닭: '물건을 놓는 열 한 개의 폭 (mm)'},
    railWidth: {값: 1000, 성격: '예시', 까닭: '옷봉을 나눌 때 한 열의 최대 폭 (mm)'},
    rail: {값: 1800, 성격: '예시', 까닭: '키 기록이 없을 때 옷봉 높이 (mm)'},
    reach: {값: 150, 성격: '예시', 까닭: '키보다 옷봉을 높게 잡는 길이 (mm)'},
    upper: {값: 200, 성격: '예시', 까닭: '옷봉 위에 두는 윗선반까지의 간격 (mm)'},
    depth: {값: 600, 성격: '예시', 까닭: '옷의 양으로 제안하는 장 깊이 (mm)'}
  };
  const r = key => RULE[key].값;
  const types = 'long short pants drawer shelf folded bag quilt case vacuum shoes high boots umbrella stroller golf seat open gear rice coffee water detergent basket tv book'.split(' ');
  const kinds = 'wardrobe system open shoes tall cafe kitchen laundry pantry living'.split(' ');
  const appliance = ['gear', 'rice', 'coffee', 'water', 'tv', 'vacuum'];
  const countKeys = ['long', 'short', 'folded', 'bag', 'quilt', 'case'];
  const dims = ['W', 'H', 'D', 'foot', 'top', 'side', 'aisle'];
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const str = x => typeof x === 'string';
  const id = x => str(x) && x.length > 0 && x.length <= 120;
  const int = (x, min = 0, max = 99999) => Number.isSafeInteger(x) && x >= min && x <= max;
  const size = x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100000;
  const sum = a => a.reduce((s, n) => s + n, 0);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const copy = x => JSON.parse(JSON.stringify(x));
  const innerW = c => c.W - 2 * c.side;
  const innerH = c => c.H - c.foot - c.top;
  const distance = n => Math.round(n * 10) / 10;
  const loc = (i, j) => `${i + 1}열 ${j + 1}칸`;

  function validCabinet(c) {
    return obj(c) && id(c.id) && kinds.includes(c.kind) && str(c.name) && c.name.trim() && c.name.length <= 60 &&
      dims.every(k => int(c[k], ['W', 'H', 'D'].includes(k) ? 1 : 0)) &&
      ['swing', 'slide', 'none'].includes(c.door) && Array.isArray(c.cols) && int(c.cols.length, 1, 40) &&
      innerW(c) >= c.cols.length && c.cols.every(col => obj(col) && int(col.w, 1) &&
        Array.isArray(col.cells) && int(col.cells.length, 1, 40) && innerH(c) >= col.cells.length &&
        col.cells.every(cell => obj(cell) && types.includes(cell.t) && int(cell.h, 1) &&
          (cell.gear === undefined || cell.gear === '' || id(cell.gear))));
  }

  function validStore(s) {
    return obj(s) && s.v === 1 && id(s.now) && Array.isArray(s.list) && s.list.length > 0 &&
      s.list.every(validCabinet) && new Set(s.list.map(c => c.id)).size === s.list.length && s.list.some(c => c.id === s.now);
  }

  function gearItems(g) {
    const rows = Array.isArray(g) ? g : obj(g) && g.v === 1 ? g.items : null;
    return Array.isArray(rows) && rows.every(x => obj(x) && id(x.id) && id(x.k) &&
      ['have', 'buy'].includes(x.state) && str(x.name) && str(x.fit) &&
      ['w', 'd', 'h'].every(k => x[k] === null || (size(x[k]) && x[k] > 0))) &&
      new Set(rows.map(x => x.id)).size === rows.length ? rows : [];
  }

  function clearRows(data) {
    const rows = Array.isArray(data) ? data : obj(data) ? data.rows : null;
    if (!Array.isArray(rows)) return [];
    const list = rows.filter(x => obj(x) && id(x.id) && id(x.k) && str(x.t) &&
      ['w', 'd', 'h', 'left', 'right', 'top', 'back', 'front'].every(k => x[k] == null || size(x[k])));
    return list.filter((x, i) => list.findIndex(y => y.id === x.id) === i);
  }

  // A positive difference is a separate space. An overfull drawing is scaled to fit.
  function segments(values, total) {
    const used = sum(values);
    if (used <= total) return {sizes: values.slice(), gap: total - used};
    let done = 0, at = 0;
    const sizes = values.map((v, i) => {
      done += v;
      const end = clamp(Math.round(done * total / used), at + 1, total - values.length + i + 1);
      const n = end - at;
      at = end;
      return n;
    });
    return {sizes, gap: total - used};
  }

  function leaves(width) {
    return Math.max(1, Math.ceil(width / r('leaf')));
  }

  function layout(c) {
    const W = innerW(c), H = innerH(c);
    const widths = segments(c.cols.map(col => col.w), W);
    const cells = [], cols = [], gaps = [], warnings = [];
    let x = c.side;
    function gap(axis, delta, i, box) {
      if (!delta) return;
      const what = axis === 'w' ? '전체 폭' : `${i + 1}열 높이`;
      const text = `${what}에서 ${Math.abs(delta)} mm${delta > 0 ? '가 남습니다.' : '가 모자랍니다.'}`;
      gaps.push({axis, delta, i, text, ...box});
      warnings.push(text);
    }
    c.cols.forEach((col, i) => {
      const heights = segments(col.cells.map(a => a.h), H);
      const w = widths.sizes[i];
      const column = {i, x, w, requested: col.w, gap: heights.gap, leaves: leaves(col.w), cells: []};
      let y = c.foot;
      col.cells.forEach((cell, j) => {
        const h = heights.sizes[j];
        const a = {i, j, t: cell.t, gear: cell.gear || '', x, y, w, h, requestedW: col.w, requestedH: cell.h};
        cells.push(a);
        column.cells.push(a);
        y += h;
      });
      gap('h', heights.gap, i, {x, y, w, h: Math.max(0, heights.gap)});
      cols.push(column);
      x += w;
    });
    gap('w', widths.gap, -1, {x, y: c.foot, w: Math.max(0, widths.gap), h: H});
    return {W, H, cols, cells, gaps, warnings, widthGap: widths.gap,
      drawer: Math.max(0, c.D - r('drawer')), doorReach: Math.max(...cols.map(a => a.requested / a.leaves))};
  }

  function distribute(total, count) {
    return Array.from({length: count}, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0));
  }

  function equalize(c) {
    const out = copy(c);
    const widths = distribute(innerW(c), c.cols.length);
    out.cols.forEach((col, i) => {
      col.w = widths[i];
      const heights = distribute(innerH(c), col.cells.length);
      col.cells.forEach((cell, j) => { cell.h = heights[j]; });
    });
    return out;
  }

  function resizePair(a, b, delta) {
    const change = clamp(Math.round(delta / 10), -Math.floor((a - 1) / 10), Math.floor((b - 1) / 10)) * 10;
    return [a + change, b - change];
  }

  function fitFor(cell, c, gear, clear) {
    const items = gearItems(gear), rows = clearRows(clear);
    const ref = cell.gear || '';
    const direct = ref.startsWith('clear:');
    const item = direct ? null : items.find(a => a.id === ref);
    const row = rows.find(a => direct ? a.id === ref.slice(6) : item ? a.id === item.fit && a.k === item.k : !!ref && a.id === ref);
    const k = item?.k || row?.k || ({rice: 'rice', coffee: 'coffee', water: 'purifier', tv: 'tv', vacuum: 'vacuum'})[cell.t] || '';
    const name = item?.name || row?.t || item?.k || (ref ? '찾을 수 없는 제품' : '제품 미선택');
    const val = key => size(item?.[key]) && item[key] > 0 ? item[key] : size(row?.[key]) && row[key] > 0 ? row[key] : null;
    const w = val('w'), d = val('d'), h = val('h');
    const known = key => size(row?.[key]) ? row[key] : null;
    const left = known('left'), right = known('right'), top = known('top'), back = known('back'), front = known('front');
    const add = (...a) => a.some(v => v === null) ? null : distance(sum(a));
    const required = [add(w, left, right), add(d, back), add(h, top)];
    const available = [cell.requestedW ?? cell.w, c.D, cell.requestedH ?? cell.h];
    const warnings = [];
    const names = ['폭', '깊이', '높이'];
    required.forEach((n, i) => {
      const base = [w, d, h][i];
      if (n !== null && n > available[i]) warnings.push(`${names[i]}가 ${distance(n - available[i])} mm 모자랍니다.`);
      else if (n === null && base !== null && base > available[i]) warnings.push(`제품만 놓아도 ${names[i]}가 ${distance(base - available[i])} mm 모자랍니다.`);
    });
    if (required.includes(null)) warnings.push('제품 설명서에서 확인합니다. 제품 치수나 설치 여유가 빠져 있어 설치 가능 여부를 정할 수 없습니다.');
    if (front !== null && front > c.aisle) warnings.push(`제품 앞에 ${distance(front - c.aisle)} mm가 더 필요합니다.`);
    if (['fridge', 'kimchi'].includes(k)) {
      const near = cell.i === 0 || cell.i === c.cols.length - 1;
      warnings.push(`${near ? '벽 쪽' : '옆장 쪽'}에서 냉장고 문과 서랍을 끝까지 열 수 있는지 확인합니다.${str(row?.door) && row.door ? ' ' + row.door : ' 문이 열리는 쪽의 간격은 제품 설명서에서 확인합니다.'}`);
      if (near && w !== null) {
        const spare = distance(available[0] - w + c.side);
        const space = spare < 0 ? `한쪽 마감 폭을 더해도 폭이 ${-spare} mm 모자랍니다.`
          : `벽 쪽으로 모을 수 있는 여유는 반대편 간격을 빼기 전 최대 ${spare} mm입니다.`;
        warnings.push(`${space} 마감재가 문에 걸리는지도 봅니다.`);
      }
    }
    if (['rice', 'coffee'].includes(k) || ['rice', 'coffee'].includes(cell.t)) {
      const spare = h === null ? null : distance(available[2] - h);
      const space = spare === null ? '제품 높이는 설명서에서 확인합니다.'
        : spare < 0 ? `제품이 칸보다 ${-spare} mm 높습니다.`
        : `위에 ${spare} mm가 남습니다. 살펴볼 높이 ${r('steam')} mm는 예시입니다.`;
      warnings.push(`김이 빠지고 뚜껑이 열리는지 확인합니다. ${space}`);
    }
    warnings.push(str(row?.outlet) && row.outlet ? `콘센트 위치를 확인합니다. ${row.outlet}` : '제품 뒤에 콘센트가 숨거나 플러그가 눌리지 않는지 확인합니다.');
    if (str(row?.note) && row.note) warnings.push(row.note);
    const source = row && str(row.src) && row.src ? row.src : '출처 미확인';
    return {name, k, w, d, h, left, right, top, back, front, required, available, warnings,
      source: item ? `가전 점검표 입력값${row ? ' / ' + source : ''}` : source,
      known: !required.includes(null), fits: !required.includes(null) && required.every((n, i) => n <= available[i]) && (front === null || front <= c.aisle)};
  }

  function check(c, gear, clear) {
    const p = layout(c), out = p.warnings.slice();
    function passage(title, reach) {
      const left = distance(c.aisle - reach);
      out.push(`${title} ${distance(reach)} mm가 나옵니다. ${left < 0 ? `통로가 ${-left} mm 모자랍니다.` : `통로가 ${left} mm 남습니다.`}${left >= 0 && left < r('aisle') ? ` 지날 폭 ${r('aisle')} mm는 예시입니다.` : ''}`);
    }
    if (c.door === 'swing') passage('여닫이문을 직각으로 열면 최대', p.doorReach);
    if (c.door === 'slide') out.push('미닫이문이 겹칠 때 서랍과 가전을 꺼낼 수 있는지 확인합니다.');
    if (p.cells.some(a => ['drawer', 'rice'].includes(a.t))) passage('서랍이나 빼내는 선반을 끝까지 빼면 예시로', p.drawer);
    p.cells.forEach(a => {
      const note = s => out.push(`${loc(a.i, a.j)}에서 ${s}`);
      if (['long', 'short', 'pants'].includes(a.t) && c.D < r('shoulder')) note(`깊이가 옷의 어깨 폭으로 흔히 잡는 ${r('shoulder')} mm보다 얕습니다.`);
      if (a.t === 'long' && a.requestedH < r('long')) note(`긴 옷 높이로 흔히 잡는 ${r('long')} mm보다 ${r('long') - a.requestedH} mm 낮습니다.`);
      if (a.t === 'short' && a.requestedH < r('short')) note(`두 단으로 걸 높이가 예시 ${r('short')} mm보다 낮습니다.`);
      if (['shelf', 'folded', 'bag', 'quilt', 'book', 'detergent', 'shoes', 'high', 'boots'].includes(a.t) && a.requestedW > r('shelf')) note(`선반 폭이 예시 ${r('shelf')} mm를 넘습니다. 처지지 않도록 판 두께와 중간 받침을 확인합니다.`);
      if (appliance.includes(a.t)) fitFor(a, c, gear, clear).warnings.forEach(note);
    });
    return out;
  }

  function heights(start, heightsData) {
    const family = obj(start) && [2, 3, 4, 5].includes(start.v) && obj(start.a) && Array.isArray(start.a.family) ? start.a.family : [];
    const people = family.filter(a => obj(a) && (id(a.id) || Number.isInteger(a.id)) && typeof a.main === 'boolean' && typeof a.h === 'number' && a.h >= 50 && a.h <= 250);
    const person = people.find(a => a.main) || people[0];
    const set = obj(heightsData) && heightsData.v === 1 && obj(heightsData.set) ? heightsData.set : {};
    const rail = int(set.rail, 1) ? set.rail : person ? Math.round(person.h * 10 + r('reach')) : r('rail');
    const shelf = int(set.shelf, 1) ? set.shelf : int(set.upper, 1) ? set.upper : rail + r('upper');
    return {rail, shelf, railSource: int(set.rail, 1) ? '정한 높이' : person ? '사전 조사 키로 계산한 예시' : '예시',
      shelfSource: int(set.shelf, 1) || int(set.upper, 1) ? '정한 높이' : '예시'};
  }

  function propose(counts, base, chosen) {
    const n = key => int(counts[key], 0, 500) ? counts[key] : 0;
    const H = innerH(base), cols = [], notes = [], shelves = {};
    const rail = chosen?.rail || r('rail'), upper = chosen?.shelf || rail + r('upper');
    const widths = {long: n('long') * r('longWidth'), short: Math.ceil(n('short') / 2) * r('shortWidth')};
    const finish = (col, used) => {
      if (used < H) col.cells.push({t: 'shelf', h: H - used});
      cols.push(col);
    };
    for (const t of ['long', 'short']) {
      if (!widths[t]) continue;
      const parts = Math.ceil(widths[t] / r('railWidth'));
      const target = rail - base.foot;
      const hang = Math.max(r(t), target);
      if (hang !== target || hang > H) notes.push(`${t === 'long' ? '긴 옷' : '짧은 옷'}을 걸 높이와 옷봉 위치를 함께 확인합니다.`);
      for (const w of distribute(widths[t], parts)) {
        const col = {w: Math.max(w, Math.min(r('unit'), r('railWidth'))), cells: [{t, h: hang}]};
        let used = hang;
        if (upper - base.foot > used && upper - base.foot < H) {
          col.cells.push({t: 'open', h: upper - base.foot - used});
          used = upper - base.foot;
        }
        finish(col, used);
      }
    }
    let active = null, used = 0;
    for (const t of ['case', 'quilt', 'bag', 'folded']) {
      const h = r(t + 'H');
      shelves[t] = Math.ceil(n(t) / r(t));
      for (let j = 0; j < shelves[t]; j++) {
        if (active && (used + h > H || active.cells.length >= 39)) {
          finish(active, used);
          active = null;
        }
        if (!active) { active = {w: r('unit'), cells: []}; used = 0; }
        active.cells.push({t, h});
        used += h;
      }
    }
    if (active) finish(active, used);
    const requiredW = sum(cols.map(a => a.w)) + base.side * 2;
    if (requiredW > base.W) notes.push(`지금 폭보다 ${requiredW - base.W} mm가 더 필요합니다.`);
    if (upper >= base.H - base.top || upper <= rail) notes.push('윗선반이 들어갈 높이를 다시 확인합니다.');
    if (cols.length > 40 || requiredW > 99999) notes.push('한 장에 넣기 많습니다. 물건을 나눠 여러 장으로 계산합니다.');
    const cabinet = cols.length && cols.length <= 40 && requiredW <= 99999 ? {
      ...copy(base), kind: 'wardrobe', name: '옷의 양으로 정한 장', W: requiredW, D: r('depth'), door: 'swing', cols
    } : null;
    return {widths, shelves, requiredW, cols, notes, cabinet};
  }

  const api = {RULE, layout, check, fitFor, propose, heights, equalize, resizePair, validStore, validCabinet, gearItems, clearRows};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  const IW = root.IW = root.IW || {};
  IW.closet = api;
  const tool = document.getElementById('tool');
  if (!tool || !tool.dataset.closet) return;
  const $ = key => document.getElementById('cl-' + key);
  const data = JSON.parse(tool.dataset.closet);
  const labels = data.labels, presets = data.presets, clear = clearRows(data.clear);
  const source = document.currentScript?.src || new URL('assets/closet.js', document.baseURI).href;
  const escape = s => String(s).replace(/[&<>"']/g, x => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[x]);
  const list = a => a.map(s => `<li>${escape(s)}</li>`).join('');
  const key = 'iw-closet';
  const inputKeys = ['iw-gear', 'iw-start', 'iw-heights'];
  const initial = () => ({v: 1, now: 'c1', list: [{...copy(presets[0]), id: 'c1'}]});
  let blocked = false, storageNote = '', last, inputValues = [];
  let state = initial(), gear, chosen;
  const notes = [];
  function storageMessage() {
    $('storage').textContent = [storageNote, ...notes].filter(Boolean).join(' ');
  }
  function stored(k) {
    try {
      const value = IW.keep.get(k);
      return value == null ? null : str(value) ? value : JSON.stringify(value);
    } catch (_) { return ''; }
  }
  function loadCabinet(raw = stored(key)) {
    if (raw === last) return false;
    last = raw;
    try {
      const next = raw === null ? initial() : JSON.parse(raw);
      blocked = !validStore(next);
      storageNote = blocked ? '수납장 기록의 모양이 맞지 않습니다. 기존 기록을 그대로 두고 이 화면에서만 바꿉니다.' : '';
      if (!blocked) state = next;
    } catch (_) {
      blocked = true;
      storageNote = '저장소를 읽지 못했습니다. 기존 기록을 보호하기 위해 이 화면에서만 바꿉니다.';
    }
    storageMessage();
    return !blocked;
  }
  function loadInputs() {
    const values = inputKeys.map(stored);
    if (values.every((s, i) => s === inputValues[i])) return false;
    inputValues = values;
    notes.length = 0;
    const [g, start, heightData] = values.map((s, i) => {
      try { return s === null ? null : JSON.parse(s); }
      catch (_) { notes.push(`${inputKeys[i]} 기록을 읽지 못해 사용하지 않습니다.`); return null; }
    });
    gear = gearItems(g);
    if (g && (!obj(g) || g.v !== 1 || !Array.isArray(g.items) || gear.length !== g.items.length)) notes.push('가전 기록의 모양이 맞지 않아 사용하지 않습니다.');
    chosen = heights(start, heightData);
    $('height-note').textContent = `옷봉은 바닥에서 ${chosen.rail} mm로 잡습니다. ${chosen.railSource}입니다. 윗선반은 ${chosen.shelf} mm입니다. ${chosen.shelfSource}입니다.`;
    if (!data.clear || !clear.length) notes.push('설치 여유 자료가 없습니다. 제품 설명서에서 확인합니다.');
    else if (clear.length !== data.clear.rows.length) notes.push('모양이 맞지 않는 설치 자료는 제외했습니다.');
    storageMessage();
    return true;
  }
  loadCabinet();
  loadInputs();

  const current = () => state.list.find(c => c.id === state.now);
  let ci = 0, cj = 0, drag = null, plan = null, solid = false, scene = null, loading = false;
  const undo = [];
  const view = {yaw: -25, pitch: 13, open: 0};
  const status = s => { $('status').textContent = s; };
  const on = (key, event, fn) => $(key).addEventListener(event, fn);
  const click = (key, fn) => on(key, 'click', fn);
  const press = (node, yes) => node.setAttribute('aria-pressed', String(yes));
  const set = (key, val) => { $(key).value = String(val); };
  const selected = () => current().cols[ci].cells[cj];
  const mm = n => n == null ? '미확인' : `${distance(n)} mm`;
  const doorName = c => ({swing: '여닫이문', slide: '미닫이문', none: '문 없음'})[c.door];
  const snapshot = () => ({state: copy(state), ci, cj});
  function syncCabinet(saving = false, raw) {
    if (!loadCabinet(raw)) return false;
    drag = null;
    ci = cj = 0;
    undo.length = 0;
    render();
    const message = last === null ? '다른 창에서 수납장 기록을 지워 예시 장을 표시합니다.' : '다른 창에서 바꾼 수납장 기록을 불러왔습니다.';
    status(message + (saving ? ' 이번 변경은 저장하지 않았습니다.' : ''));
    return true;
  }
  function finish(message, save = true) {
    if (save && syncCabinet(true)) return;
    if (save && !blocked) {
      try {
        const raw = JSON.stringify(state);
        if (IW.keep.set(key, raw) === false) throw Error();
        const back = stored(key);
        if (back !== raw) {
          if (syncCabinet(true, back)) return;
          throw Error();
        }
        last = raw;
        storageNote = '';
      } catch (_) {
        if (!blocked) storageNote = '저장하지 못했습니다. 이 화면의 결과를 복사하거나 CSV로 내려받습니다.';
      }
      storageMessage();
    }
    render();
    status(message);
  }
  function restore(s) { state = s.state; ci = s.ci; cj = s.cj; }
  function commit(before, message) {
    if (!validStore(state)) {
      restore(before);
      render();
      status('치수를 확인합니다. 마감을 뺀 폭과 높이는 각 칸에 적어도 1 mm씩 남아야 합니다.');
      return;
    }
    const changed = JSON.stringify(before.state) !== JSON.stringify(state);
    if (changed) {
      undo.push(before);
      if (undo.length > 40) undo.shift();
    }
    finish(message || '배치를 바꿨습니다.', changed);
  }
  function change(fn, message) {
    const before = snapshot();
    fn(current());
    commit(before, message);
  }
  function addCabinet(c) {
    change(() => {
      let n = 1;
      while (state.list.some(a => a.id === 'c' + n)) n++;
      const a = {...copy(c), id: 'c' + n};
      const plain = a.name;
      let next = 2;
      while (state.list.some(b => b.name === a.name)) a.name = plain + ' ' + next++;
      state.list.push(a);
      state.now = a.id;
      ci = cj = 0;
    }, '새 장을 만들었습니다.');
  }
  function select(i, j) {
    ci = clamp(i, 0, current().cols.length - 1);
    cj = clamp(j, 0, current().cols[ci].cells.length - 1);
    editor(); draw(); results();
  }
  function move(a, from, to) {
    if (from !== to && to >= 0 && to < a.length) a.splice(to, 0, a.splice(from, 1)[0]);
  }
  function order(to) {
    if (to < 0 || to >= current().cols.length || to === ci) return;
    change(c => { move(c.cols, ci, to); ci = to; });
  }
  function shiftCell(d) {
    const cells = current().cols[ci].cells;
    if (!cells[cj + d]) return;
    change(() => { move(cells, cj, cj + d); cj += d; });
  }
  function numeric(key, fn) {
    on(key, 'change', e => {
      const a = e.target;
      if (!a.value || !a.checkValidity() || !Number.isSafeInteger(a.valueAsNumber)) {
        status('범위에 맞는 정수를 적습니다.'); render(); return;
      }
      fn(a.valueAsNumber);
    });
  }
  dims.forEach(k => numeric(k, value => change(c => { c[k] = value; })));
  numeric('width', n => change(c => { c.cols[ci].w = n; }));
  numeric('height', n => change(() => { selected().h = n; }));
  numeric('position', n => order(n - 1));
  on('name', 'change', e => {
    const name = e.target.value.trim();
    if (!name) { set('name', current().name); status('장 이름을 적습니다.'); return; }
    change(c => { c.name = name; }, '이름을 바꿨습니다.');
  });
  on('door', 'change', e => change(c => { c.door = e.target.value; }));
  on('column', 'change', e => select(+e.target.value, 0));
  on('cell', 'change', e => select(ci, +e.target.value));
  on('type', 'change', e => change(() => {
    const a = selected(); a.t = e.target.value; delete a.gear;
  }));
  click('kinds', e => {
    const b = e.target.closest('[data-kind]');
    if (b) addCabinet(presets.find(a => a.kind === b.dataset.kind));
  });
  click('saved', e => {
    const b = e.target.closest('[data-id]');
    if (!b || b.dataset.id === state.now) return;
    state.now = b.dataset.id; ci = cj = 0; finish('장을 골랐습니다.');
  });
  click('remove', () => {
    $('delete-name').textContent = `목록에서 ${current().name}을 지웁니다. 되돌리기로 복구할 수 있습니다.`;
    $('delete').hidden = false; $('cancel').focus();
  });
  click('cancel', () => { $('delete').hidden = true; $('remove').focus(); });
  click('delete-ok', () => change(() => {
    const at = state.list.indexOf(current());
    state.list.splice(at, 1);
    if (!state.list.length) state.list.push({...copy(presets[0]), id: 'c1'});
    state.now = state.list[Math.min(at, state.list.length - 1)].id; ci = cj = 0;
  }, '장을 지웠습니다. 마지막 장을 지우면 예시 장을 표시합니다.'));
  click('undo', () => {
    if (!undo.length) return;
    restore(undo.pop()); finish('이전 배치로 되돌렸습니다.');
  });
  click('even', () => change(c => { c.cols = equalize(c).cols; }, '열 폭과 각 열의 칸 높이를 고르게 나눴습니다.'));
  click('left', () => order(ci - 1));
  click('right', () => order(ci + 1));
  click('up', () => shiftCell(1));
  click('down', () => shiftCell(-1));
  click('add-col', () => change(c => {
    const col = c.cols[ci], gap = layout(c).widthGap;
    const w = gap > 0 ? gap : Math.max(1, Math.floor(col.w / 2));
    if (gap <= 0 && col.w > 1) col.w -= w;
    c.cols.splice(++ci, 0, {w, cells: [{t: 'shelf', h: innerH(c)}]}); cj = 0;
  }));
  click('del-col', () => change(c => {
    c.cols.splice(ci, 1); ci = Math.min(ci, c.cols.length - 1); cj = 0;
  }));
  click('add-cell', () => change(c => {
    const col = c.cols[ci], a = selected(), gap = layout(c).cols[ci].gap;
    const h = gap > 0 ? gap : Math.max(1, Math.floor(a.h / 2));
    if (gap <= 0 && a.h > 1) a.h -= h;
    col.cells.splice(++cj, 0, {t: 'shelf', h});
  }));
  click('del-cell', () => change(c => {
    const cells = c.cols[ci].cells; cells.splice(cj, 1); cj = Math.min(cj, cells.length - 1);
  }));
  click('gear-list', e => {
    const b = e.target.closest('[data-ref]');
    if (b) change(() => { if (b.dataset.ref) selected().gear = b.dataset.ref; else delete selected().gear; });
  });

  function editor() {
    const c = current(), col = c.cols[ci], cell = selected();
    $('selection').textContent = `${loc(ci, cj)}을 고쳤을 때 그림과 표가 함께 바뀝니다. 아래부터 칸 번호를 셉니다.`;
    const options = (a, fn) => a.map((x, i) => `<option value="${i}">${escape(fn(x, i))}</option>`).join('');
    $('column').innerHTML = options(c.cols, (_, i) => `${i + 1}열`);
    $('cell').innerHTML = options(col.cells, (_, j) => `${j + 1}칸`);
    set('column', ci); set('cell', cj); set('width', col.w); set('height', cell.h); set('type', cell.t);
    $('position').max = c.cols.length; set('position', ci + 1);
    $('left').disabled = !ci; $('right').disabled = ci === c.cols.length - 1;
    $('down').disabled = !cj; $('up').disabled = cj === col.cells.length - 1;
    $('del-col').disabled = c.cols.length === 1; $('del-cell').disabled = col.cells.length === 1;
    $('add-col').disabled = c.cols.length >= Math.min(40, innerW(c));
    $('add-cell').disabled = col.cells.length >= Math.min(40, innerH(c));
    $('gear').hidden = !appliance.includes(cell.t);
    if (!$('gear').hidden) {
      const choices = [['', '제품을 나중에 정하기'], ...gear.map(a => [a.id, `점검표 · ${a.name || a.k} · ${a.state === 'have' ? '보유' : '구매 예정'}`]),
        ...clear.map(a => ['clear:' + a.id, [a.maker, a.t, a.model].filter(str).join(' ')])];
      $('gear-list').innerHTML = choices.map(([ref, title]) => `<button type="button" data-ref="${escape(ref)}" aria-pressed="${ref === (cell.gear || '')}">${escape(title)}</button>`).join('');
    }
  }

  // Each symbol uses the same 100 by 100 coordinate system.
  const icons = {
    long: 'M10 8H90 M50 8V16L20 30L30 42V90H70V42L80 30L50 16 M40 21Q50 35 60 21',
    short: 'M10 6H90M50 6V11L20 22L30 30V44H70V30L80 22L50 11 M10 53H90M50 53V58L20 69L30 77V91H70V77L80 69L50 58',
    pants: 'M15 10H85M30 10L25 90H45L50 36L55 90H75L70 10 M30 19H70',
    drawer: 'M8 15H92V85H8ZM38 34H62', shelf: 'M8 80H92M16 80V32H47V80M54 80V15H84V80M23 43H40',
    folded: 'M15 25Q8 35 15 45H85Q92 35 85 25ZM15 45Q8 55 15 65H85Q92 55 85 45M15 65Q8 75 15 85H85Q92 75 85 65',
    bag: 'M16 37H84L90 86H10ZM34 37V24Q50 4 66 24V37M20 50H80',
    quilt: 'M15 24Q2 43 15 57H84Q98 40 84 24ZM15 57Q2 72 15 86H84Q98 72 84 57M37 24V86',
    case: 'M22 24H78V88H22ZM38 24V8H62V24M32 35V78M68 35V78M30 88V95M70 88V95',
    vacuum: 'M30 90H75L66 80H40ZM49 80L60 16L52 10L42 77M45 33L27 31L30 18L49 20',
    shoes: 'M8 46L20 38L33 57L47 63V80H8ZM53 46L65 38L78 57L92 63V80H53Z',
    high: 'M8 24H28V53L47 65V80H8ZM53 24H73V53L92 65V80H53Z',
    boots: 'M12 8H35V66L48 73V90H12ZM53 8H76V66L89 73V90H53Z',
    umbrella: 'M50 90V20Q50 3 65 10Q72 16 65 24M50 90L24 30Q50 44 76 30Z',
    stroller: 'M15 15H25L58 80M20 80L72 34H90Q90 65 45 65M50 34V9Q75 9 78 34ZM18 87a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M65 87a6 6 0 1 0 12 0a6 6 0 1 0 -12 0',
    golf: 'M25 34H75L69 91H31ZM37 34L30 9H20M50 34V5H60M62 34L70 16H80M32 50H68',
    seat: 'M8 45H92V60H8ZM15 60V92M85 60V92', open: 'M15 20V80H85V20',
    gear: 'M20 8H80V92H20ZM20 42H80M30 21V33M30 51V67',
    rice: 'M18 40Q18 20 50 20Q82 20 82 40V72H18ZM18 40H82M37 53H63M8 82H92',
    coffee: 'M16 12H84V38H33V80H84V90H16ZM42 38V49H65V38M44 58H69V76H44ZM69 61Q83 66 69 71',
    water: 'M24 9H76V91H24ZM37 35H65V42H52V54M40 65H63V85H40Z',
    detergent: 'M37 10H62V25L76 40V90H24V40L37 25ZM37 20H62M34 52H66V73H34Z',
    basket: 'M12 32H88L78 88H22ZM20 32Q50 0 80 32M36 42V78M50 42V78M64 42V78',
    tv: 'M7 14H93V74H7ZM50 74V86M30 86H70',
    book: 'M10 20H27V90H10ZM27 10H45V90H27ZM45 31H61V90H45ZM61 18L76 15L91 86L76 90ZM15 35H22'
  };
  function icon(t, x, y, w, h) {
    const s = Math.min(w / 100, h / 100);
    if (s < .09) return '';
    return `<path class="cl-icon" d="${icons[t] || icons.shelf}" transform="translate(${x + (w - 100 * s) / 2} ${y + (h - 100 * s) / 2}) scale(${s})" stroke-width="${1.4 / s}"/>`;
  }
  const rect = (x, y, w, h, cls, extra = '') => `<rect class="${cls}" x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" ${extra}/>`;
  const line = (x, y, X, Y) => `<path class="cl-dim" d="M${x} ${y}L${X} ${Y}"/>`;
  const text = (x, y, s, f = 13, extra = '') => `<text x="${x}" y="${y}" font-size="${f}" ${extra}>${escape(s)}</text>`;
  const vertical = (x, y, t, f) => text(x, y, t, f, `transform="rotate(-90 ${x} ${y})"`);
  function dim(x, y, X, Y, label) {
    const horizontal = y === Y;
    return line(x, y, X, Y) + (horizontal ? line(x, y - 5, x, y + 5) + line(X, Y - 5, X, Y + 5) + text((x + X) / 2, y - 8, label) : line(x - 5, y, x + 5, y) + line(X - 5, Y, X + 5, Y) + vertical(x - 8, (y + Y) / 2, label, 13));
  }
  function front(c, p, width, interactive) {
    const A = Math.max(280, width), B = clamp(A * .9, 320, 520);
    const scale = Math.min((A - 64) / c.W, (B - 100) / c.H);
    const W = c.W * scale, H = c.H * scale;
    const left = 40 + (A - 56 - W) / 2, top = 78 + (B - 96 - H) / 2;
    const X = n => left + n * scale, Y = n => top + H - n * scale;
    const out = [rect(left, top, W, H, 'cl-board'), dim(left, 23, left + W, 23, c.W + ' mm'), dim(left - 18, top, left - 18, top + H, c.H + ' mm')];
    const hits = [], small = [];
    const hit = (act, i, j, x, y, w, h, title) => {
      if (!interactive) return;
      hits.push(rect(x, y, w, h, 'cl-hit', `data-act="${act}" data-i="${i}" data-j="${j}" tabindex="0" role="button" aria-label="${escape(title)}"`));
    };
    p.gaps.filter(g => g.delta > 0).forEach(g => {
      const x = X(g.x), y = Y(g.y + g.h), w = g.w * scale, h = g.h * scale;
      out.push(rect(x, y, w, h, 'cl-free'));
      if (w > 62 && h > 22) out.push(text(x + w / 2, y + h / 2 + 4, '남는 곳', 12));
    });
    p.cols.forEach(col => {
      const x = X(col.x), w = col.w * scale, i = col.i;
      out.push(line(x, 57, x + w, 57), line(x, 51, x, 63), line(x + w, 51, x + w, 63));
      if (w > String(col.requested).length * 7 + 6) out.push(text(x + w / 2, 49, col.requested));
      else small.push(`${i + 1}열 폭 ${col.requested}`);
      hit('order', i, 0, x, 31, w, 44, `${i + 1}열 폭 ${col.requested} mm. 좌우 화살표로 열 이동`);
      col.cells.forEach(a => {
        const y = Y(a.y + a.h), h = a.h * scale, j = a.j;
        const chosen = interactive && ci === i && cj === j;
        const attrs = interactive ? `data-act="cell" data-i="${i}" data-j="${j}" role="button" tabindex="0" aria-pressed="${chosen}" aria-label="${loc(i, j)} ${labels[a.t]} 높이 ${a.requestedH} mm"` : '';
        out.push(rect(x, y, w, h, 'cl-cell' + (chosen ? ' cl-selected' : ''), attrs));
        const labelW = String(a.requestedH).length * 7 + 8;
        if (h >= 20 && w >= labelW + 8) {
          out.push(line(x + w - 5, y + 3, x + w - 5, y + h - 3), line(x + w - 9, y + 3, x + w - 2, y + 3), line(x + w - 9, y + h - 3, x + w - 2, y + h - 3));
          out.push(text(x + w - labelW / 2 - 8, y + h / 2 + 4, a.requestedH, 12));
          out.push(icon(a.t, x + 3, y + 3, w - labelW - 12, h - 6));
        } else {
          small.push(`${loc(i, j)} 높이 ${a.requestedH}`);
          out.push(icon(a.t, x + 2, y + 2, w - 4, h - 4));
        }
        if (j < col.cells.length - 1) hit('height', i, j, x + Math.min(8, w / 4), y - 6, Math.max(1, w - 16), 12, `${loc(i, j)} 위 경계. 위아래 화살표로 조절`);
      });
      if (i < p.cols.length - 1) hit('width', i, 0, x + w - 6, top, 12, H, `${i + 1}열 오른쪽 경계. 좌우 화살표로 조절`);
    });
    return {html: out.join('') + hits.join(''), box: `0 0 ${A} ${B}`, scale, left, small};
  }
  function side(c, p) {
    const col = p.cols[ci], s = Math.min(145 / c.H, 240 / c.D);
    const w = c.D * s, h = c.H * s, x = (320 - w) / 2, y = 28 + (145 - h) / 2;
    const a = [rect(x, y, w, h, 'cl-board'), dim(x, 22, x + w, 22, `깊이 ${c.D} mm`)];
    col.cells.forEach(cell => {
      const cy = y + h - (cell.y + cell.h) * s;
      a.push(rect(x, cy, w, cell.h * s, cell.j === cj ? 'cl-cell cl-selected' : 'cl-cell'));
      if (['long', 'short', 'pants'].includes(cell.t)) a.push(line(x + w * .5, cy + 3, x + w * .5, cy + cell.h * s - 3));
    });
    a.push(text(160, 194, `${ci + 1}열 옆 단면`));
    $('section').setAttribute('viewBox', '0 0 320 205'); $('section').innerHTML = a.join('');
  }
  function draw() {
    const c = current(); plan = layout(c);
    const svg = $('front');
    const f = front(c, plan, svg.clientWidth || 500, true);
    svg.setAttribute('viewBox', f.box); svg.innerHTML = f.html;
    svg.dataset.scale = f.scale; svg.dataset.left = f.left;
    $('caption').textContent = `단위는 mm입니다. ${f.small.length ? f.small.join(', ') + '입니다.' : '열 위에는 폭을, 칸 안에는 높이를 표시합니다.'}`;
    side(c, plan);
    const extra = plan.gaps.some(a => a.delta < 0) ? ' 모자라는 곳은 그림에서만 비율을 줄였습니다. 표에 적은 치수를 조정합니다.' : '';
    $('gaps').textContent = plan.gaps.length ? '남는 곳과 모자라는 곳을 확인합니다. ' + plan.warnings.join(' ') + extra : '마감을 포함한 폭과 높이의 합이 맞습니다.';
    if (solid && scene) scene.draw(c, plan, view);
  }

  function adjust(c, act, i, j, delta) {
    if (act === 'width') {
      const a = c.cols[i], b = c.cols[i + 1];
      [a.w, b.w] = resizePair(a.w, b.w, delta);
    } else {
      const a = c.cols[i].cells[j], b = c.cols[i].cells[j + 1];
      [a.h, b.h] = resizePair(a.h, b.h, delta);
    }
  }
  function svgPoint(e) {
    const svg = $('front'), pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  on('front', 'pointerdown', e => {
    const b = e.target.closest('[data-act]');
    if (!b || !e.isPrimary || e.button !== 0 || drag) return;
    const {act, i, j} = b.dataset, pt = svgPoint(e);
    drag = {act, i: +i, j: +j, start: pt, pointer: e.pointerId, before: snapshot(),
      scale: +$('front').dataset.scale, left: +$('front').dataset.left, p: plan, touch: e.pointerType === 'touch', moved: false};
    $('front').setPointerCapture(e.pointerId);
  });
  on('front', 'pointermove', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const d = drag, pt = svgPoint(e), dx = pt.x - d.start.x, dy = pt.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    if (d.act === 'cell') return;
    state = copy(d.before.state);
    const c = current(); ci = d.i; cj = d.j;
    if (d.act === 'order') {
      const x = (pt.x - d.left) / d.scale;
      const to = d.p.cols.findIndex(a => x < a.x + a.w);
      ci = to < 0 ? c.cols.length - 1 : to;
      move(c.cols, d.i, ci);
    } else {
      const amount = d.act === 'width' || d.touch ? dx : -dy;
      adjust(c, d.act, d.i, d.j, amount / d.scale);
    }
    draw(); editor();
  });
  function endDrag(e, cancel) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const d = drag; drag = null;
    if ($('front').hasPointerCapture(e.pointerId)) $('front').releasePointerCapture(e.pointerId);
    if (cancel) { restore(d.before); render(); return; }
    if (!d.moved || d.act === 'cell') { select(d.i, d.j); return; }
    commit(d.before, '그림에서 배치를 바꿨습니다.');
  }
  on('front', 'pointerup', e => endDrag(e, false));
  on('front', 'pointercancel', e => endDrag(e, true));
  on('front', 'lostpointercapture', e => endDrag(e, true));
  on('front', 'keydown', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act, i = +b.dataset.i, j = +b.dataset.j;
    const dir = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1}[e.key];
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); select(i, j); $('type').focus(); return;
    }
    if (!dir) return;
    e.preventDefault(); ci = i; cj = j;
    if (act === 'order') order(i + dir);
    else if (act === 'cell') select(i + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0), j + (e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0));
    else change(c => adjust(c, act, i, j, 10 * dir));
    $('front').querySelector(`[data-act="${act}"][data-i="${ci}"][data-j="${cj}"]`)?.focus();
  });

  function syncView() {
    for (const k of ['yaw', 'pitch', 'open']) set(k, Math.round(view[k]));
    set('opening', view.open);
  }
  function use3d() {
    if (scene) { scene.draw(current(), plan, view); return; }
    if (IW.closet3d) {
      try {
        scene = IW.closet3d($('canvas'), next => { Object.assign(view, next); syncView(); });
        $('3d-status').textContent = '';
        scene.draw(current(), plan, view);
      } catch (_) { $('3d-status').textContent = '입체 그림을 그리지 못했습니다. 정면도를 이용합니다.'; }
      return;
    }
    if (loading) return;
    loading = true; $('3d-status').textContent = '입체 그림을 불러옵니다.';
    const script = document.createElement('script');
    script.src = new URL('closet3d.js', source).href;
    script.async = true;
    script.onload = () => {
      loading = false;
      if (IW.closet3d) { if (solid) use3d(); }
      else $('3d-status').textContent = '입체 그림을 준비하지 못했습니다.';
    };
    script.onerror = () => { loading = false; $('3d-status').textContent = '파일을 불러오지 못했습니다. 입체 그림을 다시 누릅니다.'; script.remove(); };
    document.head.appendChild(script);
  }
  function toggle(yes) {
    solid = yes; press($('flat'), !yes); press($('solid'), yes);
    $('flat-view').hidden = yes; $('solid-view').hidden = !yes;
    if (yes) use3d(); else draw();
  }
  click('flat', () => toggle(false)); click('solid', () => toggle(true));
  for (const k of ['yaw', 'pitch', 'open']) {
    on(k, 'change', e => {
      const a = e.target;
      if (a.value && a.checkValidity()) view[k] = a.valueAsNumber;
      syncView(); if (scene) scene.draw(current(), plan, view);
    });
  }
  on('opening', 'input', e => { view.open = +e.target.value; syncView(); if (scene) scene.draw(current(), plan, view); });
  click('reset-view', () => { Object.assign(view, {yaw: -25, pitch: 13, open: 0}); syncView(); if (scene) scene.draw(current(), plan, view); });

  function suggestion() {
    const counts = {};
    let bad = false;
    countKeys.forEach(k => {
      const a = $('count-' + k);
      if (!a.checkValidity()) bad = true;
      if (a.value !== '') counts[k] = a.valueAsNumber;
    });
    const p = propose(counts, current(), chosen);
    const rows = [];
    if (bad) rows.push('수량은 0부터 500까지 정수로 적습니다.');
    else if (!p.cols.length) rows.push('물건 수를 적으면 필요한 폭과 선반 수를 보여 줍니다.');
    else {
      if (p.widths.long) rows.push(`긴 옷을 걸 폭은 ${p.widths.long} mm입니다.`);
      if (p.widths.short) rows.push(`짧은 옷을 두 단으로 걸 폭은 ${p.widths.short} mm입니다.`);
      for (const [k, n] of Object.entries(p.shelves)) if (n) rows.push(`${labels[k]}에 ${n}칸이 필요합니다.`);
      rows.push(`마감을 포함한 제안 폭은 ${p.requiredW} mm입니다. ${p.cols.length}열로 나눕니다.`, ...p.notes);
    }
    $('proposal').innerHTML = `<ul class="cl-list">${list(rows)}</ul>`;
    $('suggest').disabled = bad || !p.cabinet || !validCabinet(p.cabinet);
    return p;
  }
  countKeys.forEach(k => on('count-' + k, 'input', suggestion));
  click('suggest', () => { const p = suggestion(); if (!$('suggest').disabled) addCabinet(p.cabinet); });
  $('rules').innerHTML = list(Object.values(RULE).map(a => `${a.까닭}은 ${a.값}입니다. ${a.성격}입니다.`));

  function report() {
    const c = current(), p = layout(c);
    const summary = `전체 폭 ${c.W} mm, 높이 ${c.H} mm, 깊이 ${c.D} mm, 아래 띄움 ${c.foot} mm, 위 마감 ${c.top} mm, 한쪽 마감 ${c.side} mm, 통로 ${c.aisle} mm, ${doorName(c)}`;
    const rows = p.cells.map(a => [loc(a.i, a.j), labels[a.t], a.requestedW, a.requestedH]);
    const fits = p.cells.filter(a => appliance.includes(a.t)).map(a => {
      const f = fitFor(a, c, gear, clear);
      const values = [f.w, f.d, f.h].map(mm).join(' × ');
      const margins = `왼쪽 ${mm(f.left)}, 오른쪽 ${mm(f.right)}, 위 ${mm(f.top)}, 뒤 ${mm(f.back)}, 앞 ${mm(f.front)}`;
      const need = f.required.map(mm).join(' × ');
      return `${loc(a.i, a.j)} ${f.name}. 제품 폭·깊이·높이 ${values}. 설치 여유는 ${margins}입니다. 필요한 폭·깊이·높이 ${need}. ${f.source}.`;
    });
    const questions = check(c, gear, clear);
    questions.push('판 두께와 경첩을 빼고 실제로 쓸 수 있는 칸 치수는 얼마인지 확인합니다.');
    if (c.door === 'swing') questions.push(`문 한 짝을 최대 ${r('leaf')} mm로 나눴습니다. 문이 넓으면 여는 자리가 커지고 경첩에 무게가 실립니다. 실제 문짝 수와 손잡이 돌출을 확인합니다.`);
    return {c, p, summary, rows, fits, questions};
  }
  function results() {
    const a = report();
    $('total').textContent = a.summary + '. 치수표에는 입력한 값을 적습니다.';
    const body = a.rows.map((row, q) => {
      const cell = a.p.cells[q];
      return `<tr aria-current="${cell.i === ci && cell.j === cj}"><td><button type="button" data-cell="${q}">${row[0]}</button></td><td data-l="종류">${escape(row[1])}</td><td data-l="폭 (mm)">${row[2]}</td><td data-l="높이 (mm)">${row[3]}</td></tr>`;
    }).join('');
    $('results').innerHTML = `<table class="cl-table" aria-label="열과 칸의 치수"><thead><tr><th scope="col">위치</th><th scope="col">종류</th><th scope="col">폭 (mm)</th><th scope="col">높이 (mm)</th></tr></thead><tbody>${body}</tbody></table>`;
    $('fits').innerHTML = a.fits.length ? `<ul class="cl-plain">${list(a.fits)}</ul>` : '<p>가전 자리를 정하면 설치 여유가 나옵니다.</p>';
    $('questions').innerHTML = list(a.questions);
    $('copy-box').hidden = true;
    paper(a);
  }
  click('results', e => {
    const b = e.target.closest('[data-cell]');
    if (!b) return;
    const a = plan.cells[+b.dataset.cell]; select(a.i, a.j); $('type').focus();
  });
  function paper(a) {
    const f = front(a.c, a.p, 660, false);
    const rows = a.c.cols.map((col, i) => `<tr><td>${i + 1}열</td><td>${col.w}</td><td>${col.cells.map((v, j) => `${j + 1}칸 ${escape(labels[v.t])} ${v.h}`).join(' / ')}</td></tr>`).join('');
    $('sheet').innerHTML = `<h1>${escape(a.c.name)}</h1><p>${escape(a.summary)}</p><svg xmlns="http://www.w3.org/2000/svg" viewBox="${f.box}" aria-label="정면도">${f.html}</svg><table><thead><tr><th>열</th><th>폭 (mm)</th><th>아래부터 칸 종류와 높이 (mm)</th></tr></thead><tbody>${rows}</tbody></table>${a.fits.length ? `<h2>가전 자리와 설치 여유</h2><ul>${list(a.fits)}</ul>` : ''}<h2>업체에 물어볼 것</h2><ul>${list(a.questions)}</ul><p>우리 집은 직접 재서 정하고 업체와 확인합니다.</p>`;
    fitPaper();
  }
  function fitPaper() {
    const sheet = $('sheet');
    sheet.style.transform = '';
    const scale = Math.min(1, (270 * 96 / 25.4) / Math.max(1, sheet.scrollHeight), sheet.clientWidth / Math.max(1, sheet.scrollWidth));
    sheet.style.transform = `scale(${scale})`;
    return scale;
  }
  root.addEventListener('beforeprint', fitPaper);
  click('print', () => {
    paper(report());
    if (fitPaper() < .65) $('export-status').textContent = '내용이 많아 인쇄 글자가 작아집니다. CSV에서도 치수를 확인할 수 있습니다.';
    root.print();
  });
  function exportRows() {
    const a = report();
    return [[a.c.name], [a.summary], ['위치', '종류', '폭 (mm)', '높이 (mm)'], ...a.rows,
      ['가전 자리와 설치 여유'], ...a.fits.map(s => [s]), ['업체에 물어볼 것'], ...a.questions.map(s => [s]),
      ['우리 집은 직접 재서 정하고 업체와 확인합니다.']];
  }
  click('copy', async () => {
    const s = exportRows().map(row => row.join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(s);
      $('export-status').textContent = '결과를 복사했습니다.';
    } catch (_) {
      $('copy-box').hidden = false; $('copy-text').value = s; $('copy-text').focus(); $('copy-text').select();
      $('export-status').textContent = '선택한 내용을 복사합니다.';
    }
  });
  click('csv', () => {
    const quote = value => {
      let s = String(value);
      if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const csv = '\uFEFF' + exportRows().map(row => row.map(quote).join(',')).join('\r\n');
    try {
      IW.save('수납장-' + current().name.replace(/[\\/:*?"<>|]/g, '_') + '.csv', csv, 'text/csv;charset=utf-8');
      $('export-status').textContent = 'CSV 파일을 준비했습니다.';
    } catch (_) { $('export-status').textContent = '파일을 만들지 못했습니다. 결과 복사를 이용합니다.'; }
  });
  function render() {
    const c = current(); ci = clamp(ci, 0, c.cols.length - 1); cj = clamp(cj, 0, c.cols[ci].cells.length - 1);
    $('delete').hidden = true; $('undo').disabled = !undo.length;
    $('saved').innerHTML = state.list.map(a => `<button type="button" data-id="${escape(a.id)}" aria-pressed="${a.id === state.now}">${escape(a.name)}</button>`).join('');
    $('kinds').querySelectorAll('[data-kind]').forEach(b => press(b, b.dataset.kind === c.kind));
    $('title').textContent = c.name; set('name', c.name); set('door', c.door);
    dims.forEach(k => set(k, c[k]));
    editor(); draw(); results(); suggestion(); syncView();
  }
  $('app').hidden = false;
  tool.classList.add('cl-ready');
  render();
  if (typeof ResizeObserver !== 'undefined') {
    let width = 0;
    new ResizeObserver(entries => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0 && w !== width && !drag) { width = w; draw(); }
    }).observe($('flat-view'));
  } else root.addEventListener('resize', () => { if (!drag) draw(); });
  function syncRecords(e) {
    const inputsChanged = (e.key == null || inputKeys.includes(e.key)) && loadInputs();
    if ((e.key == null || e.key === key) && syncCabinet()) return;
    if (inputsChanged) { editor(); results(); suggestion(); }
  }
  root.addEventListener('storage', syncRecords);
  root.addEventListener('pageshow', syncRecords);
})(typeof window === 'undefined' ? globalThis : window);
