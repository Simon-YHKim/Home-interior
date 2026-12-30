(() => {
  'use strict';

  const S = IW.survey;
  const find = id => document.getElementById('ft-' + id);
  const data = JSON.parse(find('data').textContent);
  const year = new Date().getFullYear();
  const all = find('all');
  const cards = new Map([...all.querySelectorAll('[data-fit]')].map(card => [card.dataset.fit, card]));
  const groups = new Map([...cards.values()].map(card => [card, card.parentNode]));
  const rows = [...find('report').querySelectorAll('[data-result]')];
  const labels = rows.map(row => row.querySelector('th').firstChild.textContent.trim());
  const more = find('more');
  let shown = [];
  let copyText = '';

  const read = () => S.load(data, year);

  function select({a, on}) {
    const selected = data.works.filter(w => on.includes(w.k)).map(w => ({...w, grade: 'must'}));
    const warnings = new Map(S.warn(a, selected, year).map(w => [w.k, w.t]));
    const guide = S.guide(a);
    const amounts = [];
    if (a.budget !== null) amounts.push('전체 예산 ' + S.won(a.budget));
    if (a.spare !== null) amounts.push('예비비 ' + S.won(a.spare));
    if (Object.keys(a.money).length) amounts.push('항목별 합계 ' + S.won(S.money(a).used));
    if (guide) {
      if (guide.pct !== null) amounts.push('예산은 매매가의 ' + guide.pct.toFixed(1) + '%');
      amounts.push('부분 수선 5% ' + S.won(guide.part), '올수리 10% ' + S.won(guide.whole));
    }
    const calc = cards.get('budget').querySelector('.ft-calc');
    calc.textContent = amounts.join(' · ') + (guide ? '\n흔히 말하는 어림값이에요. 근거가 확인된 기준은 아니에요.' : '');
    calc.hidden = !amounts.length;
    return S.checks(a, on, data.works, year).map(item => {
      const card = cards.get(item.key);
      const warning = card.dataset.warn.split(' ').map(k => warnings.get(k)).filter(Boolean).join(' · ');
      return {...item, card, warning, title: card.querySelector('h3').textContent};
    });
  }

  function report(fit) {
    const text = ['가능한지 판정표'];
    const questions = find('questions');
    questions.replaceChildren();
    const pending = shown.filter(item => (fit[item.key] || 'check') === 'check');
    find('jump').textContent = '판정표 보기 · 확인 필요 ' + pending.length + '건';
    find('edit').href = 'start.html#' + (pending[0] || shown[0]).step;
    for (const {card, key} of shown) {
      for (const button of card.querySelectorAll('[data-verdict]')) {
        button.setAttribute('aria-pressed', button.dataset.verdict === (fit[key] || 'check'));
      }
    }
    rows.forEach((row, i) => {
      const state = row.dataset.result;
      const matches = shown.filter(item => (fit[item.key] || 'check') === state);
      const titles = matches.map(item => item.title);
      row.querySelector('span').textContent = matches.length + '건';
      row.querySelector('td').textContent = titles.join('\n') || '없음';
      text.push(labels[i] + ' · ' + (titles.join(', ') || '없음'));
    });
    text.push('', '현장에서 물을 것');
    if (!pending.length) {
      questions.textContent = '남은 질문이 없어요.';
      text.push(questions.textContent);
    }
    for (const {card, title, warning} of pending) {
      const block = document.createElement('div');
      const heading = document.createElement('h4');
      heading.textContent = title;
      const list = card.querySelector('ul').cloneNode(true);
      block.append(heading);
      text.push('', title);
      // 예산과 매매가는 화면에만 둔다. 판정표는 업체에 건넬 수 있다.
      if (warning) {
        const p = document.createElement('p');
        p.textContent = warning;
        block.append(p);
        text.push(warning);
      }
      block.append(list);
      questions.append(block);
      for (const li of list.children) text.push('• ' + li.textContent);
    }
    copyText = text.join('\n');
    find('text').value = copyText;
    find('status').textContent = '';
  }

  function render() {
    const saved = read();
    find('hint').hidden = find('report').hidden = find('jump').hidden = !saved;
    find('main').replaceChildren();
    more.querySelector('div').replaceChildren();
    more.hidden = true;
    if (!saved) {
      find('main').before(all);
      cards.forEach(card => {
        groups.get(card).append(card);
        for (const el of card.querySelectorAll('.ft-reason,.ft-choices,.ft-warning,.ft-calc')) el.hidden = true;
      });
      return;
    }
    all.remove();
    shown = select(saved);
    shown.forEach(({card, reason, warning}, i) => {
      card.querySelector('.ft-reason span').textContent = reason;
      card.querySelector('.ft-reason').hidden = card.querySelector('.ft-choices').hidden = false;
      const notice = card.querySelector('.ft-warning');
      notice.textContent = warning;
      notice.hidden = !warning;
      (i < 6 ? find('main') : more.querySelector('div')).append(card);
    });
    more.hidden = shown.length <= 6;
    more.querySelector('summary').textContent = '더 볼 것 · ' + Math.max(0, shown.length - 6) + '장';
    report(saved.a.fit);
  }

  document.getElementById('tool').addEventListener('click', event => {
    const button = event.target.closest('[data-verdict]');
    if (!button) return;
    const card = button.closest('[data-fit]');
    const error = card.querySelector('.ft-error');
    const saved = read();
    if (!saved) {
      error.textContent = '상담 기록을 읽지 못해 저장하지 않았어요. 다시 열어 확인해 주세요.';
      return;
    }
    saved.a.fit[card.dataset.fit] = button.dataset.verdict;
    try {
      localStorage.setItem('iw-start', JSON.stringify(saved));
    } catch {
      error.textContent = '저장하지 못했어요. 브라우저의 저장 설정을 확인해 주세요.';
      return;
    }
    error.textContent = '';
    report(saved.a.fit);
    document.dispatchEvent(new Event('iw-start'));
  });
  find('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      find('text').hidden = true;
      find('status').textContent = '판정표와 질문을 복사했어요.';
    } catch {
      find('text').hidden = false;
      find('status').textContent = '아래 글을 선택해 복사해 주세요.';
    }
  });
  find('print').addEventListener('click', () => window.print());
  window.addEventListener('storage', event => {
    if (event.key === 'iw-start' || event.key === null) render();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) render();
  });
  render();
})();
