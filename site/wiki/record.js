(() => {
  'use strict';

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const integer = v => Number.isSafeInteger(v) && v >= 0;
  const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !v.startsWith('0000') && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  const copy = v => JSON.parse(JSON.stringify(v));
  const planKey = 'iw-plan';
  const headings = ['구분', '항목', '우리 집 조건과 고른 내용', '물어볼 것'];
  const $ = id => document.getElementById('s-' + id);
  const write = (id, text) => { $(id).textContent = text; };

  function el(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function init() {
    if (!document.getElementById('record')) return;
    const {start, survey} = IW;
    const data = start.data;
    const {tasks, spare, sizes, options, labels, last, groups, money, fits, items, links} = data;
    const roomCounts = new Map();
    let pending = null;
    let undo = null;
    let briefText = '';
    let briefVersion = 0;
    let printing = null;

    IW.brief = IW.brief || [];

    const blank = '아직 정하지 않음';
    const tax = {capital: '양도세 경비 인정 가능', check: '인정 여부 확인 필요', repair: '단순 수선(경비 불인정)'};
    const wishes = {style: labels.style, change: '구조 변경', parts: '바꾸고 싶은 자재와 부속', builtin: '빌트인 가전'};
    const line = values => values.filter(Boolean).join(', ');
    const label = (key, value) => {
      if (options[key] && own(options[key], value)) return options[key][value];
      return value === 'unsure' ? '잘 모르겠어요' : '';
    };
    const states = {want: '변경', done: '이미 되어 있음', keep: '유지'};
    function structureText(a) {
      return Object.entries(states).map(([state, title]) => {
        const keys = Object.keys(survey.changes).filter(k => a.change[k] === state);
        return keys.length ? title + ': ' + line(keys.map(k => survey.changes[k])) : '';
      }).filter(Boolean).join(' / ');
    }

    function questions(a) {
      const extend = '확장 허가와 단열 공사는 어디까지 포함됩니까?';
      const wall = '벽과 기둥을 어디까지 남겨야 하나요?';
      const ask = {
        living: extend, room: extend, open: wall, door: wall,
        wall: '구조를 바꾸기 전에 확인할 곳은 어디입니까?',
        kitchen: '조리대와 수납장 높이를 어떻게 맞춥니까?',
        bath: '배관과 방수층을 다시 손봐야 하나요?'
      };
      return survey.wanted(a).map(k => survey.changes[k] + ' · ' + ask[k]).join(' ');
    }

    function describe(a, k) {
      if (k === 'change') return structureText(a);
      if (k !== 'style' || a.style.includes('unsure')) return line([].concat(a[k]).map(v => label(k, v)));
      const styles = [], materials = [];
      for (const key of a.style) {
        const style = data.styles[key];
        if (style) styles.push(style.name + ' (' + line(style.look) + ')');
        else materials.push(label(k, key));
      }
      if (materials.length) styles.push('색과 재질: ' + line(materials));
      return styles.join(' / ');
    }
    const budget = a => '예산 ' + (survey.won(a.budget) || blank) + ' · 예비비 ' + (survey.won(a.spare) || blank);
    const titleOf = (a, w) => w.kinds.length ? w.t + ' (' + (a.kind[w.k] || '종류 미정') + ')' : w.t;

    function builtDate(a) {
      const [month, day] = a.date.split('-');
      return [a.built && a.built + '년', month && Number(month) + '월', day && Number(day) + '일'].filter(Boolean).join(' ');
    }

    function pictures(a, guide) {
      $('scenes').replaceChildren();
      const ordered = a.style.filter(k => data.styles[k]).concat(a.style.filter(k => !data.styles[k]));
      for (const key of ordered.slice(0, 6)) {
        // 고를 때 본 그림을 그대로 옮긴다
        const picture = document.querySelector('#style input[value="' + key + '"]')?.parentNode.querySelector('svg');
        if (!picture) continue;
        const card = el('div');
        card.append(picture.cloneNode(true), label('style', key));
        $('scenes').append(card);
      }
      if (!$('scenes').childElementCount) {
        const link = el('a', '스타일 그림 고르기');
        link.href = '#style';
        $('scenes').append(link);
      }
      $('range').hidden = !guide;
      if (!guide) return;
      const scale = $('scale');
      const max = Math.max(10, guide.pct);
      scale.firstChild.style.marginLeft = scale.firstChild.style.width = 500 / max + '%';
      scale.lastChild.hidden = guide.pct === null;
      scale.lastChild.style.left = guide.pct / max * 100 + '%';
      write('first-ratio', guide.pct === null ? '예산 ' + blank : '우리 예산은 매매가의 ' + guide.pct + '%');
    }

    function consultation(a, rows) {
      const guide = survey.guide(a);
      pictures(a, guide);
      const body = $('first-rows');
      body.replaceChildren();
      function add(name, value, step) {
        const tr = body.insertRow();
        const th = el('th', name);
        th.scope = 'row';
        tr.append(th);
        const cell = tr.insertCell();
        cell.textContent = value;
        if (!value || value.includes(blank)) {
          const link = el('a', value ? '보완하기' : blank);
          link.href = '#' + step;
          link.setAttribute('aria-label', name + ' ' + link.textContent);
          if (value) cell.append(' ');
          cell.append(link);
        }
        return tr;
      }
      const home = line([describe(a, 'type'), describe(a, 'plan')]);
      const built = builtDate(a);
      add('집 형태·준공', home || built ? (home || blank) + ' · 준공 ' + (built || blank) : '', 'home');
      add('평수', a.area ? a.area + '평' : describe(a, 'size'), 'size');
      add('예산과 예비비', a.budget === null && a.spare === null ? '' : budget(a), 'money');
      const range = guide && survey.won(a.price) + ' · 5% ' + survey.won(guide.part) + ' ~ 10% ' +
        survey.won(guide.whole) + ' · 우리 예산 ' + (guide.pct === null ? blank : guide.pct + '%');
      add('매매가 기준', range || '', 'money').dataset.price = '';
      for (const [key, name] of Object.entries(wishes)) {
        add(name, describe(a, key), key === 'builtin' ? 'parts' : key);
      }
      const recommended = rows.filter(w => w.grade === 'must').concat(rows.filter(w => w.grade === 'good' && w.hit));
      const more = recommended.length - 8;
      add('추천 공사', line(recommended.slice(0, 8).map(w => w.t)) + (more > 0 ? ' 외 ' + more + '개' : ''), 'pick');
      add('먼저 확인할 것', line(survey.warn(a, rows).map(w => w.t)) || '현재 조건에서 별도 주의 없음', 'money');
    }

    // 계산한 비율과 구간 금액으로도 매매가를 알 수 있어 행 전체를 제외한다.
    function firstTable() {
      const table = el('table');
      table.append(el('caption', document.getElementById('h-first').textContent));
      const body = table.createTBody();
      for (const row of $('first-rows').rows) {
        if (row.hasAttribute('data-price') && !$('with-price').checked) continue;
        const tr = body.insertRow();
        tr.append(el('th', row.cells[0].textContent));
        tr.insertCell().textContent = row.cells[1].firstChild.textContent;
      }
      const foot = body.insertRow();
      foot.append(el('th', '참고'));
      foot.insertCell().textContent = $('caution').textContent +
        ($('with-price').checked && !$('range').hidden ? ' ' + $('rough').textContent : '');
      return table;
    }

    function confirmed(a, rows, selected) {
      const chosen = new Map(selected.map(w => [w.k, w]));
      function item(w) {
        const li = el('li');
        li.dataset.work = w.k;
        li.append(el('b', titleOf(a, w)));
        if (w.tax !== 'check') {
          const badge = el('span', tax[w.tax]);
          badge.className = 'st-tag';
          li.append(' ', badge);
        }
        const c = w.cost;
        if (c) {
          const source = el('a', c.src);
          source.href = c.url;
          source.target = '_blank';
          source.rel = 'noopener noreferrer';
          li.append(' ' + c.low.toLocaleString('ko-KR') + '~' + c.high.toLocaleString('ko-KR') +
            c.unit + ' · ' + c.base + ' · 기준일 ' + c.date + ' ', source);
        }
        const children = survey.bundle(rows, w.k).filter(k => chosen.has(k));
        if (children.length) {
          const ul = el('ul');
          ul.append(...children.map(k => item(chosen.get(k))));
          li.append(ul);
        }
        return li;
      }
      write('count', '고른 공사 ' + selected.length + '개');
      const list = $('list');
      list.replaceChildren();
      for (const [key, name] of Object.entries(groups)) {
        const top = selected.filter(w => w.group === key && !chosen.has(w.within));
        if (!top.length) continue;
        const ul = el('ul');
        ul.append(...top.map(item));
        list.append(el('h4', name), ul);
      }
      const result = survey.way(a, rows);
      const advice = result.way ? '추천 방식 ' + options.way[result.way] + ' · ' + line(result.why.map(r => r.t)) :
        '일정과 현장 여건을 알려 주시면 방식을 추천해 드려요.';
      write('method', '고른 방식 ' + (options.way[a.way] || blank) + ' · ' + advice);
      write('structure', '구조 변경 · ' + (structureText(a) || blank));
      write('questions', questions(a));
      write('total', budget(a));
      const box = $('deduct-groups');
      box.replaceChildren();
      for (const [key, name] of Object.entries(tax)) {
        const works = selected.filter(w => w.tax === key);
        const group = el('p');
        group.dataset.tax = key;
        group.append(el('b', name + ' ' + works.length + '개'));
        if (works.length) group.append(el('br'), line(works.map(w => w.t)));
        box.append(group);
      }
    }

    function paint() {
      const {a, rows} = start.get();
      const selected = rows.filter(w => survey.picked(a, w));
      consultation(a, rows);
      confirmed(a, rows, selected);
      const house = $('home');
      for (const pin of house.querySelectorAll('.pin')) {
        const room = pin.dataset.room;
        const n = selected.filter(w => w.rooms.includes(room)).length;
        pin.classList.toggle('must', n > 0);
        for (const cell of house.querySelectorAll('.cell')) {
          if (cell.dataset.room === room) cell.classList.toggle('must', n > 0);
        }
        pin.querySelector('i')?.remove();
        if (n) pin.append(el('i', n));
        pin.classList.remove('now');
        if (roomCounts.has(room) && roomCounts.get(room) !== n) {
          void pin.offsetWidth;
          pin.classList.add('now');
        }
        roomCounts.set(room, n);
      }
      const whole = selected.filter(w => !w.rooms.length).length;
      const note = selected.length ? '색으로 표시한 방에 고른 공사가 있습니다.' : '고른 공사가 없습니다.';
      write('home-note', note + (whole ? ` 집 전체 공사는 ${whole}개입니다.` : ''));
    }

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

    function closePlan() {
      pending = null;
      $('confirm').hidden = true;
      $('plan').setAttribute('aria-expanded', 'false');
      $('preview').replaceChildren();
    }

    function preparePlan() {
      closePlan();
      let raw, plan;
      try {
        raw = localStorage.getItem(planKey);
        plan = raw === null ? newPlan() : JSON.parse(raw);
        if (!validPlan(plan)) throw new Error();
      } catch {
        write('plan-status', '저장된 일정을 확인하지 못해 그대로 두었습니다. 공사 일정에서 기록을 확인해 주세요.');
        return;
      }
      const {a, rows} = start.get();
      const changes = [];
      const linked = new Map();
      const unmatched = [];
      const touched = [];
      for (const w of rows) {
        const selected = survey.picked(a, w);
        if (!w.plan.length) {
          if (selected) unmatched.push(w.t);
          continue;
        }
        for (const k of w.plan) linked.set(k, Boolean(linked.get(k)) || selected);
      }
      for (const task of tasks) {
        if (!linked.has(task.k)) continue;
        const on = linked.get(task.k);
        if (plan.on[task.k] !== on) changes.push(task.t + (on ? ' 넣기' : ' 빼기'));
        // 일정에서 손본 공정을 빼면 그 내용도 함께 쓰이지 않으므로 미리 알린다
        if (!on && plan.on[task.k] && (plan.done[task.k] || own(plan.from, task.k) || own(plan.days, task.k))) {
          touched.push(task.t);
        }
        plan.on[task.k] = on;
      }
      const swap = (name, before, after) => {
        if (raw === null) changes.push(name + ' ' + after);
        else if (before !== after) changes.push(`${name} ${before} → ${after}`);
      };
      if (a.start || a.move) {
        const before = labels[plan.base] + ' ' + plan.date;
        plan.base = a.start ? 'start' : 'move';
        plan.date = a.start || a.move;
        swap('기준 날짜', before, labels[plan.base] + ' ' + plan.date);
      }
      if (a.size) {
        const before = sizes[plan.size][0];
        plan.size = {'10': 0, '20': 0, '30': 1, '40': 2, '50': 3}[a.size];
        swap('집 크기', before, sizes[plan.size][0]);
      }
      if (survey.demolition(a) && !plan.expand) {
        plan.expand = true;
        changes.push('확장이나 벽 철거 넣기');
      }
      if (a.way) {
        const before = options.way[plan.mode === 'turnkey' ? 'turn' : 'self'];
        plan.mode = a.way === 'turn' ? 'turnkey' : 'direct';
        swap('공사 방식', before, options.way[a.way]);
      }
      const preview = $('preview');
      if (raw === null) preview.append(el('p', '저장된 일정이 없어 기본 일정으로 시작합니다.'));
      if (changes.length) {
        const ul = el('ul');
        ul.append(...changes.map(c => el('li', c)));
        preview.append(ul);
      } else preview.append(el('p', '바뀌는 공정이 없습니다.'));
      if (a.start && a.move) {
        preview.append(el('p', `착공일을 기준으로 계산합니다. 적은 입주일 ${a.move}은 일정에서 마치는 날과 비교해 주세요.`));
      }
      if (touched.length) {
        preview.append(el('p', '일정에서 날짜나 완료 표시를 손본 ' + touched.join(', ') + ' 공정도 빠집니다.'));
      }
      if (unmatched.length) {
        preview.append(el('p', '일정에서 따로 확인할 공사는 ' + unmatched.join(', ') + '입니다.'));
      }
      pending = {raw, plan};
      $('confirm').hidden = false;
      $('plan').setAttribute('aria-expanded', 'true');
      write('plan-status', '');
      $('cancel').focus();
    }

    $('plan').onclick = preparePlan;
    $('cancel').onclick = () => {
      closePlan();
      $('plan').focus();
    };
    $('apply').onclick = () => {
      if (!pending) return;
      let message;
      try {
        if (localStorage.getItem(planKey) !== pending.raw) {
          message = '다른 창에서 일정이 바뀌었습니다. 다시 눌러 확인해 주세요.';
        } else {
          localStorage.setItem(planKey, JSON.stringify(pending.plan));
          message = '일정에 반영했습니다. 공사 일정에서 날짜와 공정 순서를 확인해 주세요.';
        }
      } catch {
        message = '일정을 저장하지 못했습니다. 기존 일정은 그대로 두었습니다.';
      }
      closePlan();
      write('plan-status', message);
      $('plan').focus();
    };

    function clearCopy(prefix = '') {
      briefVersion++;
      write(prefix + 'copy-status', '');
      $(prefix + 'plain').hidden = true;
      $(prefix + 'plain').value = '';
    }

    function resetShare() {
      clearCopy('first-');
      $('with-price').checked = false;
      $('with-budget').checked = false;
      $('with-family').checked = false;
      $('brief').hidden = true;
      $('make').setAttribute('aria-expanded', 'false');
      $('text').replaceChildren();
      briefText = '';
      clearCopy();
      if (printing) printing();
    }

    function summary() {
      clearCopy();
      const {a, rows: works, on} = start.get();
      const rows = [];
      const names = (k, values = a[k]) => {
        const list = Array.isArray(values) ? values : [values];
        return line(list.filter(Boolean).map(v => options[k][v]));
      };
      const add = (group, title, value, question) => {
        if (value) rows.push([group, title, value, question]);
      };
      const personal = $('with-family').checked;
      const has = personal ? a.has : a.has.filter(k => !['baby', 'child', 'senior'].includes(k));
      add('가족', '함께 살 사람과 생활',
        line([a.people ? a.people + '명' : '', names('has', has), names('stay')]),
        '생활 동선과 안전을 위해 바꿀 곳이 있습니까?');

      if (personal) {
        const members = a.family.map((p, i) => {
          const info = [p.age ? options.age[p.age] : '', p.sex ? options.sex[p.sex] : '',
            p.h === null ? '' : p.h + 'cm', p.main ? '주방을 주로 사용' : ''].filter(Boolean);
          return info.length ? `식구 ${i + 1} ${info.join(' ')}` : '';
        });
        add('가족', '식구별 조건', line(members), '조리대와 수납장 높이를 어떻게 맞춥니까?');
      }

      const structure = ['apt', 'mixed'].includes(a.type) ? names('plan') : '';
      add('집', '주거 형태와 구조', line([names('type'), structure]),
        '구조를 바꾸기 전에 확인할 곳은 어디입니까?');
      const area = a.area === null ? names('size') :
        `${a.area}평 · 약 ${Math.round(a.area * 400 / 121)}㎡`;
      add('집', a.area === null ? '집 크기' : '공급면적', area,
        '견적을 낼 때 어느 면적을 기준으로 합니까?');

      add('집', '준공 연월', builtDate(a), '현장에서 먼저 점검할 곳은 어디입니까?');
      for (const [key, name] of Object.entries(wishes)) {
        if (key === 'change') continue;
        let question = '어떻게 반영할 수 있나요?';
        if (key === 'style') {
          question = a.style.includes('unsure') ? '어떤 스타일이 어울릴까요?' :
            '고른 내용에 맞는 마감재 견본을 볼 수 있을까요?';
        }
        add('희망 사항', name, describe(a, key), question);
      }
      const verdict = {ok: '가능', check: '현장·도면 확인 필요', drop: '대체·포기'};
      // 지금 고른 내용과 관계없어진 판정은 뺀다
      for (const {key} of survey.checks(a, on, works)) {
        if (own(a.fit, key)) add('가능 여부', fits[key], verdict[a.fit[key]], '어떤 조건을 다시 확인해야 하나요?');
      }
      for (const {key, check} of survey.specs(a, on, items, links, works)) {
        if (!own(a.spec, key)) continue;
        const item = a.spec[key];
        add('자재 확정', items[key].t, line([item.pick, item.memo, item.done && !check ? '확정' : '미확정']),
          '규격과 수량을 확인해 주시겠어요?');
      }
      add('집', '층과 위치', line([names('floor'), names('spot')]),
        '층과 위치에 따라 따로 확인할 곳은 어디입니까?');
      add('집', '구조 변경', structureText(a), questions(a));
      add('집', '사다리차', names('ladder'), '자재를 어떻게 들이고 폐기물을 어떻게 내보냅니까?');
      add('집', '불편하거나 낡은 곳', names('sick'), '현장에서 먼저 점검할 곳은 어디입니까?');
      add('집', '수리 여부', names('fixed'), '다시 쓰거나 보수할 수 있는 곳은 어디입니까?');

      const history = Object.keys(last).filter(k => own(a.last, k)).map(k => {
        const year = a.last[k];
        const detail = year === false ? '공사한 적 없음' : year === null ? '연도 모름' : year + '년';
        return last[k] + ' ' + detail;
      });
      add('집', '최근 공사', line(history), '다시 쓰거나 보수할 수 있는 곳은 어디입니까?');
      add('중요한 것', '우선순위',
        line(a.value.map((k, i) => `${i + 1}순위 ${options.value[k]}`)),
        '우선순위를 지키려면 무엇을 먼저 정해야 합니까?');
      add('일정', '희망 날짜',
        line([a.start ? '착공 ' + a.start : '', a.move ? '입주 ' + a.move : '']),
        '공사를 마치는 날과 입주할 수 있는 날은 언제입니까?');

      const included = new Map();
      for (const w of works) {
        if (!survey.picked(a, w)) continue;
        if (!included.has(w.group)) included.set(w.group, []);
        included.get(w.group).push(titleOf(a, w));
      }
      for (const [key, title] of Object.entries(groups)) {
        if (!included.has(key)) continue;
        add('공사 범위', title, line(included.get(key)), '견적에 포함되는 일과 추가 비용은 무엇입니까?');
      }
      add('공사 범위', '공사 방식', names('way'), '업체와 집주인이 각각 맡을 일은 무엇입니까?');

      if ($('with-budget').checked) {
        add('예산', '매매가', survey.won(a.price), '예산 안에서 우선할 공사는 무엇인가요?');
        if (a.budget !== null) {
          add('예산', '희망 예산', survey.won(a.budget),
            '자재비와 인건비, 추가 비용을 나누어 받을 수 있습니까?');
        }
        if (a.spare !== null) {
          add('예산', '별도 예비비', survey.won(a.spare), '추가 비용이 생기면 언제 알려 주십니까?');
        }
        const items = Object.keys(money).filter(k => own(a.money, k) && a.money[k] !== null)
          .map(k => money[k] + ' ' + survey.won(a.money[k]));
        add('예산', '항목별 예산', line(items), '항목별로 견적을 나누어 받을 수 있습니까?');
      }

      let missed = false;
      for (const provider of IW.brief) {
        try {
          const extra = provider();
          if (!Array.isArray(extra)) throw new Error();
          for (const row of extra) {
            if (!Array.isArray(row) || row.length !== 4 ||
                !row.every(v => typeof v === 'string' || Number.isFinite(v))) {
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
      briefText = [headings, ...rows]
        .map(row => row.map(v => v.replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
      if (missed) write('copy-status', '다른 도구의 일부 내용을 불러오지 못했습니다. 표를 확인해 주세요.');
    }

    $('make').onclick = () => {
      summary();
      $('brief').hidden = false;
      $('make').setAttribute('aria-expanded', 'true');
      $('text').focus();
    };
    for (const k of ['with-budget', 'with-family']) {
      $(k).onchange = () => {
        if (!$('brief').hidden) summary();
        else clearCopy();
      };
    }

    $('with-price').onchange = () => clearCopy('first-');
    $('first-copy').onclick = () => {
      const table = firstTable();
      const text = Array.from(table.rows, row => Array.from(row.cells, c => c.textContent).join('\t')).join('\n');
      copyTable(table, table.caption.textContent + '\n' + text, 'first-');
    };
    $('copy').onclick = () => {
      if (!$('brief').hidden) copyTable($('text').querySelector('table'), briefText);
    };

    async function copyTable(table, text, prefix = '') {
      clearCopy(prefix);
      const version = briefVersion;
      const html = table.outerHTML;
      try {
        const item = new ClipboardItem({
          'text/html': new Blob([html], {type: 'text/html'}),
          'text/plain': new Blob([text], {type: 'text/plain'})
        });
        await navigator.clipboard.write([item]);
        if (version === briefVersion) write(prefix + 'copy-status', '요약표를 복사했습니다.');
        return;
      } catch {}
      if (version !== briefVersion) return;
      try {
        await navigator.clipboard.writeText(text);
        if (version === briefVersion) write(prefix + 'copy-status', '표 모양 그대로 복사했습니다. 표 계산 프로그램에 바로 붙여 넣을 수 있습니다.');
        return;
      } catch {}
      if (version !== briefVersion) return;
      const plain = $(prefix + 'plain');
      plain.value = text;
      plain.hidden = false;
      plain.focus();
      plain.select();
      try {
        if (document.execCommand('copy')) {
          plain.hidden = true;
          plain.value = '';
          $(prefix + 'copy').focus({preventScroll: true});
          write(prefix + 'copy-status', '표 모양 그대로 복사했습니다. 표 계산 프로그램에 바로 붙여 넣을 수 있습니다.');
          return;
        }
      } catch {}
      write(prefix + 'copy-status', '자동으로 복사하지 못했습니다. 아래에 선택해 둔 글을 직접 복사해 주세요.');
    }

    $('first-print').onclick = () => printTable(firstTable(), 'first-');
    $('print').onclick = () => {
      if (!$('brief').hidden) printTable($('text').querySelector('table').cloneNode(true));
    };

    function printTable(table, prefix = '') {
      if (printing) printing();
      const paper = el('div');
      paper.id = 's-paper';
      const house = $('home');
      const parent = house.parentNode;
      if (!prefix) paper.append(house);
      paper.append(table);
      document.body.append(paper);
      document.body.classList.add('s-print');
      const clean = () => {
        if (!prefix) parent.prepend(house);
        document.body.classList.remove('s-print');
        paper.remove();
        window.removeEventListener('afterprint', clean);
        printing = null;
      };
      printing = clean;
      window.addEventListener('afterprint', clean);
      try { window.print(); }
      catch {
        clean();
        write(prefix + 'copy-status', '인쇄 창을 열지 못했습니다. 브라우저의 인쇄 설정을 확인해 주세요.');
      }
    }

    function replace(a, seen, message, remember = true) {
      const current = start.get();
      const previous = remember ? copy({a: current.a, seen: current.seen}) : null;
      if (start.replace(a, seen) === false) {
        write('record-status', '파일 형식이나 입력값을 확인해 주세요. 원래 기록은 그대로 두었습니다.');
        return;
      }
      undo = previous;
      $('undo').disabled = !undo;
      write('record-status', message);
    }

    $('export').onclick = () => {
      const {a, sum, on, seen} = start.get();
      const saved = {v: survey.VERSION, a, sum, on, seen};
      IW.save('iw-start.json', JSON.stringify(saved, null, 2), 'application/json');
    };
    $('import').onchange = async event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      let saved;
      try {
        const raw = JSON.parse(await file.text());
        saved = survey.upgrade(raw, null);
        if (!saved || !survey.valid(saved, data, new Date().getFullYear())) throw new Error();
      } catch {
        write('record-status', '파일 형식이나 입력값을 확인해 주세요. 원래 기록은 그대로 두었습니다.');
        return;
      }
      replace(saved.a, saved.seen, '기록을 불러왔습니다. 이전 기록으로 되돌릴 수 있습니다.');
    };
    $('reset').onclick = () => {
      const {a, seen} = start.get();
      const empty = survey.empty();
      // 두 번 눌러도 처음 비우기 전의 기록을 남긴다.
      if (!seen.length && Object.keys(empty).every(k =>
        JSON.stringify(a[k]) === JSON.stringify(empty[k]))) return;
      replace(empty, [], '조사 내용을 비웠습니다. 이전 기록으로 되돌릴 수 있습니다.');
    };
    $('undo').onclick = () => {
      if (!undo) return;
      replace(undo.a, undo.seen, '이전 기록으로 되돌렸습니다.', false);
      if (!undo) $('reset').focus({preventScroll: true});
    };

    document.addEventListener('iw-start', () => {
      closePlan();
      write('plan-status', '');
      write('record-status', '');
      resetShare();
      paint();
    });

    resetShare();
    paint();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
