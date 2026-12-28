(() => {
  'use strict';

  const dims = ['w', 'd', 'h'];
  const sides = ['left', 'right', 'top', 'back'];
  const states = {have: '보유', buy: '살 예정'};
  const headers = ['고른 가전', '상태', '크기', '필요한 여유', '콘센트와 물', '확인할 것'];
  const positive = n => Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER;
  const gap = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER ? n : null;
  const text = s => typeof s === 'string' ? s.trim() : '';

  function valid(data, things) {
    if (data?.v !== 1 || !Array.isArray(data.items)) return false;
    const ids = new Set();
    return data.items.every(a => {
      if (!a || !text(a.id) || ids.has(a.id)) return false;
      ids.add(a.id);
      return (a.k === 'etc' || things.some(t => t.k === a.k)) &&
        (a.state === 'have' || a.state === 'buy') &&
        typeof a.name === 'string' && a.name.length <= 40 &&
        (a.k !== 'etc' || !!text(a.name)) && typeof a.fit === 'string' &&
        dims.every(k => a[k] === null || positive(a[k]));
    });
  }

  function placeOf(a, catalog) {
    if (a.k !== 'etc') return catalog.things.find(t => t.k === a.k)?.place;
    const room = a.id.split('-').pop();
    return Object.hasOwn(catalog.places, room) ? room : 'kitchen';
  }

  function describe(a, catalog, rows) {
    const room = placeOf(a, catalog);
    const t = catalog.things.find(t => t.k === a.k);
    const fit = a.fit ? rows.find(r => r.k === a.k && r.id === a.fit) : null;
    const title = t ? [t.t, text(a.name)].filter(Boolean).join(' · ') : text(a.name);
    const source = text(fit?.src) || '제품군 자료';
    const size = dims.map(k => a[k] ?? (positive(fit?.[k]) ? fit[k] : null));
    const box = size.map((n, i) => n ?? t?.box[i] ?? [400, 400, 400][i]);
    const spaces = sides.map(k => gap(fit?.[k]));
    const carry = size[0] >= 700 || size[1] >= 700;
    const sizeLines = size.map((n, i) => {
      const label = ['폭', '깊이', '높이'][i];
      return n === null ? `${label} 미입력` : `${label} ${n} (${a[dims[i]] === null ? source : '직접 입력'})`;
    });
    const roomLines = spaces.map((n, i) => `${['왼쪽', '오른쪽', '위', '뒤'][i]} ${n ?? '미확인'}`);
    if (fit) roomLines.push([text(fit.maker), text(fit.t), text(fit.model), source].filter(Boolean).join(' · '));
    const water = !t ? '급수와 배수 여부를 확인합니다.' : t.water ? '급수 연결을 확인합니다.' : '급수 필요 여부는 모델에 따라 확인합니다.';
    const utility = [text(fit?.outlet), t?.line ? t.line + '.' : '전원 연결 위치를 확인합니다.', water].filter(Boolean);
    const check = [text(fit?.door), text(fit?.note)];
    if (gap(fit?.front) !== null) check.push(`앞쪽 여유 ${fit.front} mm (${source})`);
    if (a.fit && !fit) check.push('저장한 제품군을 찾을 수 없습니다. 다시 고릅니다.');
    if (spaces.includes(null)) check.push('빠진 여유는 제품 설명서에서 확인합니다.');
    if (carry) check.push('반입 경로를 잽니다. 현관문, 승강기, 복도 모서리를 확인합니다.');
    else if (size[0] === null || size[1] === null) check.push('폭과 깊이를 확인한 뒤 반입 경로를 살핍니다.');
    return {a, room, title, size, box, spaces, carry, outlet: t?.outlet || room,
      cells: [[catalog.places[room], title], [states[a.state]], sizeLines, roomLines, utility, check.filter(Boolean)]};
  }

  function layout(items) {
    const width = Math.max(480, items.length * 80);
    const total = items.reduce((sum, m) => sum + m.box[0] + (m.spaces[0] || 0) + (m.spaces[1] || 0), 0);
    const high = Math.max(1, ...items.map(m => m.box[2] + (m.spaces[2] || 0)));
    const scale = Math.min((width - 32 - 24 * items.length) / (total || 1), 244 / high);
    const space = n => n ? Math.max(6, n * scale) : 0;
    let x = 16;
    const shapes = items.map(m => {
      const [left, right, top] = m.spaces.map(space);
      const w = m.box[0] * scale, h = m.box[2] * scale;
      const shape = {x: x + left, y: 272 - h, w, h, left, right, top};
      x += left + w + right + 12;
      return shape;
    });
    return {width, shapes};
  }

  function csv(items) {
    function quote(value) {
      let s = String(value);
      if (/^[\s]*[=+@\-]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    }
    const columns = headers.map((s, i) => i === 2 || i === 3 ? s + ' (mm)' : s);
    return '\ufeff' + [columns, ...items.map(m => m.cells.map(c => c.join(' / ')))]
      .map(row => row.map(quote).join(',')).join('\r\n');
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {valid, placeOf, describe, layout, csv};
  }
  if (typeof document === 'undefined') return;

  const IW = window.IW;
  const $ = id => document.getElementById('mg-' + id);
  if (!$('data')) return;
  const {catalog, clear} = JSON.parse($('data').textContent);
  const rows = Array.isArray(clear?.rows) ? clear.rows.filter(r => r && text(r.id) && text(r.k)) : [];
  const {places, things} = catalog;
  const key = 'iw-gear';
  const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const icons = {
    fridge: 'M10 3H38V45H10Z M10 20H38 M15 9V15 M15 25V33',
    kimchi: 'M7 5H41V43H7Z M24 5V26 M7 26H41 M7 34H41 M19 14V20 M29 14V20 M20 30H28 M20 38H28',
    dishwasher: 'M5 6H43V42H5Z M5 15H43 M11 10H15 M33 10H37 M12 21H36 M13 27V36H35V27 M20 27V36 M28 27V36',
    induction: 'M4 7H44V41H4Z M17 19a6 6 0 1 0 0 .1 M37 18a5 5 0 1 0 0 .1 M31 31a5 5 0 1 0 0 .1 M10 35H16',
    oven: 'M4 5H44V43H4Z M4 16H44 M11 21H37V37H11Z M12 10H16 M22 10H26 M32 10H36 M16 25H32',
    micro: 'M3 11H45V37H3Z M8 16H31V32H8Z M36 17H40 M36 23H40 M36 29H40',
    toaster: 'M6 21Q6 15 13 15H34Q40 15 40 21V38H6Z M13 15V9H31V15 M12 22H30 M35 23V33 M32 27H38 M10 41H36',
    coffee: 'M10 4H38V15H10Z M10 15V40H39V44H8V15 M18 15V21H30V15 M24 21V25 M17 28H31V33Q31 38 24 38Q17 38 17 33Z M31 29H35Q39 33 31 34 M16 9H20 M27 9H32',
    rice: 'M5 22Q5 12 14 12H34Q43 12 43 22V34Q43 40 36 40H12Q5 40 5 34Z M5 22H43 M16 12V8H32V12 M17 27H31V34H17Z',
    purifier: 'M12 4H36V44H12Z M12 16H36 M20 16V22H28V16 M24 22V26 M17 37H31 M18 30V35H30V30',
    disposer: 'M10 6H38V12H10Z M14 12V31L19 40H29L34 31V12 M34 19H42V25H34 M18 21H30 M20 26H28',
    hood: 'M18 4H30V18L43 30V36H5V30L18 18Z M5 30H43 M12 40H36 M18 18H30',
    tv: 'M3 7H45V35H3Z M18 35L14 41 M30 35L34 41 M13 41H35 M8 12H40V30H8Z',
    ac: 'M4 11H44V32H4Z M4 24H44 M10 28H38 M35 17H39 M14 36L12 41 M24 36V42 M34 36L36 41',
    robot: 'M5 25a19 15 0 1 0 38 0a19 15 0 1 0 -38 0 M5 25H43 M29 16a5 5 0 1 0 0 .1 M19 33H29',
    purair: 'M12 4H36Q40 4 40 9V39Q40 44 36 44H12Q8 44 8 39V9Q8 4 12 4Z M8 15H40 M15 22H33 M15 28H33 M15 34H33 M21 9H27',
    curtain: 'M3 6H45 M7 6V42H18L15 24L19 6 M41 6V42H30L33 24L29 6 M7 24H15 M33 24H41 M24 6V16',
    washer: 'M7 3H41V45H7Z M7 13H41 M12 8H20 M31 8H36 M35 28a11 11 0 1 0 0 .1 M15 29Q20 25 25 29T34 29',
    dryer: 'M7 3H41V45H7Z M7 13H41 M12 8H20 M31 8H36 M35 28a11 11 0 1 0 0 .1 M19 33Q16 30 20 27T20 22 M26 33Q23 30 27 27T27 22',
    tower: 'M12 2H36V46H12Z M12 24H36 M31 13a7 7 0 1 0 0 .1 M31 35a7 7 0 1 0 0 .1',
    combo: 'M7 3H41V45H7Z M7 13H41 M12 8H20 M31 8H36 M35 28a11 11 0 1 0 0 .1 M15 31Q20 27 25 31T34 31 M22 27Q19 24 23 21 M28 27Q25 24 29 21',
    bidet: 'M7 8H41V17H7Z M10 17Q4 42 24 42Q44 42 38 17 M16 21Q12 36 24 36Q36 36 32 21Z M34 12H37',
    dryerhair: 'M5 12L31 6Q43 5 43 18Q43 30 31 29L5 23Z M5 12V23 M23 27L26 42H34L31 29 M35 12V23',
    heater: 'M4 8H44V35H4Z M10 15H38 M10 22H38 M10 29H38 M15 38V43 M24 38V43 M33 38V43',
    styler: 'M11 3H37V45H11Z M11 34H37 M30 9V26 M16 39H32 M20 10Q24 6 26 10L24 14L16 20H30',
    computer: 'M3 8H31V30H3Z M17 30V36 M10 36H24 M35 6H45V40H35Z M38 12H42 M38 17H42 M5 41H29',
    bed: 'M4 10V40 M44 22V40 M4 31H44 M4 20H17L26 26H44 M7 14H17V20 M4 35H44',
    vacuum: 'M19 4H30V15H19Z M22 15V34L12 39V44H36V39L27 34V15 M17 8H12V18H19 M19 25H30',
    etc: 'M7 7H41V41H7Z M15 24H33 M24 15V33'
  };

  let room = 'kitchen', items = [], blocked = false, serial = 1;
  const history = [];
  let editing = null;

  let last;
  function read() {
    const value = IW.keep.get(key) ?? null;
    return value === null || typeof value === 'string' ? value : JSON.stringify(value);
  }

  function sync(saving = false) {
    let raw;
    try {
      raw = read();
      if (raw === last) return false;
      const saved = raw === null ? null : JSON.parse(raw);
      if (saved != null && !valid(saved, things)) throw new Error();
      items = saved?.items ?? [];
      blocked = false;
      $('storage').textContent = saving ? '다른 창에서 바뀐 목록을 불러왔습니다. 이번 변경은 저장하지 않았습니다.' : '';
    } catch {
      blocked = true;
      $('storage').textContent = '기존 기록을 읽을 수 없어 그대로 두었습니다. 이번에 적은 내용은 저장하지 않습니다. 필요한 내용은 CSV로 내려받습니다.';
      if (raw === undefined) {
        last = undefined;
        return false;
      }
      items = [];
    }
    last = raw;
    history.length = 0;
    return true;
  }

  function refresh() {
    if (sync()) render();
  }
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) refresh();
  });
  window.addEventListener('pageshow', refresh);
  sync();

  function save() {
    if (sync(true)) return false;
    if (blocked) return true;
    const value = JSON.stringify({v: 1, items});
    try {
      if (IW.keep.set(key, value) === false || read() !== value) throw new Error();
      last = value;
      $('storage').textContent = '';
    } catch {
      $('storage').textContent = '이 기기에 저장하지 못했습니다. 화면을 닫기 전에 CSV로 내려받습니다.';
    }
    return true;
  }

  function snapshot(field = null) {
    if (!field || editing !== field) {
      history.push({room, items: items.map(a => ({...a}))});
      if (history.length > 60) history.shift();
    }
    editing = field;
    $('undo').disabled = !history.length;
  }

  function create(k, name = '') {
    let id;
    do {
      id = 'g' + serial++ + (k === 'etc' ? '-' + room : '');
    } while (items.some(a => a.id === id));
    return {id, k, state: 'have', name, w: null, d: null, h: null, fit: ''};
  }

  function change(fn) {
    snapshot();
    fn();
    const applied = save();
    render();
    return applied;
  }

  // 폭은 바닥 아래에, 높이는 가전 왼쪽 안에 적는다. 미입력 치수는 기울여 예시임을 보인다
  function size(m, {x, y, w, h}, i) {
    const text = n => Math.round(n).toLocaleString('ko-KR'), mid = x + w / 2, low = 288 + (i % 2) * 20;
    const eg = at => m.size[at] === null ? ' eg' : '';
    const wide = `<path class="dim" d="M${x} 276v8M${x + w} 276v8M${x} 280H${x + w}${i % 2 ? `M${mid} 280V${low - 1}` : ''}"/><text class="num${eg(0)}" x="${mid}" y="${low + 12}">${text(m.box[0])}</text>`;
    const tall = h > 60 && w > 30 ? `<text class="num${eg(2)}" transform="translate(${x + 15} ${y + h / 2}) rotate(-90)">${text(m.box[2])}</text>` : '';
    return wide + tall;
  }

  function wall(list, id) {
    const {width, shapes} = layout(list);
    const drawing = shapes.map((s, i) => {
      const m = list[i];
      const {x, y, w, h, left, right, top} = s;
      const detail = icons[m.a.k] || icons.etc;
      return `<g><title>${esc(m.title)}</title>
        <rect x="${x-left}" y="${y-top}" width="${w+left+right}" height="${h+top}" fill="url(#${id})"/>
        <rect class="body ${m.a.state === 'buy' ? 'buy' : ''}" x="${x}" y="${y}" width="${w}" height="${h}"/>
        <path class="detail" d="${detail}" transform="translate(${x} ${y}) scale(${w/48} ${h/48})"/>
        ${size(m, s, i)}
      </g>`;
    }).join('');
    const legend = list.map(m => {
      const sample = m.size[0] === null || m.size[2] === null;
      const gaps = m.spaces.slice(0, 3);
      const [left, right, top] = gaps.map((n, i) => n === null ? '미확인' : n + (i === 2 || gaps.includes(null) ? ' mm' : ''));
      const clearance = gaps.some(n => n !== null) ? `, 여유 왼쪽 ${left}·오른쪽 ${right}·위 ${top}` : '';
      return `<li>${esc(m.title)} · ${states[m.a.state]} · 폭 ${m.box[0]} mm, 높이 ${m.box[2]} mm${clearance}${sample ? ' (기울인 숫자는 예시)' : ''}</li>`;
    }).join('');
    return `<svg class="mg-wall" viewBox="0 0 ${width} ${list.length > 1 ? 324 : 304}" role="img" aria-label="${esc(places[list[0]?.room || room])} 벽을 정면에서 본 가전 배치">
      <defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"><path class="hatch" d="M0 5L5 0"/></pattern></defs>
      <rect class="wall" x="8" y="8" width="${width-16}" height="264"/>
      <path class="floor" d="M8 272H${width-8}"/>${drawing}</svg>
      ${legend ? `<ol class="mg-key">${legend}</ol>` : '<p>이 공간에서 쓸 가전을 고르면 그림에 표시합니다.</p>'}`;
  }

  function results() {
    const all = items.map(a => describe(a, catalog, rows));
    const local = all.filter(m => m.room === room);
    $('room-title').textContent = `${places[room]} 벽 정면`;
    $('view').innerHTML = wall(local, 'mg-hatch');
    $('count').textContent = `보유 ${items.filter(a => a.state === 'have').length}대, 살 예정 ${items.filter(a => a.state === 'buy').length}대, 반입 경로 확인 ${all.filter(m => m.carry).length}대입니다.`;
    const table = all.map(m => '<tr>' + m.cells.map((cell, i) => {
      const lines = cell.map(s => `<span>${esc(s)}</span>`).join('');
      const link = i === 4 ? `<a href="outlets.html?mine=1#${encodeURIComponent(m.outlet)}" aria-label="${esc(m.title)} 콘센트 보기">이 가전의 콘센트 보기</a>` : '';
      return `<td data-l="${headers[i]}">${lines || '확인할 내용이 없습니다.'}${link}</td>`;
    }).join('') + '</tr>').join('');
    $('results').innerHTML = all.length ? `<table aria-label="가전별 설치 조건"><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${table}</tbody></table>` : '<p>고른 가전이 없습니다.</p>';
    $('csv').disabled = !all.length;
    $('paper').innerHTML = Object.entries(places).map(([k, title]) => {
      const list = all.filter(m => m.room === k);
      return list.length ? `<section><h2>${esc(title)} 벽 정면</h2>${wall(list, 'mg-print-' + k)}</section>` : '';
    }).join('') + (all.length ? '<p>실선은 보유, 점선은 살 예정입니다. 빗금은 좌우와 위의 여유이며 좁은 여유는 넓혀 그렸습니다. 배치는 예시입니다.</p>' : '');
  }

  function entry(a, i) {
    const t = things.find(t => t.k === a.k);
    const options = rows.filter(r => r.k === a.k);
    const fields = dims.map((k, j) => `<label class="fd">${['폭', '깊이', '높이'][j]} (mm)
      <input type="number" inputmode="decimal" min="0" step="any" data-field="${k}" value="${a[k] ?? ''}"></label>`).join('');
    const choices = [{id: '', t: '제품군을 고르지 않음'}, ...options];
    const radios = choices.map(r => {
      const label = [text(r.maker), text(r.t), text(r.model)].filter(Boolean).join(' · ') || r.id;
      return `<label><input type="radio" name="mg-fit-${i}" data-field="fit" value="${esc(r.id)}"${r.id === a.fit ? ' checked' : ''}><span>${esc(label)}</span></label>`;
    }).join('');
    const missing = a.fit && !options.some(r => r.id === a.fit);
    return `<section class="mg-entry" data-index="${i}">
      <h3>${esc(t?.t || '직접 더한 가전')}</h3>
      <div class="mg-pair">
        <label class="fd">${t ? '모델 이름' : '가전 이름'}<input data-field="name" maxlength="40" autocomplete="off" value="${esc(a.name)}"${t ? '' : ' required'}></label>
        <label class="fd">상태<select data-field="state">
          <option value="have"${a.state === 'have' ? ' selected' : ''}>보유</option>
          <option value="buy"${a.state === 'buy' ? ' selected' : ''}>살 예정</option>
          <option value="">쓰지 않음</option></select></label>
      </div>
      <div class="fields">${fields}</div>
      ${options.length || missing ? `<fieldset class="mg-fits"><legend>제품군</legend>${missing ? '<p>기존 제품군을 찾을 수 없습니다. 아래에서 다시 고릅니다.</p>' : ''}${radios}</fieldset>` : '<p>등록된 제품군이 없습니다. 제품 설명서에서 필요한 여유를 확인합니다.</p>'}
      <button type="button" data-more>같은 가전 한 대 더하기</button>
    </section>`;
  }

  function render() {
    editing = null;
    $('error').textContent = '';
    for (const b of $('rooms').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.room === room));
    $('tiles').innerHTML = things.filter(t => t.place === room).map(t => {
      const selected = items.filter(a => a.k === t.k);
      const label = selected.length ? states[selected[0].state] + (selected.length > 1 ? ` 외 ${selected.length - 1}대` : '') : '쓰지 않음';
      return `<button type="button" data-k="${t.k}" aria-pressed="${!!selected.length}">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="${icons[t.k]}"/></svg>
        <b>${esc(t.t)}</b><small>${label}</small></button>`;
    }).join('');
    $('editor').innerHTML = items.map((a, i) => placeOf(a, catalog) === room ? entry(a, i) : '').join('');
    $('undo').disabled = !history.length;
    results();
  }

  $('rooms').addEventListener('click', e => {
    const b = e.target.closest('[data-room]');
    if (!b) return;
    room = b.dataset.room;
    render();
  });

  $('tiles').addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k;
    change(() => {
      const i = items.findIndex(a => a.k === k);
      if (i < 0) items.push(create(k));
      else if (items[i].state === 'have') items[i].state = 'buy';
      else items.splice(i, 1);
    });
    $('tiles').querySelector(`[data-k="${k}"]`).focus({preventScroll: true});
  });

  $('add').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('other').value.trim();
    if (!name || name.length > 40) {
      $('error').textContent = name.length > 40 ? '이름은 40자 이내로 적습니다.' : '더할 가전의 이름을 적습니다.';
      $('other').focus();
      return;
    }
    if (!change(() => items.push(create('etc', name)))) return;
    $('other').value = '';
    $('editor').querySelector('[data-index]:last-child input').focus();
  });

  $('editor').addEventListener('click', e => {
    const b = e.target.closest('[data-more]');
    if (!b) return;
    const a = items[Number(b.closest('[data-index]').dataset.index)];
    if (!change(() => items.push(create(a.k, a.k === 'etc' ? a.name : '')))) return;
    $('editor').querySelector('[data-index]:last-child input').focus();
  });

  $('editor').addEventListener('input', e => {
    const el = e.target, k = el.dataset.field;
    if (k !== 'name' && !dims.includes(k)) return;
    const a = items[Number(el.closest('[data-index]').dataset.index)];
    const value = k === 'name' ? el.value : el.value === '' ? null : el.valueAsNumber;
    const tooLong = k === 'name' && value.length > 40;
    const bad = k === 'name' ? tooLong || (a.k === 'etc' && !value.trim()) : el.validity.badInput || (value !== null && !positive(value));
    el.setAttribute('aria-invalid', String(bad));
    $('error').textContent = tooLong ? '이름은 40자 이내로 적습니다.'
      : bad ? (k === 'name' ? '가전 이름을 적습니다.' : '크기는 0보다 큰 숫자로 적거나 비워 둡니다.') : '';
    if (bad || a[k] === value) return;
    snapshot(el);
    a[k] = value;
    if (save()) results();
    else render();
  });

  $('editor').addEventListener('focusout', e => {
    editing = null;
    const el = e.target;
    if (el.getAttribute('aria-invalid') !== 'true') return;
    const a = items[Number(el.closest('[data-index]').dataset.index)];
    el.value = a[el.dataset.field] ?? '';
    el.removeAttribute('aria-invalid');
    $('error').textContent = '입력한 값이 올바르지 않아 이전 값을 유지했습니다.';
  });

  $('editor').addEventListener('change', e => {
    const el = e.target, k = el.dataset.field;
    if (k !== 'state' && k !== 'fit') return;
    const i = Number(el.closest('[data-index]').dataset.index);
    const value = el.value;
    if (!change(() => {
      if (k === 'state' && !value) items.splice(i, 1);
      else items[i][k] = value;
    })) return;
    const section = $('editor').querySelector(`[data-index="${i}"]`);
    const focus = k === 'fit' ? section?.querySelector('input:checked') : section?.querySelector('select');
    (focus || $('undo')).focus({preventScroll: true});
  });

  $('undo').addEventListener('click', () => {
    if (!history.length) return;
    ({room, items} = history.pop());
    save();
    render();
  });
  $('csv').addEventListener('click', () => {
    const all = items.map(a => describe(a, catalog, rows));
    IW.save('우리집-가전목록.csv', csv(all), 'text/csv;charset=utf-8');
  });
  $('print').addEventListener('click', () => window.print());
  for (const id of ['controls', 'work', 'summary']) $(id).hidden = false;
  render();
})();
