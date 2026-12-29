(function () {
  'use strict';

  const IW = window.IW;
  const start = IW.start;
  const survey = IW.survey;
  const data = start.data;
  const byId = id => document.getElementById(id);
  const board = byId('wb-board');
  const search = byId('wb-search');
  const groups = byId('wb-groups');
  const reset = byId('wb-reset');
  const undo = byId('wb-undo');
  const pause = byId('wb-pause');
  const detail = byId('wb-detail');
  const kinds = byId('wb-kinds');
  const live = byId('wb-live');
  const root = document.documentElement;
  const narrow = window.matchMedia('(max-width: 899px)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const groupKeys = Object.keys(data.groups);
  const grades = ['must', 'good', 'skip'];
  const sides = ['on', 'off'];
  const names = { on: '추천 공사', off: '나머지 공사' };
  const ways = { turn: '턴키', self: '셀프·반셀프' };
  const pills = new Map();
  const groupButtons = new Map();
  const lanes = {};

  let state = start.get();
  let rows = new Map();
  let group = '';
  let active = '';
  let shownKindKey = '';
  let lastMove = null;
  let paused = false;
  let drag = null;
  let blockedClick = null;
  let flight = null;
  let frame = 0;

  sides.forEach(side => {
    lanes[side] = {
      box: board.querySelector('[data-side="' + side + '"]'),
      list: byId('wb-list-' + side),
      cloud: byId('wb-cloud-' + side),
      count: byId('wb-count-' + side),
      empty: byId('wb-empty-' + side)
    };
  });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, text) {
    const node = element('button', className, text);
    node.type = 'button';
    return node;
  }

  function pressed(node, value) {
    node.setAttribute('aria-pressed', String(value));
  }

  function announce(node, text) {
    node.textContent = '';
    requestAnimationFrame(() => {
      node.textContent = text;
    });
  }

  function objectParticle(text) {
    const tail = text.replace(/[\s·.,!?)}\]]+$/g, '').slice(-1);
    const code = tail.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      return (code - 0xac00) % 28 ? '을' : '를';
    }
    return /[013678ㄱ-ㅎ]/.test(tail) ? '을' : '를';
  }

  function sideOf(row) {
    return survey.picked(state.a, row) ? 'on' : 'off';
  }

  function other(side) {
    return side === 'on' ? 'off' : 'on';
  }

  function normal(text) {
    return text.toLowerCase().replace(/\s+/g, '');
  }

  function matches(row, query) {
    if (group && row.group !== group) return false;
    if (!query) return true;
    return [row.t, row.why, ...(row.kinds || [])].some(value =>
      normal(value || '').includes(query)
    );
  }

  function setupGroups() {
    ['', ...groupKeys].forEach(key => {
      const node = button('wb-group', key ? data.groups[key] : '전체');
      const count = element('span', 'wb-group-count');
      node.dataset.group = key;
      node.setAttribute('aria-controls', 'wb-board');
      node.append(count);
      groups.append(node);
      groupButtons.set(key, { node, count });
    });
  }

  function updateGroups() {
    const counts = new Map(groupKeys.map(key => [key, 0]));
    state.rows.forEach(row => {
      counts.set(row.group, counts.get(row.group) + 1);
    });
    groupButtons.forEach(({ node, count }, key) => {
      pressed(node, group === key);
      count.textContent = key ? counts.get(key) : state.rows.length;
    });
  }

  function makePill(row) {
    const pill = element('div', 'wb-pill');
    const title = button('wb-title');
    const must = element('span', 'wb-must', '꼭');
    const text = element('span', 'wb-title-text', row.t);
    const move = button('wb-move');
    const horizontal = element('span', 'wb-horizontal');
    const vertical = element('span', 'wb-vertical');
    let hash = 0;
    for (const char of row.k) {
      hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
    }
    pill.dataset.key = row.k;
    pill.style.setProperty('--wb-time', (6 + hash % 301 / 100) + 's');
    pill.style.setProperty('--wb-delay', -(hash % 599 / 100) + 's');
    title.setAttribute('aria-controls', 'wb-detail');
    title.setAttribute('aria-describedby', 'wb-help');
    title.append(must, text);
    horizontal.setAttribute('aria-hidden', 'true');
    vertical.setAttribute('aria-hidden', 'true');
    move.append(horizontal, vertical);
    pill.append(title, move);
    const item = { pill, title, text, must, move, horizontal, vertical };
    pills.set(row.k, item);
    return item;
  }

  function updatePill(row, side) {
    const item = pills.get(row.k) || makePill(row);
    const on = side === 'on';
    item.pill.dataset.grade = row.grade;
    item.pill.classList.toggle('wb-open', active === row.k);
    item.title.setAttribute('aria-expanded', String(active === row.k));
    item.title.setAttribute('aria-label', row.t + ', ' + data.grades[row.grade]);
    item.title.setAttribute('aria-keyshortcuts',
      narrow.matches ? 'ArrowLeft ArrowRight ArrowUp ArrowDown' : 'ArrowLeft ArrowRight');
    item.text.textContent = row.t;
    item.must.hidden = row.grade !== 'must';
    item.horizontal.textContent = on ? '→' : '←';
    item.vertical.textContent = on ? '↓' : '↑';
    item.move.setAttribute('aria-label',
      row.t + objectParticle(row.t) + ' ' + names[other(side)] + '로 옮기기');
    return item.pill;
  }

  function sortedRows() {
    return state.rows.map((row, index) => ({ row, index }))
      .sort((a, b) =>
        grades.indexOf(a.row.grade) - grades.indexOf(b.row.grade) ||
        groupKeys.indexOf(a.row.group) - groupKeys.indexOf(b.row.group) ||
        a.index - b.index
      )
      .map(item => item.row);
  }

  function drawBoard() {
    const query = normal(search.value);
    const total = { on: 0, off: 0 };
    const visible = { on: 0, off: 0 };
    const next = {
      on: lanes.on.cloud.firstElementChild,
      off: lanes.off.cloud.firstElementChild
    };
    const savedScroll = {
      on: lanes.on.list.scrollTop,
      off: lanes.off.list.scrollTop
    };

    updateGroups();
    pills.forEach((item, key) => {
      if (!rows.has(key)) {
        item.pill.remove();
        pills.delete(key);
      }
    });

    sortedRows().forEach(row => {
      const side = sideOf(row);
      const pill = updatePill(row, side);
      const show = matches(row, query);
      total[side] += 1;
      if (show) visible[side] += 1;
      pill.hidden = !show;
      // 반대 칸으로 옮겨 가는 알약이 그 칸의 기준점이면 기준점을 다음 알약으로 넘긴다
      if (pill === next[other(side)]) next[other(side)] = pill.nextElementSibling;
      if (pill !== next[side]) {
        lanes[side].cloud.insertBefore(pill, next[side]);
      }
      next[side] = pill.nextElementSibling;
    });

    sides.forEach(side => {
      const lane = lanes[side];
      lane.count.textContent = total[side];
      lane.empty.hidden = visible[side] !== 0;
      if (!visible[side]) {
        lane.empty.textContent = total[side]
          ? '조건에 맞는 공사가 없어요.'
          : '여기로 공사를 옮겨 주세요.';
      }
      lane.list.scrollTop = savedScroll[side];
    });

    const hiddenOn = total.on - visible.on;
    const hiddenOff = total.off - visible.off;
    byId('wb-filter-note').textContent = group || query
      ? '보이는 공사 ' + (visible.on + visible.off) + '개 · 숨은 공사 ' +
        (hiddenOn + hiddenOff) + '개 (추천 ' + hiddenOn + '개, 나머지 ' + hiddenOff + '개)'
      : '전체 공사 ' + state.rows.length + '개';
    reset.disabled = Object.keys(state.a.pick).length === 0;
    undo.disabled = !lastMove;
    drawDetail();
  }

  function drawDetail() {
    const row = rows.get(active);
    detail.hidden = !row;
    if (!row) {
      kinds.replaceChildren();
      shownKindKey = '';
      return;
    }

    byId('wb-detail-title').textContent = row.t;
    byId('wb-link').href = row.href;
    byId('wb-grade').textContent = row.base !== row.grade
      ? data.grades[row.base] + ' → ' + data.grades[row.grade]
      : data.grades[row.grade];
    const hit = byId('wb-hit');
    hit.hidden = !row.hit;
    hit.textContent = !row.hit ? '' : row.grade === 'skip'
      ? '우리 집 답에 맞춰 빼도 되는 공사로 나눴어요.'
      : '우리 집 답에 맞춰 추천에 넣었어요.';
    byId('wb-reason').textContent = row.why;

    const options = row.kinds || [];
    kinds.hidden = !options.length;
    if (shownKindKey !== row.k) {
      kinds.replaceChildren();
      if (options.length) {
        kinds.append(element('span', 'st-note', '종류'));
        options.forEach(value => {
          const node = button('wb-kind', value);
          node.dataset.kind = value;
          kinds.append(node);
        });
      }
      shownKindKey = row.k;
      detail.scrollTop = 0;
    }
    kinds.querySelectorAll('button').forEach(node => {
      pressed(node, state.a.kind[row.k] === node.dataset.kind);
    });
  }

  function openDetail(key, jump) {
    const previous = pills.get(active);
    if (previous) {
      previous.pill.classList.remove('wb-open');
      previous.title.setAttribute('aria-expanded', 'false');
    }
    active = active === key ? '' : key;
    const item = pills.get(active);
    if (item) {
      item.pill.classList.add('wb-open');
      item.title.setAttribute('aria-expanded', 'true');
    }
    drawDetail();
    if (active) {
      const row = rows.get(active);
      announce(live, row.t + '. ' + data.grades[row.grade] + '. ' + row.why);
      // 키보드로 열면 알약 수십 개를 지나지 않고 바로 정보 상자로 간다
      if (jump) detail.focus({ preventScroll: true });
    }
  }

  function filterBoard() {
    if (drag) cancelDrag();
    if (active && !matches(rows.get(active), normal(search.value))) {
      active = '';
    }
    drawBoard();
    sides.forEach(side => {
      lanes[side].list.scrollTop = 0;
    });
  }

  groups.addEventListener('click', event => {
    const node = event.target.closest('button[data-group]');
    if (!node) return;
    group = node.dataset.group;
    filterBoard();
  });

  search.addEventListener('input', filterBoard);

  kinds.addEventListener('click', event => {
    const node = event.target.closest('button[data-kind]');
    const row = rows.get(active);
    if (!node || !row || !row.kinds.includes(node.dataset.kind)) return;
    const kind = { ...state.a.kind };
    if (kind[active] === node.dataset.kind) {
      delete kind[active];
    } else {
      kind[active] = node.dataset.kind;
    }
    start.set({ kind });
  });

  function updateMotion() {
    board.classList.toggle('wb-paused', paused || reduced.matches);
    pressed(pause, paused || reduced.matches);
    pause.disabled = reduced.matches;
    pause.textContent = reduced.matches
      ? '움직임 꺼짐'
      : paused ? '움직임 다시 켜기' : '움직임 멈추기';
    if (reduced.matches) finishFlight();
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    updateMotion();
  });

  function listenMedia(media, fn) {
    if (media.addEventListener) {
      media.addEventListener('change', fn);
    } else {
      media.addListener(fn);
    }
  }

  listenMedia(reduced, updateMotion);
  listenMedia(narrow, () => {
    cancelDrag();
    drawBoard();
  });

  function copyPill(pill, rect) {
    const copy = pill.cloneNode(true);
    copy.classList.remove('wb-source', 'wb-arriving');
    copy.classList.add('wb-copy');
    copy.setAttribute('aria-hidden', 'true');
    copy.querySelectorAll('button').forEach(node => {
      node.tabIndex = -1;
    });
    copy.style.width = rect.width + 'px';
    copy.style.height = rect.height + 'px';
    copy.style.transform = 'translate(' + rect.left + 'px,' + rect.top + 'px)';
    document.body.append(copy);
    return copy;
  }

  function finishFlight() {
    if (!flight) return;
    const current = flight;
    flight = null;
    current.animation.cancel();
    current.copy.remove();
    current.pill.classList.remove('wb-arriving');
  }

  function fly(pill, first) {
    finishFlight();
    if (reduced.matches || paused || !first || !first.width ||
        !pill.animate || pill.hidden) return;
    const last = pill.getBoundingClientRect();
    if (!last.width) return;
    const copy = copyPill(pill, last);
    pill.classList.add('wb-arriving');
    const animation = copy.animate([
      { transform: 'translate(' + first.left + 'px,' + first.top + 'px)' },
      { transform: 'translate(' + last.left + 'px,' + last.top + 'px)' }
    ], { duration: 220, easing: 'ease-out', fill: 'forwards' });
    flight = { animation, copy, pill };
    animation.onfinish = () => {
      if (flight && flight.animation === animation) finishFlight();
    };
  }

  function focusPill(key, side) {
    const item = pills.get(key);
    if (!item || item.pill.hidden) return;
    const list = lanes[side].list;
    const box = list.getBoundingClientRect();
    const rect = item.pill.getBoundingClientRect();
    if (rect.top < box.top + 10) {
      list.scrollTop -= box.top + 10 - rect.top;
    } else if (rect.bottom > box.bottom - 10) {
      list.scrollTop += rect.bottom - box.bottom + 10;
    }
    item.title.focus({ preventScroll: true });
    const target = item.pill.getBoundingClientRect();
    if (target.top < 0 || target.bottom > window.innerHeight) {
      item.pill.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function transfer(key, target, first, restoring) {
    const row = rows.get(key);
    if (!row) return;
    const from = sideOf(row);
    if (from === target) return;
    finishFlight();
    const origin = first || pills.get(key).pill.getBoundingClientRect();
    const changed = survey.move(state.a, row, target === 'on');
    const previous = lastMove;
    lastMove = restoring ? null : { key, from, to: target };
    if (start.set({ pick: changed.pick }) === false) {
      lastMove = previous;
      return;
    }
    state = start.get();
    rows = new Map(state.rows.map(item => [item.k, item]));
    if (pills.get(key).pill.parentElement !== lanes[target].cloud) {
      drawBoard();
    }
    undo.disabled = !lastMove;
    focusPill(key, target);
    fly(pills.get(key).pill, origin);
    const count = survey.chosen(state.a, state.rows).length;
    announce(live, row.t + objectParticle(row.t) + ' ' + names[target] +
      '로 옮겼어요. 추천 공사 ' + count + '개');
  }

  board.addEventListener('click', event => {
    const pill = event.target.closest('.wb-pill');
    if (!pill) return;
    const key = pill.dataset.key;
    if (event.detail && blockedClick === key) {
      blockedClick = null;
      event.preventDefault();
      return;
    }
    if (event.target.closest('.wb-move')) {
      transfer(key, other(sideOf(rows.get(key))));
    } else if (event.target.closest('.wb-title')) {
      openDetail(key, event.detail === 0);
    }
  });

  board.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || drag) return;
    const pill = event.target.closest('.wb-pill');
    if (!pill || !event.target.closest('button')) return;
    let target = '';
    if (event.key === 'ArrowLeft' || (narrow.matches && event.key === 'ArrowUp')) {
      target = 'on';
    }
    if (event.key === 'ArrowRight' || (narrow.matches && event.key === 'ArrowDown')) {
      target = 'off';
    }
    if (!target) return;
    event.preventDefault();
    if (!event.repeat) transfer(pill.dataset.key, target);
  });

  reset.addEventListener('click', () => {
    const previous = lastMove;
    lastMove = null;
    if (start.set({ pick: {} }) === false) {
      lastMove = previous;
      return;
    }
    undo.disabled = true;
    lanes.on.list.focus({ preventScroll: true });
    const current = start.get();
    const count = survey.chosen(current.a, current.rows).length;
    announce(live, '추천대로 되돌렸어요. 추천 공사 ' + count + '개');
  });

  undo.addEventListener('click', () => {
    if (!lastMove) return;
    const { key, from } = lastMove;
    const row = rows.get(key);
    if (!row) return;
    if (!matches(row, normal(search.value))) {
      group = '';
      search.value = '';
      filterBoard();
    }
    transfer(key, from, null, true);
  });

  function laneAt(x, y) {
    for (const side of sides) {
      const rect = lanes[side].box.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return side;
      }
    }
    return '';
  }

  function setTarget(side) {
    if (!drag) return;
    drag.target = side && side !== drag.from ? side : '';
    sides.forEach(key => {
      lanes[key].box.classList.toggle('wb-target', key === drag.target);
    });
  }

  function positionDrag() {
    if (!drag || !drag.copy) return;
    const x = drag.x - drag.offsetX;
    const y = drag.y - drag.offsetY;
    drag.copy.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    setTarget(laneAt(drag.x, drag.y));
  }

  function edgeSpeed(y, top, bottom) {
    if (y < top || y > bottom) return 0;
    if (y < top + 40) return -Math.ceil((top + 40 - y) / 4);
    if (y > bottom - 40) return Math.ceil((y - bottom + 40) / 4);
    return 0;
  }

  function autoScroll() {
    if (!drag || !drag.copy) return;
    const side = laneAt(drag.x, drag.y);
    if (side) {
      const list = lanes[side].list;
      const rect = list.getBoundingClientRect();
      const speed = edgeSpeed(drag.y, rect.top, rect.bottom);
      if (speed) list.scrollTop += speed;
    }
    const boardRect = board.getBoundingClientRect();
    const pageSpeed = edgeSpeed(drag.y, 0, window.innerHeight);
    if ((pageSpeed < 0 && boardRect.top < 0) ||
        (pageSpeed > 0 && boardRect.bottom > window.innerHeight)) {
      window.scrollBy(0, pageSpeed);
    }
    positionDrag();
    frame = requestAnimationFrame(autoScroll);
  }

  function beginDrag() {
    if (!drag || drag.copy) return;
    finishFlight();
    clearTimeout(drag.timer);
    const rect = drag.pill.getBoundingClientRect();
    drag.offsetX = drag.startX - rect.left;
    drag.offsetY = drag.startY - rect.top;
    drag.copy = copyPill(drag.pill, rect);
    drag.pill.classList.add('wb-source');
    blockedClick = drag.key;
    root.classList.add('wb-dragging');
    try {
      drag.handle.setPointerCapture(drag.id);
    } catch {
      // 길게 누르는 사이 손을 뗐으면 옮기기를 시작하지 않는다
      endDrag();
      return;
    }
    positionDrag();
    frame = requestAnimationFrame(autoScroll);
  }

  function endDrag() {
    if (!drag) return;
    const current = drag;
    drag = null;
    clearTimeout(current.timer);
    cancelAnimationFrame(frame);
    if (current.handle.hasPointerCapture &&
        current.handle.hasPointerCapture(current.id)) {
      current.handle.releasePointerCapture(current.id);
    }
    if (current.copy) current.copy.remove();
    current.pill.classList.remove('wb-source');
    root.classList.remove('wb-dragging');
    sides.forEach(side => {
      lanes[side].box.classList.remove('wb-target');
    });
  }

  function cancelDrag() {
    if (!drag) return;
    const current = drag;
    endDrag();
    if (current.copy) {
      current.handle.focus({ preventScroll: true });
      announce(live, '공사 옮기기를 취소했어요.');
    }
  }

  board.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    blockedClick = null;
    const handle = event.target.closest('.wb-title');
    if (!handle) return;
    const pill = handle.closest('.wb-pill');
    const key = pill.dataset.key;
    drag = {
      key,
      pill,
      handle,
      id: event.pointerId,
      from: sideOf(rows.get(key)),
      target: '',
      touch: event.pointerType === 'touch',
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      timer: 0,
      copy: null
    };
    if (drag.touch) drag.timer = setTimeout(beginDrag, 220);
  });

  document.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.copy) {
      const distance = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
      if (distance < 6) return;
      if (drag.touch) {
        blockedClick = drag.key;
        endDrag();
        return;
      }
      beginDrag();
    }
    if (event.cancelable) event.preventDefault();
    positionDrag();
  }, { passive: false });

  document.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.copy) {
      endDrag();
      return;
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    positionDrag();
    const { key, target, handle, copy } = drag;
    const first = copy.getBoundingClientRect();
    endDrag();
    if (target) {
      transfer(key, target, first);
    } else {
      handle.focus({ preventScroll: true });
      announce(live, '원래 자리에 두었어요.');
    }
  });

  function pointerCancelled(event) {
    if (drag && event.pointerId === drag.id) cancelDrag();
  }

  document.addEventListener('pointercancel', pointerCancelled);
  board.addEventListener('lostpointercapture', pointerCancelled);

  function closeDetail() {
    const item = pills.get(active);
    if (!item) return;
    openDetail(active);
    item.title.focus();
  }

  byId('wb-close').addEventListener('click', closeDetail);

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (drag) {
      event.preventDefault();
      cancelDrag();
    } else if (active && event.target.closest && event.target.closest('#wb-detail, #wb-board')) {
      event.preventDefault();
      closeDetail();
    }
  });

  function stopScroll(event) {
    if (drag && drag.copy && event.cancelable) event.preventDefault();
  }

  // 길게 누르기 전에는 손가락으로 목록을 그대로 스크롤한다.
  document.addEventListener('touchmove', stopScroll, { passive: false });
  document.addEventListener('wheel', stopScroll, { passive: false });
  board.addEventListener('contextmenu', event => {
    if (drag && drag.touch && event.target.closest('.wb-title')) {
      event.preventDefault();
    }
  });
  window.addEventListener('blur', cancelDrag);
  window.addEventListener('hashchange', cancelDrag);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelDrag();
  });

  function drawTags(container, items) {
    container.replaceChildren();
    items.forEach(item => {
      container.append(element('span', 'st-tag', item.t));
    });
  }

  function drawWay() {
    const result = survey.way(state.a, state.rows);
    const selected = state.a.way;
    const check = byId('wb-check');
    const checkList = byId('wb-check-list');
    check.hidden = !!result.way;
    checkList.replaceChildren();

    if (!result.way) {
      result.check.forEach(key => {
        const question = data.visit.find(item => item.key === key);
        // 답하지 않은 질문은 질문을, 모른다고 답한 질문은 확인할 방법을 보여 준다
        if (question) checkList.append(element('li', '',
          state.a.visit[key] === 'unsure' ? question.check : question.q));
      });
    }

    Object.keys(ways).forEach(key => {
      const recommended = result.way === key;
      const chosen = selected === key;
      const card = byId('wb-way-' + key);
      const choose = byId('wb-choose-' + key);
      const reasons = recommended ? result.why.slice(0, 3) : [];
      card.classList.toggle('wb-recommended', recommended);
      card.classList.toggle('wb-selected', chosen);
      byId('wb-badge-' + key).hidden = !recommended;
      byId('wb-why-' + key).hidden = !reasons.length;
      drawTags(byId('wb-tags-' + key), reasons);
      pressed(choose, chosen);
      choose.textContent = chosen ? '골랐어요' : '이 방식으로 할게요';
    });

    // 좁은 화면에서는 카드가 위아래로 놓여 추천을 먼저 글로 알린다
    const line = byId('wb-result');
    line.hidden = !result.way;
    line.replaceChildren(...(result.way
      ? [element('b', '', ways[result.way]), objectParticle(ways[result.way]) + ' 추천해요.']
      : []));

    byId('wb-different').hidden = !selected || !result.way || selected === result.way;
    byId('wb-care').hidden = !result.care.length;
    drawTags(byId('wb-care-tags'), result.care);
    const scope = byId('wb-scope');
    scope.hidden = selected !== 'self' || !result.heavy.length;
    scope.textContent = data.parts.scope;
    byId('wb-always').textContent = data.parts.always;
  }

  Object.keys(ways).forEach(key => {
    byId('wb-choose-' + key).addEventListener('click', () => {
      const value = start.get().a.way === key ? '' : key;
      if (start.set({ way: value }) === false) return;
      if (IW.way.get() !== value) IW.way.set(value);
      announce(byId('wb-way-live'), value
        ? ways[value] + objectParticle(ways[value]) + ' 골랐어요.'
        : '공사 방식 선택을 풀었어요.');
    });
  });

  byId('wb-visit').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    start.go('visit');
  });

  function draw() {
    const held = drag && drag.copy ? drag.key : '';
    if (drag) cancelDrag();
    finishFlight();
    state = start.get();
    rows = new Map(state.rows.map(row => [row.k, row]));
    if (active && (!rows.has(active) ||
        !matches(rows.get(active), normal(search.value)))) {
      active = '';
    }
    if (lastMove && (!rows.has(lastMove.key) ||
        sideOf(rows.get(lastMove.key)) !== lastMove.to)) {
      lastMove = null;
    }
    drawBoard();
    drawWay();
    // 옮기던 알약의 자리가 바뀌면 초점이 풀리므로 다시 준다
    if (held && pills.has(held)) pills.get(held).title.focus({ preventScroll: true });
  }

  setupGroups();
  updateMotion();
  document.addEventListener('iw-start', draw);
  draw();
})();
