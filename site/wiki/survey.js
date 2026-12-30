(() => {
  'use strict';

  const VERSION = 5;
  const STAGES = [
    {k: 'first', t: '1차 상담', steps: ['home', 'size', 'money', 'style', 'change', 'parts'], end: 'first'},
    {k: 'second', t: '조건 다듬기',
      steps: ['family', 'who', 'sick', 'fixed', 'place', 'value', 'visit', 'pick', 'way'], end: 'record'}
  ];
  const STEPS = STAGES.flatMap(stage => stage.steps);
  const CORE = ['when', 'site', 'lead', 'fix'];
  const grades = ['must', 'good', 'skip'];
  const answers = ['self', 'turn', 'unsure'];
  const singles = ['stay', 'size', 'budget', 'way', 'floor', 'type', 'ladder', 'builtin'];
  const multiples = ['has', 'spot', 'value', 'sick', 'style', 'parts'];
  const oldFields = [
    'way', 'stay', 'size', 'expand', 'has', 'spot',
    'value', 'people', 'built', 'budget', 'last'
  ];
  const secondFields = [...oldFields, 'family', 'pick', 'start', 'move'];
  const choices = {
    type: ['apt', 'mixed', 'villa', 'officetel', 'house'],
    plan: ['flat', 'tower', 'mix', 'unsure'],
    size: ['10', '20', '30', '40', '50'],
    floor: ['low', 'mid', 'high'],
    spot: ['top', 'piloti', 'end'],
    ladder: ['yes', 'no', 'check'],
    sick: ['mold', 'dew', 'leak', 'rust', 'crack', 'draft', 'power', 'noise', 'none'],
    fixed: ['all', 'part', 'none', 'unsure'],
    value: ['store', 'move', 'warm', 'quiet', 'clean', 'look', 'cost'],
    style: ['minimal', 'natural', 'french', 'steel', 'midcentury', 'vintage', 'industrial', 'hanok', 'bright', 'wood', 'stone', 'cream', 'dark', 'color', 'unsure'],
    parts: ['tap', 'handle', 'switch', 'light', 'middoor', 'lock', 'mirror',
      'floor', 'tile', 'counter', 'paper', 'film', 'unsure'],
    builtin: ['yes', 'no', 'unsure'],
    way: ['turn', 'self']
  };
  const reasons = {
    turn: [
      '이사일이 빠듯함',
      '현장 방문 어려움',
      '날짜를 맞출 사람 필요',
      '하자 보수를 챙기기 어려움'
    ],
    self: [
      '이사일까지 여유 있음',
      '현장에 갈 수 있음',
      '작업 날짜 직접 조율',
      '하자 보수 직접 연락'
    ]
  };

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const integer = v => Number.isSafeInteger(v) && v >= 0;
  const known = v => v !== null && v !== undefined && v !== '';
  const list = v => Array.isArray(v) ? v : [v];
  const exact = (o, keys) => object(o) && Object.keys(o).length === keys.length &&
    keys.every(k => own(o, k));
  const unique = (values, accept) => Array.isArray(values) &&
    new Set(values).size === values.length && Array.from(values).every(accept);
  const validSum = sum => exact(sum, grades) && grades.every(k => integer(sum[k]));
  const date = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !v.startsWith('0000') && Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;

  function baseAnswers() {
    return {
      mbti: '',
      people: null,
      family: [],
      has: [],
      stay: '',
      type: '',
      plan: '',
      area: null,
      size: '',
      built: null,
      date: '',
      floor: '',
      spot: [],
      ladder: '',
      sick: [],
      fixed: '',
      last: {},
      budget: null,
      spare: null,
      money: {},
      value: [],
      visit: {},
      start: '',
      move: '',
      way: '',
      pick: {},
      kind: {}
    };
  }

  function empty() {
    return {
      ...baseAnswers(),
      price: null,
      style: [],
      change: {},
      parts: [],
      builtin: '',
      fit: {},
      spec: {}
    };
  }

  const thirdFields = [...Object.keys(baseAnswers()), 'expand'];
  const fields = Object.keys(empty());

  function bucket(area) {
    if (!integer(area) || area < 1 || area > 300) return '';
    return String(Math.max(10, Math.min(50, Math.floor(area / 10) * 10)));
  }

  function answered(a, step) {
    switch (step) {
      case 'who':
        return a.mbti !== '';
      case 'family':
        return a.people !== null || a.family.length > 0 || a.has.length > 0 || a.stay !== '';
      case 'home':
        return a.type !== '' || a.plan !== '' || a.built !== null || a.date !== '';
      case 'size':
        return a.area !== null || a.size !== '';
      case 'place':
        return a.floor !== '' || a.spot.length > 0 || a.ladder !== '';
      case 'sick':
        return a.sick.length > 0;
      case 'fixed':
        return a.fixed !== '' || Object.keys(a.last).length > 0;
      case 'money':
        return a.budget !== null || a.spare !== null || a.price !== null || Object.keys(a.money).length > 0;
      case 'change':
        return Object.keys(a.change).length > 0;
      case 'style':
        return a[step].length > 0;
      case 'parts':
        return a.parts.length > 0 || a.builtin !== '';
      case 'value':
        return a.value.length > 0;
      case 'visit':
        return Object.keys(a.visit).length > 0 || a.start !== '' || a.move !== '';
      case 'pick':
        return Object.keys(a.pick).length > 0 || Object.keys(a.kind).length > 0;
      case 'way':
        return a.way !== '';
      default:
        return false;
    }
  }

  const changes = {
    living: '거실 발코니 확장', room: '방·주방 발코니 확장', open: '벽 트기', wall: '가벽 세우기',
    kitchen: '주방 배치 바꾸기', bath: '욕실 배치 바꾸기', door: '문 옮기기'
  };
  const balconies = ['living', 'room'];
  const historyNeeded = a => [...balconies, 'open'].some(k => a.change[k] === 'done');
  const demolition = a => [...balconies, 'open', 'door'].some(k => a.change[k] === 'want');
  const wanted = a => Object.keys(changes).filter(k => a.change[k] === 'want');
  const validChange = c => object(c) && Object.entries(c).every(([k, v]) =>
    own(changes, k) && ['done', 'want', 'keep'].includes(v));

  function keepRest(change) {
    const result = {...change};
    for (const key of Object.keys(changes)) result[key] ??= 'keep';
    return result;
  }

  function migrateChange(a, old) {
    const {expand} = a;
    if (!['', 'yes', 'no', 'plan'].includes(expand) ||
        !unique(old, k => ['extend', 'wall', 'open', 'kitchen', 'none', 'think'].includes(k)) ||
        (old.length > 1 && old.some(k => k === 'none' || k === 'think'))) return false;
    delete a.expand;
    const c = {};
    if (expand === 'yes') c.living = 'done';
    if (expand === 'no') c.living = c.room = 'keep';
    if (expand === 'plan') c.living = 'want';
    for (const k of old) {
      if (k === 'extend') c[c.living === 'done' ? 'room' : 'living'] = 'want';
      else if (k !== 'think' && k !== 'none') c[k] = 'want';
    }
    a.change = old.includes('none') ? keepRest(c) : c;
    return true;
  }

  function upgrade(saved, ask) {
    if (!object(saved) || !validSum(saved.sum)) return null;
    if ([3, 4, VERSION].includes(saved.v)) {
      const keys = saved.v === 3 ? thirdFields : saved.v === 4 ? [...fields, 'expand'] : fields;
      if (!exact(saved, ['v', 'a', 'sum', 'on', 'seen']) || !exact(saved.a, keys) ||
          !Array.isArray(saved.on) || !Array.isArray(saved.seen)) return null;
      const next = structuredClone(saved);
      if (next.v === VERSION) return validChange(next.a.change) ? next : null;
      if (!migrateChange(next.a, next.v === 4 ? next.a.change : [])) return null;
      if (next.v === 3) {
        next.a = {...empty(), ...next.a};
        next.seen = next.seen.filter(step => STEPS.includes(step));
        if (answered(next.a, 'size') && !next.seen.includes('size')) next.seen.push('size');
      }
      next.v = VERSION;
      return next;
    }
    if (saved.v !== 1 && saved.v !== 2) return null;
    const keys = saved.v === 1 ? oldFields : secondFields;
    if (!exact(saved, ['v', 'a', 'sum']) || !exact(saved.a, keys)) return null;

    const old = saved.a;
    if (!Array.isArray(old.has) || !Array.isArray(old.spot) ||
        !Array.isArray(old.value) || !object(old.last)) return null;
    if (saved.v === 2 && (!Array.isArray(old.family) || !object(old.pick))) return null;

    const a = {...empty(), ...structuredClone(old)};
    if (!migrateChange(a, [])) return null;
    if (a.spot.includes('low')) {
      a.floor = 'low';
      a.spot = a.spot.filter(v => v !== 'low');
    }

    const history = Object.values(a.last);
    if (history.some(v => v === null || Number.isSafeInteger(v))) {
      a.fixed = 'part';
    } else if (history.length && history.every(v => v === false)) {
      a.fixed = 'none';
    }

    if (object(ask) && ask.v === 1 && object(ask.a)) {
      for (const k of CORE) {
        if (own(ask.a, k) && answers.includes(ask.a[k])) a.visit[k] = ask.a[k];
      }
    }

    return {
      v: VERSION,
      a,
      sum: {...saved.sum},
      on: [],
      seen: STEPS.filter(step => answered(a, step))
    };
  }

  function valid(saved, data, year) {
    if (!exact(saved, ['v', 'a', 'sum', 'on', 'seen']) ||
        saved.v !== VERSION || !validSum(saved.sum) || !exact(saved.a, fields)) return false;

    const a = saved.a;
    const works = new Map(data.works.map(w => [w.k, w]));
    const validYear = n => integer(n) && n > 0 && n <= year;
    const option = (k, v) => typeof v === 'string' && (v === '' ||
      (own(choices, k) ? choices[k].includes(v) : own(data.options[k], v)));
    const group = k => unique(a[k], v => v !== '' && option(k, v));

    if (!unique(saved.on, k => typeof k === 'string' && works.has(k)) ||
        !unique(saved.seen, k => STEPS.includes(k))) return false;

    if (typeof a.mbti !== 'string' || (a.mbti !== '' &&
        (a.mbti === '----' || !/^[EI-][SN-][TF-][JP-]$/.test(a.mbti)))) return false;

    if (!['stay', 'type', 'plan', 'size', 'floor', 'ladder', 'fixed', 'way', 'builtin']
      .every(k => option(k, a[k]))) return false;
    if (!multiples.every(group)) return false;
    if (a.plan !== '' && !['apt', 'mixed'].includes(a.type)) return false;
    if (a.sick.includes('none') && a.sick.length !== 1) return false;
    if (a.style.includes('unsure') && a.style.length !== 1) return false;
    if (a.parts.includes('unsure') && a.parts.length !== 1) return false;
    if (!validChange(a.change)) return false;

    if (a.people !== null && (!integer(a.people) || a.people < 1)) return false;
    if (!Array.isArray(a.family) || a.family.length > 8 ||
        (a.family.length > 0 && a.people !== a.family.length)) return false;
    const ids = new Set();
    for (const p of a.family) {
      if (!exact(p, ['id', 'sex', 'age', 'h', 'main']) ||
          !(integer(p.id) || (typeof p.id === 'string' && p.id.trim().length > 0)) ||
          ids.has(String(p.id)) || !option('sex', p.sex) || !option('age', p.age) ||
          (p.h !== null && (!integer(p.h) || p.h < 50 || p.h > 220)) ||
          typeof p.main !== 'boolean') return false;
      ids.add(String(p.id));
    }

    if (a.area !== null && (!integer(a.area) || a.area < 1 ||
        a.area > 300 || a.size !== bucket(a.area))) return false;
    if (a.built !== null && !validYear(a.built)) return false;
    if (typeof a.date !== 'string') return false;
    if (a.date !== '') {
      if (!/^(0[1-9]|1[0-2])(-\d{2})?$/.test(a.date)) return false;
      // 준공 연도를 모르면 윤년의 2월 29일도 허용한다.
      const y = String(a.built ?? 2000).padStart(4, '0');
      if (a.date.length === 5 && !date(`${y}-${a.date}`)) return false;
    }

    if (!object(a.last) || !Object.entries(a.last).every(([k, v]) =>
      own(data.last, k) && (v === false || v === null ||
        (validYear(v) && (a.built === null || v >= a.built))))) return false;

    if (![a.budget, a.spare].every(v => v === null || integer(v))) return false;
    if (a.price !== null && (!integer(a.price) || a.price < 1)) return false;
    if (!object(a.money) || !Object.entries(a.money).every(([k, v]) =>
      own(data.money, k) && integer(v))) return false;

    if (!object(a.visit) || !Object.entries(a.visit).every(([k, v]) =>
      CORE.includes(k) && answers.includes(v))) return false;
    if (![a.start, a.move].every(v => v === '' || date(v))) return false;

    if (!object(a.pick) || !Object.entries(a.pick).every(([k, v]) =>
      works.has(k) && typeof v === 'boolean')) return false;
    if (!object(a.kind) || !Object.entries(a.kind).every(([k, v]) => {
      const w = works.get(k);
      return w && typeof v === 'string' && Array.isArray(w.kinds) && w.kinds.includes(v);
    })) return false;

    const key = /^[a-z]{2,16}$/;
    if (!object(a.fit) || !Object.entries(a.fit).every(([k, v]) =>
      key.test(k) && ['ok', 'check', 'drop'].includes(v))) return false;
    if (!object(a.spec) || !Object.entries(a.spec).every(([k, v]) =>
      key.test(k) && exact(v, ['pick', 'memo', 'done']) &&
      typeof v.pick === 'string' && v.pick.length <= 80 &&
      typeof v.memo === 'string' && v.memo.length <= 200 &&
      typeof v.done === 'boolean')) return false;

    return true;
  }

  function grade(a, works, year) {
    const missing = new Set();
    const sum = {must: 0, good: 0, skip: 0};
    const last = a.last || {};
    const built = known(a.built) ? Number(a.built) : null;

    function test(key, want) {
      const [kind, part] = key.split('.');
      const field = part ? 'last.' + part : key;
      const unknown = (...keys) => ({ok: false, fields: keys});
      const fixed = ok => ({ok, fields: []});
      const previous = part && own(last, part) ? last[part] : null;
      const repaired = integer(previous) && previous > 0;

      if (kind === 'change') {
        const keys = part === 'extend' ? balconies : [part];
        if (keys.some(k => list(want).includes(a.change[k]))) return fixed(true);
        return keys.every(k => own(a.change, k)) ? fixed(false) : unknown('change');
      }

      if (kind === 'done') {
        if (!repaired && previous !== false) return unknown(field);
        return fixed(repaired === want);
      }

      if (kind === 'age' || kind === 'old') {
        const start = kind === 'old' && repaired ? previous : built;
        const fallback = kind === 'old' && !repaired && previous !== false;
        if (start === null || !Number.isInteger(start) || start > year) {
          return fallback ? unknown('built', field) : unknown('built');
        }
        const age = year - start;
        const [min, max] = want;
        const ok = (min === null || age >= min) && (max === null || age <= max);
        // 수리 연도를 모르면 준공 연도로 판정하되 결과가 달라질 여지를 남긴다.
        if (fallback && (min === null || age >= min) &&
            (!ok || (min !== null && min > 0))) return {ok, fields: [field]};
        return fixed(ok);
      }

      if (multiples.includes(key)) {
        const values = a[key];
        if (!Array.isArray(values) || !values.length) return unknown(key);
        return fixed(values.some(v => list(want).includes(v)));
      }
      if (!singles.includes(key)) return fixed(false);
      if (!known(a[key])) return unknown(key);
      return fixed(list(want).some(v => String(v) === String(a[key])));
    }

    const rows = (Array.isArray(works) ? works : works.works).map(w => {
      let result = w.base;
      let why = w.why;
      let hit = false;
      const pending = [];

      for (const rule of w.rules || []) {
        const tests = Object.entries(rule.if).map(([k, v]) => test(k, v));
        if (tests.some(t => !t.ok && !t.fields.length)) continue;
        const fields = tests.flatMap(t => t.fields);
        if (fields.length) pending.push({to: rule.to, fields});
        if (tests.every(t => t.ok)) {
          result = rule.to;
          why = rule.why || w.why;
          hit = true;
          fields.forEach(k => missing.add(k));
          break;
        }
      }

      for (const p of pending) {
        if (p.to !== result) p.fields.forEach(k => missing.add(k));
      }
      sum[result]++;
      return {...w, grade: result, why, hit, changed: result !== w.base};
    });

    return {rows, sum, missing: [...missing]};
  }

  const recommended = row => row.grade === 'must' || (row.grade === 'good' && row.hit === true);
  const picked = (a, row) => own(a.pick, row.k) ? a.pick[row.k] : recommended(row);
  const chosen = (a, rows) => rows.filter(row => picked(a, row)).map(row => row.k);

  function move(a, row, on) {
    const pick = {...a.pick};
    if (on === recommended(row)) {
      delete pick[row.k];
    } else {
      pick[row.k] = on;
    }
    return {...a, pick};
  }

  function bundle(rows, key) {
    const parts = rows.find(row => row.k === key)?.parts || [];
    return parts.filter(k => rows.some(row => row.k === k));
  }

  function within(rows, key) {
    const row = rows.find(row => row.k === key);
    if (!row) return '';
    return row.within ?? rows.find(parent => parent.parts?.includes(key))?.k ?? '';
  }

  function moveAll(a, rows, key, on) {
    const keys = [key, ...bundle(rows, key)];
    return rows.reduce((next, row) => keys.includes(row.k) ? move(next, row, on) : next, a);
  }

  const lowSpare = a => a.budget !== null && a.spare !== null && a.spare < a.budget / 10;

  function way(a, rows) {
    const heavy = rows.filter(row => row.heavy && picked(a, row)).map(row => row.k);
    const check = CORE.filter(k => !['turn', 'self'].includes(a.visit[k]));
    let result = '';
    if (CORE.some(k => a.visit[k] === 'turn')) {
      result = 'turn';
    } else if (check.length < (heavy.length ? 1 : 2)) {
      result = 'self';
    }

    const why = [];
    if (result) {
      CORE.forEach((k, i) => {
        if (a.visit[k] === result) why.push({k, t: reasons[result][i]});
      });
    }

    const care = [];
    if (a.sick.some(v => ['leak', 'rust', 'noise'].includes(v))) {
      care.push({k: 'leak', t: '누수·배관 점검 필요'});
    }
    if (a.sick.some(v => ['mold', 'dew', 'draft'].includes(v))) {
      care.push({k: 'mold', t: '결로·단열 점검 필요'});
    }
    if (a.sick.includes('power')) care.push({k: 'power', t: '전기 점검 필요'});
    if (a.sick.includes('crack')) care.push({k: 'crack', t: '균열 점검 필요'});
    if (lowSpare(a)) {
      care.push({k: 'spare', t: '예비비가 넉넉하지 않음'});
    }
    if (a.ladder === 'no') care.push({k: 'ladder', t: '사다리차 없이 자재 운반'});
    if (heavy.length) care.push({k: 'heavy', t: `바탕부터 고치는 공사 ${heavy.length}개`});

    return {way: result, why, care, check, heavy};
  }

  function money(a) {
    const total = a.budget;
    const spare = a.spare;
    const entries = Object.entries(a.money);
    const used = entries.reduce((sum, [, v]) => sum + v, 0);
    const basis = total ?? used;
    const items = entries.map(([k, v]) => ({
      k,
      v,
      pct: basis > 0 ? Math.round(v / basis * 100) : 0
    }));
    return {
      total,
      spare,
      used,
      left: total === null ? null : total - used,
      over: total !== null && used > total,
      items
    };
  }

  function guide(a) {
    const {price, budget} = a;
    if (!price) return null;
    const part = price / 20;
    const whole = price / 10;
    let zone = '';
    let pct = null;
    if (known(budget)) {
      // 표시 금액이나 비율을 반올림하기 전의 경계로 비교한다.
      zone = budget < part ? 'under' : budget === part ? 'part' : budget < whole ? 'between' : 'whole';
      pct = Math.round(budget * 1000 / price) / 10;
    }
    return {price, part: Math.round(part), whole: Math.round(whole), pct, zone};
  }

  function warn(a, rows, year = new Date().getFullYear()) {
    const warnings = [];
    const selected = rows.filter(row => picked(a, row));
    const on = new Set(selected.map(row => row.k));
    if (lowSpare(a)) warnings.push({k: 'spare', t: '예비비가 넉넉하지 않음'});
    if (money(a).over) warnings.push({k: 'over', t: '항목별 예산의 합이 전체보다 큼'});
    if (['short', 'rent'].includes(a.stay) &&
        selected.filter(row => row.tax === 'repair').length > selected.length / 2) {
      warnings.push({k: 'short', t: '짧게 살거나 세를 줄 집은 마감에 쓴 돈을 돌려받기 어려울 수 있음'});
    }
    if (historyNeeded(a)) {
      warnings.push({k: 'extend', t: '이미 바꾼 구조의 허가 기록 확인 필요'});
    }
    if (a.change.open === 'want' || a.change.door === 'want') {
      warnings.push({k: 'open', t: '철거할 벽이 내력벽인지 확인 필요'});
    }
    if (a.built !== null && year - a.built >= 20 &&
        (on.has('bathtile') || on.has('sanit')) && !on.has('waterproofing')) {
      warnings.push({k: 'water', t: '오래된 집은 방수 상태 확인 필요'});
    }
    if (['hidden', 'trim', 'molding', 'baseboard'].some(k => on.has(k)) &&
        !on.has('putty') && !on.has('plywood')) {
      warnings.push({k: 'flat', t: '문선·몰딩을 없애려면 벽면 고르기 필요'});
    }
    return warnings;
  }

  function won(n) {
    if (!integer(n)) return '';
    const hundredMillion = Math.floor(n / 10000);
    const rest = n % 10000;
    const small = `${rest.toLocaleString('ko-KR')}만 원`;
    if (!hundredMillion) return small;
    const big = `${hundredMillion.toLocaleString('ko-KR')}억`;
    return rest ? `${big} ${small}` : `${big} 원`;
  }

  function line(a, count = null) {
    const parts = [];
    if (a.way === 'turn') parts.push('턴키');
    if (a.way === 'self') parts.push('셀프·반셀프');
    if (a.area !== null) {
      parts.push(`${a.area}평`);
    } else if (a.size) {
      parts.push(a.size === '50' ? '50평대 이상' : `${a.size}평대`);
    }
    if (a.budget !== null) parts.push(`예산 ${won(a.budget)}`);
    const pct = guide(a)?.pct;
    if (known(pct)) parts.push(`매매가의 ${pct}%`);
    if (count !== null) parts.push(`선택 공사 ${count}개`);
    return parts;
  }

  // 가능한지 확인하기에서 볼 카드. 자재 정하기와 로드맵, 상담표도 이 목록을 쓴다.
  // on에는 추천을 포함해 최종으로 고른 공사만 들어 있다.
  function checks(a, on, rows, year = new Date().getFullYear()) {
    const has = (...keys) => keys.some(k => on.includes(k));
    const kitchen = has('kitchen', 'counter', 'sink', 'ktile', 'tallunit', 'builtin', 'circuit', 'hood');
    const bath = has('bath', 'bathtile', 'sanit', 'tub', 'waterproofing', 'screen', 'niche', 'bathceil');
    const builtIn = a.builtin === 'yes';
    const damp = a.sick.includes('mold') || a.sick.includes('dew');
    const items = [];
    const add = (key, reason, step = 'pick') => items.push({key, reason, step});

    // 앞에서부터 여섯 장만 펼친다. 허가·안전 → 물과 결로 → 치수와 시공 → 예산.
    const extend = balconies.some(k => a.change[k] === 'want') ? 'change' : has('extend') ? 'pick' : '';
    const walls = wanted(a).filter(k => k !== 'wall').map(k => changes[k]);
    const from = walls.length ? 'change' : 'pick';
    if (extend === 'pick') walls.push('발코니 확장');  // 진행할 공사에서만 골라도 헐 벽을 먼저 본다
    if (walls.length) add('wall', walls.join(', ') + ' 항목을 골라서 나왔어요', from);
    if (extend) add('permit', '발코니 확장을 골라서 나왔어요', extend);
    if (historyNeeded(a)) add('history', '이미 바꾼 구조가 있어요', 'change');
    if (a.built !== null && year - a.built >= 20 && bath) {
      add('pipe', '준공한 지 20년 이상이고 욕실 공사를 골랐어요');
    }
    if (damp && (extend || a.parts.includes('paper') ||
        has('extension', 'paper', 'paint', 'wallpaint'))) {
      add('dew', (a.sick.includes('dew') ? '결로' : '곰팡이') + '가 있는 벽을 마감하기 전에 확인해요', 'sick');
    }
    if (has('ceiling', 'aircon', 'curtainbox', 'fan')) add('drop', '천장이나 에어컨 공사를 골랐어요');
    if (builtIn || has('builtin', 'tallunit')) {
      add('door', builtIn ? '빌트인 가전 교체를 골랐어요' : '가전이 들어갈 장을 골랐어요', builtIn ? 'parts' : 'pick');
    }
    if (builtIn || kitchen) {
      add('gear', builtIn ? '빌트인 가전을 바꿀 예정이에요' : '주방 공사를 골랐어요', builtIn ? 'parts' : 'pick');
    }
    if (a.family.some(p => p.h !== null)) add('height', '가족의 키를 적었어요', 'family');
    else if (kitchen || bath) add('height', '주방이나 욕실 공사를 골랐어요');
    if (a.ladder === 'no' || a.ladder === 'check' || a.floor === 'high') {
      const why = a.ladder === 'no' ? '사다리차를 쓸 수 없다고 했어요' :
        a.ladder === 'check' ? '사다리차 사용 여부를 아직 몰라요' : '고층에 있는 집이에요';
      add('ladder', why, 'place');
    }
    if (has('hidden', 'trim', 'molding', 'baseboard')) add('flat', '문이나 벽의 테두리를 없애는 공사를 골랐어요');
    const priced = guide(a) !== null;
    if (priced || a.budget !== null || a.spare !== null || Object.keys(a.money).length) {
      add('budget', priced ? '매매가를 적었어요' : '예산 항목에 금액을 적었어요', 'money');
    }
    if (warn(a, rows.filter(row => has(row.k)).map(row => ({...row, grade: 'must'})), year).some(w => w.k === 'short')) add('short', '오래 살지 않거나 세를 줄 집인데, 고른 공사 가운데 단순 수선이 절반을 넘어요', 'family');

    for (const [key, step] of [['budget', 'money'], ['ladder', 'place'], ['gear', 'parts']]) {
      if (items.length < 3 && !items.some(item => item.key === key)) add(key, '모든 집에서 봐요', step);
    }
    return items;
  }

  // 정할 자재와 막힌 까닭. 판정을 누르지 않은 카드는 '확인 필요'로 본다.
  // 한 카드를 다른 방법으로 풀어도 남은 확인은 그대로 막는다.
  function specs(a, on, items, fit, rows, year) {
    const verdict = new Map(checks(a, on, rows, year).map(({key}) => [key, a.fit[key] || 'check']));
    return Object.keys(items).flatMap(key => {
      const works = items[key].works.filter(k => on.includes(k));
      if (!a.parts.includes(key) && !works.length && !(key === 'builtin' && a.builtin === 'yes')) return [];
      const found = Object.keys(fit).filter(k => fit[k].includes(key)).map(k => verdict.get(k));
      return [{key, works, drop: found.includes('drop'), check: found.includes('check')}];
    });
  }

  // 저장된 기록을 지금 형식으로 읽는다. 옛 상담 기록이 손상돼도 사전 조사 기록은 읽는다.
  function load(data, year = new Date().getFullYear()) {
    const read = key => {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch {
        return null;
      }
    };
    const saved = upgrade(read('iw-start'), read('iw-ask'));
    return saved && valid(saved, data, year) ? saved : null;
  }

  function mergeMap(base, patch, remote) {
    const out = {...remote};
    for (const k of new Set([...Object.keys(base), ...Object.keys(patch)])) {
      if (JSON.stringify(base[k]) === JSON.stringify(patch[k])) continue;
      if (object(patch[k]) && object(remote[k])) {
        // 같은 자재의 선택과 메모를 서로 다른 창에서 바꿀 수 있다.
        out[k] = mergeMap(base[k] ?? {pick: '', memo: '', done: false}, patch[k], remote[k]);
      } else if (own(patch, k)) out[k] = patch[k];
      else delete out[k];
    }
    return out;
  }

  const survey = {
    VERSION, changes, wanted, demolition, keepRest, mergeMap,
    STAGES, STEPS, CORE, empty, upgrade, valid, grade, picked, chosen,
    move, bundle, within, moveAll, bucket, way, money, guide, warn, checks, specs, load,
    line, won, answered
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = survey;
  } else {
    window.IW ??= {};
    window.IW.survey = survey;
  }
})();
