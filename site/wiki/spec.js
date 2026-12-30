(() => {
  'use strict';

  const $ = id => document.getElementById('sp-' + id);
  const data = JSON.parse($('data').textContent);
  const items = [...document.querySelectorAll('.sp-item')];
  const columns = [...$('sheet').querySelectorAll('th')].map(th => th.textContent);
  const body = $('sheet').querySelector('tbody');
  const progress = document.querySelector('.sp-progress');
  const bar = progress.querySelector('progress');
  const limits = {pick: 80, memo: 200};
  const active = new Map();

  const read = () => IW.survey.load(data);

  function save(row, field) {
    // 다른 창에서 바꾼 답이나 같은 품목의 다른 칸도 남긴다.
    const saved = read();
    if (!saved) return false;
    const spec = saved.a.spec;
    const value = field === 'done' ? row.done.checked : row[field].value;
    spec[row.key] = {...(spec[row.key] || {pick: row.suggestion, memo: '', done: false}), [field]: value};
    try {
      localStorage.setItem('iw-start', JSON.stringify(saved));
    } catch {
      return false;
    }
    document.dispatchEvent(new CustomEvent('iw-start', {detail: {source: 'spec'}}));
    return true;
  }

  function update(row) {
    const done = row.done.checked;
    const state = row.check ? '현장 확인 필요' : done ? '정함' : row.drop ? '다른 방법·포기' : '미정';
    row.item.querySelector('.sp-state').textContent = row.check ? '현장 확인이 끝나면 정하세요'
      : done ? '✓ 정함' : row.drop ? '앞 단계에서 다른 방법이나 포기로 정했어요' : row.suggestion && row.pick.value === row.suggestion ? '진행할 공사에서 고른 종류' : '';
    const cells = [row.title, row.pick.value.trim(), row.where, row.memo.value.trim(), state];
    cells.forEach((text, i) => {
      row.tr.cells[i].textContent = text || '미정';
    });
    row.tr.classList.toggle('sp-confirmed', done);
    // 포기한 품목은 셈에서 뺀다. 다른 제품으로 정했거나 확인이 남았으면 센다.
    const counted = [...active.values()].filter(r => !r.drop || r.check || r.done.checked);
    bar.max = counted.length || 1;
    bar.value = counted.filter(r => r.done.checked).length;
    $('count').textContent = counted.length + '개 중 ' + bar.value + '개 정함';
    $('manual').hidden = true;
    $('message').textContent = '';
  }

  function render() {
    const saved = read();
    active.clear();
    body.replaceChildren();
    const samples = document.querySelector('.sp-samples');
    samples.replaceChildren();
    $('start').hidden = !!saved;
    $('select').hidden = !saved;
    document.querySelector('.sp-next').hidden = !saved;
    $('layout').hidden = !saved;
    progress.hidden = $('sheet').hidden = true;
    if (!saved) return;
    const {a, on} = saved;
    const styles = document.querySelector('.sp-styles');
    for (const fig of styles.querySelectorAll('figure')) {
      const key = fig.dataset.style;
      fig.hidden = !a.style.includes(key);
      fig.style.order = a.style.indexOf(key);
      if (!fig.hidden && data.looks[key] && !fig.querySelector('small')) {
        const look = document.createElement('small');
        look.textContent = data.looks[key].join(', ');
        fig.querySelector('figcaption').append(look);
      }
    }
    const list = new Map(IW.survey.specs(a, on, data.items, data.fit, data.works).map(s => [s.key, s]));
    for (const item of items) {
      const key = item.dataset.item;
      item.hidden = !list.has(key);
      if (item.hidden) continue;
      const {works, drop, check} = list.get(key);
      item.open = !drop;
      item.querySelector('.sp-edit').hidden = false;
      const link = item.querySelector('[data-cat]');
      if (link.dataset.cat) link.hash = link.dataset.cat;
      const title = item.querySelector('strong').textContent;
      const sample = document.createElement('figure');
      const label = document.createElement('figcaption');
      label.textContent = title;
      sample.append(item.querySelector('svg').cloneNode(true), label);
      samples.append(sample);

      const suggestion = works.map(k => a.kind[k]).filter(Boolean).join(' · ');
      const stored = a.spec[key] || {pick: suggestion, memo: '', done: false};
      const where = data.items[key].where || works.map(k => data.places[k]).filter(Boolean).join(' · ');
      const tr = body.insertRow();
      tr.dataset.key = key;
      for (const name of columns) tr.insertCell().dataset.label = name;
      const row = {item, title, key, suggestion, check, drop, where, tr};
      for (const input of item.querySelectorAll('[name]')) row[input.name] = input;
      // 다른 창에서 저장해도 지금 쓰고 있는 칸은 덮지 않는다.
      if (row.pick !== document.activeElement) row.pick.value = stored.pick;
      if (row.memo !== document.activeElement) row.memo.value = stored.memo;
      row.done.disabled = check;
      row.done.checked = !check && stored.done;
      active.set(key, row);
    }
    $('layout').hidden = !items.some(item => !item.hidden);
    progress.hidden = !active.size;
    $('sheet').hidden = !active.size;
    for (const row of active.values()) update(row);
    const waiting = [...active.values()].filter(row => row.check).length;
    $('wait').hidden = !waiting;
    $('wait').querySelector('b').textContent = waiting + '개';
  }

  function edit(event) {
    const input = event.target;
    if (event.isComposing || !input.name) return;
    const row = active.get(input.closest('.sp-item').dataset.item);
    const limit = limits[input.name];
    const over = limit && input.value.length > limit;
    if (over) input.value = input.value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '');
    $('limit-' + row.key).textContent = over ? limit + '자를 넘어 앞부분만 남겼어요.' : '';
    update(row);
    $('save').textContent = save(row, input.name) ? '' : '저장하지 못했어요. 새로고침하기 전에 확정표를 복사해 주세요.';
  }

  // 화면의 같은 다섯 칸을 내보낸다. 표 계산 프로그램에서 수식으로 열리지 않게 한다.
  function exportText(csv) {
    const rows = [...body.rows].map(tr => [...tr.cells].map(td => td.textContent));
    return [columns, ...rows].map(cells => cells.map(value => {
      const text = /^\s*[=+\-@]/.test(value) ? "'" + value : value;
      return csv ? '"' + text.replace(/"/g, '""') + '"' : text.replace(/[\t\r\n]+/g, ' ');
    }).join(csv ? ',' : '\t')).join('\r\n');
  }

  $('csv').onclick = () => IW.save('자재·스펙 확정표.csv', exportText(true), 'text/csv;charset=utf-8');
  $('print').onclick = () => window.print();
  $('copy').onclick = async () => {
    const text = exportText(false);
    try {
      await navigator.clipboard.writeText(text);
      $('message').textContent = '확정표를 복사했어요.';
    } catch {
      const manual = $('manual');
      manual.hidden = false;
      manual.value = text;
      manual.focus({preventScroll: true});
      manual.select();
      $('message').textContent = '선택한 글을 직접 복사해 주세요.';
    }
  };
  $('layout').addEventListener('input', edit);
  $('layout').addEventListener('compositionend', edit);
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'iw-start') render();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) render();
  });
  document.addEventListener('iw-start', event => {
    if (event.detail?.source !== 'spec') render();
  });
  render();
})();
