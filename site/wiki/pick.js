(function () {
  'use strict';

  const KEY = 'iw-picks';
  const LIMIT = 3;

  function valid(data) {
    return !!data && data.v === 1 && !!data.pick &&
      typeof data.pick === 'object' && !Array.isArray(data.pick) &&
      Object.entries(data.pick).every(([key, names]) =>
        key.trim() && Array.isArray(names) && names.length > 0 &&
        names.length <= LIMIT && new Set(names).size === names.length &&
        names.every(name => typeof name === 'string' && name.trim()));
  }

  function toggle(selected, index) {
    if (selected.includes(index)) return selected.filter(i => i !== index);
    return selected.length < LIMIT ? [...selected, index] : selected;
  }

  function change(data, key, names) {
    const pick = { ...data.pick };
    if (names.length) pick[key] = [...names];
    else delete pick[key];
    return { v: 1, pick };
  }

  function tsv(rows) {
    return rows.map(row => row.map(value =>
      String(value).replace(/\s+/g, ' ').trim()
    ).join('\t')).join('\r\n');
  }

  const api = { valid, toggle, change, tsv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;
  IW.pick = api;

  function start() {
    const groups = [...document.querySelectorAll('.pick-group')];
    if (!groups.length) return;

    const notice = document.createElement('p');
    notice.className = 'pick-notice';
    notice.setAttribute('role', 'status');
    groups[0].before(notice);

    const storage = IW.keep && typeof IW.keep.get === 'function' &&
      typeof IW.keep.set === 'function' ? IW.keep : {
        get: key => localStorage.getItem(key),
        set: (key, value) => localStorage.setItem(key, value)
      };

    function read() {
      let raw;
      try {
        raw = storage.get(KEY);
      } catch {
        notice.textContent = '저장한 선택을 읽을 수 없습니다. 비교는 계속할 수 있습니다.';
        return null;
      }
      try {
        const data = raw == null ? { v: 1, pick: {} } :
          typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (valid(data)) {
          notice.textContent = '';
          return data;
        }
      } catch {}
      notice.textContent = '저장한 선택의 형식이 맞지 않습니다. 기존 기록은 그대로 두었습니다.';
      return null;
    }

    function paint(data) {
      for (const group of groups) {
        const names = data?.pick[group.dataset.pick] || [];
        for (const button of group.querySelectorAll('.pick-grid button')) {
          button.querySelector('small').hidden = !names.includes(button.dataset.name);
        }
      }
    }

    function write(data, status) {
      try {
        if (!valid(data) || storage.set(KEY, JSON.stringify(data)) === false) throw Error();
        const saved = read();
        if (!saved || JSON.stringify(saved.pick) !== JSON.stringify(data.pick)) throw Error();
        paint(saved);
        return true;
      } catch {
        status.textContent = '선택을 저장하지 못했습니다. 브라우저의 저장 설정을 확인해 주세요.';
        return false;
      }
    }

    function setup(group) {
      const key = group.dataset.pick;
      const buttons = [...group.querySelectorAll('.pick-grid button')];
      const names = buttons.map(button => button.dataset.name);
      const source = group.querySelector('.pick-all table');
      const extra = [...group.querySelectorAll('.pick-extra')];
      const dialog = document.createElement('dialog');
      if (typeof dialog.showModal !== 'function' || !buttons.length) return;

      dialog.className = 'pick-dialog';
      dialog.setAttribute('aria-labelledby', group.id + '-title');
      dialog.innerHTML = `
        <div class="pick-head"><h3></h3><form method="dialog"><button>닫기</button></form></div>
        <p>함께 견줄 종류를 더 고르세요. 세 가지까지 고를 수 있습니다.</p>
        <div class="pick-switch" role="group" aria-label="견줄 종류"></div>
        <p class="pick-notice" role="status"></p>
        <div class="pick-result"></div>
        <div class="pick-info"></div>
        <div class="pick-actions">
          <button type="button" class="major" data-act="save">이걸로 정하기</button>
          <button type="button" data-act="undo" disabled>되돌리기</button>
          <button type="button" data-act="copy">이 표 복사</button>
          <button type="button" data-act="download">표 내려받기</button>
        </div>
        <p class="pick-notice" role="status" data-message></p>
        <textarea hidden readonly aria-label="복사할 비교표"></textarea>`;
      const find = selector => dialog.querySelector(selector);
      const title = find('h3');
      title.id = group.id + '-title';
      title.textContent = group.querySelector('h2').textContent;
      const result = find('.pick-result');
      const status = find('[data-message]');
      const hint = find('.pick-notice');
      const manual = find('textarea');
      const undo = find('[data-act="undo"]');
      const info = group.querySelector('.pick-info');
      find('.pick-info').replaceWith(info.cloneNode(true));
      group.append(dialog);
      dialog.querySelectorAll('.photos[data-photo]').forEach(root => window.IW?.photo?.mount(root));
      let selected = [];
      let previous = null;

      function makeTable(indices) {
        const table = source.cloneNode(false);
        table.style.setProperty('--pick-width', 7 + 12 * indices.length + 'em');
        for (const section of source.children) {
          const part = section.cloneNode(false);
          for (const row of section.rows) {
            const copy = row.cloneNode(false);
            copy.append(row.cells[0].cloneNode(true));
            for (const i of indices) {
              const cell = row.cells[i + 1].cloneNode(true);
              if (section.tagName === 'THEAD') {
                const pic = buttons[i].querySelector('.pick-pic');
                if (pic) cell.prepend(pic.cloneNode(true));
              }
              copy.append(cell);
            }
            part.append(copy);
          }
          table.append(part);
        }
        return table;
      }

      function addResult(target, indices) {
        const scroll = document.createElement('div');
        scroll.className = 'pick-scroll';
        scroll.tabIndex = 0;
        scroll.setAttribute('role', 'region');
        scroll.setAttribute('aria-label', title.textContent + ' 비교표');
        scroll.append(makeTable(indices));
        target.append(scroll);
        for (const i of indices) {
          if (extra[i]) target.append(extra[i].cloneNode(true));
        }
      }

      function render() {
        result.replaceChildren();
        if (selected.length) addResult(result, selected);
        switches.forEach((button, i) => {
          const on = selected.includes(i);
          button.setAttribute('aria-pressed', String(on));
          button.setAttribute('aria-disabled', String(!on && selected.length === LIMIT));
        });
        for (const button of dialog.querySelectorAll('[data-act]:not([data-act="undo"])')) {
          button.disabled = !selected.length;
        }
        hint.textContent = !selected.length ? '견줄 종류를 하나 이상 골라 주세요.' :
          selected.length === LIMIT ? '세 가지를 골랐습니다. 다른 종류를 고르려면 하나를 먼저 빼세요.' : '';
        status.textContent = '';
        manual.hidden = true;
      }

      const switches = names.map((name, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = name;
        button.addEventListener('click', () => {
          const next = toggle(selected, i);
          if (next === selected) {
            hint.textContent = name + '을(를) 추가하려면 고른 세 가지 중 하나를 먼저 빼세요.';
            return;
          }
          selected = next;
          render();
        });
        find('.pick-switch').append(button);
        return button;
      });

      buttons.forEach((button, i) => {
        button.disabled = false;
        button.addEventListener('click', () => {
          selected = [i];
          render();
          dialog.showModal();
          dialog.scrollTop = 0;
          switches[i].focus({ preventScroll: true });
        });
      });

      find('[data-act="save"]').addEventListener('click', () => {
        const data = read();
        if (!data) {
          status.textContent = notice.textContent;
          return;
        }
        const before = data.pick[key] || [];
        const after = selected.map(i => names[i]);
        if (JSON.stringify(before) === JSON.stringify(after)) {
          status.textContent = '이미 정한 종류입니다.';
          return;
        }
        if (!write(change(data, key, after), status)) return;
        previous = { before, after };
        undo.disabled = false;
        status.textContent = '정한 종류를 저장했습니다.';
      });

      undo.addEventListener('click', () => {
        const data = read();
        if (!data || !previous) {
          status.textContent = notice.textContent;
          return;
        }
        if (JSON.stringify(data.pick[key]) !== JSON.stringify(previous.after)) {
          status.textContent = '저장한 선택이 바뀌어 되돌리지 않았습니다.';
          return;
        }
        if (!write(change(data, key, previous.before), status)) return;
        selected = previous.before.map(name => names.indexOf(name)).filter(i => i >= 0);
        previous = null;
        undo.disabled = true;
        render();
        status.textContent = '정하기 전의 기록으로 되돌렸습니다.';
      });

      function tableText() {
        const rows = [...result.querySelector('table').rows].map(row =>
          [...row.cells].map(cell => {
            const copy = cell.cloneNode(true);
            copy.querySelectorAll('.pick-pic, [aria-hidden]').forEach(node => node.remove());
            copy.querySelectorAll('li + li').forEach(node => node.prepend(' / '));
            return copy.innerText || copy.textContent;
          }));
        return tsv(rows);
      }

      find('[data-act="copy"]').addEventListener('click', async () => {
        const text = tableText();
        try {
          await navigator.clipboard.writeText(text);
          manual.hidden = true;
          status.textContent = '표를 복사했습니다. 스프레드시트에 붙여 넣을 수 있습니다.';
        } catch {
          manual.value = text;
          manual.hidden = false;
          manual.focus();
          manual.select();
          status.textContent = '자동 복사가 되지 않습니다. 선택한 글을 복사해 주세요.';
        }
      });

      find('[data-act="download"]').addEventListener('click', () => {
        try {
          IW.save(key + '.tsv', '\uFEFF' + tableText(), 'text/tab-separated-values;charset=utf-8');
        } catch {
          status.textContent = '파일을 내려받지 못했습니다. 이 표 복사를 이용해 주세요.';
        }
      });

      window.addEventListener('beforeprint', () => {
        group.querySelector('.pick-print')?.remove();
        const paper = document.createElement('div');
        paper.className = 'pick-print';
        const indices = dialog.open && selected.length ? selected : buttons.map((_, i) => i);
        for (let i = 0; i < indices.length; i += LIMIT) {
          addResult(paper, indices.slice(i, i + LIMIT));
        }
        info.before(paper);
      });
      window.addEventListener('afterprint', () => group.querySelector('.pick-print')?.remove());
    }

    groups.forEach(setup);
    paint(read());
    window.addEventListener('storage', event => {
      if (event.key === KEY || event.key === null) paint(read());
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
